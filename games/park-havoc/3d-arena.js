// Park Havoc 3D — Sunlit Low-Poly Destructible 3D Public Park Arena
import * as THREE from "./vendor/three.module.min.js";

export const ARENA_SIZE = 130;
export const ARENA_HALF = ARENA_SIZE / 2;
export const PLAY_LIMIT = 60;
const SEG = 72;
const GRID = SEG + 1;

function makeSignTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#5c3b20";
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = "#d9a05b";
  ctx.lineWidth = 14;
  ctx.strokeRect(12, 12, 488, 232);
  ctx.fillStyle = "#f7e7c8";
  ctx.font = "900 54px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("HAVOC PARK", 256, 118);
  ctx.fillStyle = "#ffd166";
  ctx.font = "700 32px system-ui, sans-serif";
  ctx.fillText("KEEP IT CLEAN", 256, 182);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ParkArena3D {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.heights = new Float32Array(GRID * GRID);
    this.craterCount = 0;
    this.craterHistory = [];
    this.maxDepression = 0;
    this.props = [];
    this.propsById = new Map();
    this.clouds = [];
    this.fountainDrops = [];
    this.fountainAlive = true;

    this._buildSkyAndCity();
    this._buildGround();
    this._buildPerimeter();
    this._buildProps();
  }

  _buildSkyAndCity() {
    // Gradient Sky Dome
    const skyGeo = new THREE.SphereGeometry(260, 20, 14);
    const pos = skyGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const topCol = new THREE.Color("#2b88e6");
    const midCol = new THREE.Color("#8fd3ff");
    const botCol = new THREE.Color("#e4f4ff");
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.max(0, Math.min(1, (y + 30) / 230));
      if (t < 0.35) tmp.copy(botCol).lerp(midCol, t / 0.35);
      else tmp.copy(midCol).lerp(topCol, (t - 0.35) / 0.65);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    skyGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false });
    this.root.add(new THREE.Mesh(skyGeo, skyMat));

    // Low-poly drifting clouds
    const cloudMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const s = 3.2 + ((i * 7 + p * 3) % 4);
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), cloudMat);
        m.position.set((p - puffs / 2) * 3.8, (p % 2) * 1.1, ((p * 3) % 3 - 1) * 2.2);
        m.scale.set(1.3, 0.7, 1.0);
        g.add(m);
      }
      const ang = (i / 14) * Math.PI * 2;
      const rad = 55 + (i % 4) * 28;
      g.position.set(Math.cos(ang) * rad, 48 + (i % 3) * 8, Math.sin(ang) * rad);
      this.root.add(g);
      this.clouds.push({ group: g, speed: 0.6 + (i % 4) * 0.25 });
    }

    // Distant city skyline ring around the park
    const bldgCols = ["#8ca3bf", "#7b93b0", "#9cb2cc", "#6d84a3", "#a7bcd4"];
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2 + (i % 2) * 0.04;
      const dist = 92 + (i % 3) * 16;
      const w = 9 + (i % 5) * 3.5;
      const d = 9 + ((i * 3) % 4) * 3;
      const h = 18 + ((i * 11) % 38);
      const mat = new THREE.MeshStandardMaterial({
        color: bldgCols[i % bldgCols.length],
        roughness: 0.85,
        flatShading: true,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(Math.cos(ang) * dist, h / 2 - 2, Math.sin(ang) * dist);
      mesh.rotation.y = -ang;
      this.root.add(mesh);
    }
  }

  _buildGround() {
    this.groundGeo = new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE, SEG, SEG);
    this.groundGeo.rotateX(-Math.PI / 2);

    const pos = this.groundGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const isCenterPlaza = r < 12.2;
      const isCrossPath = (Math.abs(x) < 3.4 || Math.abs(z) < 3.4) && r < 60;
      const isRingPath = r > 33 && r < 38.5;

      if (isCenterPlaza || isCrossPath || isRingPath) {
        const shade = 0.94 + Math.sin(x * 0.4) * Math.cos(z * 0.4) * 0.04;
        c.setRGB(0.79 * shade, 0.76 * shade, 0.69 * shade);
      } else {
        const patch = Math.sin(x * 0.13) * Math.cos(z * 0.13) * 0.05;
        c.setRGB(0.28 + patch, 0.71 + patch * 1.1, 0.31 + patch * 0.6);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      this.heights[i] = 0;
    }

    this.groundGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.groundGeo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
    this.groundMesh = new THREE.Mesh(this.groundGeo, mat);
    this.groundMesh.receiveShadow = true;
    this.root.add(this.groundMesh);
  }

  _buildPerimeter() {
    const wallMat = new THREE.MeshStandardMaterial({ color: "#b6afa3", roughness: 0.9, flatShading: true });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: "#2d7d3a", roughness: 0.9, flatShading: true });
    const s = ARENA_HALF - 0.8;
    const sides = [
      [0, -s, ARENA_SIZE, 2.6, 1.8],
      [0, s, ARENA_SIZE, 2.6, 1.8],
      [-s, 0, 1.8, 2.6, ARENA_SIZE],
      [s, 0, 1.8, 2.6, ARENA_SIZE],
    ];
    for (const [x, z, w, h, d] of sides) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      wall.position.set(x, h / 2 - 0.2, z);
      wall.receiveShadow = true;
      wall.castShadow = true;
      this.root.add(wall);

      const hedge = new THREE.Mesh(new THREE.BoxGeometry(w > 5 ? w - 1 : 2.6, 1.8, d > 5 ? d - 1 : 2.6), hedgeMat);
      hedge.position.set(x, h + 0.5, z);
      hedge.castShadow = true;
      this.root.add(hedge);
    }
  }

  _registerProp({ id, kind, material, x, z, radius, height, hp, group, colorHex, accentHex }) {
    group.position.set(x, this.getGroundY(x, z), z);
    group.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    this.root.add(group);
    const prop = {
      id,
      kind,
      material,
      x,
      z,
      radius,
      height,
      hp,
      maxHp: hp,
      destroyed: false,
      shakeTimer: 0,
      group,
      colorHex,
      accentHex,
    };
    this.props.push(prop);
    this.propsById.set(id, prop);
    return prop;
  }

  _buildProps() {
    // 1. Central Multi-Tier Stone Water Fountain
    {
      const g = new THREE.Group();
      const stoneMat = new THREE.MeshStandardMaterial({ color: "#d5cfc2", roughness: 0.85, flatShading: true });
      const waterMat = new THREE.MeshStandardMaterial({
        color: "#38bdf8",
        emissive: "#0c4a6e",
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.1,
      });
      const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(5.3, 5.6, 1.1, 10), stoneMat);
      baseRing.position.y = 0.55;
      g.add(baseRing);

      const pool = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.35, 10), waterMat);
      pool.position.y = 0.98;
      g.add(pool);

      const col1 = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 2.3, 8), stoneMat);
      col1.position.y = 2.0;
      g.add(col1);

      const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 1.2, 0.7, 10), stoneMat);
      bowl1.position.y = 3.1;
      g.add(bowl1);

      const col2 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 1.5, 8), stoneMat);
      col2.position.y = 4.0;
      g.add(col2);

      const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 0.6, 0.5, 8), stoneMat);
      bowl2.position.y = 4.8;
      g.add(bowl2);

      // Animated water droplets
      const dropMat = new THREE.MeshBasicMaterial({ color: "#bae6fd" });
      const dropGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
      for (let i = 0; i < 20; i++) {
        const d = new THREE.Mesh(dropGeo, dropMat);
        g.add(d);
        this.fountainDrops.push({
          mesh: d,
          ang: (i / 20) * Math.PI * 2,
          phase: (i * 0.19) % 1,
          rad: 1.2 + (i % 3) * 0.8,
        });
      }

      this._registerProp({
        id: "fountain_main",
        kind: "fountain",
        material: "stone",
        x: 0,
        z: 0,
        radius: 5.5,
        height: 5.2,
        hp: 150,
        group: g,
        colorHex: "#d5cfc2",
        accentHex: "#38bdf8",
      });
    }

    // 2. White-Columned Park Gazebo
    {
      const g = new THREE.Group();
      const whiteMat = new THREE.MeshStandardMaterial({ color: "#f4f6f9", roughness: 0.7, flatShading: true });
      const roofMat = new THREE.MeshStandardMaterial({ color: "#2b6f7a", roughness: 0.75, flatShading: true });
      const floorMat = new THREE.MeshStandardMaterial({ color: "#c2b8a3", roughness: 0.9, flatShading: true });

      const deck = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 0.7, 8), floorMat);
      deck.position.y = 0.35;
      g.add(deck);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 3.8, 6), whiteMat);
        col.position.set(Math.cos(a) * 4.5, 2.55, Math.sin(a) * 4.5);
        g.add(col);
      }

      const ring = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 0.45, 8), whiteMat);
      ring.position.y = 4.55;
      g.add(ring);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(6.1, 2.5, 8), roofMat);
      roof.position.y = 5.95;
      g.add(roof);

      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: "#ffd166", metalness: 0.4, roughness: 0.4 }));
      finial.position.y = 7.35;
      g.add(finial);

      this._registerProp({
        id: "gazebo_1",
        kind: "gazebo",
        material: "wood",
        x: -22,
        z: -20,
        radius: 5.7,
        height: 7.2,
        hp: 135,
        group: g,
        colorHex: "#f4f6f9",
        accentHex: "#2b6f7a",
      });
    }

    // 3. Bronze Park Statue on Stone Pedestal
    {
      const g = new THREE.Group();
      const stoneMat = new THREE.MeshStandardMaterial({ color: "#cfc9bc", roughness: 0.85, flatShading: true });
      const bronzeMat = new THREE.MeshStandardMaterial({ color: "#9c6d3b", metalness: 0.55, roughness: 0.42, flatShading: true });

      const ped1 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.0, 3.6), stoneMat);
      ped1.position.y = 0.5;
      g.add(ped1);
      const ped2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 2.4), stoneMat);
      ped2.position.y = 2.0;
      g.add(ped2);
      const figBody = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.8, 0.8), bronzeMat);
      figBody.position.y = 3.9;
      g.add(figBody);
      const figHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), bronzeMat);
      figHead.position.y = 5.25;
      g.add(figHead);
      const raisedArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.4, 0.32), bronzeMat);
      raisedArm.position.set(0.75, 4.9, 0);
      raisedArm.rotation.z = -0.35;
      g.add(raisedArm);

      this._registerProp({
        id: "statue_1",
        kind: "statue",
        material: "stone",
        x: 22,
        z: -20,
        radius: 2.5,
        height: 5.8,
        hp: 105,
        group: g,
        colorHex: "#cfc9bc",
        accentHex: "#9c6d3b",
      });
    }

    // 4. Wooden "HAVOC PARK · KEEP IT CLEAN" Sign
    {
      const g = new THREE.Group();
      const postMat = new THREE.MeshStandardMaterial({ color: "#6b4423", roughness: 0.9, flatShading: true });
      const signTex = makeSignTexture();
      const boardMat = [
        postMat, postMat, postMat, postMat,
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 }),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 }),
      ];
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.3, 0.32), postMat);
      pL.position.set(-1.9, 1.65, 0);
      g.add(pL);
      const pR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.3, 0.32), postMat);
      pR.position.set(1.9, 1.65, 0);
      g.add(pR);
      const board = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.0, 0.24), boardMat);
      board.position.set(0, 2.25, 0);
      g.add(board);

      this._registerProp({
        id: "sign_1",
        kind: "sign",
        material: "wood",
        x: 0,
        z: 24,
        radius: 2.4,
        height: 3.4,
        hp: 55,
        group: g,
        colorHex: "#6b4423",
        accentHex: "#ffd166",
      });
    }

    // 5. Low-Poly Oak & Pine Trees (18 trees)
    const treeCoords = [
      [-14, 15, "oak"], [14, 15, "pine"], [-18, 28, "pine"], [18, 28, "oak"],
      [-32, 12, "oak"], [32, 12, "pine"], [-32, -10, "pine"], [32, -10, "oak"],
      [-14, -32, "oak"], [14, -32, "pine"], [-44, -24, "pine"], [44, -24, "oak"],
      [-44, 24, "oak"], [44, 24, "pine"], [-26, 46, "pine"], [26, 46, "oak"],
      [-26, -46, "oak"], [26, -46, "pine"],
    ];
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#6e472b", roughness: 0.92, flatShading: true });
    const oakMat = new THREE.MeshStandardMaterial({ color: "#36a64c", roughness: 0.85, flatShading: true });
    const pineMat = new THREE.MeshStandardMaterial({ color: "#247d42", roughness: 0.85, flatShading: true });

    treeCoords.forEach(([x, z, type], idx) => {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 3.2, 6), trunkMat);
      trunk.position.y = 1.6;
      g.add(trunk);

      if (type === "pine") {
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.7, 3.4, 7), pineMat);
        c1.position.y = 3.8;
        g.add(c1);
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.0, 7), pineMat);
        c2.position.y = 5.6;
        g.add(c2);
        const c3 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.2, 7), pineMat);
        c3.position.y = 7.2;
        g.add(c3);
      } else {
        const k1 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 0), oakMat);
        k1.position.set(0, 4.7, 0);
        g.add(k1);
        const k2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 0), oakMat);
        k2.position.set(1.3, 4.0, 0.8);
        g.add(k2);
        const k3 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 0), oakMat);
        k3.position.set(-1.2, 4.2, -0.7);
        g.add(k3);
      }

      this._registerProp({
        id: `tree_${idx}`,
        kind: type === "pine" ? "pine_tree" : "oak_tree",
        material: "wood",
        x,
        z,
        radius: 2.3,
        height: 7.5,
        hp: 65,
        group: g,
        colorHex: "#6e472b",
        accentHex: type === "pine" ? "#247d42" : "#36a64c",
      });
    });

    // 6. Wooden Park Benches (10 benches)
    const benchCoords = [
      [-9, 9, Math.PI / 4], [9, 9, -Math.PI / 4], [-9, -9, (3 * Math.PI) / 4], [9, -9, -(3 * Math.PI) / 4],
      [-6.5, 19, Math.PI / 2], [6.5, 19, -Math.PI / 2], [-6.5, -19, Math.PI / 2], [6.5, -19, -Math.PI / 2],
      [-19, 6.5, 0], [19, 6.5, 0],
    ];
    const woodBenchMat = new THREE.MeshStandardMaterial({ color: "#9e6231", roughness: 0.85, flatShading: true });
    const ironMat = new THREE.MeshStandardMaterial({ color: "#2d3748", metalness: 0.5, roughness: 0.6 });

    benchCoords.forEach(([x, z, rot], idx) => {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 0.9), woodBenchMat);
      seat.position.y = 0.72;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.75, 0.16), woodBenchMat);
      back.position.set(0, 1.18, -0.38);
      back.rotation.x = -0.15;
      g.add(back);
      for (const lx of [-1.1, 1.1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.8), ironMat);
        leg.position.set(lx, 0.36, 0);
        g.add(leg);
      }
      g.rotation.y = rot;

      this._registerProp({
        id: `bench_${idx}`,
        kind: "bench",
        material: "wood",
        x,
        z,
        radius: 1.6,
        height: 1.5,
        hp: 40,
        group: g,
        colorHex: "#9e6231",
        accentHex: "#2d3748",
      });
    });

    // 7. Victorian Lamp Posts (8 lamps)
    const lampCoords = [
      [-5.5, 13], [5.5, 13], [-5.5, -13], [5.5, -13],
      [-13, -5.5], [13, -5.5], [-13, 5.5], [13, 5.5],
    ];
    const glowMat = new THREE.MeshStandardMaterial({
      color: "#fff3b0",
      emissive: "#ffb703",
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });

    lampCoords.forEach(([x, z], idx) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.8, 6), ironMat);
      base.position.y = 0.4;
      g.add(base);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 4.4, 6), ironMat);
      pole.position.y = 2.6;
      g.add(pole);
      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), glowMat);
      lantern.position.y = 5.05;
      g.add(lantern);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.38, 6), ironMat);
      cap.position.y = 5.55;
      g.add(cap);

      this._registerProp({
        id: `lamp_${idx}`,
        kind: "lamp",
        material: "metal",
        x,
        z,
        radius: 0.9,
        height: 5.6,
        hp: 45,
        group: g,
        colorHex: "#2d3748",
        accentHex: "#ffd166",
      });
    });

    // 8. Park Trash Bins (6 bins)
    const binCoords = [[-11, 10], [11, 10], [-11, -10], [11, -10], [-7, 25], [7, 25]];
    const binMat = new THREE.MeshStandardMaterial({ color: "#2d6a4f", roughness: 0.6, metalness: 0.3, flatShading: true });
    binCoords.forEach(([x, z], idx) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.4, 1.15, 8), binMat);
      body.position.y = 0.58;
      g.add(body);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.18, 8), ironMat);
      lid.position.y = 1.2;
      g.add(lid);

      this._registerProp({
        id: `bin_${idx}`,
        kind: "bin",
        material: "metal",
        x,
        z,
        radius: 0.85,
        height: 1.4,
        hp: 35,
        group: g,
        colorHex: "#2d6a4f",
        accentHex: "#2d3748",
      });
    });
  }

  getGroundY(x, z) {
    const fx = ((x + ARENA_HALF) / ARENA_SIZE) * SEG;
    const fz = ((z + ARENA_HALF) / ARENA_SIZE) * SEG;
    const ix = Math.max(0, Math.min(SEG - 1, Math.floor(fx)));
    const iz = Math.max(0, Math.min(SEG - 1, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - ix));
    const tz = Math.max(0, Math.min(1, fz - iz));

    const h00 = this.heights[iz * GRID + ix];
    const h10 = this.heights[iz * GRID + ix + 1];
    const h01 = this.heights[(iz + 1) * GRID + ix];
    const h11 = this.heights[(iz + 1) * GRID + ix + 1];

    const hx0 = h00 + (h10 - h00) * tx;
    const hx1 = h01 + (h11 - h01) * tx;
    return hx0 + (hx1 - hx0) * tz;
  }

  carveCrater(cx, cz, radius, depth = 2.0, record = true) {
    const pos = this.groundGeo.attributes.position;
    const col = this.groundGeo.attributes.color;
    const rOuter = radius * 1.18;
    const scorch = new THREE.Color("#2b211a");
    const rimDirt = new THREE.Color("#6b533b");
    const cur = new THREE.Color();

    let changed = false;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const d = Math.hypot(vx - cx, vz - cz);
      if (d > rOuter) continue;
      changed = true;

      let h = this.heights[i];
      if (d < radius) {
        const t = 1 - d / radius;
        const bowl = depth * (t * t * 0.85 + t * 0.15);
        h = Math.max(-9.5, h - bowl);
        cur.setRGB(col.getX(i), col.getY(i), col.getZ(i));
        cur.lerp(scorch, Math.min(0.88, t * 0.95));
        col.setXYZ(i, cur.r, cur.g, cur.b);
      } else {
        const rt = 1 - (d - radius) / (rOuter - radius);
        h = Math.min(2.2, h + depth * 0.08 * rt);
        cur.setRGB(col.getX(i), col.getY(i), col.getZ(i));
        cur.lerp(rimDirt, rt * 0.45);
        col.setXYZ(i, cur.r, cur.g, cur.b);
      }

      this.heights[i] = h;
      pos.setY(i, h);
      if (-h > this.maxDepression) this.maxDepression = -h;
    }

    if (changed) {
      pos.needsUpdate = true;
      col.needsUpdate = true;
      this.groundGeo.computeVertexNormals();
      // Keep surviving props seated on the new ground height
      for (const p of this.props) {
        if (!p.destroyed && Math.hypot(p.x - cx, p.z - cz) < rOuter + p.radius) {
          p.group.position.y = this.getGroundY(p.x, p.z);
        }
      }
    }

    if (record) {
      this.craterCount += 1;
      this.craterHistory.push({ x: cx, z: cz, r: radius, depth });
    }
  }

  damageProp(prop, dmg, vfx, audio, onDestroy) {
    if (!prop || prop.destroyed) return false;
    prop.hp -= dmg;
    prop.shakeTimer = 0.22;
    if (prop.hp <= 0) {
      prop.destroyed = true;
      if (prop.id === "fountain_main") this.fountainAlive = false;
      this.root.remove(prop.group);
      if (vfx) vfx.spawnPropDebris(prop, this.getGroundY(prop.x, prop.z));
      if (audio) audio.playPropBreak(prop.material);
      if (onDestroy) onDestroy(prop.id);
      return true;
    }
    return false;
  }

  destroyPropById(propId, vfx, audio) {
    const prop = this.propsById.get(propId);
    if (!prop || prop.destroyed) return false;
    prop.hp = 0;
    return this.damageProp(prop, 999, vfx, audio, null);
  }

  damagePropsInRadius(cx, cz, radius, dmg, vfx, audio, onDestroy) {
    let broken = 0;
    for (const p of this.props) {
      if (p.destroyed) continue;
      const d = Math.hypot(p.x - cx, p.z - cz) - p.radius * 0.6;
      if (d <= radius) {
        const mult = Math.max(0.35, 1 - Math.max(0, d) / (radius + 0.01));
        if (this.damageProp(p, dmg * mult, vfx, audio, onDestroy)) broken++;
      }
    }
    return broken;
  }

  getDestroyedPropCount() {
    let n = 0;
    for (const p of this.props) if (p.destroyed) n++;
    return n;
  }

  resolvePropCollision(x, z, actorRadius) {
    let rx = x;
    let rz = z;
    for (const p of this.props) {
      if (p.destroyed) continue;
      const dx = rx - p.x;
      const dz = rz - p.z;
      const dist = Math.hypot(dx, dz);
      const minD = p.radius * 0.72 + actorRadius;
      if (dist > 0.001 && dist < minD) {
        const push = minD - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      }
    }
    rx = Math.max(-PLAY_LIMIT, Math.min(PLAY_LIMIT, rx));
    rz = Math.max(-PLAY_LIMIT, Math.min(PLAY_LIMIT, rz));
    return { x: rx, z: rz };
  }

  update(dt, time) {
    for (const c of this.clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 165) c.group.position.x = -165;
    }

    if (this.fountainAlive) {
      for (const d of this.fountainDrops) {
        const t = (time * 0.9 + d.phase) % 1;
        const r = d.rad * t;
        const y = 5.0 + Math.sin(t * Math.PI) * 1.6 - t * t * 3.8;
        d.mesh.position.set(Math.cos(d.ang) * r, Math.max(1.1, y), Math.sin(d.ang) * r);
      }
    }

    for (const p of this.props) {
      if (p.destroyed || p.shakeTimer <= 0) continue;
      p.shakeTimer = Math.max(0, p.shakeTimer - dt);
      const s = p.shakeTimer * 0.8;
      p.group.position.x = p.x + Math.sin(time * 60) * s;
      p.group.position.z = p.z + Math.cos(time * 54) * s;
      if (p.shakeTimer === 0) {
        p.group.position.x = p.x;
        p.group.position.z = p.z;
      }
    }
  }

  dispose() {
    this.scene.remove(this.root);
  }
}
