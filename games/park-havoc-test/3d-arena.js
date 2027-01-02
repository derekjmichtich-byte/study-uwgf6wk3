// Park Havoc 3D v2.0.0 — Photoreal Golden-Hour Park Arena (Meshy 2K PBR Props + Poly Haven CC0 Terrain Splat + Detail/Wetness/Grime Shader + Baked GI/AO)
import * as THREE from "three";

export const ARENA_SIZE = 320;
export const ARENA_HALF = ARENA_SIZE / 2;
export const PLAY_LIMIT = 152;
const SEG = 128;
const GRID = SEG + 1;

function baseHillHeight(x, z) {
  const r = Math.hypot(x, z);
  const flatPlaza = Math.max(0, Math.min(1, (r - 30) / 36));
  const h1 = Math.sin(x * 0.022) * Math.cos(z * 0.02) * 3.0;
  const h2 = Math.sin((x + z) * 0.015) * 1.9;
  const edgeRise = Math.max(0, (r - 122) / 34) * 5.2;
  return (h1 + h2) * flatPlaza + edgeRise * edgeRise * 0.22;
}

export function getZoneName(x, z) {
  const r = Math.hypot(x, z);
  if (r < 28) return "CENTRAL FOUNTAIN PLAZA";
  if (Math.hypot(x + 24, z + 18) < 18) return "VICTORIAN GAZEBO";
  if (Math.hypot(x - 95, z) < 28) return "EAST PAVILION";
  if (Math.hypot(x + 95, z) < 28) return "WEST GROVE";
  if (z < -45) return "NORTH OAK MEADOW";
  if (z > 45) return "SOUTH PROMENADE";
  return "CENTRAL LAWN";
}

export class ParkArena3D {
  constructor(scene, assets, { tier = "ultra" } = {}) {
    this.scene = scene;
    this.assets = assets;
    this.tier = tier === "std" ? "std" : "ultra";
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.heights = new Float32Array(GRID * GRID);
    this.scorch = new Float32Array(GRID * GRID);
    this.props = [];
    this.propMap = new Map();
    this.craterCount = 0;
    this.maxDepression = 0;
    this.fountainDrops = [];
    this.lampLights = [];

    this._buildSkyAndPerimeter();
    this._buildGround();
    this._buildProps();
  }

  _buildSkyAndPerimeter() {
    if (this.assets?.envMap) {
      this.scene.environment = this.assets.envMap;
      this.scene.environmentIntensity = 0.62;
    }
    if (this.assets?.bgTex) {
      this.scene.background = this.assets.bgTex;
      this.scene.backgroundIntensity = 0.72;
      this.scene.backgroundBlurriness = 0.02;
    } else {
      this.scene.background = new THREE.Color("#c9a57b");
    }

    // Warm golden-hour atmospheric haze
    this.scene.fog = new THREE.FogExp2("#8a7358", 0.0034);

    // Distant park treeline & rolling golden-hour silhouettes around perimeter
    const hillMat = new THREE.MeshStandardMaterial({
      color: "#22301d",
      roughness: 0.98,
      metalness: 0.0,
    });
    const hillGeo = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2;
      const dist = 215 + (i % 3) * 26;
      const r = 68 + (i % 4) * 24;
      const h = 16 + ((i * 7) % 16);
      const hill = new THREE.Mesh(hillGeo, hillMat);
    hill.visible = false; hill.scale.set(0.001, 0.001, 0.001); // downtown replaces hills
      hill.scale.set(r, h, r * 0.75);
      hill.position.set(Math.cos(ang) * dist, -3, Math.sin(ang) * dist);
      hill.rotation.y = ang;
      this.root.add(hill);
    }

    // Perimeter wrought-iron park fence & stone piers
    const stoneTex = this.assets?.textures?.stone;
    const pierMat = new THREE.MeshStandardMaterial({
      map: stoneTex?.diff || null,
      normalMap: stoneTex?.normal || null,
      roughnessMap: stoneTex?.rough || null,
      color: "#9f998f",
      roughness: 0.88,
    });
    const railMat = new THREE.MeshStandardMaterial({ color: "#22272e", roughness: 0.55, metalness: 0.65 });
    const pierGeo = new THREE.BoxGeometry(1.6, 3.6, 1.6);
    const railGeo = new THREE.BoxGeometry(12.2, 0.22, 0.16);
    const step = 12;
    const lim = PLAY_LIMIT + 4;
    for (let side = 0; side < 4; side++) {
      for (let d = -lim; d <= lim; d += step) {
        const x = side === 0 ? d : side === 1 ? d : side === 2 ? -lim : lim;
        const z = side === 0 ? -lim : side === 1 ? lim : d;
        const gy = baseHillHeight(x, z);
        const pier = new THREE.Mesh(pierGeo, pierMat);
        pier.position.set(x, gy + 1.5, z);
        this.root.add(pier);
        if (d < lim) {
          const rx = side < 2 ? d + step * 0.5 : x;
          const rz = side < 2 ? z : d + step * 0.5;
          const rgy = baseHillHeight(rx, rz);
          const rail = new THREE.Mesh(railGeo, railMat);
          rail.position.set(rx, rgy + 2.3, rz);
          if (side >= 2) rail.rotation.y = Math.PI / 2;
          this.root.add(rail);
        }
      }
    }
  }

  _buildGround() {
    this.groundGeo = new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE, SEG, SEG);
    this.groundGeo.rotateX(-Math.PI / 2);

    const pos = this.groundGeo.attributes.position;
    // Vertex color channels encode: R = cobblestone weight, G = dirt/wear weight, B = scorch/crater
    const splat = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = baseHillHeight(x, z);
      pos.setY(i, h);
      this.heights[i] = h;

      const r = Math.hypot(x, z);
      const dEast = Math.hypot(x - 95, z);
      const dWest = Math.hypot(x + 95, z);
      const dGaz = Math.hypot(x + 22, z + 18);

      // Smooth radial cobblestone plaza + cross paths + diagonal walkway to gazebo + ring promenade
      let cobble = 0;
      cobble = Math.max(cobble, 1 - THREE.MathUtils.smoothstep(r, 20.5, 25.5));
      cobble = Math.max(cobble, 1 - THREE.MathUtils.smoothstep(dEast, 14, 18));
      cobble = Math.max(cobble, 1 - THREE.MathUtils.smoothstep(dWest, 12, 16));
      cobble = Math.max(cobble, 1 - THREE.MathUtils.smoothstep(dGaz, 7.5, 11.5));
      if (r < 146) {
        cobble = Math.max(cobble, 1 - THREE.MathUtils.smoothstep(Math.abs(x), 3.8, 5.8));
        cobble = Math.max(cobble, 1 - THREE.MathUtils.smoothstep(Math.abs(z), 3.8, 5.8));
      }
      const ringDist = Math.abs(r - 79);
      cobble = Math.max(cobble, 1 - THREE.MathUtils.smoothstep(ringDist, 2.8, 4.8));

      // Subtle dirt/worn grass transition at path borders
      const borderWear = Math.max(0, Math.sin(x * 0.13) * Math.cos(z * 0.11) * 0.35 + 0.18) * (1 - cobble);
      const edgeDirt = cobble > 0.05 && cobble < 0.85 ? 0.55 : borderWear;

      splat[i * 3 + 0] = Math.min(1, Math.max(0, cobble));
      splat[i * 3 + 1] = Math.min(1, Math.max(0, edgeDirt));
      splat[i * 3 + 2] = 0.0;
    }

    this.groundGeo.setAttribute("color", new THREE.BufferAttribute(splat, 3));
    this.groundGeo.computeVertexNormals();

    const tCobble = this.assets?.textures?.cobblestone || {};
    const tGrass = this.assets?.textures?.grass || {};
    const tDirt = this.assets?.textures?.dirt || {};

    const groundMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.82,
      metalness: 0.04,
      vertexColors: true,
      map: tGrass.diff || null,
      normalMap: tGrass.normal || null,
      normalScale: new THREE.Vector2(1.15, 1.15),
    });

    // Inject MAYDAY-inspired multi-PBR splat + grime + wet cobblestone puddle + baked GI/AO shader!
    const uCobbleDiff = { value: tCobble.diff || tGrass.diff || null };
    const uCobbleNorm = { value: tCobble.normal || tGrass.normal || null };
    const uCobbleRough = { value: tCobble.rough || null };
    const uDirtDiff = { value: tDirt.diff || tGrass.diff || null };
    const uDirtRough = { value: tDirt.rough || null };
    const uGrassRough = { value: tGrass.rough || null };
    const uBakedLM = { value: this.assets?.lightmap || null };
    const uBakedAO = { value: this.assets?.aoMap || null };
    const uHasBaked = { value: this.assets?.lightmap ? 1.0 : 0.0 };

    groundMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCobbleDiff = uCobbleDiff;
      shader.uniforms.uCobbleNorm = uCobbleNorm;
      shader.uniforms.uCobbleRough = uCobbleRough;
      shader.uniforms.uDirtDiff = uDirtDiff;
      shader.uniforms.uDirtRough = uDirtRough;
      shader.uniforms.uGrassRough = uGrassRough;
      shader.uniforms.uBakedLM = uBakedLM;
      shader.uniforms.uBakedAO = uBakedAO;
      shader.uniforms.uHasBaked = uHasBaked;

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec3 vWorldPos;
`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
vec4 wp4 = modelMatrix * vec4(transformed, 1.0);
vWorldPos = wp4.xyz;
`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec3 vWorldPos;
uniform sampler2D uCobbleDiff;
uniform sampler2D uCobbleNorm;
uniform sampler2D uCobbleRough;
uniform sampler2D uDirtDiff;
uniform sampler2D uDirtRough;
uniform sampler2D uGrassRough;
uniform sampler2D uBakedLM;
uniform sampler2D uBakedAO;
uniform float uHasBaked;

float phHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float phNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(phHash(i), phHash(i + vec2(1.0, 0.0)), f.x),
    mix(phHash(i + vec2(0.0, 1.0)), phHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
`
        )
        .replace(
          "#include <map_fragment>",
          `
vec2 uvGrass  = vWorldPos.xz * 0.16;
vec2 uvCobble = vWorldPos.xz * 0.24;
vec2 uvDirt   = vWorldPos.xz * 0.14;

vec3 cGrass  = texture2D(map, uvGrass).rgb * vec3(0.36, 0.54, 0.25);
vec3 cCobble = texture2D(uCobbleDiff, uvCobble).rgb * vec3(0.72, 0.64, 0.54);
vec3 cDirt   = texture2D(uDirtDiff, uvDirt).rgb * vec3(0.46, 0.39, 0.31);

float wCobble = clamp(vColor.r, 0.0, 1.0);
float wDirt   = clamp(vColor.g, 0.0, 1.0);
float wScorch = clamp(vColor.b, 0.0, 1.0);

// Macro variation so large lawns/paths never tile visibly
float macroN = phNoise(vWorldPos.xz * 0.055);
float microN = phNoise(vWorldPos.xz * 0.38);
float grime  = mix(0.82, 1.06, macroN) * mix(0.92, 1.04, microN);

// Wet puddle patches on cobblestone paths (darker albedo + glossy roughness)
float puddleMask = smoothstep(0.60, 0.78, phNoise(vWorldPos.xz * 0.11 + vec2(4.2, -2.7))) * wCobble;

vec3 baseCol = mix(cGrass, cDirt, wDirt * 0.72);
baseCol = mix(baseCol, cCobble, wCobble);
baseCol *= grime;
baseCol *= mix(1.0, 0.56, puddleMask); // darkened wet stone
// Charred crater scorch
baseCol = mix(baseCol, vec3(0.08, 0.07, 0.06), clamp(wScorch * 1.15, 0.0, 0.92));

// Baked GI lightmap + AO over central park (-64..64m)
if (uHasBaked > 0.5) {
  vec2 lmUv = (vWorldPos.xz + 64.0) / 128.0;
  if (lmUv.x > 0.01 && lmUv.x < 0.99 && lmUv.y > 0.01 && lmUv.y < 0.99) {
    float edgeFade = smoothstep(0.01, 0.12, lmUv.x) * smoothstep(0.99, 0.88, lmUv.x)
                   * smoothstep(0.01, 0.12, lmUv.y) * smoothstep(0.99, 0.88, lmUv.y);
    float bakedAO = texture2D(uBakedAO, lmUv).r;
    vec3 bakedGI  = texture2D(uBakedLM, lmUv).rgb;
    baseCol *= mix(1.0, mix(0.45, 1.08, bakedAO), edgeFade * 0.85);
    baseCol += bakedGI * 0.14 * edgeFade;
  }
}

diffuseColor.rgb = baseCol;
`
        )
        .replace(
          "#include <color_fragment>",
          "" // handled in map_fragment via splat weights
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
float roughnessFactor = roughness;
float rGrass  = texture2D(uGrassRough, vWorldPos.xz * 0.16).g;
float rCobble = texture2D(uCobbleRough, vWorldPos.xz * 0.24).g;
float rDirt   = texture2D(uDirtRough, vWorldPos.xz * 0.14).g;
float rBlend  = mix(mix(rGrass, rDirt, clamp(vColor.g, 0.0, 1.0) * 0.7), rCobble, clamp(vColor.r, 0.0, 1.0));
float wetPatch = smoothstep(0.60, 0.78, phNoise(vWorldPos.xz * 0.11 + vec2(4.2, -2.7))) * clamp(vColor.r, 0.0, 1.0);
roughnessFactor = mix(clamp(rBlend * 0.95, 0.35, 0.96), 0.09, wetPatch);
`
        );
    };

    this.groundMesh = new THREE.Mesh(this.groundGeo, groundMat);
    this.groundMesh.receiveShadow = true;
    this.root.add(this.groundMesh);
  }

  _placeModelProp({ id, key, kind, material, x, z, rotY = 0, scale = 1, radius, height, hp, colorHex, accentHex, extraSetup }) {
    const g = new THREE.Group();
    const mdl = this.assets?.cloneModel(key);
    if (mdl) {
      mdl.scale.setScalar(scale);
      g.add(mdl);
    } else {
      // Fallback proxy if model ever fails
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(radius * 1.4, height, radius * 1.4),
        new THREE.MeshStandardMaterial({ color: colorHex || "#7a756b", roughness: 0.85 })
      );
      box.position.y = height * 0.5;
      g.add(box);
    }
    if (extraSetup) extraSetup(g);
    g.rotation.y = rotY;
    return this._registerProp({ id, kind, material, x, z, radius, height, hp, group: g, colorHex, accentHex });
  }

  _buildProps() {
    // 1. Central Ornate Tiered Stone Fountain (hero landmark at 0, 0)
    this._placeModelProp({
      id: "fountain_center",
      key: "prop_fountain",
      kind: "fountain",
      material: "stone",
      x: 0,
      z: 0,
      scale: 1.15,
      radius: 5.8,
      height: 6.4,
      hp: 200,
      colorHex: "#cfc7b6",
      accentHex: "#7dd3fc",
      extraSetup: (g) => {
        // Shimmering basin water disc + cascading sparkling droplets
        const waterMat = new THREE.MeshPhysicalMaterial({
          color: "#6ba8c7",
          roughness: 0.08,
          metalness: 0.1,
          transmission: 0.35,
          transparent: true,
          opacity: 0.86,
        });
        const basinWater = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.14, 28), waterMat);
        basinWater.position.y = 0.88;
        g.add(basinWater);

        const dropMat = new THREE.MeshBasicMaterial({ color: "#eef8ff", transparent: true, opacity: 0.85 });
        const dropGeo = new THREE.SphereGeometry(0.14, 6, 6);
        for (let i = 0; i < 32; i++) {
          const d = new THREE.Mesh(dropGeo, dropMat);
          g.add(d);
          const tier = i % 3;
          this.fountainDrops.push({
            mesh: d,
            ang: (i / 32) * Math.PI * 2,
            phase: (i * 0.19) % 1,
            rad: tier === 0 ? 1.4 : tier === 1 ? 2.6 : 3.9,
            topY: tier === 0 ? 5.9 : tier === 1 ? 4.1 : 2.5,
          });
        }
      },
    });

    // 2. Ornate White Victorian Gazebos — one prominently framing the central plaza (like Mockup A & B!) + East/West park pavilions
    const gazebos = [
      { id: "gazebo_central", x: -22, z: -18, rotY: 0.42, scale: 1.05 },
      { id: "gazebo_east", x: 95, z: 0, rotY: -0.35, scale: 1.15 },
      { id: "gazebo_west", x: -95, z: 0, rotY: 0.55, scale: 1.15 },
    ];
    for (const gz of gazebos) {
      this._placeModelProp({
        id: gz.id,
        key: "prop_gazebo",
        kind: "gazebo",
        material: "wood",
        x: gz.x,
        z: gz.z,
        rotY: gz.rotY,
        scale: gz.scale,
        radius: 6.2,
        height: 8.2,
        hp: 210,
        colorHex: "#eae6dc",
        accentHex: "#64748b",
      });
    }

    // 3. Classic Wooden-Slat & Cast-Iron Park Benches along cobblestone walkways
    const benchCoords = [
      [-10.5, 13.5, 0.55], [11.5, 13.0, -0.6], [-13.5, -7.5, 1.9], [13.5, -8.5, -1.85],
      [-7.5, 29, 1.57], [7.5, 29, -1.57], [-7.5, -34, 1.57], [7.5, -34, -1.57],
      [-34, 7.5, 0], [34, -7.5, Math.PI], [-66, -7.5, Math.PI], [66, 7.5, 0],
      [82, 12, 0.7], [-82, -12, -2.4], [0, 74, 0], [0, -74, Math.PI],
    ];
    benchCoords.forEach(([x, z, rotY], idx) => {
      this._placeModelProp({
        id: `bench_${idx}`,
        key: "prop_bench",
        kind: "bench",
        material: "wood",
        x,
        z,
        rotY,
        scale: 1.15,
        radius: 1.6,
        height: 1.2,
        hp: 45,
        colorHex: "#5c3d24",
        accentHex: "#1f2937",
      });
    });

    // 4. Victorian Wrought-Iron Lamp Posts with Warm Glowing Amber Lanterns
    const lampCoords = [
      [-12.5, 9.5], [12.5, 9.5], [-12.5, -10.5], [12.5, -10.5],
      [-6.8, 25], [6.8, 25], [-6.8, -30], [6.8, -30],
      [-30, 6.8], [30, 6.8], [-30, -6.8], [30, -6.8],
      [-68, 6.8], [68, 6.8], [-68, -6.8], [68, -6.8],
      [82, -14], [108, -14], [-82, 14], [-108, 14],
    ];
    const haloMat = new THREE.MeshBasicMaterial({ color: "#ffd27d", transparent: true, opacity: 0.92 });
    const haloGeo = new THREE.SphereGeometry(0.28, 10, 10);
    lampCoords.forEach(([x, z], idx) => {
      this._placeModelProp({
        id: `lamp_${idx}`,
        key: "prop_lamppost",
        kind: "lamp",
        material: "metal",
        x,
        z,
        rotY: (idx * 0.7) % (Math.PI * 2),
        scale: 1.05,
        radius: 0.65,
        height: 5.5,
        hp: 38,
        colorHex: "#20262e",
        accentHex: "#fbbf24",
        extraSetup: (g) => {
          const bulb = new THREE.Mesh(haloGeo, haloMat);
          bulb.position.y = 4.95;
          g.add(bulb);
          // Warm real point lights on the 4 closest central-plaza lamps (ULTRA only for perf)
          if (this.tier === "ultra" && idx < 4) {
            const pl = new THREE.PointLight("#ffbe6b", 12, 22, 1.8);
            pl.position.y = 4.9;
            g.add(pl);
            this.lampLights.push(pl);
          }
        },
      });
    });

    // 5. Ribbed Metal Park Trash Bins
    const binCoords = [
      [-9.2, 16.0], [10.2, 15.5], [-15.5, -2.5], [15.5, -2.5],
      [-7.5, 32], [7.5, -36], [-38, 7.5], [38, -7.5],
      [86, 10], [-86, -10], [-10, 78], [10, -78],
    ];
    binCoords.forEach(([x, z], idx) => {
      this._placeModelProp({
        id: `bin_${idx}`,
        key: "prop_trashcan",
        kind: "bin",
        material: "metal",
        x,
        z,
        rotY: idx * 0.9,
        scale: 1.05,
        radius: 0.65,
        height: 1.2,
        hp: 30,
        colorHex: "#374151",
        accentHex: "#9ca3af",
      });
    });

    // 6. Mature Lush Park Oak Trees framing the central lawn and pathways (matching Mockup A & B!)
    const treeCoords = [
      // Framing central plaza & gazebo
      [-21, 14, 1.15], [22, 12, 1.08], [26, -16, 1.18], [-34, -6, 1.1],
      [-18, -36, 1.22], [18, -38, 1.12], [-26, 36, 1.18], [26, 36, 1.15],
      // Mid-park groves
      [-52, 28, 1.25], [52, 28, 1.2], [-52, -28, 1.18], [52, -28, 1.22],
      [-48, 56, 1.15], [48, 56, 1.2], [-48, -56, 1.22], [48, -56, 1.15],
      [-82, 42, 1.28], [82, 42, 1.24], [-82, -42, 1.2], [82, -42, 1.26],
      // Outer park forest canopy
      [-115, 22, 1.3], [115, 22, 1.25], [-115, -26, 1.28], [115, -26, 1.3],
      [-34, 98, 1.25], [34, 98, 1.22], [-34, -98, 1.28], [34, -98, 1.24],
      [-98, 86, 1.32], [98, 86, 1.28], [-98, -86, 1.3], [98, -86, 1.26],
    ];
    treeCoords.forEach(([x, z, sc], idx) => {
      this._placeModelProp({
        id: `tree_${idx}`,
        key: ["tree_broadleaf", "tree_spreading", "tree_jacaranda"][idx % 3],
        kind: "tree",
        material: "wood",
        x,
        z,
        rotY: (idx * 2.13) % (Math.PI * 2),
        scale: sc,
        radius: 1.65 * sc, // trunk collision radius so players can walk under the canopy!
        height: 14.5 * sc,
        hp: 95,
        colorHex: "#4a3728",
        accentHex: "#3a5f2a",
      });
    });

    this._buildRealisticFoliage();
    this._buildDowntown();
  }


  _buildRealisticFoliage() {
    this.windUniforms = [];
    const variants = ["tree_broadleaf", "tree_spreading", "tree_jacaranda"];
    const trees = this.props.filter((p) => p.kind === "tree");
    const ultra = this.tier === "ultra";
    const perTree = ultra ? 1100 : 520;
    const cardSize = { tree_broadleaf: 0.58, tree_spreading: 0.64, tree_jacaranda: 2.4 };

    // Normalize each placed trunk so the canopy reads at park-tree scale.
    for (const t of trees) {
      const mdl = t.group.children[0];
      if (!mdl) continue;
      const box = new THREE.Box3().setFromObject(mdl);
      const h = Math.max(0.2, box.max.y - box.min.y);
      const target = t.height || 14.5;
      const factor = target / h;
      mdl.scale.multiplyScalar(factor);
      mdl.position.y -= box.min.y * factor;
      t.foliageScale = mdl.scale.x;
    }

    const dummy = new THREE.Object3D();
    const leafGeo = new THREE.PlaneGeometry(1, 1);
    for (const key of variants) {
      const anchors = this.assets?.leafAnchors?.[key] || [];
      const map = this.assets?.leafMaps?.[key] || null;
      const groupTrees = trees.filter((t) => t.group.children[0] && (t.treeKey === key || true));
      const mine = trees.filter((t, i) => variants[Number(t.id.split("_")[1]) % 3] === key);
      if (!mine.length || !anchors.length) continue;
      const mat = new THREE.MeshStandardMaterial({
        map,
        transparent: false,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.78,
        metalness: 0,
        color: "#d7e2b8",
      });
      mat.alphaToCoverage = ultra;
      const wind = { value: 0 };
      this.windUniforms.push(wind);
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = wind;
        shader.vertexShader = "uniform float uWindTime;\n" + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float phs = instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.13;
          #else
            float phs = 0.0;
          #endif
          float sway = sin(uWindTime * 1.15 + phs) * 0.045 + sin(uWindTime * 2.3 + phs * 1.7) * 0.02;
          transformed.x += sway;
          transformed.z += sway * 0.45;`
        );
      };
      const depth = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map,
        alphaTest: 0.42,
      });
      const count = mine.length * perTree * 2;
      const inst = new THREE.InstancedMesh(leafGeo, mat, count);
      inst.castShadow = ultra;
      inst.receiveShadow = true;
      inst.customDepthMaterial = depth;
      // v2.0.2: leaves are split into spatial chunks (below) so off-screen chunks are frustum-culled.
      inst.frustumCulled = true;
      let n = 0;
      const leafEntries = [];
      const size = cardSize[key] || 0.8;
      for (const t of mine) {
        const mdl = t.group.children[0];
        const sc = mdl ? mdl.scale.x : 1;
        t.group.updateMatrixWorld(true);
        const step = Math.max(1, Math.floor(anchors.length / perTree));
        let placed = 0;
        for (let i = 0; i < anchors.length && placed < perTree; i += step) {
          const a = anchors[i];
          const local = new THREE.Vector3(a[0], a[1], a[2]);
          if (mdl) local.applyMatrix4(mdl.matrix);
          local.applyMatrix4(t.group.matrixWorld);
          for (let c = 0; c < 2; c++) {
            dummy.position.copy(local);
            dummy.rotation.set((c ? 0.35 : -0.2) + (i % 5) * 0.08, (i * 1.7 + c * 1.2) % (Math.PI * 2), (i % 3) * 0.15);
            const s = size * sc * (0.82 + ((i + c) % 4) * 0.08);
            dummy.scale.set(s, s * 0.92, s);
            dummy.updateMatrix();
            leafEntries.push({ m: dummy.matrix.clone(), x: dummy.position.x, z: dummy.position.z, tree: t });
            n++;
          }
          placed++;
        }
      }
      // Split the leaves into a 4x4 grid of chunks. Each chunk is its own InstancedMesh with a tight
      // bounding sphere, so chunks outside the view are skipped. Same leaves, same look.
      const CH = 4;
      const chunkSize = (ARENA_SIZE) / CH;
      const chunks = new Map();
      for (const e of leafEntries) {
        const cx = Math.max(0, Math.min(CH - 1, Math.floor((e.x + ARENA_HALF) / chunkSize)));
        const cz = Math.max(0, Math.min(CH - 1, Math.floor((e.z + ARENA_HALF) / chunkSize)));
        const ck = cz * CH + cx;
        if (!chunks.has(ck)) chunks.set(ck, []);
        chunks.get(ck).push(e);
      }
      this.leafChunks = this.leafChunks || [];
      for (const list of chunks.values()) {
        const chunk = new THREE.InstancedMesh(leafGeo, mat, list.length);
        chunk.castShadow = ultra;
        chunk.receiveShadow = true;
        chunk.customDepthMaterial = depth;
        chunk.frustumCulled = true;
        list.forEach((e, i) => chunk.setMatrixAt(i, e.m));
        chunk.instanceMatrix.needsUpdate = true;
        chunk.computeBoundingSphere();
        if (chunk.boundingSphere) chunk.boundingSphere.radius += 1.0; // wind sway margin
        this.root.add(chunk);
        this.leafChunks.push(chunk);
      }
      inst.geometry = leafGeo; // unused template kept out of the scene
    }

    // Bushes and hedges from the CC0 shrub, along paths
    const shrubProto = this.assets?.cloneModel("shrub_bush");
    if (shrubProto) {
      const spots = [];
      for (let i = -7; i <= 7; i++) {
        if (Math.abs(i) < 2) continue;
        spots.push([i * 4.6, 9.4, 1.6]);
        spots.push([i * 4.6, -9.6, 1.5]);
        spots.push([9.6, i * 4.4, 1.55]);
        spots.push([-9.8, i * 4.4, 1.7]);
      }
      for (const [x, z, sc] of spots) {
        const bush = shrubProto.clone(true);
        const box = new THREE.Box3().setFromObject(bush);
        const h = Math.max(0.05, box.max.y - box.min.y);
        const factor = (1.15 * sc) / h;
        bush.scale.setScalar(factor);
        bush.position.set(x, this.getGroundY(x, z) - box.min.y * factor, z);
        bush.rotation.y = (x + z) * 0.3;
        bush.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = ultra;
          o.receiveShadow = true;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            m.alphaTest = 0.4;
            m.transparent = false;
            m.side = THREE.DoubleSide;
            m.alphaToCoverage = ultra;
          }
        });
        this.root.add(bush);
      }
    }
  }

  _buildDowntown() {
    const ultra = this.tier === "ultra";
    const tex = this.assets?.cityTex || {};
    const load = (name, repeatX = 1, repeatY = 1) => {
      const t = tex[name];
      if (!t) return null;
      const c = t.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(repeatX, repeatY);
      c.needsUpdate = true;
      return c;
    };

    // Street ring outside the play boundary. Gameplay collision stays at PLAY_LIMIT.
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(158, 236, ultra ? 96 : 48),
      new THREE.MeshStandardMaterial({
        map: load("asphalt", 18, 18),
        normalMap: load("asphalt_n", 18, 18),
        color: "#8d8a84",
        roughness: 0.92,
      })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.03;
    outer.receiveShadow = true;
    this.root.add(outer);

    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: load("sidewalk", 8, 2),
      color: "#c8c2b6",
      roughness: 0.88,
    });
    const curbMat = new THREE.MeshStandardMaterial({ color: "#b7b1a6", roughness: 0.8 });
    const mkStrip = (w, d, x, z, y, h, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      m.castShadow = false;
      this.root.add(m);
      return m;
    };
    const span = 430;
    // inner sidewalk + curb, outer sidewalk + curb, four sides
    for (const side of [
      { x: 0, z: 163, sx: span, sz: 6 },
      { x: 0, z: -163, sx: span, sz: 6 },
      { x: 163, z: 0, sx: 6, sz: span },
      { x: -163, z: 0, sx: 6, sz: span },
    ]) {
      mkStrip(side.sx, side.sz, side.x, side.z, 0.06, 0.16, sidewalkMat);
    }
    for (const side of [
      { x: 0, z: 181, sx: span, sz: 7 },
      { x: 0, z: -181, sx: span, sz: 7 },
      { x: 181, z: 0, sx: 7, sz: span },
      { x: -181, z: 0, sx: 7, sz: span },
    ]) {
      mkStrip(side.sx, side.sz, side.x, side.z, 0.08, 0.18, sidewalkMat);
    }
    for (const side of [
      { x: 0, z: 166.4, sx: span, sz: 0.45 },
      { x: 0, z: -166.4, sx: span, sz: 0.45 },
      { x: 166.4, z: 0, sx: 0.45, sz: span },
      { x: -166.4, z: 0, sx: 0.45, sz: span },
      { x: 0, z: 177.6, sx: span, sz: 0.45 },
      { x: 0, z: -177.6, sx: span, sz: 0.45 },
      { x: 177.6, z: 0, sx: 0.45, sz: span },
      { x: -177.6, z: 0, sx: 0.45, sz: span },
    ]) {
      mkStrip(side.sx, side.sz, side.x, side.z, 0.1, 0.22, curbMat);
    }

    const facades = [
      { map: "brick_red", tint: "#c9b2a6", floors: 3, h: 28 },
      { map: "brick_brown", tint: "#d2c2b0", floors: 4, h: 36 },
      { map: "brick_tan", tint: "#e0d2bc", floors: 3, h: 30 },
      { map: "brick_brown", tint: "#b7a394", floors: 5, h: 42 },
      { map: "brick_red", tint: "#d7c4b4", floors: 2, h: 24 },
      { map: "brick_church", tint: "#d8d0c4", floors: 4, h: 34 },
    ];

    const windowCanvas = (floors, cols, storefront) => {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const g = c.getContext("2d");
      g.clearRect(0, 0, 256, 256);
      const top = storefront ? 78 : 18;
      const rows = floors;
      const cellW = 256 / cols;
      const cellH = (storefront ? 150 : 220) / rows;
      for (let r = 0; r < rows; r++) {
        for (let k = 0; k < cols; k++) {
          const x = k * cellW + cellW * 0.22;
          const y = top + r * cellH + cellH * 0.18;
          const ww = cellW * 0.52;
          const wh = cellH * 0.58;
          const lit = ((r * 3 + k * 5) % 7) === 0;
          g.fillStyle = lit ? "#d7b27a" : "#1c2833";
          g.fillRect(x, y, ww, wh);
          g.strokeStyle = "#e8e0d4";
          g.lineWidth = 3;
          g.strokeRect(x, y, ww, wh);
          g.fillStyle = "rgba(255,255,255,0.16)";
          g.fillRect(x + 2, y + 2, ww * 0.35, wh - 4);
        }
      }
      if (storefront) {
        g.fillStyle = "#24313a";
        g.fillRect(18, 196, 150, 48);
        g.fillStyle = "#6b3a2a";
        g.fillRect(176, 200, 58, 46);
        g.fillStyle = "#c9a36a";
        g.fillRect(12, 186, 232, 10);
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = ultra ? 8 : 2;
      return t;
    };

    const addBuilding = (x, z, rotY, w, d, spec, storefront) => {
      const group = new THREE.Group();
      const brick = load(spec.map, Math.max(1, w / 4), Math.max(1, spec.h / 4));
      const wall = new THREE.MeshStandardMaterial({
        map: brick,
        color: spec.tint,
        roughness: 0.86,
        metalness: 0.02,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, spec.h, d), wall);
      body.position.y = spec.h / 2;
      body.castShadow = ultra;
      body.receiveShadow = true;
      group.add(body);

      const cols = Math.max(2, Math.round(w / 3.2));
      const winTex = windowCanvas(spec.floors, cols, storefront);
      const winMat = new THREE.MeshStandardMaterial({
        map: winTex,
        transparent: true,
        roughness: 0.4,
        metalness: 0.1,
        depthWrite: false,
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, spec.h * 0.96), winMat);
      face.position.set(0, spec.h * 0.5, d / 2 + 0.04);
      group.add(face);

      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.6, 0.45, d + 0.6),
        new THREE.MeshStandardMaterial({ map: load("roof", 2, 2), color: "#8d6a58", roughness: 0.8 })
      );
      roof.position.y = spec.h + 0.2;
      group.add(roof);

      if (spec.church) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(4.2, 16, 4.2), wall);
        tower.position.set(0, spec.h + 8, 0);
        group.add(tower);
        const steeple = new THREE.Mesh(
          new THREE.ConeGeometry(3.1, 9, 4),
          new THREE.MeshStandardMaterial({ color: "#5c6670", roughness: 0.55, metalness: 0.25 })
        );
        steeple.position.set(0, spec.h + 20.2, 0);
        steeple.rotation.y = Math.PI / 4;
        group.add(steeple);
      }

      group.position.set(x, 0, z);
      group.rotation.y = rotY;
      this.root.add(group);
    };

    const sides = [
      { axis: "z", sign: 1, rot: Math.PI },
      { axis: "z", sign: -1, rot: 0 },
      { axis: "x", sign: 1, rot: -Math.PI / 2 },
      { axis: "x", sign: -1, rot: Math.PI / 2 },
    ];
    let bi = 0;
    for (const side of sides) {
      let cursor = -78;
      while (cursor < 78) {
        const spec = { ...facades[bi % facades.length] };
        const w = 12 + (bi % 4) * 2.4;
        const d = 16;
        const church = side.sign === -1 && side.axis === "z" && cursor > -8 && cursor < 8;
        if (church) spec.church = true;
        const along = cursor + w / 2;
        const dist = 184;
        const x = side.axis === "x" ? side.sign * dist : along;
        const z = side.axis === "z" ? side.sign * dist : along;
        addBuilding(x, z, side.rot, w, d, spec, bi % 2 === 0);
        cursor += w + 0.35;
        bi++;
        if (!ultra && bi % 2 === 0) cursor += 2;
      }
    }

    // Parked cars along the street, outside the play area
    const carColors = ["#6e1f24", "#1d3348", "#d8d2c6", "#2c2c2c", "#3e5340", "#8a6232"];
    const carBody = new THREE.BoxGeometry(4.2, 0.7, 1.8);
    const carCab = new THREE.BoxGeometry(2.1, 0.62, 1.62);
    const wheel = new THREE.CylinderGeometry(0.32, 0.32, 0.28, 10);
    const wheelMat = new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.7 });
    let ci = 0;
    const placeCar = (x, z, rot) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: carColors[ci % carColors.length], roughness: 0.38, metalness: 0.45 });
      const body = new THREE.Mesh(carBody, mat);
      body.position.y = 0.62;
      body.castShadow = ultra;
      g.add(body);
      const cab = new THREE.Mesh(carCab, new THREE.MeshStandardMaterial({ color: "#1a242c", roughness: 0.2, metalness: 0.3 }));
      cab.position.set(-0.15, 1.22, 0);
      g.add(cab);
      for (const [wx, wz] of [[-1.3, 0.85], [1.3, 0.85], [-1.3, -0.85], [1.3, -0.85]]) {
        const wh = new THREE.Mesh(wheel, wheelMat);
        wh.rotation.x = Math.PI / 2;
        wh.position.set(wx, 0.32, wz);
        g.add(wh);
      }
      g.position.set(x, 0, z);
      g.rotation.y = rot;
      this.root.add(g);
      ci++;
    };
    const carStep = ultra ? 9 : 16;
    for (let i = -8; i <= 8; i++) {
      const p = i * carStep;
      if (Math.abs(p) < 6) continue;
      placeCar(p, 172.2, 0);
      placeCar(p + 2, -172.2, Math.PI);
      placeCar(172.2, p, Math.PI / 2);
      placeCar(-172.2, p + 2, -Math.PI / 2);
    }
  }

  _registerProp(spec) {
    const gy = this.getGroundY(spec.x, spec.z);
    spec.group.position.set(spec.x, gy - 0.04, spec.z);
    spec.group.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.root.add(spec.group);
    const prop = {
      id: spec.id,
      kind: spec.kind,
      material: spec.material,
      x: spec.x,
      z: spec.z,
      radius: spec.radius,
      height: spec.height,
      hp: spec.hp,
      maxHp: spec.hp,
      destroyed: false,
      group: spec.group,
      colorHex: spec.colorHex,
      accentHex: spec.accentHex,
    };
    this.props.push(prop);
    this.propMap.set(prop.id, prop);
    return prop;
  }

  // Local normal recompute matching THREE.PlaneGeometry triangle layout (rotated flat).
  _recomputeNormalsRegion(x0, x1, z0, z1) {
    const pos = this.groundGeo.attributes.position;
    let nrm = this.groundGeo.attributes.normal;
    if (!nrm) { this.groundGeo.computeVertexNormals(); return; }
    const h = this.heights;
    const cell = ARENA_SIZE / SEG;
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const idx = iz * GRID + ix;
        const hl = h[ix > 0 ? idx - 1 : idx];
        const hr = h[ix < SEG ? idx + 1 : idx];
        const hd = h[iz > 0 ? idx - GRID : idx];
        const hu = h[iz < SEG ? idx + GRID : idx];
        const sx = (ix > 0 && ix < SEG) ? 2 * cell : cell;
        const sz = (iz > 0 && iz < SEG) ? 2 * cell : cell;
        // plane rotated -90deg about X: local (x, y, z) -> world (x, z, -y); normal from heightfield
        let nx = -(hr - hl) / sx;
        let nz = -(hu - hd) / sz;
        let ny = 1;
        const len = Math.hypot(nx, ny, nz) || 1;
        nrm.setXYZ(idx, nx / len, ny / len, nz / len);
      }
    }
    nrm.needsUpdate = true;
  }

  getGroundY(x, z) {
    const fx = ((x + ARENA_HALF) / ARENA_SIZE) * SEG;
    const fz = ((z + ARENA_HALF) / ARENA_SIZE) * SEG;
    const ix = Math.max(0, Math.min(SEG - 1, Math.floor(fx)));
    const iz = Math.max(0, Math.min(SEG - 1, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - ix));
    const tz = Math.max(0, Math.min(1, fz - iz));
    const i00 = iz * GRID + ix;
    const h00 = this.heights[i00];
    const h10 = this.heights[i00 + 1];
    const h01 = this.heights[i00 + GRID];
    const h11 = this.heights[i00 + GRID + 1];
    const h0 = h00 + (h10 - h00) * tx;
    const h1 = h01 + (h11 - h01) * tx;
    return h0 + (h1 - h0) * tz;
  }

  carveCrater(wx, wz, radius, depth) {
    const pos = this.groundGeo.attributes.position;
    const col = this.groundGeo.attributes.color;
    const rSq = radius * radius;
    const cellSize = ARENA_SIZE / SEG;
    const cx = Math.round(((wx + ARENA_HALF) / ARENA_SIZE) * SEG);
    const cz = Math.round(((wz + ARENA_HALF) / ARENA_SIZE) * SEG);
    const span = Math.ceil(radius / cellSize) + 2;

    const minX = Math.max(0, cx - span);
    const maxX = Math.min(SEG, cx + span);
    const minZ = Math.max(0, cz - span);
    const maxZ = Math.min(SEG, cz + span);

    let changed = false;
    for (let iz = minZ; iz <= maxZ; iz++) {
      for (let ix = minX; ix <= maxX; ix++) {
        const idx = iz * GRID + ix;
        const vx = pos.getX(idx);
        const vz = pos.getZ(idx);
        const dx = vx - wx;
        const dz = vz - wz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rSq) continue;
        const t = 1 - Math.sqrt(d2) / radius;
        const bowl = Math.pow(t, 1.55) * depth;
        const newY = Math.max(-7.5, this.heights[idx] - bowl);
        this.heights[idx] = newY;
        pos.setY(idx, newY);
        const dep = baseHillHeight(vx, vz) - newY;
        if (dep > this.maxDepression) this.maxDepression = dep;

        // Scorch channel (B) + dirt rim (G)
        const s = Math.min(1, this.scorch[idx] + t * 0.95);
        this.scorch[idx] = s;
        col.setZ(idx, s);
        col.setY(idx, Math.min(1, col.getY(idx) + t * 0.5));
        changed = true;
      }
    }

    if (changed) {
      this.craterCount++;
      pos.needsUpdate = true;
      col.needsUpdate = true;
      // v2.0.2: recompute normals only around the crater instead of the whole 128x128 terrain (was a CPU spike per explosion).
      this._recomputeNormalsRegion(Math.max(0, minX - 2), Math.min(SEG, maxX + 2), Math.max(0, minZ - 2), Math.min(SEG, maxZ + 2));
      this.shadowDirty = true;
    }
  }

  damageProp(propId, amount) {
    const p = this.propMap.get(propId);
    if (!p || p.destroyed) return null;
    p.hp -= amount;
    if (p.hp <= 0) {
      p.destroyed = true;
      p.group.visible = false;
      return p;
    }
    p.group.position.x = p.x + (Math.random() - 0.5) * 0.25;
    p.group.position.z = p.z + (Math.random() - 0.5) * 0.25;
    setTimeout(() => {
      if (p && !p.destroyed) {
        p.group.position.x = p.x;
        p.group.position.z = p.z;
      }
    }, 90);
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
      if (dist <= radius + p.radius) {
        const falloff = Math.max(0.35, 1 - dist / (radius + p.radius + 1));
        const res = this.damageProp(p.id, dmg * falloff);
        if (res) destroyed.push(res);
      }
    }
    return destroyed;
  }

  getDestroyedPropCount() {
    let n = 0;
    for (const p of this.props) if (p.destroyed) n++;
    return n;
  }

  resolvePropCollision(x, z, actorRadius = 1.0, out = null) {
    let outX = x;
    let outZ = z;
    for (const p of this.props) {
      if (p.destroyed) continue;
      const dx = outX - p.x;
      const dz = outZ - p.z;
      const minD = p.radius + actorRadius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = minD - d;
        outX += (dx / d) * push;
        outZ += (dz / d) * push;
      }
    }
    if (out) { out.x = outX; out.z = outZ; return out; }
    return { x: outX, z: outZ };
  }

  update(dt, time = 0) {
    if (this.windUniforms) {
      for (const u of this.windUniforms) u.value = time;
    }
    for (const fd of this.fountainDrops) {
      const p = (fd.phase + time * 0.85) % 1;
      const r = fd.rad * (0.25 + p * 0.85);
      const y = fd.topY + Math.sin(p * Math.PI) * 1.1 - p * p * 2.2;
      fd.mesh.position.set(Math.cos(fd.ang) * r, Math.max(0.95, y), Math.sin(fd.ang) * r);
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.groundGeo?.dispose();
  }
}
