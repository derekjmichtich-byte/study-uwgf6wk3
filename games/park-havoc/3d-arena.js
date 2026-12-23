// Park Havoc 3D v1.3.0 — Sunlit Faceted 320x320m Park (Mockup #3 Craft: Voronoi Flagstone, Branching Trees, Lathe Fountain & Rolling Hills)
import * as THREE from "./vendor/three.module.min.js";
import {
  createGroundDetailTexture,
  createFlagstoneTextures,
  createWoodTexture,
  createLimestoneTexture,
  createParkSignTexture,
} from "./3d-textures.js";

export const ARENA_SIZE = 320;
export const ARENA_HALF = ARENA_SIZE / 2;
export const PLAY_LIMIT = 152;
const SEG = 120;
const GRID = SEG + 1;

function baseHillHeight(x, z) {
  const r = Math.hypot(x, z);
  if (r < 34) return 0;
  if (Math.abs(x) < 9 || Math.abs(z) < 9) return 0;
  if (Math.hypot(x - 95, z) < 22 || Math.hypot(x + 95, z) < 20) return 0;
  const blend = Math.min(1, Math.max(0, (r - 34) / 36));
  const wave =
    Math.sin(x * 0.042) * Math.cos(z * 0.038) * 2.5 +
    Math.sin((x + z) * 0.025) * 1.1;
  return Math.max(0, wave * blend);
}

// Create a vertex-jittered, vertex-colored faceted foliage cluster (bright sunlit lime top -> emerald mid -> deep forest underside!)
function makeFacetedCanopyGeo(radius = 1, detail = 1, seed = 1) {
  const geo = new THREE.IcosahedronGeometry(radius, detail).toNonIndexed();
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const topCol = new THREE.Color("#88d438");
  const midCol = new THREE.Color("#428f28");
  const botCol = new THREE.Color("#1f4d1d");
  const tmp = new THREE.Color();

  // Deterministic jitter by quantized vertex position so shared corners stay watertight
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const h = Math.sin(Math.round(x * 10) * 12.9898 + Math.round(y * 10) * 78.233 + Math.round(z * 10) * 37.719 + seed * 19.1) * 43758.5453;
    const jitter = 0.86 + (h - Math.floor(h)) * 0.28;
    const nx = x * jitter;
    const ny = y * jitter * 0.88;
    const nz = z * jitter;
    pos.setXYZ(i, nx, ny, nz);

    const nyNorm = Math.max(0, Math.min(1, (ny / (radius * 0.95) + 1) * 0.5));
    if (nyNorm > 0.5) tmp.copy(midCol).lerp(topCol, (nyNorm - 0.5) * 2);
    else tmp.copy(botCol).lerp(midCol, nyNorm * 2);
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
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
    this.propMap = new Map();
    this.propsById = new Map();
    this.clouds = [];
    this.fountainDrops = [];
    this.fountainAlive = true;

    const flagstone = createFlagstoneTextures(5, 5);
    this.mats = {
      limestone: new THREE.MeshStandardMaterial({
        color: "#efe9dc",
        map: createLimestoneTexture(),
        roughness: 0.78,
        metalness: 0.05,
        flatShading: true,
      }),
      flagstone: new THREE.MeshStandardMaterial({
        color: "#f2ece0",
        map: flagstone.map,
        bumpMap: flagstone.bumpMap,
        bumpScale: 0.14,
        roughness: 0.86,
        metalness: 0.04,
      }),
      wood: new THREE.MeshStandardMaterial({
        color: "#ad6d38",
        map: createWoodTexture(),
        roughness: 0.8,
        flatShading: true,
      }),
      trunk: new THREE.MeshStandardMaterial({ color: "#52321b", roughness: 0.94, flatShading: true, envMapIntensity: 0.15 }),
      foliage: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true, envMapIntensity: 0.2 }),
      pineA: new THREE.MeshStandardMaterial({ color: "#27783e", roughness: 0.82, flatShading: true }),
      pineB: new THREE.MeshStandardMaterial({ color: "#3b9648", roughness: 0.8, flatShading: true }),
      terracotta: new THREE.MeshStandardMaterial({ color: "#b34d37", roughness: 0.62, metalness: 0.12, flatShading: true }),
      whiteColumn: new THREE.MeshStandardMaterial({ color: "#f9f6ef", roughness: 0.58, flatShading: true }),
      iron: new THREE.MeshStandardMaterial({ color: "#2a3340", metalness: 0.45, roughness: 0.42, flatShading: true }),
      bronze: new THREE.MeshStandardMaterial({ color: "#b57c3d", metalness: 0.62, roughness: 0.34, flatShading: true }),
      water: new THREE.MeshStandardMaterial({
        color: "#38bdf8",
        emissive: "#0284c7",
        emissiveIntensity: 0.35,
        roughness: 0.1,
        metalness: 0.25,
      }),
      lanternGlow: new THREE.MeshStandardMaterial({
        color: "#fffbe0",
        emissive: "#ffbe0b",
        emissiveIntensity: 1.6,
        roughness: 0.15,
      }),
      gold: new THREE.MeshStandardMaterial({ color: "#ffd166", metalness: 0.72, roughness: 0.24 }),
    };

    this._buildSkyAndRollingHills();
    this._buildGround();
    this._buildPerimeter();
    this._buildProps();
  }

  _buildSkyAndRollingHills() {
    // Vibrant Sunny Azure-to-Cobalt Sky Dome (Mockup #3!)
    const skyGeo = new THREE.SphereGeometry(620, 24, 16);
    const pos = skyGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const topCol = new THREE.Color("#166fe0");
    const midCol = new THREE.Color("#52b2ff");
    const botCol = new THREE.Color("#cdeeff");
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.max(0, Math.min(1, (y + 35) / 520));
      if (t < 0.32) tmp.copy(botCol).lerp(midCol, t / 0.32);
      else tmp.copy(midCol).lerp(topCol, (t - 0.32) / 0.68);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    skyGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.root.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));

    // Crisp faceted low-poly white clouds (warm white top, soft pale-blue underside!)
    const cloudMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, flatShading: true });
    const cloudGeo = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < 28; i++) {
      const g = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const s = 6.0 + ((i * 7 + p * 3) % 7);
        const m = new THREE.Mesh(cloudGeo, cloudMat);
        m.position.set((p - puffs / 2) * 7.2, (p % 2) * 1.9, ((p * 3) % 3 - 1) * 3.8);
        m.scale.set(s * 1.45, s * 0.58, s);
        g.add(m);
      }
      const ang = (i / 28) * Math.PI * 2;
      const rad = 115 + (i % 4) * 62;
      g.position.set(Math.cos(ang) * rad, 72 + (i % 3) * 16, Math.sin(ang) * rad);
      this.root.add(g);
      this.clouds.push({ group: g, speed: 0.9 + (i % 4) * 0.3 });
    }

    // Layered Rolling Sunlit Green & Atmospheric-Blue Distant Hills / Mountains (NO dark grey blocks!)
    const hillGeo = new THREE.ConeGeometry(1, 1, 7);
    const nearHillCols = ["#52a648", "#459442", "#62b54c"];
    const nearMats = nearHillCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true }));
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const dist = 205 + (i % 3) * 20;
      const r = 46 + (i % 4) * 16;
      const h = 24 + ((i * 7) % 26);
      const hill = new THREE.Mesh(hillGeo, nearMats[i % nearMats.length]);
      hill.scale.set(r, h, r * 0.85);
      hill.position.set(Math.cos(ang) * dist, h * 0.36 - 4, Math.sin(ang) * dist);
      hill.rotation.y = ang;
      this.root.add(hill);
    }

    // Far sunlit misty blue-green mountain ridges
    const farMat = new THREE.MeshStandardMaterial({ color: "#6ba59e", roughness: 0.95, flatShading: true });
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + 0.1;
      const dist = 310 + (i % 3) * 35;
      const r = 72 + (i % 4) * 22;
      const h = 48 + ((i * 11) % 44);
      const mtn = new THREE.Mesh(hillGeo, farMat);
      mtn.scale.set(r, h, r * 0.9);
      mtn.position.set(Math.cos(ang) * dist, h * 0.38 - 6, Math.sin(ang) * dist);
      mtn.rotation.y = ang;
      this.root.add(mtn);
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
      const isCenterPlaza = r < 24.5;
      const isEastPlaza = Math.hypot(x - 95, z) < 18;
      const isWestPlaza = Math.hypot(x + 95, z) < 16;
      const isCrossPath = (Math.abs(x) < 5.2 || Math.abs(z) < 5.2) && r < 148;
      const isRingPath = r > 76 && r < 83;

      if (isCenterPlaza || isEastPlaza || isWestPlaza || isCrossPath || isRingPath) {
        const shade = 0.94 + Math.sin(x * 0.45) * Math.cos(z * 0.45) * 0.05;
        c.setRGB(0.68 * shade, 0.63 * shade, 0.52 * shade);
      } else {
        // Rich sunlit emerald & clover-green meadow patches (Mockup #3!)
        const patch = Math.sin(x * 0.075) * Math.cos(z * 0.075) * 0.06;
        const hillBoost = h * 0.014;
        c.setRGB(0.24 + patch + hillBoost, 0.56 + patch * 1.0 + hillBoost, 0.14 + patch * 0.35);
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
      roughness: 0.96,
      metalness: 0.0,
      flatShading: true,
      envMapIntensity: 0.14,
    });
    this.groundMesh = new THREE.Mesh(this.groundGeo, groundMat);
    this.groundMesh.receiveShadow = true;
    this.root.add(this.groundMesh);

    // High-Craft Voronoi Irregular Flagstone Central Plaza (matching Mockup #3!)
    const plazaDisc = new THREE.Mesh(new THREE.CylinderGeometry(24.0, 24.5, 0.16, 32), this.mats.flagstone);
    plazaDisc.position.set(0, 0.04, 0);
    plazaDisc.receiveShadow = true;
    this.root.add(plazaDisc);
  }

  _buildPerimeter() {
    const wallMat = this.mats.limestone;
    const hedgeMat = this.mats.pineA;
    const s = ARENA_HALF - 1.2;
    const sides = [
      [0, -s, ARENA_SIZE, 3.0, 2.2],
      [0, s, ARENA_SIZE, 3.0, 2.2],
      [-s, 0, 2.2, 3.0, ARENA_SIZE],
      [s, 0, 2.2, 3.0, ARENA_SIZE],
    ];
    for (const [x, z, w, h, d] of sides) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      wall.position.set(x, h / 2 - 0.2, z);
      wall.receiveShadow = true;
      wall.castShadow = true;
      this.root.add(wall);

      const hedge = new THREE.Mesh(new THREE.BoxGeometry(w > 5 ? w - 1 : 3.0, 2.0, d > 5 ? d - 1 : 3.0), hedgeMat);
      hedge.position.set(x, h + 0.6, z);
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
    // Stepped octagonal limestone base + front stone stairs
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 8.0, 0.5, 8), this.mats.limestone);
    step1.position.y = 0.25;
    g.add(step1);
    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(6.7, 7.0, 0.55, 8), this.mats.limestone);
    step2.position.y = 0.78;
    g.add(step2);

    // Front stone steps facing +Z
    for (let s = 0; s < 3; s++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.34, 0.75), this.mats.limestone);
      st.position.set(0, 0.17 + s * 0.32, 7.6 - s * 0.65);
      g.add(st);
    }

    // 8 Fluted columns with plinths, capitals & baluster railings
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const cx = Math.cos(a) * 5.5;
      const cz = Math.sin(a) * 5.5;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.4, 0.88), this.mats.limestone);
      plinth.position.set(cx, 1.25, cz);
      g.add(plinth);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.4, 8), this.mats.whiteColumn);
      col.position.set(cx, 3.6, cz);
      g.add(col);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.92), this.mats.limestone);
      cap.position.set(cx, 5.85, cz);
      g.add(cap);

      if (i !== 1 && i !== 2 && i !== 5 && i !== 6) {
        const na = ((i + 1) / 8) * Math.PI * 2;
        const mx = (cx + Math.cos(na) * 5.5) * 0.5;
        const mz = (cz + Math.sin(na) * 5.5) * 0.5;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.85, 0.24), this.mats.whiteColumn);
        rail.position.set(mx, 1.65, mz);
        rail.rotation.y = -a - Math.PI / 8 + Math.PI / 2;
        g.add(rail);
      }
    }

    const cornice = new THREE.Mesh(new THREE.CylinderGeometry(6.7, 6.4, 0.55, 8), this.mats.limestone);
    cornice.position.y = 6.2;
    g.add(cornice);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(6.3, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      this.mats.terracotta
    );
    dome.scale.set(1, 0.74, 1);
    dome.position.y = 6.4;
    g.add(dome);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.0, 6), this.mats.gold);
    spire.position.y = 11.6;
    g.add(spire);

    this._registerProp({
      id, kind: "gazebo", material: "stone", x, z,
      radius: 7.2, height: 11.2, hp: 170, group: g,
      colorHex: "#efe9dc", accentHex: "#b34d37",
    });
  }

  _makeFountain(id, x, z) {
    const g = new THREE.Group();
    // Wide beveled octagonal stone basin
    const outerRim = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.9, 0.95, 12), this.mats.limestone);
    outerRim.position.y = 0.48;
    g.add(outerRim);
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(5.65, 5.65, 0.28, 12), this.mats.water);
    pool.position.y = 0.94;
    g.add(pool);

    // Sculpted 3-Tier LatheGeometry Limestone Fountain Core (Mockup #3 silhouette!)
    const pts = [
      new THREE.Vector2(0.01, 0.8),
      new THREE.Vector2(1.85, 0.9),
      new THREE.Vector2(1.2, 1.8),
      new THREE.Vector2(1.0, 2.6),
      new THREE.Vector2(3.45, 3.0),
      new THREE.Vector2(3.6, 3.35),
      new THREE.Vector2(1.1, 3.45),
      new THREE.Vector2(0.85, 4.4),
      new THREE.Vector2(2.35, 4.8),
      new THREE.Vector2(2.45, 5.15),
      new THREE.Vector2(0.65, 5.25),
      new THREE.Vector2(0.5, 6.1),
      new THREE.Vector2(1.3, 6.35),
      new THREE.Vector2(0.32, 6.85),
      new THREE.Vector2(0.01, 7.1),
    ];
    const lathe = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), this.mats.limestone);
    g.add(lathe);

    // Shimmering water discs in tiers 1 & 2
    const t1w = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.14, 12), this.mats.water);
    t1w.position.y = 3.32;
    g.add(t1w);
    const t2w = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.12, 10), this.mats.water);
    t2w.position.y = 5.1;
    g.add(t2w);

    // Sparkling animated cascading water droplets from top spout through all 3 tiers!
    const dropMat = new THREE.MeshBasicMaterial({ color: "#e8f8ff" });
    const dropGeo = new THREE.OctahedronGeometry(0.24, 0);
    for (let i = 0; i < 36; i++) {
      const d = new THREE.Mesh(dropGeo, dropMat);
      g.add(d);
      const tier = i % 3;
      this.fountainDrops.push({
        mesh: d,
        ang: (i / 36) * Math.PI * 2,
        phase: (i * 0.19) % 1,
        rad: tier === 0 ? 1.8 : tier === 1 ? 3.2 : 4.8,
        topY: tier === 0 ? 7.1 : tier === 1 ? 5.1 : 3.35,
      });
    }

    this._registerProp({
      id, kind: "fountain", material: "stone", x, z,
      radius: 6.5, height: 7.2, hp: 180, group: g,
      colorHex: "#efe9dc", accentHex: "#38bdf8",
    });
  }

  _makeStatue(id, x, z) {
    const g = new THREE.Group();
    const base1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.0, 4.6), this.mats.limestone);
    base1.position.y = 0.5; g.add(base1);
    const base2 = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.6, 3.0), this.mats.limestone);
    base2.position.y = 2.3; g.add(base2);
    const fig = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 2.2, 7), this.mats.bronze);
    fig.position.y = 4.7; g.add(fig);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), this.mats.bronze);
    head.position.y = 6.2; g.add(head);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.7, 6), this.mats.bronze);
    arm.position.set(0.85, 5.8, 0); arm.rotation.z = -0.35; g.add(arm);

    this._registerProp({
      id, kind: "statue", material: "stone", x, z,
      radius: 3.0, height: 6.8, hp: 120, group: g,
      colorHex: "#efe9dc", accentHex: "#b57c3d",
    });
  }

  _makeArch(id, x, z) {
    const g = new THREE.Group();
    for (const px of [-4.2, 4.2]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.6, 2.4), this.mats.limestone);
      pillar.position.set(px, 3.8, 0); g.add(pillar);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.2, 2.8), this.mats.limestone);
    lintel.position.set(0, 8.5, 0); g.add(lintel);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.7, 3.2), this.mats.terracotta);
    cap.position.set(0, 9.9, 0); g.add(cap);

    this._registerProp({
      id, kind: "arch", material: "stone", x, z,
      radius: 5.5, height: 10.2, hp: 190, group: g,
      colorHex: "#efe9dc", accentHex: "#b34d37",
    });
  }

  _makeParkSign(id, x, z, rotY = 0, t1 = "HAVOC", t2 = "PARK", sub = "KEEP IT CLEAN") {
    const g = new THREE.Group();
    const tex = createParkSignTexture(t1, t2, sub);
    const boardMats = [
      this.mats.wood, this.mats.wood, this.mats.wood, this.mats.wood,
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 }),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 }),
    ];
    for (const px of [-2.05, 2.05]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.4, 0.36), this.mats.wood);
      post.position.set(px, 2.2, 0); g.add(post);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.2, 0.28), boardMats);
    board.position.set(0, 2.85, 0); g.add(board);
    // Arched wooden top trim
    const archTop = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.32, 10, 1, false, 0, Math.PI), this.mats.wood);
    archTop.rotation.z = Math.PI / 2;
    archTop.rotation.y = Math.PI / 2;
    archTop.scale.set(1, 1, 0.24);
    archTop.position.set(0, 4.45, 0);
    g.add(archTop);
    g.rotation.y = rotY;

    this._registerProp({
      id, kind: "sign", material: "wood", x, z,
      radius: 2.5, height: 4.8, hp: 60, group: g,
      colorHex: "#5c3b1e", accentHex: "#22462b",
    });
  }

  _buildProps() {
    // ---- 5 PARK DISTRICTS ----
    this._makeFountain("fountain_main", 0, 0);
    this._makeGazebo("gazebo_main", 0, -23);
    this._makeParkSign("sign_main", -12.5, 13.5, 0.38, "HAVOC", "PARK", "KEEP IT CLEAN");

    this._makeGazebo("gazebo_east", 95, -14);
    this._makeStatue("statue_east", 95, 10);

    this._makeArch("arch_west", -95, 0);
    this._makeStatue("statue_west", -76, -24);

    this._makeParkSign("sign_north", 0, -96, 0, "PINE", "WOODS", "WATCH FOR JETS");
    this._makeParkSign("sign_south", 0, 96, Math.PI, "SOUTH", "MEADOW", "HAVOC PARK");

    // Pre-built faceted vertex-colored canopy geometries (shared across 62 trees for 60fps!)
    const canopyBig = makeFacetedCanopyGeo(3.2, 1, 1);
    const canopyMed = makeFacetedCanopyGeo(2.35, 1, 2);
    const canopySm = makeFacetedCanopyGeo(1.85, 1, 3);
    const bushGeo = makeFacetedCanopyGeo(1.35, 1, 4);

    const trunkGeo = new THREE.CylinderGeometry(0.45, 1.05, 5.2, 7);
    const branchGeo = new THREE.CylinderGeometry(0.22, 0.44, 3.4, 6);
    const pine1Geo = new THREE.ConeGeometry(3.5, 4.4, 7);
    const pine2Geo = new THREE.ConeGeometry(2.6, 3.9, 7);
    const pine3Geo = new THREE.ConeGeometry(1.7, 3.1, 7);

    const treeSpecs = [
      // Central Plaza Framing Oaks (Mockup #3 left & right hero trees!)
      [-17, 13, "oak", 1.32], [17, 13, "oak", 1.32], [-21, -12, "oak", 1.2], [21, -12, "oak", 1.2],
      [-26, 26, "oak", 1.15], [26, 26, "oak", 1.15], [-26, -32, "pine", 1.18], [26, -32, "pine", 1.18],
      [-36, 12, "oak", 1.12], [36, 12, "oak", 1.12], [-36, -12, "oak", 1.08], [36, -12, "oak", 1.08],
      // North Pine Woods
      [-22, -62, "pine", 1.22], [22, -62, "pine", 1.22], [-46, -68, "pine", 1.18], [46, -68, "pine", 1.18],
      [-18, -88, "pine", 1.3], [18, -88, "pine", 1.3], [-42, -98, "pine", 1.25], [42, -98, "pine", 1.25],
      [-68, -82, "pine", 1.18], [68, -82, "pine", 1.18], [-24, -124, "pine", 1.3], [24, -124, "pine", 1.3],
      [-62, -122, "pine", 1.2], [62, -122, "pine", 1.2],
      // South Picnic Meadow
      [-24, 58, "oak", 1.2], [24, 58, "oak", 1.2], [-52, 64, "oak", 1.18], [52, 64, "oak", 1.18],
      [-20, 88, "oak", 1.25], [20, 88, "oak", 1.25], [-48, 96, "pine", 1.12], [48, 96, "pine", 1.12],
      [-74, 78, "oak", 1.22], [74, 78, "oak", 1.22], [-28, 126, "oak", 1.25], [28, 126, "oak", 1.25],
      [-68, 122, "pine", 1.15], [68, 122, "pine", 1.15],
      // East Plaza & Groves
      [62, -26, "oak", 1.18], [62, 26, "oak", 1.18], [82, -42, "oak", 1.22], [82, 42, "oak", 1.22],
      [118, -32, "pine", 1.2], [118, 32, "pine", 1.2], [128, 0, "oak", 1.3],
      [114, -76, "pine", 1.2], [114, 76, "oak", 1.2], [136, -110, "pine", 1.2], [136, 110, "oak", 1.2],
      // West Arch & Groves
      [-62, -26, "oak", 1.18], [-62, 26, "oak", 1.18], [-82, -44, "oak", 1.22], [-82, 44, "oak", 1.22],
      [-118, -32, "oak", 1.25], [-118, 32, "oak", 1.25], [-132, 0, "pine", 1.3],
      [-114, -76, "pine", 1.2], [-114, 76, "oak", 1.2], [-136, -110, "pine", 1.2], [-136, 110, "oak", 1.2],
    ];

    treeSpecs.forEach(([x, z, type, sc], idx) => {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, this.mats.trunk);
      trunk.position.y = 2.6;
      g.add(trunk);

      if (type === "pine") {
        const c1 = new THREE.Mesh(pine1Geo, this.mats.pineA); c1.position.y = 5.0; g.add(c1);
        const c2 = new THREE.Mesh(pine2Geo, this.mats.pineB); c2.position.y = 7.4; g.add(c2);
        const c3 = new THREE.Mesh(pine3Geo, this.mats.pineA); c3.position.y = 9.5; g.add(c3);
      } else {
        // Organic branching limbs splitting outward (4 angled limbs!)
        const limbs = [
          [-1.1, 4.9, 0.4, 0.62, 0.25],
          [1.15, 4.8, -0.35, -0.58, -0.22],
          [0.3, 5.1, -1.1, -0.18, -0.6],
          [-0.35, 5.0, 1.05, 0.2, 0.56],
        ];
        for (const [bx, by, bz, rz, rx] of limbs) {
          const br = new THREE.Mesh(branchGeo, this.mats.trunk);
          br.position.set(bx, by, bz);
          br.rotation.set(rx, 0, rz);
          g.add(br);
        }
        // Rich multi-cluster vertex-colored faceted foliage canopy!
        const c0 = new THREE.Mesh(canopyBig, this.mats.foliage); c0.position.set(0, 7.6, 0); g.add(c0);
        const c1 = new THREE.Mesh(canopyMed, this.mats.foliage); c1.position.set(-2.3, 6.7, 0.9); g.add(c1);
        const c2 = new THREE.Mesh(canopyMed, this.mats.foliage); c2.position.set(2.4, 6.8, -0.8); g.add(c2);
        const c3 = new THREE.Mesh(canopySm, this.mats.foliage); c3.position.set(0.4, 6.6, -2.2); g.add(c3);
        const c4 = new THREE.Mesh(canopySm, this.mats.foliage); c4.position.set(-0.5, 6.5, 2.1); g.add(c4);
      }
      g.scale.setScalar(sc);
      g.rotation.y = (idx * 1.1) % (Math.PI * 2);

      this._registerProp({
        id: `tree_${idx}`, kind: type === "pine" ? "pine_tree" : "oak_tree",
        material: "wood", x, z, radius: 2.8 * sc, height: 10.5 * sc, hp: 75, group: g,
        colorHex: "#613d22", accentHex: "#428f28",
      });
    });

    // Scatter 24 Faceted Park Bushes/Shrubs around plaza edge, benches & trees (pure visual richness!)
    const bushSpots = [
      [-15.5, 11.5], [15.5, 11.5], [-19, 4], [19, 4], [-18, -8], [18, -8],
      [-9, -18], [9, -18], [-15, 18], [15, 18], [-24, 18], [24, 18],
      [-11, 24], [11, 24], [-28, -2], [28, -2], [86, -10], [104, -10],
      [-86, 6], [-104, -6], [-16, 62], [16, 62], [-16, -62], [16, -62],
    ];
    for (const [bx, bz] of bushSpots) {
      const m = new THREE.Mesh(bushGeo, this.mats.foliage);
      m.position.set(bx, this.getGroundY(bx, bz) + 0.72, bz);
      m.scale.set(1.1 + (Math.abs(bx) % 0.6), 0.75 + (Math.abs(bz) % 0.35), 1.05);
      m.rotation.y = (bx * 0.7 + bz * 0.3);
      m.castShadow = true;
      m.receiveShadow = true;
      this.root.add(m);
    }

    // 28 Slatted Wooden Park Benches with sculpted iron armrests
    const benchCoords = [
      [-11, 14, 0.45], [11, 14, -0.45], [-14.5, 0, Math.PI / 2], [14.5, 0, -Math.PI / 2],
      [-11, -14, -0.45], [11, -14, 0.45], [-6.5, 22, 0], [6.5, 22, 0],
      [-6.5, -26, Math.PI], [6.5, -26, Math.PI], [-26, 5.5, 0], [26, 5.5, 0],
      [-26, -5.5, Math.PI], [26, -5.5, Math.PI], [-60, 5.5, 0], [60, 5.5, 0],
      [95, -22, 0], [95, 18, Math.PI], [-95, 18, Math.PI], [-95, -22, 0],
      [-16, 78, 0.3], [16, 78, -0.3], [-16, -78, -0.3], [16, -78, 0.3],
      [-68, 68, 0.7], [68, 68, -0.7], [-68, -68, -0.7], [68, -68, 0.7],
    ];
    const slatGeo = new THREE.BoxGeometry(3.2, 0.13, 0.30);
    const legGeo = new THREE.BoxGeometry(0.18, 0.92, 0.96);
    benchCoords.forEach(([x, z, rot], idx) => {
      const g = new THREE.Group();
      for (const sz of [-0.28, 0.04, 0.36]) {
        const s = new THREE.Mesh(slatGeo, this.mats.wood);
        s.position.set(0, 0.78, sz);
        g.add(s);
      }
      for (const by of [1.14, 1.46]) {
        const b = new THREE.Mesh(slatGeo, this.mats.wood);
        b.position.set(0, by, -0.44);
        b.rotation.x = Math.PI / 2 - 0.16;
        g.add(b);
      }
      for (const lx of [-1.28, 1.28]) {
        const leg = new THREE.Mesh(legGeo, this.mats.iron);
        leg.position.set(lx, 0.44, 0);
        g.add(leg);
      }
      g.rotation.y = rot;
      this._registerProp({
        id: `bench_${idx}`, kind: "bench", material: "wood", x, z,
        radius: 1.8, height: 1.6, hp: 45, group: g,
        colorHex: "#965e30", accentHex: "#252f3d",
      });
    });

    // 24 Ornate Victorian Hexagonal-Lantern Street Lamps
    const lampCoords = [
      [-13, 8], [13, 8], [-13, -8], [13, -8],
      [-6.5, 28], [6.5, 28], [-6.5, -48], [6.5, -48],
      [-34, 6.5], [34, 6.5], [-34, -6.5], [34, -6.5],
      [-74, 6.5], [74, 6.5], [-74, -6.5], [74, -6.5],
      [82, -16], [108, -16], [-82, 16], [-108, 16],
      [-10, 92], [10, 92], [-10, -92], [10, -92],
    ];
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.21, 5.5, 6);
    const lanternGeo = new THREE.CylinderGeometry(0.40, 0.28, 0.78, 6);
    const capGeo = new THREE.ConeGeometry(0.50, 0.45, 6);
    lampCoords.forEach(([x, z], idx) => {
      const g = new THREE.Group();
      const p = new THREE.Mesh(poleGeo, this.mats.iron); p.position.y = 2.75; g.add(p);
      const l = new THREE.Mesh(lanternGeo, this.mats.lanternGlow); l.position.y = 5.75; g.add(l);
      const c = new THREE.Mesh(capGeo, this.mats.iron); c.position.y = 6.32; g.add(c);
      this._registerProp({
        id: `lamp_${idx}`, kind: "lamp", material: "metal", x, z,
        radius: 0.7, height: 6.5, hp: 35, group: g,
        colorHex: "#334155", accentHex: "#fef08a",
      });
    });

    // 14 Ribbed Metal Trash Bins
    const binCoords = [
      [-12.5, 16.5], [12.5, 16.5], [-16, -2], [16, -2],
      [-8, 30], [8, -42], [-42, 7], [42, -7],
      [88, 12], [-88, -12], [-12, 82], [12, -82], [68, 62], [-68, -62],
    ];
    const binGeo = new THREE.CylinderGeometry(0.48, 0.40, 1.25, 10);
    binCoords.forEach(([x, z], idx) => {
      const g = new THREE.Group();
      const b = new THREE.Mesh(binGeo, this.mats.iron); b.position.y = 0.64; g.add(b);
      this._registerProp({
        id: `bin_${idx}`, kind: "bin", material: "metal", x, z,
        radius: 0.7, height: 1.3, hp: 28, group: g,
        colorHex: "#475569", accentHex: "#94a3b8",
      });
    });

    // 3 Iconic Arched "HAVOC PARK · KEEP IT CLEAN" Wooden Signs
    const signCoords = [[-13.5, 19.5, 0.25], [84, 10, -0.4], [-84, -10, 0.4]];
    const signMat = new THREE.MeshStandardMaterial({ map: createParkSignTexture(), roughness: 0.72, envMapIntensity: 0.25 });
    signCoords.forEach(([x, z, rot], idx) => {
      const g = new THREE.Group();
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.3, 0.24), this.mats.wood); p1.position.set(-1.55, 1.65, 0); g.add(p1);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.3, 0.24), this.mats.wood); p2.position.set(1.55, 1.65, 0); g.add(p2);
      const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.0, 0.18), signMat); board.position.set(0, 2.35, 0); g.add(board);
      g.rotation.y = rot;
      this._registerProp({
        id: `sign_${idx}`, kind: "sign", material: "wood", x, z,
        radius: 1.8, height: 3.4, hp: 40, group: g,
        colorHex: "#1c5b31", accentHex: "#8d582c",
      });
    });
  }

  _registerProp(spec) {
    const gy = this.getGroundY(spec.x, spec.z);
    spec.group.position.set(spec.x, gy, spec.z);
    spec.group.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.root.add(spec.group);
    const prop = {
      id: spec.id, kind: spec.kind, material: spec.material,
      x: spec.x, z: spec.z, radius: spec.radius, height: spec.height,
      hp: spec.hp, maxHp: spec.hp, destroyed: false, group: spec.group,
      colorHex: spec.colorHex, accentHex: spec.accentHex,
    };
    this.props.push(prop);
    this.propMap.set(prop.id, prop);
    return prop;
  }

  damageProp(propId, amount) {
    const p = this.propMap.get(propId);
    if (!p || p.destroyed) return null;
    p.hp -= amount;
    if (p.hp <= 0) {
      p.hp = 0;
      p.destroyed = true;
      p.group.visible = false;
      return p;
    }
    return null;
  }

  destroyPropById(propId) {
    const p = this.propMap.get(propId);
    if (!p || p.destroyed) return null;
    p.hp = 0;
    p.destroyed = true;
    p.group.visible = false;
    return p;
  }

  damagePropsInRadius(wx, wz, radius, dmg) {
    const destroyed = [];
    for (const p of this.props) {
      if (p.destroyed) continue;
      const dist = Math.hypot(p.x - wx, p.z - wz);
      if (dist <= radius + p.radius * 0.65) {
        const falloff = Math.max(0.35, 1 - dist / (radius + p.radius + 1));
        const res = this.damageProp(p.id, dmg * falloff);
        if (res) destroyed.push(res);
      }
    }
    return destroyed;
  }

  resolvePropCollision(x, z, actorRadius = 0.85) {
    let rx = Math.max(-ARENA_HALF + 2, Math.min(ARENA_HALF - 2, x));
    let rz = Math.max(-ARENA_HALF + 2, Math.min(ARENA_HALF - 2, z));
    for (const p of this.props) {
      if (p.destroyed) continue;
      const minD = p.radius * 0.72 + actorRadius;
      const dx = rx - p.x;
      const dz = rz - p.z;
      const d = Math.hypot(dx, dz);
      if (d < minD && d > 0.001) {
        const push = (minD - d) / d;
        rx += dx * push;
        rz += dz * push;
      }
    }
    return { x: rx, z: rz };
  }

  getDestroyedPropCount() {
    let c = 0;
    for (const p of this.props) if (p.destroyed) c++;
    return c;
  }


  getGroundY(wx, wz) {
    const u = ((wx + ARENA_HALF) / ARENA_SIZE) * SEG;
    const v = ((wz + ARENA_HALF) / ARENA_SIZE) * SEG;
    const ix = Math.max(0, Math.min(SEG - 1, Math.floor(u)));
    const iz = Math.max(0, Math.min(SEG - 1, Math.floor(v)));
    const fx = Math.max(0, Math.min(1, u - ix));
    const fz = Math.max(0, Math.min(1, v - iz));
    const stride = SEG + 1;
    const h00 = this.heights[iz * stride + ix];
    const h10 = this.heights[iz * stride + ix + 1];
    const h01 = this.heights[(iz + 1) * stride + ix];
    const h11 = this.heights[(iz + 1) * stride + ix + 1];
    const h0 = h00 + (h10 - h00) * fx;
    const h1 = h01 + (h11 - h01) * fx;
    return h0 + (h1 - h0) * fz;
  }

  carveCrater(wx, wz, radius, depth, countCrater = true) {
    const pos = this.groundGeo.attributes.position;
    const col = this.groundGeo.attributes.color;
    const stride = SEG + 1;
    const step = ARENA_SIZE / SEG;
    const minIx = Math.max(0, Math.floor((wx - radius * 1.35 + ARENA_HALF) / step));
    const maxIx = Math.min(SEG, Math.ceil((wx + radius * 1.35 + ARENA_HALF) / step));
    const minIz = Math.max(0, Math.floor((wz - radius * 1.35 + ARENA_HALF) / step));
    const maxIz = Math.min(SEG, Math.ceil((wz + radius * 1.35 + ARENA_HALF) / step));

    for (let iz = minIz; iz <= maxIz; iz++) {
      for (let ix = minIx; ix <= maxIx; ix++) {
        const idx = iz * stride + ix;
        const vx = -ARENA_HALF + ix * step;
        const vz = -ARENA_HALF + iz * step;
        const d = Math.hypot(vx - wx, vz - wz);
        if (d < radius * 1.32) {
          if (d < radius) {
            const t = 1 - d / radius;
            const carve = depth * t * t;
            this.heights[idx] = Math.max(-7.5, this.heights[idx] - carve);
            if (-this.heights[idx] > this.maxDepression) this.maxDepression = -this.heights[idx];
            const scorch = Math.min(1, t * 1.25);
            col.setXYZ(
              idx,
              col.getX(idx) * (1 - scorch) + 0.22 * scorch,
              col.getY(idx) * (1 - scorch) + 0.16 * scorch,
              col.getZ(idx) * (1 - scorch) + 0.12 * scorch
            );
          } else {
            const rimT = 1 - (d - radius) / (radius * 0.32);
            this.heights[idx] = Math.min(2.4, this.heights[idx] + depth * 0.12 * rimT);
          }
          pos.setY(idx, this.heights[idx]);
        }
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.groundGeo.computeVertexNormals();
    if (countCrater) this.craterCount += 1;
  }

  getMaxDepression() {
    let minH = 0;
    for (let i = 0; i < this.heights.length; i++) {
      if (this.heights[i] < minH) minH = this.heights[i];
    }
    return Math.abs(minH);
  }

  reset() {
    const pos = this.groundGeo.attributes.position;
    const col = this.groundGeo.attributes.color;
    for (let i = 0; i < this.heights.length; i++) {
      this.heights[i] = this.baseHeights ? this.baseHeights[i] : 0;
      pos.setY(i, this.heights[i]);
      if (this.baseColors) {
        col.setXYZ(i, this.baseColors[i * 3], this.baseColors[i * 3 + 1], this.baseColors[i * 3 + 2]);
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.groundGeo.computeVertexNormals();
    this.craterCount = 0;
    for (const p of this.props) {
      p.hp = p.maxHp;
      p.destroyed = false;
      p.group.visible = true;
    }
  }

  update(dt, t) {
    if (this.clouds) {
      for (const c of this.clouds) {
        const obj = c.group || c.mesh || c;
        if (!obj || !obj.position) continue;
        obj.position.x += (c.speed || 1.2) * dt;
        if (obj.position.x > 260) obj.position.x = -260;
      }
    }
    if (this.fountainDrops) {
      for (const item of this.fountainDrops) {
        const d = item.mesh || item;
        if (!d || !d.position) continue;
        const ph = (t * 2.3 + (item.phase || 0)) % 1;
        const tier = item.tier || 0;
        const ang = item.ang || 0;
        const rBase = tier === 0 ? 0.55 : (tier === 1 ? 1.45 : 2.35);
        const yTop = tier === 0 ? 5.15 : (tier === 1 ? 3.85 : 2.45);
        const r = rBase + ph * 0.92;
        const y = yTop + Math.sin(ph * Math.PI) * 0.65 - ph * 1.38;
        d.position.set(Math.cos(ang) * r, Math.max(0.72, y), Math.sin(ang) * r);
      }
    }
  }

  dispose() {
    this.scene.remove(this.root);
  }
}
