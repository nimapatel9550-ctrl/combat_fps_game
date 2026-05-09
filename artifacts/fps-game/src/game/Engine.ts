import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { InputManager } from "./InputManager";
import { Player } from "./Player";
import { Map as GameMap } from "./Map";
import { EnemyManager } from "./EnemyManager";
import { BulletTracer } from "./BulletTracer";
import { HUD } from "./HUD";
import { AudioManager } from "./AudioManager";
import { PickupManager } from "./PickupManager";
import type { PrimaryWeaponType } from "./Player";

export class Engine {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock: THREE.Clock;
  private input: InputManager;
  player: Player;
  private gameMap: GameMap;
  private enemyManager: EnemyManager;
  private bulletTracer: BulletTracer;
  private hud: HUD;
  private audio: AudioManager;
  private pickups: PickupManager;
  private running = false;
  private animFrameId = 0;
  private canvas: HTMLCanvasElement;

  private _fps = 0;
  private _fpsFrames = 0;
  private _fpsAccum = 0;
  getFPS(): number { return this._fps; }

  // UI callbacks
  onKill:            ((totalKills: number) => void) | null = null;
  onPickup:          ((type: "health" | "ammo") => void) | null = null;
  onPauseRequested:  (() => void) | null = null;
  onHitConfirm:      ((amount: number, headshot: boolean, killed: boolean) => void) | null = null;
  onLocalPlayerDied: (() => void) | null = null;

  private prevKills = 0;

  constructor(canvas: HTMLCanvasElement, hud: HUD, audio: AudioManager) {
    this.canvas = canvas;
    this.hud    = hud;
    this.audio  = audio;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.4;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x3a6090);
    this.scene.fog = new THREE.Fog(0xd4b880, 100, 440);

    this.camera = new THREE.PerspectiveCamera(75, canvas.clientWidth / canvas.clientHeight, 0.1, 600);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(
      new THREE.Vector2(canvas.clientWidth, canvas.clientHeight), 0.22, 0.40, 0.60,
    ));
    this.composer.addPass(new OutputPass());

    this.clock        = new THREE.Clock();
    this.input        = new InputManager(canvas);
    this.gameMap      = new GameMap(this.scene);
    this.player       = new Player(this.camera, this.input, this.gameMap);
    this.bulletTracer = new BulletTracer(this.scene);
    this.enemyManager = new EnemyManager(this.scene, this.player, this.gameMap);
    this.enemyManager.setTracer(this.bulletTracer);
    this.pickups      = new PickupManager(this.scene);
    this.hud.setPlayer(this.player);
    this.hud.setEnemyManager(this.enemyManager);

    this.player.onShoot       = () => this.audio.playGunshot();
    this.player.onReloadStart = () => this.audio.playReload();
    this.player.onFootstep    = (moving, sprinting, dt) => this.audio.updateFootsteps(dt, moving, sprinting);

    this.pickups.setOnPickup((type) => {
      this.audio.playPickup(type === "ammo");
      this.onPickup?.(type);
    });

    this.input.onEscapePressed = () => { this.onPauseRequested?.(); };

    this.setupLighting();
    this.buildSkyDome();
    this.gameMap.build();
    this.player.init();

    window.addEventListener("resize", this.onResize);
  }

  private setupLighting() {
    // Warm hemisphere (sky + ground bounce)
    const hemi = new THREE.HemisphereLight(0xffe0a0, 0x7a5e28, 1.0);
    this.scene.add(hemi);

    // Key sun (low angle, warm)
    const sun = new THREE.DirectionalLight(0xffcc70, 2.6);
    sun.position.set(-85, 65, -35);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near   = 1;
    sun.shadow.camera.far    = 380;
    sun.shadow.camera.left   = -120;
    sun.shadow.camera.right  =  120;
    sun.shadow.camera.top    =  120;
    sun.shadow.camera.bottom = -120;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);

    // Cool fill (sky reflection)
    const fill = new THREE.DirectionalLight(0x80b0d8, 0.5);
    fill.position.set(65, 35, 25);
    this.scene.add(fill);

    // Subtle rim light from behind
    const rim = new THREE.DirectionalLight(0xffd0a0, 0.25);
    rim.position.set(10, 20, 80);
    this.scene.add(rim);
  }

  private buildSkyDome() {
    const c = document.createElement("canvas");
    c.width = 4; c.height = 512;
    const ctx  = c.getContext("2d")!;
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0,    "#0d1f38");
    grad.addColorStop(0.28, "#1e4a7a");
    grad.addColorStop(0.55, "#3d6a9e");
    grad.addColorStop(0.78, "#c07a38");
    grad.addColorStop(0.90, "#e08840");
    grad.addColorStop(1,    "#c86020");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 512);

    // Add sun disk
    const sunGrad = ctx.createRadialGradient(2, 128, 0, 2, 128, 50);
    sunGrad.addColorStop(0, "rgba(255,240,200,0.9)");
    sunGrad.addColorStop(0.4, "rgba(255,200,80,0.3)");
    sunGrad.addColorStop(1, "rgba(255,150,0,0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 78, 4, 100);

    const skyTex = new THREE.CanvasTexture(c);
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 20), skyMat));
  }

  setSensitivity(s: number) { this.player.setSensitivity(s); }
  getSensitivity(): number  { return this.player.getSensitivity(); }
  setVolume(v: number)      { this.audio.setVolume(v); }
  getVolume(): number       { return this.audio.getVolume(); }

  getMinimapData(): {
    px: number; pz: number; pyaw: number;
    enemies: { x: number; z: number }[];
    walls:   { x: number; z: number; w: number; d: number; h?: number }[];
  } {
    return {
      px:   this.player.position.x,
      pz:   this.player.position.z,
      pyaw: this.player.yaw,
      enemies: this.enemyManager.enemies
        .filter(e => e.state !== "dead")
        .map(e => ({ x: e.position.x, z: e.position.z })),
      walls: this.gameMap.getMinimapWalls(),
    };
  }

  getWeaponType():   string { return this.player.weaponType; }
  getPrimaryType():  string { return this.player.primaryType; }
  getWave():         number { return this.enemyManager.getWave(); }
  getAliveEnemies(): number { return this.enemyManager.getAliveCount(); }

  start() {
    this.enemyManager.spawn();
    this.running = true;
    this.clock.start();
    this.audio.init();
    this.loop();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.animFrameId);
    this.input.dispose();
    this.bulletTracer.dispose();
    this.pickups.dispose();
    this.audio.dispose();
    window.removeEventListener("resize", this.onResize);
    this.renderer.dispose();
  }

  setPrimaryWeapon(type: PrimaryWeaponType) {
    this.player.setPrimaryWeapon(type);
  }

  private loop = () => {
    if (!this.running) return;
    this.animFrameId = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);

    this._fpsFrames++;
    this._fpsAccum += dt;
    if (this._fpsAccum >= 1.0) {
      this._fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum  = 0;
    }

    this.update(dt);
    this.render();
  };

  private update(dt: number) {
    if (!this.player.isDead()) {
      this.player.update(dt);
      this.audio.resume();
    }

    this.enemyManager.update(dt);
    this.pickups.update(dt, this.player, this.audio);
    this.bulletTracer.update(dt);

    const kills = this.player.kills;
    if (kills > this.prevKills) {
      this.audio.playHit();
      this.onKill?.(kills);
      this.prevKills = kills;
    }

    if (this.player.isDead()) {
      this.onLocalPlayerDied?.();
    }

    this.hud.update(false);
  }

  private render() {
    const gunCam   = this.player.getGunCamera();
    const gunScene = this.player.getGunScene();

    gunCam.position.copy(this.camera.position);
    gunCam.quaternion.copy(this.camera.quaternion);
    gunCam.fov    = this.camera.fov;
    gunCam.aspect = this.camera.aspect;
    gunCam.updateProjectionMatrix();

    this.composer.render();

    this.renderer.autoClear = false;
    this.renderer.clearDepth();
    this.renderer.render(gunScene, gunCam);
    this.renderer.autoClear = true;
  }

  private onResize = () => {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  };
}
