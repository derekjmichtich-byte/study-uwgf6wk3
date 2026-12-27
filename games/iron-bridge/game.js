import * as THREE from "./vendor/three.module.min.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { RGBELoader } from "./vendor/RGBELoader.js";
import { LEVELS, WEAPONS, createEndlessLevel } from "./levels.js";
import { sound } from "./audio.js";

const BRIDGE_WIDTH = 13.6;
const BRIDGE_HALF = BRIDGE_WIDTH * 0.5;
const PLAY_HALF = 5.4;
const MAX_BLUE_INSTANCES = 450;
const MAX_RED_INSTANCES = 650;
const MAX_BOLTS = 280;
const MAX_PARTICLES = 360;

// Dynamic high-contrast canvas texture for math gates & HP badges
function makeGateCanvasTexture(label, sublabel, theme) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext("2d");

  const palettes = {
    blue:   { bg1: "rgba(15, 52, 138, 0.88)", bg2: "rgba(37, 99, 235, 0.72)", border: "#60a5fa", glow: "#93c5fd", text: "#ffffff" },
    gold:   { bg1: "rgba(120, 53, 15, 0.90)", bg2: "rgba(217, 119, 6, 0.80)", border: "#fde047", glow: "#fef08a", text: "#fffbeb" },
    red:    { bg1: "rgba(127, 29, 29, 0.90)", bg2: "rgba(220, 38, 38, 0.76)", border: "#f87171", glow: "#fca5a5", text: "#ffffff" },
    purple: { bg1: "rgba(88, 28, 135, 0.92)", bg2: "rgba(147, 51, 234, 0.78)", border: "#e879f9", glow: "#f5d0fe", text: "#ffffff" },
  };
  const p = palettes[theme] || palettes.blue;

  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  grad.addColorStop(0, p.bg1);
  grad.addColorStop(1, p.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(8, 8, 240, 176);

  // Outer glowing border
  ctx.strokeStyle = p.border;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 172);

  // Inner accent line
  ctx.strokeStyle = p.glow;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(20, 20, 216, 152);

  // Label
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.75)";
  ctx.shadowBlur = 10;
  ctx.fillStyle = p.text;
  const fontSize = label.length > 5 ? 46 : (label.length > 3 ? 64 : 82);
  ctx.font = `900 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.fillText(label, 128, sublabel ? 86 : 100);

  if (sublabel) {
    ctx.shadowBlur = 6;
    ctx.font = "800 26px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.fillStyle = p.glow;
    ctx.fillText(sublabel, 128, 146);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBadgeSprite(text, bgColor = "#1e293b", borderColor = "#f59e0b") {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext("2d");

  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 68, 16);
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 36px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 42);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.8, 0.88, 1);
  sp.renderOrder = 20;
  sp.userData = { canvas: c, ctx, tex, bgColor, borderColor };
  return sp;
}

function updateBadgeSprite(sp, text) {
  const { canvas, ctx, tex, bgColor, borderColor } = sp.userData;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 68, 16);
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 36px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 42);
  tex.needsUpdate = true;
}

export class IronBridgeGame {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;

    // Graphics mode: desktop >= 900px defaults to ULTRA, mobile < 900px defaults to STD
    const savedGfx = localStorage.getItem("ironBridge_gfxMode");
    this.gfxMode = savedGfx === "ULTRA" || savedGfx === "STD"
      ? savedGfx
      : (window.innerWidth >= 900 ? "ULTRA" : "STD");

    // Camera zoom persisted in localStorage (0.75 = closer, 1.0 = default mockup framing, 1.45 = wider)
    const savedZoom = parseFloat(localStorage.getItem("ironBridge_zoom"));
    this.zoom = Number.isFinite(savedZoom) ? Math.min(1.45, Math.max(0.75, savedZoom)) : 1.0;

    // Progress (stars per level 1..15)
    try {
      this.stars = JSON.parse(localStorage.getItem("ironBridge_stars") || "{}");
    } catch {
      this.stars = {};
    }
    this.bestEndlessWave = parseInt(localStorage.getItem("ironBridge_endlessBest") || "0", 10) || 0;

    // Asset state
    this.hdriLoaded = false;
    this.assetsReady = false;
    this.textures = {};
    this.models = {};

    // Game state
    this.state = "loading"; // loading | overview | playing | victory | defeat
    this.currentLevelIndex = 0; // 0..14
    this.isEndless = false;
    this.endlessWave = 1;
    this.levelData = LEVELS[0];

    this.squadCount = 6;
    this.maxSquadThisRun = 6;
    this.killsThisRun = 0;
    this.gatesCrossedThisRun = 0;
    this.weaponId = 0;

    this.playerX = 0;
    this.targetX = 0;
    this.playerZ = 0;
    this.fireTimer = 0;
    this.time = 0;
    this.shakeTime = 0;
    this.shakeMag = 0;

    // Dynamic world entities
    this.levelGroup = new THREE.Group();
    this.gates = [];
    this.barricades = [];
    this.barrels = [];
    this.enemies = []; // individual enemy slots rendered via redInstanced
    this.boss = null;
    this.extraBosses = [];
    this.bolts = [];
    this.particles = [];
    this.flyingKnights = [];
    this.slamFx = [];
    this.floatTexts = [];

    // Input state
    this.keys = { left: false, right: false };
    this.pointerActive = false;
    this.pointerLastX = 0;

    // Scratch math objects
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();

    this._initRenderer();
    this._initScene();
    this._initPostProcessing();
    this._bindInputs();

    // Load assets then initialize Level 1 overview
    this._loadAssets().then(() => {
      this.assetsReady = true;
      this._initPools();
      this.loadLevel(1, { showOverview: true });
      this._loop();
    }).catch((err) => {
      console.error("Iron Bridge asset load error:", err);
      this.ui.showToast("Asset load warning — using fallback materials");
      this.assetsReady = true;
      this._initPools();
      this.loadLevel(1, { showOverview: true });
      this._loop();
    });
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    const maxDpr = this.gfxMode === "ULTRA" ? 1.75 : 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8bc6f2);
    this.scene.fog = new THREE.FogExp2(0xbadcf5, 0.0042);

    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.5, 420);
    this.camera.position.set(0, 15.5, 16.5);
    this.camera.lookAt(0, 1.5, -18);

    // Warm sunlit directional light (crisp shadows across stone bridge)
    this.sun = new THREE.DirectionalLight(0xfff2d6, 3.1);
    this.sun.position.set(28, 46, 22);
    this.sun.castShadow = true;
    const shadowRes = this.gfxMode === "ULTRA" ? 2048 : 1024;
    this.sun.shadow.mapSize.set(shadowRes, shadowRes);
    this.sun.shadow.camera.near = 5;
    this.sun.shadow.camera.far = 160;
    this.sun.shadow.camera.left = -28;
    this.sun.shadow.camera.right = 28;
    this.sun.shadow.camera.top = 38;
    this.sun.shadow.camera.bottom = -38;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // Sky / river gorge bounce hemisphere light
    this.hemi = new THREE.HemisphereLight(0x9fd2ff, 0x6c7a5c, 0.95);
    this.scene.add(this.hemi);

    // Subtle rim fill light for armor sheen
    this.rimLight = new THREE.DirectionalLight(0xc7e6ff, 0.75);
    this.rimLight.position.set(-24, 18, -28);
    this.scene.add(this.rimLight);

    this.scene.add(this.levelGroup);
  }

  _initPostProcessing() {
    // Self-contained GLSL Selective Bloom + ACES Filmic + sRGB gamma encode (ULTRA only)
    this.post = null;
    try {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const rw = Math.max(1, Math.floor(w * dpr));
      const rh = Math.max(1, Math.floor(h * dpr));
      const bw = Math.max(1, Math.floor(rw * 0.5));
      const bh = Math.max(1, Math.floor(rh * 0.5));

      const rtType = this.renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
      const rtOpts = {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: rtType,
      };
      const sceneRT = new THREE.WebGLRenderTarget(rw, rh, { ...rtOpts, depthBuffer: true });
      const bloomRT1 = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });
      const bloomRT2 = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });

      const quadGeo = new THREE.PlaneGeometry(2, 2);
      const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const baseVS = `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `;

      const brightMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tDiffuse: { value: sceneRT.texture },
          uThreshold: { value: 1.35 },
        },
        vertexShader: baseVS,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform float uThreshold;
          varying vec2 vUv;
          void main() {
            vec4 c = texture2D(tDiffuse, vUv);
            float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
            float soft = smoothstep(uThreshold, uThreshold + 0.16, luma);
            float peak = max(c.r, max(c.g, c.b));
            float sat = peak - min(c.r, min(c.g, c.b));
            float satGlow = smoothstep(1.32, 1.9, peak) * smoothstep(0.28, 0.68, sat) * 0.7;
            float w = clamp(max(soft, satGlow), 0.0, 1.0);
            gl_FragColor = vec4(c.rgb * w, 1.0);
          }
        `,
      });

      const blurFS = `
        uniform sampler2D tDiffuse;
        uniform vec2 uStep;
        varying vec2 vUv;
        void main() {
          vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
          sum += texture2D(tDiffuse, vUv + uStep * 1.384615).rgb * 0.316216;
          sum += texture2D(tDiffuse, vUv - uStep * 1.384615).rgb * 0.316216;
          sum += texture2D(tDiffuse, vUv + uStep * 3.230769).rgb * 0.070270;
          sum += texture2D(tDiffuse, vUv - uStep * 3.230769).rgb * 0.070270;
          gl_FragColor = vec4(sum, 1.0);
        }
      `;

      const blurHMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { tDiffuse: { value: bloomRT1.texture }, uStep: { value: new THREE.Vector2(1.4 / bw, 0) } },
        vertexShader: baseVS,
        fragmentShader: blurFS,
      });

      const blurVMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { tDiffuse: { value: bloomRT2.texture }, uStep: { value: new THREE.Vector2(0, 1.4 / bh) } },
        vertexShader: baseVS,
        fragmentShader: blurFS,
      });

      const compositeMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tScene: { value: sceneRT.texture },
          tBloom: { value: bloomRT1.texture },
          uBloomStrength: { value: 0.36 },
          uExposure: { value: 1.08 },
        },
        vertexShader: baseVS,
        fragmentShader: `
          uniform sampler2D tScene;
          uniform sampler2D tBloom;
          uniform float uBloomStrength;
          uniform float uExposure;
          varying vec2 vUv;
          void main() {
            vec3 base = texture2D(tScene, vUv).rgb;
            vec3 bloom = texture2D(tBloom, vUv).rgb;
            vec3 col = (base + bloom * uBloomStrength) * uExposure;
            vec2 d = vUv - 0.5;
            float vig = 1.0 - dot(d, d) * 0.16;
            col *= clamp(vig, 0.85, 1.0);
            // ACES Filmic + proper linear-to-sRGB gamma encode
            col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
            col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });

      const quad = new THREE.Mesh(quadGeo, brightMat);
      const quadScene = new THREE.Scene();
      quadScene.add(quad);

      this.post = { sceneRT, bloomRT1, bloomRT2, quadCam, quadScene, quad, brightMat, blurHMat, blurVMat, compositeMat };
    } catch (e) {
      console.warn("Post-processing init skipped:", e);
      this.post = null;
    }
  }

  _resizePost() {
    if (!this.post) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.gfxMode === "ULTRA" ? 1.75 : 1.25);
    const rw = Math.max(1, Math.floor(w * dpr));
    const rh = Math.max(1, Math.floor(h * dpr));
    const bw = Math.max(1, Math.floor(rw * 0.5));
    const bh = Math.max(1, Math.floor(rh * 0.5));
    this.post.sceneRT.setSize(rw, rh);
    this.post.bloomRT1.setSize(bw, bh);
    this.post.bloomRT2.setSize(bw, bh);
    this.post.blurHMat.uniforms.uStep.value.set(1.4 / bw, 0);
    this.post.blurVMat.uniforms.uStep.value.set(0, 1.4 / bh);
  }

  async _loadAssets() {
    const texLoader = new THREE.TextureLoader();
    const gltfLoader = new GLTFLoader();
    const rgbeLoader = new RGBELoader();

    const loadTex = (url, isColor, repeatX = 1, repeatY = 1) =>
      new Promise((resolve) => {
        texLoader.load(
          url,
          (t) => {
            t.wrapS = THREE.RepeatWrapping;
            t.wrapT = THREE.RepeatWrapping;
            t.repeat.set(repeatX, repeatY);
            t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
            if (isColor) t.colorSpace = THREE.SRGBColorSpace;
            resolve(t);
          },
          undefined,
          () => resolve(null)
        );
      });

    const loadGLB = (url) =>
      new Promise((resolve) => {
        gltfLoader.load(url, (gltf) => resolve(gltf.scene), undefined, () => resolve(null));
      });

    const loadHDR = (url) =>
      new Promise((resolve) => {
        rgbeLoader.load(
          url,
          (hdrTex) => {
            hdrTex.mapping = THREE.EquirectangularReflectionMapping;
            const pmrem = new THREE.PMREMGenerator(this.renderer);
            pmrem.compileEquirectangularShader();
            const envRT = pmrem.fromEquirectangular(hdrTex);
            this.scene.environment = envRT.texture;
            this.scene.background = hdrTex;
            this.scene.backgroundBlurriness = 0.03;
            this.scene.environmentIntensity = 0.95;
            pmrem.dispose();
            this.hdriLoaded = true;
            resolve(true);
          },
          undefined,
          () => resolve(false)
        );
      });

    const [
      hdrOk,
      paversDiff, paversNor, paversRough,
      castleDiff, castleNor, castleRough,
      cliffDiff, cliffNor, cliffRough,
      woodDiff, woodNor, woodRough,
      knightBlue, soldierRed, warlordBoss, barricadeWood, canyonCliff,
    ] = await Promise.all([
      loadHDR("./assets/hdri/daylight_sky_1k.hdr"),
      loadTex("./assets/textures/pavers_diff.jpg", true, 3, 42),
      loadTex("./assets/textures/pavers_nor.jpg", false, 3, 42),
      loadTex("./assets/textures/pavers_rough.jpg", false, 3, 42),
      loadTex("./assets/textures/castle_diff.jpg", true, 22, 1.4),
      loadTex("./assets/textures/castle_nor.jpg", false, 22, 1.4),
      loadTex("./assets/textures/castle_rough.jpg", false, 22, 1.4),
      loadTex("./assets/textures/cliff_diff.jpg", true, 3, 3),
      loadTex("./assets/textures/cliff_nor.jpg", false, 3, 3),
      loadTex("./assets/textures/cliff_rough.jpg", false, 3, 3),
      loadTex("./assets/textures/wood_diff.jpg", true, 2, 2),
      loadTex("./assets/textures/wood_nor.jpg", false, 2, 2),
      loadTex("./assets/textures/wood_rough.jpg", false, 2, 2),
      loadGLB("./assets/models/knight_blue.glb"),
      loadGLB("./assets/models/soldier_red.glb"),
      loadGLB("./assets/models/warlord_boss.glb"),
      loadGLB("./assets/models/barricade_wood.glb"),
      loadGLB("./assets/models/canyon_cliff.glb"),
    ]);

    this.textures = {
      paversDiff, paversNor, paversRough,
      castleDiff, castleNor, castleRough,
      cliffDiff, cliffNor, cliffRough,
      woodDiff, woodNor, woodRough,
    };
    this.models = {
      knightBlue, soldierRed, warlordBoss, barricadeWood, canyonCliff,
    };
  }

  _extractFirstMesh(sceneOrMesh, fallbackGeo, fallbackColor) {
    let found = null;
    if (sceneOrMesh) {
      sceneOrMesh.traverse((o) => {
        if (!found && o.isMesh) found = o;
      });
    }
    if (found) {
      const mat = found.material.clone();
      mat.vertexColors = !!found.geometry.attributes.color;
      mat.envMapIntensity = 1.25;
      return { geometry: found.geometry, material: mat };
    }
    return {
      geometry: fallbackGeo,
      material: new THREE.MeshStandardMaterial({ color: fallbackColor, metalness: 0.6, roughness: 0.3 }),
    };
  }

  _initPools() {
    // 1. Blue Squad InstancedMesh (up to 450 knights!)
    const blue = this._extractFirstMesh(
      this.models.knightBlue,
      new THREE.CapsuleGeometry(0.35, 1.0, 4, 8),
      0x2563eb
    );
    this.blueInstanced = new THREE.InstancedMesh(blue.geometry, blue.material, MAX_BLUE_INSTANCES);
    this.blueInstanced.castShadow = true;
    this.blueInstanced.receiveShadow = true;
    this.blueInstanced.frustumCulled = false;
    this.blueInstanced.count = 0;
    this.scene.add(this.blueInstanced);

    // Tumbling launched knights reuse the same blue knight mesh so they match the squad.
    this.flyInstanced = new THREE.InstancedMesh(blue.geometry, blue.material, 48);
    this.flyInstanced.castShadow = true;
    this.flyInstanced.frustumCulled = false;
    this.flyInstanced.count = 0;
    this.scene.add(this.flyInstanced);

    // 2. Red Horde InstancedMesh (up to 650 red soldiers!)
    const red = this._extractFirstMesh(
      this.models.soldierRed,
      new THREE.CapsuleGeometry(0.36, 1.0, 4, 8),
      0xdc2626
    );
    this.redInstanced = new THREE.InstancedMesh(red.geometry, red.material, MAX_RED_INSTANCES);
    this.redInstanced.castShadow = true;
    this.redInstanced.receiveShadow = true;
    this.redInstanced.frustumCulled = false;
    this.redInstanced.count = 0;
    this.scene.add(this.redInstanced);

    // 3. Glowing Projectiles (blazing golden arrow streaks / sapphire bolts / fireballs / ballista spears)
    const boltGeo = new THREE.CylinderGeometry(0.11, 0.04, 3.6, 6);
    boltGeo.rotateX(Math.PI / 2);
    this.boltMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.2, 2.25, 0.65), // HDR emissive > 1.35 so ULTRA bloom makes them blaze!
      toneMapped: false,
    });
    this.boltInstanced = new THREE.InstancedMesh(boltGeo, this.boltMat, MAX_BOLTS);
    this.boltInstanced.frustumCulled = false;
    this.boltInstanced.count = 0;
    this.scene.add(this.boltInstanced);

    // 4. 3D Splinters & Sparks InstancedMesh (barricade wood chunks + crimson hit bursts + gold sparks)
    const pGeo = new THREE.BoxGeometry(0.28, 0.14, 0.55);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.15,
    });
    this.particleInstanced = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleInstanced.frustumCulled = false;
    this.particleInstanced.count = 0;
    this.scene.add(this.particleInstanced);

    // Initialize persistent river gorge & animated water shader
    this._buildRiverGorge();
  }

  _buildRiverGorge() {
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup);

    // Sparkling animated river below the bridge (y = -11.5)
    this.waterUniforms = { uTime: { value: 0 } };
    const waterMat = new THREE.ShaderMaterial({
      uniforms: this.waterUniforms,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorld;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorld;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
        }
        void main() {
          vec2 p = vWorld.xz * 0.14;
          float n1 = noise(p + vec2(uTime * 0.75, uTime * 0.18));
          float n2 = noise(p * 2.3 - vec2(uTime * 1.15, -uTime * 0.35));
          float wave = n1 * 0.6 + n2 * 0.4;
          vec3 deep = vec3(0.11, 0.36, 0.56);
          vec3 shallow = vec3(0.22, 0.58, 0.76);
          vec3 col = mix(deep, shallow, smoothstep(0.25, 0.78, wave));
          // Sparkling rapids foam streaks
          float foam = smoothstep(0.70, 0.84, wave);
          col = mix(col, vec3(0.92, 0.97, 1.0), foam * 0.82);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const waterGeo = new THREE.PlaneGeometry(320, 480);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(0, -11.5, -120);
    this.envGroup.add(waterMesh);

    // Sculpted river gorge cliffs flanking left & right sides
    const cliffInfo = this._extractFirstMesh(
      this.models.canyonCliff,
      new THREE.ConeGeometry(16, 30, 8),
      0x7c7568
    );
    const useNor = this.gfxMode === "ULTRA";
    const cliffMat = new THREE.MeshStandardMaterial({
      color: 0xd6d3c9,
      vertexColors: !!cliffInfo.geometry.attributes.color,
      map: this.textures.cliffDiff || null,
      normalMap: useNor ? (this.textures.cliffNor || null) : null,
      roughnessMap: this.textures.cliffRough || null,
      roughness: 0.92,
      metalness: 0.04,
    });
    this.cliffMat = cliffMat;

    for (let z = 30; z >= -290; z -= 34) {
      for (const side of [-1, 1]) {
        const m = new THREE.Mesh(cliffInfo.geometry, cliffMat);
        const jitterX = (Math.sin(z * 0.37 + side) * 6);
        m.position.set(side * (34 + Math.abs(jitterX)), -2.5 + Math.cos(z * 0.2) * 3.5, z);
        m.scale.set(1.1 + (Math.abs(Math.sin(z)) * 0.45), 1.0 + Math.abs(Math.cos(z * 0.5)) * 0.55, 1.3);
        m.rotation.y = z * 0.7 + side;
        m.receiveShadow = true;
        this.envGroup.add(m);
      }
    }
  }

  _clearLevel() {
    while (this.levelGroup.children.length > 0) {
      const ch = this.levelGroup.children[0];
      this.levelGroup.remove(ch);
    }
    this.gates = [];
    this.barricades = [];
    this.barrels = [];
    this.enemies = [];
    this.boss = null;
    this.extraBosses = [];
    this.bolts = [];
    this.particles = [];
    this.flyingKnights = [];
    for (const fx of this.slamFx || []) {
      this.scene.remove(fx.group);
    }
    this.slamFx = [];
    this.floatTexts = [];
    this.ui.clearFloatTexts();
  }

  _buildBridgeForLevel(length) {
    const useNor = this.gfxMode === "ULTRA";
    const totalLen = length + 56;
    const centerZ = -(length - 28) * 0.5;

    // 1. Stone Bridge Deck (Poly Haven medieval_blocks_05 PBR pavers!)
    if (this.textures.paversDiff) this.textures.paversDiff.repeat.set(3.2, totalLen / 4.2);
    if (this.textures.paversNor) this.textures.paversNor.repeat.set(3.2, totalLen / 4.2);
    if (this.textures.paversRough) this.textures.paversRough.repeat.set(3.2, totalLen / 4.2);

    const deckMat = new THREE.MeshStandardMaterial({
      color: 0xe6e0d4,
      map: this.textures.paversDiff || null,
      normalMap: useNor ? (this.textures.paversNor || null) : null,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: this.textures.paversRough || null,
      roughness: 0.88,
      metalness: 0.05,
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_WIDTH, 1.8, totalLen), deckMat);
    deck.position.set(0, -0.9, centerZ);
    deck.receiveShadow = true;
    this.levelGroup.add(deck);

    // 2. Crenellated Medieval Castle Parapet Walls (Poly Haven castle_wall_varriation PBR)
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xd9d2c5,
      map: this.textures.castleDiff || null,
      normalMap: useNor ? (this.textures.castleNor || null) : null,
      roughnessMap: this.textures.castleRough || null,
      roughness: 0.9,
      metalness: 0.04,
    });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x4b7438, roughness: 0.95 });

    for (const side of [-1, 1]) {
      const wx = side * (BRIDGE_HALF + 0.55);
      // Continuous parapet base wall
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.2, totalLen), wallMat);
      wall.position.set(wx, 0.35, centerZ);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.levelGroup.add(wall);

      // Under-bridge stone support arches/buttresses descending into river
      for (let z = 10; z >= -length - 10; z -= 22) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(2.0, 14, 3.2), wallMat);
        pier.position.set(side * (BRIDGE_HALF - 0.1), -7.5, z);
        this.levelGroup.add(pier);
      }

      // Crenellated merlons along top of parapet
      const merlonGeo = new THREE.BoxGeometry(1.22, 0.85, 2.1);
      for (let z = 20; z >= -length + 8; z -= 4.2) {
        const merlon = new THREE.Mesh(merlonGeo, wallMat);
        merlon.position.set(wx, 1.82, z);
        merlon.castShadow = true;
        merlon.receiveShadow = true;
        this.levelGroup.add(merlon);
      }

      // Mossy stone accent strips along bridge edge
      const mossStrip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, totalLen), mossMat);
      mossStrip.position.set(side * (BRIDGE_HALF + 1.15), 0.95, centerZ);
      this.levelGroup.add(mossStrip);
    }

    // 3. Circular Stone Castle Citadel Bastion at far end (z = -length)
    const bastionZ = -length - 6;
    const bastion = new THREE.Mesh(new THREE.CylinderGeometry(13.2, 14.5, 16, 28), wallMat);
    bastion.position.set(0, -7.8, bastionZ);
    bastion.receiveShadow = true;
    this.levelGroup.add(bastion);

    // Citadel top floor
    const citadelFloor = new THREE.Mesh(new THREE.CylinderGeometry(12.6, 12.6, 0.4, 28), deckMat);
    citadelFloor.position.set(0, 0.05, bastionZ);
    citadelFloor.receiveShadow = true;
    this.levelGroup.add(citadelFloor);

    // Ring of crenellated battlements around the Citadel
    const crenelGeo = new THREE.BoxGeometry(2.1, 1.9, 1.3);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      // Leave bridge entrance opening facing +Z
      if (Math.sin(a) > 0.65 && Math.abs(Math.cos(a)) < 0.65) continue;
      const c = new THREE.Mesh(crenelGeo, wallMat);
      c.position.set(Math.cos(a) * 12.4, 1.1, bastionZ + Math.sin(a) * 12.4);
      c.rotation.y = -a + Math.PI / 2;
      c.castShadow = true;
      c.receiveShadow = true;
      this.levelGroup.add(c);
    }
  }

  _spawnGateMesh(x, z, width, height, label, sublabel, theme) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const tex = makeGateCanvasTexture(label, sublabel, theme);
    const paneMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), paneMat);
    pane.position.y = height * 0.5 + 0.35;
    group.add(pane);

    // Glowing HDR frame border so ULTRA bloom lights up the gate rim!
    const rimColors = {
      blue: new THREE.Color(0.55, 1.35, 2.65),
      gold: new THREE.Color(2.6, 1.85, 0.35),
      red: new THREE.Color(2.4, 0.45, 0.45),
      purple: new THREE.Color(1.9, 0.65, 2.6),
    };
    const rimMat = new THREE.MeshBasicMaterial({
      color: rimColors[theme] || rimColors.blue,
      toneMapped: false,
    });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.16, 0.18), rimMat);
    topBar.position.y = height + 0.38;
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.16, 0.18), rimMat);
    botBar.position.y = 0.32;
    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, height + 0.25, 0.22), rimMat);
    leftPost.position.set(-width * 0.5 - 0.06, height * 0.5 + 0.35, 0);
    const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, height + 0.25, 0.22), rimMat);
    rightPost.position.set(width * 0.5 + 0.06, height * 0.5 + 0.35, 0);
    group.add(topBar, botBar, leftPost, rightPost);

    this.levelGroup.add(group);
    return { group, pane, paneMat, rimMat, tex };
  }

  _gateThemeAndLabel(g) {
    if (g.kind === "weapon") {
      const w = WEAPONS[g.weaponId] || WEAPONS[1];
      return { theme: "purple", label: w.shortName, sub: `HP ${Math.ceil(g.hp)}` };
    }
    if (g.kind === "vault") {
      const locked = g.armored && g.hp > 0;
      const label = g.op === "x" ? `×${g.val}` : `+${g.val}`;
      const sub = locked ? `LOCK ${Math.ceil(g.hp)}` : (g.val >= g.maxVal ? "MAX!" : "SHOOT!");
      return { theme: "gold", label, sub };
    }
    if (g.op === "x") return { theme: "gold", label: `×${g.val}`, sub: "" };
    if (g.op === "/") return { theme: "red", label: `÷${g.val}`, sub: "" };
    const signed = g.op === "-" ? -g.val : g.val;
    if (signed < 0) return { theme: "red", label: `${signed}`, sub: g.shootable ? "SHOOT ▲" : "" };
    const theme = (g.gold || signed >= 50) ? "gold" : "blue";
    return { theme, label: `+${signed}`, sub: "" };
  }

  _refreshGateVisual(gate) {
    const { theme, label, sub } = this._gateThemeAndLabel(gate);
    const newTex = makeGateCanvasTexture(label, sub, theme);
    if (gate.vis.tex) gate.vis.tex.dispose();
    gate.vis.tex = newTex;
    gate.vis.paneMat.map = newTex;
    gate.vis.paneMat.needsUpdate = true;

    const rimColors = {
      blue: new THREE.Color(0.55, 1.35, 2.65),
      gold: new THREE.Color(2.6, 1.85, 0.35),
      red: new THREE.Color(2.4, 0.45, 0.45),
      purple: new THREE.Color(1.9, 0.65, 2.6),
    };
    gate.vis.rimMat.color.copy(rimColors[theme] || rimColors.blue);
  }

  _populateLevelEvents(level) {
    const useNor = this.gfxMode === "ULTRA";
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xd8b896,
      vertexColors: true,
      map: this.textures.woodDiff || null,
      normalMap: useNor ? (this.textures.woodNor || null) : null,
      roughnessMap: this.textures.woodRough || null,
      roughness: 0.85,
      metalness: 0.08,
    });
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x9a6035,
      map: this.textures.woodDiff || null,
      roughness: 0.8,
      metalness: 0.2,
    });

    const laneX = (lane) => (lane === "left" ? -3.15 : lane === "right" ? 3.15 : 0);

    for (const ev of level.events) {
      if (ev.type === "gatePair") {
        const pairId = Math.random().toString(36).slice(2);
        const defs = [
          { x: -3.25, def: ev.left },
          { x: 3.25, def: ev.right },
        ];
        for (const item of defs) {
          const gate = {
            kind: "math",
            pairId,
            x: item.x,
            z: ev.z,
            width: 5.5,
            height: 3.3,
            op: item.def.op,
            val: item.def.val,
            shootable: item.def.shootable,
            step: item.def.step || 1,
            maxVal: item.def.maxVal || 99,
            hitsPerStep: item.def.hitsPerStep || 3,
            gold: !!item.def.gold,
            hitAcc: 0,
            bounce: 0,
            triggered: false,
            baseX: item.x,
            moveAmp: ev.move ? ev.move.amp : 0,
            moveSpeed: ev.move ? ev.move.speed : 0,
            movePhase: ev.move ? (ev.move.phase || 0) : 0,
          };
          const { theme, label, sub } = this._gateThemeAndLabel(gate);
          gate.vis = this._spawnGateMesh(gate.x, gate.z, gate.width, gate.height, label, sub, theme);
          this.gates.push(gate);
        }
      } else if (ev.type === "vault") {
        const x = ev.side === "left" ? -5.35 : 5.35;
        const gate = {
          kind: "vault",
          pairId: null,
          x,
          z: ev.z,
          width: 3.0,
          height: 2.7,
          op: "+",
          val: ev.startVal || 10,
          shootable: true,
          step: ev.step || 4,
          maxVal: ev.maxVal || 99,
          hitsPerStep: 2,
          gold: true,
          hitAcc: 0,
          bounce: 0,
          triggered: false,
          armored: !!ev.armored,
          hp: ev.armored ? (ev.hp || 1600) : 0,
          maxHp: ev.armored ? (ev.hp || 1600) : 0,
          rewardOp: ev.rewardOp || "+",
          op: ev.rewardOp === "x" ? "x" : "+",
        };
        const { theme, label, sub } = this._gateThemeAndLabel(gate);
        gate.vis = this._spawnGateMesh(gate.x, gate.z, gate.width, gate.height, label, sub, theme);
        this.gates.push(gate);
      } else if (ev.type === "weaponGate") {
        const x = laneX(ev.lane);
        const gate = {
          kind: "weapon",
          pairId: null,
          x,
          z: ev.z,
          width: 5.4,
          height: 3.4,
          weaponId: ev.weaponId,
          hp: ev.hp,
          maxHp: ev.hp,
          shootable: true,
          bounce: 0,
          triggered: false,
        };
        const { theme, label, sub } = this._gateThemeAndLabel(gate);
        gate.vis = this._spawnGateMesh(gate.x, gate.z, gate.width, gate.height, label, sub, theme);
        this.gates.push(gate);
      } else if (ev.type === "barricade") {
        const x = laneX(ev.lane);
        const isWide = ev.lane === "wide";
        const width = isWide ? 11.4 : 5.6;
        const group = new THREE.Group();
        group.position.set(x, 0, ev.z);

        if (this.models.barricadeWood) {
          const clone = this.models.barricadeWood.clone(true);
          clone.traverse((o) => {
            if (o.isMesh) {
              o.material = woodMat;
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          if (isWide) clone.scale.set(2.05, 1.15, 1.15);
          group.add(clone);
        } else {
          const box = new THREE.Mesh(new THREE.BoxGeometry(width, 2.0, 1.2), woodMat);
          box.position.y = 1.0;
          group.add(box);
        }

        if (ev.armored) {
          const ironMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.82, roughness: 0.28 });
          const bandW = isWide ? 11.2 : 5.5;
          for (const y of [0.55, 1.15, 1.72]) {
            const band = new THREE.Mesh(new THREE.BoxGeometry(bandW, 0.16, 0.72), ironMat);
            band.position.set(0, y, 0.18);
            band.castShadow = true;
            group.add(band);
          }
          if (this.models.barricadeWood) {
            const rear = this.models.barricadeWood.clone(true);
            rear.traverse((o) => {
              if (o.isMesh) {
                o.material = woodMat;
                o.castShadow = true;
              }
            });
            rear.position.set(0, 0, -1.15);
            if (isWide) rear.scale.set(2.05, 1.05, 1.05);
            else rear.scale.set(1, 0.95, 0.95);
            group.add(rear);
          }
        }

        const badge = makeBadgeSprite(ev.armored ? `⛨ ${ev.hp}` : `🛡 ${ev.hp}`, ev.armored ? "#1e293b" : "#3b1f0e", ev.armored ? "#cbd5e1" : "#f59e0b");
        badge.position.set(0, 3.25, 0);
        group.add(badge);
        this.levelGroup.add(group);

        this.barricades.push({
          x,
          z: ev.z,
          width,
          hp: ev.hp,
          maxHp: ev.hp,
          group,
          badge,
          hitShake: 0,
          destroyed: false,
          armored: !!ev.armored,
        });
      } else if (ev.type === "barrel" || ev.type === "boulder") {
        const isBoulder = ev.type === "boulder";
        const x = laneX(ev.lane);
        const group = new THREE.Group();
        group.position.set(x, 1.05, ev.z);

        const cyl = isBoulder
          ? new THREE.Mesh(
              new THREE.IcosahedronGeometry(1.25, 1),
              new THREE.MeshStandardMaterial({
                color: 0x7c2d12,
                emissive: 0xff4d00,
                emissiveIntensity: 1.35,
                roughness: 0.72,
                metalness: 0.08,
                map: this.textures.cliffDiff || null,
              })
            )
          : new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 2.1, 14), barrelMat);
        if (!isBoulder) cyl.rotation.z = Math.PI / 2;
        cyl.castShadow = true;
        group.add(cyl);
        if (isBoulder) {
          const flame = new THREE.Mesh(
            new THREE.SphereGeometry(0.55, 8, 6),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.15, 0.25), toneMapped: false })
          );
          flame.position.set(0, 0.85, 0);
          group.add(flame);
        }

        // Iron spikes around barrel
        const spikeMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
        for (let i = 0; i < (isBoulder ? 0 : 6); i++) {
          const a = (i / 6) * Math.PI * 2;
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), spikeMat);
          sp.position.set(0, Math.cos(a) * 1.08, Math.sin(a) * 1.08);
          sp.rotation.x = a;
          group.add(sp);
        }
        const badge = makeBadgeSprite(isBoulder ? `🔥 ${ev.hp}` : `💥 ${ev.hp}`, "#450a0a", "#ef4444");
        badge.position.set(0, 2.1, 0);
        group.add(badge);
        this.levelGroup.add(group);

        this.barrels.push({
          x,
          z: ev.z,
          baseX: x,
          hp: ev.hp,
          speed: ev.speed || 8.0,
          drift: ev.drift || 0,
          group,
          cyl,
          badge,
          active: false,
          destroyed: false,
          boulder: isBoulder,
          phase: Math.random() * Math.PI * 2,
        });
      } else if (ev.type === "horde") {
        const cx = laneX(ev.lane);
        const spreadX = ev.lane === "center" ? 5.2 : 2.3;
        const count = Math.min(ev.count, 160);
        for (let i = 0; i < count; i++) {
          const row = Math.floor(i / 8);
          const col = (i % 8) - 3.5;
          const ex = Math.max(-PLAY_HALF, Math.min(PLAY_HALF, cx + (col / 3.5) * spreadX + (Math.random() - 0.5) * 0.6));
          const ez = ev.z - row * 0.95 + (Math.random() - 0.5) * 0.5;
          this.enemies.push({
            x: ex,
            z: ez,
            hp: ev.hp,
            maxHp: ev.hp,
            speed: ev.speed || 2.0,
            phase: Math.random() * Math.PI * 2,
            alive: true,
            armored: !!ev.armored,
          });
        }
      }
    }

    // Citadel Garrison Horde massed in front of Boss
    const citadelZ = -level.bridgeLength - 1.5;
    for (let i = 0; i < 64; i++) {
      const a = ((i % 16) / 15 - 0.5) * 2.2;
      const r = 3.2 + Math.floor(i / 16) * 1.45;
      this.enemies.push({
        x: Math.sin(a) * Math.min(6.2, r * 1.2),
        z: citadelZ + Math.cos(a) * 2.2 - Math.floor(i / 16) * 1.0,
        hp: Math.round(30 + level.id * 4),
        maxHp: Math.round(30 + level.id * 4),
        speed: 1.9,
        phase: Math.random() * Math.PI * 2,
        alive: true,
        isGarrison: true,
      });
    }

    // Towering Crimson Warlord Boss atop the Citadel Bastion!
    const bossGroup = new THREE.Group();
    bossGroup.position.set(0, 0.25, -level.bridgeLength - 5.2);
    const sc = level.boss.scale || 1.2;
    bossGroup.scale.setScalar(sc);

    let weaponArm = null;
    if (this.models.warlordBoss) {
      const bClone = this.models.warlordBoss.clone(true);
      bClone.traverse((o) => {
        if (o.name === "WeaponArm") weaponArm = o;
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.material) {
            o.material = o.material.clone();
            o.material.envMapIntensity = 1.3;
          }
        }
      });
      bossGroup.add(bClone);
    } else {
      const fallback = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 4.4, 2.0),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.7, roughness: 0.3 })
      );
      fallback.position.y = 2.2;
      bossGroup.add(fallback);
    }
    this.levelGroup.add(bossGroup);

    this.boss = {
      name: level.boss.name,
      hp: level.boss.hp,
      maxHp: level.boss.hp,
      x: 0,
      z: -level.bridgeLength - 5.2,
      scale: sc,
      speed: level.boss.speed || 1.8,
      attackRate: level.boss.attackRate || 2.2,
      attackTimer: 1.2,
      hitFlash: 0,
      group: bossGroup,
      weaponArm,
      alive: true,
      titan: !!level.boss.titan,
    };

    if (level.boss.twins) {
      const offsets = level.boss.titan ? [-4.3, 4.3] : [-3.6, 3.6];
      // Shift the main boss to the right and add a twin on the left.
      this.boss.x = level.boss.titan ? 0 : 3.2;
      this.boss.group.position.x = this.boss.x;
      const twinScale = level.boss.titan ? sc * 0.72 : sc * 0.92;
      for (const ox of offsets) {
        if (!level.boss.titan && ox > 0) continue; // non-titan twins: one extra on the left, main on the right
        const twinGroup = new THREE.Group();
        twinGroup.position.set(ox, 0.25, this.boss.z);
        twinGroup.scale.setScalar(twinScale);
        let twinArm = null;
        if (this.models.warlordBoss) {
          const tClone = this.models.warlordBoss.clone(true);
          tClone.traverse((o) => {
            if (o.name === "WeaponArm") twinArm = o;
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
              if (o.material) {
                o.material = o.material.clone();
                o.material.envMapIntensity = 1.3;
              }
            }
          });
          twinGroup.add(tClone);
        }
        this.levelGroup.add(twinGroup);
        this.extraBosses.push({ group: twinGroup, weaponArm: twinArm, x: ox, z: this.boss.z, scale: twinScale });
      }
    }
  }


  _siegeLaneX(lane) {
    if (lane === "left") return -4.55;
    if (lane === "right") return 4.55;
    return 0;
  }

  _buildSiegeArena() {
    const level = this.levelData;
    const cfg = level.siegeCfg;
    this.siege = {
      cfg,
      leftGates: [],
      goldGates: [],
      hazards: [],
      barrier: null,
      barrierBroken: false,
      spawned: 0,
      killed: 0,
      quota: cfg.hordeCount,
      spawnTimer: 0,
      leftTimer: 0.2,
      goldReleased: 0,
      goldSpawned: 0,
      hazardTimer: 2.4,
      cleared: false,
    };

    // Remove the static citadel garrison; the red sea marches instead.
    this.enemies = this.enemies.filter((e) => !e.isGarrison);

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xd6cfc2,
      map: this.textures.castleDiff || null,
      roughness: 0.88,
      metalness: 0.05,
    });

    // Curved / flared stone choke walls separating the three lanes.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        const z = 4 - t * 46;
        const flare = 2.15 + t * t * 2.4;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.55, 3.3), wallMat);
        seg.position.set(side * flare, 0.78, z);
        seg.rotation.y = side * (0.08 + t * 0.42);
        seg.castShadow = true;
        seg.receiveShadow = true;
        this.levelGroup.add(seg);
        if (i % 2 === 0) {
          const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.55, 1.15), wallMat);
          merlon.position.set(side * flare, 1.78, z);
          merlon.rotation.y = seg.rotation.y;
          this.levelGroup.add(merlon);
        }
      }
    }

    // Striped caution / iron barrier across the right jackpot lane.
    const stripe = document.createElement("canvas");
    stripe.width = 256;
    stripe.height = 128;
    const sctx = stripe.getContext("2d");
    for (let i = -2; i < 12; i++) {
      sctx.fillStyle = i % 2 === 0 ? "#f5c518" : "#1c1917";
      sctx.beginPath();
      sctx.moveTo(i * 28, 0);
      sctx.lineTo(i * 28 + 28, 0);
      sctx.lineTo(i * 28 + 8, 128);
      sctx.lineTo(i * 28 - 20, 128);
      sctx.closePath();
      sctx.fill();
    }
    const stripeTex = new THREE.CanvasTexture(stripe);
    stripeTex.colorSpace = THREE.SRGBColorSpace;
    stripeTex.wrapS = THREE.RepeatWrapping;
    stripeTex.repeat.set(2, 1);
    const barrierGroup = new THREE.Group();
    const barrierMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 2.5, 0.55),
      new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.55, metalness: 0.35 })
    );
    barrierMesh.position.y = 1.3;
    barrierMesh.castShadow = true;
    barrierGroup.add(barrierMesh);
    const badge = makeBadgeSprite(String(cfg.barrierHp), "#1c1917", "#facc15");
    badge.position.set(0, 3.15, 0.2);
    badge.scale.set(2.4, 0.78, 1);
    barrierGroup.add(badge);
    barrierGroup.position.set(this._siegeLaneX("right"), 0, -11.5);
    this.levelGroup.add(barrierGroup);
    this.siege.barrier = {
      hp: cfg.barrierHp,
      maxHp: cfg.barrierHp,
      x: this._siegeLaneX("right"),
      z: -11.5,
      width: 3.6,
      group: barrierGroup,
      badge,
      destroyed: false,
    };

    // Gold jackpot stream held behind the barrier.
    for (let i = 0; i < cfg.gold.length; i++) {
      this._spawnSiegeGate("gold", cfg.gold[i], -16.5 - i * 3.6, true);
    }

    // Initial left + stream already marching in.
    for (let i = 0; i < 7; i++) {
      const trap = cfg.leftTrap && i > 0 && i % 4 === 3;
      this._spawnSiegeGate("left", trap ? { op: "-", val: cfg.leftTrap } : { op: cfg.leftOp, val: cfg.leftValue }, -6 - i * 4.4, false);
    }

    // Dense red sea already filling the center choke.
    const initial = Math.min(240, cfg.hordeCount);
    for (let i = 0; i < initial; i++) this._spawnSiegeSoldier(i, true);
    this.siege.spawned = initial;

    // Place shield boss in the middle of the red tide.
    if (this.boss) {
      this.boss.z = -28;
      this.boss.x = 0;
      this.boss.group.position.set(0, 0.25, this.boss.z);
      this.boss.shield = true;
      this._attachShield(this.boss.group);
    }
    for (const tb of this.extraBosses || []) {
      tb.z = -30;
      tb.group.position.z = tb.z;
      this._attachShield(tb.group);
    }

    this.playerZ = 2.2;
    this.playerX = 0;
    this.targetX = 0;
  }

  _attachShield(group) {
    if (!group || group.getObjectByName("TowerShield")) return;
    const shield = new THREE.Group();
    shield.name = "TowerShield";
    const face = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 2.35, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.55, roughness: 0.38 })
    );
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 2.55, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xf5c518, metalness: 0.7, roughness: 0.32 })
    );
    rim.position.z = -0.08;
    const bossEmblem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: 0xfde047, metalness: 0.8, roughness: 0.25 })
    );
    bossEmblem.rotation.x = Math.PI / 2;
    bossEmblem.position.z = 0.16;
    shield.add(rim, face, bossEmblem);
    shield.position.set(1.35, 2.15, 0.85);
    shield.rotation.y = -0.25;
    group.add(shield);
  }

  _spawnSiegeGate(lane, def, z, held) {
    const isWeapon = def.kind === "weapon";
    const op = def.op || "+";
    const val = def.val || 0;
    let theme = lane === "gold" ? "gold" : "blue";
    let label = op === "x" ? "×" + val : (op === "-" ? "-" + val : "+" + val);
    let sub = "";
    if (isWeapon) {
      const w = WEAPONS[def.weaponId] || WEAPONS[2];
      theme = "purple";
      label = w.shortName;
      sub = "WEAPON";
    } else if (op === "-") {
      theme = "red";
    }
    const x = this._siegeLaneX(lane === "gold" ? "right" : "left");
    const width = 3.15;
    const vis = this._spawnGateMesh(x, z, width, 2.5, label, sub, theme);
    const gate = {
      lane,
      x,
      z,
      op,
      val,
      kind: isWeapon ? "weapon" : "math",
      weaponId: def.weaponId,
      held: !!held,
      taken: false,
      vis,
      trap: op === "-",
    };
    if (lane === "gold") this.siege.goldGates.push(gate);
    else this.siege.leftGates.push(gate);
    return gate;
  }

  _spawnSiegeSoldier(i, initial) {
    const cfg = this.siege.cfg;
    const col = (i % 11) - 5;
    const row = Math.floor(i / 11);
    const x = Math.max(-2.7, Math.min(2.7, col * 0.5 + (Math.random() - 0.5) * 0.12));
    const z = initial ? (-7.2 - row * 0.58) : (-40 - (row % 8) * 0.55);
    this.enemies.push({
      x,
      z,
      hp: cfg.hordeHp,
      maxHp: cfg.hordeHp,
      speed: cfg.hordeSpeed,
      phase: Math.random() * Math.PI * 2,
      alive: true,
      armored: !!cfg.armored,
      siege: true,
    });
  }

  _applySiegeReward(gate) {
    if (gate.kind === "weapon") {
      this.weaponId = gate.weaponId;
      this._updateBoltColor();
      const w = WEAPONS[this.weaponId];
      this.ui.spawnFloatText((w.icon || "⚔️") + " " + w.name.toUpperCase() + "!", "#fde047");
      return;
    }
    if (gate.op === "x") {
      this.squadCount = Math.min(400, Math.round(this.squadCount * gate.val));
    } else if (gate.op === "-") {
      this.squadCount = Math.max(0, this.squadCount - gate.val);
    } else {
      this.squadCount += gate.val;
    }
    this.maxSquadThisRun = Math.max(this.maxSquadThisRun, this.squadCount);
    this.gatesCrossedThisRun++;
    const label = gate.op === "x" ? "×" + gate.val : (gate.op === "-" ? "-" + gate.val : "+" + gate.val);
    this.ui.spawnFloatText(label + " KNIGHTS", gate.op === "-" ? "#f87171" : "#93c5fd");
    if (this.squadCount <= 0) this._triggerDefeat();
  }

  _updateSiege(dt) {
    const s = this.siege;
    const cfg = s.cfg;
    const keySpeed = 14.5;
    if (this.keys.left) this.targetX = Math.max(-PLAY_HALF, this.targetX - keySpeed * dt);
    if (this.keys.right) this.targetX = Math.min(PLAY_HALF, this.targetX + keySpeed * dt);
    this.playerX += (this.targetX - this.playerX) * Math.min(1, dt * 16);
    this.playerZ = 2.2;

    const w = WEAPONS[this.weaponId] || WEAPONS[0];
    this.fireTimer -= dt;
    if (this.fireTimer <= 0 && this.squadCount > 0) {
      this.fireTimer = 1 / w.fireRate;
      this._fireVolley();
    }

    // Left stream keeps marching toward the squad.
    s.leftTimer -= dt;
    if (s.leftTimer <= 0) {
      s.leftTimer = 1.15;
      const n = s.leftGates.filter((g) => !g.taken).length;
      const trap = cfg.leftTrap && n > 0 && n % 4 === 3;
      this._spawnSiegeGate("left", trap ? { op: "-", val: cfg.leftTrap } : { op: cfg.leftOp, val: cfg.leftValue }, -42, false);
    }
    for (const gate of s.leftGates) {
      if (gate.taken) continue;
      gate.z += 4.6 * dt;
      gate.vis.group.position.z = gate.z;
      if (gate.z > this.playerZ + 3.5) {
        gate.taken = true;
        gate.vis.group.visible = false;
        continue;
      }
      if (Math.abs(gate.z - this.playerZ) < 1.5 && Math.abs(gate.x - this.playerX) < 2.15) {
        gate.taken = true;
        gate.vis.group.visible = false;
        this._applySiegeReward(gate);
      }
    }

    // Gold stream stays held until the barrier shatters.
    for (const gate of s.goldGates) {
      if (gate.taken) continue;
      if (!gate.held) {
        gate.z += 4.2 * dt;
        gate.vis.group.position.z = gate.z;
      }
      if (gate.z > this.playerZ + 3.5) {
        gate.taken = true;
        gate.vis.group.visible = false;
        continue;
      }
      if (!gate.held && Math.abs(gate.z - this.playerZ) < 1.5 && Math.abs(gate.x - this.playerX) < 2.15) {
        gate.taken = true;
        gate.vis.group.visible = false;
        this._applySiegeReward(gate);
      }
    }

    // Spawn remaining red tide.
    if (s.spawned < s.quota) {
      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0) {
        s.spawnTimer = 0.16;
        const batch = Math.min(6, s.quota - s.spawned);
        for (let i = 0; i < batch; i++) this._spawnSiegeSoldier(s.spawned + i, false);
        s.spawned += batch;
      }
    }

    // Hazards
    if (cfg.barrels || cfg.boulders) {
      s.hazardTimer -= dt;
      if (s.hazardTimer <= 0) {
        s.hazardTimer = cfg.boulders ? 3.4 : 4.2;
        const boulder = !!cfg.boulders && (!cfg.barrels || Math.random() > 0.45);
        const x = (Math.random() > 0.5 ? -1 : 1) * (1.2 + Math.random() * 1.4);
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(boulder ? 1.05 : 0.85, 12, 10),
          new THREE.MeshStandardMaterial({
            color: boulder ? 0x7c2d12 : 0x8a5a32,
            emissive: boulder ? 0xff6b2b : 0x000000,
            emissiveIntensity: boulder ? 0.7 : 0,
            roughness: 0.7,
          })
        );
        mesh.position.set(x, 0.9, -38);
        this.levelGroup.add(mesh);
        s.hazards.push({ x, z: -38, hp: boulder ? 180 : 140, speed: boulder ? 7.2 : 6.2, mesh, alive: true, boulder, dmg: boulder ? 8 : 5 });
      }
    }
    for (const hz of s.hazards) {
      if (!hz.alive) continue;
      hz.z += hz.speed * dt;
      hz.mesh.position.z = hz.z;
      hz.mesh.rotation.x += dt * 6;
      if (hz.z > this.playerZ + 2) {
        hz.alive = false;
        hz.mesh.visible = false;
        continue;
      }
      if (Math.abs(hz.z - this.playerZ) < 1.5 && Math.abs(hz.x - this.playerX) < 1.8) {
        hz.alive = false;
        hz.mesh.visible = false;
        this.squadCount = Math.max(0, this.squadCount - hz.dmg);
        this._spawnParticles(hz.x, 1, hz.z, 12, 0xff6b2b, 8);
        if (this.squadCount <= 0) this._triggerDefeat();
      }
    }

    // Projectiles
    for (const b of this.bolts) {
      if (!b.alive) continue;
      b.z += b.vz * dt;
      if (b.z < this.playerZ - 78) {
        b.alive = false;
        continue;
      }

      const bar = s.barrier;
      if (bar && !bar.destroyed && Math.abs(b.z - bar.z) < 1.3 && Math.abs(b.x - bar.x) < bar.width * 0.55) {
        bar.hp -= b.dmg * (b.barricadeMult || 1);
        b.alive = false;
        this._spawnParticles(b.x, 1.3, bar.z + 0.4, 3, 0xfacc15, 5);
        if (bar.hp <= 0) {
          bar.hp = 0;
          bar.destroyed = true;
          bar.group.visible = false;
          s.barrierBroken = true;
          sound.playWoodShatter();
          this._triggerShake(0.32, 0.6);
          this._spawnParticles(bar.x, 1.2, bar.z, 36, 0xd6a21a, 11, true);
          this.ui.spawnFloatText("BARRIER SHATTERED!", "#fde047");
          for (const gate of s.goldGates) gate.held = false;
        } else {
          updateBadgeSprite(bar.badge, String(Math.ceil(bar.hp)));
        }
        continue;
      }

      // Shoot -10 traps on the left stream.
      for (const gate of s.leftGates) {
        if (gate.taken || !gate.trap) continue;
        if (Math.abs(b.z - gate.z) < 1.3 && Math.abs(b.x - gate.x) < 1.7) {
          gate.taken = true;
          gate.vis.group.visible = false;
          b.alive = false;
          this._spawnParticles(gate.x, 1.4, gate.z, 8, 0xef4444, 6);
          break;
        }
      }
      if (!b.alive) continue;

      for (const hz of s.hazards) {
        if (!hz.alive) continue;
        if (Math.abs(b.z - hz.z) < 1.3 && Math.abs(b.x - hz.x) < 1.2) {
          hz.hp -= b.dmg;
          b.alive = false;
          if (hz.hp <= 0) {
            hz.alive = false;
            hz.mesh.visible = false;
            this._spawnParticles(hz.x, 1, hz.z, 10, 0xff9f1c, 7);
          }
          break;
        }
      }
      if (!b.alive) continue;

      for (const en of this.enemies) {
        if (!en.alive) continue;
        if (Math.abs(b.z - en.z) < 1.15 && Math.abs(b.x - en.x) < 0.72) {
          if (b.hitSet.has(en)) continue;
          b.hitSet.add(en);
          en.hp -= b.dmg;
          this._spawnParticles(en.x, 1.1, en.z, 4, 0xff6b2b, 7);
          if (en.hp <= 0) {
            en.alive = false;
            s.killed++;
            this.killsThisRun++;
            this._spawnParticles(en.x, 1.0, en.z, 6, 0xfb923c, 8);
          }
          b.pierceLeft--;
          if (b.pierceLeft <= 0) {
            b.alive = false;
            break;
          }
        }
      }
      if (!b.alive) continue;

      if (this.boss && this.boss.alive && Math.abs(b.z - this.boss.z) < 2.4 && Math.abs(b.x - this.boss.x) < 2.3) {
        this.boss.hp -= b.dmg * b.bossMult;
        this.boss.hitFlash = 0.12;
        b.alive = false;
        this._spawnParticles(b.x, 2.2, this.boss.z, 4, 0xffb703, 6);
        if (this.boss.hp <= 0) {
          this.boss.hp = 0;
          this.boss.alive = false;
          this.boss.group.visible = false;
          for (const tb of this.extraBosses || []) {
            tb.group.visible = false;
          }
        }
      }
    }

    // March the red sea toward the held line.
    const squadRad = Math.min(3.2, 0.8 + Math.sqrt(Math.max(1, this.squadCount)) * 0.28);
    for (const en of this.enemies) {
      if (!en.alive) continue;
      en.z += en.speed * dt;
      // funnel toward center as they approach the choke
      en.x += (0 - en.x) * Math.min(1, dt * 0.35);
      if (Math.abs(en.z - this.playerZ) < 1.45 && Math.abs(en.x - this.playerX) < squadRad + 0.7) {
        en.alive = false;
        s.killed++;
        this.squadCount = Math.max(0, this.squadCount - (en.armored ? 2 : 1));
        if (this.squadCount <= 0) {
          this._triggerDefeat();
          break;
        }
      } else if (en.z > this.playerZ + 4) {
        en.alive = false;
      }
    }

    // Boss advances down the center and slams when it reaches the line.
    if (this.boss && this.boss.alive) {
      const stopZ = this.playerZ - 8.2;
      if (this.boss.z < stopZ) {
        this.boss.z += (this.levelData.boss.speed || 1.1) * dt;
        this.boss.group.position.z = this.boss.z;
      }
      if (this.boss.weaponArm && !this.boss.slam) {
        this.boss.weaponArm.rotation.x = Math.sin(this.time * 2.6) * 0.35 - 0.15;
      }
      const distToBoss = this.playerZ - this.boss.z;
      if (distToBoss < 16 && !this.boss.slam) {
        this.boss.attackTimer -= dt;
        if (this.boss.attackTimer <= 0) {
          this.boss.attackTimer = this.boss.attackRate;
          this._startBossSlam();
        }
      }
      if (this.boss.slam) this._updateBossSlam(dt);
      for (const tb of this.extraBosses || []) {
        tb.z = this.boss.z - 1.2;
        tb.group.position.z = tb.z;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 22 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy *= -0.35;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
    }

    const aliveHorde = this.enemies.some((e) => e.alive);
    if (this.boss && !this.boss.alive && !aliveHorde && s.spawned >= s.quota && this.state === "playing") {
      this._triggerVictory();
    }

    this._syncInstances(dt);
    this._updateCamera(dt);
    this.ui.updateHud(this.getHudState());
  }

  loadLevel(levelNum, opts = {}) {
    this._clearLevel();
    if (levelNum === 0) {
      this.isEndless = true;
      this.endlessWave = opts.wave || 1;
      this.levelData = createEndlessLevel(this.endlessWave);
    } else {
      this.isEndless = false;
      this.currentLevelIndex = Math.max(0, Math.min(LEVELS.length - 1, levelNum - 1));
      this.levelData = LEVELS[this.currentLevelIndex];
    }

    this.siege = null;
    this._buildBridgeForLevel(this.levelData.bridgeLength);
    this._populateLevelEvents(this.levelData);
    if (this.levelData.siege) this._buildSiegeArena();

    this.squadCount = this.levelData.startSquad;
    this.maxSquadThisRun = this.squadCount;
    this.killsThisRun = 0;
    this.gatesCrossedThisRun = 0;
    this.weaponId = 0;
    this.playerX = 0;
    this.targetX = 0;
    this.playerZ = this.levelData.siege ? 2.2 : 0;
    this.fireTimer = 0;

    this._updateBoltColor();
    this._syncInstances(0);
    this._updateCamera(0);
    this.ui.updateHud(this.getHudState());

    if (opts.showOverview) {
      this.state = "overview";
      this.ui.showOverview(this.levelData);
    } else {
      this.state = "playing";
      this.ui.hideAllModals();
    }
  }

  startMarch() {
    if (this.state === "overview") {
      this.state = "playing";
      this.ui.hideAllModals();
    }
  }

  retryLevel() {
    // Instant Retry skips Pre-Level Overview per Derek's First-Build Game Standards!
    if (this.isEndless) {
      this.loadLevel(0, { wave: 1, showOverview: false });
    } else {
      this.loadLevel(this.currentLevelIndex + 1, { showOverview: false });
    }
  }

  nextLevel() {
    if (this.isEndless) {
      this.loadLevel(0, { wave: this.endlessWave + 1, showOverview: true });
    } else if (this.currentLevelIndex + 1 < LEVELS.length) {
      this.loadLevel(this.currentLevelIndex + 2, { showOverview: true });
    } else {
      this.loadLevel(0, { wave: 1, showOverview: true });
    }
  }

  setGfxMode(mode) {
    this.gfxMode = mode === "ULTRA" ? "ULTRA" : "STD";
    localStorage.setItem("ironBridge_gfxMode", this.gfxMode);
    const maxDpr = this.gfxMode === "ULTRA" ? 1.75 : 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    const shadowRes = this.gfxMode === "ULTRA" ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== shadowRes) {
      this.sun.shadow.mapSize.set(shadowRes, shadowRes);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
    this._resizePost();
    this.ui.updateHud(this.getHudState());
  }

  toggleGfxMode() {
    this.setGfxMode(this.gfxMode === "ULTRA" ? "STD" : "ULTRA");
  }

  adjustZoom(delta) {
    this.zoom = Math.min(1.45, Math.max(0.75, +(this.zoom + delta).toFixed(2)));
    localStorage.setItem("ironBridge_zoom", String(this.zoom));
    this.ui.updateHud(this.getHudState());
  }

  _updateBoltColor() {
    const w = WEAPONS[this.weaponId] || WEAPONS[0];
    const c = new THREE.Color(w.boltColor);
    // Boost into HDR (> 1.35) so ULTRA bloom creates blazing golden/sapphire/fire streaks!
    this.boltMat.color.setRGB(c.r * 2.7, c.g * 2.7, c.b * 2.7);
  }

  _bindInputs() {
    window.addEventListener("resize", () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      const maxDpr = this.gfxMode === "ULTRA" ? 1.75 : 1.25;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this._resizePost();
    });

    window.addEventListener("keydown", (e) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") this.keys.left = true;
      if (e.code === "ArrowRight" || e.code === "KeyD") this.keys.right = true;
      if (e.code === "KeyU") this.toggleGfxMode();
      if (e.code === "Minus" || e.code === "NumpadSubtract") this.adjustZoom(0.1);
      if (e.code === "Equal" || e.code === "NumpadAdd") this.adjustZoom(-0.1);
      if (e.code === "KeyR" && (this.state === "playing" || this.state === "defeat")) this.retryLevel();
      if ((e.code === "Space" || e.code === "Enter") && this.state === "overview") {
        e.preventDefault();
        this.startMarch();
      }
    });

    window.addEventListener("keyup", (e) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") this.keys.left = false;
      if (e.code === "ArrowRight" || e.code === "KeyD") this.keys.right = false;
    });

    // Smooth one-handed touch / mouse drag anywhere on canvas
    this.canvas.addEventListener("pointerdown", (e) => {
      this.pointerActive = true;
      this.pointerLastX = e.clientX;
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.pointerActive || this.state !== "playing") return;
      const dx = e.clientX - this.pointerLastX;
      this.pointerLastX = e.clientX;
      const sens = (BRIDGE_WIDTH / Math.max(300, window.innerWidth * 0.65)) * 1.15;
      this.targetX = Math.max(-PLAY_HALF, Math.min(PLAY_HALF, this.targetX + dx * sens));
    });
    const endPointer = () => { this.pointerActive = false; };
    this.canvas.addEventListener("pointerup", endPointer);
    this.canvas.addEventListener("pointercancel", endPointer);

    // Mouse wheel camera zoom
    this.canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.adjustZoom(e.deltaY > 0 ? 0.08 : -0.08);
    }, { passive: false });
  }

  _spawnParticles(x, y, z, count, colorHex, speed = 7, isWood = false) {
    const cap = this.gfxMode === "ULTRA" ? count : Math.max(4, Math.floor(count * 0.55));
    const c = new THREE.Color(colorHex);
    for (let i = 0; i < cap; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      this.particles.push({
        x: x + (Math.random() - 0.5) * (isWood ? 2.6 : 0.8),
        y: y + Math.random() * (isWood ? 1.4 : 0.8),
        z: z + (Math.random() - 0.5) * 0.8,
        vx: (Math.random() - 0.5) * speed * 1.6,
        vy: Math.random() * speed * 1.1 + 2.5,
        vz: (Math.random() - 0.5) * speed * 1.4,
        rx: Math.random() * 6,
        ry: Math.random() * 6,
        vrx: (Math.random() - 0.5) * 12,
        vry: (Math.random() - 0.5) * 12,
        sx: isWood ? 0.6 + Math.random() * 1.2 : 0.4 + Math.random() * 0.6,
        sy: isWood ? 0.5 + Math.random() * 0.6 : 0.4 + Math.random() * 0.6,
        sz: isWood ? 1.2 + Math.random() * 1.8 : 0.4 + Math.random() * 0.6,
        life: isWood ? 1.1 + Math.random() * 0.6 : 0.45 + Math.random() * 0.35,
        maxLife: isWood ? 1.7 : 0.8,
        color: c,
      });
    }
  }

  _fireVolley() {
    const w = WEAPONS[this.weaponId] || WEAPONS[0];
    // Number of visual bolts scales nicely with squad size (4 to 22 streams)
    const streams = Math.min(22, Math.max(2, Math.ceil(Math.sqrt(this.squadCount) * 1.9)));
    const dmgPerBolt = (w.dmg * Math.max(1, this.squadCount)) / streams;
    const spread = Math.min(4.2, 0.7 + Math.sqrt(this.squadCount) * 0.38);

    for (let i = 0; i < streams; i++) {
      if (this.bolts.length >= MAX_BOLTS) this.bolts.shift();
      const frac = streams === 1 ? 0 : (i / (streams - 1) - 0.5) * 2;
      const bx = this.playerX + frac * spread + (Math.random() - 0.5) * 0.25;
      const bz = this.playerZ - 1.2 - Math.random() * 0.9;
      this.bolts.push({
        x: bx,
        y: 1.28 + (Math.random() - 0.5) * 0.15,
        z: bz,
        vz: -54,
        dmg: dmgPerBolt,
        pierceLeft: w.pierce,
        splash: w.splash,
        bossMult: w.bossMult,
        barricadeMult: w.barricadeMult,
        len: w.boltLen,
        rad: w.boltRad,
        alive: true,
        hitSet: new Set(),
      });
    }
    sound.playVolley(this.weaponId);
  }

  _applyGate(gate) {
    if (gate.triggered) return;
    gate.triggered = true;
    gate.vis.group.visible = false;
    this.gatesCrossedThisRun++;

    // Disable partner gate in the same pair so you pick one lane cleanly
    if (gate.pairId) {
      for (const other of this.gates) {
        if (other !== gate && other.pairId === gate.pairId) {
          other.triggered = true;
          other.vis.group.visible = false;
        }
      }
    }

    if (gate.kind === "weapon") {
      if (gate.hp <= 0) {
        this.weaponId = Math.max(this.weaponId, gate.weaponId);
        this._updateBoltColor();
        const w = WEAPONS[this.weaponId];
        sound.playGatePass(true, true);
        this.ui.spawnFloatText(`${w.icon} ${w.name.toUpperCase()}!`, "#fde047");
        this._spawnParticles(this.playerX, 1.5, this.playerZ, 26, 0xfde047, 9);
      }
      return;
    }

    if (gate.kind === "vault" && gate.armored && gate.hp > 0) {
      this.ui.spawnFloatText("VAULT LOCKED!", "#fca5a5");
      sound.playGatePass(false, false);
      return;
    }

    const before = this.squadCount;
    let positive = true;
    let label = "";
    if (gate.op === "x") {
      this.squadCount = Math.min(2500, Math.round(this.squadCount * gate.val));
      label = `×${gate.val} SQUAD!`;
    } else if (gate.op === "/") {
      this.squadCount = Math.max(0, Math.floor(this.squadCount / gate.val));
      positive = false;
      label = `÷${gate.val}!`;
    } else {
      const delta = gate.op === "-" ? -gate.val : gate.val;
      this.squadCount = Math.min(2500, Math.max(0, this.squadCount + delta));
      positive = delta >= 0;
      label = delta >= 0 ? `+${delta} KNIGHTS!` : `${delta} KNIGHTS!`;
    }

    if (this.squadCount > this.maxSquadThisRun) this.maxSquadThisRun = this.squadCount;
    sound.playGatePass(positive, gate.gold || gate.op === "x");
    this.ui.spawnFloatText(label, positive ? (gate.gold || gate.op === "x" ? "#fde047" : "#60a5fa") : "#f87171");
    this._spawnParticles(this.playerX, 1.2, this.playerZ, 18, positive ? 0x60a5fa : 0xef4444, 7);

    if (this.squadCount <= 0 && before > 0) {
      this._triggerDefeat();
    }
  }

  _update(dt) {
    if (this.qaFreeze) return;
    this.time += dt;
    if (this.waterUniforms) this.waterUniforms.uTime.value = this.time;

    this._updateFlyingKnights(dt);
    this._updateSlamFx(dt);

    if (this.state !== "playing") {
      // Gentle idle animation on boss & squad during overview/victory
      if (this.boss && this.boss.alive && this.boss.weaponArm && !this.boss.slam) {
        this.boss.weaponArm.rotation.x = Math.sin(this.time * 2.2) * 0.35 - 0.15;
      }
      this._syncInstances(dt);
      this._updateCamera(dt);
      return;
    }

    if (this.levelData && this.levelData.siege && this.siege) {
      this._updateSiege(dt);
      return;
    }

    // 1. Player lateral movement (Keyboard + smooth lerp to pointer target)
    const keySpeed = 14.5;
    if (this.keys.left) this.targetX = Math.max(-PLAY_HALF, this.targetX - keySpeed * dt);
    if (this.keys.right) this.targetX = Math.min(PLAY_HALF, this.targetX + keySpeed * dt);
    this.playerX += (this.targetX - this.playerX) * Math.min(1, dt * 16);

    // 2. Forward march down the bridge (slows down smoothly when engaging Citadel Boss!)
    const bossStandZ = -this.levelData.bridgeLength + 14;
    const engagedWithBoss = this.playerZ <= bossStandZ;
    const blockedByBarricade = this.barricades.some(
      (b) => !b.destroyed && Math.abs(b.z - (this.playerZ - 2.2)) < 1.8 && Math.abs(b.x - this.playerX) < b.width * 0.52
    );

    if (!engagedWithBoss && !blockedByBarricade) {
      this.playerZ -= this.levelData.scrollSpeed * dt;
    }

    // 3. Auto-firing volleys
    const w = WEAPONS[this.weaponId] || WEAPONS[0];
    this.fireTimer -= dt;
    if (this.fireTimer <= 0 && this.squadCount > 0) {
      this.fireTimer = 1 / w.fireRate;
      this._fireVolley();
    }

    // 4. Update projectiles & collisions
    for (const b of this.bolts) {
      if (!b.alive) continue;
      b.z += b.vz * dt;
      if (b.z < this.playerZ - 72) {
        b.alive = false;
        continue;
      }

      // Check shootable Math Gates, Wall Vaults & Weapon Gates
      for (const gate of this.gates) {
        if (gate.triggered || !gate.shootable) continue;
        if (Math.abs(b.z - gate.z) < 1.45 && Math.abs(b.x - gate.x) < gate.width * 0.52) {
          if (b.hitSet.has(gate)) continue;
          b.hitSet.add(gate);
          gate.bounce = 1.0;

          if (gate.kind === "weapon") {
            gate.hp -= b.dmg;
            sound.playGateHit(true);
            this._spawnParticles(b.x, 1.5, gate.z, 3, 0xe879f9, 5);
            if (gate.hp <= 0) {
              gate.hp = 0;
              this._applyGate(gate);
            } else {
              this._refreshGateVisual(gate);
            }
          } else {
            if (gate.kind === "vault" && gate.armored && gate.hp > 0) {
              gate.hp -= b.dmg;
              sound.playGateHit(true);
              this._spawnParticles(b.x, 1.5, gate.z, 3, 0xfde047, 5);
              if (gate.hp <= 0) {
                gate.hp = 0;
                this.ui.spawnFloatText("VAULT CRACKED!", "#fde047");
              }
              this._refreshGateVisual(gate);
              b.alive = false;
              break;
            }
            // Increment shootable math gate or wall vault live!
            gate.hitAcc++;
            if (gate.hitAcc >= gate.hitsPerStep) {
              gate.hitAcc = 0;
              if (gate.op === "-") {
                gate.val -= gate.step;
                if (gate.val <= 0) {
                  gate.op = "+";
                  gate.val = Math.max(1, -gate.val + 1);
                }
              } else if (gate.op === "+") {
                gate.val = Math.min(gate.maxVal, gate.val + gate.step);
              }
              this._refreshGateVisual(gate);
              sound.playGateHit(gate.op !== "-");
            }
            this._spawnParticles(b.x, 1.5, gate.z, 2, gate.gold ? 0xfde047 : 0x60a5fa, 4);
          }

          b.alive = false;
          break;
        }
      }
      if (!b.alive) continue;

      // Check Barricades
      for (const bar of this.barricades) {
        if (bar.destroyed) continue;
        if (Math.abs(b.z - bar.z) < 1.4 && Math.abs(b.x - bar.x) < bar.width * 0.52) {
          const armorMul = bar.armored && this.weaponId < 2 ? 0.38 : 1;
          bar.hp -= b.dmg * b.barricadeMult * armorMul;
          bar.hitShake = 0.14;
          b.alive = false;
          this._spawnParticles(b.x, 1.2, bar.z + 0.5, 3, 0xb47b44, 5);
          if (bar.hp <= 0) {
            bar.destroyed = true;
            bar.group.visible = false;
            sound.playWoodShatter();
            this._triggerShake(0.28, 0.55);
            // Shatter into 32 tumbling 3D wooden splinters!
            this._spawnParticles(bar.x, 1.1, bar.z, 34, 0x9c6638, 10, true);
            this.ui.spawnFloatText("BARRICADE SHATTERED!", "#fbbf24");
          } else {
            updateBadgeSprite(bar.badge, `${bar.armored ? "⛨" : "🛡"} ${Math.ceil(bar.hp)}`);
            sound.playEnemyHit();
          }
          break;
        }
      }
      if (!b.alive) continue;

      // Check Rolling Spiked Barrels
      for (const brl of this.barrels) {
        if (brl.destroyed) continue;
        if (Math.abs(b.z - brl.z) < 1.4 && Math.abs(b.x - brl.x) < 1.45) {
          brl.hp -= b.dmg * b.barricadeMult;
          b.alive = false;
          this._spawnParticles(b.x, 1.0, brl.z, 4, 0xb47b44, 6);
          if (brl.hp <= 0) {
            brl.destroyed = true;
            brl.group.visible = false;
            sound.playWoodShatter();
            this._spawnParticles(brl.x, 1.0, brl.z, 22, 0x9a6035, 9, true);
          } else {
            updateBadgeSprite(brl.badge, `💥 ${Math.ceil(brl.hp)}`);
          }
          break;
        }
      }
      if (!b.alive) continue;

      // Check Red Horde Enemies
      for (const en of this.enemies) {
        if (!en.alive) continue;
        if (Math.abs(b.z - en.z) < 1.35 && Math.abs(b.x - en.x) < 0.85) {
          if (b.hitSet.has(en)) continue;
          b.hitSet.add(en);
          const vanguardMul = en.armored && this.weaponId < 2 ? 0.55 : 1;
          en.hp -= b.dmg * vanguardMul;
          if (b.splash > 0) {
            this._spawnParticles(en.x, 1.1, en.z, 6, 0xff6b2b, 7);
            for (const other of this.enemies) {
              if (other.alive && other !== en && Math.hypot(other.x - en.x, other.z - en.z) < b.splash) {
                other.hp -= b.dmg * 0.6;
                if (other.hp <= 0) {
                  other.alive = false;
                  this.killsThisRun++;
                }
              }
            }
          }
          if (en.hp <= 0) {
            en.alive = false;
            this.killsThisRun++;
            this._spawnParticles(en.x, 1.0, en.z, 5, 0xdc2626, 6);
            sound.playEnemyHit();
          }
          b.pierceLeft--;
          if (b.pierceLeft <= 0) {
            b.alive = false;
            break;
          }
        }
      }
      if (!b.alive) continue;

      // Check Crimson Warlord Boss (and twin guards sharing the same HP pool)
      if (this.boss && this.boss.alive) {
        const hitMain = Math.abs(b.z - this.boss.z) < 2.8 && Math.abs(b.x - this.boss.x) < 3.4;
        const hitTwin = (this.extraBosses || []).some((tb) => Math.abs(b.z - tb.z) < 2.6 && Math.abs(b.x - tb.x) < 2.8);
        if (hitMain || hitTwin) {
          this.boss.hp -= b.dmg * b.bossMult;
          this.boss.hitFlash = 0.08;
          b.alive = false;
          this._spawnParticles(b.x, 2.2, this.boss.z + 1.2, 4, 0xff922b, 7);
          sound.playEnemyHit();

          if (this.boss.hp <= 0) {
            this.boss.hp = 0;
            this.boss.alive = false;
            this.boss.group.visible = false;
            for (const tb of this.extraBosses || []) tb.group.visible = false;
            this._triggerShake(0.65, 1.1);
            this._spawnParticles(this.boss.x, 2.5, this.boss.z, 64, 0xf59e0b, 14);
            this._spawnParticles(this.boss.x, 2.0, this.boss.z, 48, 0xdc2626, 12);
            this._triggerVictory();
          }
        }
      }
    }

    // Prune dead bolts
    if (this.bolts.length > 160) {
      this.bolts = this.bolts.filter((b) => b.alive);
    }

    // Moving / swaying math gates
    for (const gate of this.gates) {
      if (gate.triggered || !gate.moveAmp) continue;
      const sway = Math.sin(this.time * gate.moveSpeed + gate.movePhase) * gate.moveAmp;
      gate.x = Math.max(-PLAY_HALF + 0.4, Math.min(PLAY_HALF - 0.4, gate.baseX + sway));
      gate.vis.group.position.x = gate.x;
    }

    // 5. Check Gate Crossing (player passes through gate Z)
    for (const gate of this.gates) {
      if (gate.triggered) continue;
      if (gate.bounce > 0) {
        gate.bounce = Math.max(0, gate.bounce - dt * 7);
        const s = 1 + gate.bounce * 0.14;
        gate.vis.group.scale.set(s, s, 1);
      }
      if (this.playerZ <= gate.z + 0.6 && this.playerZ >= gate.z - 2.2) {
        const halfHit = gate.kind === "vault" ? 2.4 : gate.width * 0.54;
        if (Math.abs(this.playerX - gate.x) < halfHit) {
          if (gate.kind === "weapon" && gate.hp > 0) {
            // Didn't break weapon gate in time — passes harmlessly
            gate.triggered = true;
            gate.vis.group.visible = false;
          } else {
            this._applyGate(gate);
          }
        }
      }
    }

    // 6. Barricade hit shake + contact damage if player hits an unbroken barricade
    for (const bar of this.barricades) {
      if (bar.destroyed) continue;
      if (bar.hitShake > 0) {
        bar.hitShake = Math.max(0, bar.hitShake - dt);
        bar.group.position.x = bar.x + Math.sin(this.time * 65) * 0.16;
      } else {
        bar.group.position.x = bar.x;
      }
    }

    // 7. Rolling Spiked Barrels
    for (const brl of this.barrels) {
      if (brl.destroyed) continue;
      if (!brl.active && brl.z - this.playerZ > -52) brl.active = true;
      if (brl.active) {
        brl.z += brl.speed * dt;
        if (brl.drift) {
          brl.x = Math.max(-PLAY_HALF, Math.min(PLAY_HALF, brl.baseX + Math.sin(this.time * 1.7 + brl.phase) * brl.drift));
        }
        brl.group.position.z = brl.z;
        brl.group.position.x = brl.x;
        brl.cyl.rotation.x += brl.speed * dt * 0.9;
        const hitR = brl.boulder ? 2.25 : 1.9;
        if (Math.abs(brl.z - this.playerZ) < 1.65 && Math.abs(brl.x - this.playerX) < hitR) {
          brl.destroyed = true;
          brl.group.visible = false;
          const frac = brl.boulder ? 0.32 : 0.22;
          const loss = Math.min(this.squadCount, Math.max(3, Math.floor(this.squadCount * frac)));
          this.squadCount -= loss;
          sound.playWoodShatter();
          this._triggerShake(0.32, 0.7);
          this._spawnParticles(brl.x, 1.0, brl.z, 24, 0xef4444, 10, true);
          this.ui.spawnFloatText(`-${loss} CRUSHED!`, "#f87171");
          if (this.squadCount <= 0) this._triggerDefeat();
        }
      }
    }

    // 8. Red Horde Advance & Clash
    const squadRad = Math.min(3.4, 0.8 + Math.sqrt(this.squadCount) * 0.24);
    for (const en of this.enemies) {
      if (!en.alive) continue;
      const distZ = this.playerZ - en.z;
      if (distZ < 48 && distZ > -6) {
        // March toward player squad
        en.z += en.speed * dt;
        const dx = this.playerX - en.x;
        en.x += Math.sign(dx) * Math.min(Math.abs(dx), 1.6 * dt);
      }
      // Melee clash!
      if (Math.abs(en.z - this.playerZ) < 1.4 && Math.abs(en.x - this.playerX) < squadRad + 0.6) {
        en.alive = false;
        this.killsThisRun++;
        this.squadCount = Math.max(0, this.squadCount - (en.armored ? 2 : 1));
        this._spawnParticles(en.x, 1.0, en.z, 6, 0xdc2626, 6);
        sound.playEnemyHit();
        if (this.squadCount <= 0) {
          this._triggerDefeat();
          break;
        }
      }
    }

    // 9. Crimson Warlord Boss AI & Axe Slam
    if (this.boss && this.boss.alive) {
      const distToBoss = this.playerZ - this.boss.z;
      if (this.boss.weaponArm && !this.boss.slam) {
        const swingSpeed = distToBoss < 32 ? 4.8 : 2.4;
        this.boss.weaponArm.rotation.x = Math.sin(this.time * swingSpeed) * 0.65 - 0.15;
      }
      for (const tb of this.extraBosses || []) {
        tb.z = this.boss.z;
        tb.group.position.z = tb.z;
        tb.group.position.x = tb.x;
        if (tb.weaponArm) tb.weaponArm.rotation.x = Math.sin(this.time * 3.4 + tb.x) * 0.6 - 0.12;
      }
      if (this.boss.hitFlash > 0) {
        this.boss.hitFlash = Math.max(0, this.boss.hitFlash - dt);
        const s = this.boss.scale * (1 + this.boss.hitFlash * 0.35);
        this.boss.group.scale.setScalar(s);
      } else {
        this.boss.group.scale.setScalar(this.boss.scale);
      }

      if (distToBoss < 34 && distToBoss > 7.5) {
        // Boss stalks forward toward the front of the citadel
        this.boss.z += this.boss.speed * dt;
        this.boss.x += (this.playerX - this.boss.x) * Math.min(1, dt * 1.4);
        this.boss.group.position.set(this.boss.x, 0.25, this.boss.z);
      }

      if (distToBoss < 24 && !this.boss.slam) {
        this.boss.attackTimer -= dt;
        if (this.boss.attackTimer <= 0) {
          this.boss.attackTimer = this.boss.attackRate;
          this._startBossSlam();
        }
      }
      if (this.boss.slam) this._updateBossSlam(dt);
    }

    // 10. Update particles (gravity + spin)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 22 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy *= -0.35;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
    }

    this._syncInstances(dt);
    this._updateCamera(dt);
    this.ui.updateHud(this.getHudState());
  }


  _startBossSlam() {
    if (!this.boss || !this.boss.alive) return;
    const dramatic = !!(this.boss.titan || (this.levelData && this.levelData.id >= 25));
    this.boss.slam = {
      phase: "windup",
      t: 0,
      windup: dramatic ? 0.48 : 0.36,
      swing: dramatic ? 0.18 : 0.16,
      hold: 0.55,
      recover: 0.32,
      impacted: false,
      dramatic,
    };
  }

  _poseBossSlam(armX, lean, armZ = 0, armY = 0) {
    if (this.boss && this.boss.weaponArm) {
      this.boss.weaponArm.rotation.x = armX;
      this.boss.weaponArm.rotation.y = armY;
      this.boss.weaponArm.rotation.z = armZ;
    }
    if (this.boss && this.boss.group) {
      const body = this.boss.group.getObjectByName("Body");
      if (body) body.rotation.x = lean;
    }
  }

  _updateBossSlam(dt) {
    const slam = this.boss && this.boss.slam;
    if (!slam) return;
    slam.t += dt;
    const wind = -0.35;
    const windZ = -1.35;
    const windY = 0.15;
    const impact = 2.38;
    const impactZ = 0;
    const impactY = 0.72;
    if (slam.phase === "windup") {
      const u = Math.min(1, slam.t / slam.windup);
      const e = u * u * (3 - 2 * u);
      this._poseBossSlam(-0.15 + (wind + 0.15) * e, -0.22 * e, windZ * e, windY * e);
      if (slam.t >= slam.windup) {
        slam.phase = "swing";
        slam.t = 0;
      }
    } else if (slam.phase === "swing") {
      const u = Math.min(1, slam.t / slam.swing);
      const e = u * u;
      this._poseBossSlam(wind + (impact - wind) * e, -0.22 + 0.58 * e, windZ + (impactZ - windZ) * e, windY + (impactY - windY) * e);
      if (slam.t >= slam.swing) {
        slam.phase = "hold";
        slam.t = 0;
        if (!slam.impacted) {
          slam.impacted = true;
          this._impactBossSlam();
        }
      }
    } else if (slam.phase === "hold") {
      this._poseBossSlam(impact, 0.36, impactZ, impactY);
      if (slam.t >= slam.hold) {
        slam.phase = "recover";
        slam.t = 0;
      }
    } else {
      const u = Math.min(1, slam.t / slam.recover);
      this._poseBossSlam(impact + (-0.15 - impact) * u, 0.36 * (1 - u), impactZ * (1 - u), impactY * (1 - u));
      if (slam.t >= slam.recover) {
        this._poseBossSlam(-0.15, 0, 0, 0);
        this.boss.slam = null;
      }
    }
  }

  _impactBossSlam() {
    const boss = this.boss;
    if (!boss) return;
    const s = boss.scale || 1.2;
    // Blade tip lands on the flagstones in front of the boss at ~140° arm swing.
    let strikeX = boss.x + (-1.24) * s - s * 1.6;
    let strikeZ = boss.z + s * 1.15;
    if (boss.weaponArm) {
      boss.weaponArm.updateWorldMatrix(true, true);
      const axe = boss.weaponArm.children[0];
      if (axe && axe.geometry && axe.geometry.attributes.position) {
        const pos = axe.geometry.attributes.position;
        const tmp = new THREE.Vector3();
        let sx = 0, sz = 0, n = 0;
        for (let i = 0; i < pos.count; i++) {
          if (!(pos.getZ(i) > 1.35 && pos.getY(i) > 1.0)) continue;
          tmp.set(pos.getX(i), pos.getY(i), pos.getZ(i));
          axe.localToWorld(tmp);
          sx += tmp.x; sz += tmp.z; n++;
        }
        if (n) {
          strikeX = sx / n;
          strikeZ = sz / n;
        }
      }
    }
    const strike = { x: strikeX, y: 0.06, z: strikeZ };

    // Blast the citadel garrison out of the strike lane so the blade hitting the flagstones stays visible.
    for (const en of this.enemies) {
      if (!en.alive || !en.isGarrison) continue;
      const side = en.x >= strike.x ? 1 : -1;
      const push = 3.4 + Math.random() * 1.8;
      en.x = side * Math.min(6.1, Math.max(Math.abs(en.x) + push, 3.6));
      en.z -= 0.4 + Math.random() * 0.8;
    }

    sound.playBossSlam(!!boss.titan);
    this._triggerShake(boss.titan ? 0.7 : 0.45, boss.titan ? 1.15 : 0.75);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 2.7, 48),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(3.4, 2.1, 0.55),
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
        toneMapped: false,
        depthWrite: false,
        depthTest: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(strike.x, 0.12, strike.z);
    ring.renderOrder = 8;

    const crack = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 20),
      new THREE.MeshBasicMaterial({
        color: 0x2a1a12,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        depthTest: false,
      })
    );
    crack.rotation.x = -Math.PI / 2;
    crack.position.set(strike.x, 0.09, strike.z);
    crack.renderOrder = 7;
    crack.scale.setScalar(1.6);

    const flash = new THREE.Mesh(
      new THREE.CircleGeometry(0.7, 18),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(4.2, 2.8, 0.85),
        transparent: true,
        opacity: 1,
        toneMapped: false,
        depthWrite: false,
        depthTest: true,
      })
    );
    flash.rotation.x = -Math.PI / 2;
    flash.position.set(strike.x, 0.14, strike.z);
    flash.renderOrder = 9;
    flash.scale.setScalar(0.85);
    flash.material.opacity = 0.55;

    const group = new THREE.Group();
    group.add(ring, crack, flash);
    this.scene.add(group);
    const crackMat = new THREE.MeshBasicMaterial({
      color: 0x1c120c,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      depthTest: false,
    });
    for (let i = 0; i < 7; i++) {
      const spoke = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 2.4 + (i % 3) * 0.5), crackMat);
      spoke.rotation.x = -Math.PI / 2;
      spoke.rotation.z = (i / 7) * Math.PI * 2;
      spoke.position.set(strike.x, 0.1, strike.z);
      spoke.renderOrder = 7;
      group.add(spoke);
    }
    this.slamFx.push({ group, ring, crack, flash, life: 1.15, maxLife: 1.15, dramatic: !!boss.titan });

    const debris = boss.titan ? 42 : 26;
    this._spawnParticles(strike.x, 0.3, strike.z, debris, 0xb7a48a, 11, true);
    this._spawnParticles(strike.x, 0.4, strike.z, boss.titan ? 28 : 16, 0xff9f1c, 10);
    this._spawnParticles(strike.x, 0.5, strike.z, boss.titan ? 18 : 10, 0xd6d3d1, 6);

    const slamFrac = boss.titan ? 0.13 : ((this.extraBosses && this.extraBosses.length) ? 0.11 : 0.08);
    const slamCap = boss.titan ? 16 : 10;
    const loss = Math.max(1, Math.min(Math.ceil(this.squadCount * slamFrac), slamCap));
    const from = [];
    const vis = Math.min(this.squadCount, 80);
    for (let i = 0; i < Math.min(loss, vis); i++) {
      const col = (i % 5) - 2;
      const row = Math.floor(i / 5);
      from.push({
        x: this.playerX + col * 0.72,
        y: 0.4,
        z: this.playerZ + row * 0.7,
      });
    }
    this.squadCount = Math.max(0, this.squadCount - loss);
    this._spawnFlyingKnights(from, strike);
    this.ui.spawnFloatText(boss.titan ? `⚔️ TITAN SLAM -${loss}!` : `⚔️ AXE SLAM -${loss}!`, "#fb7185");
    this.lastSlam = {
      strike,
      loss,
      flyingSpawned: from.length,
      weaponAngle: boss.weaponArm ? +boss.weaponArm.rotation.x.toFixed(3) : null,
    };
    if (this.squadCount <= 0) this._triggerDefeat();
  }

  _spawnFlyingKnights(origins, strike) {
    for (let i = 0; i < origins.length; i++) {
      if (this.flyingKnights.length >= 48) this.flyingKnights.shift();
      const o = origins[i];
      const side = (i % 2 === 0 ? -1 : 1);
      const outward = 16 + Math.random() * 7;
      this.flyingKnights.push({
        x: o.x,
        y: o.y + 0.6,
        z: o.z,
        vx: side * outward + (Math.random() - 0.5) * 2.2,
        vy: 13.5 + Math.random() * 4.5,
        vz: 3.2 + Math.random() * 4.5, // backward, away from the boss, plus outward
        rx: Math.random() * 6,
        ry: Math.random() * 6,
        rz: Math.random() * 6,
        vrx: (Math.random() - 0.5) * 14,
        vry: (Math.random() - 0.5) * 12,
        vrz: (Math.random() - 0.5) * 16,
        scale: 0.9,
      });
    }
  }

  _updateFlyingKnights(dt) {
    if (!this.flyingKnights) this.flyingKnights = [];
    for (let i = this.flyingKnights.length - 1; i >= 0; i--) {
      const k = this.flyingKnights[i];
      k.vy -= 20 * dt;
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      k.z += k.vz * dt;
      k.rx += k.vrx * dt;
      k.ry += k.vry * dt;
      k.rz += k.vrz * dt;
      if (k.y < -25) this.flyingKnights.splice(i, 1);
    }
  }

  _updateSlamFx(dt) {
    if (!this.slamFx) this.slamFx = [];
    for (let i = this.slamFx.length - 1; i >= 0; i--) {
      const fx = this.slamFx[i];
      fx.life -= dt;
      const u = 1 - Math.max(0, fx.life) / fx.maxLife;
      const grow = 1 + u * (fx.dramatic ? 7.5 : 5.2);
      fx.ring.scale.setScalar(grow);
      fx.ring.material.opacity = Math.max(0, 0.95 * (1 - u));
      fx.flash.scale.setScalar(1 + u * 2.4);
      fx.flash.material.opacity = Math.max(0, 0.9 * (1 - u * 1.4));
      fx.crack.material.opacity = Math.max(0, 0.72 * (1 - u * 0.7));
      if (fx.life <= 0) {
        this.scene.remove(fx.group);
        this.slamFx.splice(i, 1);
      }
    }
  }

  _syncInstances() {
    // 1. Blue Squad Phalanx (up to MAX_BLUE_INSTANCES visible knights)
    const visBlue = Math.min(MAX_BLUE_INSTANCES, Math.max(0, this.squadCount));
    const cols = Math.min(9, Math.max(2, Math.ceil(Math.sqrt(visBlue) * 1.15)));
    const spacingX = visBlue > 60 ? 0.68 : 0.92;
    const spacingZ = visBlue > 60 ? 0.78 : 1.05;

    for (let i = 0; i < visBlue; i++) {
      const row = Math.floor(i / cols);
      const col = (i % cols) - (Math.min(cols, visBlue - row * cols) - 1) * 0.5;
      const kx = Math.max(-PLAY_HALF - 0.6, Math.min(PLAY_HALF + 0.6, this.playerX + col * spacingX));
      const kz = this.playerZ + row * spacingZ;
      const bob = this.state === "playing" ? Math.abs(Math.sin(this.time * 10 + i * 0.7)) * 0.14 : 0;
      this._dummy.position.set(kx, bob, kz);
      this._dummy.rotation.set(0, 0, Math.sin(this.time * 10 + i * 0.7) * 0.05);
      this._dummy.scale.setScalar(visBlue > 100 ? 0.78 : 0.92);
      this._dummy.updateMatrix();
      this.blueInstanced.setMatrixAt(i, this._dummy.matrix);
    }
    this.blueInstanced.count = visBlue;
    this.blueInstanced.instanceMatrix.needsUpdate = true;

    let fIdx = 0;
    for (const k of this.flyingKnights || []) {
      if (fIdx >= 48) break;
      this._dummy.position.set(k.x, k.y, k.z);
      this._dummy.rotation.set(k.rx, k.ry, k.rz);
      this._dummy.scale.setScalar(k.scale);
      this._dummy.updateMatrix();
      this.flyInstanced.setMatrixAt(fIdx++, this._dummy.matrix);
    }
    if (this.flyInstanced) {
      this.flyInstanced.count = fIdx;
      this.flyInstanced.instanceMatrix.needsUpdate = true;
    }

    // 2. Red Horde InstancedMesh
    let rIdx = 0;
    for (const en of this.enemies) {
      if (!en.alive || rIdx >= MAX_RED_INSTANCES) continue;
      // Only render enemies within reasonable sightline
      if (en.z < this.playerZ - 140 || en.z > this.playerZ + 18) continue;
      const bob = Math.abs(Math.sin(this.time * 8.5 + en.phase)) * 0.12;
      this._dummy.position.set(en.x, bob, en.z);
      this._dummy.rotation.set(0, 0, Math.sin(this.time * 8.5 + en.phase) * 0.06);
      this._dummy.scale.setScalar(0.9);
      this._dummy.updateMatrix();
      this.redInstanced.setMatrixAt(rIdx, this._dummy.matrix);
      this._color.set(en.armored ? 0x6b7280 : 0xffffff);
      this.redInstanced.setColorAt(rIdx, this._color);
      rIdx++;
    }
    if (this.redInstanced.instanceColor) this.redInstanced.instanceColor.needsUpdate = true;
    this.redInstanced.count = rIdx;
    this.redInstanced.instanceMatrix.needsUpdate = true;

    // 3. Projectiles
    let bIdx = 0;
    for (const b of this.bolts) {
      if (!b.alive || bIdx >= MAX_BOLTS) continue;
      this._dummy.position.set(b.x, b.y, b.z);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.set(b.rad / 0.08, b.rad / 0.08, b.len / 2.5);
      this._dummy.updateMatrix();
      this.boltInstanced.setMatrixAt(bIdx++, this._dummy.matrix);
    }
    this.boltInstanced.count = bIdx;
    this.boltInstanced.instanceMatrix.needsUpdate = true;

    // 4. Particles / Splinters
    let pIdx = 0;
    for (const p of this.particles) {
      if (pIdx >= MAX_PARTICLES) break;
      const fade = Math.max(0.1, p.life / p.maxLife);
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(p.rx, p.ry, 0);
      this._dummy.scale.set(p.sx * fade, p.sy * fade, p.sz * fade);
      this._dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(pIdx, this._dummy.matrix);
      this.particleInstanced.setColorAt(pIdx, p.color);
      pIdx++;
    }
    this.particleInstanced.count = pIdx;
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) this.particleInstanced.instanceColor.needsUpdate = true;
  }

  _triggerShake(duration, mag) {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  _updateCamera(dt) {
    // Comfortable rear-overhead sightline matching the Option 1 Iron Bridge mockup!
    // Keeps the entire gleaming blue knight phalanx framed in the lower-third on both desktop & mobile.
    const isPortrait = window.innerHeight > window.innerWidth;
    const baseDist = isPortrait ? 23.0 : 22.0;
    const baseHeight = isPortrait ? 17.2 : 14.2;
    const lookAheadZ = isPortrait ? 16.0 : 14.0;
    const zDist = baseDist * this.zoom;
    const yHeight = baseHeight * this.zoom;

    let sx = 0, sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      sx = (Math.random() - 0.5) * this.shakeMag;
      sy = (Math.random() - 0.5) * this.shakeMag;
    }

    const desiredX = this.playerX * 0.26 + sx;
    const desiredY = yHeight + sy;
    const desiredZ = this.playerZ + zDist;

    this.camera.position.x += (desiredX - this.camera.position.x) * Math.min(1, dt * 8 + 0.12);
    this.camera.position.y += (desiredY - this.camera.position.y) * Math.min(1, dt * 8 + 0.12);
    this.camera.position.z += (desiredZ - this.camera.position.z) * Math.min(1, dt * 10 + 0.18);
    this.camera.lookAt(this.playerX * 0.16, 1.5, this.playerZ - lookAheadZ);

    // Move sun shadow frustum smoothly along with player
    this.sun.position.set(28, 46, this.playerZ + 18);
    this.sun.target.position.set(0, 0, this.playerZ - 22);
    this.sun.target.updateMatrixWorld();
  }

  _triggerVictory() {
    if (this.state === "victory") return;
    this.state = "victory";
    sound.playVictory();

    // Star rating: 3 stars if >= 25 knights left, 2 stars if >= 10, else 1 star
    const starsEarned = this.squadCount >= 25 ? 3 : (this.squadCount >= 10 ? 2 : 1);
    if (this.isEndless) {
      if (this.endlessWave > this.bestEndlessWave) {
        this.bestEndlessWave = this.endlessWave;
        localStorage.setItem("ironBridge_endlessBest", String(this.bestEndlessWave));
      }
    } else {
      const key = String(this.levelData.id);
      this.stars[key] = Math.max(this.stars[key] || 0, starsEarned);
      localStorage.setItem("ironBridge_stars", JSON.stringify(this.stars));
    }

    this.ui.showVictory({
      level: this.levelData,
      starsEarned,
      squadRemaining: this.squadCount,
      maxSquad: this.maxSquadThisRun,
      kills: this.killsThisRun,
      isEndless: this.isEndless,
      endlessWave: this.endlessWave,
    });
  }

  _triggerDefeat() {
    if (this.state === "defeat" || this.state === "victory") return;
    this.state = "defeat";
    sound.playDefeat();
    this.ui.showDefeat({
      level: this.levelData,
      kills: this.killsThisRun,
      maxSquad: this.maxSquadThisRun,
      bossHpLeft: this.boss ? Math.ceil(this.boss.hp) : 0,
    });
  }

  getHudState() {
    const totalStars = Object.values(this.stars).reduce((a, b) => a + b, 0);
    return {
      levelId: this.levelData.id,
      levelName: this.levelData.name,
      isEndless: this.isEndless,
      squadCount: this.squadCount,
      weapon: WEAPONS[this.weaponId] || WEAPONS[0],
      boss: this.boss ? {
        name: this.boss.name,
        hp: Math.max(0, Math.ceil(this.boss.hp)),
        maxHp: this.boss.maxHp,
        alive: this.boss.alive,
      } : null,
      gfxMode: this.gfxMode,
      zoom: this.zoom,
      totalStars,
      progress: this.levelData && this.levelData.siege && this.siege
        ? Math.min(1, (this.siege.killed + (this.boss ? (1 - Math.max(0, this.boss.hp) / Math.max(1, this.boss.maxHp)) * 40 : 0)) / Math.max(1, this.siege.quota + 40))
        : Math.min(1, Math.max(0, -this.playerZ / Math.max(1, this.levelData.bridgeLength))),
    };
  }

  getDebugState() {
    return {
      state: this.state,
      hdriLoaded: this.hdriLoaded,
      assetsReady: this.assetsReady,
      gfxMode: this.gfxMode,
      zoom: this.zoom,
      levelId: this.levelData.id,
      levelName: this.levelData.name,
      squadCount: this.squadCount,
      weaponId: this.weaponId,
      playerX: +this.playerX.toFixed(2),
      playerZ: +this.playerZ.toFixed(2),
      kills: this.killsThisRun,
      gatesCrossed: this.gatesCrossedThisRun,
      barricadesRemaining: this.barricades.filter((b) => !b.destroyed).length,
      barricadesTotal: this.barricades.length,
      bossHp: this.boss ? Math.ceil(this.boss.hp) : 0,
      siege: this.siege ? {
        barrierHp: this.siege.barrier ? Math.ceil(this.siege.barrier.hp) : null,
        barrierBroken: !!this.siege.barrierBroken,
        goldHeld: this.siege.goldGates.filter((g) => g.held && !g.taken).length,
        goldReleased: this.siege.goldGates.filter((g) => !g.held && !g.taken).length,
        leftAlive: this.siege.leftGates.filter((g) => !g.taken).length,
        leftSample: this.siege.leftGates.filter((g) => !g.taken).slice(0, 3).map((g) => ({ z: +g.z.toFixed(2), label: g.op === "-" ? "-" + g.val : "+" + g.val })),
        goldSample: this.siege.goldGates.filter((g) => !g.taken).slice(0, 3).map((g) => ({ z: +g.z.toFixed(2), held: g.held, op: g.op, val: g.val })),
        hordeAlive: this.enemies.filter((e) => e.alive).length,
        killed: this.siege.killed,
        spawned: this.siege.spawned,
        quota: this.siege.quota,
      } : null,
      flyingKnights: (this.flyingKnights || []).length,
      flying: (this.flyingKnights || []).map((k) => ({ x: +k.x.toFixed(2), y: +k.y.toFixed(2), z: +k.z.toFixed(2) })),
      slamPhase: this.boss && this.boss.slam ? this.boss.slam.phase : null,
      weaponAngle: this.boss && this.boss.weaponArm ? +this.boss.weaponArm.rotation.x.toFixed(3) : null,
      lastSlam: this.lastSlam || null,
      slamFx: (this.slamFx || []).length,
      twinBosses: (this.extraBosses || []).length,
      movingGates: this.gates.filter((g) => g.moveAmp).length,
      armoredBarricades: this.barricades.filter((b) => b.armored).length,
      boulders: this.barrels.filter((b) => b.boulder).length,
      armoredVaults: this.gates.filter((g) => g.kind === "vault" && g.armored).length,
      armoredEnemies: this.enemies.filter((e) => e.armored).length,
      bossMaxHp: this.boss ? this.boss.maxHp : 0,
      modelsLoaded: Object.fromEntries(Object.entries(this.models).map(([k, v]) => [k, !!v])),
      texturesLoaded: Object.fromEntries(Object.entries(this.textures).map(([k, v]) => [k, !!v])),
      gates: this.gates.map((g) => ({ kind: g.kind, op: g.op, val: g.val, x: g.x, z: g.z, triggered: g.triggered })),
    };
  }

  _render() {
    if (this.gfxMode === "ULTRA" && this.post) {
      const p = this.post;
      // 1. Render HDR scene into HalfFloat sceneRT (disable built-in tonemapping so composite shader does ACES + sRGB!)
      const prevTM = this.renderer.toneMapping;
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.renderer.setRenderTarget(p.sceneRT);
      this.renderer.render(this.scene, this.camera);

      // 2. Bright-pass extract
      p.quad.material = p.brightMat;
      this.renderer.setRenderTarget(p.bloomRT1);
      this.renderer.render(p.quadScene, p.quadCam);

      // 3. Horizontal + Vertical Gaussian blur
      p.quad.material = p.blurHMat;
      this.renderer.setRenderTarget(p.bloomRT2);
      this.renderer.render(p.quadScene, p.quadCam);

      p.quad.material = p.blurVMat;
      this.renderer.setRenderTarget(p.bloomRT1);
      this.renderer.render(p.quadScene, p.quadCam);

      // 4. Composite + ACES Filmic + sRGB gamma encode to screen
      p.quad.material = p.compositeMat;
      this.renderer.setRenderTarget(null);
      this.renderer.render(p.quadScene, p.quadCam);
      this.renderer.toneMapping = prevTM;
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    }
  }

  _loop() {
    let last = performance.now();
    const tick = (now) => {
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      this._update(dt);
      this._render();
    };
    requestAnimationFrame(tick);
  }
}
