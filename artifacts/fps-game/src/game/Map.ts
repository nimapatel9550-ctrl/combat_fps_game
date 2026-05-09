import * as THREE from "three";

export interface Wall {
  mesh: THREE.Mesh;
  aabb: THREE.Box3;
}

// ── Color palette ─────────────────────────────────────────────────────────────
const GROUND  = 0xc4a268;
const ADOBE   = 0xb8925a;
const ADOBE2  = 0x9e7a3a;
const CONC    = 0x8a8878;
const CONC2   = 0x6a6858;
const METAL   = 0x5e5e52;
const OLIVE   = 0x4a5830;
const OLIVE2  = 0x3a4424;
const KHAKI   = 0x8a7040;
const DARK    = 0x18180e;
const WOOD    = 0x6a4828;
const WOOD2   = 0x543a1c;
const RUST    = 0x7a3a18;

export class Map {
  private scene: THREE.Scene;
  walls: Wall[] = [];
  private floorMeshes: THREE.Mesh[] = [];
  private dynamicBoxes: THREE.Box3[] = [];
  private _fc = new THREE.Raycaster();
  private _dn = new THREE.Vector3(0, -1, 0);

  constructor(scene: THREE.Scene) { this.scene = scene; }

  setDynamicBoxes(boxes: THREE.Box3[]) { this.dynamicBoxes = boxes; }

  getFloor(pos: THREE.Vector3): number {
    this._fc.set(new THREE.Vector3(pos.x, pos.y + 3, pos.z), this._dn);
    const hits = this._fc.intersectObjects(this.floorMeshes, false);
    const feetY = pos.y - 1.9;
    for (const hit of hits) {
      if (hit.point.y <= feetY + 1.0) return hit.point.y;
    }
    return 0;
  }

  getMinimapWalls(): { x: number; z: number; w: number; d: number; h?: number }[] {
    return this.walls
      .filter(({ aabb }) => {
        const w = aabb.max.x - aabb.min.x;
        const d = aabb.max.z - aabb.min.z;
        const h = aabb.max.y - aabb.min.y;
        return (w > 0.5 || d > 0.5) && h > 0.4;
      })
      .map(({ aabb }) => ({
        x: (aabb.min.x + aabb.max.x) / 2,
        z: (aabb.min.z + aabb.max.z) / 2,
        w: aabb.max.x - aabb.min.x,
        d: aabb.max.z - aabb.min.z,
        h: aabb.max.y - aabb.min.y,
      }));
  }

  resolveVerticalOverlap(pos: THREE.Vector3, height: number): number | null {
    const r = 0.28;
    const feetY = pos.y - height;
    let topY: number | null = null;
    for (const { aabb } of this.walls) {
      if (feetY >= aabb.max.y + 0.02) continue;
      if (feetY < aabb.max.y - 1.0) continue;
      if (pos.x - r >= aabb.max.x || pos.x + r <= aabb.min.x) continue;
      if (pos.z - r >= aabb.max.z || pos.z + r <= aabb.min.z) continue;
      if (topY === null || aabb.max.y > topY) topY = aabb.max.y;
    }
    return topY !== null ? topY + height : null;
  }

  collidesXZ(pos: THREE.Vector3, height: number): boolean {
    const r = 0.28;
    const feetY = pos.y - height;
    const pb = new THREE.Box3(
      new THREE.Vector3(pos.x - r, feetY,          pos.z - r),
      new THREE.Vector3(pos.x + r, feetY + height, pos.z + r),
    );
    for (const { aabb } of this.walls) {
      if (feetY >= aabb.max.y - 0.12) continue;
      if (pb.intersectsBox(aabb)) return true;
    }
    for (const db of this.dynamicBoxes) {
      if (pb.intersectsBox(db)) return true;
    }
    return false;
  }

  getSpawnPoints(): THREE.Vector3[] {
    return [
      new THREE.Vector3(-5,  1.75,  10),
      new THREE.Vector3( 15, 1.75,  5),
      new THREE.Vector3(-20, 1.75, -10),
      new THREE.Vector3( 25, 1.75, -15),
      new THREE.Vector3( 0,  1.75,  30),
      new THREE.Vector3(-30, 1.75,  10),
      new THREE.Vector3( 30, 1.75,  10),
      new THREE.Vector3(-10, 1.75, -30),
      new THREE.Vector3( 10, 1.75,  30),
      new THREE.Vector3(-40, 1.75, -20),
    ];
  }

  getCollidableObjects(): THREE.Mesh[] {
    return this.walls.map(w => w.mesh);
  }

  build() {
    this.buildGround();
    this.buildPerimeter();
    this.buildNorthVillage();
    this.buildSniperTower();
    this.buildCentralPlaza();
    this.buildEastRoad();
    this.buildSERuins();
    this.buildWestFortification();
    this.buildSouthBridge();
    this.buildCorridors();
    this.buildCoverObjects();
    this.buildMilitaryProps();
    this.buildDecorations();
    this.buildInstancedVegetation();
  }

  // ── Primitives ──────────────────────────────────────────────────────────────

  private solid(
    w: number, h: number, d: number,
    x: number, y: number, z: number,
    color: number, roughness = 0.92, metalness = 0.0,
  ): THREE.Mesh {
    const geo  = new THREE.BoxGeometry(w, h, d);
    const mat  = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.walls.push({ mesh, aabb: new THREE.Box3().setFromObject(mesh) });
    return mesh;
  }

  private solidCyl(
    radiusTop: number, radiusBot: number, height: number, segments: number,
    x: number, y: number, z: number,
    color: number, roughness = 0.88, metalness = 0.0,
  ): THREE.Mesh {
    const geo  = new THREE.CylinderGeometry(radiusTop, radiusBot, height, segments);
    const mat  = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    // Use bounding box for collision (cylinder approximation)
    this.walls.push({ mesh, aabb: new THREE.Box3().setFromObject(mesh) });
    return mesh;
  }

  private deco(
    w: number, h: number, d: number,
    x: number, y: number, z: number,
    color: number, roughness = 0.9, metalness = 0.0,
  ): THREE.Mesh {
    const geo  = new THREE.BoxGeometry(w, h, d);
    const mat  = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  private decoCyl(
    r: number, h: number, seg: number,
    x: number, y: number, z: number,
    color: number, roughness = 0.85, metalness = 0.0,
  ): THREE.Mesh {
    const geo  = new THREE.CylinderGeometry(r, r, h, seg);
    const mat  = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  private plat(
    w: number, d: number,
    cx: number, topY: number, cz: number,
    color: number, roughness = 0.95,
  ): THREE.Mesh {
    const thick = 0.22;
    const mesh  = new THREE.Mesh(
      new THREE.BoxGeometry(w, thick, d),
      new THREE.MeshStandardMaterial({ color, roughness }),
    );
    mesh.position.set(cx, topY - thick / 2, cz);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.floorMeshes.push(mesh);
    this.walls.push({ mesh, aabb: new THREE.Box3().setFromObject(mesh) });
    return mesh;
  }

  private rampZ(
    w: number, thick: number, len: number,
    cx: number, midY: number, cz: number,
    angleRad: number, color: number,
  ) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, Math.max(thick, 0.55), len),
      new THREE.MeshStandardMaterial({ color, roughness: 0.95 }),
    );
    mesh.position.set(cx, midY, cz);
    mesh.rotation.x = -angleRad;
    mesh.updateMatrixWorld(true);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.floorMeshes.push(mesh);
  }

  private shade(color: number, delta: number): number {
    const clamp = (v: number) => Math.max(0, Math.min(255, v));
    const r = clamp(((color >> 16) & 0xFF) + delta);
    const g = clamp(((color >>  8) & 0xFF) + delta);
    const b = clamp(( color        & 0xFF) + delta);
    return (r << 16) | (g << 8) | b;
  }

  // ── GROUND ─────────────────────────────────────────────────────────────────
  private buildGround() {
    const SIZE = 512;
    const cv   = document.createElement("canvas");
    cv.width = cv.height = SIZE;
    const ctx = cv.getContext("2d")!;

    ctx.fillStyle = "#c4a268";
    ctx.fillRect(0, 0, SIZE, SIZE);

    for (let i = 0; i < (SIZE * SIZE) / 2; i++) {
      const px = Math.random() * SIZE;
      const py = Math.random() * SIZE;
      const v  = (Math.random() - 0.5) * 42;
      const r  = Math.round(Math.max(0, Math.min(255, 196 + v)));
      const g  = Math.round(Math.max(0, Math.min(255, 162 + v * 0.85)));
      const b  = Math.round(Math.max(0, Math.min(255, 104 + v * 0.6)));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(px, py, 2 + Math.random() * 3, 1 + Math.random() * 2);
    }

    // Subtle stone patches
    for (let i = 0; i < 60; i++) {
      const px = Math.random() * SIZE;
      const py = Math.random() * SIZE;
      const rs = 5 + Math.random() * 30;
      const dark = 50 + Math.floor(Math.random() * 40);
      ctx.beginPath(); ctx.arc(px, py, rs, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${dark + 20},${dark},${dark - 20},0.18)`;
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(24, 24);

    const groundMat = new THREE.MeshStandardMaterial({
      map: tex, roughness: 1.0, metalness: 0.0,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(360, 360, 8, 8), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.floorMeshes.push(ground);

    // Road overlays
    const roadMat = new THREE.MeshStandardMaterial({
      color: this.shade(GROUND, -30), roughness: 1.0,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    for (const [rw, rd, rx, rz] of [
      [8, 120, 0, 0], [120, 8, 0, 0], [8, 60, 50, 0],
    ] as [number,number,number,number][]) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), roadMat);
      road.rotation.x = -Math.PI / 2; road.position.set(rx, 0.01, rz);
      road.receiveShadow = true; this.scene.add(road);
    }

    // Shallow puddle / wet patches
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x7090a0, roughness: 0.05, metalness: 0.8, transparent: true, opacity: 0.55,
    });
    for (const [px, pz] of [[5, -8], [-12, 14], [28, 4]] as [number,number][]) {
      const puddle = new THREE.Mesh(new THREE.PlaneGeometry(3 + Math.random() * 3, 2 + Math.random() * 2), puddleMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(px, 0.015, pz);
      this.scene.add(puddle);
    }
  }

  // ── PERIMETER ─────────────────────────────────────────────────────────────
  private buildPerimeter() {
    const H = 7, T = 1.2, E = 82;
    this.solid(E * 2, H, T,  0,  H / 2, -E, CONC);
    this.solid(E * 2, H, T,  0,  H / 2,  E, CONC);
    this.solid(T, H, E * 2, -E,  H / 2,  0, CONC);
    this.solid(T, H, E * 2,  E,  H / 2,  0, CONC);

    for (const [cx, cz] of [[-E,-E],[E,-E],[-E,E],[E,E]] as [number,number][]) {
      this.solid(3.5, 9, 3.5, cx, 4.5, cz, CONC2, 0.88);
      // Watchtower observation post
      this.decoCyl(0.9, 6.5, 10, cx, 4.5, cz, METAL, 0.7, 0.35);
    }

    // Perimeter watchtowers (mid-wall)
    for (const [cx, cz] of [[0,-E],[0,E],[-E,0],[E,0]] as [number,number][]) {
      this.solid(4, 9, 4, cx, 4.5, cz, CONC2, 0.88);
      this.plat(5, 5, cx, 9, cz, CONC2);
    }

    // Rubble at wall bases
    for (let i = -3; i <= 3; i++) {
      this.deco(3.5, 0.38, 0.9, i * 22, 0.19, -E + 1.6, CONC2, 0.99);
      this.deco(3.5, 0.38, 0.9, i * 22, 0.19,  E - 1.6, CONC2, 0.99);
    }
  }

  // ── NORTH VILLAGE ──────────────────────────────────────────────────────────
  private buildNorthVillage() {
    this.adobeBuilding(-8, -52, 11, 7, 4.5, ADOBE, true);
    this.adobeBuilding(12, -48, 8, 6, 3.8, ADOBE2, true);
    this.adobeBuilding(-20, -44, 7, 5.5, 3.5, this.shade(ADOBE, -12), false);
    this.adobeBuilding(4, -64, 9, 6, 5.0, ADOBE, true);

    // Water tower (high-poly cylinder)
    this.solidCyl(2.5, 2.0, 8, 16, -35, 4, -58, WOOD2, 0.9);
    this.solidCyl(2.8, 2.8, 0.5, 16, -35, 8.3, -58, WOOD, 0.85);
    // Support legs
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      this.decoCyl(0.12, 5, 8, -35 + Math.cos(ang) * 2.0, 2.5, -58 + Math.sin(ang) * 2.0, METAL, 0.7, 0.5);
    }
    // Catwalk around tank
    this.plat(6.5, 6.5, -35, 8.55, -58, WOOD2, 0.9);

    // Alley walls
    this.solid(0.5, 3.0, 4.0, 3.8, 1.5, -46, CONC, 0.9);
    this.solid(0.5, 3.0, 4.0, 3.8, 1.5, -52, CONC, 0.9);

    // Courtyard wall with gate
    this.solid(10, 1.6, 0.45, -11, 0.8, -38.5, ADOBE, 0.95);
    this.solid(10, 1.6, 0.45,  11, 0.8, -38.5, ADOBE, 0.95);

    // Ramps to rooftops
    this.rampZ(1.6, 0.22, 5.2, -2.4, 2.25, -49.5, Math.atan2(4.5, 5.2), CONC2);
    this.plat(2.5, 2.2, -2.4, 2.5, -51.5, this.shade(CONC2, 8));
    this.rampZ(1.5, 0.22, 4.5, 16.3, 1.9, -48, Math.atan2(3.8, 4.5), CONC2);
    this.plat(2.2, 1.8, 16.3, 2.0, -49.5, this.shade(CONC2, 8));
    this.rampZ(1.5, 0.22, 5.5, -0.4, 2.5, -67.5, Math.atan2(5.0, 5.5), CONC2);
    this.plat(2.2, 2.0, -0.4, 2.6, -69, this.shade(CONC2, 8));
  }

  private adobeBuilding(
    cx: number, cz: number, w: number, d: number, wallH: number,
    color: number, roofAccess: boolean,
  ) {
    const T    = 0.45;
    const dark = this.shade(color, -18);

    this.solid(w,     wallH,    T,    cx,         wallH / 2, cz - d / 2, color);
    this.solid(w,     wallH,    T,    cx,         wallH / 2, cz + d / 2, color);
    this.solid(T, wallH, d + T,  cx - w / 2, wallH / 2, cz,         color);
    this.solid(T, wallH, d + T,  cx + w / 2, wallH / 2, cz,         color);
    this.plat(w - T, d - T, cx, wallH, cz, dark, 0.97);

    // Window openings (decorative)
    this.deco(1.4, 1.2, 0.08, cx, wallH * 0.55, cz - d / 2 - 0.05, DARK);
    this.deco(0.08, 1.2, 1.4, cx + w / 2 + 0.05, wallH * 0.55, cz, DARK);

    if (roofAccess) {
      this.solid(w - T,   0.55, T * 0.7, cx,             wallH + 0.28, cz - d / 2 + T, dark);
      this.solid(w - T,   0.55, T * 0.7, cx,             wallH + 0.28, cz + d / 2 - T, dark);
      this.solid(T * 0.7, 0.55, d,       cx - w / 2 + T, wallH + 0.28, cz,             dark);
      this.solid(T * 0.7, 0.55, d,       cx + w / 2 - T, wallH + 0.28, cz,             dark);

      // Rooftop AC unit
      this.deco(0.8, 0.5, 0.6, cx + w * 0.25, wallH + 0.35, cz + d * 0.2, METAL, 0.6, 0.4);
      this.decoCyl(0.22, 0.55, 8, cx - w * 0.2, wallH + 0.22, cz - d * 0.25, CONC2);
    }
  }

  // ── NW SNIPER TOWER ────────────────────────────────────────────────────────
  private buildSniperTower() {
    const tx = -60, tz = -60;

    // Octagonal column base (high-poly cylinder)
    this.solidCyl(2.2, 2.8, 12, 16, tx, 6, tz, CONC, 0.88);
    this.plat(8.5, 8.5, tx, 12, tz, CONC2, 0.92);

    // Parapet
    this.solid(8.5, 0.8, 0.45, tx, 12.4, tz - 4.25, CONC2);
    this.solid(8.5, 0.8, 0.45, tx, 12.4, tz + 4.25, CONC2);
    this.solid(0.45, 0.8, 8.5, tx - 4.25, 12.4, tz, CONC2);
    this.solid(0.45, 0.8, 8.5, tx + 4.25, 12.4, tz, CONC2);

    // Parapet merlons
    for (let i = -3; i <= 3; i++) {
      this.deco(0.7, 0.55, 0.5, tx + i * 1.2, 13.15, tz - 4.05, CONC2);
      this.deco(0.7, 0.55, 0.5, tx + i * 1.2, 13.15, tz + 4.05, CONC2);
      this.deco(0.5, 0.55, 0.7, tx - 4.05, 13.15, tz + i * 1.2, CONC2);
      this.deco(0.5, 0.55, 0.7, tx + 4.05, 13.15, tz + i * 1.2, CONC2);
    }

    // Metal shade roof
    this.deco(9.5, 0.18, 9.5, tx, 13.55, tz, METAL, 0.65, 0.5);
    // Roof support pillars
    for (const [ox, oz] of [[-3.5,-3.5],[3.5,-3.5],[-3.5,3.5],[3.5,3.5]] as [number,number][]) {
      this.decoCyl(0.18, 1.45, 8, tx + ox, 13.0, tz + oz, METAL, 0.6, 0.7);
    }

    // Staircase (zig-zag)
    this.plat(2.5, 2, tx + 3.5, 3,  tz + 1.5, CONC2);
    this.rampZ(2.4, 0.22, 4, tx + 3.5, 1.5, tz - 0.5, Math.atan2(3, 4), CONC2);
    this.plat(2.5, 2, tx + 3.5, 6,  tz - 2.5, CONC2);
    this.rampZ(2.4, 0.22, 4, tx + 3.5, 4.5, tz - 0.5, Math.atan2(3, 4), CONC2);
    this.plat(2.5, 2, tx + 3.5, 9,  tz + 1.5, CONC2);
    this.rampZ(2.4, 0.22, 4, tx + 3.5, 7.5, tz - 0.5, Math.atan2(3, 4), CONC2);

    // Bracing struts
    for (const [sx, sz] of [[-2,-2],[2,-2],[-2,2],[2,2]] as [number,number][]) {
      this.deco(0.28, 3.2, 0.28, tx + sx, 1.6, tz + sz, METAL, 0.8, 0.45);
    }

    // Searchlight on top
    this.decoCyl(0.3, 0.35, 8, tx, 13.25, tz, METAL, 0.5, 0.9);
    const slLight = new THREE.SpotLight(0xfff0cc, 3.5, 80, Math.PI / 16, 0.3);
    slLight.position.set(tx, 13.5, tz);
    slLight.castShadow = true;
    this.scene.add(slLight);
    // Slow rotation animation on the spot light would be done in update, skip for static
  }

  // ── CENTRAL PLAZA ─────────────────────────────────────────────────────────
  private buildCentralPlaza() {
    // Destroyed fountain — high-poly cylinder base
    this.solidCyl(2.4, 2.4, 0.8, 20, 0, 0.4, 0, CONC, 0.9);
    this.solidCyl(1.0, 1.0, 1.45, 16, 0, 1.12, 0, CONC2, 0.9);
    // Decorative rim
    this.solidCyl(2.6, 2.6, 0.15, 20, 0, 0.87, 0, this.shade(CONC, -10), 0.85);

    // Sandbag ring
    this.sandbagsArc(0, 0, 5, 10, KHAKI);

    // Burning barrels with fire light
    for (const [bx, bz, lc] of [[6, -5, 0xff6020], [-7, 6, 0xff5500], [10, 8, 0xff7000]] as [number,number,number][]) {
      this.solidCyl(0.28, 0.28, 0.88, 10, bx, 0.44, bz, RUST, 0.8, 0.2);
      const fl = new THREE.PointLight(lc, 4.0 + Math.random(), 14, 1.8);
      fl.position.set(bx, 1.4, bz); this.scene.add(fl);
      // Smoke particle plane
      const smokeMat = new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.18, depthWrite: false });
      const smoke = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2), smokeMat);
      smoke.position.set(bx, 2.5, bz); smoke.rotation.y = Math.random() * Math.PI; this.scene.add(smoke);
    }

    // L-shaped cover wall
    this.solid(4.5, 1.1, 0.5,  5, 0.55, -8, CONC, 0.9);
    this.solid(0.5, 1.1, 3.5,  7, 0.55, -7, CONC, 0.9);

    // Cover wall west
    this.solid(5, 1.1, 0.5, -8, 0.55, 8, CONC2, 0.9);

    // Ammo crates stack
    this.solid(1.1, 0.8, 0.8,  8,   0.4, 4, WOOD,  0.98);
    this.solid(1.1, 0.8, 0.8,  9.2, 0.4, 4, WOOD2, 0.98);
    this.solid(1.1, 0.8, 0.8,  8.6, 1.2, 4, WOOD,  0.98);

    // Low sandbag rows
    this.solid(4, 0.75, 0.4, -4, 0.38,  6, KHAKI, 0.98);
    this.solid(4, 0.75, 0.4,  4, 0.38, -6, KHAKI, 0.98);

    // Flagpole (cylinder)
    this.solidCyl(0.08, 0.08, 9, 12, 14, 4.5, 2, METAL, 0.6, 0.8);
    this.deco(2.5, 1.5, 0.04, 15.2, 8.5, 2, 0xcc2222, 0.9); // flag
  }

  private sandbagsArc(cx: number, cz: number, radius: number, count: number, color: number) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const x = cx + Math.cos(a) * radius;
      const z = cz + Math.sin(a) * radius;
      this.solid(0.72, 0.45, 0.36, x, 0.22, z, color, 0.97);
      this.solid(0.72, 0.45, 0.36, x, 0.67, z, color, 0.97);
    }
  }

  // ── EAST ROAD — vehicle graveyard ─────────────────────────────────────────
  private buildEastRoad() {
    this.addTruck(44, -12, 0.25);
    this.addTruck(60,  10, -0.15);
    this.addHumvee(50, 18, 0.7);

    // Jersey barriers (rounded cylinders between)
    for (let i = -4; i <= 4; i++) {
      this.solid(0.6, 1.1, 1.8, 37.5, 0.55, i * 5.8, CONC, 0.88);
      // Rounded cap
      this.solidCyl(0.3, 0.3, 0.25, 8, 37.5, 1.22, i * 5.8, this.shade(CONC, 5));
    }

    // Checkpoint
    this.solid(5, 1.2, 0.5, 50, 0.6, -28, KHAKI, 0.97);
    this.solid(0.5, 1.2, 4, 47, 0.6, -26, KHAKI, 0.97);
    this.solid(0.5, 1.2, 4, 53, 0.6, -26, KHAKI, 0.97);

    // Barrier gate arm (pole)
    this.solidCyl(0.06, 0.06, 7, 8, 50, 1.3, -20, this.shade(KHAKI, 30), 0.7, 0.0);

    // Barrel clusters
    for (const [bx, bz] of [[38, 5], [42, -20], [65, -15]] as [number,number][]) {
      this.addBarrel(bx, 0, bz, RUST);
      this.addBarrel(bx + 0.7, 0, bz + 0.5, this.shade(RUST, 20));
      this.addBarrel(bx - 0.5, 0, bz + 0.8, this.shade(RUST, -15));
    }
  }

  private addTruck(cx: number, cz: number, rotY: number) {
    const g = new THREE.Group();
    const mk = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, r = 0.9, m = 0) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m }),
      );
      mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); return mesh;
    };
    const body = mk(5.0, 1.8, 2.2,  0.8, 0.9,  0, OLIVE, 0.9, 0.0);
                 mk(4.8, 1.0, 2.1,  0.8, 2.25, 0, OLIVE2, 0.98);
                 mk(2.2, 2.1, 2.1, -2.2, 1.05, 0, this.shade(OLIVE,-12), 0.85, 0.05);
                 mk(0.08, 0.7, 1.5, -1.1, 1.6, 0, 0x1a2030, 0.15, 0.55);
    const wGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.30, 14);
    const wMat = new THREE.MeshStandardMaterial({ color: 0x181812, roughness: 0.95 });
    for (const [wx, wz] of [[-1.8,1.2],[-1.8,-1.2],[2.2,1.2],[2.2,-1.2]] as [number,number][]) {
      const w = new THREE.Mesh(wGeo, wMat); w.position.set(wx, 0.52, wz);
      w.rotation.z = Math.PI / 2; w.castShadow = true; g.add(w);
    }
    g.position.set(cx, 0, cz); g.rotation.y = rotY;
    g.updateMatrixWorld(true); this.scene.add(g);
    this.walls.push({ mesh: body, aabb: new THREE.Box3().setFromObject(g) });
  }

  private addHumvee(cx: number, cz: number, rotY: number) {
    const g = new THREE.Group();
    const mk = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, r = 0.9, m = 0) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m }),
      );
      mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); return mesh;
    };
    const body = mk(4.4, 1.6, 2.1, 0, 0.8, 0, OLIVE, 0.88, 0.06);
    mk(4.0, 1.0, 2.0, 0, 2.1, 0, OLIVE2, 0.9);
    mk(0.08, 0.8, 1.8, -1.8, 1.7, 0, 0x1a2030, 0.12, 0.6);
    const wGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.32, 14);
    const wMat = new THREE.MeshStandardMaterial({ color: 0x181812, roughness: 0.95 });
    for (const [wx, wz] of [[-1.5,1.1],[-1.5,-1.1],[1.5,1.1],[1.5,-1.1]] as [number,number][]) {
      const w = new THREE.Mesh(wGeo, wMat); w.position.set(wx, 0.45, wz);
      w.rotation.z = Math.PI / 2; w.castShadow = true; g.add(w);
    }
    g.position.set(cx, 0, cz); g.rotation.y = rotY;
    g.updateMatrixWorld(true); this.scene.add(g);
    this.walls.push({ mesh: body, aabb: new THREE.Box3().setFromObject(g) });
  }

  private addBarrel(x: number, _y: number, z: number, color: number) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.88, 14),
      new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.2 }),
    );
    mesh.position.set(x, 0.44, z); mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.walls.push({ mesh, aabb: new THREE.Box3().setFromObject(mesh) });
    // Barrel rim top/bottom
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.30, 0.30, 0.06, 14),
      new THREE.MeshStandardMaterial({ color: this.shade(color, -20), roughness: 0.7, metalness: 0.5 }),
    );
    rim.position.set(x, 0.84, z); this.scene.add(rim);
  }

  // ── SE RUINS ───────────────────────────────────────────────────────────────
  private buildSERuins() {
    const ruins = [
      [32, -35], [38, -42], [28, -48], [44, -52],
    ] as [number,number][];

    for (const [rx, rz] of ruins) {
      const wallH = 2 + Math.random() * 3;
      const w = 5 + Math.random() * 5;
      const d = 4 + Math.random() * 4;
      this.solid(w, wallH, 0.5, rx,      wallH / 2, rz,         ADOBE, 0.95);
      this.solid(0.5, wallH - 1, d, rx + w / 2, (wallH - 1) / 2, rz + d / 2, ADOBE2, 0.95);
      // Rubble
      for (let i = 0; i < 4; i++) {
        this.deco(0.4 + Math.random() * 0.8, 0.18 + Math.random() * 0.3, 0.4 + Math.random() * 0.8,
          rx + (Math.random() - 0.5) * w * 0.8, 0.15, rz + (Math.random() - 0.5) * d * 0.8,
          this.shade(CONC2, (Math.random() - 0.5) * 30), 0.98);
      }
    }

    // IED crater (large depression visual)
    const craterMat = new THREE.MeshStandardMaterial({ color: this.shade(GROUND, -45), roughness: 1 });
    for (const [cx, cz, r] of [[35, -38, 4], [25, -52, 3]] as [number,number,number][]) {
      const crater = new THREE.Mesh(new THREE.CircleGeometry(r, 16), craterMat);
      crater.rotation.x = -Math.PI / 2; crater.position.set(cx, 0.02, cz);
      this.scene.add(crater);
      // Raised rim
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        this.deco(0.5, 0.2, 0.4, cx + Math.cos(a) * (r - 0.3), 0.1, cz + Math.sin(a) * (r - 0.3), this.shade(GROUND, -20), 1);
      }
    }
  }

  // ── WEST FORTIFICATION ─────────────────────────────────────────────────────
  private buildWestFortification() {
    const wx = -55, wz = 0;

    // Main bunker — L-shape
    this.solid(12, 2.8, 8,  wx, 1.4, wz, CONC, 0.88);
    this.solid(6,  2.8, 12, wx + 9, 1.4, wz + 6, CONC, 0.88);
    this.plat(12, 8, wx, 2.8, wz, CONC2);
    this.plat(6, 12, wx + 9, 2.8, wz + 6, CONC2);

    // Parapet merlons
    for (let i = -5; i <= 5; i++) {
      this.deco(0.8, 0.5, 0.5, wx + i * 1.0, 3.05, wz - 4.2, CONC2);
    }

    // MG nest — circular high-poly
    this.solidCyl(2.5, 2.5, 0.9, 16, wx - 2, 0.45, wz - 8, CONC2, 0.9);
    this.solidCyl(2.5, 2.5, 0.3, 16, wx - 2, 0.95, wz - 8, this.shade(CONC, 8), 0.9);
    // Sandbag ring
    this.sandbagsArc(wx - 2, wz - 8, 3.2, 10, KHAKI);

    // Fuel depot — large cylinders
    for (const [fy, fc] of [[0.8, 0xff3a00], [1.4, 0xcc2200]] as [number,number][]) {
      this.solidCyl(1.6, 1.6, fy * 5, 20, wx - 6, fy * 2.5, wz + 5, 0x4a4a42, 0.65, 0.5);
      const fl = new THREE.PointLight(fc, 1.2, 10);
      fl.position.set(wx - 6, fy * 5 + 1, wz + 5); this.scene.add(fl);
    }
    this.solidCyl(1.2, 1.2, 6, 20, wx - 9, 3, wz + 5, 0x3a3a32, 0.65, 0.5);

    // Ramp access
    this.rampZ(3.5, 0.22, 5, wx, 1.4, wz + 4.5, Math.atan2(2.8, 5), CONC2);
  }

  // ── SOUTH BRIDGE ───────────────────────────────────────────────────────────
  private buildSouthBridge() {
    const bz = 65;

    // Bridge deck
    this.plat(14, 60, 0, 0, bz - 30, CONC2, 0.88);

    // Arched support columns (pairs of cylinders)
    for (let i = 0; i < 4; i++) {
      const cz = bz - 50 + i * 14;
      this.solidCyl(0.8, 1.0, 5, 12, -6, 2.5, cz, CONC, 0.92);
      this.solidCyl(0.8, 1.0, 5, 12,  6, 2.5, cz, CONC, 0.92);
      // Cross-beam
      this.deco(14, 0.6, 0.6, 0, 5.3, cz, this.shade(CONC, 5), 0.9);
    }

    // Side railings
    this.solid(0.25, 1.0, 60, -7.1, 0.8, bz - 30, CONC2);
    this.solid(0.25, 1.0, 60,  7.1, 0.8, bz - 30, CONC2);
    // Railing posts
    for (let i = -5; i <= 5; i++) {
      this.decoCyl(0.12, 1.0, 8, -7.1, 0.7, bz - 30 + i * 6, CONC2);
      this.decoCyl(0.12, 1.0, 8,  7.1, 0.7, bz - 30 + i * 6, CONC2);
    }

    // Bridge toll booth
    this.solid(3, 2.8, 3, 0, 1.4, bz - 12, CONC, 0.88);
    this.deco(3.1, 0.2, 3.1, 0, 2.9, bz - 12, METAL, 0.7, 0.3);
  }

  // ── CORRIDORS ─────────────────────────────────────────────────────────────
  private buildCorridors() {
    // Tunnel / underpass between central and west
    this.solid(0.5, 3.5, 20, -20, 1.75, -5, CONC, 0.88);
    this.solid(0.5, 3.5, 20, -12, 1.75, -5, CONC, 0.88);
    this.plat(8.5, 20, -16, 3.5, -5, CONC2, 0.9);

    // East corridor
    this.solid(20, 3, 0.5, 22, 1.5, 15, CONC2, 0.9);
    this.solid(20, 3, 0.5, 22, 1.5, 25, CONC2, 0.9);
    this.plat(20, 10, 22, 3, 20, CONC2, 0.9);

    // Footbridge between central and east
    this.plat(3, 22, 15, 4.5, 8, CONC2);
    this.solid(0.25, 1.2, 22, 13.6, 4.2, 8, CONC2);
    this.solid(0.25, 1.2, 22, 16.4, 4.2, 8, CONC2);
    this.rampZ(2.8, 0.22, 5, 15, 2.25, -2, Math.atan2(4.5, 5), CONC2);
    this.rampZ(2.8, 0.22, 5, 15, 2.25, 18, Math.atan2(4.5, 5), CONC2);
  }

  // ── COVER OBJECTS ─────────────────────────────────────────────────────────
  private buildCoverObjects() {
    const covers = [
      [-15, 8], [20, -5], [-5, 22], [12, 15], [-22, 5],
      [28, -28], [-18, -25], [8, -8], [30, 30], [-30, -30],
    ] as [number,number][];

    for (const [cx, cz] of covers) {
      const type = Math.floor(Math.random() * 4);
      switch (type) {
        case 0: // Sandbag wall
          this.solid(3.5, 0.75, 0.5, cx, 0.38, cz, KHAKI, 0.97);
          this.solid(3.5, 0.75, 0.5, cx, 1.13, cz, KHAKI, 0.97);
          break;
        case 1: // Low concrete block
          this.solid(2, 0.9, 1.5, cx, 0.45, cz, CONC2, 0.9);
          break;
        case 2: // Barrel pair
          this.addBarrel(cx, 0, cz, RUST);
          this.addBarrel(cx + 0.65, 0, cz + 0.3, this.shade(RUST, 15));
          break;
        case 3: // Rubble pile (cylinder)
          this.solidCyl(0.8, 1.2, 0.6, 10, cx, 0.3, cz, CONC2, 1.0);
          break;
      }
    }

    // Long defensive barrier row
    for (let i = -3; i <= 3; i++) {
      this.solid(2.5, 1.5, 0.5, i * 3.5 - 15, 0.75, -20, CONC, 0.88);
    }

    // T-wall cluster near central
    this.solid(0.5, 3.2, 3.2, 18, 1.6, -18, CONC, 0.88);
    this.solid(2.5, 0.5, 3.2, 18, 3.45, -18, CONC, 0.88);
    this.solid(0.5, 3.2, 3.2, 22, 1.6, -18, CONC, 0.88);
    this.solid(2.5, 0.5, 3.2, 22, 3.45, -18, CONC, 0.88);
  }

  // ── MILITARY PROPS ────────────────────────────────────────────────────────
  private buildMilitaryProps() {
    // Artillery piece (decorative)
    this.solidCyl(0.22, 0.28, 4.5, 12, 30, 0.8, -5, METAL, 0.6, 0.6);
    this.solid(2.0, 1.2, 3.0, 30, 0.6, -5, OLIVE2, 0.88);
    // Ammo crate stack near artillery
    for (let i = 0; i < 3; i++) {
      this.solid(0.8, 0.6, 0.6, 32 + i * 0.9, 0.3 + Math.floor(i / 2) * 0.6, -6, WOOD2, 0.98);
    }

    // Radar dish (cone + cylinder)
    this.solidCyl(0.15, 0.15, 5, 8, -40, 2.5, 30, METAL, 0.6, 0.8);
    this.solidCyl(3.0, 0.1, 0.4, 16, -40, 5.2, 30, this.shade(METAL, 20), 0.55, 0.6);

    // Comm tower (lattice style with cylinders)
    const towerX = 45, towerZ = -48;
    this.solidCyl(0.3, 0.5, 18, 12, towerX, 9, towerZ, METAL, 0.7, 0.8);
    for (let i = 0; i < 5; i++) {
      const y = 2 + i * 3;
      this.decoCyl(0.06, 5.5, 8, towerX, y, towerZ, METAL, 0.65, 0.7);
    }
    // Blinking light
    const blinkLight = new THREE.PointLight(0xff2200, 2.0, 8);
    blinkLight.position.set(towerX, 18.5, towerZ);
    this.scene.add(blinkLight);

    // Helicopter crash site
    this.solid(5, 0.6, 12, -45, 0.3, 25, OLIVE, 0.88, 0.2); // fuselage
    this.solid(1.2, 0.4, 1.2, -40.5, 0.4, 25, DARK, 0.5, 0.4); // cockpit
    // Rotor blade
    this.deco(16, 0.08, 0.5, -45, 1.2, 25, OLIVE2, 0.85);
    this.deco(0.5, 0.08, 16, -45, 1.0, 25, OLIVE2, 0.85);
    // Debris
    for (let i = 0; i < 6; i++) {
      this.deco(0.3 + Math.random() * 0.8, 0.08 + Math.random() * 0.2, 0.3 + Math.random() * 0.8,
        -45 + (Math.random() - 0.5) * 12, 0.1, 25 + (Math.random() - 0.5) * 12,
        this.shade(OLIVE2, (Math.random() - 0.5) * 40), 0.9, Math.random() * 0.3);
    }
    const fireLight = new THREE.PointLight(0xff4400, 3.5, 18, 1.5);
    fireLight.position.set(-43, 1.5, 22); this.scene.add(fireLight);
  }

  // ── DECORATIONS ───────────────────────────────────────────────────────────
  private buildDecorations() {
    // Lamp posts along central road
    for (let i = -3; i <= 3; i++) {
      const lx = 5;
      this.solidCyl(0.08, 0.1, 7, 8, lx, 3.5, i * 16, METAL, 0.7, 0.8);
      // Crossbar
      this.deco(2.5, 0.08, 0.08, lx + 1.2, 7.0, i * 16, METAL, 0.7, 0.8);
      const lamp = new THREE.PointLight(0xfff5cc, 1.5, 18, 1.8);
      lamp.position.set(lx + 2.4, 7.0, i * 16); this.scene.add(lamp);

      // Other side
      this.solidCyl(0.08, 0.1, 7, 8, -lx, 3.5, i * 16, METAL, 0.7, 0.8);
      this.deco(2.5, 0.08, 0.08, -lx - 1.2, 7.0, i * 16, METAL, 0.7, 0.8);
      const lamp2 = new THREE.PointLight(0xfff5cc, 1.5, 18, 1.8);
      lamp2.position.set(-lx - 2.4, 7.0, i * 16); this.scene.add(lamp2);
    }

    // Shipping containers
    for (const [cx, cz, ry] of [[15, -35, 0.2], [-25, 18, 0], [40, 35, 1.5]] as [number,number,number][]) {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: [0x2244aa, 0x883311, 0x224422][Math.floor(Math.random() * 3)], roughness: 0.85, metalness: 0.4 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(6.1, 2.6, 2.4), mat);
      body.position.y = 1.3; body.castShadow = body.receiveShadow = true;
      g.add(body);
      // Corrugation ribs (boxes)
      for (let i = 0; i < 8; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 2.42), new THREE.MeshStandardMaterial({ color: this.shade(0x222222, 10), roughness: 0.7, metalness: 0.6 }));
        rib.position.set(-2.8 + i * 0.8, 1.3, 0); g.add(rib);
      }
      g.position.set(cx, 0, cz); g.rotation.y = ry;
      g.updateMatrixWorld(true); this.scene.add(g);
      this.walls.push({ mesh: body, aabb: new THREE.Box3().setFromObject(g) });
    }
  }

  // ── INSTANCED VEGETATION ──────────────────────────────────────────────────
  private buildInstancedVegetation() {
    // Dead trees using high-poly cylinders
    const trunkMat  = new THREE.MeshStandardMaterial({ color: 0x3a2810, roughness: 1, metalness: 0 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2a4a15, roughness: 1, metalness: 0, transparent: true, opacity: 0.9 });

    const treePositions = [
      [-30, -5], [-32, 10], [-28, -20], [55, -25], [58, 10],
      [-10, 55], [15, 58], [-20, 58], [55, 40], [-52, 30],
    ] as [number, number][];

    for (const [tx, tz] of treePositions) {
      const h = 4 + Math.random() * 4;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, h, 10), trunkMat);
      trunk.position.set(tx, h / 2, tz); trunk.castShadow = true; this.scene.add(trunk);

      // Foliage (stacked cones)
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.8 - i * 0.4, 2.2, 8), foliageMat);
        cone.position.set(tx, h + i * 1.4 - 0.3, tz); cone.castShadow = true; this.scene.add(cone);
      }
    }

    // Desert shrubs (low spheres)
    const shrubMat = new THREE.MeshStandardMaterial({ color: 0x5a6a30, roughness: 1.0 });
    for (let i = 0; i < 30; i++) {
      const sx = (Math.random() - 0.5) * 140;
      const sz = (Math.random() - 0.5) * 140;
      if (Math.abs(sx) < 20 && Math.abs(sz) < 20) continue;
      const r = 0.3 + Math.random() * 0.5;
      const shrub = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), shrubMat);
      shrub.position.set(sx, r * 0.7, sz); shrub.castShadow = true; this.scene.add(shrub);
    }

    // Rocks scattered around map
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x7a7060, roughness: 1.0 });
    for (let i = 0; i < 40; i++) {
      const rx = (Math.random() - 0.5) * 155;
      const rz = (Math.random() - 0.5) * 155;
      if (Math.abs(rx) < 5 && Math.abs(rz) < 5) continue;
      const rw = 0.4 + Math.random() * 1.2;
      const rh = 0.2 + Math.random() * 0.6;
      const rd = 0.4 + Math.random() * 1.0;
      const rock = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), rockMat);
      rock.position.set(rx, rh / 2, rz);
      rock.rotation.y = Math.random() * Math.PI;
      rock.castShadow = rock.receiveShadow = true;
      this.scene.add(rock);
    }
  }
}
