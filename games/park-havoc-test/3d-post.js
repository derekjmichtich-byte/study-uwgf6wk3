// Park Havoc 3D v2.0.0 — MAYDAY-Style Bodycam WebGL2 Post-Processing Pipeline
// SSAO + Selective HDR Bloom + Motion Blur + Sun Shafts + Optical Barrel Lens + CA + Vignette + Film Grain + Lottes Tonemap + FXAA + CAM DISCONNECTED Static
import * as THREE from "three";

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Pass 1: Depth-based Screen-Space Ambient Occlusion (SSAO)
const SSAO_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDepth;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;
varying vec2 vUv;

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  float rawD = texture2D(tDepth, vUv).r;
  if (rawD >= 0.9995) {
    gl_FragColor = vec4(1.0);
    return;
  }
  float centerD = linearizeDepth(rawD);
  if (centerD < 1.35) { gl_FragColor = vec4(1.0); return; }
  vec2 texel = 1.0 / uResolution;
  float angle = hash12(vUv * uResolution) * 6.2831853;
  float radius = clamp(18.0 / max(1.5, centerD), 2.5, 16.0);

  float occ = 0.0;
  const int SAMPLES = 8;
  for (int i = 0; i < SAMPLES; i++) {
    float fi = float(i) + 0.5;
    float a = angle + fi * 2.3999632; // golden angle
    float r = radius * sqrt(fi / float(SAMPLES));
    vec2 suv = clamp(vUv + vec2(cos(a), sin(a)) * r * texel, 0.002, 0.998);
    float sd = linearizeDepth(texture2D(tDepth, suv).r);
    float diff = centerD - sd;
    float rangeCheck = smoothstep(0.0, 1.0, 2.2 / (abs(diff) + 0.35));
    occ += smoothstep(0.05, 0.65, diff) * rangeCheck;
  }
  float ao = 1.0 - clamp((occ / float(SAMPLES)) * 0.72, 0.0, 0.62);
  gl_FragColor = vec4(ao, ao, ao, 1.0);
}
`;

// Pass 2: Selective HDR Bloom Threshold
const BLOOM_THRESH_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform float uThreshold;
varying vec2 vUv;

void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float soft = smoothstep(uThreshold, uThreshold + 0.65, luma);
  vec3 outC = c * soft * 0.85;
  gl_FragColor = vec4(min(outC, vec3(4.0)), 1.0);
}
`;

// Pass 3: Separable 9-tap Gaussian Blur
const BLUR_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform vec2 uDir;
varying vec2 vUv;

void main() {
  vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
  sum += texture2D(tDiffuse, vUv + uDir * 1.384615).rgb * 0.316216;
  sum += texture2D(tDiffuse, vUv - uDir * 1.384615).rgb * 0.316216;
  sum += texture2D(tDiffuse, vUv + uDir * 3.230769).rgb * 0.070270;
  sum += texture2D(tDiffuse, vUv - uDir * 3.230769).rgb * 0.070270;
  gl_FragColor = vec4(sum, 1.0);
}
`;

// Pass 4: Master Bodycam Optical Composite + Motion Blur + Sun Glow + Lottes Filmic Tonemap + Grain + Sharpen + FXAA + Death Static
const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform sampler2D tBloom;
uniform sampler2D tSSAO;
uniform vec2 uResolution;
uniform float uTime;
uniform float uBodycam;       // 1.0 = full FP bodycam, 0.42 = lighter TP, 0.0 = off
uniform float uUseSSAO;       // 1.0 ULTRA, 0.0 STD
uniform float uUseBloom;      // 1.0 ULTRA, 0.0 STD
uniform vec2 uMotionVec;      // camera angular velocity only
uniform float uMotionBlur;    // 0 = off
uniform vec2 uSunScreenPos;   // sun 0..1 screen pos
uniform float uSunVisible;    // 0..1 sun facing factor
uniform float uDamagePulse;   // 0..1 red impact pulse
uniform float uDeadStatic;    // 0..1 CAM DISCONNECTED static
uniform float uExposure;
uniform float uMapPreset;
uniform float uAdsAmount;
varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Optical barrel / fisheye warp
vec2 distortUv(vec2 uv, float strength) {
  if (strength <= 0.001) return uv;
  vec2 c = uv * 2.0 - 1.0;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 ca = vec2(c.x * min(1.0, aspect), c.y / max(1.0, aspect));
  float r2 = dot(c, c);
  float k1 = 0.072 * strength;
  float k2 = 0.018 * strength;
  float f = 1.0 + k1 * r2 + k2 * r2 * r2;
  // Slightly zoom in so edges stay filled cleanly
  vec2 d = c * f / (1.0 + 0.10 * strength);
  return d * 0.5 + 0.5;
}

// Lottes filmic tonemapper (rich contrast + warm highlight rolloff like MAYDAY)
vec3 lottesTonemap(vec3 x) {
  const vec3 a = vec3(1.45);
  const vec3 d = vec3(0.977);
  const vec3 hdrMax = vec3(7.0);
  const vec3 midIn = vec3(0.18);
  const vec3 midOut = vec3(0.267);
  const vec3 b = (-pow(midIn, a) + pow(hdrMax, a) * midOut) / ((pow(hdrMax, a * d) - pow(midIn, a * d)) * midOut);
  const vec3 c = (pow(hdrMax, a * d) * pow(midIn, a) - pow(hdrMax, a) * pow(midIn, a * d) * midOut) / ((pow(hdrMax, a * d) - pow(midIn, a * d)) * midOut);
  return pow(max(x, 0.0), a) / (pow(max(x, 0.0), a * d) * b + c);
}

vec3 sampleScene(vec2 uv) {
  vec3 col = texture2D(tDiffuse, uv).rgb;
  if (uUseSSAO > 0.5) {
    float ao = texture2D(tSSAO, uv).r;
    col *= mix(1.0, ao, 0.85);
  }
  if (uUseBloom > 0.5) {
    col += texture2D(tBloom, uv).rgb * mix(0.62, 0.44, uMapPreset);
  }
  return col;
}

void main() {
  vec2 uv = distortUv(vUv, uBodycam);

  // Outer lens hood border for barrel distortion
  float edgeMask = 1.0;
  if (uBodycam > 0.01) {
    vec2 c = vUv * 2.0 - 1.0;
    float cornerR = length(c * vec2(0.92, 0.96));
    edgeMask = 1.0 - smoothstep(1.18 - 0.14 * uBodycam, 1.38 - 0.08 * uBodycam, cornerR);
  }
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // Chromatic aberration (radial toward lens edges)
  vec2 fromCenter = uv - 0.5;
  float rDist = length(fromCenter);
  float caAmt = (0.0028 * uBodycam + uDamagePulse * 0.006) * rDist;
  vec2 caDir = fromCenter * caAmt;

  vec3 col;
  if (caAmt > 0.0001) {
    col.r = sampleScene(clamp(uv + caDir, 0.001, 0.999)).r;
    col.g = sampleScene(uv).g;
    col.b = sampleScene(clamp(uv - caDir, 0.001, 0.999)).b;
  } else {
    col = sampleScene(uv);
  }

  // Subtle directional motion blur on fast turns / explosions
  // Velocity-based motion blur: zero when the camera is still, subtle when turning.
  // Motion blur is opt-in, rotation-only, and capped at about 1/4 of the old strength.
  float mLen = length(uMotionVec);
  if (uMotionBlur > 0.001 && mLen > 0.010) {
    float mbAmt = smoothstep(0.010, 0.040, mLen) * uMotionBlur;
    vec2 stepV = clamp(uMotionVec, vec2(-0.0015), vec2(0.0015)) * mbAmt;
    vec3 mb = col * 0.84;
    mb += sampleScene(clamp(uv + stepV, 0.001, 0.999)) * 0.08;
    mb += sampleScene(clamp(uv - stepV, 0.001, 0.999)) * 0.08;
    col = mix(col, mb, mbAmt * 0.28);
  }

  // Subtle unsharp-mask micro-contrast (bodycam sensor crispness)
  vec2 texel = 1.0 / uResolution;
  vec3 blurN = (
    texture2D(tDiffuse, uv + vec2(texel.x, 0.0)).rgb +
    texture2D(tDiffuse, uv - vec2(texel.x, 0.0)).rgb +
    texture2D(tDiffuse, uv + vec2(0.0, texel.y)).rgb +
    texture2D(tDiffuse, uv - vec2(0.0, texel.y)).rgb
  ) * 0.25;
  // Light FXAA-style edge blend if high local luma contrast
  float lC = dot(col, vec3(0.299, 0.587, 0.114));
  float lN = dot(blurN, vec3(0.299, 0.587, 0.114));
  float edge = smoothstep(0.08, 0.28, abs(lC - lN));
  col = mix(col + (col - blurN) * (0.16 * (0.4 + 0.6 * uBodycam)), mix(col, blurN, 0.22), edge * 0.5);

  // Golden-hour volumetric atmospheric sun glow
  if (uSunVisible > 0.01) {
    float aspect = uResolution.x / max(1.0, uResolution.y);
    vec2 dSun = (uv - uSunScreenPos) * vec2(aspect, 1.0);
    float distSun = length(dSun);
    float halo = exp(-distSun * 2.6) * 0.28 + exp(-distSun * 7.5) * 0.22;
    col += vec3(1.0, 0.78, 0.48) * halo * uSunVisible;
  }

  // Exposure + Lottes filmic tonemap
  col *= uExposure;
  col = lottesTonemap(col);

  // Golden-hour bodycam cinematic color grade (warm sunlit highlights, crisp cool-teal deep shadows)
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 shadowTint = mix(vec3(0.95, 0.98, 1.04), vec3(0.93, 0.95, 1.00), uMapPreset);
  vec3 highTint   = mix(vec3(1.06, 1.01, 0.94), vec3(1.08, 1.01, 0.91), uMapPreset);
  col *= mix(shadowTint, highTint, smoothstep(0.16, 0.76, luma));
  col = mix(vec3(luma), col, mix(1.14, 0.94, uMapPreset));
  col = clamp((col - 0.5) * mix(1.16, 1.06, uMapPreset) + mix(0.48, 0.495, uMapPreset), 0.0, 1.0);
  col = max(col, vec3(0.020, 0.023, 0.028) * uMapPreset);
  col = clamp(col, 0.0, 1.0);

  // Optical cos^4 lens vignette
  float vig = pow(max(0.0, 1.0 - rDist * rDist * (0.48 + 0.55 * uBodycam)), 1.35);
  col *= mix(1.0, vig, 0.38 + 0.18 * uBodycam);
  col *= edgeMask;

  // Damage vignette pulse
  if (uDamagePulse > 0.005) {
    float dmgRing = smoothstep(0.25, 0.95, rDist) * uDamagePulse;
    col = mix(col, vec3(0.85, 0.08, 0.08), dmgRing * 0.58);
  }

  if (uAdsAmount > 0.01) {
    float adsVig = smoothstep(0.32, 0.95, rDist) * uAdsAmount;
    col *= (1.0 - adsVig * 0.34);
  }
  float grainAmt = max(0.019 * uBodycam, 0.012 * uMapPreset);
  if (grainAmt > 0.002) {
    float grain = (hash12(vUv * uResolution + fract(uTime * 17.3) * 100.0) - 0.5) * grainAmt;
    col += grain * (1.15 - luma * 0.5);
  }

  // CAM DISCONNECTED death static & VHS horizontal glitch
  if (uDeadStatic > 0.01) {
    float scanLine = sin(vUv.y * uResolution.y * 1.35 + uTime * 38.0) * 0.08;
    float band = smoothstep(0.92, 0.99, sin(vUv.y * 14.0 - uTime * 9.0));
    float noise = hash12(vec2(floor(vUv.x * 320.0), floor(vUv.y * 180.0)) + fract(uTime * 43.7) * 512.0);
    vec3 statCol = vec3(noise * 0.72 + band * 0.25 + scanLine);
    col = mix(col * 0.25, statCol, uDeadStatic * 0.86);
  }

  // Linear -> sRGB encoding
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(col, 1.0);
}
`;

export class BodycamPostPipeline {
  constructor(renderer, { tier = "ultra" } = {}) {
    this.renderer = renderer;
    this.tier = tier === "std" ? "std" : "ultra";
    this.bodycamEnabled = false;
    this.mapPreset = "shipyard";
    this.adsAmount = 0.0;
    this._adaptExposure = 1.08;
    this.width = 1;
    this.height = 1;

    // Detect half-float render target support cleanly
    const gl = renderer.getContext();
    const hasHalfFloat = renderer.capabilities.isWebGL2 &&
      (gl.getExtension("EXT_color_buffer_half_float") || gl.getExtension("EXT_color_buffer_float"));
    this.rtType = hasHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

    this.sceneRT = null;
    this.ssaoRT = null;
    this.bloomRT1 = null;
    this.bloomRT2 = null;
    this.viewmodelRT = null;
    this.overlayMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: `
        precision highp float;
        uniform sampler2D tView;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(tView, vUv);
          if (c.a < 0.02) discard;
          gl_FragColor = vec4(pow(clamp(c.rgb, 0.0, 1.0), vec3(1.0/2.2)), c.a);
        }
      `,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { tView: { value: null } },
    });

    this.fsScene = new THREE.Scene();
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);

    this.ssaoMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: SSAO_FRAG,
      uniforms: {
        tDepth: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uNear: { value: 0.15 },
        uFar: { value: 520.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.bloomThreshMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_THRESH_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uThreshold: { value: 1.35 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uDir: { value: new THREE.Vector2(0, 0) },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        tBloom: { value: null },
        tSSAO: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uBodycam: { value: 0.0 },
        uUseSSAO: { value: 1.0 },
        uUseBloom: { value: 1.0 },
        uMotionVec: { value: new THREE.Vector2(0, 0) },
        uMotionBlur: { value: 0.0 },
        uSunScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
        uSunVisible: { value: 0.0 },
        uDamagePulse: { value: 0.0 },
        uDeadStatic: { value: 0.0 },
        uExposure: { value: 1.08 },
        uMapPreset: { value: 1.0 },
        uAdsAmount: { value: 0.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.fsQuad = new THREE.Mesh(quadGeo, this.compositeMat);
    this.fsQuad.frustumCulled = false;
    this.fsScene.add(this.fsQuad);

    this.setSize(window.innerWidth, window.innerHeight);
  }

  setMapPreset(preset) {
    this.mapPreset = preset === "park" ? "park" : "shipyard";
    const isShip = this.mapPreset === "shipyard";
    this.compositeMat.uniforms.uMapPreset.value = isShip ? 1.0 : 0.0;
    this.bloomThreshMat.uniforms.uThreshold.value = isShip ? 1.42 : 1.35;
  }

  setTier(tier) {
    this.tier = tier === "std" ? "std" : "ultra";
    this.setSize(this.width, this.height);
  }

  setSize(cssW, cssH) {
    this.width = Math.max(1, Math.floor(cssW));
    this.height = Math.max(1, Math.floor(cssH));
    const dpr = this.renderer.getPixelRatio();
    const rw = Math.max(1, Math.floor(this.width * dpr));
    const rh = Math.max(1, Math.floor(this.height * dpr));

    if (this.sceneRT) this.sceneRT.dispose();
    if (this.ssaoRT) this.ssaoRT.dispose();
    if (this.bloomRT1) this.bloomRT1.dispose();
    if (this.bloomRT2) this.bloomRT2.dispose();
    if (this.viewmodelRT) this.viewmodelRT.dispose();

    const depthTex = new THREE.DepthTexture(rw, rh);
    depthTex.type = THREE.UnsignedIntType;

    this.sceneRT = new THREE.WebGLRenderTarget(rw, rh, {
      type: this.rtType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      depthTexture: depthTex,
    });

    const halfW = Math.max(1, Math.floor(rw * 0.5));
    const halfH = Math.max(1, Math.floor(rh * 0.5));
    this.ssaoRT = new THREE.WebGLRenderTarget(halfW, halfH, {
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.bloomRT1 = new THREE.WebGLRenderTarget(halfW, halfH, {
      type: this.rtType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.bloomRT2 = new THREE.WebGLRenderTarget(halfW, halfH, {
      type: this.rtType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });

    this.ssaoMat.uniforms.uResolution.value.set(halfW, halfH);
    this.compositeMat.uniforms.uResolution.value.set(rw, rh);
    this.viewmodelRT = new THREE.WebGLRenderTarget(rw, rh, {
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      samples: this.tier === "ultra" ? 4 : 2,
    });
  }

  render(scene, camera, opts = {}) {
    const isUltra = this.tier === "ultra";
    const {
      time = 0,
      camMode = "fp",
      motionX = 0,
      motionY = 0,
      sunDir = null,
      damagePulse = 0,
      deadStatic = 0,
      scoped = false,
    } = opts;

    // 1. Render main 3D scene into offscreen HDR target
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.clear();
    this.renderer.render(scene, camera);

    // 2. ULTRA: Depth-based SSAO
    if (isUltra) {
      this.ssaoMat.uniforms.tDepth.value = this.sceneRT.depthTexture;
      this.ssaoMat.uniforms.uNear.value = camera.near;
      this.ssaoMat.uniforms.uFar.value = camera.far;
      this.fsQuad.material = this.ssaoMat;
      this.renderer.setRenderTarget(this.ssaoRT);
      this.renderer.render(this.fsScene, this.fsCam);

      // 3. ULTRA: Selective HDR Bloom (threshold + H blur + V blur)
      this.bloomThreshMat.uniforms.tDiffuse.value = this.sceneRT.texture;
      this.fsQuad.material = this.bloomThreshMat;
      this.renderer.setRenderTarget(this.bloomRT1);
      this.renderer.render(this.fsScene, this.fsCam);

      const bx = 1.65 / this.bloomRT1.width;
      const by = 1.65 / this.bloomRT1.height;
      this.blurMat.uniforms.tDiffuse.value = this.bloomRT1.texture;
      this.blurMat.uniforms.uDir.value.set(bx, 0);
      this.fsQuad.material = this.blurMat;
      this.renderer.setRenderTarget(this.bloomRT2);
      this.renderer.render(this.fsScene, this.fsCam);

      this.blurMat.uniforms.tDiffuse.value = this.bloomRT2.texture;
      this.blurMat.uniforms.uDir.value.set(0, by);
      this.renderer.setRenderTarget(this.bloomRT1);
      this.renderer.render(this.fsScene, this.fsCam);
      // Second wider multi-scale bloom pass for dusk floodlights & explosions
      this.blurMat.uniforms.tDiffuse.value = this.bloomRT1.texture;
      this.blurMat.uniforms.uDir.value.set(bx * 2.35, 0);
      this.renderer.setRenderTarget(this.bloomRT2);
      this.renderer.render(this.fsScene, this.fsCam);
      this.blurMat.uniforms.tDiffuse.value = this.bloomRT2.texture;
      this.blurMat.uniforms.uDir.value.set(0, by * 2.35);
      this.renderer.setRenderTarget(this.bloomRT1);
      this.renderer.render(this.fsScene, this.fsCam);
    }

    let sunVis = 0;
    if (sunDir) {
      const sunWorld = sunDir.clone().multiplyScalar(220).add(camera.position);
      const camFwd = new THREE.Vector3();
      camera.getWorldDirection(camFwd);
      const dotSun = camFwd.dot(sunDir);
      if (dotSun > 0.05) {
        const proj = sunWorld.project(camera);
        this.compositeMat.uniforms.uSunScreenPos.value.set(proj.x * 0.5 + 0.5, proj.y * 0.5 + 0.5);
        sunVis = Math.min(1.0, Math.max(0.0, (dotSun - 0.05) * 1.45));
      }
    }

    const bodycamStrength = !this.bodycamEnabled || scoped
      ? 0.0
      : (camMode === "fp" ? 1.0 : 0.42);

    const u = this.compositeMat.uniforms;
    u.tDiffuse.value = this.sceneRT.texture;
    u.tBloom.value = this.bloomRT1.texture;
    u.tSSAO.value = this.ssaoRT.texture;
    u.uTime.value = time;
    u.uBodycam.value = bodycamStrength;
    u.uAdsAmount.value = opts.adsAmount || this.adsAmount || 0.0;
    const targetExp = this.mapPreset === "shipyard" ? (opts.belowDeck ? 1.42 : 0.88) : 0.94;
    this._adaptExposure += (targetExp - this._adaptExposure) * 0.045;
    u.uExposure.value = this._adaptExposure;
    u.uUseSSAO.value = isUltra ? 1.0 : 0.0;
    u.uUseBloom.value = isUltra ? 1.0 : 0.0;
    u.uMotionVec.value.set(motionX, motionY);
    u.uMotionBlur.value = opts.motionBlur || 0;
    u.uSunVisible.value = sunVis;
    u.uDamagePulse.value = damagePulse;
    u.uDeadStatic.value = deadStatic;

    this.fsQuad.material = this.compositeMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.fsScene, this.fsCam);

    // Overlay the first-person viewmodel after world post, with its own FOV and cleared depth.
    if (opts.viewmodel && opts.viewmodel.visible && opts.viewmodel.vmScene && opts.viewmodel.vmCamera) {
      const vm = opts.viewmodel;
      vm.vmCamera.aspect = camera.aspect;
      vm.vmCamera.fov = 57;
      vm.vmCamera.updateProjectionMatrix();
      const prevAutoClear = this.renderer.autoClear;
      this.renderer.autoClear = true;
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setRenderTarget(this.viewmodelRT);
      this.renderer.clear(true, true, true);
      this.renderer.render(vm.vmScene, vm.vmCamera);
      this.renderer.autoClear = prevAutoClear;

      this.overlayMat.uniforms.tView.value = this.viewmodelRT.texture;
      this.fsQuad.material = this.overlayMat;
      this.renderer.setRenderTarget(null);
      const prevAutoClear2 = this.renderer.autoClear;
      this.renderer.autoClear = false;
      this.renderer.render(this.fsScene, this.fsCam);
      this.renderer.autoClear = prevAutoClear2;
      this.fsQuad.material = this.compositeMat;
    }
  }
}
