// Park Havoc 3D v2.1.0 — Map-Aware Tiered HD/STD Asset Loader (Shipyard + Park + Rigged Soldiers + VFX Flipbooks)
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { MeshoptDecoder } from "./vendor/meshopt_decoder.module.js";

export const SHARED_MODEL_KEYS = [
  "fp_plasma_blaster",
  "fp_sniper_rifle",
  "fp_heavy_cannon",
  "fp_gloved_hands",
  "fighter_exosuit",
  "titan_mech",
  "fighter_jet",
  "soldier_ranger",
  "soldier_specops",
  "soldier_recon",
];

export const PARK_MODEL_KEYS = [
  "prop_fountain",
  "prop_gazebo",
  "prop_bench",
  "prop_lamppost",
  "prop_trashcan",
  "tree_broadleaf",
  "tree_spreading",
  "tree_jacaranda",
  "shrub_bush",
];

export const SHIPYARD_MODEL_KEYS = [
  "ship_container_red",
  "ship_container_blue",
  "ship_forklift",
  "ship_barrel_cluster",
  "ship_bollard",
  "ship_generator",
  "ship_crane_cab",
  "ship_radar_mast",
];

export const VFX_TEX_KEYS = [
  "explosion_fireball",
  "smoke_puff",
  "fire_loop",
  "scorch_decal",
  "muzzle_flash_front",
  "sparks",
];

export const MODEL_KEYS = [...SHARED_MODEL_KEYS, ...PARK_MODEL_KEYS];
export const TERRAIN_TEX_SETS = ["cobblestone", "grass", "dirt", "stone", "wood"];
export const SHIPYARD_TEX_SETS = ["dock_concrete", "ship_steel", "corrugated_metal", "warehouse_wall", "deck_plate"];

export class AssetManager3D {
  constructor(renderer, tier = "ultra") {
    this.renderer = renderer;
    this.tier = tier === "std" ? "std" : "ultra";
    this.models = new Map();
    this.animations = new Map();
    this.textures = {};
    this.vfxTex = {};
    this.envMap = null;
    this.bgTex = null;
    this.parkEnvMap = null;
    this.parkBgTex = null;
    this.shipyardEnvMap = null;
    this.shipyardBgTex = null;
    this.lightmap = null;
    this.aoMap = null;
    this.shipyardLightmap = null;
    this.shipyardAo = null;
    this.leafAnchors = {};
    this.leafMaps = {};
    this.cityTex = {};
    this.bytesLoaded = 0;
    this._loadedMaps = new Set();
    this._sharedLoaded = false;

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this.texLoader = new THREE.TextureLoader();
    this.hdrLoader = new HDRLoader();
  }

  cloneModel(key, { cloneMaterials = false } = {}) {
    const src = this.models.get(key);
    if (!src) return null;
    let hasSkinned = false;
    src.traverse((o) => { if (o.isSkinnedMesh) hasSkinned = true; });
    const clone = hasSkinned ? SkeletonUtils.clone(src) : src.clone(true);
    if (cloneMaterials) {
      clone.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      });
    }
    return clone;
  }

  getAnimations(key) {
    return this.animations.get(key) || [];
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
    if (this.models.has(key)) return this.models.get(key);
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
              m.envMapIntensity = this.tier === "ultra" ? 1.18 : 0.85;
              if (m.map) m.map.anisotropy = this.tier === "ultra" ? 8 : 2;
              if (m.normalMap) m.normalMap.anisotropy = this.tier === "ultra" ? 4 : 1;
              if (typeof m.roughness === "number") {
                m.roughness = Math.max(0.16, Math.min(0.95, m.roughness));
              }
              m.needsUpdate = true;
            }
          });
          this.models.set(key, root);
          if (gltf.animations && gltf.animations.length) {
            this.animations.set(key, gltf.animations);
          }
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

  async _loadHdr(url) {
    return new Promise((resolve) => {
      this.hdrLoader.load(
        url,
        (tex) => {
          tex.mapping = THREE.EquirectangularReflectionMapping;
          const pmrem = new THREE.PMREMGenerator(this.renderer);
          pmrem.compileEquirectangularShader();
          const envMap = pmrem.fromEquirectangular(tex).texture;
          pmrem.dispose();
          resolve({ envMap, bgTex: tex });
        },
        undefined,
        () => resolve({ envMap: null, bgTex: null })
      );
    });
  }

  async loadAll(onProgress = () => {}, mapId = "shipyard") {
    return this.ensureMapAssets(mapId, onProgress);
  }

  async ensureMapAssets(mapId = "shipyard", onProgress = () => {}) {
    const isShip = mapId === "shipyard";
    const isHd = this.tier === "ultra";
    const mDir = isHd ? "./assets/models_hd" : "./assets/models_std";
    const tDir = isHd ? "./assets/textures_hd" : "./assets/textures_std";
    const vDir = isHd ? "./assets/vfx_hd" : "./assets/vfx_std";

    const modelsToLoad = [];
    if (!this._sharedLoaded) modelsToLoad.push(...SHARED_MODEL_KEYS);
    if (!this._loadedMaps.has(mapId)) {
      modelsToLoad.push(...(isShip ? SHIPYARD_MODEL_KEYS : PARK_MODEL_KEYS));
    }
    const vfxToLoad = this._sharedLoaded ? [] : VFX_TEX_KEYS;
    const texSets = this._loadedMaps.has(mapId) ? [] : (isShip ? SHIPYARD_TEX_SETS : TERRAIN_TEX_SETS);
    const needEnv = !this._loadedMaps.has(mapId);

    const totalItems = Math.max(1, modelsToLoad.length + vfxToLoad.length + texSets.length * 3 + (needEnv ? 3 : 0));
    let done = 0;
    const tick = (label) => {
      done++;
      onProgress({ done, total: totalItems, pct: Math.min(100, Math.round((done / totalItems) * 100)), label });
    };

    const promises = [];

    for (const vk of vfxToLoad) {
      promises.push(this._loadTex(vDir + "/" + vk + ".webp", { isColor: true, wrap: false }).then((t) => {
        if (t) this.vfxTex[vk] = t;
        tick("vfx " + vk);
      }));
    }

    if (needEnv) {
      if (isShip) {
        const hdrUrl = isHd ? "./assets/env/shipyard_dusk_2k.hdr" : "./assets/env/shipyard_dusk_1k.hdr";
        promises.push(this._loadHdr(hdrUrl).then(({ envMap, bgTex }) => {
          this.shipyardEnvMap = envMap;
          this.shipyardBgTex = bgTex;
          this.envMap = envMap;
          this.bgTex = bgTex;
          tick("Shipyard Dusk HDRI");
        }));
        const lmSuf = isHd ? "" : "_std";
        promises.push(
          this._loadTex("./assets/lightmaps/shipyard_lightmap" + lmSuf + ".webp", { isColor: true, wrap: false }).then((t) => {
            this.shipyardLightmap = t;
            tick("Shipyard Baked GI");
          }),
          this._loadTex("./assets/lightmaps/shipyard_ao" + lmSuf + ".webp", { isColor: false, wrap: false }).then((t) => {
            this.shipyardAo = t;
            tick("Shipyard Baked AO");
          })
        );
      } else {
        const hdrUrl = isHd ? "./assets/env/park_golden_2k.hdr" : "./assets/env/park_golden_1k.hdr";
        promises.push(this._loadHdr(hdrUrl).then(({ envMap, bgTex }) => {
          this.parkEnvMap = envMap;
          this.parkBgTex = bgTex;
          this.envMap = envMap;
          this.bgTex = bgTex;
          tick("Golden-Hour HDRI Sky");
        }));
        const lmSuffix = isHd ? "hd" : "std";
        promises.push(
          this._loadTex("./assets/lightmaps/park_lightmap_" + lmSuffix + ".webp", { isColor: true, wrap: false }).then((t) => {
            this.lightmap = t;
            tick("Baked GI Lightmap");
          }),
          this._loadTex("./assets/lightmaps/park_ao_" + lmSuffix + ".webp", { isColor: false, wrap: false }).then((t) => {
            this.aoMap = t;
            tick("Baked AO Map");
          })
        );
        promises.push(Promise.all([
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
        ]));
      }
    } else {
      this.envMap = isShip ? this.shipyardEnvMap : this.parkEnvMap;
      this.bgTex = isShip ? this.shipyardBgTex : this.parkBgTex;
    }

    for (const setName of texSets) {
      this.textures[setName] = {};
      promises.push(
        this._loadTex(tDir + "/" + setName + "_diff.webp", { isColor: true }).then((t) => { this.textures[setName].diff = t; tick(setName + " albedo"); }),
        this._loadTex(tDir + "/" + setName + "_nor_gl.webp", { isColor: false }).then((t) => { this.textures[setName].normal = t; tick(setName + " normal"); }),
        this._loadTex(tDir + "/" + setName + "_rough.webp", { isColor: false }).then((t) => { this.textures[setName].rough = t; tick(setName + " roughness"); })
      );
    }

    const modelBatch = async () => {
      for (let i = 0; i < modelsToLoad.length; i += 4) {
        const chunk = modelsToLoad.slice(i, i + 4);
        await Promise.all(chunk.map((k) => this._loadGlb(k, mDir + "/" + k + ".glb").then(() => tick(k.replace(/_/g, " ")))));
      }
    };

    await Promise.all([...promises, modelBatch()]);
    this._sharedLoaded = true;
    this._loadedMaps.add(mapId);
    onProgress({ done: totalItems, total: totalItems, pct: 100, label: "Ready" });
  }
}
