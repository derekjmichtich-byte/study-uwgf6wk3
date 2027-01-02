// Park Havoc 3D v2.0.2 — Pooled, instanced combat VFX (no per-shot allocations, fixed flash-light pool)
import * as THREE from "three";

function makeRadialSpriteTex(stops) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  for (const [off, col] of stops) g.addColorStop(off, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Camera-facing instanced billboards. Per-instance opacity + tint, so no Sprite/Material is created per particle.
const BILLBOARD_VERT = /* glsl */ `
attribute vec3 iCenter;
attribute float iScale;
attribute vec4 iColor;
attribute float iFrame;
uniform float uFlipGrid;
varying vec2 vUvP;
varying vec4 vColP;
#include <fog_pars_vertex>
void main() {
  if (uFlipGrid > 1.5) { float f = floor(clamp(iFrame, 0.0, uFlipGrid * uFlipGrid - 1.0)); float col = mod(f, uFlipGrid); float row = floor(f / uFlipGrid); vec2 insetUv = mix(vec2(0.004), vec2(0.996), uv); vUvP = vec2((col + insetUv.x) / uFlipGrid, 1.0 - (row + (1.0 - insetUv.y)) / uFlipGrid); } else { vUvP = uv; }
  vColP = iColor;
  vec4 mvPosition = modelViewMatrix * vec4(iCenter, 1.0);
  mvPosition.xy += position.xy * iScale;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const BILLBOARD_FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUvP;
varying vec4 vColP;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(uMap, vUvP);
  vec4 col = vec4(t.rgb * vColP.rgb, t.a * vColP.a);
  if (col.a < 0.004) discard;
  gl_FragColor = col;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

class BillboardBatch {
  constructor(root, tex, additive, capacity, flipGrid = 1.0) {
    this.capacity = capacity;
    this.count = 0;
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute("position", base.attributes.position);
    geo.setAttribute("uv", base.attributes.uv);
    this.centers = new Float32Array(capacity * 3);
    this.scales = new Float32Array(capacity);
    this.colors = new Float32Array(capacity * 4);
    this.frames = new Float32Array(capacity);
    this.flipGrid = flipGrid;
    geo.setAttribute("iCenter", new THREE.InstancedBufferAttribute(this.centers, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("iScale", new THREE.InstancedBufferAttribute(this.scales, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("iColor", new THREE.InstancedBufferAttribute(this.colors, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("iFrame", new THREE.InstancedBufferAttribute(this.frames, 1).setUsage(THREE.DynamicDrawUsage));
    geo.instanceCount = 0;
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: null }, uFlipGrid: { value: flipGrid } }]),
      vertexShader: BILLBOARD_VERT,
      fragmentShader: BILLBOARD_FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      fog: true,
    });
    mat.uniforms.uMap.value = tex;
    this.mat = mat;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.renderOrder = additive ? 12 : 11;
    root.add(this.mesh);
    this.px = new Float32Array(capacity); this.py = new Float32Array(capacity); this.pz = new Float32Array(capacity);
    this.vx = new Float32Array(capacity); this.vy = new Float32Array(capacity); this.vz = new Float32Array(capacity);
    this.s0 = new Float32Array(capacity); this.s1 = new Float32Array(capacity);
    this.life = new Float32Array(capacity); this.maxLife = new Float32Array(capacity);
    this.op = new Float32Array(capacity); this.drag = new Float32Array(capacity);
    this.cr = new Float32Array(capacity); this.cg = new Float32Array(capacity); this.cb = new Float32Array(capacity);
  }

  spawn(x, y, z, vx, vy, vz, startScale, endScale, life, color, opacity, drag) {
    let i;
    if (this.count < this.capacity) i = this.count++;
    else {
      let best = 0, bl = Infinity;
      for (let k = 0; k < this.capacity; k++) if (this.life[k] < bl) { bl = this.life[k]; best = k; }
      i = best;
    }
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.s0[i] = startScale; this.s1[i] = endScale;
    this.life[i] = life; this.maxLife[i] = life;
    this.op[i] = opacity; this.drag[i] = drag;
    this.cr[i] = color.r; this.cg[i] = color.g; this.cb[i] = color.b;
  }

  _copy(i, j) {
    this.px[i] = this.px[j]; this.py[i] = this.py[j]; this.pz[i] = this.pz[j];
    this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
    this.s0[i] = this.s0[j]; this.s1[i] = this.s1[j];
    this.life[i] = this.life[j]; this.maxLife[i] = this.maxLife[j];
    this.op[i] = this.op[j]; this.drag[i] = this.drag[j];
    this.cr[i] = this.cr[j]; this.cg[i] = this.cg[j]; this.cb[i] = this.cb[j];
  }

  update(dt) {
    for (let i = this.count - 1; i >= 0; i--) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const last = --this.count;
        if (i !== last) this._copy(i, last);
        continue;
      }
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      this.vx[i] *= this.drag[i];
      this.vz[i] *= this.drag[i];
      const p = 1 - this.life[i] / this.maxLife[i];
      const sc = this.s0[i] + (this.s1[i] - this.s0[i]) * Math.pow(p, 0.65);
      const o3 = i * 3, o4 = i * 4;
      this.centers[o3] = this.px[i]; this.centers[o3 + 1] = this.py[i]; this.centers[o3 + 2] = this.pz[i];
      this.scales[i] = sc;
      this.colors[o4] = this.cr[i]; this.colors[o4 + 1] = this.cg[i]; this.colors[o4 + 2] = this.cb[i];
      this.colors[o4 + 3] = this.op[i] * (1 - p * p);
    }
    this.geo.instanceCount = this.count;
    if (this.count > 0) {
      this.geo.attributes.iCenter.needsUpdate = true;
      this.geo.attributes.iScale.needsUpdate = true;
      this.geo.attributes.iColor.needsUpdate = true;
      this.geo.attributes.iFrame.needsUpdate = true;
    this.geo.attributes.iFrame.needsUpdate = true;
    }
  }
}

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
const DEBRIS_KEYS = ["px","py","pz","vx","vy","vz","rx","ry","ax","ay","sx","sy","sz","life","gy"];

class DebrisBatch {
  constructor(root, geo, mat, capacity) {
    this.capacity = capacity;
    this.count = 0;
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, _zero);
      this.mesh.setColorAt(i, _c.set(0xffffff));
    }
    root.add(this.mesh);
    const F = () => new Float32Array(capacity);
    for (const k of DEBRIS_KEYS) this[k] = F();
  }
  spawn(x, y, z, vx, vy, vz, rx, ry, sx, sy, sz, life, groundY, color) {
    let i;
    if (this.count < this.capacity) i = this.count++;
    else { let best = 0, bl = Infinity; for (let k = 0; k < this.capacity; k++) if (this.life[k] < bl) { bl = this.life[k]; best = k; } i = best; }
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.rx[i] = rx; this.ry[i] = ry; this.ax[i] = 0; this.ay[i] = 0;
    this.sx[i] = sx; this.sy[i] = sy; this.sz[i] = sz;
    this.life[i] = life; this.gy[i] = groundY;
    this.mesh.setColorAt(i, color);
    this.mesh.instanceColor.needsUpdate = true;
  }
  _copy(i, j) {
    for (const k of DEBRIS_KEYS) this[k][i] = this[k][j];
    const a = this.mesh.instanceColor.array;
    a[i * 3] = a[j * 3]; a[i * 3 + 1] = a[j * 3 + 1]; a[i * 3 + 2] = a[j * 3 + 2];
  }
  update(dt) {
    let removed = false;
    for (let i = this.count - 1; i >= 0; i--) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const last = --this.count;
        if (i !== last) this._copy(i, last);
        this.mesh.setMatrixAt(last, _zero);
        removed = true;
        continue;
      }
      this.vy[i] -= 26 * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      this.ax[i] += this.rx[i] * dt;
      this.ay[i] += this.ry[i] * dt;
      if (this.py[i] < this.gy[i] + 0.15) {
        this.py[i] = this.gy[i] + 0.15;
        this.vy[i] *= -0.35;
        this.vx[i] *= 0.68;
        this.vz[i] *= 0.68;
      }
      _v.set(this.px[i], this.py[i], this.pz[i]);
      _e.set(this.ax[i], this.ay[i], 0);
      _q.setFromEuler(_e);
      _s.set(this.sx[i], this.sy[i], this.sz[i]);
      _m4.compose(_v, _q, _s);
      this.mesh.setMatrixAt(i, _m4);
    }
    if (this.count > 0 || removed) this.mesh.instanceMatrix.needsUpdate = true;
    if (removed && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class Vfx3D {
  constructor(scene, assets = null, opts = {}) {
    this.scene = scene;
    this.assets = assets;
    this.tier = opts.tier || "ultra";
    this.root = new THREE.Group();
    this.scene.add(this.root);

    const std = this.tier === "std";
    this.debris = [];
    this.sprites = [];
    this.rings = [];
    this.lights = [];
    this.jets = [];
    this.nukes = [];
    this.beams = [];
    this.targetMarkers = [];

    this._boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this._rockGeo = new THREE.DodecahedronGeometry(1, 0);
    this._ringGeo = new THREE.RingGeometry(0.78, 1.0, 32);
    this._ringGeo.rotateX(-Math.PI / 2);
    this._markerRingGeo = new THREE.RingGeometry(0.93, 1.0, 36);
    this._markerRingGeo.rotateX(-Math.PI / 2);
    this._beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
    this._beamGeo.rotateX(Math.PI / 2);

    this.fireTex = (assets && assets.vfxTex && assets.vfxTex.explosion_fireball) || makeRadialSpriteTex([
      [0.0, "rgba(255,255,240,1)"],
      [0.24, "rgba(255,196,76,0.96)"],
      [0.55, "rgba(235,88,18,0.78)"],
      [0.82, "rgba(90,22,8,0.28)"],
      [1.0, "rgba(0,0,0,0)"],
    ]);
    this.smokeTex = (assets && assets.vfxTex && assets.vfxTex.smoke_puff) || makeRadialSpriteTex([
      [0.0, "rgba(44,40,36,0.92)"],
      [0.45, "rgba(58,52,46,0.72)"],
      [0.78, "rgba(72,66,58,0.28)"],
      [1.0, "rgba(0,0,0,0)"],
    ]);
    this.sparkTex = makeRadialSpriteTex([
      [0.0, "rgba(255,255,255,1)"],
      [0.4, "rgba(255,215,120,0.9)"],
      [1.0, "rgba(255,120,20,0)"],
    ]);

    this.fireBatch = new BillboardBatch(this.root, this.fireTex, true, std ? 160 : 320, (assets && assets.vfxTex && assets.vfxTex.explosion_fireball) ? 8.0 : 1.0);
    this.smokeBatch = new BillboardBatch(this.root, this.smokeTex, false, std ? 160 : 320, (assets && assets.vfxTex && assets.vfxTex.smoke_puff) ? 8.0 : 1.0);
    this.sparkBatch = new BillboardBatch(this.root, this.sparkTex, true, std ? 80 : 160);

    const chunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.rockBatch = new DebrisBatch(this.root, this._rockGeo, chunkMat, std ? 120 : 260);
    this.boxBatch = new DebrisBatch(this.root, this._boxGeo, chunkMat, std ? 60 : 120);
    this.emberBatch = new DebrisBatch(this.root, this._rockGeo, emberMat, std ? 60 : 120);

    // Fixed pool of explosion flash lights: added once, only repositioned / dimmed, so the scene light
    // count never changes and no material recompiles mid-fight.
    this.lightPool = [];
    const poolSize = std ? 2 : 4;
    for (let i = 0; i < poolSize; i++) {
      const l = new THREE.PointLight(0xff8c24, 0, 58, 1.5);
      l.castShadow = false;
      l.position.set(0, -500, 0);
      this.root.add(l);
      this.lightPool.push({ light: l, maxIntensity: 0, life: 0, maxLife: 1 });
    }

    this.beamPool = [];
    for (let i = 0; i < (std ? 48 : 96); i++) this.beamPool.push(this._makePooledMesh(this._beamGeo, true));
    this.ringPool = [];
    for (let i = 0; i < 28; i++) this.ringPool.push(this._makePooledMesh(this._ringGeo, true));
    this.markerPool = [];
    for (let i = 0; i < 8; i++) this.markerPool.push(this._makePooledMesh(this._markerRingGeo, false));

    this.nukePool = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const stemMat = new THREE.MeshBasicMaterial({ color: "#ff9438", transparent: true, opacity: 0.78 });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 5.2, 18, 14), stemMat);
      stem.position.y = 9;
      g.add(stem);
      const capMat = new THREE.MeshBasicMaterial({ color: "#ff6b1a", transparent: true, opacity: 0.84 });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(9.5, 16, 12), capMat);
      cap.scale.set(1.35, 0.72, 1.35);
      cap.position.y = 20;
      g.add(cap);
      g.visible = false;
      this.root.add(g);
      this.nukePool.push({ group: g, stemMat, capMat, life: 0, maxLife: 4.2, active: false });
    }

    this.explosionTimes = [];
    this.maxExplosionsPerWindow = std ? 5 : 8;
    this._col = new THREE.Color();
  }

  _makePooledMesh(geo, additive) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return { mesh, mat, active: false, life: 0, maxLife: 1 };
  }

  _acquire(pool) {
    for (const p of pool) if (!p.active) return p;
    let best = pool[0];
    for (const p of pool) if (p.life < best.life) best = p;
    return best;
  }

  _spawnSprite({ tex, x, y, z, vx = 0, vy = 0, vz = 0, startScale = 2, endScale = 8, life = 0.7, additive = true, color = 0xffffff, opacity = 1.0, drag = 0.96 }) {
    const batch = tex === this.smokeTex ? this.smokeBatch : tex === this.sparkTex ? this.sparkBatch : additive ? this.fireBatch : this.smokeBatch;
    batch.spawn(x, y, z, vx, vy, vz, startScale, endScale, life, this._col.set(color), opacity, drag);
  }

  _spawnFlashLight(x, y, z, color = 0xff8c24, intensity = 32, distance = 58, life = 0.48) {
    let slot = null;
    for (const s of this.lightPool) if (s.life <= 0) { slot = s; break; }
    if (!slot) {
      slot = this.lightPool[0];
      for (const s of this.lightPool) if (s.life / s.maxLife < slot.life / slot.maxLife) slot = s;
    }
    slot.light.color.set(color);
    slot.light.distance = distance;
    slot.light.position.set(x, y, z);
    slot.light.intensity = intensity;
    slot.maxIntensity = intensity;
    slot.life = life;
    slot.maxLife = life;
  }

  spawnPropDebris(prop, groundY = 0) {
    const count = Math.min(20, Math.max(8, Math.round(prop.radius * 3.0)));
    const c1 = new THREE.Color(prop.colorHex || "#6b5e4d");
    const c2 = new THREE.Color(prop.accentHex || "#374151");
    for (let i = 0; i < count; i++) {
      const s = 0.22 + Math.random() * 0.55;
      const ang = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 13;
      (i % 3 === 0 ? this.rockBatch : this.boxBatch).spawn(
        prop.x + (Math.random() - 0.5) * prop.radius, groundY + 0.6 + Math.random() * Math.min(4, prop.height), prop.z + (Math.random() - 0.5) * prop.radius,
        Math.cos(ang) * spd, 5 + Math.random() * 11, Math.sin(ang) * spd,
        (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9,
        s, s * (0.6 + Math.random() * 0.7), s,
        2.2 + Math.random() * 1.4, groundY, i % 2 === 0 ? c1 : c2
      );
    }
  }

  _explosionBudget(now) {
    const arr = this.explosionTimes;
    while (arr.length && now - arr[0] > 0.35) arr.shift();
    arr.push(now);
    if (arr.length <= this.maxExplosionsPerWindow) return 1;
    return Math.max(0.3, this.maxExplosionsPerWindow / arr.length);
  }

  spawnExplosion(x, y, z, radius = 6, colorHex = "#ff7b1c") {
    const sc = Math.max(0.7, radius / 6.0);
    const budget = this._explosionBudget(performance.now() / 1000);
    this._spawnFlashLight(x, y + 1.8, z, this._col.set(colorHex).getHex(), 36 * sc, 56 * sc, 0.52);

    const fireN = Math.max(2, Math.round(6 * budget));
    for (let i = 0; i < fireN; i++) {
      const ox = (Math.random() - 0.5) * radius * 0.45;
      const oz = (Math.random() - 0.5) * radius * 0.45;
      this._spawnSprite({
        tex: this.fireTex,
        x: x + ox, y: y + 0.8 + Math.random() * 1.6, z: z + oz,
        vx: ox * 1.5, vy: 2.5 + Math.random() * 5.0 * sc, vz: oz * 1.5,
        startScale: 2.4 * sc, endScale: (9.5 + Math.random() * 4.5) * sc,
        life: 0.48 + Math.random() * 0.32, additive: true,
        color: i === 0 ? 0xfff5d6 : 0xff8a24, opacity: 0.96,
      });
    }

    const smokeN = Math.max(2, Math.round(7 * budget));
    for (let i = 0; i < smokeN; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.random() * radius * 0.38;
      this._spawnSprite({
        tex: this.smokeTex,
        x: x + Math.cos(ang) * dist, y: y + 1.2 + Math.random() * 2.2, z: z + Math.sin(ang) * dist,
        vx: Math.cos(ang) * (1.2 + Math.random() * 2.2), vy: 3.4 + Math.random() * 4.8 * sc, vz: Math.sin(ang) * (1.2 + Math.random() * 2.2),
        startScale: 2.8 * sc, endScale: (12.0 + Math.random() * 5.0) * sc,
        life: 1.35 + Math.random() * 0.95, additive: false,
        color: 0x3b3530, opacity: 0.78, drag: 0.97,
      });
    }

    const chunks = Math.max(3, Math.round(Math.min(18, Math.round(9 * sc)) * budget));
    for (let i = 0; i < chunks; i++) {
      const isEmber = i % 3 === 0;
      const s = isEmber ? 0.14 : 0.18 + Math.random() * 0.36;
      const ang = Math.random() * Math.PI * 2;
      const spd = (5 + Math.random() * 14) * sc;
      (isEmber ? this.emberBatch : this.rockBatch).spawn(
        x, y + 0.6, z,
        Math.cos(ang) * spd, (6 + Math.random() * 13) * sc, Math.sin(ang) * spd,
        (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12,
        s, s, s,
        isEmber ? 1.1 : 2.1, y,
        this._col.set(isEmber ? "#ffb347" : "#29231f")
      );
    }

    const ring = this._acquire(this.ringPool);
    ring.active = true;
    ring.mesh.visible = true;
    ring.mat.color.set(colorHex);
    ring.mat.opacity = 0.75;
    ring.mesh.position.set(x, y + 0.25, z);
    ring.mesh.scale.setScalar(1.0);
    ring.maxScale = radius * 1.9;
    ring.life = 0.42;
    ring.maxLife = 0.42;
  }

  spawnBeam(p1, p2, colorHex = "#38bdf8", radius = 0.08, life = 0.18) {
    _v.subVectors(p2, p1);
    const len = _v.length();
    if (len < 0.05) return;
    const b = this._acquire(this.beamPool);
    b.active = true;
    b.mesh.visible = true;
    b.mat.color.set(colorHex);
    b.mat.opacity = 0.95;
    b.mesh.scale.set(radius, radius, len);
    b.mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    b.mesh.lookAt(p2);
    b.life = life;
    b.maxLife = life;
  }

  spawnOrbitalRailshot(p1, p2) {
    this.spawnBeam(p1, p2, "#ffffff", 0.18, 0.36);
    this.spawnBeam(p1, p2, "#38bdf8", 0.48, 0.46);
    this._spawnFlashLight(p2.x, p2.y + 1.5, p2.z, 0x38bdf8, 42, 65, 0.45);
  }

  spawnMechTransformRing(x, y, z, colorHex = "#ff9f1c") {
    this._spawnFlashLight(x, y + 2.5, z, this._col.set(colorHex).getHex(), 32, 42, 0.55);
    const ring = this._acquire(this.ringPool);
    ring.active = true;
    ring.mesh.visible = true;
    ring.mat.color.set(colorHex);
    ring.mat.opacity = 0.9;
    ring.mesh.position.set(x, y + 0.3, z);
    ring.mesh.scale.setScalar(1);
    ring.maxScale = 11.5;
    ring.life = 0.55;
    ring.maxLife = 0.55;
  }

  // v2.0.2: small pooled hit spark for shotgun/buckshot pellets and bullet impacts. No flash light, no debris.
  spawnImpact(x, y, z, colorHex = "#ffd166", scale = 1) {
    for (let i = 0; i < 3; i++) {
      this._spawnSprite({
        tex: this.sparkTex,
        x: x + (Math.random() - 0.5) * 0.3, y: y + (Math.random() - 0.5) * 0.3, z: z + (Math.random() - 0.5) * 0.3,
        vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 3,
        startScale: 0.35 * scale, endScale: (1.1 + Math.random() * 0.5) * scale,
        life: 0.16 + Math.random() * 0.1, additive: true,
        color: i === 0 ? 0xfff1c8 : colorHex, opacity: 0.9,
      });
    }
  }

  spawnTargetMarker(x, y, z, radius = 9, colorHex = "#e05a3a", life = 1.6) {
    const m = this._acquire(this.markerPool);
    m.active = true;
    m.mesh.visible = true;
    m.mat.color.set(colorHex === "#ff4d6d" ? "#e05a3a" : colorHex);
    m.mat.opacity = 0.36;
    const clampedY = Math.min(y, 3.35) + 0.12;
    m.mesh.position.set(x, clampedY, z);
    m.mesh.scale.setScalar(radius);
    m.life = life;
    m.maxLife = life;
    m.x = x; m.z = z; m.color = colorHex; m.baseScale = radius;
  }

  spawnFighterJet(targetX, targetZ, yawOrDrop = null, onDropArg = null) {
    const onDrop = typeof yawOrDrop === "function" ? yawOrDrop : onDropArg;
    const hasYaw = typeof yawOrDrop === "number" && Number.isFinite(yawOrDrop);
    const g = new THREE.Group();
    const jetMdl = this.assets?.cloneModel("fighter_jet");
    if (jetMdl) {
      jetMdl.scale.setScalar(2.4);
      jetMdl.rotation.y = Math.PI / 2; // Align X-axis Meshy jet nose with +Z flight direction
      g.add(jetMdl);
    } else {
      const body = new THREE.Mesh(
        new THREE.ConeGeometry(1.1, 7.5, 6),
        new THREE.MeshStandardMaterial({ color: "#64748b", roughness: 0.45, metalness: 0.7 })
      );
      body.rotation.x = Math.PI / 2;
      g.add(body);
    }
    const abMat = new THREE.MeshBasicMaterial({ color: "#ff9b38", blending: THREE.AdditiveBlending });
    for (const sx of [-0.65, 0.65]) {
      const ab = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.6, 8), abMat);
      ab.rotation.x = -Math.PI / 2;
      ab.position.set(sx, 0, -4.4);
      g.add(ab);
    }
    const dirX = hasYaw ? Math.sin(yawOrDrop) : Math.cos(Math.random() * Math.PI * 2);
    const dirZ = hasYaw ? Math.cos(yawOrDrop) : Math.sin(Math.random() * Math.PI * 2);
    const dLen = Math.hypot(dirX, dirZ) || 1;
    const fx = dirX / dLen, fz = dirZ / dLen;
    const dist = 165;
    const startX = targetX - fx * dist;
    const startZ = targetZ - fz * dist;
    const endX = targetX + fx * dist;
    const endZ = targetZ + fz * dist;
    const alt = 38;
    g.position.set(startX, alt, startZ);
    g.lookAt(endX, alt, endZ);
    this.root.add(g);
    this.jets.push({ group: g, startX, startZ, endX, endZ, alt, t: 0, duration: 2.3, dropped: false, onDrop, trailTimer: 0 });
  }

  spawnMushroomCloud(x, y, z) {
    this.spawnExplosion(x, y, z, 20, "#ff7b1c");
    const n = this.nukePool.find((q) => !q.active) || this.nukePool[0];
    n.active = true;
    n.group.visible = true;
    n.group.position.set(x, y, z);
    n.group.scale.setScalar(0.6);
    n.life = 4.2;
    n.maxLife = 4.2;
    if (!this.nukes.includes(n)) this.nukes.push(n);
  }

  update(dt) {
    this.fireBatch.update(dt);
    this.smokeBatch.update(dt);
    this.sparkBatch.update(dt);
    this.rockBatch.update(dt);
    this.boxBatch.update(dt);
    this.emberBatch.update(dt);
    this.sprites.length = this.fireBatch.count + this.smokeBatch.count + this.sparkBatch.count;
    this.debris.length = this.rockBatch.count + this.boxBatch.count + this.emberBatch.count;

    let activeBeams = 0;
    for (const b of this.beamPool) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) { b.active = false; b.mesh.visible = false; continue; }
      b.mat.opacity = (b.life / b.maxLife) * 0.95;
      activeBeams++;
    }
    this.beams.length = activeBeams;

    for (const r of this.ringPool) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) { r.active = false; r.mesh.visible = false; continue; }
      const p = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(1 + p * r.maxScale);
      r.mat.opacity = (1 - p) * 0.8;
    }

    let activeLights = 0;
    for (const s of this.lightPool) {
      if (s.life <= 0) { if (s.light.intensity !== 0) s.light.intensity = 0; continue; }
      s.life -= dt;
      if (s.life <= 0) { s.light.intensity = 0; continue; }
      s.light.intensity = s.maxIntensity * (s.life / s.maxLife);
      activeLights++;
    }
    this.lights.length = activeLights;

    this.targetMarkers.length = 0;
    for (const m of this.markerPool) {
      if (!m.active) continue;
      m.life -= dt;
      if (m.life <= 0) { m.active = false; m.mesh.visible = false; continue; }
      m.mat.opacity = 0.4 + Math.sin(m.life * 18) * 0.35;
      this.targetMarkers.push(m);
    }

    for (let i = this.jets.length - 1; i >= 0; i--) {
      const j = this.jets[i];
      j.t += dt / j.duration;
      if (j.t >= 1) {
        this.root.remove(j.group);
        this.jets.splice(i, 1);
        continue;
      }
      const x = j.startX + (j.endX - j.startX) * j.t;
      const z = j.startZ + (j.endZ - j.startZ) * j.t;
      j.group.position.set(x, j.alt, z);
      j.trailTimer += dt;
      if (j.trailTimer > 0.04) {
        j.trailTimer = 0;
        this._spawnSprite({ tex: this.smokeTex, x, y: j.alt, z, startScale: 1.6, endScale: 5.2, life: 1.1, additive: false, color: 0xe2e8f0, opacity: 0.42 });
      }
      if (!j.dropped && j.t >= 0.48) {
        j.dropped = true;
        // v2.0.2: callers pass a yaw number here, which threw "j.onDrop is not a function" mid-flight.
        if (typeof j.onDrop === "function") j.onDrop();
      }
    }

    for (let i = this.nukes.length - 1; i >= 0; i--) {
      const n = this.nukes[i];
      n.life -= dt;
      if (n.life <= 0) {
        n.active = false;
        n.group.visible = false;
        this.nukes.splice(i, 1);
        continue;
      }
      const p = 1 - n.life / n.maxLife;
      n.group.scale.setScalar(0.6 + p * 1.15);
      const op = Math.max(0, 1 - p * p);
      n.stemMat.opacity = op * 0.72;
      n.capMat.opacity = op * 0.82;
    }
  }

  // Activate every pooled effect (far below the map) so renderer.compileAsync compiles their shader variants at load.
  prewarm() {
    this.spawnExplosion(0, -400, 0, 8, "#ff7b1c");
    this.spawnBeam(new THREE.Vector3(0, -400, 0), new THREE.Vector3(0, -400, -10), "#38bdf8", 0.1, 0.2);
    this.spawnMechTransformRing(0, -400, 0);
    this.spawnTargetMarker(0, -400, 0, 9);
    this.spawnMushroomCloud(0, -400, 0);
    this.spawnPropDebris({ radius: 3, x: 0, z: 0, height: 2 }, -400);
    for (const b of [this.fireBatch, this.smokeBatch, this.sparkBatch]) b.update(0.001);
    for (const d of [this.rockBatch, this.boxBatch, this.emberBatch]) d.update(0.001);
    for (const s of this.lightPool) { s.life = 0; s.light.intensity = 0; }
  }

  reset() {
    this.fireBatch.count = 0; this.fireBatch.geo.instanceCount = 0;
    this.smokeBatch.count = 0; this.smokeBatch.geo.instanceCount = 0;
    this.sparkBatch.count = 0; this.sparkBatch.geo.instanceCount = 0;
    this.rockBatch.count = 0; this.rockBatch.mesh.count = 0;
    this.boxBatch.count = 0; this.boxBatch.mesh.count = 0;
    this.emberBatch.count = 0; this.emberBatch.mesh.count = 0;
    for (const b of this.beamPool) { b.active = false; b.mesh.visible = false; }
    for (const r of this.ringPool) { r.active = false; r.mesh.visible = false; }
    for (const m of this.markerPool) { m.active = false; m.mesh.visible = false; }
    for (const n of this.nukePool) { n.active = false; n.group.visible = false; }
    for (const l of this.lightPool) { l.active = false; l.light.intensity = 0; }
    for (const j of this.jets) this.root.remove(j.group);
    this.jets.length = 0;
    this.nukes.length = 0;
  }

  dispose() {
    this.scene.remove(this.root);
    this.fireTex.dispose();
    this.smokeTex.dispose();
    this.sparkTex.dispose();
  }
}
