// Park Havoc 3D v1.2.0 — 6x Expanded (320x320m) Mockup-Grade Destructible Public Park
import * as THREE from "./vendor/three.module.min.js";
import {
  createGroundDetailTexture,
  createCobbleTexture,
  createWoodTexture,
  createLimestoneTexture,
  createParkSignTexture,
  createBuildingTexture,
} from "./3d-textures.js";

export const ARENA_SIZE = 320; // 102,400 m^2 (~6.06x original 130x130m area!)
export const ARENA_HALF = ARENA_SIZE / 2;
export const PLAY_LIMIT = 152;
const SEG = 120;
const GRID = SEG + 1;

function baseHillHeight(x, z) {
  const r = Math.hypot(x, z);
  // Keep central plaza, east plaza, west arch plaza, and main cross paths flat
  if (r < 34) return 0;
  if (Math.abs(x) < 9 || Math.abs(z) < 9) return 0;
  if (Math.hypot(x - 95, z) < 22 || Math.hypot(x + 95, z) < 20) return 0;
  const blend = Math.min(1, Math.max(0, (r - 34) / 36));
  const wave =
    Math.sin(x * 0.042) * Math.cos(z * 0.038) * 2.4 +
    Math.sin((x + z) * 0.025) * 1.1;
  return Math.max(0, wave * blend);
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

    // Shared procedural PBR materials for crisp visuals + high FPS
    this.mats = {
      limestone: new THREE.MeshStandardMaterial({
        color: "#ece7dc",
        map: createLimestoneTexture(),
        roughness: 0.84,
        metalness: 0.04,
        flatShading: true,
      }),
      cobble: new THREE.MeshStandardMaterial({
        color: "#ded6c5",
        map: createCobbleTexture(8, 8),
        roughness: 0.9,
        metalness: 0.02,
      }),
      wood: new THREE.MeshStandardMaterial({
        color: "#a86b38",
        map: createWoodTexture(),
        roughness: 0.84,
        flatShading: true,
      }),
      trunk: new THREE.MeshStandardMaterial({ color: "#5c3b22", roughness: 0.92, flatShading: true }),
      oakA: new THREE.MeshStandardMaterial({ color: "#3da343", roughness: 0.82, flatShading: true }),
      oakB: new THREE.MeshStandardMaterial({ color: "#2d8739", roughness: 0.85, flatShading: true }),
      oakC: new THREE.MeshStandardMaterial({ color: "#57b847", roughness: 0.8, flatShading: true }),
      pineA: new THREE.MeshStandardMaterial({ color: "#226e3c", roughness: 0.86, flatShading: true }),
      pineB: new THREE.MeshStandardMaterial({ color: "#2d8246", roughness: 0.84, flatShading: true }),
      terracotta: new THREE.MeshStandardMaterial({ color: "#9e4a38", roughness: 0.72, metalness: 0.08, flatShading: true }),
      whiteColumn: new THREE.MeshStandardMaterial({ color: "#f6f4ee", roughness: 0.65, flatShading: true }),
      iron: new THREE.MeshStandardMaterial({ color: "#252f3d", metalness: 0.55, roughness: 0.5, flatShading: true }),
      bronze: new THREE.MeshStandardMaterial({ color: "#a37039", metalness: 0.6, roughness: 0.38, flatShading: true }),
      water: new THREE.MeshStandardMaterial({
        color: "#38bdf8",
        emissive: "#0369a1",
        emissiveIntensity: 0.45,
        roughness: 0.16,
        metalness: 0.15,
      }),
      lanternGlow: new THREE.MeshStandardMaterial({
        color: "#fff8cc",
        emissive: "#ffb703",
        emissiveIntensity: 1.45,
        roughness: 0.18,
      }),
      gold: new THREE.MeshStandardMaterial({ color: "#ffd166", metalness: 0.65, roughness: 0.3 }),
    };

    this._buildSkyHillsAndCity();
    this._buildGround();
    this._buildPerimeter();
    this._buildProps();
  }

  _buildSkyHillsAndCity() {
    // Rich sunlit azure-to-golden-horizon Sky Dome
    const skyGeo = new THREE.SphereGeometry(560, 24, 16);
    const pos = skyGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const topCol = new THREE.Color("#1f7ae0");
    const midCol = new THREE.Color("#73c2fb");
    const botCol = new THREE.Color("#e8f4ff");
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.max(0, Math.min(1, (y + 40) / 480));
      if (t < 0.32) tmp.copy(botCol).lerp(midCol, t / 0.32);
      else tmp.copy(midCol).lerp(topCol, (t - 0.32) / 0.68);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    skyGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.root.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));

    // Crisp faceted white low-poly clouds (matching mockup!)
    const cloudMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9, flatShading: true });
    const cloudGeo = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 24; i++) {
      const g = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const s = 5.5 + ((i * 7 + p * 3) % 6);
        const m = new THREE.Mesh(cloudGeo, cloudMat);
        m.position.set((p - puffs / 2) * 6.5, (p % 2) * 1.8, ((p * 3) % 3 - 1) * 3.5);
        m.scale.set(s * 1.35, s * 0.65, s);
        g.add(m);
      }
      const ang = (i / 24) * Math.PI * 2;
      const rad = 110 + (i % 4) * 58;
      g.position.set(Math.cos(ang) * rad, 85 + (i % 3) * 18, Math.sin(ang) * rad);
      this.root.add(g);
      this.clouds.push({ group: g, speed: 1.0 + (i % 4) * 0.35 });
    }

    // Rolling distant green hills ring (like the mockup horizon!)
    const hillMat1 = new THREE.MeshStandardMaterial({ color: "#4e9454", roughness: 0.92, flatShading: true });
    const hillMat2 = new THREE.MeshStandardMaterial({ color: "#3d7a47", roughness: 0.92, flatShading: true });
    const hillGeo = new THREE.ConeGeometry(1, 1, 7);
    for (let i = 0; i < 32; i++) {
      const ang = (i / 32) * Math.PI * 2;
      const dist = 205 + (i % 3) * 24;
      const r = 38 + (i % 4) * 14;
      const h = 22 + ((i * 7) % 24);
      const hill = new THREE.Mesh(hillGeo, i % 2 === 0 ? hillMat1 : hillMat2);
      hill.scale.set(r, h, r * 0.85);
      hill.position.set(Math.cos(ang) * dist, h * 0.35 - 4, Math.sin(ang) * dist);
      hill.rotation.y = ang;
      this.root.add(hill);
    }

    // Distant city skyline ring with subtle procedural window lights
    const bldgTex = createBuildingTexture();
    const bldgCols = ["#8aa2be", "#778faa", "#9ab0ca", "#6b829e"];
    const bldgMats = bldgCols.map((c) => new THREE.MeshStandardMaterial({ color: c, map: bldgTex, roughness: 0.82, flatShading: true }));
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 44; i++) {
      const ang = (i / 44) * Math.PI * 2 + (i % 2) * 0.03;
      const dist = 265 + (i % 3) * 32;
      const w = 16 + (i % 5) * 6;
      const d = 16 + ((i * 3) % 4) * 5;
      const h = 36 + ((i * 13) % 72);
      const mesh = new THREE.Mesh(boxGeo, bldgMats[i % bldgMats.length]);
      mesh.scale.set(w, h, d);
      mesh.position.set(Math.cos(ang) * dist, h / 2 - 4, Math.sin(ang) * dist);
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
      const h = baseHillHeight(x, z);
      pos.setY(i, h);
      this.heights[i] = h;

      const r = Math.hypot(x, z);
      const isCenterPlaza = r < 25;
      const isEastPlaza = Math.hypot(x - 95, z) < 18;
      const isWestPlaza = Math.hypot(x + 95, z) < 16;
      const isCrossPath = (Math.abs(x) < 5.2 || Math.abs(z) < 5.2) && r < 148;
      const isRingPath = r > 76 && r < 83;

      if (isCenterPlaza || isEastPlaza || isWestPlaza || isCrossPath || isRingPath) {
        const shade = 0.92 + Math.sin(x * 0.45) * Math.cos(z * 0.45) * 0.05;
        c.setRGB(0.81 * shade, 0.77 * shade, 0.68 * shade);
      } else {
        const patch = Math.sin(x * 0.08) * Math.cos(z * 0.08) * 0.055;
        const hillBoost = h * 0.015;
        c.setRGB(0.28 + patch + hillBoost, 0.68 + patch * 1.15 + hillBoost, 0.29 + patch * 0.6);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    this.groundGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: createGroundDetailTexture(),
      roughness: 0.9,
      metalness: 0.02,
      flatShading: true,
    });
    this.groundMesh = new THREE.Mesh(this.groundGeo, groundMat);
    this.groundMesh.receiveShadow = true;
    this.root.add(this.groundMesh);

    // Crisp cobblestone plaza inlay around the central fountain (matching mockup!)
    const plazaDisc = new THREE.Mesh(new THREE.CylinderGeometry(23.5, 24.0, 0.16, 24), this.mats.cobble);
    plazaDisc.position.set(0, 0.04, 0);
    plazaDisc.receiveShadow = true;
    this.root.add(plazaDisc);
  }

  _buildPerimeter() {
    const wallMat = this.mats.limestone;
    const hedgeMat = this.mats.pineA;
    const s = ARENA_HALF - 1.2;
    const sides = [
      [0, -s, ARENA_SIZE, 3.2, 2.2],
      [0, s, ARENA_SIZE, 3.2, 2.2],
      [-s, 0, 2.2, 3.2, ARENA_SIZE],
      [s, 0, 2.2, 3.2, ARENA_SIZE],
    ];
    for (const [x, z, w, h, d] of sides) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      wall.position.set(x, h / 2 - 0.2, z);
      wall.receiveShadow = true;
      wall.castShadow = true;
      this.root.add(wall);

      const hedge = new THREE.Mesh(new THREE.BoxGeometry(w > 5 ? w - 1 : 3.0, 2.2, d > 5 ? d - 1 : 3.0), hedgeMat);
      hedge.position.set(x, h + 0.7, z);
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
      id, kind, material, x, z, radius, height, hp, maxHp: hp,
      destroyed: false, shakeTimer: 0, group, colorHex, accentHex,
    };
    this.props.push(prop);
    this.propsById.set(id, prop);
    return prop;
  }

  _makeGazebo(id, x, z) {
    const g = new THREE.Group();
    // Stepped octagonal limestone base
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.6, 0.55, 8), this.mats.limestone);
    step1.position.y = 0.28;
    g.add(step1);
    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.7, 0.55, 8), this.mats.limestone);
    step2.position.y = 0.82;
    g.add(step2);

    // 8 Fluted white columns + balustrade rails
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const cx = Math.cos(a) * 5.3;
      const cz = Math.sin(a) * 5.3;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.4, 8), this.mats.whiteColumn);
      col.position.set(cx, 3.25, cz);
      g.add(col);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.3, 0.85), this.mats.limestone);
      cap.position.set(cx, 5.45, cz);
      g.add(cap);

      // Leave 2 open entryways (N & S)
      if (i !== 2 && i !== 6) {
        const na = ((i + 1) / 8) * Math.PI * 2;
        const mx = (cx + Math.cos(na) * 5.3) * 0.5;
        const mz = (cz + Math.sin(na) * 5.3) * 0.5;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.9, 0.24), this.mats.whiteColumn);
        rail.position.set(mx, 1.55, mz);
        rail.rotation.y = -a - Math.PI / 8 + Math.PI / 2;
        g.add(rail);
      }
    }

    // Ornate cornice ring + ribbed terracotta/copper domed roof (matching mockup!)
    const cornice = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.1, 0.55, 8), this.mats.limestone);
    cornice.position.y = 5.75;
    g.add(cornice);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(6.1, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52),
      this.mats.terracotta
    );
    dome.scale.set(1, 0.72, 1);
    dome.position.y = 5.95;
    g.add(dome);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.8, 6), this.mats.gold);
    spire.position.y = 10.9;
    g.add(spire);

    this._registerProp({
      id, kind: "gazebo", material: "stone", x, z,
      radius: 7.0, height: 10.5, hp: 170, group: g,
      colorHex: "#ece7dc", accentHex: "#9e4a38",
    });
  }

  _makeFountain(id, x, z) {
    const g = new THREE.Group();
    const outerRim = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.8, 1.0, 12), this.mats.limestone);
    outerRim.position.y = 0.5;
    g.add(outerRim);

    const pool1 = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.3, 12), this.mats.water);
    pool1.position.y = 0.96;
    g.add(pool1);

    // Tier 1
    const ped1 = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.7, 2.2, 10), this.mats.limestone);
    ped1.position.y = 1.95;
    g.add(ped1);
    const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 1.4, 0.8, 12), this.mats.limestone);
    bowl1.position.y = 3.1;
    g.add(bowl1);
    const pool2 = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.18, 12), this.mats.water);
    pool2.position.y = 3.45;
    g.add(pool2);

    // Tier 2
    const ped2 = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.1, 1.7, 10), this.mats.limestone);
    ped2.position.y = 4.25;
    g.add(ped2);
    const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 0.9, 0.6, 10), this.mats.limestone);
    bowl2.position.y = 5.15;
    g.add(bowl2);

    // Tier 3 spout
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.65, 1.3, 8), this.mats.limestone);
    spout.position.y = 6.0;
    g.add(spout);

    // Animated sparkling water arcs
    const dropMat = new THREE.MeshBasicMaterial({ color: "#e0f2fe" });
    const dropGeo = new THREE.OctahedronGeometry(0.22, 0);
    for (let i = 0; i < 28; i++) {
      const d = new THREE.Mesh(dropGeo, dropMat);
      g.add(d);
      this.fountainDrops.push({
        mesh: d,
        ang: (i / 28) * Math.PI * 2,
        phase: (i * 0.17) % 1,
        rad: i < 14 ? 2.2 : 4.2,
        topY: i < 14 ? 6.6 : 3.5,
      });
    }

    this._registerProp({
      id, kind: "fountain", material: "stone", x, z,
      radius: 6.5, height: 6.6, hp: 180, group: g,
      colorHex: "#ece7dc", accentHex: "#38bdf8",
    });
  }

  _makeStatue(id, x, z) {
    const g = new THREE.Group();
    const base1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.0, 4.6), this.mats.limestone);
    base1.position.y = 0.5;
    g.add(base1);
    const base2 = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.6, 3.0), this.mats.limestone);
    base2.position.y = 2.3;
    g.add(base2);
    const fig = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.9), this.mats.bronze);
    fig.position.y = 4.7;
    g.add(fig);
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), this.mats.bronze);
    head.position.y = 6.2;
    g.add(head);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.7, 0.38), this.mats.bronze);
    arm.position.set(0.88, 5.8, 0);
    arm.rotation.z = -0.35;
    g.add(arm);

    this._registerProp({
      id, kind: "statue", material: "stone", x, z,
      radius: 3.0, height: 6.8, hp: 120, group: g,
      colorHex: "#ece7dc", accentHex: "#a37039",
    });
  }

  _makeArch(id, x, z) {
    const g = new THREE.Group();
    for (const px of [-4.2, 4.2]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.6, 2.4), this.mats.limestone);
      pillar.position.set(px, 3.8, 0);
      g.add(pillar);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.2, 2.8), this.mats.limestone);
    lintel.position.set(0, 8.5, 0);
    g.add(lintel);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.7, 3.2), this.mats.terracotta);
    cap.position.set(0, 9.9, 0);
    g.add(cap);

    this._registerProp({
      id, kind: "arch", material: "stone", x, z,
      radius: 5.5, height: 10.2, hp: 190, group: g,
      colorHex: "#ece7dc", accentHex: "#9e4a38",
    });
  }

  _makeParkSign(id, x, z, rotY = 0, title = "HAVOC PARK", sub = "KEEP IT CLEAN") {
    const g = new THREE.Group();
    const tex = createParkSignTexture(title, sub);
    const boardMats = [
      this.mats.wood, this.mats.wood, this.mats.wood, this.mats.wood,
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }),
    ];
    for (const px of [-2.1, 2.1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.2, 0.36), this.mats.wood);
      post.position.set(px, 2.1, 0);
      g.add(post);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.6, 0.28), boardMats);
    board.position.set(0, 2.65, 0);
    g.add(board);
    g.rotation.y = rotY;

    this._registerProp({
      id, kind: "sign", material: "wood", x, z,
      radius: 2.5, height: 4.2, hp: 60, group: g,
      colorHex: "#5a3a1e", accentHex: "#24472c",
    });
  }

  _buildProps() {
    // ---- DISTRICT 1: CENTRAL PLAZA (Mockup Hero Composition!) ----
    this._makeFountain("fountain_main", 0, 0);
    this._makeGazebo("gazebo_main", 0, -24);
    this._makeParkSign("sign_main", -14, 15, 0.35, "HAVOC PARK", "KEEP IT CLEAN");

    // ---- DISTRICT 2: EAST STATUE & SECONDARY GAZEBO PLAZA ----
    this._makeGazebo("gazebo_east", 95, -14);
    this._makeStatue("statue_east", 95, 10);

    // ---- DISTRICT 3: WEST STONE ARCH & OAK GROVES ----
    this._makeArch("arch_west", -95, 0);
    this._makeStatue("statue_west", -76, -24);

    // ---- DISTRICT 4: NORTH PINE WOODS RANGER SIGN ----
    this._makeParkSign("sign_north", 0, -96, 0, "PINE WOODS", "WATCH FOR AIRSTRIKES");

    // ---- DISTRICT 5: SOUTH PICNIC MEADOW SIGN ----
    this._makeParkSign("sign_south", 0, 96, Math.PI, "SOUTH MEADOW", "HAVOC PARK");

    // Shared geometries for instanced-style fast rendering of ~135 trees, benches, lamps, bins!
    const trunkGeo = new THREE.CylinderGeometry(0.45, 0.85, 4.4, 7);
    const branchGeo = new THREE.CylinderGeometry(0.22, 0.38, 2.6, 6);
    const oakGeo = new THREE.IcosahedronGeometry(1, 0);
    const pine1Geo = new THREE.ConeGeometry(3.4, 4.2, 7);
    const pine2Geo = new THREE.ConeGeometry(2.6, 3.8, 7);
    const pine3Geo = new THREE.ConeGeometry(1.7, 3.0, 7);

    // 62 Lush Multi-Cluster Faceted Oak & Layered Pine Trees across all 5 districts
    const treeSpecs = [
      // Central Plaza Framing Oaks (like mockup left & right!)
      [-18, 12, "oak", 1.25], [18, 12, "oak", 1.25], [-20, -14, "oak", 1.15], [20, -14, "oak", 1.15],
      [-26, 26, "oak", 1.1], [26, 26, "oak", 1.1], [-28, -32, "pine", 1.15], [28, -32, "pine", 1.15],
      [-36, 12, "oak", 1.1], [36, 12, "oak", 1.1], [-36, -12, "oak", 1.05], [36, -12, "oak", 1.05],
      // North Pine Woods (14 pines)
      [-22, -62, "pine", 1.2], [22, -62, "pine", 1.2], [-46, -68, "pine", 1.15], [46, -68, "pine", 1.15],
      [-18, -88, "pine", 1.3], [18, -88, "pine", 1.3], [-42, -98, "pine", 1.25], [42, -98, "pine", 1.25],
      [-68, -82, "pine", 1.15], [68, -82, "pine", 1.15], [-24, -124, "pine", 1.3], [24, -124, "pine", 1.3],
      [-62, -122, "pine", 1.2], [62, -122, "pine", 1.2],
      // South Picnic Meadow (14 oaks & pines)
      [-24, 58, "oak", 1.2], [24, 58, "oak", 1.2], [-52, 64, "oak", 1.15], [52, 64, "oak", 1.15],
      [-20, 88, "oak", 1.25], [20, 88, "oak", 1.25], [-48, 96, "pine", 1.1], [48, 96, "pine", 1.1],
      [-74, 78, "oak", 1.2], [74, 78, "oak", 1.2], [-28, 126, "oak", 1.25], [28, 126, "oak", 1.25],
      [-68, 122, "pine", 1.15], [68, 122, "pine", 1.15],
      // East Plaza & Groves (11 trees)
      [62, -26, "oak", 1.15], [62, 26, "oak", 1.15], [82, -42, "oak", 1.2], [82, 42, "oak", 1.2],
      [118, -32, "pine", 1.2], [118, 32, "pine", 1.2], [128, 0, "oak", 1.3],
      [114, -76, "pine", 1.2], [114, 76, "oak", 1.2], [136, -110, "pine", 1.2], [136, 110, "oak", 1.2],
      // West Arch & Groves (11 trees)
      [-62, -26, "oak", 1.15], [-62, 26, "oak", 1.15], [-82, -44, "oak", 1.2], [-82, 44, "oak", 1.2],
      [-118, -32, "oak", 1.25], [-118, 32, "oak", 1.25], [-132, 0, "pine", 1.3],
      [-114, -76, "pine", 1.2], [-114, 76, "oak", 1.2], [-136, -110, "pine", 1.2], [-136, 110, "oak", 1.2],
    ];

    treeSpecs.forEach(([x, z, type, sc], idx) => {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, this.mats.trunk);
      trunk.position.y = 2.2;
      g.add(trunk);

      if (type === "pine") {
        const c1 = new THREE.Mesh(pine1Geo, this.mats.pineA); c1.position.y = 4.6; g.add(c1);
        const c2 = new THREE.Mesh(pine2Geo, this.mats.pineB); c2.position.y = 6.9; g.add(c2);
        const c3 = new THREE.Mesh(pine3Geo, this.mats.pineA); c3.position.y = 9.0; g.add(c3);
      } else {
        // Branched trunk + 4 overlapping shade-varied faceted oak clusters (mockup look!)
        const bL = new THREE.Mesh(branchGeo, this.mats.trunk);
        bL.position.set(-0.9, 4.1, 0.3); bL.rotation.z = 0.55; g.add(bL);
        const bR = new THREE.Mesh(branchGeo, this.mats.trunk);
        bR.position.set(0.95, 4.0, -0.3); bR.rotation.z = -0.5; g.add(bR);

        const clusters = [
          [0, 6.2, 0, 3.1, this.mats.oakA],
          [-2.0, 5.4, 0.8, 2.2, this.mats.oakB],
          [2.1, 5.5, -0.7, 2.3, this.mats.oakC],
          [0.3, 5.3, -1.8, 2.0, this.mats.oakB],
          [-0.4, 7.3, 0.4, 1.9, this.mats.oakC],
        ];
        for (const [cx, cy, cz, cr, mat] of clusters) {
          const m = new THREE.Mesh(oakGeo, mat);
          m.position.set(cx, cy, cz);
          m.scale.set(cr, cr * 0.86, cr);
          g.add(m);
        }
      }
      g.scale.setScalar(sc);
      g.rotation.y = (idx * 1.1) % (Math.PI * 2);

      this._registerProp({
        id: `tree_${idx}`,
        kind: type === "pine" ? "pine_tree" : "oak_tree",
        material: "wood",
        x, z, radius: 2.8 * sc, height: 9.5 * sc, hp: 75, group: g,
        colorHex: "#5c3b22", accentHex: type === "pine" ? "#2d8246" : "#3da343",
      });
    });

    // 26 Detailed Slatted Wooden Park Benches
    const benchCoords = [
      [-10, 12, 0.45], [10, 12, -0.45], [-11, -11, 2.35], [11, -11, -2.35],
      [-7.5, 22, Math.PI / 2], [7.5, 22, -Math.PI / 2], [-7.5, -42, Math.PI / 2], [7.5, -42, -Math.PI / 2],
      [-28, 7.5, 0], [28, 7.5, 0], [-28, -7.5, Math.PI], [28, -7.5, Math.PI],
      [82, 0, Math.PI / 2], [108, 0, -Math.PI / 2], [95, 22, 0], [95, -30, Math.PI],
      [-82, 8, 0], [-82, -8, Math.PI], [-108, 12, 0.4], [-108, -12, -0.4],
      [-12, 78, 0], [12, 78, 0], [-12, 112, Math.PI], [12, 112, Math.PI],
      [-12, -78, Math.PI], [12, -78, Math.PI],
    ];
    const slatGeo = new THREE.BoxGeometry(3.2, 0.14, 0.24);
    const legGeo = new THREE.BoxGeometry(0.16, 0.85, 0.92);
    benchCoords.forEach(([x, z, rot], idx) => {
      const g = new THREE.Group();
      for (const sz of [-0.26, 0.04, 0.34]) {
        const s = new THREE.Mesh(slatGeo, this.mats.wood);
        s.position.set(0, 0.78, sz);
        g.add(s);
      }
      for (const by of [1.12, 1.44]) {
        const b = new THREE.Mesh(slatGeo, this.mats.wood);
        b.position.set(0, by, -0.42);
        b.rotation.x = Math.PI / 2 - 0.16;
        g.add(b);
      }
      for (const lx of [-1.25, 1.25]) {
        const leg = new THREE.Mesh(legGeo, this.mats.iron);
        leg.position.set(lx, 0.42, 0);
        g.add(leg);
      }
      g.rotation.y = rot;
      this._registerProp({
        id: `bench_${idx}`, kind: "bench", material: "wood", x, z,
        radius: 1.8, height: 1.6, hp: 45, group: g,
        colorHex: "#965e30", accentHex: "#252f3d",
      });
    });

    // 24 Ornate Victorian Lamp Posts
    const lampCoords = [
      [-13, 8], [13, 8], [-13, -8], [13, -8],
      [-6.5, 28], [6.5, 28], [-6.5, -48], [6.5, -48],
      [-42, -6.5], [-42, 6.5], [42, -6.5], [42, 6.5],
      [78, -14], [78, 14], [112, -14], [112, 14],
      [-78, -14], [-78, 14], [-112, -14], [-112, 14],
      [-8, 86], [8, 86], [-8, -86], [8, -86],
    ];
    const lBaseGeo = new THREE.CylinderGeometry(0.28, 0.46, 1.0, 8);
    const lPoleGeo = new THREE.CylinderGeometry(0.11, 0.17, 4.6, 8);
    const lGlassGeo = new THREE.CylinderGeometry(0.36, 0.28, 0.72, 6);
    const lCapGeo = new THREE.ConeGeometry(0.56, 0.45, 6);
    lampCoords.forEach(([x, z], idx) => {
      const g = new THREE.Group();
      const b = new THREE.Mesh(lBaseGeo, this.mats.iron); b.position.y = 0.5; g.add(b);
      const p = new THREE.Mesh(lPoleGeo, this.mats.iron); p.position.y = 3.1; g.add(p);
      const gl = new THREE.Mesh(lGlassGeo, this.mats.lanternGlow); gl.position.y = 5.65; g.add(gl);
      const cp = new THREE.Mesh(lCapGeo, this.mats.iron); cp.position.y = 6.2; g.add(cp);
      this._registerProp({
        id: `lamp_${idx}`, kind: "lamp", material: "metal", x, z,
        radius: 0.95, height: 6.4, hp: 45, group: g,
        colorHex: "#252f3d", accentHex: "#ffd166",
      });
    });

    // 16 Ribbed Metal Park Trash Bins
    const binCoords = [
      [-12.5, 13.5], [12.5, 13.5], [-13, -13], [13, -13],
      [-8, 34], [8, 34], [-8, -54], [8, -54],
      [82, 16], [108, -16], [-82, 16], [-108, -16],
      [-16, 84], [16, 84], [-16, -84], [16, -84],
    ];
    const binBodyGeo = new THREE.CylinderGeometry(0.52, 0.44, 1.25, 10);
    const binRimGeo = new THREE.TorusGeometry(0.52, 0.07, 6, 12);
    binCoords.forEach(([x, z], idx) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(binBodyGeo, this.mats.iron); body.position.y = 0.62; g.add(body);
      const rim = new THREE.Mesh(binRimGeo, this.mats.iron); rim.rotation.x = Math.PI / 2; rim.position.y = 1.24; g.add(rim);
      this._registerProp({
        id: `bin_${idx}`, kind: "bin", material: "metal", x, z,
        radius: 0.9, height: 1.4, hp: 35, group: g,
        colorHex: "#252f3d", accentHex: "#475569",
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
    const rOuter = radius * 1.2;
    const scorch = new THREE.Color("#241b14");
    const rimDirt = new THREE.Color("#6b5138");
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
        h = Math.max(-11.0, h - bowl);
        cur.setRGB(col.getX(i), col.getY(i), col.getZ(i));
        cur.lerp(scorch, Math.min(0.9, t * 0.96));
        col.setXYZ(i, cur.r, cur.g, cur.b);
      } else {
        const rt = 1 - (d - radius) / (rOuter - radius);
        h = Math.min(6.0, h + depth * 0.09 * rt);
        cur.setRGB(col.getX(i), col.getY(i), col.getZ(i));
        cur.lerp(rimDirt, rt * 0.48);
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
      if (c.group.position.x > 340) c.group.position.x = -340;
    }

    if (this.fountainAlive) {
      for (const d of this.fountainDrops) {
        const t = (time * 0.95 + d.phase) % 1;
        const r = d.rad * t;
        const y = d.topY + Math.sin(t * Math.PI) * 1.4 - t * t * (d.topY - 1.0);
        d.mesh.position.set(Math.cos(d.ang) * r, Math.max(1.1, y), Math.sin(d.ang) * r);
      }
    }

    for (const p of this.props) {
      if (p.destroyed || p.shakeTimer <= 0) continue;
      p.shakeTimer = Math.max(0, p.shakeTimer - dt);
      const s = p.shakeTimer * 0.85;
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
