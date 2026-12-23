import * as THREE from "./vendor/three.module.min.js";
import { createRunwayTextures, createOceanMaterial } from "./textures.js";

// ============================================================================
// Touchdown Pro v2.0.0 — Free Flight Simulator
// Unified ~16 km x 16 km open-world archipelago + 360° flight physics.
// ============================================================================

const KT = 0.514444; // knots -> m/s
const FPM = 196.850394; // m/s -> ft/min
const M2FT = 3.28084;
const D2R = Math.PI / 180;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

export const FF_SPAWNS = [
  { id: "coastal", icon: "🛫", name: "Coastal Int'l Runway (Takeoff)", desc: "Lined up on RWY 36 threshold, engines idling. Full takeoff roll & rotation!" },
  { id: "carrier", icon: "⚓", name: "USS Horizon Carrier (Catapult)", desc: "On the catapult track. Full throttle fires the steam catapult launch!" },
  { id: "pine", icon: "🏔️", name: "Pine Ridge Mountain Strip (Takeoff)", desc: "High alpine plateau airstrip at 1,770 ft, ringed by peaks & pines." },
  { id: "air", icon: "🌤️", name: "Air Start (3,000 ft Cruise)", desc: "Instant airborne flight over the archipelago, heading north." },
];
export const FF_WEATHERS = [
  { id: "daylight", icon: "☀️", name: "Clear Day" },
  { id: "sunset", icon: "🌅", name: "Golden Sunset" },
  { id: "night", icon: "🌙", name: "Night Lights" },
  { id: "storm", icon: "⛈️", name: "Stormy Crosswind" },
];

// Airfields / landable surfaces. Local frame: u = along heading (fwd when hdg 0 = -Z), v = right of heading.
export const AIRFIELDS = [
  { id: "coastal", name: "Coastal Int'l", short: "CSTL", icon: "🛫", x: -2600, z: 1800, hdg: 0, len: 2400, wid: 50, elev: 4, carrier: false, num: "36" },
  { id: "carrier", name: "USS Horizon", short: "CVN", icon: "⚓", x: 1900, z: 3100, hdg: 350, len: 300, wid: 72, elev: 17.2, carrier: true, num: "CAT" },
  { id: "pine", name: "Pine Ridge Mtn", short: "PINE", icon: "🏔️", x: -3300, z: -3600, hdg: 40, len: 900, wid: 30, elev: 540, carrier: false, num: "04" },
  { id: "redrock", name: "Red Rock Mesa", short: "ROCK", icon: "🏜️", x: 3400, z: -3100, hdg: 300, len: 1200, wid: 36, elev: 212, carrier: false, num: "30" },
];

function afFrame(a) {
  const h = a.hdg * D2R;
  a.fx = -Math.sin(h); a.fz = -Math.cos(h);
  a.rx = Math.cos(h); a.rz = -Math.sin(h);
}
AIRFIELDS.forEach(afFrame);
const AF = Object.fromEntries(AIRFIELDS.map((a) => [a.id, a]));

function localUV(a, x, z) {
  const dx = x - a.x, dz = z - a.z;
  return { u: dx * a.fx + dz * a.fz, v: dx * a.rx + dz * a.rz };
}
function fromUV(a, u, v, y = 0) {
  return new THREE.Vector3(a.x + a.fx * u + a.rx * v, y, a.z + a.fz * u + a.rz * v);
}

// ---------------------------------------------------------------- terrain ---
function hsh(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hsh(ix, iz), b = hsh(ix + 1, iz), c = hsh(ix, iz + 1), d = hsh(ix + 1, iz + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}
function fbm(x, z) {
  return vnoise(x, z) * 0.55 + vnoise(x * 2.07 + 13.1, z * 2.07 - 7.3) * 0.3 + vnoise(x * 4.3 - 3.7, z * 4.3 + 5.9) * 0.15;
}
function bump(x, z, cx, cz, r) {
  const d = Math.hypot(x - cx, z - cz) / r;
  if (d >= 1) return 0;
  const t = 1 - d;
  return t * t * (3 - 2 * t);
}
function smooth01(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

const ARCHES = [
  { x: 4050, z: -2350, ry: 0.55, R: 95 },
  { x: 2620, z: -4150, ry: -0.4, R: 80 },
];

export function rawTerrainHeight(x, z) {
  const n = fbm(x * 0.00055, z * 0.00055);
  const n2 = fbm(x * 0.0021 + 40, z * 0.0021 - 20);
  let h = -34 + n * 8;
  // West / southwest mainland with coastal airport
  const main = bump(x, z, -3100, 300, 3700);
  h = Math.max(h, -34 + main * (46 + n * 30));
  // Northern isles
  h = Math.max(h, -34 + bump(x, z, 200, -6500, 1900) * (70 + n * 60));
  h = Math.max(h, -34 + bump(x, z, 5200, -6400, 1500) * (90 + n * 50));
  h = Math.max(h, -34 + bump(x, z, -6800, -1200, 1300) * (80 + n * 60));
  // Pine Ridge alpine massif
  const pine = bump(x, z, -3500, -3900, 2900);
  if (pine > 0) {
    const ridge = Math.pow(1 - Math.abs(n2 * 2 - 1), 1.6);
    h = Math.max(h, -34 + pine * (120 + ridge * 760 + n * 120));
  }
  // Red Rock mesas
  const red = bump(x, z, 3700, -3500, 3000);
  if (red > 0) {
    const m = fbm(x * 0.0011 + 90, z * 0.0011 + 33);
    const plateau = smooth01(0.42, 0.5, m) * 215;
    h = Math.max(h, -34 + red * (60 + plateau + n2 * 40 + m * 60));
  }
  // small central isle
  h = Math.max(h, -34 + bump(x, z, 300, -300, 900) * (40 + n * 30));
  return h;
}

// Flattened terrain: returns {h, onSurface, af, u, v}
const _surf = { h: 0, af: null, onRunway: false, terrain: 0 };
export function surfaceAt(x, z) {
  let terrain = rawTerrainHeight(x, z);
  _surf.af = null; _surf.onRunway = false;
  for (const a of AIRFIELDS) {
    if (a.carrier) continue;
    const { u, v } = localUV(a, x, z);
    const au = Math.abs(u), av = Math.abs(v);
    const hu = a.len / 2 + 90, hv = a.wid / 2 + 70;
    if (au < hu + 140 && av < hv + 220) {
      const tu = 1 - smooth01(hu, hu + 140, au);
      const tv = 1 - smooth01(hv, hv + 220, av);
      const t = Math.min(tu, tv);
      terrain = lerp(terrain, a.elev - 0.35, t);
      if (au <= a.len / 2 + 6 && av <= a.wid / 2 + 4) { _surf.af = a; _surf.onRunway = true; }
      else if (!_surf.af && au <= hu && av <= hv) { _surf.af = a; }
    }
  }
  _surf.terrain = terrain;
  let h = terrain;
  // Carrier deck (axis-aligned-ish rectangle in carrier frame)
  const c = AF.carrier;
  const cuv = localUV(c, x, z);
  if (Math.abs(cuv.u) <= c.len / 2 + 18 && Math.abs(cuv.v) <= c.wid / 2 + 2) {
    h = c.elev; _surf.af = c; _surf.onRunway = true;
  } else if (terrain < 0) {
    h = 0; // ocean surface
  }
  _surf.h = h;
  return _surf;
}

// ----------------------------------------------------------------- world ---
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makePineTemplate() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 5, 5), new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 1 }));
  trunk.position.y = 2.5;
  g.add(trunk);
  const leaf = new THREE.MeshStandardMaterial({ color: 0x1f4d2a, roughness: 0.95 });
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(4.2 - i * 1.0, 6.5, 7), leaf);
    cone.position.y = 6 + i * 3.6;
    g.add(cone);
  }
  return g;
}

export function buildFreeFlightWorld(weather, quality, maxAniso = 8) {
  const group = new THREE.Group();
  const isNight = weather === "night" || weather === "storm";
  const isStorm = weather === "storm";
  const perf = quality === "perf";
  const beacons = [];
  const anim = { oceanMat: null, rain: null, clouds: null };

  // Ocean
  const oceanMat = createOceanMaterial(weather === "night" ? "night" : weather);
  const oceanGeo = new THREE.PlaneGeometry(44000, 44000, perf ? 48 : 110, perf ? 48 : 110);
  oceanGeo.rotateX(-Math.PI / 2);
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = 0;
  group.add(ocean);
  anim.oceanMat = oceanMat;

  // Terrain
  const seg = quality === "ultra" ? 300 : quality === "high" ? 220 : 150;
  const size = 17600;
  const tGeo = new THREE.PlaneGeometry(size, size, seg, seg);
  tGeo.rotateX(-Math.PI / 2);
  const pos = tGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();
  const cSand = new THREE.Color(weather === "night" ? 0x6b6350 : 0xd9c89a);
  const cGrass = new THREE.Color(weather === "night" ? 0x14261a : 0x3c6b34);
  const cForest = new THREE.Color(weather === "night" ? 0x0e1d14 : 0x244d26);
  const cRock = new THREE.Color(weather === "night" ? 0x2c2a30 : 0x6b6660);
  const cSnow = new THREE.Color(weather === "night" ? 0x8d97ad : 0xf1f5f9);
  const cRed = new THREE.Color(weather === "night" ? 0x3a201a : 0xa8542f);
  const cRedTop = new THREE.Color(weather === "night" ? 0x4a2c22 : 0xc2703f);
  const cDeep = new THREE.Color(weather === "night" ? 0x04101c : 0x123246);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const s = surfaceAt(x, z);
    const h = s.terrain;
    pos.setY(i, h);
    const red = bump(x, z, 3700, -3500, 3100);
    if (h < -1.5) col.copy(cDeep).lerp(cSand, smooth01(-8, -1.5, h) * 0.6);
    else if (h < 3.2) col.copy(cSand);
    else if (red > 0.25) col.copy(cRed).lerp(cRedTop, smooth01(120, 230, h));
    else if (h < 260) col.copy(cGrass).lerp(cForest, smooth01(40, 200, h));
    else if (h < 640) col.copy(cForest).lerp(cRock, smooth01(260, 560, h));
    else col.copy(cRock).lerp(cSnow, smooth01(640, 800, h));
    const v = 0.92 + fbm(x * 0.01, z * 0.01) * 0.16;
    colors[i * 3] = col.r * v; colors[i * 3 + 1] = col.g * v; colors[i * 3 + 2] = col.b * v;
  }
  tGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  tGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.0 }));
  terrain.receiveShadow = !perf;
  group.add(terrain);

  // Pine forests (instanced)
  const pineCount = perf ? 900 : quality === "high" ? 2200 : 3600;
  const tpl = makePineTemplate();
  const trunkMesh = tpl.children[0];
  const coneGeos = tpl.children.slice(1);
  const trunkIM = new THREE.InstancedMesh(trunkMesh.geometry, trunkMesh.material, pineCount);
  const coneIMs = coneGeos.map((c) => new THREE.InstancedMesh(c.geometry, c.material, pineCount));
  const dummy = new THREE.Object3D();
  let placed = 0, tries = 0;
  let seed = 12345;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  while (placed < pineCount && tries < pineCount * 12) {
    tries++;
    const x = (rnd() - 0.5) * 16000, z = (rnd() - 0.5) * 16000;
    const s = surfaceAt(x, z);
    const h = s.terrain;
    const alpine = bump(x, z, -3500, -3900, 3200);
    const main = bump(x, z, -3100, 300, 3700);
    if (h < 14 || h > 600) continue;
    if (alpine < 0.05 && main < 0.08) continue;
    if (bump(x, z, 3700, -3500, 3100) > 0.2) continue;
    let nearAf = false;
    for (const a of AIRFIELDS) {
      const { u, v } = localUV(a, x, z);
      if (Math.abs(u) < a.len / 2 + 120 && Math.abs(v) < a.wid / 2 + 110) nearAf = true;
    }
    if (nearAf) continue;
    if (rnd() > 0.35 + alpine * 0.65) continue;
    const sc = 0.8 + rnd() * 1.1;
    dummy.position.set(x, h - 0.5, z);
    dummy.rotation.set(0, rnd() * 6.28, 0);
    dummy.scale.set(sc, sc * (0.9 + rnd() * 0.4), sc);
    dummy.updateMatrix();
    trunkIM.setMatrixAt(placed, dummy.matrix);
    coneGeos.forEach((c, k) => {
      const d2 = new THREE.Object3D();
      d2.position.copy(dummy.position);
      d2.position.y += c.position.y * dummy.scale.y;
      d2.rotation.copy(dummy.rotation);
      d2.scale.copy(dummy.scale);
      d2.updateMatrix();
      coneIMs[k].setMatrixAt(placed, d2.matrix);
    });
    placed++;
  }
  trunkIM.count = placed;
  coneIMs.forEach((m) => { m.count = placed; });
  group.add(trunkIM, ...coneIMs);

  // Runways
  const asphalt = createRunwayTextures("asphalt", maxAniso);
  const carrierTex = createRunwayTextures("carrier", maxAniso);
  const lightMats = {
    white: new THREE.MeshBasicMaterial({ color: isNight ? 0xfffbe0 : 0xd9d2b0 }),
    green: new THREE.MeshBasicMaterial({ color: 0x22ff88 }),
    red: new THREE.MeshBasicMaterial({ color: 0xff3344 }),
    blue: new THREE.MeshBasicMaterial({ color: 0x3b82f6 }),
    amber: new THREE.MeshBasicMaterial({ color: 0xffb020 }),
  };
  const lightGeo = new THREE.SphereGeometry(isNight ? 0.95 : 0.6, 6, 6);
  const papiMeshes = [];

  for (const a of AIRFIELDS) {
    if (a.carrier) continue;
    const rg = new THREE.Group();
    rg.position.set(a.x, a.elev, a.z);
    rg.rotation.y = -a.hdg * D2R;
    const tex = { map: asphalt.map.clone(), roughnessMap: asphalt.roughnessMap, normalMap: asphalt.normalMap };
    tex.map.wrapS = tex.map.wrapT = THREE.RepeatWrapping;
    tex.map.repeat.set(1, Math.max(1, Math.round(a.len / 700)));
    tex.map.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map: tex.map, roughnessMap: asphalt.roughnessMap, roughness: 0.86, metalness: 0.04 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(a.wid, 0.5, a.len), mat);
    slab.position.y = -0.25;
    slab.receiveShadow = true;
    rg.add(slab);
    // shoulders / apron glow at night
    const shoulder = new THREE.Mesh(new THREE.PlaneGeometry(a.wid + 26, a.len + 60), new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.95 }));
    shoulder.rotation.x = -Math.PI / 2;
    shoulder.position.y = -0.3;
    rg.add(shoulder);

    // Painted markings via canvas plane
    const mk = canvasTex(256, 1024, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(240,244,250,0.92)";
      // centerline dashes
      for (let y = 120; y < h - 120; y += 70) ctx.fillRect(w / 2 - 4, y, 8, 40);
      // threshold piano keys both ends
      for (const yy of [14, h - 74]) for (let i = 0; i < 8; i++) ctx.fillRect(18 + i * 28, yy, 16, 60);
      // edge lines
      ctx.fillRect(6, 0, 5, h); ctx.fillRect(w - 11, 0, 5, h);
      // aiming point blocks
      ctx.fillRect(w * 0.2, h * 0.2, 26, 120); ctx.fillRect(w * 0.8 - 26, h * 0.2, 26, 120);
      ctx.fillRect(w * 0.2, h * 0.68, 26, 120); ctx.fillRect(w * 0.8 - 26, h * 0.68, 26, 120);
      // runway numbers
      ctx.font = "bold 64px sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#f0f4fa";
      ctx.fillText(a.num, w / 2, 130);
      ctx.save(); ctx.translate(w / 2, h - 130); ctx.rotate(Math.PI);
      const opp = String((Number(a.num) + 18) % 36 || 36).padStart(2, "0");
      ctx.fillText(opp, 0, 0); ctx.restore();
    });
    const marks = new THREE.Mesh(new THREE.PlaneGeometry(a.wid, a.len), new THREE.MeshBasicMaterial({ map: mk, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    marks.rotation.x = -Math.PI / 2;
    marks.position.y = 0.03;
    rg.add(marks);

    // Edge lights (both sides), threshold green (-Z end? local -Z is +u => far end), use both ends
    const step = a.len > 1500 ? 60 : 45;
    for (let u = -a.len / 2; u <= a.len / 2 + 1; u += step) {
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(lightGeo, Math.abs(u) > a.len / 2 - 200 ? lightMats.amber : lightMats.white);
        m.position.set(s * (a.wid / 2 + 2), 0.6, -u);
        rg.add(m);
      }
    }
    for (const end of [-1, 1]) {
      for (let v = -a.wid / 2; v <= a.wid / 2; v += a.wid / 8) {
        const g = new THREE.Mesh(lightGeo, end < 0 ? lightMats.green : lightMats.red);
        g.position.set(v, 0.6, end * (a.len / 2 + 1.5));
        rg.add(g);
        const g2 = new THREE.Mesh(lightGeo, end < 0 ? lightMats.red : lightMats.green);
        g2.position.set(v, 0.6, -end * (a.len / 2 + 1.5) + end * 0.0);
        if (end < 0) rg.add(g2);
      }
    }
    // Approach lights (ALS) extending from the -u (south) threshold along -u
    for (let k = 1; k <= 12; k++) {
      for (const s of [-1, 0, 1]) {
        const m = new THREE.Mesh(lightGeo, lightMats.white);
        m.position.set(s * 3.2, 0.8, a.len / 2 + k * 30);
        rg.add(m);
      }
    }
    // PAPI (4 lights) left of runway near touchdown zone of -u end
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), new THREE.MeshBasicMaterial({ color: i < 2 ? 0xffffff : 0xff2b3a }));
      m.position.set(-a.wid / 2 - 10 - i * 3.2, 0.9, a.len / 2 - 300);
      rg.add(m);
      papiMeshes.push(m);
    }
    group.add(rg);
  }

  // ---- Coastal International buildings, tower, skyline ----
  {
    const a = AF.coastal;
    const bmat = new THREE.MeshStandardMaterial({ color: 0xb9c2cc, roughness: 0.6, metalness: 0.3 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.4 });
    const winMat = new THREE.MeshBasicMaterial({ color: isNight ? 0xffd98a : 0x1e3a5f });
    const side = -1; // west side (-v)
    const hangarSpots = [-700, -380, -60, 260];
    for (const u of hangarSpots) {
      const p = fromUV(a, u, side * 190);
      const hgt = 22;
      const hb = new THREE.Mesh(new THREE.BoxGeometry(70, hgt, 90), bmat);
      hb.position.set(p.x, a.elev + hgt / 2, p.z);
      hb.rotation.y = -a.hdg * D2R;
      hb.castShadow = !perf;
      group.add(hb);
      const rf = new THREE.Mesh(new THREE.CylinderGeometry(36, 36, 92, 3, 1, false, 0, Math.PI), roof);
      rf.rotation.z = Math.PI / 2; rf.rotation.y = Math.PI / 2 - a.hdg * D2R;
      rf.position.set(p.x, a.elev + hgt, p.z);
      rf.scale.set(1, 1, 0.55);
      group.add(rf);
    }
    // Terminal
    const tp = fromUV(a, 560, side * 230);
    const term = new THREE.Mesh(new THREE.BoxGeometry(80, 18, 300), new THREE.MeshStandardMaterial({ color: 0xd6dde6, roughness: 0.45, metalness: 0.35 }));
    term.position.set(tp.x, a.elev + 9, tp.z);
    term.rotation.y = -a.hdg * D2R;
    term.castShadow = !perf;
    group.add(term);
    const tg = new THREE.Mesh(new THREE.BoxGeometry(82, 6, 290), winMat);
    tg.position.set(tp.x, a.elev + 12, tp.z);
    tg.rotation.y = -a.hdg * D2R;
    group.add(tg);
    // Control tower
    const cp = fromUV(a, 420, side * 130);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 6, 62, 12), bmat);
    shaft.position.set(cp.x, a.elev + 31, cp.z);
    shaft.castShadow = !perf;
    group.add(shaft);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(11, 8, 8, 12), winMat);
    cab.position.set(cp.x, a.elev + 66, cp.z);
    group.add(cab);
    const cabRoof = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 1.4, 12), roof);
    cabRoof.position.set(cp.x, a.elev + 70.5, cp.z);
    group.add(cabRoof);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 8), new THREE.MeshBasicMaterial({ color: 0x66ff99 }));
    beacon.position.set(cp.x, a.elev + 73, cp.z);
    group.add(beacon);
    beacons.push({ mesh: beacon, phase: 0 });

    // Coastal skyline on the east side across the bay? place on mainland north-west of airport
    const towers = perf ? 26 : 60;
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const cityIM = new THREE.InstancedMesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0x8d9aab, roughness: 0.4, metalness: 0.45 }), towers);
    const winIM = new THREE.InstancedMesh(boxGeo, new THREE.MeshBasicMaterial({ color: isNight ? 0xffd27a : 0x294668 }), towers);
    let sd = 777;
    const r2 = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; };
    let ci = 0, guard = 0;
    while (ci < towers && guard < 2000) {
      guard++;
      const x = -5200 + r2() * 1500, z = 3300 + r2() * 1300;
      const srf = surfaceAt(x, z);
      if (srf.terrain < 3) continue;
      const w = 30 + r2() * 40, d = 30 + r2() * 40, hgt = 40 + r2() * 170;
      dummy.position.set(x, srf.terrain + hgt / 2, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(w, hgt, d);
      dummy.updateMatrix();
      cityIM.setMatrixAt(ci, dummy.matrix);
      dummy.scale.set(w * 1.01, hgt * 0.8, d * 1.01);
      dummy.position.y = srf.terrain + hgt * 0.48;
      dummy.updateMatrix();
      winIM.setMatrixAt(ci, dummy.matrix);
      ci++;
    }
    cityIM.count = ci; winIM.count = ci;
    group.add(cityIM, winIM);
  }

  // ---- USS Horizon carrier ----
  {
    const a = AF.carrier;
    const cg = new THREE.Group();
    cg.position.set(a.x, 0, a.z);
    cg.rotation.y = -a.hdg * D2R;
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x3b4452, metalness: 0.55, roughness: 0.58 });
    const redHull = new THREE.MeshStandardMaterial({ color: 0x7a1f24, metalness: 0.3, roughness: 0.7 });
    const islandMat = new THREE.MeshStandardMaterial({ color: 0x626e7e, metalness: 0.45, roughness: 0.48 });
    const lower = new THREE.Mesh(new THREE.BoxGeometry(46, 17, a.len + 40), hullMat);
    lower.position.set(0, 8.2, 0);
    lower.castShadow = !perf;
    cg.add(lower);
    const wl = new THREE.Mesh(new THREE.BoxGeometry(47, 3.6, a.len + 42), redHull);
    wl.position.set(0, 1.0, 0);
    cg.add(wl);
    const deckMat = new THREE.MeshStandardMaterial({ map: carrierTex.map, normalMap: carrierTex.normalMap, roughnessMap: carrierTex.roughnessMap, roughness: 0.82, metalness: 0.22 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(a.wid, 1.4, a.len + 22), deckMat);
    deck.position.set(0, a.elev - 0.7, 0);
    deck.receiveShadow = true;
    cg.add(deck);
    // angled deck painted stripe
    const ang = new THREE.Mesh(new THREE.PlaneGeometry(3, a.len * 0.8), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    ang.rotation.x = -Math.PI / 2; ang.rotation.z = 0.12;
    ang.position.set(-14, a.elev + 0.05, 10);
    cg.add(ang);
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(1.4, a.len * 0.9), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    cl.rotation.x = -Math.PI / 2;
    cl.position.set(8, a.elev + 0.05, 0);
    cg.add(cl);
    // catapult tracks
    for (const v of [-6, 8]) {
      const cat = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 95), new THREE.MeshBasicMaterial({ color: 0x0b0f17 }));
      cat.rotation.x = -Math.PI / 2;
      cat.position.set(v, a.elev + 0.06, a.len / 2 - 60);
      cg.add(cat);
    }
    // island starboard
    const island = new THREE.Mesh(new THREE.BoxGeometry(11, 22, 36), islandMat);
    island.position.set(a.wid / 2 - 6.5, a.elev + 11, -10);
    island.castShadow = !perf;
    cg.add(island);
    const bwin = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.4, 18), new THREE.MeshBasicMaterial({ color: isNight ? 0x7dd3fc : 0x0f172a }));
    bwin.position.set(a.wid / 2 - 6.5, a.elev + 18.5, -10);
    cg.add(bwin);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 18, 8), islandMat);
    mast.position.set(a.wid / 2 - 6.5, a.elev + 30, -10);
    cg.add(mast);
    const radar = new THREE.Mesh(new THREE.BoxGeometry(9, 4, 0.6), islandMat);
    radar.position.set(a.wid / 2 - 6.5, a.elev + 36, -10);
    cg.add(radar);
    const cb = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff1a8 }));
    cb.position.set(a.wid / 2 - 6.5, a.elev + 39.5, -10);
    cg.add(cb);
    beacons.push({ mesh: cb, phase: 1.3 });
    // arresting wires
    const wireMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.3 });
    for (const u of [-70, -52, -34, -16]) {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 44, 8), wireMat);
      wire.rotation.z = Math.PI / 2;
      wire.position.set(-4, a.elev + 0.16, -u);
      cg.add(wire);
    }
    // Fresnel meatball port side
    const flols = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.2, 2.0), new THREE.MeshStandardMaterial({ color: 0x111827 }));
    flols.position.set(-a.wid / 2 - 1.5, a.elev + 3.2, 50);
    cg.add(flols);
    const datum = new THREE.Mesh(new THREE.BoxGeometry(5, 0.45, 0.5), new THREE.MeshBasicMaterial({ color: 0x22ff77 }));
    datum.position.set(-a.wid / 2 - 1.5, a.elev + 3.2, 51.1);
    cg.add(datum);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffaa00 }));
    ball.position.set(-a.wid / 2 - 1.5, a.elev + 3.2, 51.5);
    cg.add(ball);
    // deck edge lights
    for (let u = -a.len / 2 - 8; u <= a.len / 2 + 8; u += 16) {
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(lightGeo, isNight ? lightMats.amber : lightMats.white);
        m.position.set(s * (a.wid / 2 + 0.6), a.elev + 0.4, u);
        cg.add(m);
      }
    }
    // wake
    const wakeTex = canvasTex(128, 512, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, "rgba(220,242,255,0.5)");
      g.addColorStop(0.4, "rgba(180,224,250,0.22)");
      g.addColorStop(1, "rgba(120,185,230,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 512);
    });
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(50, 520), new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true, depthWrite: false }));
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(0, 0.6, a.len / 2 + 270);
    cg.add(wake);
    group.add(cg);
  }

  // ---- Pine Ridge: hangar + beacon ----
  {
    const a = AF.pine;
    const p = fromUV(a, 40, a.wid / 2 + 60);
    const hb = new THREE.Mesh(new THREE.BoxGeometry(40, 12, 34), new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.8 }));
    hb.position.set(p.x, a.elev + 6, p.z);
    hb.rotation.y = -a.hdg * D2R;
    hb.castShadow = !perf;
    group.add(hb);
    const bp = fromUV(a, -a.len / 2 - 40, a.wid / 2 + 30);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 18, 6), new THREE.MeshStandardMaterial({ color: 0xd1d5db }));
    pole.position.set(bp.x, a.elev + 9, bp.z);
    group.add(pole);
    const bc = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 8), new THREE.MeshBasicMaterial({ color: 0x66ff99 }));
    bc.position.set(bp.x, a.elev + 19, bp.z);
    group.add(bc);
    beacons.push({ mesh: bc, phase: 2.2 });
    // windsock
    const wp = fromUV(a, a.len / 2 - 60, -a.wid / 2 - 20);
    const ws = new THREE.Mesh(new THREE.ConeGeometry(1.2, 5, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0xff5a1f, side: THREE.DoubleSide }));
    ws.rotation.z = Math.PI / 2;
    ws.position.set(wp.x, a.elev + 8, wp.z);
    group.add(ws);
    const wpol = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 8, 6), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
    wpol.position.set(wp.x, a.elev + 4, wp.z);
    group.add(wpol);
  }

  // ---- Red Rock canyon: mesas details, arches, beacon ----
  {
    const rockMat = new THREE.MeshStandardMaterial({ color: weather === "night" ? 0x3d231c : 0xb35a33, roughness: 0.95 });
    const rockMat2 = new THREE.MeshStandardMaterial({ color: weather === "night" ? 0x4a2a20 : 0xc9713f, roughness: 0.95 });
    let sd = 4242;
    const r3 = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; };
    const butteCount = perf ? 10 : 22;
    for (let i = 0; i < butteCount; i++) {
      const ang = r3() * Math.PI * 2, rad = 900 + r3() * 1700;
      const x = 3700 + Math.cos(ang) * rad, z = -3500 + Math.sin(ang) * rad * 0.8;
      const s = surfaceAt(x, z);
      if (s.terrain < 20) continue;
      let nearAf = false;
      const { u, v } = localUV(AF.redrock, x, z);
      if (Math.abs(u) < AF.redrock.len / 2 + 200 && Math.abs(v) < 400) nearAf = true;
      if (nearAf) continue;
      const w = 80 + r3() * 160, hgt = 90 + r3() * 170;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.55, hgt, 7 + Math.floor(r3() * 3)), i % 2 ? rockMat : rockMat2);
      b.position.set(x, s.terrain + hgt / 2 - 6, z);
      b.rotation.y = r3() * 3;
      b.castShadow = !perf;
      group.add(b);
    }
    for (const ar of ARCHES) {
      const s = surfaceAt(ar.x, ar.z);
      const base = Math.max(s.terrain, 4);
      const g = new THREE.Group();
      g.position.set(ar.x, base, ar.z);
      g.rotation.y = ar.ry;
      const tor = new THREE.Mesh(new THREE.TorusGeometry(ar.R, ar.R * 0.22, 10, 28, Math.PI), rockMat2);
      tor.position.y = ar.R * 0.55;
      tor.castShadow = !perf;
      g.add(tor);
      for (const sde of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(ar.R * 0.2, ar.R * 0.3, ar.R * 0.6, 8), rockMat);
        leg.position.set(sde * ar.R, ar.R * 0.28, 0);
        g.add(leg);
      }
      ar.base = base;
      ar.centerY = base + ar.R * 0.55 + ar.R * 0.5;
      group.add(g);
    }
    const a = AF.redrock;
    const bp = fromUV(a, a.len / 2 + 40, a.wid / 2 + 30);
    const bc = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 8), new THREE.MeshBasicMaterial({ color: 0x66ff99 }));
    bc.position.set(bp.x, a.elev + 12, bp.z);
    group.add(bc);
    beacons.push({ mesh: bc, phase: 0.7 });
  }

  // ---- Clouds ----
  {
    const cMat = new THREE.MeshStandardMaterial({ color: isStorm ? 0x1e2b42 : weather === "night" ? 0x2a3650 : 0xf4f8ff, roughness: 0.95, transparent: true, opacity: isStorm ? 0.85 : 0.62, depthWrite: false });
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const n = perf ? 40 : 90;
    const clouds = new THREE.Group();
    let sd = 99;
    const r4 = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; };
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, cMat);
      m.scale.set(120 + r4() * 260, 30 + r4() * 50, 100 + r4() * 240);
      m.position.set((r4() - 0.5) * 20000, isStorm ? 700 + r4() * 300 : 1500 + r4() * 700, (r4() - 0.5) * 20000);
      clouds.add(m);
    }
    group.add(clouds);
    anim.clouds = clouds;
  }

  // ---- Rain (storm) ----
  if (isStorm) {
    const cnt = perf ? 1800 : 4200;
    const arr = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 260;
      arr[i * 3 + 1] = (Math.random() - 0.5) * 180;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 260;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    const rain = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xa9c4e8, size: 0.7, transparent: true, opacity: 0.55, depthWrite: false }));
    rain.frustumCulled = false;
    group.add(rain);
    anim.rain = rain;
  }

  // ---- Sky rings & canyon fly-throughs ----
  const rings = [];
  const ringGroup = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc53d, emissive: 0xffa200, emissiveIntensity: isNight ? 1.6 : 0.9, metalness: 0.6, roughness: 0.3 });
  const nextMat = new THREE.MeshStandardMaterial({ color: 0x7df9ff, emissive: 0x22d3ee, emissiveIntensity: 1.8, metalness: 0.4, roughness: 0.3 });
  const doneMat = new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.6, transparent: true, opacity: 0.45 });
  const ringGeo = new THREE.TorusGeometry(34, 3.2, 10, 36);
  const addRing = (x, y, z, tx, tz, kind = "ring") => {
    const m = new THREE.Mesh(ringGeo, goldMat);
    m.position.set(x, y, z);
    m.lookAt(tx, y, tz);
    ringGroup.add(m);
    rings.push({ mesh: m, x, y, z, kind, passed: false, r: 34 });
  };
  const routes = [
    ["coastal", "carrier"], ["carrier", "redrock"], ["redrock", "pine"], ["pine", "coastal"],
  ];
  for (const [ia, ib] of routes) {
    const A = AF[ia], B = AF[ib];
    const dist = Math.hypot(B.x - A.x, B.z - A.z);
    const n = Math.max(2, Math.round(dist / 1300));
    for (let k = 1; k < n; k++) {
      const t = k / n;
      const x = lerp(A.x, B.x, t), z = lerp(A.z, B.z, t);
      const s = surfaceAt(x, z);
      const base = Math.max(s.h, 0);
      const cruise = Math.max(A.elev, B.elev) + 260 + Math.sin(t * Math.PI) * 160;
      addRing(x, Math.max(base + 140, cruise), z, B.x, B.z);
    }
  }
  // departure rings straight out from Coastal runway 36
  for (const d of [900, 1900]) {
    const p = fromUV(AF.coastal, AF.coastal.len / 2 + d, 0);
    const q = fromUV(AF.coastal, AF.coastal.len / 2 + d + 100, 0);
    addRing(p.x, AF.coastal.elev + 60 + d * 0.12, p.z, q.x, q.z);
  }
  // canyon fly-through arches
  for (const ar of ARCHES) {
    const nx = Math.sin(ar.ry), nz = Math.cos(ar.ry);
    addRing(ar.x, ar.centerY, ar.z, ar.x + nx * 100, ar.z + nz * 100, "arch");
    rings[rings.length - 1].r = ar.R * 0.8;
    rings[rings.length - 1].mesh.visible = false;
  }
  group.add(ringGroup);

  return { group, anim, rings, ringGroup, beacons, ringMats: { goldMat, nextMat, doneMat }, papiMeshes };
}
