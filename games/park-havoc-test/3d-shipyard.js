// Park Havoc 3D v2.3.0 — Flagship "Shipyard" Multi-Level Arena
// 4 interconnected zones: Open Dockyard, Docked Tanker (Deck + Bridge), Below Deck (Cargo Hold + Corridors + Engine Room), Dockside Warehouse (+ Mezzanine)
// Lesson #1 compliant: fixed light pool (never adds/removes lights at runtime), pooled scorch decals, Cycles baked lightmap/AO, wet concrete detail shader.
import * as THREE from "three";

export const SHIPYARD_PLAY_LIMIT = 74;

// Multi-level zone classifier
export function getShipyardZoneName(x, z, y = 0) {
  if (x >= 18) {
    if (y < 1.6) {
      if (z < -12) return "Below Deck · Cargo Hold";
      if (z < 4) return "Below Deck · Bulkhead Corridors";
      return "Below Deck · Engine Room";
    }
    if (z >= 28 && y >= 6.0) return y >= 10.0 ? "Tanker · Upper Bridge" : "Tanker · Bridge Ops";
    if (y >= 5.5) return "Tanker · Overhead Catwalk";
    return "Tanker · Main Deck";
  }
  if (x <= -23 && z >= -31 && z <= 31) {
    return y >= 3.6 ? "Warehouse · Mezzanine" : "Dockside Warehouse";
  }
  return "Open Dockyard";
}

// Curated spawns spread across all 4 zones & multiple levels
export const SHIPYARD_SPAWNS = [
  { x: -12, y: 0,    z: -28, yaw: -2.14, zone: "dock" },
  { x:  32, y: 3.2,  z: -16, yaw:  1.15, zone: "tanker_deck" },
  { x: -54, y: 4.6,  z: -18, yaw: -1.45, zone: "mezzanine" },
  { x:  40, y: -0.8, z: -26, yaw:  3.10, zone: "cargo_hold" },
  { x: -40, y: 0,    z:   0, yaw: -1.57, zone: "warehouse" },
  { x: -54, y: 4.6,  z:   6, yaw: -1.65, zone: "mezzanine" },
  { x:  32, y: 3.2,  z: -34, yaw: -2.65, zone: "tanker_deck" },
  { x:  48, y: 3.2,  z:   4, yaw:  1.45, zone: "tanker_deck" },
  { x:  36, y: 7.2,  z:  34, yaw:  0.35, zone: "bridge" },
  { x:  40, y: -0.8, z: -28, yaw:  3.10, zone: "cargo_hold" },
  { x:  42, y: -0.8, z:  14, yaw:  0.05, zone: "engine_room" },
  { x: -48, y: 0,    z: -48, yaw: -2.35, zone: "dock" },
];

// Injects baked Cycles lightmap/AO, ground grime, vertical rust streaks, and wet dock puddles
function applyShipyardDetailShader(mat, { lightmap = null, aoMap = null, wetPuddles = false, grimeHeight = 1.4, rustStreaks = 0.28 } = {}) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uShipLM = { value: lightmap };
    shader.uniforms.uShipAO = { value: aoMap };
    shader.uniforms.uHasLM = { value: lightmap ? 1.0 : 0.0 };
    shader.uniforms.uHasAO = { value: aoMap ? 1.0 : 0.0 };
    shader.uniforms.uWetPuddles = { value: wetPuddles ? 1.0 : 0.0 };
    shader.uniforms.uGrimeH = { value: grimeHeight };
    shader.uniforms.uRustStreaks = { value: rustStreaks };

    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vShipWorldPos;\nvarying vec3 vShipWorldNor;")
      .replace("#include <worldpos_vertex>", [
        "#include <worldpos_vertex>",
        "vec4 sWp = modelMatrix * vec4(transformed, 1.0);",
        "#ifdef USE_INSTANCING",
        "  sWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);",
        "#endif",
        "vShipWorldPos = sWp.xyz;",
        "vShipWorldNor = normalize(mat3(modelMatrix) * objectNormal);",
      ].join("\n"));

    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", [
        "#include <common>",
        "uniform sampler2D uShipLM;",
        "uniform sampler2D uShipAO;",
        "uniform float uHasLM;",
        "uniform float uHasAO;",
        "uniform float uWetPuddles;",
        "uniform float uGrimeH;",
        "uniform float uRustStreaks;",
        "varying vec3 vShipWorldPos;",
        "varying vec3 vShipWorldNor;",
        "float sHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }",
        "float sNoise(vec2 p) {",
        "  vec2 i = floor(p), f = fract(p);",
        "  f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(sHash(i), sHash(i + vec2(1,0)), f.x), mix(sHash(i + vec2(0,1)), sHash(i + vec2(1,1)), f.x), f.y);",
        "}",
      ].join("\n"))
      .replace("#include <color_fragment>", [
        "#include <color_fragment>",
        "float macroN = sNoise(vShipWorldPos.xz * 0.065) * 0.65 + sNoise(vShipWorldPos.xz * 0.22) * 0.35;",
        "diffuseColor.rgb *= mix(0.84, 1.12, macroN);",
        "float localH = min(abs(vShipWorldPos.y), min(abs(vShipWorldPos.y + 0.8), abs(vShipWorldPos.y - 3.2)));",
        "float grime = (1.0 - smoothstep(0.0, uGrimeH, localH)) * (0.45 + 0.55 * sNoise(vShipWorldPos.xz * 0.45));",
        "diffuseColor.rgb *= (1.0 - grime * 0.34);",
        "if (uRustStreaks > 0.01 && abs(vShipWorldNor.y) < 0.5) {",
        "  float streakCoord = (abs(vShipWorldNor.x) > 0.5 ? vShipWorldPos.z : vShipWorldPos.x) * 1.4;",
        "  float st = sNoise(vec2(streakCoord, vShipWorldPos.y * 0.18));",
        "  float rustMask = smoothstep(0.58, 0.88, st) * uRustStreaks;",
        "  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.11, 0.06), rustMask);",
        "}",
        "vec2 lmUv = clamp((vShipWorldPos.xz + 80.0) / 160.0, 0.002, 0.998);",
        "lmUv.y = 1.0 - lmUv.y;",
        "float onDock = smoothstep(2.6, 0.4, abs(vShipWorldPos.y));",
        "if (uHasAO > 0.5) {",
        "  float ao = texture2D(uShipAO, lmUv).r;",
        "  diffuseColor.rgb *= mix(1.0, mix(0.45, 1.05, ao), onDock * 0.82);",
        "}",
        "if (uHasLM > 0.5) {",
        "  vec3 lm = texture2D(uShipLM, lmUv).rgb;",
        "  diffuseColor.rgb *= mix(vec3(1.0), clamp(lm * 1.35 + vec3(0.32, 0.34, 0.40), 0.35, 1.55), onDock * 0.65);",
        "}",
      ].join("\n"))
      .replace("#include <roughnessmap_fragment>", [
        "#include <roughnessmap_fragment>",
        "if (uWetPuddles < 0.5 && vShipWorldNor.y > 0.7) {",
        "  roughnessFactor = max(roughnessFactor, 0.76);",
        "}",
        "if (uWetPuddles > 0.5 && vShipWorldNor.y > 0.7) {",
        "  float pN = sNoise(vShipWorldPos.xz * 0.14 + vec2(3.1, 7.4)) * 0.7 + sNoise(vShipWorldPos.xz * 0.34) * 0.3;",
        "  float puddle = smoothstep(0.70, 0.80, pN);",
        "  roughnessFactor = mix(max(roughnessFactor, 0.74), 0.26, puddle * 0.65);",
        "  diffuseColor.rgb *= mix(1.0, 0.78, puddle);",
        "}",
      ].join("\n"));
  };
  mat.customProgramCacheKey = () => `shipDetail_${wetPuddles ? 1 : 0}_${grimeHeight}_${rustStreaks}`;
  return mat;
}

export class ShipyardArena3D {
  constructor(scene, assets = null, opts = {}) {
    this.scene = scene;
    this.assets = assets;
    this.tier = opts.tier === "std" ? "std" : "ultra";
    this.isShipyard = true;
    this.group = new THREE.Group();
    this.group.name = "ShipyardArena3D";
    scene.add(this.group);

    this.props = [];
    this.solidBoxes = [];   // { x1, x2, z1, z2, y1, y2 }
    this.walkables = [];    // { x1, x2, z1, z2, y } or { x1, x2, z1, z2, axis: 'x'|'z', y0, y1 }
    this.craterCount = 0;
    this.maxDepression = 0;
    this._scorchPool = [];
    this._scorchIdx = 0;
    this._firePlanes = [];
    this._smokeCols = [];
    this._radarMast = null;
    this._waterMesh = null;
    this._arenaLights = [];
    this._disposables = [];

    this._buildMaterials();
    this._buildFixedLights();
    this._buildDockyard();
    this._buildWarehouse();
    this._buildTanker();
    this._buildBelowDeck();
    this._buildGantryCranes();
    this._buildSetDressingAndProps();
    this._buildDetailPass();
    this._buildHarborBackdrop();
    this._initScorchPool();
    this._buildNavGraph();
  }

  _track(obj) { this._disposables.push(obj); return obj; }

  _makePbrMat(texKey, { color = 0xffffff, roughness = 0.78, metalness = 0.15, repeat = 4, wetPuddles = false, grimeHeight = 1.4, rustStreaks = 0.25, envMapIntensity: optsEnv } = {}) {
    const t = this.assets?.textures?.[texKey];
    const params = { color, roughness, metalness };
    if (t?.diff) {
      const d = t.diff.clone();
      d.repeat.set(repeat, repeat);
      d.wrapS = d.wrapT = THREE.RepeatWrapping;
      d.needsUpdate = true;
      params.map = d;
    }
    const norTex = t?.normal || t?.nor; if (norTex) {
      const n = norTex.clone();
      n.repeat.set(repeat, repeat);
      n.wrapS = n.wrapT = THREE.RepeatWrapping;
      n.needsUpdate = true;
      params.normalMap = n;
      params.normalScale = new THREE.Vector2(0.95, 0.95);
    }
    if (t?.rough) {
      const r = t.rough.clone();
      r.repeat.set(repeat, repeat);
      r.wrapS = r.wrapT = THREE.RepeatWrapping;
      r.needsUpdate = true;
      params.roughnessMap = r;
    }
    const mat = new THREE.MeshStandardMaterial(params);
    mat.envMapIntensity = optsEnv !== undefined ? optsEnv : (this.tier === "ultra" ? 0.55 : 0.42);
    applyShipyardDetailShader(mat, {
      lightmap: this.assets?.shipyardLightmap || null,
      aoMap: this.assets?.shipyardAo || null,
      wetPuddles,
      grimeHeight,
      rustStreaks,
    });
    return this._track(mat);
  }

  _buildMaterials() {
    this.m = {
      dockConcrete: this._makePbrMat("dock_concrete", { color: 0xa2a5a6, roughness: 0.90, metalness: 0.03, repeat: 28, wetPuddles: false, grimeHeight: 0.5, rustStreaks: 0.0, envMapIntensity: 0.26 }),
      warehouseFloor: this._makePbrMat("dock_concrete", { color: 0x8a8f94, roughness: 0.86, metalness: 0.05, repeat: 12, wetPuddles: false, grimeHeight: 0.6, rustStreaks: 0.0, envMapIntensity: 0.28 }),
      warehouseWall: this._makePbrMat("corrugated_metal", { color: 0x7e8790, roughness: 0.76, metalness: 0.28, repeat: 6, rustStreaks: 0.28, envMapIntensity: 0.50 }),
      concreteWall: this._makePbrMat("warehouse_wall", { color: 0x8a8e92, roughness: 0.88, metalness: 0.04, repeat: 5, rustStreaks: 0.22, envMapIntensity: 0.34 }),
      hullRed: this._makePbrMat("ship_steel", { color: 0x84352c, roughness: 0.72, metalness: 0.38, repeat: 6, rustStreaks: 0.34, envMapIntensity: 0.48 }),
      hullDark: this._makePbrMat("ship_steel", { color: 0x5c6773, roughness: 0.70, metalness: 0.42, repeat: 6, rustStreaks: 0.30, envMapIntensity: 0.48 }),
      deckSteel: this._makePbrMat("deck_plate", { color: 0x626a73, roughness: 0.78, metalness: 0.35, repeat: 16, wetPuddles: false, rustStreaks: 0.12, envMapIntensity: 0.36 }),
      bridgeWhite: this._makePbrMat("warehouse_wall", { color: 0xadb4bc, roughness: 0.74, metalness: 0.22, repeat: 4, rustStreaks: 0.3 }),
      craneYellow: this._makePbrMat("ship_steel", { color: 0xc47b26, roughness: 0.66, metalness: 0.42, repeat: 5, rustStreaks: 0.40, envMapIntensity: 0.46 }),
      pipeSteel: this._makePbrMat("ship_steel", { color: 0x707982, roughness: 0.48, metalness: 0.75, repeat: 4, rustStreaks: 0.22 }),
      hazardYellow: this._track(new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.52, metalness: 0.35 })),
      darkIron: this._track(new THREE.MeshStandardMaterial({ color: 0x262b31, roughness: 0.55, metalness: 0.72 })),
      pipeRed: this._track(new THREE.MeshStandardMaterial({ color: 0x9e2a23, roughness: 0.48, metalness: 0.55 })),
      emissiveSodium: this._track(new THREE.MeshBasicMaterial({ color: 0xffc878 })),
      emissiveCool: this._track(new THREE.MeshBasicMaterial({ color: 0xc8e4ff })),
      emissiveWindow: this._track(new THREE.MeshBasicMaterial({ color: 0xffb85c })),
      emissiveBeacon: this._track(new THREE.MeshBasicMaterial({ color: 0xff3b24 })),
      emissivePanel: this._track(new THREE.MeshBasicMaterial({ color: 0x38d8ff })),
      crateWood: this._makePbrMat("warehouse_wall", { color: 0x7a5c3e, roughness: 0.85, metalness: 0.05, repeat: 2, rustStreaks: 0.1 }),
      grating: this._makePbrMat("deck_plate", { color: 0x76808a, roughness: 0.72, metalness: 0.42, repeat: 10, rustStreaks: 0.18, envMapIntensity: 0.40 }),
    };
  }

  // Fixed light pool for Shipyard (never modified during combat — Lesson #1)
  _buildFixedLights() {
    const isUltra = this.tier === "ultra";
    const specs = isUltra ? [
      { pos: [-12, 13.5, -24], col: 0xffaa4c, int: 115, dist: 56 },
      { pos: [-12, 13.5,  24], col: 0xffaa4c, int: 115, dist: 56 },
      { pos: [ 38, 10.5,   0], col: 0x9ccaff, int: 105, dist: 58 },
      { pos: [-45,  8.5,   0], col: 0xffbe6b, int: 150, dist: 60 },
      { pos: [ 41,  2.3, -28], col: 0xffa84c, int:  95, dist: 38 },
      { pos: [ 42,  2.3,  14], col: 0x78c8ff, int:  95, dist: 38 },
    ] : [
      { pos: [-12, 13.5,   0], col: 0xffaa4c, int: 110, dist: 64 },
      { pos: [ 38, 10.5,   0], col: 0x9ccaff, int: 100, dist: 58 },
    ];
    for (const s of specs) {
      const pl = new THREE.PointLight(s.col, s.int, s.dist, 1.5);
      pl.position.set(s.pos[0], s.pos[1], s.pos[2]);
      pl.castShadow = false;
      this.group.add(pl);
      this._arenaLights.push(pl);
    }
  }

  _addBox(cx, cy, cz, sx, sy, sz, mat, { collide = true, castShadow = true, receiveShadow = true, walkableTop = false } = {}) {
    const geo = this._track(new THREE.BoxGeometry(sx, sy, sz));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    this.group.add(mesh);
    if (collide) {
      this.solidBoxes.push({
        x1: cx - sx * 0.5, x2: cx + sx * 0.5,
        z1: cz - sz * 0.5, z2: cz + sz * 0.5,
        y1: cy - sy * 0.5, y2: cy + sy * 0.5,
      });
    }
    if (walkableTop) {
      this.walkables.push({
        x1: cx - sx * 0.5, x2: cx + sx * 0.5,
        z1: cz - sz * 0.5, z2: cz + sz * 0.5,
        y: cy + sy * 0.5,
      });
    }
    return mesh;
  }

  // Adds a walkable sloped ramp/staircase with visual steps or steel ramp + handrails
  _addRamp({ x1, x2, z1, z2, axis, y0, y1, mat = null, rails = true, steps = 0 }) {
    this.walkables.push({ x1, x2, z1, z2, axis, y0, y1 });
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const w = x2 - x1;
    const l = z2 - z1;
    const dy = y1 - y0;
    const run = axis === "x" ? w : l;
    const slopeLen = Math.hypot(run, dy);
    const angle = Math.atan2(dy, run);
    const rampMat = mat || this.m.grating;

    const slabGeo = this._track(new THREE.BoxGeometry(axis === "x" ? slopeLen : w, 0.24, axis === "z" ? slopeLen : l));
    const slab = new THREE.Mesh(slabGeo, rampMat);
    slab.position.set(cx, (y0 + y1) * 0.5 - 0.12, cz);
    if (axis === "x") slab.rotation.z = angle;
    else slab.rotation.x = -angle;
    slab.castShadow = true;
    slab.receiveShadow = true;
    this.group.add(slab);

    if (steps > 0) {
      const stepMat = this.m.darkIron;
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const sy = y0 + dy * t;
        const sg = this._track(new THREE.BoxGeometry(axis === "x" ? run / steps : w * 0.94, 0.12, axis === "z" ? run / steps : l * 0.94));
        const sm = new THREE.Mesh(sg, stepMat);
        sm.position.set(
          axis === "x" ? x1 + run * t : cx,
          sy - 0.05,
          axis === "z" ? z1 + run * t : cz
        );
        sm.receiveShadow = true;
        this.group.add(sm);
      }
    }

    if (rails) {
      const railMat = this.m.hazardYellow;
      for (const side of [-1, 1]) {
        const rg = this._track(new THREE.BoxGeometry(axis === "x" ? slopeLen : 0.08, 0.08, axis === "z" ? slopeLen : 0.08));
        const rm = new THREE.Mesh(rg, railMat);
        rm.position.set(
          axis === "x" ? cx : cx + side * (w * 0.5 - 0.08),
          (y0 + y1) * 0.5 + 0.95,
          axis === "z" ? cz : cz + side * (l * 0.5 - 0.08)
        );
        if (axis === "x") rm.rotation.z = angle;
        else rm.rotation.x = -angle;
        this.group.add(rm);
      }
    }
  }

  _addHaloSprite(x, y, z, colorHex, size = 6.5, opacity = 0.55) {
    if (!this._haloTex) {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.25, "rgba(255,235,200,0.65)");
      g.addColorStop(0.6, "rgba(255,180,100,0.18)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      this._haloTex = this._track(new THREE.CanvasTexture(c));
    }
    const smat = this._track(new THREE.SpriteMaterial({
      map: this._haloTex,
      color: colorHex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    const sp = new THREE.Sprite(smat);
    sp.position.set(x, y, z);
    sp.scale.set(size, size, 1);
    this.group.add(sp);
    return sp;
  }

  _buildDockyard() {
    // Concrete dock apron (-78..+15, z -78..+78, top at y=0)
    const apronGeo = this._track(new THREE.BoxGeometry(93, 3.2, 156));
    const apron = new THREE.Mesh(apronGeo, this.m.dockConcrete);
    apron.position.set(-31.5, -1.6, 0);
    apron.receiveShadow = true;
    this.group.add(apron);
    this.walkables.push({ x1: -76, x2: 14.6, z1: -76, z2: 76, y: 0 });

    // Quay edge concrete curb & rubber dock fenders along x=14.6
    this._addBox(14.5, 0.16, 0, 0.8, 0.32, 152, this.m.hazardYellow, { collide: false });
    for (let z = -66; z <= 66; z += 12) {
      this._addBox(15.2, -0.8, z, 0.7, 1.8, 1.1, this.m.darkIron, { collide: false });
    }

    // Perimeter industrial security wall / fence around West, North, South edges
    this._addBox(-75, 2.2, 0, 1.0, 4.4, 152, this.m.concreteWall, { collide: true });
    this._addBox(-30, 2.2, -75, 92, 4.4, 1.0, this.m.concreteWall, { collide: true });
    this._addBox(-30, 2.2, 75, 92, 4.4, 1.0, this.m.concreteWall, { collide: true });

    // Harbor water plane (east of quay & surrounding distant harbor)
    const waterGeo = this._track(new THREE.PlaneGeometry(520, 520, 1, 1));
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = this._track(new THREE.MeshStandardMaterial({
      color: 0x0b1a28,
      roughness: 0.14,
      metalness: 0.65,
      envMapIntensity: 1.6,
    }));
    this._waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this._waterMesh.position.set(110, -2.6, 0);
    this._waterMesh.receiveShadow = true;
    this.group.add(this._waterMesh);

    // 6 Tall Industrial Floodlight Towers with emissive heads + additive bloom halos
    const towers = [
      [-12, -40, 0xffc070], [-12, 0, 0xffc070], [-12, 40, 0xffc070],
      [ 11, -38, 0xc0e0ff], [ 11, 38, 0xc0e0ff], [-44, -52, 0xffc070],
    ];
    for (const [tx, tz, col] of towers) {
      this._addBox(tx, 7.0, tz, 0.55, 14.0, 0.55, this.m.darkIron, { collide: true });
      this._addBox(tx, 14.1, tz, 2.4, 0.55, 0.7, this.m.darkIron, { collide: false });
      const head = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(2.1, 0.42, 0.45)),
        col === 0xc0e0ff ? this.m.emissiveCool : this.m.emissiveSodium
      );
      head.position.set(tx, 13.85, tz);
      this.group.add(head);
      this._addHaloSprite(tx, 13.8, tz, col, 9.5, 0.52);
    }

    // Concrete Jersey barriers along dock lanes for tactical waist-high cover
    const barriers = [
      [-6, -24, 0], [-6, -20, 0], [-16, -14, Math.PI * 0.5],
      [2, 10, 0], [2, 14, 0], [-14, 30, Math.PI * 0.4],
      [-28, -42, 0.2], [-28, 40, -0.2],
    ];
    for (const [bx, bz, rot] of barriers) {
      const m = this._addBox(bx, 0.55, bz, 0.75, 1.1, 3.2, this.m.concreteWall, { collide: true });
      m.rotation.y = rot;
    }
  }

  _buildWarehouse() {
    // Dockside Warehouse: x -66..-24, z -30..+30, height 11.2m, 3 wide open bay doors
    const h = 11.2;
    this._addBox(-45, 0.04, 0, 42, 0.08, 60, this.m.warehouseFloor, { collide: false, walkableTop: true });
    // West solid wall
    this._addBox(-66, h * 0.5, 0, 0.9, h, 60.8, this.m.warehouseWall, { collide: true });
    // East wall (facing dock) with 2 huge 12m wide cargo bay openings at z=-10..+2 and z=+12..+22
    this._addBox(-24, h * 0.5, -21, 0.9, h, 18, this.m.warehouseWall, { collide: true });
    this._addBox(-24, h * 0.5,   7, 0.9, h,  8, this.m.warehouseWall, { collide: true });
    this._addBox(-24, h * 0.5,  26, 0.9, h,  8, this.m.warehouseWall, { collide: true });
    // Lintels & rolled shutters above bay openings
    this._addBox(-24, 8.6, -5, 1.1, 5.2, 14, this.m.warehouseWall, { collide: false });
    this._addBox(-24, 8.6, 17, 1.1, 5.2, 12, this.m.warehouseWall, { collide: false });
    // North & South walls with central 12m drive-through openings
    this._addBox(-54, h * 0.5, -30, 24, h, 0.9, this.m.warehouseWall, { collide: true });
    this._addBox(-29, h * 0.5, -30, 10, h, 0.9, this.m.warehouseWall, { collide: true });
    this._addBox(-38, 8.6,     -30, 12, 5.2, 1.1, this.m.warehouseWall, { collide: false });
    this._addBox(-54, h * 0.5,  30, 24, h, 0.9, this.m.warehouseWall, { collide: true });
    this._addBox(-29, h * 0.5,  30, 10, h, 0.9, this.m.warehouseWall, { collide: true });
    this._addBox(-38, 8.6,      30, 12, 5.2, 1.1, this.m.warehouseWall, { collide: false });

    // Roof + exposed steel I-beam trusses + hanging high-bay sodium lamps
    this._addBox(-45, h + 0.3, 0, 44, 0.6, 62, this.m.hullDark, { collide: false });
    for (let z = -22; z <= 22; z += 11) {
      this._addBox(-45, h - 0.6, z, 41.5, 0.55, 0.45, this.m.darkIron, { collide: false });
      for (const lx of [-54, -36]) {
        const lamp = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.6, 0.25, 0.6)), this.m.emissiveSodium);
        lamp.position.set(lx, h - 1.1, z);
        this.group.add(lamp);
        this._addHaloSprite(lx, h - 1.3, z, 0xffb860, 5.2, 0.38);
      }
    }

    // Upper Mezzanine (y = 4.6) along West (-65..-48, z -29..+28) and North (-48..-25, z -29..-17)
    this._addBox(-56.5, 4.45, -0.5, 17, 0.3, 57, this.m.grating, { collide: false, walkableTop: true });
    this._addBox(-36.5, 4.45, -23, 23, 0.3, 12, this.m.grating, { collide: false, walkableTop: true });
    // Mezzanine support columns & yellow safety railings
    for (let z = -24; z <= 24; z += 12) {
      this._addBox(-48.3, 2.2, z, 0.45, 4.4, 0.45, this.m.darkIron, { collide: true });
    }
    this._addBox(-48.1, 5.5, -6, 0.12, 0.12, 34, this.m.hazardYellow, { collide: false });
    this._addBox(-36.5, 5.5, -17.1, 18, 0.12, 0.12, this.m.hazardYellow, { collide: false });

    // Two wide staircases up to Mezzanine
    this._addRamp({ x1: -48.0, x2: -44.2, z1: 8, z2: 22, axis: "z", y0: 4.6, y1: 0.0, steps: 14 });
    this._addRamp({ x1: -36.0, x2: -32.2, z1: -17, z2: -5, axis: "z", y0: 4.6, y1: 0.0, steps: 14 });

    // Industrial shelving racks & stacked cargo crates inside warehouse ground floor
    for (const [rx, rz] of [[-58, -14], [-58, 12], [-36, 4]]) {
      this._addBox(rx, 1.5, rz, 2.4, 3.0, 9.5, this.m.crateWood, { collide: true });
      this._addBox(rx, 3.05, rz, 2.6, 0.14, 9.8, this.m.darkIron, { collide: false });
    }
  }

  _buildTanker() {
    // Docked Oil Tanker Hull: x +18..+64, z -60..+60, main deck at y=3.2
    // Outer lower hull walls (leaving hollow interior for Below Deck at x +22..+60, z -48..+24, y -0.8..+3.0!)
    // Port side hull wall (x=18.5) with Cargo Ramp Opening at z -6..+2!
    this._addBox(18.5, 1.1, -34, 1.2, 4.2, 56, this.m.hullRed, { collide: true });
    this._addBox(18.5, 1.1,  31, 1.2, 4.2, 58, this.m.hullRed, { collide: true });
    // Starboard side hull wall (x=63.5)
    this._addBox(63.5, 1.1, 0, 1.2, 4.2, 120, this.m.hullRed, { collide: true });
    // Bow & Stern bulkheads + tapered bow prow
    this._addBox(41, 1.1, -59.5, 46, 4.2, 1.5, this.m.hullRed, { collide: true });
    this._addBox(41, 1.1,  59.5, 46, 4.2, 1.5, this.m.hullRed, { collide: true });
    const bowGeo = this._track(new THREE.CylinderGeometry(1.5, 22, 18, 4));
    bowGeo.rotateX(-Math.PI / 2);
    bowGeo.rotateY(Math.PI / 4);
    const bow = new THREE.Mesh(bowGeo, this.m.hullRed);
    bow.position.set(41, 1.2, -68);
    bow.scale.set(1.0, 0.22, 1.0);
    this.group.add(bow);

    // Main Deck Slab (y=3.2) split around the 2 stairwell hatch openings (x 23..29, z -34..-24 and z +14..+24)
    this._addBox(41, 3.05, -47, 45, 0.3, 26, this.m.deckSteel, { collide: false, walkableTop: true });
    this._addBox(46.5, 3.05, -29, 34, 0.3, 10, this.m.deckSteel, { collide: false, walkableTop: true });
    this._addBox(20.5, 3.05, -29, 5, 0.3, 10, this.m.deckSteel, { collide: false, walkableTop: true });
    this._addBox(41, 3.05, -5, 45, 0.3, 38, this.m.deckSteel, { collide: false, walkableTop: true });
    this._addBox(46.5, 3.05, 19, 34, 0.3, 10, this.m.deckSteel, { collide: false, walkableTop: true });
    this._addBox(20.5, 3.05, 19, 5, 0.3, 10, this.m.deckSteel, { collide: false, walkableTop: true });
    this._addBox(41, 3.05, 42, 45, 0.3, 36, this.m.deckSteel, { collide: false, walkableTop: true });

    // Deck Bulwark Railings (leave gaps at gangways z=-18 and z=+18)
    this._addBox(18.6, 3.85, -42, 0.3, 1.1, 36, this.m.hullDark, { collide: true });
    this._addBox(18.6, 3.85,   0, 0.3, 1.1, 28, this.m.hullDark, { collide: true });
    this._addBox(18.6, 3.85,  42, 0.3, 1.1, 36, this.m.hullDark, { collide: true });
    this._addBox(63.4, 3.85,   0, 0.3, 1.1, 118, this.m.hullDark, { collide: true });

    // 2 Wide Gangway Ramps from Dock (x=12, y=0) up to Tanker Main Deck (x=20, y=3.2)
    this._addRamp({ x1: 12.0, x2: 20.0, z1: -20.5, z2: -15.5, axis: "x", y0: 0.0, y1: 3.2, steps: 0 });
    this._addRamp({ x1: 12.0, x2: 20.0, z1:  15.5, z2:  20.5, axis: "x", y0: 0.0, y1: 3.2, steps: 0 });

    // Central Oil Pipe Manifold Spine on Main Deck (x=40..44, z=-48..+24)
    for (const px of [39.5, 41.0, 42.5]) {
      const pGeo = this._track(new THREE.CylinderGeometry(0.36, 0.36, 72, 10));
      pGeo.rotateX(Math.PI / 2);
      const pm = new THREE.Mesh(pGeo, px === 41.0 ? this.m.pipeRed : this.m.pipeSteel);
      pm.position.set(px, 4.15, -12);
      pm.castShadow = true;
      pm.receiveShadow = true;
      this.group.add(pm);
    }
    this._addBox(41.0, 3.85, -12, 3.8, 1.3, 72, this.m.darkIron, { collide: true, castShadow: false });

    // Overhead Steel Catwalk above Pipe Spine (y=6.2, x 38.5..43.5, z -24..+14) + stairs at both ends
    this._addBox(41.0, 6.08, -5, 4.6, 0.24, 38, this.m.grating, { collide: false, walkableTop: true });
    this._addRamp({ x1: 39.2, x2: 42.8, z1: -34, z2: -24, axis: "z", y0: 3.2, y1: 6.2, steps: 12 });
    this._addRamp({ x1: 39.2, x2: 42.8, z1:  14, z2:  24, axis: "z", y0: 6.2, y1: 3.2, steps: 12 });

    // Multi-Storey Bridge Superstructure Tower (x +24..+58, z +30..+56)
    // Level 1 support base (open breezeway through center x 35..47!)
    this._addBox(29.5, 5.2, 43, 11, 4.0, 24, this.m.bridgeWhite, { collide: true });
    this._addBox(52.5, 5.2, 43, 11, 4.0, 24, this.m.bridgeWhite, { collide: true });
    // Level 2 Bridge Balcony & Ops Deck (y=7.2)
    this._addBox(41, 7.05, 43, 36, 0.3, 26, this.m.deckSteel, { collide: false, walkableTop: true });
    // Level 2 Cabin Enclosure (x 30..52, z 38..54) with recessed glowing emissive windows
    this._addBox(41, 9.1, 46, 22, 3.8, 15, this.m.bridgeWhite, { collide: true });
    for (let wx = 32; wx <= 50; wx += 4.5) {
      const win = new THREE.Mesh(this._track(new THREE.BoxGeometry(2.8, 1.35, 0.2)), this.m.emissiveWindow);
      win.position.set(wx, 9.4, 38.4);
      this.group.add(win);
      this._addHaloSprite(wx, 9.4, 37.8, 0xffaa44, 4.0, 0.32);
    }
    // Exterior stairs from Main Deck (y=3.2) to Level 2 Bridge (y=7.2)
    this._addRamp({ x1: 21.0, x2: 24.4, z1: 20, z2: 31, axis: "z", y0: 3.2, y1: 7.2, steps: 14 });

    // Level 3 Upper Bridge Wing / Overwatch (y=11.2, x 28..54, z 37..54) + stairs from L2
    this._addBox(41, 11.05, 45.5, 26, 0.3, 17, this.m.deckSteel, { collide: false, walkableTop: true });
    this._addRamp({ x1: 54.0, x2: 57.6, z1: 33, z2: 45, axis: "z", y0: 7.2, y1: 11.2, steps: 14 });
    // Smoke funnel behind bridge
    this._addBox(41, 13.8, 52.5, 5.2, 5.2, 4.2, this.m.hullRed, { collide: true });
    this._addBox(41, 16.6, 52.5, 5.4, 0.9, 4.4, this.m.darkIron, { collide: false });
  }

  _buildBelowDeck() {
    // Below Deck Floor (y = -0.8, x +20..+62, z -50..+28)
    this._addBox(41, -0.95, -11, 42, 0.3, 78, this.m.grating, { collide: false, walkableTop: true });

    // 2 Interior Stairwells connecting Main Deck (y=3.2) down to Below Deck (y=-0.8)
    this._addRamp({ x1: 23.2, x2: 28.8, z1: -34, z2: -24, axis: "z", y0: 3.2, y1: -0.8, steps: 14 });
    this._addRamp({ x1: 23.2, x2: 28.8, z1:  14, z2:  24, axis: "z", y0: -0.8, y1: 3.2, steps: 14 });

    // Lower Dock Side Cargo Door Ramp (x 14..22, z -5..+1, y 0.0 -> -0.8)
    this._addRamp({ x1: 14.0, x2: 22.0, z1: -5.0, z2: 1.0, axis: "x", y0: 0.0, y1: -0.8, rails: false });

    // Cargo Hold (z -46..-12): steel hull rib arches & stacked cargo crates
    for (let z = -44; z <= -16; z += 7) {
      this._addBox(21.5, 1.1, z, 0.8, 3.8, 0.7, this.m.hullDark, { collide: false });
      this._addBox(60.5, 1.1, z, 0.8, 3.8, 0.7, this.m.hullDark, { collide: false });
      this._addBox(41, 2.75, z, 39, 0.45, 0.6, this.m.hullDark, { collide: false });
      const lamp = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.4, 0.22, 0.4)), this.m.emissiveSodium);
      lamp.position.set(41, 2.5, z);
      this.group.add(lamp);
      this._addHaloSprite(41, 2.3, z, 0xffb050, 4.4, 0.36);
    }
    this._addBox(36, 0.4, -34, 4.5, 2.4, 4.5, this.m.crateWood, { collide: true });
    this._addBox(48, 0.4, -24, 5.0, 2.4, 3.6, this.m.crateWood, { collide: true });

    // Tight Bulkhead Corridors (z -12..+4): watertight bulkhead walls with wide doorways
    this._addBox(31, 1.1, -12, 18, 3.8, 0.8, this.m.hullDark, { collide: true });
    this._addBox(54, 1.1, -12, 14, 3.8, 0.8, this.m.hullDark, { collide: true });
    this._addBox(31, 1.1,   4, 18, 3.8, 0.8, this.m.hullDark, { collide: true });
    this._addBox(54, 1.1,   4, 14, 3.8, 0.8, this.m.hullDark, { collide: true });
    // Central corridor divider creating twin CQB lanes
    this._addBox(42, 1.1, -4, 0.8, 3.8, 10, this.m.hullDark, { collide: true });

    // Engine Room (z +4..+24): control panels & glowing status strips
    for (const ex of [36, 50]) {
      const panel = new THREE.Mesh(this._track(new THREE.BoxGeometry(2.4, 0.9, 0.25)), this.m.emissivePanel);
      panel.position.set(ex, 1.4, 23.2);
      this.group.add(panel);
      this._addHaloSprite(ex, 1.5, 22.8, 0x38d8ff, 3.8, 0.35);
    }
    // Engine room glowing red/amber hazard beacon
    const bcn = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.28, 8, 8)), this.m.emissiveBeacon);
    bcn.position.set(43, 2.5, 14);
    this.group.add(bcn);
    this._addHaloSprite(43, 2.4, 14, 0xff4020, 4.8, 0.4);
  }

  _makeHazardStripeTex() {
    if (this._hazTex) return this._hazTex;
    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#d99b26"; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#1c1f24";
    for (let i = -128; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i + 16, 0); ctx.lineTo(i - 112, 128); ctx.lineTo(i - 128, 128);
      ctx.closePath(); ctx.fill();
    }
    const t = this._track(new THREE.CanvasTexture(c));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    this._hazTex = t;
    return t;
  }

  _buildGantryCranes() {
    const hazMat = this._track(new THREE.MeshStandardMaterial({ map: this._makeHazardStripeTex(), roughness: 0.72, metalness: 0.25 }));
    for (const zc of [-52, 26]) {
      // 4 massive A-frame painted-steel legs with stepped hazard pedestals, I-beam flanges & cross-bracing
      for (const lx of [-2, 13]) {
        for (const dz of [-3.4, 3.4]) {
          // Stepped concrete/hazard base pedestal
          this._addBox(lx, 0.55, zc + dz, 1.85, 1.1, 1.85, hazMat, { collide: true });
          this._addBox(lx, 1.25, zc + dz, 1.55, 0.35, 1.55, this.m.darkIron, { collide: false });
          // Main painted-steel shaft + I-beam vertical flange ribs
          this._addBox(lx, 11.4, zc + dz, 1.18, 20.6, 1.18, this.m.craneYellow, { collide: true });
          this._addBox(lx, 11.4, zc + dz, 1.42, 20.4, 0.24, this.m.hullDark, { collide: false });
          this._addBox(lx, 11.4, zc + dz, 0.24, 20.4, 1.42, this.m.hullDark, { collide: false });
          // Horizontal gusset collar plates every 5m
          for (const cy of [5.5, 10.5, 15.5, 19.5]) {
            this._addBox(lx, cy, zc + dz, 1.52, 0.28, 1.52, this.m.darkIron, { collide: false });
          }
        }
        // Horizontal portal tie beam + upper service catwalk & handrail
        this._addBox(lx, 9.6, zc, 1.05, 0.95, 8.2, this.m.craneYellow, { collide: false });
        this._addBox(lx, 10.18, zc, 1.35, 0.14, 8.4, this.m.darkIron, { collide: false });
        this._addBox(lx - 0.62, 10.95, zc, 0.08, 0.08, 8.2, this.m.hazardYellow, { collide: false });
        // Diagonal lattice X-bracing between paired legs
        for (const [cy, ang] of [[5.2, 0.56], [5.2, -0.56], [14.8, 0.56], [14.8, -0.56]]) {
          const brace = this._addBox(lx, cy, zc, 0.24, 0.24, 7.6, this.m.hullDark, { collide: false });
          brace.rotation.x = ang;
        }
      }
      // Vertical steel maintenance ladder up the landside leg (-2, zc + 3.4)
      for (const lz of [zc + 3.4 - 0.26, zc + 3.4 + 0.26]) {
        this._addBox(-2.78, 10.8, lz, 0.07, 19.5, 0.07, this.m.darkIron, { collide: false });
      }
      for (let ry = 1.6; ry <= 19.6; ry += 0.9) {
        this._addBox(-2.78, ry, zc + 3.4, 0.06, 0.06, 0.52, this.m.hazardYellow, { collide: false });
      }
      // Overhead steel boom extending 58m out over dock and tanker + lattice cross-struts
      this._addBox(18, 21.8, zc - 2.6, 58, 1.75, 1.15, this.m.craneYellow, { collide: false });
      this._addBox(18, 21.8, zc + 2.6, 58, 1.75, 1.15, this.m.craneYellow, { collide: false });
      this._addBox(18, 22.65, zc, 56, 0.55, 6.2, this.m.hullDark, { collide: false });
      for (let bx = -8; bx <= 44; bx += 6.5) {
        this._addBox(bx, 21.8, zc, 0.35, 1.5, 5.2, this.m.darkIron, { collide: false });
      }
      // Red aviation warning beacon on crane peak
      const bcn = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.45, 8, 8)), this.m.emissiveBeacon);
      bcn.position.set(13, 24.0, zc);
      this.group.add(bcn);
      this._addHaloSprite(13, 24.0, zc, 0xff3020, 7.0, 0.55);
    }
  }

  _placeModel(key, x, y, z, { rotY = 0, scale = 1, collideBox = null, walkableTop = false } = {}) {
    const src = this.assets?.models?.get(key);
    if (src) {
      const clone = src.clone(true);
      clone.position.set(x, y, z);
      clone.rotation.y = rotY;
      clone.scale.setScalar(scale);
      this.group.add(clone);
      if (collideBox) {
        const [sx, sy, sz] = collideBox;
        this.solidBoxes.push({ x1: x - sx * 0.5, x2: x + sx * 0.5, z1: z - sz * 0.5, z2: z + sz * 0.5, y1: y, y2: y + sy });
        if (walkableTop) this.walkables.push({ x1: x - sx * 0.5, x2: x + sx * 0.5, z1: z - sz * 0.5, z2: z + sz * 0.5, y: y + sy });
      }
      return clone;
    }
    // Graceful PBR fallback if asset still loading
    if (collideBox) {
      const [sx, sy, sz] = collideBox;
      return this._addBox(x, y + sy * 0.5, z, sx, sy, sz, this.m.hullDark, { collide: true, walkableTop });
    }
    return null;
  }

  _addDestructibleProp(id, kind, x, y, z, radius, height, hp, modelKey, fallbackColor) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    const src = modelKey ? this.assets?.models?.get(modelKey) : null;
    if (src) {
      group.add(src.clone(true));
    } else {
      const m = new THREE.Mesh(
        this._track(new THREE.CylinderGeometry(radius * 0.65, radius * 0.7, height, 10)),
        this._track(new THREE.MeshStandardMaterial({ color: fallbackColor, roughness: 0.65, metalness: 0.5 }))
      );
      m.position.y = height * 0.5;
      m.castShadow = true;
      group.add(m);
    }
    this.group.add(group);
    this.props.push({ id, kind, x, y, z, radius, height, hp, maxHp: hp, destroyed: false, mesh: group, color: fallbackColor });
  }

  _addBurningBarrel(x, y, z) {
    // Persistent burning barrel fire with crossed additive flame planes (ZERO runtime lights!)
    if (!this._fireTex) {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(64, 88, 6, 64, 60, 56);
      g.addColorStop(0, "rgba(255,250,210,1)");
      g.addColorStop(0.3, "rgba(255,150,30,0.92)");
      g.addColorStop(0.65, "rgba(210,45,10,0.45)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      this._fireTex = this._track(new THREE.CanvasTexture(c));
    }
    const fmat = this._track(new THREE.MeshBasicMaterial({
      map: this._fireTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    const g = new THREE.Group();
    g.position.set(x, y + 1.35, z);
    for (let i = 0; i < 2; i++) {
      const p = new THREE.Mesh(this._track(new THREE.PlaneGeometry(1.4, 1.9)), fmat);
      p.rotation.y = i * Math.PI * 0.5;
      g.add(p);
    }
    this.group.add(g);
    this._firePlanes.push({ group: g, phase: Math.random() * 6.28 });
    this._addHaloSprite(x, y + 1.6, z, 0xff6e1a, 5.2, 0.42);
  }

  _buildSetDressingAndProps() {
    // Shipping Containers (Meshy ship_container_red & ship_container_blue) forming tactical lanes
    const containers = [
      // [key, x, y, z, rotY, sx, sy, sz, walkableTop]
      ["ship_container_red",  -8, 0.0, -46, 0,           3.0, 2.8, 12.2, true],
      ["ship_container_blue", -8, 2.8, -46, 0,           3.0, 2.8, 12.2, false],
      ["ship_container_blue",-18, 0.0, -40, Math.PI/2,  12.2, 2.8,  3.0, true],
      ["ship_container_red",  -2, 0.0,  -8, 0,           3.0, 2.8, 12.2, true], // climbable via ramp!
      ["ship_container_blue",-16, 0.0,   8, 0,           3.0, 2.8, 12.2, false],
      ["ship_container_red", -16, 2.8,   8, 0,           3.0, 2.8, 12.2, false],
      ["ship_container_red",  -4, 0.0,  24, Math.PI/2,  12.2, 2.8,  3.0, true],
      ["ship_container_blue",-10, 0.0,  48, 0,           3.0, 2.8, 12.2, false],
      ["ship_container_red", -10, 2.8,  48, 0,           3.0, 2.8, 12.2, false],
      ["ship_container_red", -34, 0.0, -48, Math.PI/2,  12.2, 2.8,  3.0, false],
      ["ship_container_blue",-36, 0.0,  46, Math.PI/2,  12.2, 2.8,  3.0, false],
      ["ship_container_red",  52, 3.2, -32, 0,           3.0, 2.8, 12.2, true],
    ];
    for (const [k, x, y, z, rotY, sx, sy, sz, walk] of containers) {
      this._placeModel(k, x, y, z, { rotY, collideBox: [sx, sy, sz], walkableTop: walk });
    }
    // Steel ramp onto the central dock container (-2, 0, -8) for sniper height
    this._addRamp({ x1: -3.5, x2: -0.5, z1: -20.5, z2: -14.1, axis: "z", y0: 0.0, y1: 2.8, rails: false });

    // Forklifts (Meshy ship_forklift)
    this._placeModel("ship_forklift", -18, 0, -18, { rotY: 0.7, collideBox: [2.2, 2.4, 3.4] });
    this._placeModel("ship_forklift", -34, 0,  16, { rotY: -1.1, collideBox: [2.2, 2.4, 3.4] });
    this._placeModel("ship_forklift",  -2, 0,  38, { rotY: 2.4, collideBox: [2.2, 2.4, 3.4] });

    // Mooring Bollards along quay edge (Meshy ship_bollard)
    for (const bz of [-56, -36, -8, 10, 32, 54]) {
      this._placeModel("ship_bollard", 13.0, 0, bz, { rotY: Math.PI * 0.5, collideBox: [1.1, 1.1, 1.1] });
    }

    // Engine Room Diesel Generators (Meshy ship_generator)
    this._placeModel("ship_generator", 34, -0.8, 14, { rotY: 0, collideBox: [3.2, 3.0, 5.0] });
    this._placeModel("ship_generator", 50, -0.8, 14, { rotY: Math.PI, collideBox: [3.2, 3.0, 5.0] });

    // Gantry Crane Operator Cabs mounted on overhead booms (Meshy ship_crane_cab)
    this._placeModel("ship_crane_cab", 22, 17.5, -52, { rotY: 0 });
    this._placeModel("ship_crane_cab", 10, 17.5,  26, { rotY: Math.PI });

    // Tanker Bridge Radar Mast on top of Bridge Level 3 (Meshy ship_radar_mast)
    this._radarMast = this._placeModel("ship_radar_mast", 41, 11.2, 43, { rotY: 0 });

    // Destructible Oil Barrel Clusters (Meshy ship_barrel_cluster) + persistent burning barrels
    const barrels = [
      ["barrel_1",  -6,  0.0, -14, true],
      ["barrel_2", -20,  0.0,  18, true],
      ["barrel_3",   4,  0.0,  42, true],
      ["barrel_4",  30,  3.2, -10, true],
      ["barrel_5",  52,  3.2,  14, false],
      ["barrel_6", -44,  0.0, -18, false],
      ["barrel_7",  34, -0.8, -22, false],
      ["barrel_8",  48, -0.8,  -4, true],
    ];
    for (const [id, bx, by, bz, burning] of barrels) {
      this._addDestructibleProp(id, "barrel", bx, by, bz, 1.15, 1.3, 65, "ship_barrel_cluster", 0x993a22);
      if (burning) this._addBurningBarrel(bx, by, bz);
    }
  }


  _makeSignTex(title, sub, bg = "#1c2430", accent = "#f59e0b") {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = accent; ctx.fillRect(0, 0, 512, 16); ctx.fillRect(0, 112, 512, 16);
    ctx.fillStyle = "#f1f5f9"; ctx.font = "bold 44px sans-serif"; ctx.fillText(title, 26, 66);
    ctx.fillStyle = "#cbd5e1"; ctx.font = "bold 22px monospace"; ctx.fillText(sub, 28, 98);
    const t = this._track(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  _buildDetailPass() {
    // 1. Warehouse exterior structural steel buttresses, canopies, roof vents & backlit signage
    for (let z = -28; z <= 28; z += 7) {
      this._addBox(-23.3, 5.6, z, 0.55, 11.2, 0.55, this.m.darkIron, { collide: false });
      this._addBox(-66.6, 5.6, z, 0.55, 11.2, 0.55, this.m.darkIron, { collide: false });
    }
    // Sloped steel rain canopies over warehouse bay doors + hazard clearance stripes
    for (const bz of [-5, 17]) {
      const can = this._addBox(-22.2, 6.4, bz, 3.2, 0.22, 13.4, this.m.hullDark, { collide: false });
      can.rotation.z = -0.18;
      this._addBox(-23.4, 6.0, bz, 0.25, 0.45, 13.0, this.m.hazardYellow, { collide: false });
    }
    // Warehouse rooftop HVAC / ventilation ridge cowls
    for (let z = -18; z <= 18; z += 12) {
      this._addBox(-45, 12.1, z, 6.5, 1.4, 3.2, this.m.pipeSteel, { collide: false });
    }
    // Industrial signage decals on Warehouse & Tanker Bridge
    const sign1Mat = this._track(new THREE.MeshBasicMaterial({ map: this._makeSignTex("BERTH 04 // CARGO", "SECTOR B · RESTRICTED DOCKYARD") }));
    const sign1 = new THREE.Mesh(this._track(new THREE.PlaneGeometry(8.5, 2.1)), sign1Mat);
    sign1.position.set(-23.45, 9.2, 7);
    sign1.rotation.y = Math.PI / 2;
    this.group.add(sign1);

    const sign2Mat = this._track(new THREE.MeshBasicMaterial({ map: this._makeSignTex("MV HALCYON", "OIL TANKER · BRIDGE ACCESS", "#1e293b", "#ef4444") }));
    const sign2 = new THREE.Mesh(this._track(new THREE.PlaneGeometry(9.0, 2.2)), sign2Mat);
    sign2.position.set(41, 10.6, 38.2);
    sign2.rotation.y = Math.PI;
    this.group.add(sign2);

    // 2. Tanker pipe manifold flanged collars, red/yellow valve wheels, hull rub-rails & safety stanchions
    const valveGeo = this._track(new THREE.TorusGeometry(0.45, 0.08, 6, 12));
    for (let z = -42; z <= 18; z += 10) {
      const v = new THREE.Mesh(valveGeo, z % 20 === 0 ? this.m.pipeRed : this.m.hazardYellow);
      v.position.set(41.0, 4.95, z);
      v.rotation.x = Math.PI / 2;
      this.group.add(v);
      this._addBox(41.0, 4.55, z, 0.16, 0.8, 0.16, this.m.darkIron, { collide: false });
    }
    // Tanker hull horizontal rub-rail & waterline Plimsoll stripe
    this._addBox(17.85, 2.85, 0, 0.35, 0.32, 118, this.m.darkIron, { collide: false });
    this._addBox(17.85, 0.25, 0, 0.22, 0.42, 116, this.m.bridgeWhite, { collide: false });
    // Bridge L2/L3 safety cable railings & stanchions
    for (let x = 26; x <= 56; x += 3.5) {
      this._addBox(x, 7.75, 30.2, 0.1, 1.1, 0.1, this.m.darkIron, { collide: false });
    }
    this._addBox(41, 8.2, 30.2, 32, 0.08, 0.08, this.m.hazardYellow, { collide: false });
    this._addBox(41, 7.7, 30.2, 32, 0.06, 0.06, this.m.pipeSteel, { collide: false });
    // Bridge rooftop HVAC boxes & lifeboat davits
    this._addBox(32, 11.8, 48, 3.2, 1.3, 2.4, this.m.pipeSteel, { collide: false });
    this._addBox(50, 11.8, 48, 3.2, 1.3, 2.4, this.m.pipeSteel, { collide: false });

    // 3. Gantry crane diagonal truss cross-bracing & catenary overhead power cables
    for (const zc of [-52, 26]) {
      for (const lx of [-2, 13]) {
        const brace = this._addBox(lx, 15.5, zc, 0.45, 0.45, 9.2, this.m.craneYellow, { collide: false });
        brace.rotation.x = 0.65;
      }
      // Overhead steel power cable sagging from warehouse roof (-24, 11.2, zc) to gantry crane (-2, 16, zc)
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-24, 11.0, zc),
        new THREE.Vector3(-13, 11.4, zc),
        new THREE.Vector3(-2, 15.5, zc)
      );
      const cableGeo = this._track(new THREE.TubeGeometry(curve, 12, 0.09, 5, false));
      const cable = new THREE.Mesh(cableGeo, this.m.darkIron);
      this.group.add(cable);
    }

    // 4. Dockyard industrial cable spools & striped safety bollards
    const spoolGeo = this._track(new THREE.CylinderGeometry(0.9, 0.9, 0.95, 12));
    spoolGeo.rotateZ(Math.PI / 2);
    for (const [sx, sz] of [[-19, -30], [-14, 18], [6, 30]]) {
      const sp = new THREE.Mesh(spoolGeo, this.m.crateWood);
      sp.position.set(sx, 0.9, sz);
      sp.castShadow = true;
      this.group.add(sp);
    }
  }

  reset() {
    this.craterCount = 0;
    this.maxDepression = 0;
    for (const m of this._scorchPool) m.visible = false;
    for (const p of this.props) {
      p.destroyed = false;
      p.hp = p.maxHp;
      if (p.mesh) p.mesh.visible = true;
    }
  }

  _buildHarborBackdrop() {
    // 1. Painted dockyard traffic lines, berth stripes, oil stains & localized puddle decals (Fix #1)
    const lineMat = this._track(new THREE.MeshStandardMaterial({ color: 0xc8c3b4, roughness: 0.92, metalness: 0.02 }));
    const yelMat = this._track(new THREE.MeshStandardMaterial({ color: 0xc9962c, roughness: 0.88, metalness: 0.04 }));
    for (let z = -66; z <= 66; z += 12) {
      this._addBox(-8, 0.02, z, 0.28, 0.02, 5.5, lineMat, { collide: false, castShadow: false });
      this._addBox(8.5, 0.02, z, 0.24, 0.02, 5.0, yelMat, { collide: false, castShadow: false });
    }
    this._addBox(-20, 0.02, -34, 24, 0.02, 0.32, yelMat, { collide: false, castShadow: false });
    this._addBox(-20, 0.02,  34, 24, 0.02, 0.32, yelMat, { collide: false, castShadow: false });

    // Localized organic puddle & oil-stain decals (small soft-masked pools, NOT full-ground mirror!)
    const pudC = document.createElement("canvas");
    pudC.width = pudC.height = 128;
    const pctx = pudC.getContext("2d");
    const pg = pctx.createRadialGradient(64, 64, 10, 64, 64, 58);
    pg.addColorStop(0, "rgba(255,255,255,0.88)");
    pg.addColorStop(0.55, "rgba(255,255,255,0.52)");
    pg.addColorStop(1, "rgba(255,255,255,0)");
    pctx.fillStyle = pg;
    pctx.fillRect(0, 0, 128, 128);
    const pudAlpha = this._track(new THREE.CanvasTexture(pudC));
    const puddleMat = this._track(new THREE.MeshStandardMaterial({
      color: 0x2c3238, roughness: 0.24, metalness: 0.08, envMapIntensity: 0.45,
      transparent: true, opacity: 0.38, alphaMap: pudAlpha, depthWrite: false,
    }));
    const stainMat = this._track(new THREE.MeshStandardMaterial({
      color: 0x24211e, roughness: 0.94, metalness: 0.02,
      transparent: true, opacity: 0.45, alphaMap: pudAlpha, depthWrite: false,
    }));
    const pGeo = this._track(new THREE.PlaneGeometry(1, 1));
    pGeo.rotateX(-Math.PI / 2);
    for (const [px, pz, sx, sz, isStain] of [
      [-10, -28, 5.2, 3.6, false], [4, -18, 4.4, 3.0, false], [-18, 10, 5.6, 4.0, false],
      [6, 22, 4.8, 3.2, false], [-2, -44, 4.0, 2.8, true], [-22, -16, 4.5, 3.5, true],
      [-34, 4, 5.0, 3.8, true], [8, -2, 3.8, 2.8, true],
    ]) {
      const dm = new THREE.Mesh(pGeo, isStain ? stainMat : puddleMat);
      dm.position.set(px, 0.03, pz);
      dm.scale.set(sx, 1, sz);
      dm.rotation.y = (px * 0.37 + pz * 0.19);
      dm.receiveShadow = true;
      this.group.add(dm);
    }

    // 2. Mezzanine real industrial guardrails (vertical posts + mid rail + kickplate) & warehouse interior trusses + clerestory windows (Fix #2)
    for (let z = -22; z <= 10; z += 3.2) {
      this._addBox(-48.1, 5.05, z, 0.09, 1.0, 0.09, this.m.hazardYellow, { collide: false });
    }
    this._addBox(-48.1, 5.05, -6, 0.08, 0.08, 34, this.m.hazardYellow, { collide: false });
    this._addBox(-48.1, 4.70, -6, 0.08, 0.16, 34, this.m.darkIron, { collide: false });
    for (let x = -45.5; x <= -27.5; x += 3.0) {
      this._addBox(x, 5.05, -17.1, 0.09, 1.0, 0.09, this.m.hazardYellow, { collide: false });
    }
    this._addBox(-36.5, 5.05, -17.1, 18, 0.08, 0.08, this.m.hazardYellow, { collide: false });
    // Warehouse interior overhead steel roof trusses & exterior clerestory windows
    for (let z = -24; z <= 24; z += 12) {
      this._addBox(-46, 9.8, z, 42, 0.45, 0.38, this.m.darkIron, { collide: false });
    }
    for (let z = -22; z <= 22; z += 7.2) {
      const win = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.18, 1.2, 4.2)), this.m.emissiveWindow);
      win.position.set(-23.8, 8.8, z);
      this.group.add(win);
      this._addBox(-23.72, 8.8, z, 0.14, 1.38, 4.45, this.m.darkIron, { collide: false });
    }
    // Warehouse roof parapet trim & fascia
    this._addBox(-46, 11.45, -31.2, 46.4, 0.55, 0.45, this.m.darkIron, { collide: false });
    this._addBox(-46, 11.45,  31.2, 46.4, 0.55, 0.45, this.m.darkIron, { collide: false });
    this._addBox(-23.7, 11.45, 0, 0.45, 0.55, 62.8, this.m.hazardYellow, { collide: false });

    // 3. Dense Set Dressing reusing our 8 Meshy props + pallets, mooring chains & street lamps (Fix #5, 0 extra Meshy credits!)
    this._placeModel("ship_container_blue", -18, 0, -56, { rotY: 0.14, collideBox: [2.6, 2.7, 6.2] });
    this._placeModel("ship_container_red",  -22, 0, -40, { rotY: 1.52, collideBox: [6.2, 2.7, 2.6] });
    this._placeModel("ship_container_red",   2, 0,  16, { rotY: 0.08, collideBox: [2.6, 2.7, 6.2] });
    this._placeModel("ship_container_blue", -20, 0,  42, { rotY: 1.62, collideBox: [6.2, 2.7, 2.6] });
    this._placeModel("ship_forklift",       -10, 0, -40, { rotY: -0.95, collideBox: [2.2, 2.4, 3.4] });
    this._placeModel("ship_barrel_cluster",  -14, 0, -30, { rotY: 0.4, collideBox: [1.5, 1.3, 1.5] });
    this._placeModel("ship_barrel_cluster",    8, 0, -24, { rotY: 1.2, collideBox: [1.5, 1.3, 1.5] });
    this._placeModel("ship_barrel_cluster",  -30, 0, -14, { rotY: 0.8, collideBox: [1.5, 1.3, 1.5] });
    // Wooden pallets & cargo crate stacks
    for (const [px, pz, ry] of [[-12, -26, 0.2], [-24, -22, 0.6], [4, -42, -0.3], [-32, 12, 0.1], [-28, -2, 0.4], [8, 28, -0.2]]) {
      const pBase = this._addBox(px, 0.12, pz, 1.6, 0.24, 1.4, this.m.crateWood, { collide: false });
      pBase.rotation.y = ry;
      const pCrate = this._addBox(px, 0.72, pz, 1.25, 0.96, 1.1, this.m.crateWood, { collide: true });
      pCrate.rotation.y = ry;
    }
    // Draped mooring chains along quay edge bollards (x=13.0)
    const bollardZs = [-56, -36, -8, 10, 32, 54];
    for (let i = 0; i < bollardZs.length - 1; i++) {
      const z0 = bollardZs[i], z1 = bollardZs[i + 1];
      if (z1 - z0 > 24) continue;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(13.0, 0.65, z0),
        new THREE.Vector3(13.2, 0.18, (z0 + z1) * 0.5),
        new THREE.Vector3(13.0, 0.65, z1)
      );
      this.group.add(new THREE.Mesh(this._track(new THREE.TubeGeometry(curve, 10, 0.055, 5, false)), this.m.darkIron));
    }
    // Dockside sodium street lamps (pole + arm + warm emissive lamp)
    for (const [lx, lz] of [[-20, -48], [6, -48], [-20, 48], [6, 48], [-42, 46]]) {
      this._addBox(lx, 3.6, lz, 0.22, 7.2, 0.22, this.m.darkIron, { collide: true });
      this._addBox(lx + 0.7, 7.1, lz, 1.6, 0.16, 0.18, this.m.darkIron, { collide: false });
      const bulb = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.55, 0.18, 0.32)), this.m.emissiveSodium);
      bulb.position.set(lx + 1.35, 6.95, lz);
      this.group.add(bulb);
      this._addHaloSprite(lx + 1.35, 6.85, lz, 0xffb858, 3.8, 0.32);
    }

    // 4. Real Lit Architectural Port Backdrop (NO flat black boxes! Corrugated warehouses, oil tanks, lattice cranes & lit windows) (Fix #2)
    const bgBldgMat = this.m.warehouseWall;
    const bgConcMat = this.m.concreteWall;
    const bgRoofMat = this.m.darkIron;
    const portBuildings = [
      [-118, 12, -96, 36, 24, 22], [-132, 16, -20, 28, 32, 30], [-122, 13, 76, 42, 26, 26],
      [-55,  13, -124, 48, 26, 20], [38,  10, -134, 42, 20, 18], [134, 15, -78, 32, 30, 44],
      [142,  12,  66, 38, 24, 38], [-40, 15, 132, 56, 30, 22],
    ];
    for (const [x, y, z, sx, sy, sz] of portBuildings) {
      this._addBox(x, y, z, sx, sy, sz, bgBldgMat, { collide: false, castShadow: false, receiveShadow: false });
      // Roof parapet cornice & pitched cap
      this._addBox(x, y + sy * 0.5 + 0.7, z, sx + 1.4, 1.4, sz + 1.4, bgRoofMat, { collide: false, castShadow: false });
      // Warm lit industrial window band facing the harbor
      const faceZ = z < 0 ? z + sz * 0.5 + 0.15 : z - sz * 0.5 - 0.15;
      const winBand = new THREE.Mesh(this._track(new THREE.BoxGeometry(sx * 0.72, 2.2, 0.25)), this.m.emissiveWindow);
      winBand.position.set(x, y + sy * 0.22, faceZ);
      this.group.add(winBand);
    }
    // Cylindrical harbor oil storage tanks & red aviation beacons
    const tankGeo = this._track(new THREE.CylinderGeometry(11, 11, 18, 16));
    const tankRoofGeo = this._track(new THREE.ConeGeometry(11.3, 3.2, 16));
    for (const [tx, tz] of [[-94, -108], [-18, -118], [96, -112], [-96, 112]]) {
      const tk = new THREE.Mesh(tankGeo, bgConcMat);
      tk.position.set(tx, 9, tz);
      this.group.add(tk);
      const tr = new THREE.Mesh(tankRoofGeo, bgRoofMat);
      tr.position.set(tx, 19.6, tz);
      this.group.add(tr);
      const bcn = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.9, 0.9, 0.9)), this.m.emissiveBeacon);
      bcn.position.set(tx, 21.6, tz);
      this.group.add(bcn);
    }

    // 5. MAYDAY-Style Warehouse Interior Detail: warm lamp light-pools, kickboards, hazard stripes, shelving, toolboxes, posters & wall conduits (Fix #4)
    const poolC = document.createElement("canvas");
    poolC.width = poolC.height = 128;
    const plCtx = poolC.getContext("2d");
    const plG = plCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
    plG.addColorStop(0, "rgba(255,198,118,0.44)");
    plG.addColorStop(0.5, "rgba(255,172,88,0.16)");
    plG.addColorStop(1, "rgba(255,150,60,0)");
    plCtx.fillStyle = plG;
    plCtx.fillRect(0, 0, 128, 128);
    const lightPoolTex = this._track(new THREE.CanvasTexture(poolC));
    const lightPoolMat = this._track(new THREE.MeshBasicMaterial({
      map: lightPoolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const lpGeo = this._track(new THREE.PlaneGeometry(13, 13));
    lpGeo.rotateX(-Math.PI / 2);
    for (let z = -22; z <= 22; z += 11) {
      // Mezzanine floor light pools (West mezzanine x=-55, y=4.62) & ground floor light pools (x=-36, y=0.10)
      const pm = new THREE.Mesh(lpGeo, lightPoolMat);
      pm.position.set(-55.5, 4.63, z);
      this.group.add(pm);
      const pg2 = new THREE.Mesh(lpGeo, lightPoolMat);
      pg2.position.set(-36, 0.10, z);
      this.group.add(pg2);
    }
    // Kickboards / baseboard trim along warehouse west & north walls (ground & mezzanine) + hazard edge strip
    const hazMat2 = this._track(new THREE.MeshStandardMaterial({ map: this._makeHazardStripeTex(), roughness: 0.72, metalness: 0.2 }));
    this._addBox(-65.4, 0.28, 0, 0.25, 0.56, 59, this.m.darkIron, { collide: false });
    this._addBox(-65.4, 4.82, -0.5, 0.25, 0.42, 56, this.m.darkIron, { collide: false });
    this._addBox(-48.2, 4.62, -6, 0.35, 0.04, 34, hazMat2, { collide: false });
    this._addBox(-36.5, 4.62, -17.2, 18, 0.04, 0.35, hazMat2, { collide: false });
    // Galvanized electrical conduit runs & junction boxes along warehouse west wall
    for (const cy of [6.4, 7.1]) {
      this._addBox(-65.35, cy, 0, 0.10, 0.10, 56, this.m.pipeSteel, { collide: false });
    }
    for (let z = -22; z <= 22; z += 11) {
      this._addBox(-65.3, 6.2, z, 0.22, 0.65, 0.48, this.m.hullDark, { collide: false });
    }
    // Mezzanine MAYDAY-style industrial clutter: shelving racks, crates, red/yellow toolboxes & pallets!
    const redBoxMat = this._track(new THREE.MeshStandardMaterial({ color: 0xb82e26, roughness: 0.45, metalness: 0.45 }));
    for (const mz of [-22, -8, 6, 18]) {
      // Steel shelving frame + 2 loaded shelves against west mezzanine wall
      this._addBox(-63.8, 6.1, mz, 1.3, 3.0, 4.2, this.m.darkIron, { collide: true });
      this._addBox(-63.7, 5.5, mz - 0.9, 1.1, 0.85, 1.2, this.m.crateWood, { collide: false });
      this._addBox(-63.7, 6.7, mz + 0.8, 1.0, 0.72, 1.1, redBoxMat, { collide: false });
    }
    // Red & yellow mechanic toolboxes + wooden pallets on mezzanine & ground floor
    for (const [tx, ty, tz, isRed] of [
      [-52, 4.6, -24, true], [-58, 4.6, -14, false], [-53, 4.6, 2, true],
      [-40, 4.6, -25, false], [-32, 0.08, -14, true], [-42, 0.08, 14, false],
    ]) {
      this._addBox(tx, ty + 0.42, tz, 1.1, 0.84, 0.62, isRed ? redBoxMat : this.m.hazardYellow, { collide: true });
      this._addBox(tx, ty + 0.87, tz, 1.16, 0.06, 0.68, this.m.darkIron, { collide: false });
    }
    // Framed industrial safety posters inside warehouse (West & North walls)
    for (const [px, py, pz, ry, title, sub, bg, acc] of [
      [-65.45, 6.6, -16, Math.PI * 0.5, "HARD HAT ZONE", "BERTH 04 // PPE REQUIRED", "#1a222c", "#f59e0b"],
      [-65.45, 6.6,   0, Math.PI * 0.5, "CARGO MANIFEST", "MV HALCYON // BAY 01-03", "#1c2430", "#38bdf8"],
      [-65.45, 6.6,  14, Math.PI * 0.5, "HIGH VOLTAGE", "480V CRANE FEEDER", "#2b1616", "#ef4444"],
      [-42.0,  6.8, -29.45, 0,          "WAREHOUSE B-04", "MEZZANINE OVERWATCH", "#1b242e", "#f59e0b"],
    ]) {
      const pTex = this._makeSignTex(title, sub, bg, acc);
      const pm2 = new THREE.Mesh(
        this._track(new THREE.PlaneGeometry(3.4, 1.15)),
        this._track(new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.55, metalness: 0.1, emissive: 0x332c22, emissiveMap: pTex, emissiveIntensity: 0.45 }))
      );
      pm2.position.set(px, py, pz);
      pm2.rotation.y = ry;
      this.group.add(pm2);
    }

    // 6. Cheap Remaining-Gaps Polish: Concrete cracks, tire skids, storm drain grates, fake volumetric floodlight shafts & low ground smoke cards (Fix #5)
    // Storm drain grates along quay edge & warehouse apron
    const grateC = document.createElement("canvas");
    grateC.width = grateC.height = 64;
    const gctx = grateC.getContext("2d");
    gctx.fillStyle = "#181c20"; gctx.fillRect(0, 0, 64, 64);
    gctx.fillStyle = "#485058";
    for (let y = 6; y < 60; y += 10) gctx.fillRect(6, y, 52, 4);
    gctx.strokeStyle = "#5c646c"; gctx.lineWidth = 4; gctx.strokeRect(2, 2, 60, 60);
    const grateMat = this._track(new THREE.MeshStandardMaterial({ map: this._track(new THREE.CanvasTexture(grateC)), roughness: 0.7, metalness: 0.6 }));
    const grGeo = this._track(new THREE.PlaneGeometry(1.4, 0.9));
    grGeo.rotateX(-Math.PI / 2);
    for (const [gx, gz] of [[11.5, -42], [11.5, -16], [11.5, 14], [11.5, 42], [-21.5, -12], [-21.5, 16]]) {
      const gm = new THREE.Mesh(grGeo, grateMat);
      gm.position.set(gx, 0.025, gz);
      this.group.add(gm);
    }
    // Tire skid marks & concrete crack decals
    const skidC = document.createElement("canvas");
    skidC.width = 128; skidC.height = 64;
    const skCtx = skidC.getContext("2d");
    skCtx.fillStyle = "rgba(18,16,14,0.34)";
    skCtx.fillRect(8, 12, 112, 10); skCtx.fillRect(8, 42, 112, 10);
    const skidMat = this._track(new THREE.MeshBasicMaterial({ map: this._track(new THREE.CanvasTexture(skidC)), transparent: true, depthWrite: false }));
    const skGeo = this._track(new THREE.PlaneGeometry(7.5, 2.2));
    skGeo.rotateX(-Math.PI / 2);
    for (const [sx, sz, rot] of [[-12, -22, 0.45], [-6, -8, -0.25], [-16, 20, 0.6], [2, 32, -0.4], [-26, -34, 0.1]]) {
      const sk = new THREE.Mesh(skGeo, skidMat);
      sk.position.set(sx, 0.025, sz);
      sk.rotation.y = rot;
      this.group.add(sk);
    }
    // Fake volumetric light shafts (additive soft gradient cones under the 6 floodlight towers — ZERO extra lights!)
    const coneC = document.createElement("canvas");
    coneC.width = 64; coneC.height = 128;
    const cctx = coneC.getContext("2d");
    const cg = cctx.createLinearGradient(0, 0, 0, 128);
    cg.addColorStop(0, "rgba(255,220,160,0.22)");
    cg.addColorStop(0.55, "rgba(255,200,130,0.07)");
    cg.addColorStop(1, "rgba(255,180,100,0)");
    cctx.fillStyle = cg;
    cctx.fillRect(0, 0, 64, 128);
    const shaftTex = this._track(new THREE.CanvasTexture(coneC));
    const shaftGeo = this._track(new THREE.ConeGeometry(5.6, 13.5, 14, 1, true));
    for (const [tx, tz, col] of [
      [-12, -40, 0xffc070], [-12, 0, 0xffc070], [-12, 40, 0xffc070],
      [ 11, -38, 0xc0e0ff], [ 11, 38, 0xc0e0ff], [-44, -52, 0xffc070],
    ]) {
      const sMat = this._track(new THREE.MeshBasicMaterial({
        map: shaftTex, color: col, transparent: true, opacity: 0.45,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }));
      const cone = new THREE.Mesh(shaftGeo, sMat);
      cone.position.set(tx, 7.1, tz);
      this.group.add(cone);
    }
    // Low-lying ground smoke/steam mist cards near dock & tanker exhaust
    const mistC = document.createElement("canvas");
    mistC.width = mistC.height = 128;
    const mctx = mistC.getContext("2d");
    const mg = mctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    mg.addColorStop(0, "rgba(180,192,204,0.22)");
    mg.addColorStop(0.55, "rgba(140,152,166,0.10)");
    mg.addColorStop(1, "rgba(0,0,0,0)");
    mctx.fillStyle = mg;
    mctx.fillRect(0, 0, 128, 128);
    const mistMat = this._track(new THREE.SpriteMaterial({ map: this._track(new THREE.CanvasTexture(mistC)), transparent: true, opacity: 0.55, depthWrite: false }));
    for (const [mx, my, mz, sc] of [
      [14, 1.8, -22, 11], [14, 1.8, 12, 12], [28, 5.2, 6, 13], [-14, 1.6, 22, 10], [-36, 2.0, -2, 11],
    ]) {
      const ms = new THREE.Sprite(mistMat);
      ms.position.set(mx, my, mz);
      ms.scale.set(sc, sc * 0.55, 1);
      this.group.add(ms);
    }

    // 3 Towering Atmospheric Smoke Plumes on the distant harbor horizon
    if (!this._smokeTex) {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
      g.addColorStop(0, "rgba(38,42,48,0.58)");
      g.addColorStop(0.5, "rgba(48,44,44,0.28)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      this._smokeTex = this._track(new THREE.CanvasTexture(c));
    }
    const smMat = this._track(new THREE.SpriteMaterial({ map: this._smokeTex, transparent: true, opacity: 0.65, depthWrite: false }));
    const plumeCoords = [[-110, 24, -85], [115, 22, -70], [-95, 20, 95]];
    for (const [px, py, pz] of plumeCoords) {
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Sprite(smMat);
        sp.position.set(px + i * 5, py + i * 11, pz + i * 3);
        sp.scale.set(28 + i * 9, 28 + i * 9, 1);
        this.group.add(sp);
        this._smokeCols.push({ sp, baseY: py + i * 11, phase: i * 1.4 });
      }
    }
  }

  _initScorchPool() {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    g.addColorStop(0, "rgba(10,8,6,0.88)");
    g.addColorStop(0.55, "rgba(22,16,12,0.52)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = (this.assets?.vfxTex?.scorch_decal) || this._track(new THREE.CanvasTexture(c));
    const alphaCanvas = document.createElement("canvas");
    alphaCanvas.width = alphaCanvas.height = 128;
    const actx = alphaCanvas.getContext("2d");
    const ag = actx.createRadialGradient(64, 64, 8, 64, 64, 58);
    ag.addColorStop(0, "rgba(255,255,255,1)");
    ag.addColorStop(0.55, "rgba(255,255,255,0.82)");
    ag.addColorStop(0.82, "rgba(255,255,255,0.22)");
    ag.addColorStop(1, "rgba(0,0,0,0)");
    actx.fillStyle = ag;
    actx.fillRect(0, 0, 128, 128);
    const alphaTex = this._track(new THREE.CanvasTexture(alphaCanvas));
    const mat = this._track(new THREE.MeshBasicMaterial({
      map: tex, alphaMap: alphaTex, transparent: true, alphaTest: 0.03,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
    }));
    const geo = this._track(new THREE.PlaneGeometry(1, 1));
    geo.rotateX(-Math.PI / 2);
    const cap = this.tier === "ultra" ? 48 : 24;
    for (let i = 0; i < cap; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.group.add(m);
      this._scorchPool.push(m);
    }
  }

  // Multi-level navigation graph so bots traverse ALL 4 zones and ALL elevations!
  _buildNavGraph() {
    const N = [
      // Dockyard (0..9)
      { x: -10, y: 0, z: -54 },  // 0
      { x:   4, y: 0, z: -36 },  // 1
      { x: -12, y: 0, z: -20 },  // 2
      { x:  10, y: 0, z: -18 },  // 3 (North Gangway foot)
      { x:  10, y: 0, z:  -2 },  // 4 (Lower Cargo Door foot)
      { x: -10, y: 0, z:   2 },  // 5
      { x:  10, y: 0, z:  18 },  // 6 (South Gangway foot)
      { x: -12, y: 0, z:  34 },  // 7
      { x:   4, y: 0, z:  46 },  // 8
      { x: -34, y: 0, z: -36 },  // 9
      // Warehouse Ground & Mezzanine (10..16)
      { x: -38, y: 0,   z: -24 }, // 10
      { x: -34, y: 0,   z:  -4 }, // 11
      { x: -46, y: 0,   z:  24 }, // 12 (Mezz South stair foot)
      { x: -46, y: 4.6, z:   6 }, // 13 (Mezz South top)
      { x: -56, y: 4.6, z: -22 }, // 14 (Mezz NW corner)
      { x: -34, y: 4.6, z: -20 }, // 15 (Mezz North top)
      { x: -34, y: 0,   z:  -3 }, // 16 (Mezz North stair foot)
      // Tanker Main Deck & Catwalk (17..24)
      { x:  22, y: 3.2, z: -18 }, // 17 (North Gangway top)
      { x:  26, y: 3.2, z: -38 }, // 18 (North Hatch top)
      { x:  41, y: 3.2, z: -38 }, // 19 (Catwalk North stair foot)
      { x:  41, y: 6.2, z:  -5 }, // 20 (Catwalk mid)
      { x:  41, y: 3.2, z:  26 }, // 21 (Catwalk South stair foot)
      { x:  22, y: 3.2, z:  18 }, // 22 (South Gangway top)
      { x:  32, y: 3.2, z:   0 }, // 23 (Main Deck port)
      { x:  52, y: 3.2, z:   0 }, // 24 (Main Deck starboard)
      // Tanker Bridge L2 & L3 (25..28)
      { x:  23, y: 7.2, z:  34 }, // 25 (Bridge L2 stair top)
      { x:  41, y: 7.2, z:  34 }, // 26 (Bridge L2 balcony)
      { x:  56, y: 7.2, z:  34 }, // 27 (Bridge L3 stair foot)
      { x:  46, y: 11.2, z: 45 }, // 28 (Bridge L3 overwatch)
      // Below Deck: Cargo Hold, Corridors, Engine Room (29..34)
      { x:  26, y: -0.8, z: -22 }, // 29 (North Hatch bottom)
      { x:  42, y: -0.8, z: -30 }, // 30 (Cargo Hold center)
      { x:  24, y: -0.8, z:  -2 }, // 31 (Side Cargo Ramp bottom)
      { x:  36, y: -0.8, z:  -4 }, // 32 (West Corridor)
      { x:  48, y: -0.8, z:  -4 }, // 33 (East Corridor)
      { x:  42, y: -0.8, z:  14 }, // 34 (Engine Room)
      { x:  26, y: -0.8, z:  12 }, // 35 (South Hatch bottom)
    ];
    const edges = [
      [0,1],[0,9],[1,2],[1,3],[2,3],[2,5],[2,11],[3,4],[4,5],[4,6],[5,6],[5,7],[5,11],[6,7],[6,8],[7,8],
      [9,10],[10,11],[11,12],[11,16],[12,13],[13,14],[14,15],[15,16],
      [3,17],[6,22],[4,31],
      [17,18],[17,23],[18,19],[19,20],[20,21],[21,22],[22,23],[23,24],[24,19],[24,21],
      [22,25],[25,26],[26,27],[27,28],
      [18,29],[29,30],[29,31],[30,32],[30,33],[31,32],[32,35],[33,34],[34,35],[35,22],
    ];
    const adj = N.map(() => []);
    for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
    this.navGraph = { nodes: N, adj };
  }

  getNavGraph() { return this.navGraph; }
  getSpawnPoints() { return SHIPYARD_SPAWNS; }

  // Multi-level walkable floor & ramp height query!
  getGroundY(x, z, refY = null) {
    let best = -999;
    const maxClimb = refY !== null ? refY + 1.45 : 999;
    for (let i = 0; i < this.walkables.length; i++) {
      const w = this.walkables[i];
      if (x < w.x1 || x > w.x2 || z < w.z1 || z > w.z2) continue;
      let wy;
      if (w.axis === "x") {
        const t = Math.max(0, Math.min(1, (x - w.x1) / Math.max(0.001, w.x2 - w.x1)));
        wy = w.y0 + (w.y1 - w.y0) * t;
      } else if (w.axis === "z") {
        const t = Math.max(0, Math.min(1, (z - w.z1) / Math.max(0.001, w.z2 - w.z1)));
        wy = w.y0 + (w.y1 - w.y0) * t;
      } else {
        wy = w.y;
      }
      if (wy <= maxClimb && wy > best) best = wy;
    }
    if (best === -999) {
      // Fallback: if over harbor water east of quay, keep at water surface or dock
      return x > 15 ? -2.4 : 0;
    }
    return best;
  }

  resolvePropCollision(x, z, radius, out = { x: 0, z: 0 }, refY = 0) {
    let rx = Math.max(-SHIPYARD_PLAY_LIMIT, Math.min(SHIPYARD_PLAY_LIMIT, x));
    let rz = Math.max(-SHIPYARD_PLAY_LIMIT, Math.min(SHIPYARD_PLAY_LIMIT, z));
    const actorBottom = refY + 0.35;
    const actorTop = refY + 1.75;

    // 1. Solid architectural AABB colliders (only those overlapping actor's vertical band)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.solidBoxes.length; i++) {
        const b = this.solidBoxes[i];
        if (actorTop <= b.y1 || actorBottom >= b.y2) continue;
        const cx = Math.max(b.x1, Math.min(rx, b.x2));
        const cz = Math.max(b.z1, Math.min(rz, b.z2));
        const dx = rx - cx;
        const dz = rz - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) {
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const push = radius - d;
            rx += (dx / d) * push;
            rz += (dz / d) * push;
          } else {
            // Inside box: push out along nearest edge
            const dl = Math.abs(rx - b.x1), dr = Math.abs(b.x2 - rx);
            const dn = Math.abs(rz - b.z1), ds = Math.abs(b.z2 - rz);
            const m = Math.min(dl, dr, dn, ds);
            if (m === dl) rx = b.x1 - radius;
            else if (m === dr) rx = b.x2 + radius;
            else if (m === dn) rz = b.z1 - radius;
            else rz = b.z2 + radius;
          }
        }
      }
    }

    // 2. Destructible cylinder props
    for (let i = 0; i < this.props.length; i++) {
      const p = this.props[i];
      if (p.destroyed) continue;
      if (actorTop <= p.y || actorBottom >= p.y + p.height) continue;
      const dx = rx - p.x;
      const dz = rz - p.z;
      const minD = p.radius + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        rx = p.x + (dx / d) * minD;
        rz = p.z + (dz / d) * minD;
      }
    }

    out.x = rx;
    out.z = rz;
    return out;
  }

  // Fast AABB slab raycast for bullets/rockets against architectural walls & containers
  checkRaySolid(ox, oy, oz, dx, dy, dz, maxDist) {
    let bestT = maxDist;
    const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
    const invY = Math.abs(dy) > 1e-6 ? 1 / dy : 1e9;
    const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;
    for (let i = 0; i < this.solidBoxes.length; i++) {
      const b = this.solidBoxes[i];
      const t1 = (b.x1 - ox) * invX, t2 = (b.x2 - ox) * invX;
      const t3 = (b.y1 - oy) * invY, t4 = (b.y2 - oy) * invY;
      const t5 = (b.z1 - oz) * invZ, t6 = (b.z2 - oz) * invZ;
      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));
      if (tmax >= 0 && tmin <= tmax && tmin > 0.05 && tmin < bestT) bestT = tmin;
    }
    return bestT < maxDist ? bestT : -1;
  }

  // Pooled blast scorch decals (zero geometry/material allocation mid-fight!)
  carveCrater(x, z, radius = 4.0, depth = 1.2, scorch = true, refY = null) {
    this.craterCount++;
    if (scorch && this._scorchPool.length > 0) {
      const m = this._scorchPool[this._scorchIdx++ % this._scorchPool.length];
      const gy = this.getGroundY(x, z, refY);
      m.position.set(x, gy + 0.04, z);
      const s = Math.max(2.2, Math.min(9.0, radius * 1.65));
      m.scale.set(s, s, 1);
      m.rotation.z = Math.random() * Math.PI * 2;
      m.visible = true;
    }
  }

  damageProp(prop, dmg, vfx, audio, onDestroy) {
    if (!prop || prop.destroyed) return;
    prop.hp -= dmg;
    if (prop.hp <= 0) {
      this.destroyPropById(prop.id, vfx, audio);
      if (onDestroy) onDestroy(prop.id);
    }
  }

  damagePropsInRadius(x, z, radius, dmg, vfx, audio, onDestroy) {
    for (const p of this.props) {
      if (p.destroyed) continue;
      if (Math.hypot(p.x - x, p.z - z) <= radius + p.radius) {
        this.damageProp(p, dmg, vfx, audio, onDestroy);
      }
    }
  }

  destroyPropById(id, vfx, audio) {
    const p = this.props.find(pr => pr.id === id);
    if (!p || p.destroyed) return;
    p.destroyed = true;
    if (p.mesh) p.mesh.visible = false;
    if (vfx) vfx.spawnExplosion(p.x, p.y + 0.9, p.z, 5.2, "#ff7820");
    if (audio?.playExplosion) audio.playExplosion(0.75);
  }

  getDestroyedPropCount() {
    let n = 0;
    for (const p of this.props) if (p.destroyed) n++;
    return n;
  }

  update(dt, time) {
    if (this._radarMast) this._radarMast.rotation.y = time * 0.95;
    for (let i = 0; i < this._firePlanes.length; i++) {
      const f = this._firePlanes[i];
      const flick = 0.88 + 0.22 * Math.sin(time * 13.5 + f.phase) * Math.cos(time * 7.2 + f.phase);
      f.group.scale.set(0.92 + 0.1 * flick, flick, 0.92 + 0.1 * flick);
    }
    for (let i = 0; i < this._smokeCols.length; i++) {
      const s = this._smokeCols[i];
      s.sp.position.y = s.baseY + Math.sin(time * 0.35 + s.phase) * 1.4;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    for (const d of this._disposables) {
      if (d && typeof d.dispose === "function") d.dispose();
    }
    this._disposables.length = 0;
    this._arenaLights.length = 0;
  }
}
