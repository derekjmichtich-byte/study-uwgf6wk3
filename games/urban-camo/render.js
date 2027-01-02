// Urban Camo v1.2.2 — rendering core: WebGL & WebGPU TSL triplanar PBR, seeker upgrade, post-processing, rigs & poses
import * as THREE from "three";
import { GLTFLoader } from "./vendor/jsm/loaders/GLTFLoader.js";
import { HDRLoader as RGBELoader } from "./vendor/jsm/loaders/HDRLoader.js";

export { THREE, GLTFLoader, RGBELoader };

let _backend = "webgl";
let _gpuMod = null;
export function setRenderBackend(mode, gpuMod = null) {
  _backend = mode === "webgpu" && gpuMod ? "webgpu" : "webgl";
  _gpuMod = gpuMod;
}
export function getRenderBackend() { return _backend; }

// ---------------- Material library (CC0 Poly Haven 2K & STD PBR sets, bundled locally) ----------------
export const HD_TEX_SETS = new Set(["worn_brick_wall", "worn_asphalt", "wet_mossy_concrete_wall", "rust_coarse_01"]);
export const MATS = [
  { id: "brick", name: "Brick", set: "worn_brick_wall", scale: 0.42, rough: 0.90, metal: 0.0, tint: 0xdab9a5, normalScale: 1.55 },
  { id: "redbrick", name: "Red Brick", set: "red_brick", scale: 0.5, rough: 0.9, metal: 0.0, normalScale: 1.35 },
  { id: "concrete", name: "Asphalt", set: "worn_asphalt", scale: 0.36, rough: 0.84, metal: 0.0, tint: 0xc2beb8, normalScale: 1.15 },
  { id: "mossconcrete", name: "Weathered Concrete", set: "wet_mossy_concrete_wall", scale: 0.44, rough: 0.86, metal: 0.0, tint: 0xc8c5be, normalScale: 1.25 },
  { id: "rust", name: "Rusty Metal", set: "rust_coarse_01", scale: 0.85, rough: 0.72, metal: 0.62, normalScale: 1.45 },
  { id: "moss", name: "Moss", set: "concrete_moss", scale: 0.6, rough: 0.95, metal: 0.0, normalScale: 1.35 },
  { id: "mosswood", name: "Mossy Wood", set: "moss_wood", scale: 0.7, rough: 0.9, metal: 0.0, normalScale: 1.35 },
  { id: "wood", name: "Wood", set: "wood_planks", scale: 0.6, rough: 0.7, metal: 0.0, normalScale: 0.8 },
  { id: "tiles", name: "Tiles", set: "grey_tiles", scale: 0.5, rough: 0.55, metal: 0.0, normalScale: 0.7 },
  { id: "floortile", name: "Floor Tile", set: "square_tiles", scale: 0.6, rough: 0.45, metal: 0.0, normalScale: 0.7 },
  { id: "shutter", name: "Painted Metal", set: "painted_metal_shutter", scale: 0.9, rough: 0.5, metal: 0.45, normalScale: 0.9 },
  { id: "corrugated", name: "Corrugated Iron", set: "rusty_corrugated_iron", scale: 0.7, rough: 0.65, metal: 0.5, normalScale: 1.35 },
  { id: "vendblue", name: "Vending Blue", set: "painted_metal_shutter", scale: 0.9, rough: 0.30, metal: 0.38, tint: 0x265cb2, normalScale: 0.42 },
  { id: "vendred", name: "Vending Red", set: "painted_metal_shutter", scale: 0.9, rough: 0.30, metal: 0.38, tint: 0xb82c24, normalScale: 0.42 },
  { id: "plaster", name: "Plaster", set: "grey_tiles", scale: 0.35, rough: 0.85, metal: 0.0, tint: 0xd8c7a8, normalScale: 0.4 },
  { id: "awning", name: "Awning Cloth", set: "moss_wood", scale: 0.5, rough: 0.95, metal: 0.0, tint: 0xd8453a, normalScale: 0.5 },
  { id: "teal", name: "Teal Paint", set: "painted_metal_shutter", scale: 0.9, rough: 0.4, metal: 0.3, tint: 0x2a9d8f, normalScale: 0.35 },
];
export const MAT_BY_ID = Object.fromEntries(MATS.map((m, i) => [m.id, { ...m, index: i }]));

export const TEX = {};
export const BAKED_MAPS = { alleyLM: null, alleyAO: null, tier: "NONE" };
let _loadedTexTier = "NONE";

export async function loadTextures(onProgress, tier = "STD") {
  const loader = new THREE.TextureLoader();
  const sets = [...new Set(MATS.map((m) => m.set))];
  let done = 0;
  const total = sets.length * 3;
  const load = (url, srgb) => new Promise((res, rej) => loader.load(url, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = tier === "STD" ? 4 : 8;
    done++; onProgress && onProgress(done / total);
    res(t);
  }, undefined, rej));
  await Promise.all(sets.map(async (s) => {
    const dir = tier === "STD" ? "textures_std" : (HD_TEX_SETS.has(s) ? "textures_hd" : "textures");
    const [diff, nor, rough] = await Promise.all([
      load(`./assets/${dir}/${s}_diff.jpg`, true),
      load(`./assets/${dir}/${s}_nor_gl.jpg`, false),
      load(`./assets/${dir}/${s}_rough.jpg`, false),
    ]);
    TEX[s] = { diff, nor, rough };
  }));
  _loadedTexTier = tier;
}

export async function upgradeTexturesHD(onProgress) {
  if (_loadedTexTier === "HD") return false;
  const loader = new THREE.TextureLoader();
  const sets = [...new Set(MATS.map((m) => m.set))];
  let done = 0;
  const total = sets.length * 3;
  const load = (url, srgb) => new Promise((res, rej) => loader.load(url, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    done++; onProgress && onProgress(done / total);
    res(t);
  }, undefined, rej));
  await Promise.all(sets.map(async (s) => {
    const dir = HD_TEX_SETS.has(s) ? "textures_hd" : "textures";
    const [diff, nor, rough] = await Promise.all([
      load(`./assets/${dir}/${s}_diff.jpg`, true),
      load(`./assets/${dir}/${s}_nor_gl.jpg`, false),
      load(`./assets/${dir}/${s}_rough.jpg`, false),
    ]);
    TEX[s] = { diff, nor, rough };
  }));
  _loadedTexTier = "HD";
  return true;
}

export async function loadBakedMaps(tier = "STD") {
  const want = tier === "STD" ? "STD" : "HD";
  if (BAKED_MAPS.tier === want && BAKED_MAPS.alleyLM && BAKED_MAPS.alleyAO) return BAKED_MAPS;
  const loader = new THREE.TextureLoader();
  const suf = want === "HD" ? "2k" : "std";
  const loadLM = (url, srgb) => new Promise((res, rej) => loader.load(url, (t) => {
    t.flipY = false; // glTF UV origin is top-left
    t.channel = 1;   // glTF TEXCOORD_1 = Blender UVMap_LM non-overlapping lightmap atlas
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    res(t);
  }, undefined, rej));
  const [lm, ao] = await Promise.all([
    loadLM(`./assets/lightmaps/alley_lightmap_${suf}.jpg`, true),
    loadLM(`./assets/lightmaps/alley_ao_${suf}.jpg`, false),
  ]);
  BAKED_MAPS.alleyLM = lm;
  BAKED_MAPS.alleyAO = ao;
  BAKED_MAPS.tier = want;
  return BAKED_MAPS;
}

// CPU-side diffuse pixel reader for the eyedropper
const PIX = {};
export function texelColor(set, u, v) {
  if (!PIX[set]) {
    const img = TEX[set].diff.image;
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    PIX[set] = { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
  }
  const p = PIX[set];
  const x = Math.floor((((u % 1) + 1) % 1) * p.w) % p.w;
  const y = Math.floor((1 - (((v % 1) + 1) % 1)) * p.h) % p.h;
  const i = (y * p.w + x) * 4;
  return [p.data[i] / 255, p.data[i + 1] / 255, p.data[i + 2] / 255];
}
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linearToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

export function triplanarColor(matId, point, normal) {
  const m = MAT_BY_ID[matId];
  let b = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)].map((v) => Math.pow(v, 4));
  const s = b[0] + b[1] + b[2] || 1;
  b = b.map((v) => v / s);
  const p = [point.x * m.scale, point.y * m.scale, point.z * m.scale];
  const cx = texelColor(m.set, p[2], p[1]);
  const cy = texelColor(m.set, p[0], p[2]);
  const cz = texelColor(m.set, p[0], p[1]);
  const tint = new THREE.Color(m.tint ?? 0xffffff);
  const out = [0, 1, 2].map((k) => srgbToLinear(cx[k]) * b[0] + srgbToLinear(cy[k]) * b[1] + srgbToLinear(cz[k]) * b[2]);
  const tl = [tint.r, tint.g, tint.b];
  return out.map((v, k) => Math.round(linearToSrgb(Math.min(1, v * tl[k])) * 255));
}

// ---------------- WebGL Triplanar shader injection (STD / ULTRA fallback) ----------------
const VERT_PARS = `
varying vec3 vUcWPos;
varying vec3 vUcWNrm;
`;
const FRAG_PARS = `
varying vec3 vUcWPos;
varying vec3 vUcWNrm;
uniform sampler2D uUcDiff;
uniform sampler2D uUcNor;
uniform sampler2D uUcRoughMap;
uniform float uUcScale;
uniform vec3 uUcTint;
uniform float uUcSolid;
uniform float uUcRough;
uniform float uUcMetal;
uniform float uUcNorScale;
uniform float uUcShimmer;
uniform float uUcTime;
uniform float uUcReveal;
vec3 ucBlendW() {
  vec3 b = pow(abs(normalize(vUcWNrm)), vec3(4.0));
  return b / max(b.x + b.y + b.z, 1e-4);
}
vec3 ucTriplanarNormal(vec3 wN, vec3 b, float scale) {
  vec3 p = vUcWPos * scale;
  vec3 tnX = texture2D(uUcNor, p.zy).xyz * 2.0 - 1.0;
  vec3 tnY = texture2D(uUcNor, p.xz).xyz * 2.0 - 1.0;
  vec3 tnZ = texture2D(uUcNor, p.xy).xyz * 2.0 - 1.0;
  tnX.xy *= uUcNorScale; tnY.xy *= uUcNorScale; tnZ.xy *= uUcNorScale;
  tnX = vec3(tnX.xy + wN.zy, abs(tnX.z) * wN.x);
  tnY = vec3(tnY.xy + wN.xz, abs(tnY.z) * wN.y);
  tnZ = vec3(tnZ.xy + wN.xy, abs(tnZ.z) * wN.z);
  vec3 n = tnX.zyx * b.x + tnY.xzy * b.y + tnZ.xyz * b.z;
  return normalize(n);
}
`;

export function makeTriplanarMaterial(opts = {}, extraOpts = {}) {
  if (_backend === "webgpu" && _gpuMod) {
    return _gpuMod.makeTriplanarNodeMaterial(opts, MATS, MAT_BY_ID, TEX, srgbToLinear, extraOpts);
  }
  const m = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 1, metalness: 1,
    lightMap: extraOpts.lightMap || null,
    lightMapIntensity: extraOpts.lightMapIntensity ?? 1.25,
    aoMap: extraOpts.aoMap || null,
    aoMapIntensity: extraOpts.aoMapIntensity ?? 0.92,
  });
  const u = {
    uUcDiff: { value: null }, uUcNor: { value: null }, uUcRoughMap: { value: null },
    uUcScale: { value: 0.5 }, uUcTint: { value: new THREE.Color(1, 1, 1) }, uUcSolid: { value: 0 },
    uUcRough: { value: 0.8 }, uUcMetal: { value: 0 }, uUcNorScale: { value: 1 },
    uUcShimmer: { value: 0 }, uUcTime: { value: 0 }, uUcReveal: { value: 0 },
  };
  m.userData.ucUniforms = u;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n" + VERT_PARS)
      .replace("#include <worldpos_vertex>", `#include <worldpos_vertex>
{ vec4 ucWP = modelMatrix * vec4(transformed, 1.0); vUcWPos = ucWP.xyz; vUcWNrm = normalize(mat3(modelMatrix) * objectNormal); }`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + FRAG_PARS)
      .replace("#include <map_fragment>", `
        vec3 ucB = ucBlendW();
        vec3 ucP = vUcWPos * uUcScale;
        vec3 ucC = texture2D(uUcDiff, ucP.zy).rgb * ucB.x + texture2D(uUcDiff, ucP.xz).rgb * ucB.y + texture2D(uUcDiff, ucP.xy).rgb * ucB.z;
        vec3 ucAlb = mix(ucC, vec3(1.0), uUcSolid) * uUcTint;
        diffuseColor.rgb *= ucAlb;
      `)
      .replace("#include <roughnessmap_fragment>", `
        vec3 ucBr = ucBlendW();
        vec3 ucPr = vUcWPos * uUcScale;
        float ucR = texture2D(uUcRoughMap, ucPr.zy).g * ucBr.x + texture2D(uUcRoughMap, ucPr.xz).g * ucBr.y + texture2D(uUcRoughMap, ucPr.xy).g * ucBr.z;
        float roughnessFactor = clamp(uUcRough * mix(ucR, 1.0, uUcSolid * 0.0), 0.04, 1.0);
      `)
      .replace("#include <metalnessmap_fragment>", `
        float metalnessFactor = uUcMetal;
      `)
      .replace("#include <normal_fragment_maps>", `
        {
          vec3 ucBn = ucBlendW();
          vec3 ucWN = normalize(vUcWNrm) * (float(gl_FrontFacing) * 2.0 - 1.0);
          vec3 ucN = ucTriplanarNormal(ucWN, ucBn, uUcScale);
          ucN = normalize(mix(ucN, ucWN, uUcSolid));
          normal = normalize((viewMatrix * vec4(ucN, 0.0)).xyz);
        }
      `)
      .replace("#include <emissivemap_fragment>", `
        #include <emissivemap_fragment>
        {
          float band = 0.5 + 0.5 * sin(uUcTime * 9.0 + vUcWPos.y * 14.0);
          totalEmissiveRadiance += uUcShimmer * vec3(0.55, 0.75, 1.0) * (0.25 + 0.75 * band);
          float fres = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.0);
          totalEmissiveRadiance += uUcReveal * (vec3(1.0, 0.35, 0.1) * (0.35 + 1.4 * fres));
        }
      `);
  };
  m.customProgramCacheKey = () => "urban-camo-triplanar";
  applyPaint(m, opts);
  return m;
}

export function applyPaint(material, paint) {
  if (material && material.userData && material.userData.isTSLTriplanar && _gpuMod) {
    return _gpuMod.applyPaintNode(material, paint, MATS, MAT_BY_ID, TEX, srgbToLinear);
  }
  const u = material.userData.ucUniforms;
  if (!u) return;
  const p = paint || { mat: "white" };
  if (p.mat === "white" || !p.mat) {
    const t = TEX[MATS[0].set];
    u.uUcDiff.value = t.diff; u.uUcNor.value = t.nor; u.uUcRoughMap.value = t.rough;
    u.uUcSolid.value = 1;
    u.uUcTint.value.setRGB(0.76, 0.76, 0.74);
    u.uUcRough.value = p.rough ?? 0.42;
    u.uUcMetal.value = p.metal ?? 0;
    return;
  }
  if (p.mat === "solid") {
    const t = TEX[MATS[0].set];
    u.uUcDiff.value = t.diff; u.uUcNor.value = t.nor; u.uUcRoughMap.value = t.rough;
    u.uUcSolid.value = 1;
    const c = p.color || [200, 200, 200];
    u.uUcTint.value.setRGB(srgbToLinear(c[0] / 255), srgbToLinear(c[1] / 255), srgbToLinear(c[2] / 255));
    u.uUcRough.value = p.rough ?? 0.7;
    u.uUcMetal.value = p.metal ?? 0;
    return;
  }
  const def = MAT_BY_ID[p.mat] || MATS[0];
  const t = TEX[def.set];
  u.uUcDiff.value = t.diff; u.uUcNor.value = t.nor; u.uUcRoughMap.value = t.rough;
  u.uUcScale.value = def.scale;
  u.uUcSolid.value = 0;
  u.uUcTint.value.set(def.tint ?? 0xffffff);
  u.uUcNorScale.value = def.normalScale ?? 1;
  u.uUcRough.value = p.rough ?? def.rough;
  u.uUcMetal.value = p.metal ?? def.metal;
}

export function surfaceMaterial(matId, extraOpts = {}) {
  const m = makeTriplanarMaterial({ mat: matId }, extraOpts);
  m.userData.surfId = matId;
  return m;
}

// ---------------- Procedural Raincoat Fabric Normal Map ----------------
let _fabricNormal = null;
function getRaincoatNormalMap() {
  if (_fabricNormal) return _fabricNormal;
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const g = c.getContext("2d");
  const img = g.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Subtle woven ripstop grid + vertical drape wrinkles
      const weaveX = Math.sin(x * 0.9) * 0.14;
      const weaveY = Math.sin(y * 0.9) * 0.14;
      const fold = Math.sin(x * 0.12 + Math.sin(y * 0.04) * 1.4) * 0.32;
      const crease = Math.sin(y * 0.18 + Math.cos(x * 0.08) * 1.1) * 0.12;
      const nx = Math.max(-1, Math.min(1, weaveX + fold));
      const ny = Math.max(-1, Math.min(1, weaveY + crease));
      const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny));
      const i = (y * size + x) * 4;
      d[i + 0] = Math.round((nx * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  _fabricNormal = t;
  return t;
}

// Sculpted draped raincoat skirt with organic vertical cloth folds
function buildPleatedCoatSkirt() {
  const geo = new THREE.CylinderGeometry(0.185, 0.285, 0.56, 36, 14, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const t = (0.28 - y) / 0.56; // 0 at waist, 1 at hem
    // Draped vertical pleats that deepen toward the bottom hem
    const pleat = (Math.sin(ang * 7.0 + 0.5) * 0.015 + Math.sin(ang * 11.0 - 0.8) * 0.008) * (0.25 + 0.75 * t);
    // Slight front-to-back oval contour
    const r = Math.hypot(x, z) || 1;
    const scaleX = 1.06, scaleZ = 0.86;
    pos.setX(i, (x / r) * (r * scaleX + pleat));
    pos.setZ(i, (z / r) * (r * scaleZ + pleat));
    // Gentle hem undulation
    pos.setY(i, y + Math.sin(ang * 5.0) * 0.008 * t);
  }
  geo.computeVertexNormals();
  return geo;
}

// Sculpted folded rain hood resting smoothly behind the collar
function buildSculptedHood() {
  const geo = new THREE.SphereGeometry(0.155, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.72);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Flatten & drape backward like a relaxed raincoat hood with soft collar creases
    x *= 1.25;
    y *= 0.62;
    z = z * 0.95 - 0.04;
    const crease = Math.sin(x * 32.0 + y * 14.0) * 0.006;
    pos.setXYZ(i, x, y + crease, z - Math.abs(x) * 0.12);
  }
  geo.computeVertexNormals();
  return geo;
}

function enhanceSeekerRig(scene) {
  const fabricNor = getRaincoatNormalMap();
  const coatMat = new THREE.MeshPhysicalMaterial({
    color: 0xdca514,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.58,
    clearcoatRoughness: 0.22,
    normalMap: fabricNor,
    normalScale: new THREE.Vector2(0.55, 0.55),
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: 0xeae8e3,
    roughness: 0.22,
    metalness: 0.06,
    clearcoat: 0.55,
    clearcoatRoughness: 0.16,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x070c14,
    roughness: 0.04,
    metalness: 0.96,
    clearcoat: 0.9,
    clearcoatRoughness: 0.05,
  });
  const bagMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e22,
    roughness: 0.78,
    metalness: 0.12,
    normalMap: fabricNor,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x7ef2ff,
    emissive: 0x26dcff,
    emissiveIntensity: 3.4,
    roughness: 0.1,
    metalness: 0.2,
  });

  scene.traverse((o) => {
    if (!o.isMesh) return;
    const nm = o.name || "";
    // Hide the old lumpy fold/hood primitives so sculpted smooth replacements shine
    if (/^coatFold|^hoodFold|^hoodPouch/.test(nm)) {
      o.visible = false;
      return;
    }
    if (/^coatSkirt$/.test(nm)) {
      o.geometry = buildPleatedCoatSkirt();
      o.position.set(0, -0.14, 0);
      o.material = coatMat;
    } else if (/^coat|^hoodCollar|CoatL$|CoatR$|^cuff/.test(nm)) {
      o.material = coatMat;
      if (/^shCoat/.test(nm)) o.scale.set(0.82, 0.78, 0.82); // less chunky shoulder balls
    } else if (/^helmetDome|^helmetChin/.test(nm)) {
      o.material = helmetMat;
    } else if (/^helmetVisor/.test(nm)) {
      o.material = visorMat;
    } else if (/^pack|^slingStrap/.test(nm)) {
      o.material = bagMat;
    } else if (/^gunLens|^gunScreen/.test(nm)) {
      o.material = lensMat;
    }
  });

  // Add sculpted smooth hood on chest
  const chest = scene.getObjectByName("chest");
  if (chest) {
    const hood = new THREE.Mesh(buildSculptedHood(), coatMat);
    hood.name = "sculptedHood";
    hood.position.set(0, 0.23, -0.11);
    hood.rotation.set(0.45, 0, 0);
    hood.castShadow = true; hood.receiveShadow = true;
    chest.add(hood);
  }

  // Upgrade scanner with glowing beam + real dynamic cyan PointLight that illuminates walls/props when scanning!
  const gun = scene.getObjectByName("scanner");
  if (gun) {
    const bm = new THREE.MeshBasicMaterial({
      color: 0x26e2ff, transparent: true, opacity: 0.24,
      depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.25, 20, 1, true), bm);
    cone.name = "scannerBeam";
    cone.position.set(0, 0.03, 0.90);
    cone.rotation.set(-Math.PI / 2, 0, 0);
    cone.castShadow = false; cone.receiveShadow = false;
    gun.add(cone);

    const scanLight = new THREE.PointLight(0x3ce4ff, 1.2, 7.5, 1.7);
    scanLight.name = "scannerLight";
    scanLight.position.set(0, 0.04, 0.42);
    gun.add(scanLight);
  }
}

// ---------------- WebGL Post-processing (ULTRA): selective bloom + ACES ----------------
export function createPost(renderer) {
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  const rw = Math.max(1, Math.floor(w * dpr)), rh = Math.max(1, Math.floor(h * dpr));
  const bw = Math.max(1, Math.floor(rw * 0.5)), bh = Math.max(1, Math.floor(rh * 0.5));
  const rtType = renderer.capabilities && renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const rtOpts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: rtType };
  const sceneRT = new THREE.WebGLRenderTarget(rw, rh, { ...rtOpts, depthBuffer: true });
  const bloomRT1 = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });
  const bloomRT2 = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const baseVS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const brightMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: sceneRT.texture }, uThreshold: { value: 1.08 } },
    vertexShader: baseVS,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uThreshold; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); float luma = dot(c.rgb, vec3(0.2126,0.7152,0.0722)); float w = smoothstep(uThreshold, uThreshold + 0.5, luma); gl_FragColor = vec4(c.rgb * w, 1.0); }`,
  });
  const blurFS = `uniform sampler2D tDiffuse; uniform vec2 uStep; varying vec2 vUv; void main(){ vec3 s = texture2D(tDiffuse, vUv).rgb * 0.227027; s += texture2D(tDiffuse, vUv + uStep*1.384615).rgb*0.316216; s += texture2D(tDiffuse, vUv - uStep*1.384615).rgb*0.316216; s += texture2D(tDiffuse, vUv + uStep*3.230769).rgb*0.070270; s += texture2D(tDiffuse, vUv - uStep*3.230769).rgb*0.070270; gl_FragColor = vec4(s, 1.0); }`;
  const blurHMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: bloomRT1.texture }, uStep: { value: new THREE.Vector2(1.6 / bw, 0) } }, vertexShader: baseVS, fragmentShader: blurFS });
  const blurVMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: bloomRT2.texture }, uStep: { value: new THREE.Vector2(0, 1.6 / bh) } }, vertexShader: baseVS, fragmentShader: blurFS });
  const compositeMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tScene: { value: sceneRT.texture }, tBloom: { value: bloomRT1.texture }, uBloomStrength: { value: 0.44 }, uExposure: { value: 1.02 } },
    vertexShader: baseVS,
    fragmentShader: `uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uBloomStrength; uniform float uExposure; varying vec2 vUv; void main(){ vec3 base = texture2D(tScene, vUv).rgb; vec3 bloom = texture2D(tBloom, vUv).rgb; vec3 col = (base + bloom * uBloomStrength) * uExposure; float lum = dot(col, vec3(0.299, 0.587, 0.114)); col += mix(vec3(-0.012, 0.002, 0.022), vec3(0.032, 0.010, -0.016), smoothstep(0.15, 0.85, lum)) * 0.55; col = max(col, 0.0); vec2 d = vUv - 0.5; col *= clamp(1.0 - dot(d,d)*0.28, 0.78, 1.0); col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14); col = pow(clamp(col, 0.0, 1.0), vec3(1.0/2.2)); gl_FragColor = vec4(col, 1.0); }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), brightMat);
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  return { sceneRT, bloomRT1, bloomRT2, quadCam, quadScene, quad, brightMat, blurHMat, blurVMat, compositeMat };
}
export function resizePost(post, gfx) {
  if (!post) return;
  const dpr = Math.min(window.devicePixelRatio || 1, gfx === "ULTRA" ? 1.75 : 1.25);
  const rw = Math.max(1, Math.floor(window.innerWidth * dpr)), rh = Math.max(1, Math.floor(window.innerHeight * dpr));
  const bw = Math.max(1, Math.floor(rw * 0.5)), bh = Math.max(1, Math.floor(rh * 0.5));
  post.sceneRT.setSize(rw, rh); post.bloomRT1.setSize(bw, bh); post.bloomRT2.setSize(bw, bh);
  post.blurHMat.uniforms.uStep.value.set(1.6 / bw, 0);
  post.blurVMat.uniforms.uStep.value.set(0, 1.6 / bh);
}
export function renderPost(renderer, scene, camera, post) {
  const prevTM = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(post.sceneRT);
  renderer.render(scene, camera);
  post.quad.material = post.brightMat; renderer.setRenderTarget(post.bloomRT1); renderer.render(post.quadScene, post.quadCam);
  post.quad.material = post.blurHMat; renderer.setRenderTarget(post.bloomRT2); renderer.render(post.quadScene, post.quadCam);
  post.quad.material = post.blurVMat; renderer.setRenderTarget(post.bloomRT1); renderer.render(post.quadScene, post.quadCam);
  post.quad.material = post.compositeMat; renderer.setRenderTarget(null); renderer.render(post.quadScene, post.quadCam);
  renderer.toneMapping = prevTM;
}

// ---------------- Poses ----------------
const D = Math.PI / 180;
export const POSES = [
  { id: "stand", name: "Stand", icon: "🧍", j: {} },
  { id: "wall", name: "Wall Flat", icon: "🧱", j: { shoulderL: [0, 0, -4 * D], shoulderR: [0, 0, 4 * D], head: [0, 0, 0] }, flat: true },
  { id: "crouch", name: "Crouch", icon: "🧎", j: { thighL: [-115 * D, 0, -8 * D], thighR: [-115 * D, 0, 8 * D], shinL: [125 * D, 0, 0], shinR: [125 * D, 0, 0], spine: [18 * D, 0, 0], shoulderL: [-30 * D, 0, -10 * D], shoulderR: [-30 * D, 0, 10 * D], forearmL: [-40 * D, 0, 0], forearmR: [-40 * D, 0, 0] }, root: { y: -0.5 } },
  { id: "ball", name: "Curl Ball", icon: "⚽", j: { thighL: [-125 * D, 0, -6 * D], thighR: [-125 * D, 0, 6 * D], shinL: [140 * D, 0, 0], shinR: [140 * D, 0, 0], spine: [40 * D, 0, 0], chest: [25 * D, 0, 0], neck: [20 * D, 0, 0], shoulderL: [-60 * D, 0, -20 * D], shoulderR: [-60 * D, 0, 20 * D], forearmL: [-90 * D, 0, 0], forearmR: [-90 * D, 0, 0] }, root: { y: -0.55 } },
  { id: "armsup", name: "Arms-Up Pipe", icon: "🙋", j: { shoulderL: [0, 0, -172 * D], shoulderR: [0, 0, 172 * D], forearmL: [0, 0, -6 * D], forearmR: [0, 0, 6 * D] } },
  { id: "lie", name: "Lie Flat", icon: "🛌", j: { shoulderL: [0, 0, -8 * D], shoulderR: [0, 0, 8 * D] }, root: { rx: -90 * D, y: 0.16, lie: true } },
  { id: "sit", name: "Sit", icon: "🪑", j: { thighL: [-88 * D, 0, -4 * D], thighR: [-88 * D, 0, 4 * D], shinL: [86 * D, 0, 0], shinR: [86 * D, 0, 0], shoulderL: [-20 * D, 0, -6 * D], shoulderR: [-20 * D, 0, 6 * D], forearmL: [-30 * D, 0, 0], forearmR: [-30 * D, 0, 0] }, root: { y: -0.42 } },
  { id: "statue", name: "Statue", icon: "🗿", j: { shoulderR: [-20 * D, 0, 30 * D], forearmR: [-135 * D, 0, 0], shoulderL: [5 * D, 0, -6 * D], head: [0, -15 * D, 0] } },
  { id: "tpose", name: "T-Pose", icon: "✝️", j: { shoulderL: [0, 0, -90 * D], shoulderR: [0, 0, 90 * D] } },
];
export const POSE_BY_ID = Object.fromEntries(POSES.map((p, i) => [p.id, { ...p, index: i }]));
const JOINTS = ["hips", "spine", "chest", "neck", "head", "shoulderL", "shoulderR", "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR", "thighL", "thighR", "shinL", "shinR", "footL", "footR"];

export function rigFromScene(scene, kind) {
  const joints = {};
  const parts = [];
  scene.traverse((o) => {
    if (JOINTS.includes(o.name)) joints[o.name] = o;
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true;
      let region = "upper";
      let p = o;
      while (p) { if (/^(thigh|shin|foot)/.test(p.name) || p.name === "pelvis") { region = "lower"; break; } p = p.parent; }
      if (kind === "hider") {
        if (/visor/i.test(o.name)) {
          o.material = new THREE.MeshStandardMaterial({ color: 0x0b1018, roughness: 0.08, metalness: 0.88 });
          o.userData.keepMat = true;
        } else {
          o.material = makeTriplanarMaterial({ mat: "white" });
          o.userData.region = region;
        }
      }
      parts.push(o);
    }
  });
  if (kind === "seeker") {
    enhanceSeekerRig(scene);
  }
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(scene);
  return { root, body, scene, joints, parts, kind, pose: "stand", walkPhase: 0, blend: {} };
}

export function applyPose(rig, poseId, moving, dt, t) {
  const pose = POSE_BY_ID[poseId] || POSES[0];
  const useWalk = moving && (poseId === "stand" || !poseId);
  if (useWalk) rig.walkPhase += dt * 9;
  const k = 1 - Math.exp(-dt * 14);
  for (const jn of JOINTS) {
    const j = rig.joints[jn];
    if (!j) continue;
    let target = (pose.j && pose.j[jn]) ? pose.j[jn].slice() : [0, 0, 0];
    if (useWalk) {
      const s = Math.sin(rig.walkPhase);
      if (jn === "thighL") target = [s * 0.55, 0, 0];
      if (jn === "thighR") target = [-s * 0.55, 0, 0];
      if (jn === "shinL") target = [Math.max(0, -s) * 0.6, 0, 0];
      if (jn === "shinR") target = [Math.max(0, s) * 0.6, 0, 0];
      if (jn === "shoulderL") target = [-s * 0.45, 0, -0.06];
      if (jn === "shoulderR") target = rig.kind === "seeker" ? [-0.62 + s * 0.08, -0.14, 0.14] : [s * 0.45, 0, 0.06];
      if (jn === "forearmL") target = [-0.25, 0, 0];
      if (jn === "forearmR") target = rig.kind === "seeker" ? [-0.45, 0, 0] : [-0.25, 0, 0];
    } else if (rig.kind === "seeker" && jn === "shoulderR") {
      target = [-0.62, -0.14, 0.14];
    } else if (rig.kind === "seeker" && jn === "forearmR") {
      target = [-0.45, 0, 0];
    }
    const cur = rig.blend[jn] || [j.rotation.x, j.rotation.y, j.rotation.z];
    cur[0] += (target[0] - cur[0]) * k;
    cur[1] += (target[1] - cur[1]) * k;
    cur[2] += (target[2] - cur[2]) * k;
    rig.blend[jn] = cur;
    j.rotation.set(cur[0], cur[1], cur[2]);
  }
  const r = pose.root || {};
  const ty = r.y || 0, trx = r.rx || 0;
  rig.body.position.y += (ty - rig.body.position.y) * k;
  rig.body.rotation.x += (trx - rig.body.rotation.x) * k;
  if (r.lie) rig.body.position.z += (0.85 - rig.body.position.z) * k; else rig.body.position.z += (0 - rig.body.position.z) * k;
  const tz = pose.flat ? 0.72 : 1;
  rig.body.scale.z += (tz - rig.body.scale.z) * k;
  if (useWalk) rig.body.position.y = Math.abs(Math.sin(rig.walkPhase)) * 0.03;
}

// ---------------- Audio (Web Audio, synthesized) ----------------
export class AudioMan {
  constructor() { this.ctx = null; this.muted = localStorage.getItem("urbanCamo_muted") === "1"; this.ambient = null; }
  ensure() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  setMuted(m) { this.muted = m; localStorage.setItem("urbanCamo_muted", m ? "1" : "0"); if (this.master) this.master.gain.value = m ? 0 : 1; }
  out() { const c = this.ensure(); if (!c) return null; if (!this.master) { this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 1; this.master.connect(c.destination); } return this.master; }
  tone(freq, dur, type = "sine", vol = 0.2, slide = 0, delay = 0) {
    const c = this.ensure(); const o = this.out(); if (!c || !o) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator(); const g = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(o); osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  noise(dur, vol = 0.15, freq = 1800, q = 1, delay = 0) {
    const c = this.ensure(); const o = this.out(); if (!c || !o) return;
    const t0 = c.currentTime + delay;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(o); src.start(t0);
  }
  sample() { this.noise(0.28, 0.25, 2400, 0.8); this.tone(520, 0.22, "triangle", 0.12, 600); }
  spray() { this.noise(0.4, 0.22, 3800, 0.6); }
  scan() { this.tone(1400, 0.08, "square", 0.08); this.tone(1900, 0.1, "square", 0.08, 0, 0.09); }
  found() { this.tone(300, 0.35, "sawtooth", 0.18, -180); this.tone(150, 0.5, "square", 0.12, -60, 0.1); }
  miss() { this.tone(220, 0.18, "square", 0.08, -80); }
  tick() { this.tone(880, 0.06, "sine", 0.12); }
  go() { this.tone(660, 0.3, "triangle", 0.2, 300); }
  step() { this.noise(0.07, 0.06, 500, 1.2); }
  pulse() { this.tone(200, 0.6, "sine", 0.2, 900); }
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, "triangle", 0.16, 0, i * 0.12)); }
  startAmbient(night) {
    const c = this.ensure(); const o = this.out(); if (!c || !o || this.ambient) return;
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = night ? 500 : 800;
    const g = c.createGain(); g.gain.value = 0.08;
    src.connect(f); f.connect(g); g.connect(o); src.start();
    this.ambient = { src, g };
  }
}

// ---------------- WebGL ULTRA Ambient Life & Volumetric Sun Shafts ----------------
// Mirrors the WebGPU compute pigeons/motes & volumetric shafts for the WebGL ULTRA fallback.
export function createWebGLVolumetricShafts(scene, mapId) {
  const group = new THREE.Group();
  if (mapId !== "alley") {
    scene.add(group);
    return { group, update() {}, dispose() { scene.remove(group); } };
  }
  const uTime = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      void main(){
        float ex = smoothstep(0.0, 0.34, vUv.x) * smoothstep(1.0, 0.66, vUv.x);
        float ey = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.20, vUv.y);
        float w = 0.72 + 0.28 * sin(vUv.x * 10.0 + uTime * 0.45) * cos(vUv.y * 5.0 - uTime * 0.3);
        gl_FragColor = vec4(1.0, 0.72, 0.36, ex * ey * w * 0.095);
      }`,
  });
  const shafts = [
    { x: -1.4, y: 3.1, z: 10.5, w: 3.8, h: 11.5, rx: 0.52, ry: 0.28, rz: -0.22 },
    { x: 0.6,  y: 3.4, z: 6.2,  w: 4.4, h: 12.0, rx: 0.55, ry: 0.24, rz: -0.18 },
    { x: -0.8, y: 2.9, z: 1.8,  w: 3.6, h: 11.0, rx: 0.50, ry: 0.30, rz: -0.24 },
    { x: 1.1,  y: 3.2, z: -2.8, w: 3.8, h: 11.2, rx: 0.48, ry: 0.26, rz: -0.20 },
  ];
  for (const s of shafts) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), mat);
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.set(s.rx, s.ry, s.rz);
    mesh.renderOrder = 5;
    group.add(mesh);
  }
  scene.add(group);
  return {
    group,
    update(t) { uTime.value = t; },
    dispose() { scene.remove(group); group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); mat.dispose(); }
  };
}

export function createWebGLAmbientLife(scene, mapId) {
  const group = new THREE.Group();
  scene.add(group);
  const alleyPerches = [
    [-4.45, 7.05, -2.5], [-4.45, 7.05, 0.8], [-4.45, 7.05, 3.6], [-4.45, 7.05, 6.4], [-4.45, 7.05, 9.2],
    [-4.45, 7.05, 12.1], [4.65, 3.45, -10.5], [4.65, 3.45, 9.0], [4.65, 3.45, 11.4],
    [-3.1, 4.82, 1.9], [-1.2, 4.78, 2.2], [1.6, 4.86, 2.4],
    [-2.4, 4.95, 10.2], [0.8, 4.85, 10.5], [0.0, 1.12, 15.55], [-2.2, 1.12, 15.55], [2.4, 1.12, 15.55],
    [-4.2, 3.55, -1.8], [4.2, 2.95, 9.8], [-4.1, 1.92, 1.2],
  ];
  const perches = mapId === "alley" ? alleyPerches : Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    return [Math.cos(a) * 10, 4.5 + (i % 3) * 1.2, Math.sin(a) * 10];
  });
  const birds = perches.map(([x, y, z], i) => {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: i % 2 ? 0x5c6472 : 0x4b515e, roughness: 0.75 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x383e4a, roughness: 0.7, side: THREE.DoubleSide });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), bodyMat);
    body.scale.set(0.85, 0.8, 1.7);
    g.add(body);
    const wingGeo = new THREE.PlaneGeometry(0.18, 0.10);
    const wL = new THREE.Mesh(wingGeo, wingMat); wL.position.set(-0.10, 0.02, 0); wL.rotation.x = Math.PI / 2; g.add(wL);
    const wR = new THREE.Mesh(wingGeo, wingMat); wR.position.set(0.10, 0.02, 0); wR.rotation.x = Math.PI / 2; g.add(wR);
    g.position.set(x, y, z);
    g.rotation.y = (i * 1.7) % 6.28;
    group.add(g);
    return { g, wL, wR, home: new THREE.Vector3(x, y, z), pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), timer: 0, phase: i * 0.9, idx: i };
  });

  // Drifting golden dust motes
  const MOTE_COUNT = 180;
  const motePos = new Float32Array(MOTE_COUNT * 3);
  let sd = 42;
  const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < MOTE_COUNT; i++) {
    motePos[i * 3 + 0] = (rnd() - 0.5) * 8.6;
    motePos[i * 3 + 1] = 0.4 + rnd() * 5.6;
    motePos[i * 3 + 2] = -13.0 + rnd() * 28.0;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const mc = document.createElement("canvas"); mc.width = 32; mc.height = 32;
  const mg = mc.getContext("2d");
  const grd = mg.createRadialGradient(16, 16, 1, 16, 16, 15);
  grd.addColorStop(0, "rgba(255,240,190,1)"); grd.addColorStop(0.45, "rgba(255,195,110,0.55)"); grd.addColorStop(1, "rgba(255,180,90,0)");
  mg.fillStyle = grd; mg.fillRect(0, 0, 32, 32);
  const moteTex = new THREE.CanvasTexture(mc);
  const moteMat = new THREE.PointsMaterial({ color: mapId === "alley" ? 0xffd88a : 0xaac8ff, map: moteTex, size: 0.11, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  const tmp = new THREE.Vector3();
  return {
    group,
    update(_renderer, dt, t, players) {
      const movers = [];
      if (players) {
        for (const p of players) {
          if (p.moving && !p.locked && (!p.found || p.role === "seeker")) movers.push(p.pos);
        }
      }
      for (const b of birds) {
        let scared = false;
        for (const mp of movers) {
          const dx = b.pos.x - mp.x, dy = b.pos.y - (mp.y + 1), dz = b.pos.z - mp.z;
          if (dx * dx + dy * dy + dz * dz < 5.2 * 5.2) { scared = true; tmp.set(dx, dy + 1.8, dz).normalize(); break; }
        }
        if (scared) {
          if (b.timer <= 0) b.vel.copy(tmp).multiplyScalar(5.4);
          b.timer = 4.5;
        }
        if (b.timer > 0) {
          b.timer -= dt;
          const ang = t * 1.3 + b.idx * 0.85;
          const tx = b.timer > 1.8 ? Math.cos(ang) * 3.6 : b.home.x;
          const ty = b.timer > 1.8 ? 7.6 + Math.sin(ang * 1.7) * 1.0 : b.home.y;
          const tz = b.timer > 1.8 ? Math.max(-10, Math.min(12, b.home.z)) + Math.sin(ang) * 4.2 : b.home.z;
          tmp.set(tx - b.pos.x, ty - b.pos.y, tz - b.pos.z);
          const d = tmp.length();
          if (d > 0.01) tmp.multiplyScalar(Math.min(d * 2.2, 6.0) / d);
          b.vel.lerp(tmp, Math.min(1, dt * 3.2));
          b.pos.addScaledVector(b.vel, dt);
          b.phase += dt * 22;
          const fl = Math.sin(b.phase) * 0.7;
          b.wL.rotation.z = fl; b.wR.rotation.z = -fl;
          if (Math.hypot(b.vel.x, b.vel.z) > 0.1) b.g.rotation.y = Math.atan2(b.vel.x, b.vel.z);
          if (b.timer <= 0.05 && b.pos.distanceTo(b.home) < 0.6) { b.pos.copy(b.home); b.vel.set(0, 0, 0); b.timer = 0; }
        } else {
          b.pos.lerp(b.home, Math.min(1, dt * 8));
          b.wL.rotation.z = 0.15; b.wR.rotation.z = -0.15;
        }
        b.g.position.copy(b.pos);
      }
      const arr = moteGeo.attributes.position.array;
      for (let i = 0; i < MOTE_COUNT; i++) {
        arr[i * 3 + 0] += Math.sin(t * 0.6 + i) * dt * 0.18;
        arr[i * 3 + 1] += Math.cos(t * 0.45 + i * 1.3) * dt * 0.10;
        arr[i * 3 + 2] -= dt * 0.30;
        if (arr[i * 3 + 2] < -13.5) arr[i * 3 + 2] = 15.0;
      }
      moteGeo.attributes.position.needsUpdate = true;
    },
    qaState() {
      const flying = birds.filter((b) => b.timer > 0).length;
      return { total: birds.length, flying, perched: birds.length - flying, motes: MOTE_COUNT };
    },
    dispose() { scene.remove(group); moteGeo.dispose(); moteMat.dispose(); }
  };
}
