// Urban Camo v1.2.2 — WebGPU ULTRA+ engine: TSL triplanar PBR, GTAO + SSR + Bloom + FXAA, GPU compute birds & dust motes, volumetric golden-hour shafts
import * as THREE_GPU from "three/webgpu";
import {
  Fn, If, uniform, uniformArray, texture, positionWorld, normalWorld,
  positionLocal, uv, screenUV, vec2, vec3, vec4, float, uint,
  pow, abs, max, min, clamp, mix, sin, cos, dot, normalize, length, distance,
  smoothstep, fract, pass, mrt, output, normalView, metalness, roughness,
  transformNormalToView, instanceIndex, instancedArray, cameraPosition,
  mx_fractal_noise_float, mx_noise_float, renderOutput
} from "three/tsl";
import { bloom } from "./vendor/jsm/tsl/display/BloomNode.js";
import { ao } from "./vendor/jsm/tsl/display/GTAONode.js";
import { ssr } from "./vendor/jsm/tsl/display/SSRNode.js";
import { fxaa } from "./vendor/jsm/tsl/display/FXAANode.js";

export { THREE_GPU };

export async function createWebGPURenderer(canvas, opts = {}) {
  const forceWebGL = !!opts.forceWebGL;
  const renderer = new THREE_GPU.WebGPURenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
    forceWebGL,
  });
  await renderer.init();
  if (!forceWebGL && (!renderer.backend || !renderer.backend.isWebGPUBackend)) {
    renderer.dispose();
    throw new Error("WebGPU backend unavailable");
  }
  if (!forceWebGL && renderer.backend && renderer.backend.device && renderer.backend.device.lost && opts.onDeviceLost) {
    renderer.backend.device.lost.then((info) => {
      if (info && info.reason !== "destroyed") opts.onDeviceLost(info);
    });
  }
  renderer.outputColorSpace = THREE_GPU.SRGBColorSpace;
  renderer.toneMapping = THREE_GPU.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE_GPU.PCFShadowMap;
  return renderer;
}

// ---------------- TSL World-Space Triplanar PBR Material ----------------
export function makeTriplanarNodeMaterial(opts, MATS, MAT_BY_ID, TEX, srgbToLinear, extraOpts = {}) {
  const m = new THREE_GPU.MeshStandardNodeMaterial({
    color: 0xffffff, roughness: 1, metalness: 1,
    lightMap: extraOpts.lightMap || null,
    lightMapIntensity: extraOpts.lightMapIntensity ?? 1.25,
    aoMap: extraOpts.aoMap || null,
    aoMapIntensity: extraOpts.aoMapIntensity ?? 0.92,
  });
  const fallbackTex = TEX[MATS[0].set];

  const uScale = uniform(0.5);
  const uTint = uniform(new THREE_GPU.Color(1, 1, 1));
  const uSolid = uniform(0.0);
  const uRough = uniform(0.8);
  const uMetal = uniform(0.0);
  const uNorScale = uniform(1.0);
  const uShimmer = uniform(0.0);
  const uTime = uniform(0.0);
  const uReveal = uniform(0.0);
  const uWet = uniform(extraOpts.wetPuddles ? 1.0 : 0.0);

  const wPos = positionWorld;
  const wNrm = normalize(normalWorld);
  const rawB = pow(abs(wNrm), vec3(4.0));
  const bSum = max(rawB.x.add(rawB.y).add(rawB.z), float(0.0001));
  const b = rawB.div(bSum);
  const p = wPos.mul(uScale);

  // Share 3 TextureNodes across all 3 triplanar axes (stays well within WebGPU 16-sampler limit!)
  const diffTex = texture(fallbackTex.diff);
  const roughTex = texture(fallbackTex.rough);
  const norTex = texture(fallbackTex.nor);

  const triDiff = diffTex.sample(p.zy).rgb.mul(b.x).add(diffTex.sample(p.xz).rgb.mul(b.y)).add(diffTex.sample(p.xy).rgb.mul(b.z));
  const triRough = roughTex.sample(p.zy).g.mul(b.x).add(roughTex.sample(p.xz).g.mul(b.y)).add(roughTex.sample(p.xy).g.mul(b.z));

  // Procedural wet puddles on damp concrete floors (for crisp SSR reflections)
  const puddleNoise = mx_fractal_noise_float(vec3(wPos.x.mul(0.28), float(0.0), wPos.z.mul(0.22)), 3, 2.0, 0.5);
  const puddleMask = smoothstep(float(0.18), float(0.36), puddleNoise)
    .mul(smoothstep(float(0.7), float(0.95), wNrm.y))
    .mul(uWet);

  const baseAlb = mix(triDiff, vec3(1.0), uSolid).mul(uTint);
  m.colorNode = mix(baseAlb, baseAlb.mul(0.56), puddleMask);

  const baseRough = clamp(uRough.mul(triRough), float(0.04), float(1.0));
  m.roughnessNode = mix(baseRough, float(0.055), puddleMask);

  m.metalnessNode = uMetal;

  const triNormalView = Fn(() => {
    const tnX = norTex.sample(p.zy).xyz.mul(2.0).sub(1.0);
    const tnY = norTex.sample(p.xz).xyz.mul(2.0).sub(1.0);
    const tnZ = norTex.sample(p.xy).xyz.mul(2.0).sub(1.0);

    const nX = vec3(tnX.x.mul(uNorScale).add(wNrm.z), tnX.y.mul(uNorScale).add(wNrm.y), abs(tnX.z).mul(wNrm.x));
    const nY = vec3(tnY.x.mul(uNorScale).add(wNrm.x), tnY.y.mul(uNorScale).add(wNrm.z), abs(tnY.z).mul(wNrm.y));
    const nZ = vec3(tnZ.x.mul(uNorScale).add(wNrm.x), tnZ.y.mul(uNorScale).add(wNrm.y), abs(tnZ.z).mul(wNrm.z));

    const blended = normalize(nX.zyx.mul(b.x).add(nY.xzy.mul(b.y)).add(nZ.xyz.mul(b.z)));
    const solidMix = normalize(mix(blended, wNrm, uSolid));
    const finalW = normalize(mix(solidMix, vec3(0.0, 1.0, 0.0), puddleMask.mul(0.92)));
    return transformNormalToView(finalW);
  })();
  m.normalNode = triNormalView;

  const viewDir = normalize(cameraPosition.sub(wPos));
  const fres = pow(float(1.0).sub(clamp(dot(wNrm, viewDir), float(0.0), float(1.0))), float(2.0));
  const band = float(0.5).add(float(0.5).mul(sin(uTime.mul(9.0).add(wPos.y.mul(14.0)))));
  const shimmerCol = vec3(0.55, 0.75, 1.0).mul(float(0.25).add(float(0.75).mul(band))).mul(uShimmer);
  const revealCol = vec3(1.0, 0.35, 0.1).mul(float(0.35).add(float(1.4).mul(fres))).mul(uReveal);
  m.emissiveNode = shimmerCol.add(revealCol);

  m.userData.isTSLTriplanar = true;
  m.userData.ucUniforms = {
    uUcScale: uScale,
    uUcTint: uTint,
    uUcSolid: uSolid,
    uUcRough: uRough,
    uUcMetal: uMetal,
    uUcNorScale: uNorScale,
    uUcShimmer: uShimmer,
    uUcTime: uTime,
    uUcReveal: uReveal,
  };
  m.userData.tslTexNodes = {
    diff: [diffTex],
    nor: [norTex],
    rough: [roughTex],
  };

  applyPaintNode(m, opts, MATS, MAT_BY_ID, TEX, srgbToLinear);
  return m;
}

export function applyPaintNode(material, paint, MATS, MAT_BY_ID, TEX, srgbToLinear) {
  const u = material.userData.ucUniforms;
  const tn = material.userData.tslTexNodes;
  if (!u || !tn) return;
  const p = paint || { mat: "white" };

  const setTex = (t) => {
    for (const n of tn.diff) n.value = t.diff;
    for (const n of tn.nor) n.value = t.nor;
    for (const n of tn.rough) n.value = t.rough;
  };

  if (p.mat === "white" || !p.mat) {
    setTex(TEX[MATS[0].set]);
    u.uUcSolid.value = 1.0;
    u.uUcTint.value.setRGB(0.9, 0.9, 0.88);
    u.uUcRough.value = p.rough ?? 0.42;
    u.uUcMetal.value = p.metal ?? 0.0;
    return;
  }
  if (p.mat === "solid") {
    setTex(TEX[MATS[0].set]);
    u.uUcSolid.value = 1.0;
    const c = p.color || [200, 200, 200];
    u.uUcTint.value.setRGB(srgbToLinear(c[0] / 255), srgbToLinear(c[1] / 255), srgbToLinear(c[2] / 255));
    u.uUcRough.value = p.rough ?? 0.7;
    u.uUcMetal.value = p.metal ?? 0.0;
    return;
  }
  const def = MAT_BY_ID[p.mat] || MATS[0];
  setTex(TEX[def.set]);
  u.uUcScale.value = def.scale;
  u.uUcSolid.value = 0.0;
  u.uUcTint.value.set(def.tint ?? 0xffffff);
  u.uUcNorScale.value = def.normalScale ?? 1.0;
  u.uUcRough.value = p.rough ?? def.rough;
  u.uUcMetal.value = p.metal ?? def.metal;
}

// ---------------- WebGPU Post-Processing (GTAO + SSR + Bloom + Golden Grade + FXAA) ----------------
// v1.2.2: every effect can be toggled (gpudebug overlay / graceful degradation).
export const ULTRAPLUS_EFFECTS = ["mrt", "ao", "ssr", "bloom", "grade", "fxaa"];

export function createWebGPUPost(renderer, scene, camera, opts = {}) {
  const fx = { mrt: true, ao: true, ssr: true, bloom: true, grade: true, fxaa: true, ...(opts.effects || {}) };
  if (!fx.mrt) { fx.ao = false; fx.ssr = false; } // AO + SSR need the normal / metal-rough MRT attachments
  const pipeline = new THREE_GPU.RenderPipeline(renderer);
  const scenePass = pass(scene, camera, { samples: 0 });
  // Pack metalness & roughness into 1 attachment (3 MRTs total = 24 bytes/sample, within WebGPU 32B limit!)
  if (fx.mrt) {
    scenePass.setMRT(mrt({
      output,
      normal: normalView,
      mr: vec2(metalness, roughness),
    }));
  }

  const sceneColor = scenePass.getTextureNode("output");
  let color = vec4(sceneColor.rgb, sceneColor.a);
  let aoPass = null, ssrPass = null, bloomPass = null;

  if (fx.ao || fx.ssr) {
    const sceneDepth = scenePass.getTextureNode("depth");
    const sceneNormal = scenePass.getTextureNode("normal");
    const sceneMR = scenePass.getTextureNode("mr");
    let lit = color;
    if (fx.ao) {
      aoPass = ao(sceneDepth, sceneNormal, camera);
      aoPass.resolutionScale = 0.5;
      aoPass.samples.value = 12;
      aoPass.radius.value = 0.42;
      aoPass.distanceExponent.value = 1.6;
      aoPass.scale.value = 1.35;
      // NaN-safe: a NaN AO sample falls back to "no occlusion" instead of poisoning the frame
      const aoRaw = aoPass.getTextureNode().r;
      const aoSafe = aoRaw.notEqual(aoRaw).select(float(1.0), clamp(aoRaw, float(0.0), float(1.0)));
      const aoFactor = mix(float(1.0), aoSafe, float(0.82));
      lit = vec4(sceneColor.rgb.mul(aoFactor), sceneColor.a);
    }
    if (fx.ssr) {
      ssrPass = ssr(sceneColor, sceneDepth, sceneNormal, {
        camera,
        metalnessNode: sceneMR.r,
        roughnessNode: sceneMR.g,
        reflectNonMetals: true,
      });
      ssrPass.resolutionScale = 0.5;
      ssrPass.maxDistance.value = 14;
      ssrPass.intensity.value = 0.85;
      ssrPass.thickness.value = 0.14;
      const ssrRgb = ssrPass.rgb;
      const ssrA = ssrPass.a;
      const safeRgb = ssrRgb.notEqual(ssrRgb).select(vec3(0.0), max(ssrRgb, vec3(0.0)));
      const safeA = ssrA.notEqual(ssrA).select(float(0.0), clamp(ssrA, float(0.0), float(1.0)));
      lit = vec4(mix(lit.rgb, safeRgb, safeA.mul(0.85)), float(1.0));
    }
    color = lit;
  }

  let hdrCol = color.rgb;
  if (fx.bloom) {
    bloomPass = bloom(color, 0.42, 0.48, 0.88);
    const b = bloomPass.rgb;
    hdrCol = color.rgb.add(b.notEqual(b).select(vec3(0.0), max(b, vec3(0.0))));
  }

  let outNode;
  if (fx.grade) {
    outNode = Fn(() => {
      const col = hdrCol.toVar();
      const lum = dot(col, vec3(0.299, 0.587, 0.114));
      const shadowTint = vec3(-0.014, -0.002, 0.026);
      const highTint = vec3(0.036, 0.012, -0.018);
      col.addAssign(mix(shadowTint, highTint, smoothstep(float(0.12), float(0.88), lum)).mul(0.55));
      col.assign(max(col, vec3(0.0)));
      const d = screenUV.sub(vec2(0.5, 0.5));
      const vig = clamp(float(1.0).sub(dot(d, d).mul(0.34)), float(0.74), float(1.0));
      col.mulAssign(vig);
      return vec4(col, float(1.0));
    })();
  } else {
    outNode = vec4(hdrCol, float(1.0));
  }

  // v1.2.2 ROOT-CAUSE FIX: v1.2.0/v1.2.1 called acesFilmicToneMapping(col) without its required exposure
  // argument, so the generated shader contained "* null" and failed to compile -> black canvas.
  // renderOutput applies the renderer's tone mapping (with exposure) and the sRGB output conversion.
  let finalNode = renderOutput(outNode);
  if (fx.fxaa) finalNode = fxaa(finalNode); // FXAA expects tone-mapped, sRGB-encoded input
  pipeline.outputNode = finalNode;
  pipeline.outputColorTransform = false;
  pipeline.needsUpdate = true;

  return {
    pipeline,
    scenePass,
    aoPass,
    ssrPass,
    bloomPass,
    effects: fx,
    render() { pipeline.render(); },
    dispose() {
      try { aoPass.dispose(); } catch (_) {}
      try { ssrPass.dispose(); } catch (_) {}
      try { bloomPass.dispose(); } catch (_) {}
      try { scenePass.dispose(); } catch (_) {}
    }
  };
}

// ---------------- Volumetric Golden-Hour Sun Shafts ----------------
export function createVolumetricShafts(scene, mapId) {
  const group = new THREE_GPU.Group();
  if (mapId !== "alley") {
    scene.add(group);
    return { group, update() {}, dispose() { scene.remove(group); } };
  }

  const uTime = uniform(0);
  const shaftMat = new THREE_GPU.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE_GPU.AdditiveBlending,
    side: THREE_GPU.DoubleSide,
  });

  shaftMat.colorNode = vec3(1.0, 0.72, 0.36);
  shaftMat.opacityNode = Fn(() => {
    const vUv = uv();
    const edgeX = smoothstep(float(0.0), float(0.32), vUv.x).mul(smoothstep(float(1.0), float(0.68), vUv.x));
    const edgeY = smoothstep(float(0.0), float(0.28), vUv.y).mul(smoothstep(float(1.0), float(0.22), vUv.y));
    const n = mx_noise_float(vec3(vUv.x.mul(3.5), vUv.y.mul(1.8).sub(uTime.mul(0.08)), uTime.mul(0.05)));
    const wisp = float(0.65).add(n.mul(0.35));
    return edgeX.mul(edgeY).mul(wisp).mul(0.085);
  })();

  const shafts = [
    { x: -1.4, y: 3.1, z: 10.5, w: 3.8, h: 11.5, rx: 0.52, ry: 0.28, rz: -0.22 },
    { x: 0.6,  y: 3.4, z: 6.2,  w: 4.4, h: 12.0, rx: 0.55, ry: 0.24, rz: -0.18 },
    { x: -0.8, y: 2.9, z: 1.8,  w: 3.6, h: 11.0, rx: 0.50, ry: 0.30, rz: -0.24 },
    { x: 1.1,  y: 3.2, z: -2.8, w: 3.8, h: 11.2, rx: 0.48, ry: 0.26, rz: -0.20 },
  ];
  for (const s of shafts) {
    const mesh = new THREE_GPU.Mesh(new THREE_GPU.PlaneGeometry(s.w, s.h), shaftMat);
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.set(s.rx, s.ry, s.rz);
    mesh.renderOrder = 5;
    group.add(mesh);
  }

  scene.add(group);
  return {
    group,
    update(t) { uTime.value = t; },
    dispose() {
      scene.remove(group);
      group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      shaftMat.dispose();
    }
  };
}

// ---------------- GPU Compute Ambient Life: Reactive Pigeons + Golden Dust Motes ----------------
export function createAmbientLife(scene, mapId) {
  const group = new THREE_GPU.Group();
  scene.add(group);

  const alleyPerches = [
    [-4.45, 7.05, -2.5], [-4.45, 7.05, 0.8], [-4.45, 7.05, 3.6], [-4.45, 7.05, 6.4], [-4.45, 7.05, 9.2],
    [-4.45, 7.05, 12.1], [-4.45, 7.05, -6.2], [-4.45, 7.05, -9.8],
    [4.65, 3.45, -10.5], [4.65, 3.45, -7.8], [4.65, 3.45, 9.0], [4.65, 3.45, 11.4], [4.65, 3.45, 13.8],
    [-3.1, 4.82, 1.9], [-1.2, 4.78, 2.2], [1.6, 4.86, 2.4],
    [-2.4, 4.95, 10.2], [0.8, 4.85, 10.5], [2.8, 5.02, 10.8],
    [0.0, 1.12, 15.55], [-2.2, 1.12, 15.55], [2.4, 1.12, 15.55],
    [-4.2, 3.55, -1.8], [4.2, 2.95, 9.8],
    [5.2, 4.42, -5.0], [8.5, 4.42, 10.0], [11.5, 4.42, 2.0], [-4.1, 1.92, 1.2],
  ];
  const fallbackPerches = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    fallbackPerches.push([Math.cos(a) * 10, 4.5 + (i % 3) * 1.2, Math.sin(a) * 10]);
  }
  const perches = mapId === "alley" ? alleyPerches : fallbackPerches;
  const BIRD_COUNT = perches.length;
  const MAX_MOVERS = 10;

  const posArr = new Float32Array(BIRD_COUNT * 4);
  const velArr = new Float32Array(BIRD_COUNT * 4);
  const perchArr = new Float32Array(BIRD_COUNT * 4);

  for (let i = 0; i < BIRD_COUNT; i++) {
    const [px, py, pz] = perches[i];
    posArr[i * 4 + 0] = px; posArr[i * 4 + 1] = py; posArr[i * 4 + 2] = pz; posArr[i * 4 + 3] = (i * 1.7) % 6.28;
    velArr[i * 4 + 0] = 0;  velArr[i * 4 + 1] = 0;  velArr[i * 4 + 2] = 0;  velArr[i * 4 + 3] = 0;
    perchArr[i * 4 + 0] = px; perchArr[i * 4 + 1] = py; perchArr[i * 4 + 2] = pz; perchArr[i * 4 + 3] = (i * 0.91) % 6.28;
  }

  const posBuf = instancedArray(posArr, "vec4");
  const velBuf = instancedArray(velArr, "vec4");
  const perchBuf = instancedArray(perchArr, "vec4");

  const uDt = uniform(0.016);
  const uTime = uniform(0.0);
  const moverInit = Array.from({ length: MAX_MOVERS }, () => new THREE_GPU.Vector4(9999, 9999, 9999, 0));
  const uMovers = uniformArray(moverInit, "vec4");

  const qaBirds = perches.map(([x, y, z]) => ({ x, y, z, px: x, py: y, pz: z, flying: false, timer: 0 }));

  const birdCompute = Fn(() => {
    const idx = instanceIndex;
    const pData = posBuf.element(idx);
    const vData = velBuf.element(idx);
    const hData = perchBuf.element(idx);

    const pos = pData.xyz.toVar();
    const yaw = pData.w.toVar();
    const vel = vData.xyz.toVar();
    const state = vData.w.toVar();
    const home = hData.xyz;
    const phase = hData.w.toVar();

    const scared = float(0.0).toVar();
    const fleeDir = vec3(0.0, 1.0, 0.0).toVar();

    for (let m = 0; m < MAX_MOVERS; m++) {
      const mv = uMovers.element(uint(m));
      const dVec = pos.sub(mv.xyz);
      const dist = length(dVec);
      If(mv.w.greaterThan(0.5).and(dist.lessThan(5.2)), () => {
        scared.assign(1.0);
        fleeDir.addAssign(normalize(dVec.add(vec3(0.0, 1.6, 0.0))));
      });
    }

    If(scared.greaterThan(0.5), () => {
      If(state.lessThan(0.1), () => {
        const burst = normalize(fleeDir.add(vec3(sin(float(idx).mul(2.3)).mul(0.5), 1.4, cos(float(idx).mul(1.7)).mul(0.5))));
        vel.assign(burst.mul(5.8));
      });
      state.assign(4.5);
    });

    If(state.greaterThan(0.0), () => {
      state.subAssign(uDt);
      const angle = uTime.mul(1.3).add(float(idx).mul(0.85));
      const orbitTarget = vec3(
        cos(angle).mul(3.6),
        float(7.8).add(sin(angle.mul(1.7)).mul(1.1)),
        clamp(home.z, float(-10.0), float(12.0)).add(sin(angle).mul(4.5))
      );
      const target = mix(home, orbitTarget, smoothstep(float(0.0), float(2.0), state));
      const toTarget = target.sub(pos);
      const distT = length(toTarget);
      const desired = normalize(toTarget.add(vec3(0.0001, 0.0001, 0.0001))).mul(min(distT.mul(2.2), float(6.2)));
      vel.assign(mix(vel, desired, min(uDt.mul(3.2), float(1.0))));
      pos.addAssign(vel.mul(uDt));
      phase.addAssign(uDt.mul(22.0));

      const hSpeed = length(vec2(vel.x, vel.z));
      If(hSpeed.greaterThan(0.15), () => {
        yaw.assign(sin(vel.x.div(hSpeed)).mul(1.57));
      });

      If(state.lessThanEqual(0.05).and(distance(pos, home).lessThan(0.65)), () => {
        pos.assign(home);
        vel.assign(vec3(0.0));
        state.assign(0.0);
      });
    }).Else(() => {
      pos.assign(mix(pos, home, min(uDt.mul(8.0), float(1.0))));
      vel.assign(vec3(0.0));
      phase.addAssign(uDt.mul(2.0));
    });

    pData.assign(vec4(pos, yaw));
    vData.assign(vec4(vel, state));
    hData.assign(vec4(home, phase));
  })().compute(BIRD_COUNT);

  const birdGeo = buildPigeonGeometry();
  const birdMat = new THREE_GPU.MeshStandardNodeMaterial({
    roughness: 0.72,
    metalness: 0.05,
    side: THREE_GPU.DoubleSide,
  });
  birdMat.colorNode = Fn(() => {
    const shade = float(0.28).add(fract(float(instanceIndex).mul(0.37)).mul(0.22));
    const wingMask = smoothstep(float(0.05), float(0.12), abs(positionLocal.x));
    return mix(vec3(shade.add(0.14), shade.add(0.13), shade.add(0.16)), vec3(shade.mul(0.75), shade.mul(0.8), shade.mul(0.95)), wingMask);
  })();

  birdMat.positionNode = Fn(() => {
    const pData = posBuf.element(instanceIndex);
    const vData = velBuf.element(instanceIndex);
    const hData = perchBuf.element(instanceIndex);
    const lp = positionLocal.toVar();

    const flying = smoothstep(float(0.0), float(0.15), vData.w);
    const wingWeight = smoothstep(float(0.04), float(0.20), abs(lp.x));
    const flap = sin(hData.w).mul(0.22).mul(wingWeight).mul(flying);
    lp.y.addAssign(flap);

    const hop = max(float(0.0), sin(hData.w.mul(1.8).add(float(instanceIndex)))).mul(0.025).mul(float(1.0).sub(flying));
    lp.y.addAssign(hop);

    const cy = cos(pData.w);
    const sy = sin(pData.w);
    const rx = lp.x.mul(cy).add(lp.z.mul(sy));
    const rz = lp.z.mul(cy).sub(lp.x.mul(sy));
    return vec3(rx, lp.y, rz).add(pData.xyz);
  })();

  const birdMesh = new THREE_GPU.InstancedMesh(birdGeo, birdMat, BIRD_COUNT);
  birdMesh.frustumCulled = false;
  birdMesh.castShadow = true;
  group.add(birdMesh);

  // ---- GPU Compute Drifting Golden Dust Motes / Sunlit Petals ----
  const MOTE_COUNT = 260;
  const moteArr = new Float32Array(MOTE_COUNT * 4);
  let seed = 42;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < MOTE_COUNT; i++) {
    moteArr[i * 4 + 0] = (rnd() - 0.5) * 8.6;
    moteArr[i * 4 + 1] = 0.4 + rnd() * 5.8;
    moteArr[i * 4 + 2] = -13.0 + rnd() * 28.0;
    moteArr[i * 4 + 3] = rnd() * 6.28;
  }
  const moteBuf = instancedArray(moteArr, "vec4");

  const moteCompute = Fn(() => {
    const idx = instanceIndex;
    const mData = moteBuf.element(idx);
    const mp = mData.xyz.toVar();
    const ph = mData.w.toVar();

    mp.x.addAssign(sin(uTime.mul(0.6).add(ph)).mul(uDt).mul(0.22));
    mp.y.addAssign(cos(uTime.mul(0.45).add(ph.mul(1.3))).mul(uDt).mul(0.14));
    mp.z.subAssign(uDt.mul(0.32));

    If(mp.z.lessThan(-13.5), () => { mp.z.assign(15.0); });
    If(mp.y.lessThan(0.3), () => { mp.y.assign(5.8); });
    If(mp.y.greaterThan(6.2), () => { mp.y.assign(0.5); });
    If(mp.x.lessThan(-4.3), () => { mp.x.assign(4.2); });
    If(mp.x.greaterThan(4.3), () => { mp.x.assign(-4.2); });

    mData.assign(vec4(mp, ph));
  })().compute(MOTE_COUNT);

  const moteGeo = new THREE_GPU.PlaneGeometry(0.055, 0.055);
  const moteMat = new THREE_GPU.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE_GPU.AdditiveBlending,
    side: THREE_GPU.DoubleSide,
  });
  moteMat.colorNode = mapId === "alley" ? vec3(1.0, 0.82, 0.48) : vec3(0.75, 0.85, 1.0);
  moteMat.opacityNode = Fn(() => {
    const d = length(uv().sub(vec2(0.5, 0.5)));
    const circle = smoothstep(float(0.5), float(0.1), d);
    const ph = moteBuf.element(instanceIndex).w;
    const twinkle = float(0.35).add(float(0.65).mul(sin(uTime.mul(2.4).add(ph)).mul(0.5).add(0.5)));
    return circle.mul(twinkle).mul(0.65);
  })();
  moteMat.positionNode = Fn(() => {
    const mp = moteBuf.element(instanceIndex).xyz;
    return positionLocal.add(mp);
  })();

  const moteMesh = new THREE_GPU.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
  moteMesh.frustumCulled = false;
  group.add(moteMesh);

  return {
    group,
    birdCount: BIRD_COUNT,
    moteCount: MOTE_COUNT,
    update(renderer, dt, t, players) {
      uDt.value = Math.min(dt, 0.05);
      uTime.value = t;

      let mIdx = 0;
      const activeMovers = [];
      if (players) {
        for (const p of players) {
          if (mIdx >= MAX_MOVERS) break;
          if (p.moving && !p.locked && (!p.found || p.role === "seeker")) {
            uMovers.array[mIdx].set(p.pos.x, p.pos.y + 1.0, p.pos.z, 1.0);
            activeMovers.push(p.pos);
            mIdx++;
          }
        }
      }
      for (let i = mIdx; i < MAX_MOVERS; i++) {
        uMovers.array[i].set(9999, 9999, 9999, 0.0);
      }

      for (const b of qaBirds) {
        let hit = false;
        for (const mp of activeMovers) {
          const dx = b.x - mp.x, dy = b.y - (mp.y + 1.0), dz = b.z - mp.z;
          if (dx * dx + dy * dy + dz * dz < 5.2 * 5.2) { hit = true; break; }
        }
        if (hit) { b.flying = true; b.timer = 4.5; }
        else if (b.timer > 0) { b.timer -= dt; if (b.timer <= 0) { b.flying = false; b.timer = 0; } }
      }

      try {
        renderer.compute(birdCompute);
        renderer.compute(moteCompute);
      } catch (_) {}
    },
    qaState() {
      const flyingCount = qaBirds.filter((b) => b.flying).length;
      return { total: BIRD_COUNT, flying: flyingCount, perched: BIRD_COUNT - flyingCount, motes: MOTE_COUNT };
    },
    dispose() {
      scene.remove(group);
      birdGeo.dispose(); birdMat.dispose();
      moteGeo.dispose(); moteMat.dispose();
    }
  };
}

function buildPigeonGeometry() {
  const verts = new Float32Array([
    0, 0.04, 0.14,   -0.05, 0.0, 0.0,    0.05, 0.0, 0.0,
    0, 0.04, 0.14,    0.05, 0.0, 0.0,    0, -0.03, 0.02,
    0, 0.04, 0.14,    0, -0.03, 0.02,   -0.05, 0.0, 0.0,
    0, 0.03, -0.14,   0.05, 0.0, 0.0,   -0.05, 0.0, 0.0,
    0, 0.03, -0.14,  -0.05, 0.0, 0.0,    0, -0.03, 0.02,
    0, 0.03, -0.14,   0, -0.03, 0.02,    0.05, 0.0, 0.0,
    0, 0.02, -0.10,  -0.06, 0.03, -0.22,  0.06, 0.03, -0.22,
    -0.04, 0.02, 0.06,  -0.24, 0.04, -0.02,  -0.04, 0.01, -0.08,
    -0.24, 0.04, -0.02, -0.22, 0.02, -0.10,  -0.04, 0.01, -0.08,
     0.04, 0.02, 0.06,   0.04, 0.01, -0.08,   0.24, 0.04, -0.02,
     0.24, 0.04, -0.02,  0.04, 0.01, -0.08,   0.22, 0.02, -0.10,
  ]);
  const geo = new THREE_GPU.BufferGeometry();
  geo.setAttribute("position", new THREE_GPU.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createGoldenHourSkyTexture(mapId) {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 512;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 512);
  if (mapId === "market") {
    grd.addColorStop(0.0, "#0b1024");
    grd.addColorStop(0.42, "#1c2240");
    grd.addColorStop(0.55, "#3a2b46");
    grd.addColorStop(1.0, "#121018");
  } else if (mapId === "station") {
    grd.addColorStop(0.0, "#1a243b");
    grd.addColorStop(0.45, "#42506e");
    grd.addColorStop(0.56, "#6a748e");
    grd.addColorStop(1.0, "#1f222c");
  } else {
    // Rich golden-hour Tokyo/Osaka sunset sky matching the mockup
    grd.addColorStop(0.0, "#1c2b4a");
    grd.addColorStop(0.24, "#4b4362");
    grd.addColorStop(0.40, "#a85c48");
    grd.addColorStop(0.48, "#ea8b3c");
    grd.addColorStop(0.52, "#ffd178");
    grd.addColorStop(0.58, "#b0653a");
    grd.addColorStop(0.75, "#3e2b26");
    grd.addColorStop(1.0, "#1b1618");
  }
  g.fillStyle = grd;
  g.fillRect(0, 0, 1024, 512);
  if (mapId === "alley" || !mapId) {
    // Warm sunset sun bloom in the +Z alley direction
    const sunG = g.createRadialGradient(256, 260, 4, 256, 260, 210);
    sunG.addColorStop(0.0, "rgba(255,250,220,0.95)");
    sunG.addColorStop(0.2, "rgba(255,200,105,0.65)");
    sunG.addColorStop(0.6, "rgba(240,120,45,0.18)");
    sunG.addColorStop(1.0, "rgba(240,120,45,0.0)");
    g.fillStyle = sunG;
    g.fillRect(0, 0, 1024, 512);
  }
  const tex = new THREE_GPU.CanvasTexture(c);
  tex.mapping = THREE_GPU.EquirectangularReflectionMapping;
  tex.colorSpace = THREE_GPU.SRGBColorSpace;
  return tex;
}
