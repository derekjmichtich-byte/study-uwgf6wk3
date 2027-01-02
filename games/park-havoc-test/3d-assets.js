// Park Havoc 3D v2.0.0 — Tiered HD/STD Asset Loader (Meshy PBR GLBs + Poly Haven CC0 Textures & HDRI + Baked Lightmaps)
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { MeshoptDecoder } from "./vendor/meshopt_decoder.module.js";

export const MODEL_KEYS = [
  "fp_plasma_blaster",
  "fp_sniper_rifle",
  "fp_heavy_cannon",
  "fp_gloved_hands",
  "fighter_exosuit",
  "titan_mech",
  "fighter_jet",
  "prop_fountain",
  "prop_gazebo",
  "prop_bench",
  "prop_lamppost",
  "prop_trashcan",
  // v2.0.2: prop_oak_tree (288k triangles, ~4.5 MB HD) is no longer placed in the arena, so it is not preloaded.
  "tree_broadleaf",
  "tree_spreading",
  "tree_jacaranda",
  "shrub_bush",
];

export const TERRAIN_TEX_SETS = ["cobblestone", "grass", "dirt", "stone", "wood"];

export class AssetManager3D {
  constructor(renderer, tier = "ultra") {
    this.renderer = renderer;
    this.tier = tier === "std" ? "std" : "ultra";
    this.models = new Map();
    this.textures = {};
    this.envMap = null;
    this.bgTex = null;
    this.lightmap = null;
    this.leafAnchors = {};
    this.leafMaps = {};
    this.cityTex = {};
    this.aoMap = null;
    this.bytesLoaded = 0;

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this.texLoader = new THREE.TextureLoader();
    this.hdrLoader = new HDRLoader();
  }

  _configureTex(tex, { isColor = false, repeat = 1, wrap = true } = {}) {
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (repeat !== 1) tex.repeat.set(repeat, repeat);
    tex.anisotropy = this.tier === "ultra" ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy()) : 2;
    tex.needsUpdate = true;
    return tex;
  }

  async _loadTex(url, opts = {}) {
    return new Promise((resolve) => {
      this.texLoader.load(
        url,
        (tex) => resolve(this._configureTex(tex, opts)),
        undefined,
        () => resolve(null)
      );
    });
  }

  async _loadGlb(key, url) {
    return new Promise((resolve) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          const root = gltf.scene;
          root.traverse((obj) => {
            if (!obj.isMesh) return;
            obj.castShadow = true;
            obj.receiveShadow = true;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (!m) continue;
              m.envMapIntensity = this.tier === "ultra" ? 1.15 : 0.85;
              if (m.map) m.map.anisotropy = this.tier === "ultra" ? 8 : 2;
              if (m.normalMap) m.normalMap.anisotropy = this.tier === "ultra" ? 4 : 1;
              // Keep realistic roughness range so PBR surfaces catch golden-hour speculars
              if (typeof m.roughness === "number") {
                m.roughness = Math.max(0.18, Math.min(0.95, m.roughness));
              }
              m.needsUpdate = true;
            }
          });
          this.models.set(key, root);
          resolve(root);
        },
        undefined,
        (err) => {
          console.warn("[Assets] Failed GLB:", key, err?.message || err);
          resolve(null);
        }
      );
    });
  }

  async loadAll(onProgress = () => {}) {
    const isHd = this.tier === "ultra";
    const mDir = isHd ? "./assets/models_hd" : "./assets/models_std";
    const tDir = isHd ? "./assets/textures_hd" : "./assets/textures_std";
    const hdrUrl = isHd ? "./assets/env/park_golden_2k.hdr" : "./assets/env/park_golden_1k.hdr";
    const lmSuffix = isHd ? "hd" : "std";

    const totalItems = MODEL_KEYS.length + TERRAIN_TEX_SETS.length * 3 + 3;
    let done = 0;
    const tick = (label) => {
      done++;
      onProgress({ done, total: totalItems, pct: Math.min(100, Math.round((done / totalItems) * 100)), label });
    };

    // 1. HDRI sky & PMREM environment
    const hdrPromise = new Promise((resolve) => {
      this.hdrLoader.load(
        hdrUrl,
        (tex) => {
          tex.mapping = THREE.EquirectangularReflectionMapping;
          const pmrem = new THREE.PMREMGenerator(this.renderer);
          pmrem.compileEquirectangularShader();
          this.envMap = pmrem.fromEquirectangular(tex).texture;
          this.bgTex = tex;
          pmrem.dispose();
          tick("Golden-Hour HDRI Sky");
          resolve();
        },
        undefined,
        () => {
          tick("Sky fallback");
          resolve();
        }
      );
    });

    // 2. Baked park lightmap + AO
    const lmPromise = Promise.all([
      this._loadTex(`./assets/lightmaps/park_lightmap_${lmSuffix}.webp`, { isColor: true, wrap: false }).then((t) => {
        this.lightmap = t;
        tick("Baked GI Lightmap");
      }),
      this._loadTex(`./assets/lightmaps/park_ao_${lmSuffix}.webp`, { isColor: false, wrap: false }).then((t) => {
        this.aoMap = t;
        tick("Baked AO Map");
      }),
    ]);

    // 3. Poly Haven CC0 terrain PBR textures
    const texPromises = [];
    for (const setName of TERRAIN_TEX_SETS) {
      this.textures[setName] = {};
      texPromises.push(
        this._loadTex(`${tDir}/${setName}_diff.webp`, { isColor: true }).then((t) => {
          this.textures[setName].diff = t;
          tick(`${setName} albedo`);
        }),
        this._loadTex(`${tDir}/${setName}_nor_gl.webp`, { isColor: false }).then((t) => {
          this.textures[setName].normal = t;
          tick(`${setName} normal`);
        }),
        this._loadTex(`${tDir}/${setName}_rough.webp`, { isColor: false }).then((t) => {
          this.textures[setName].rough = t;
          tick(`${setName} roughness`);
        })
      );
    }

    // 4. Load Meshy 2K PBR GLBs in small batches of 4 for smooth progress & browser throughput
    const modelBatch = async () => {
      for (let i = 0; i < MODEL_KEYS.length; i += 4) {
        const chunk = MODEL_KEYS.slice(i, i + 4);
        await Promise.all(
          chunk.map((k) =>
            this._loadGlb(k, `${mDir}/${k}.glb`).then(() => tick(k.replace(/_/g, " ")))
          )
        );
      }
    };


    // Realistic foliage anchors + alpha leaf cards, and downtown facade textures
    const foliagePromise = Promise.all([
      ...["tree_broadleaf", "tree_spreading", "tree_jacaranda"].map(async (k) => {
        try {
          const res = await fetch("./assets/foliage/" + k + "_anchors.json");
          this.leafAnchors[k] = res.ok ? await res.json() : [];
        } catch {
          this.leafAnchors[k] = [];
        }
      }),
      ...[
        ["tree_broadleaf", "leaf_jacaranda"],
        ["tree_spreading", "leaf_jacaranda"],
        ["tree_jacaranda", "leaf_jacaranda"],
      ].map(([k, file]) =>
        this._loadTex("./assets/foliage/" + file + ".webp", { isColor: true, wrap: false }).then((t) => {
          this.leafMaps[k] = t;
        })
      ),
      ...["brick_brown", "brick_red", "brick_church", "brick_tan", "asphalt", "sidewalk", "roof", "brick_brown_n", "asphalt_n"].map((name) =>
        this._loadTex("./assets/city/" + name + ".webp", { isColor: !name.endsWith("_n") }).then((t) => {
          this.cityTex[name] = t;
        })
      ),
    ]);

    await Promise.all([hdrPromise, lmPromise, Promise.all(texPromises), modelBatch(), foliagePromise]);

    return this;
  }

  cloneModel(key, { cloneMaterials = false } = {}) {
    const src = this.models.get(key);
    if (!src) return null;
    const copy = src.clone(true);
    if (cloneMaterials) {
      copy.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        o.material = Array.isArray(o.material)
          ? o.material.map((m) => m.clone())
          : o.material.clone();
      });
    }
    return copy;
  }
}
