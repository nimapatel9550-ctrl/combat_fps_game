import * as THREE from "three";
import type { Player } from "./Player";
import type { AudioManager } from "./AudioManager";

export interface Pickup {
  mesh: THREE.Group;
  type: "health" | "ammo";
  position: THREE.Vector3;
  alive: boolean;
  respawnTimer: number;
  bobOffset: number;
}

const PICKUP_RESPAWN = 20;
const PICKUP_RADIUS = 1.3;

export class PickupManager {
  private scene: THREE.Scene;
  private pickups: Pickup[] = [];
  private time = 0;
  private onPickupCb: ((type: "health" | "ammo") => void) | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.spawnPickups();
  }

  setOnPickup(cb: (type: "health" | "ammo") => void) {
    this.onPickupCb = cb;
  }

  private spawnPickups() {
    const positions: [number, number, number, "health" | "ammo"][] = [
      [0,   0.5,  12,  "health"],
      [-15, 0.5, -10,  "health"],
      [18,  0.5,  8,   "health"],
      [-8,  0.5,  30,  "health"],
      [30,  0.5, -18,  "health"],
      [-28, 0.5,  5,   "health"],
      [0,   0.5, -15,  "health"],
      [8,   0.5,  0,   "ammo"],
      [-5,  0.5, -20,  "ammo"],
      [22,  0.5,  20,  "ammo"],
      [-20, 0.5,  20,  "ammo"],
      [12,  0.5, -25,  "ammo"],
      [-35, 0.5, -15,  "ammo"],
      [35,  0.5,  5,   "ammo"],
    ];

    for (const [x, y, z, type] of positions) {
      const group = type === "health" ? this.buildHealthPack() : this.buildAmmoBox();
      group.position.set(x, y, z);
      this.scene.add(group);
      this.pickups.push({
        mesh: group, type,
        position: new THREE.Vector3(x, y, z),
        alive: true, respawnTimer: 0,
        bobOffset: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildHealthPack(): THREE.Group {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.58, 0.58),
      new THREE.MeshStandardMaterial({ color: 0xdd2020, roughness: 0.45, metalness: 0.2, emissive: 0x660000, emissiveIntensity: 0.5 }),
    );
    box.castShadow = true;
    g.add(box);

    const hBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.12, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    g.add(hBar);

    const vBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.44, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    g.add(vBar);

    // Glow light
    const light = new THREE.PointLight(0xff2222, 1.5, 3);
    light.position.y = 0.3;
    g.add(light);

    return g;
  }

  private buildAmmoBox(): THREE.Group {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.42, 0.48),
      new THREE.MeshStandardMaterial({ color: 0xcc9010, roughness: 0.65, metalness: 0.35, emissive: 0x442800, emissiveIntensity: 0.4 }),
    );
    box.castShadow = true;
    g.add(box);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.70, 0.07, 0.50),
      new THREE.MeshBasicMaterial({ color: 0x111111 }),
    );
    stripe.position.y = 0.09;
    g.add(stripe);

    const label = new THREE.Mesh(
      new THREE.BoxGeometry(0.40, 0.18, 0.50),
      new THREE.MeshStandardMaterial({ color: 0xffcc00, roughness: 0.9 }),
    );
    label.position.set(0, -0.04, 0.01);
    g.add(label);

    const light = new THREE.PointLight(0xffaa00, 1.5, 3);
    light.position.y = 0.3;
    g.add(light);

    return g;
  }

  update(dt: number, player: Player, audio: AudioManager) {
    this.time += dt;

    for (const pickup of this.pickups) {
      if (!pickup.alive) {
        pickup.respawnTimer -= dt;
        if (pickup.respawnTimer <= 0) {
          pickup.alive = true;
          pickup.mesh.visible = true;
        }
        continue;
      }

      pickup.mesh.position.y = pickup.position.y + Math.sin(this.time * 2.5 + pickup.bobOffset) * 0.18;
      pickup.mesh.rotation.y += dt * 1.4;

      const dx = player.position.x - pickup.position.x;
      const dz = player.position.z - pickup.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);

      if (dist < PICKUP_RADIUS) {
        if (pickup.type === "health" && player.health < player.maxHealth) {
          player.heal(45);
          this.collect(pickup, audio);
        } else if (pickup.type === "ammo") {
          player.totalAmmo = Math.min(210, player.totalAmmo + 60);
          this.collect(pickup, audio);
        }
      }
    }
  }

  private collect(pickup: Pickup, audio: AudioManager) {
    pickup.alive = false;
    pickup.mesh.visible = false;
    pickup.respawnTimer = PICKUP_RESPAWN;
    audio.playPickup(pickup.type === "ammo");
    this.onPickupCb?.(pickup.type);
    this.spawnCollectEffect(pickup.position);
  }

  private spawnCollectEffect(pos: THREE.Vector3) {
    const geo = new THREE.SphereGeometry(0.38, 12, 8);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    let t = 0;
    const anim = () => {
      t += 0.016;
      mesh.scale.setScalar(1 + t * 5);
      mat.opacity = Math.max(0, 0.9 - t * 5.5);
      if (t > 0.18) {
        this.scene.remove(mesh);
        geo.dispose(); mat.dispose();
      } else {
        requestAnimationFrame(anim);
      }
    };
    requestAnimationFrame(anim);
  }

  getPickups(): Pickup[] { return this.pickups; }

  dispose() {
    for (const p of this.pickups) {
      this.scene.remove(p.mesh);
    }
    this.pickups = [];
  }
}
