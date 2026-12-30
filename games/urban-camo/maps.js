// Urban Camo v1.0.0 — map builders (original maps)
import { THREE, surfaceMaterial } from "./render.js";

export const MAPS = [
  { id: "alley", name: "Rooftop Alley", desc: "Golden-hour back alley, rooftop garden & fire escape", tip: "Brick walls, blue vending machines and mossy planters are perfect disguises." },
  { id: "market", name: "Night Market", desc: "Lantern-lit stalls, crates and fabric awnings", tip: "Hide among the stall cloth, crates and barrels — match the stripes!" },
  { id: "station", name: "Station Laundromat", desc: "Tiled train platform beside a humming laundromat", tip: "White washers, tile walls and benches make sneaky silhouettes." },
];

function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function graffitiTexture(seed) {
  return canvasTexture(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    let s = seed;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const cols = ["#ff3fa4", "#23d5ff", "#ffe14d", "#7cff4d", "#ff7a1a", "#b14dff"];
    for (let i = 0; i < 5; i++) {
      g.strokeStyle = cols[Math.floor(rnd() * cols.length)];
      g.lineWidth = 10 + rnd() * 16;
      g.lineCap = "round";
      g.beginPath();
      let x = 30 + rnd() * 80, y = 60 + rnd() * 140;
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += 50 + rnd() * 50; y = 50 + rnd() * 150; g.quadraticCurveTo(x - 30, y + (rnd() - 0.5) * 80, x, y); }
      g.stroke();
    }
    g.fillStyle = "rgba(255,255,255,.85)";
    g.font = "bold 54px sans-serif";
    g.fillText(["BLEND!", "HIDE", "CAMO", "SEEK"][seed % 4], 40, 220);
  });
}

function lanternSignTexture(text, bg = "#f1d59a") {
  return canvasTexture(128, 384, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(120,60,20,.35)"; g.lineWidth = 4;
    for (let y = 12; y < h; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = "#1d1a2e";
    g.font = "bold 78px serif";
    g.textAlign = "center";
    const chars = [...text];
    chars.forEach((ch, i) => g.fillText(ch, w / 2, 90 + i * 90));
    g.fillStyle = "#b3261e"; g.beginPath(); g.arc(w / 2, h - 34, 18, 0, Math.PI * 2); g.fill();
  });
}

export class MapBuilder {
  constructor(scene, models) {
    this.scene = scene;
    this.models = models;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.colliders = [];
    this.floors = [];
    this.surfaces = [];
    this.spots = [];
    this.lanternLights = [];
    this.bounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
  }
  add(mesh, surfId) {
    if (surfId) { mesh.userData.surfId = surfId; this.surfaces.push(mesh); }
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }
  place(mesh, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadow = false) {
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = shadow; mesh.receiveShadow = shadow;
    this.group.add(mesh);
    return mesh;
  }
  box(matId, w, h, d, x, y, z, ry = 0, collide = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), surfaceMaterial(matId));
    m.position.set(x, y, z); m.rotation.y = ry;
    this.add(m, matId);
    if (collide) {
      const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
      const hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
      this.colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, minY: y - h / 2, maxY: y + h / 2 });
    }
    return m;
  }
  floor(x0, x1, z0, z1, y, ramp) { this.floors.push({ x0, x1, z0, z1, y, ramp }); }
  prop(name, x, y, z, ry = 0, scale = 1, collide = null, surfOverride = null) {
    const src = this.models[name];
    if (!src) return null;
    const o = src.clone(true);
    o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(scale);
    o.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true;
      const mn = (m.material && m.material.name) || "";
      let sid = surfOverride;
      if (!sid) {
        if (/vending_body|vending_trim/.test(mn)) sid = name === "vending_machine" && this.vendRed ? "vendred" : "vendblue";
        else if (/pipe_rust|barrel/.test(mn)) sid = "rust";
        else if (/wood|crate|bench_wood|stall/.test(mn)) sid = "wood";
        else if (/pot_/.test(mn)) sid = "redbrick";
        else if (/leaf/.test(mn)) sid = "moss";
        else if (/ac_metal|tank_metal|washer_body/.test(mn)) sid = "shutter";
        else if (/bin_/.test(mn)) sid = "teal";
        else if (/stall_cloth/.test(mn)) sid = "awning";
      }
      if (sid) {
        const sm = surfaceMaterial(sid);
        if (/leaf/.test(mn)) sm.side = THREE.DoubleSide;
        m.material = sm;
        m.userData.surfId = sid;
        this.surfaces.push(m);
      } else if (/lantern_paper/.test(mn)) {
        m.material = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa640, emissiveIntensity: 2.2, roughness: 0.8 });
      } else if (m.material) {
        m.material = m.material.clone();
      }
    });
    this.group.add(o);
    if (collide) {
      const [hw, hd, hh] = collide;
      this.colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, minY: y, maxY: y + hh });
    }
    return o;
  }
  lantern(x, y, z, light = true, scale = 1) {
    const o = this.prop("lantern", x, y, z, 0, scale);
    if (light && this.lanternLights.length < 10) {
      const l = new THREE.PointLight(0xffa64d, 6, 7, 1.8);
      l.position.set(x, y, z);
      this.group.add(l);
      this.lanternLights.push(l);
    }
    return o;
  }
  sign(x, y, z, ry, text) {
    const t = lanternSignTexture(text);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.95, 20, 1, true), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffb45a, emissiveMap: t, emissiveIntensity: 1.3, roughness: 0.8, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.y = ry;
    this.group.add(m);
    const cap = new THREE.MeshStandardMaterial({ color: 0x221810, roughness: 0.6 });
    for (const dy of [-0.49, 0.49]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 16), cap); c.position.set(x, y + dy, z); this.group.add(c); }
    const l = new THREE.PointLight(0xffa64d, 4, 6, 1.8); l.position.set(x, y, z); this.group.add(l);
  }
  graffiti(x, y, z, ry, seed, w = 2.4, h = 1.2) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: graffitiTexture(seed), transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(x, y, z); m.rotation.y = ry;
    this.group.add(m);
  }
  spot(x, y, z, ry, pose, tag) { this.spots.push({ x, y, z, ry, pose, tag }); }
  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } });
  }
}

function skyline(b, night) {
  const mat = new THREE.MeshStandardMaterial({ color: night ? 0x1a1c2a : 0x4a3a36, roughness: 0.9 });
  const win = new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xffb454, emissiveIntensity: night ? 2.5 : 0.6 });
  let s = 11;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    const r = 42 + rnd() * 18;
    const w = 5 + rnd() * 6, h = 8 + rnd() * 22, d = 5 + rnd() * 6;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r);
    m.rotation.y = rnd() * 3;
    b.group.add(m);
    if (night || rnd() > 0.4) {
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, h * 0.6), win);
      wm.position.copy(m.position); wm.position.y = h / 2;
      wm.lookAt(0, wm.position.y, 0);
      b.group.add(wm);
    }
  }
}

export function buildMap(id, scene, models) {
  const b = new MapBuilder(scene, models);
  const data = { id, seekerSpawn: new THREE.Vector3(), hiderSpawns: [], exit: null, dareCenter: null };
  if (id === "market") buildMarket(b, data);
  else if (id === "station") buildStation(b, data);
  else buildAlley(b, data);
  data.colliders = b.colliders; data.floors = b.floors; data.surfaces = b.surfaces; data.spots = b.spots; data.bounds = b.bounds; data.group = b.group; data.builder = b;
  return data;
}

// ---------------- Rooftop Alley ----------------
function buildAlley(b, data) {
  b.bounds = { minX: -4.3, maxX: 11.2, minZ: -15.3, maxZ: 15.3 };
  // ground
  b.box("concrete", 9.2, 0.2, 31.4, 0, -0.1, 0, 0, false);
  b.floor(-4.6, 4.6, -15.7, 15.7, 0);
  // left brick wall (x=-4.6) with building mass behind
  b.box("brick", 0.6, 7, 31.4, -4.9, 3.5, 0);
  b.box("brick", 3, 7, 31.4, -6.7, 3.5, 0, 0, false);
  // right wall lower section (building under rooftop), z from -15.7..-6 and 8..15.7 solid brick; middle has stair opening
  b.box("brick", 0.6, 3.4, 9.7, 4.9, 1.7, -10.85);
  b.box("brick", 0.6, 3.4, 7.7, 4.9, 1.7, 11.85);
  // far end open rooftop railing overlooking blazing golden sunset + city skyline!
  const railMat = new THREE.MeshStandardMaterial({ color: 0x24262c, roughness: 0.52, metalness: 0.78 });
  b.place(new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.08, 0.08), railMat), 0, 1.08, 15.55);
  b.place(new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.05, 0.05), railMat), 0, 0.55, 15.55);
  b.place(new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.22, 0.26), new THREE.MeshStandardMaterial({ color: 0x3b3836, roughness: 0.9 })), 0, 0.11, 15.58);
  for (let rx = -4.5; rx <= 4.51; rx += 0.45) {
    b.place(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.05, 8), railMat), rx, 0.55, 15.55);
  }
  // Blazing golden sunset sun + layered warm halo directly at the open end of the alley
  const sunDiscMat = new THREE.MeshBasicMaterial({ color: 0xfff5d4, fog: false });
  b.place(new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 24), sunDiscMat), 1.4, 5.8, 52);
  const sunHaloMat = new THREE.MeshBasicMaterial({ color: 0xffa447, transparent: true, opacity: 0.36, fog: false, depthWrite: false });
  b.place(new THREE.Mesh(new THREE.SphereGeometry(7.8, 24, 24), sunHaloMat), 1.4, 5.8, 53);
  // Overhead sagging power & utility cables criss-crossing the alley
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x161418 });
  for (const [z1, z2, yTop, sag] of [[-4, -2, 5.2, 0.65], [1, 3.2, 5.5, 0.7], [5.5, 4.0, 5.0, 0.55], [9.5, 11.2, 5.6, 0.75], [13.0, 12.2, 5.1, 0.5]]) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-4.6, yTop, z1),
      new THREE.Vector3(0.2, yTop - sag, (z1 + z2) * 0.5),
      new THREE.Vector3(4.8, yTop + 0.2, z2)
    );
    b.place(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.016, 6, false), cableMat));
  }
  // High-density props: rusty industrial pipes, lush potted plants, AC units, hero lantern & right-wall graffiti
  b.prop("pipes", -4.45, 0, -0.05, 0, 1.05, [0.25, 0.12, 3.4]);
  b.prop("pipes", 4.32, 0, -1.2, Math.PI, 1.18, [0.28, 0.14, 3.8]);
  b.prop("pipes", 4.42, 0, 8.6, Math.PI, 1.0, [0.25, 0.12, 3.2]);
  b.prop("ac_unit", -4.55, 3.1, -1.8, Math.PI / 2, 1.05, null);
  b.prop("ac_unit", 4.55, 2.5, 9.8, -Math.PI / 2, 1.05, null);
  b.prop("plant_pot", -3.95, 0, 0.35, 0.6, 1.05, [0.27, 0.27, 0.7]);
  b.prop("plant_pot", -3.9, 0, 2.95, 1.2, 0.95, [0.25, 0.25, 0.65]);
  b.prop("plant_pot", 3.85, 0, 1.2, 0.3, 1.15, [0.28, 0.28, 0.75]);
  b.prop("plant_pot", 3.9, 0, 3.6, 2.1, 1.0, [0.27, 0.27, 0.7]);
  b.prop("plant_pot", 3.8, 0, 6.4, 0.8, 1.1, [0.27, 0.27, 0.7]);
  b.graffiti(4.55, 1.8, 10.6, -Math.PI / 2, 1, 2.4, 1.3);
  b.sign(4.05, 2.7, 1.4, -Math.PI / 2, "横丁");
  // near end wall behind seeker spawn
  b.box("concrete", 10.4, 7, 0.6, 0, 3.5, -15.9);
  // ---- stairs to rooftop along right wall, from z=-6 (y=0) up to z=2 (y=3.4)
  const steps = 14;
  for (let i = 0; i < steps; i++) {
    const z = -6 + (i + 0.5) * (8 / steps);
    const y = ((i + 1) / steps) * 3.4;
    b.box("concrete", 1.5, y, 8 / steps, 3.75, y / 2, z, 0, false);
  }
  b.floor(3.0, 4.6, -6, 2, 0, { axis: "z", z0: -6, z1: 2, y0: 0, y1: 3.4 });
  // stair side rail
  // rooftop slab (x 4.6..11.5, z -8..10) at y=3.4
  b.box("tiles", 6.9, 0.3, 18, 8.05, 3.25, 1, 0, false);
  b.floor(4.6, 11.5, -8, 10, 3.4);
  // rooftop parapets
  b.box("brick", 0.4, 1.0, 18, 11.5, 3.9, 1);
  b.box("brick", 6.9, 1.0, 0.4, 8.05, 3.9, 10);
  b.box("brick", 6.9, 1.0, 0.4, 8.05, 3.9, -8);
  b.box("brick", 0.4, 1.0, 6.0, 4.6, 3.9, -5, 0); // railing edge near stair top? keep
  // building wall above rooftop on right? back wall of rooftop
  // fill under rooftop so nobody walks there
  b.box("brick", 6.9, 3.1, 18, 8.05, 1.55, 1, 0, true);

  // ---- props left wall: vending machines
  b.vendRed = false;
  b.prop("vending_machine", -4.1, 0, 1.2, Math.PI / 2, 1, [0.42, 0.5, 1.9]);
  b.prop("vending_machine", -4.1, 0, 2.25, Math.PI / 2, 1, [0.42, 0.5, 1.9]);
  b.vendRed = true;
  b.prop("vending_machine", 4.1, 0, 12.6, -Math.PI / 2, 1, [0.42, 0.5, 1.9]);
  b.vendRed = false;
  // pipes on left wall
  b.prop("pipes", -4.45, 0, -3.5, 0, 1, [0.25, 0.12, 3.2]);
  b.prop("pipes", -4.45, 0, 7.5, 0, 1, [0.25, 0.12, 3.2]);
  b.prop("pipes", 4.45, 0, -13.2, Math.PI, 1, [0.25, 0.12, 3.2]);
  // plants
  const pots = [[-4.0, -1.0], [-3.9, 3.4], [-4.0, 6.0], [3.9, -8.5], [3.9, 5.0], [-3.9, 11.5], [2.8, 14.8], [-2.5, -14.8]];
  for (const [x, z] of pots) b.prop("plant_pot", x, 0, z, 0, 1, [0.27, 0.27, 0.7]);
  b.prop("plant_pot", 6.2, 3.4, 8.6, 0, 1.2, [0.32, 0.32, 0.8]);
  b.prop("plant_pot", 10.6, 3.4, -6.8, 0, 1.1, [0.3, 0.3, 0.8]);
  b.prop("plant_pot", 9.8, 3.4, 8.8, 0, 1, [0.27, 0.27, 0.7]);
  // crates, bins, AC, tank
  b.prop("crate", 3.9, 0, -3.0, 0.2, 1, [0.36, 0.36, 0.6]);
  b.prop("crate", 3.9, 0.6, -3.0, -0.1, 0.9, null);
  b.prop("crate", -3.9, 0, 13.8, 0.4, 1, [0.36, 0.36, 0.6]);
  b.prop("trash_bin", 3.95, 0, 9.6, 0, 1, [0.3, 0.28, 0.86]);
  b.prop("trash_bin", -3.95, 0, -7.0, 0, 1, [0.3, 0.28, 0.86]);
  b.prop("ac_unit", 10.9, 3.4, 3.0, -Math.PI / 2, 1.2, [0.25, 0.55, 0.8]);
  b.prop("ac_unit", -4.55, 2.6, 4.6, Math.PI / 2, 1, null);
  b.prop("water_tank", 9.6, 3.4, -2.0, 0, 1, [0.75, 0.75, 2.3]);
  b.prop("barrel", -3.9, 0, -11.0, 0, 1, [0.31, 0.31, 0.9]);
  b.prop("bench", 7.0, 3.4, 6.5, 0, 1, [0.85, 0.3, 0.9]);
  // moss patches on walls (thin slabs)
  b.box("moss", 0.05, 1.6, 3.2, -4.57, 0.8, 9.8, 0, false);
  b.box("moss", 0.05, 1.2, 2.2, 4.57, 0.6, -8.0, 0, false);
  b.box("mosswood", 2.6, 0.04, 2.2, 6.0, 3.42, -6.2, 0, false);
  // wood panels / shutters
  b.box("shutter", 0.06, 2.2, 1.6, -4.56, 1.1, -9.0, 0, false);
  b.box("wood", 0.06, 2.1, 1.1, 4.56, 1.05, 14.2, 0, false);
  b.box("corrugated", 0.06, 2.0, 2.4, -4.56, 1.0, -13.5, 0, false);
  // graffiti
  b.graffiti(-4.55, 2.2, 12.0, Math.PI / 2, 1);
  b.graffiti(4.55, 2.0, -12.5, -Math.PI / 2, 2, 2.0, 1.0);
  b.graffiti(-4.55, 2.4, -5.6, Math.PI / 2, 3, 2.0, 1.0);
  // lanterns
  for (const [x, y, z] of [[-4.0, 3.1, -2.0], [-4.0, 3.1, 5.0], [4.0, 3.1, -6.5], [4.0, 3.1, 7.0], [-4.0, 3.1, 10.5], [6.5, 5.6, 9.4]]) b.lantern(x, y, z);
  b.sign(4.05, 3.0, 10.6, -Math.PI / 2, "小路");
  b.sign(-4.05, 3.2, 0.2, Math.PI / 2, "灯");
  // overhead wires
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
  for (let i = 0; i < 3; i++) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 9.2, 6), wireMat);
    w.rotation.z = Math.PI / 2; w.position.set(0, 5.2 + i * 0.3, -4 + i * 5);
    b.group.add(w);
  }
  skyline(b, false);
  // Layered Tokyo/Osaka sunset skyline silhouettes visible directly through the open alley end
  const silMat = new THREE.MeshStandardMaterial({ color: 0x3b2b29, roughness: 0.92, metalness: 0.08 });
  const silFar = new THREE.MeshStandardMaterial({ color: 0x6b4b3d, roughness: 0.95, metalness: 0.05 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
  const sils = [[-15, 14, 29, 8, 9, silMat], [-7, 7.2, 34, 6.5, 7, silMat], [0.5, 5.2, 37, 7.5, 6.5, silFar], [8.5, 8.5, 33, 7, 8, silMat], [17, 15, 28, 9, 9, silMat], [-11, 13, 45, 9, 8, silFar], [6.5, 9.5, 47, 9, 8, silFar], [15, 17, 43, 10, 8, silFar]];
  for (const [sx, sh, sz, sw, sd, sm] of sils) {
    b.place(new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), sm), sx, sh / 2 - 2.2, sz);
    b.place(new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.6, 10), sm), sx + sw * 0.2, sh - 1.4, sz);
    for (let wy = 2.5; wy < sh - 2.2; wy += 2.5) {
      if ((Math.abs(sx + wy) % 3) < 1.5) b.place(new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.7), winMat), sx + (wy % 2 - 0.5) * 1.6, wy, sz - sd / 2 - 0.03, 0, Math.PI, 0);
    }
  }

  data.seekerSpawn.set(0, 0, -13.6);
  data.dareCenter = new THREE.Vector3(0, 0, -13.6);
  data.exit = new THREE.Vector3(0, 0, 14.6);
  for (let i = 0; i < 9; i++) data.hiderSpawns.push(new THREE.Vector3(-2.5 + (i % 5) * 1.2, 0, -10 + Math.floor(i / 5) * 1.2));

  // hiding spots: position, facing (ry so back is toward wall), pose
  b.spot(-4.36, 0, -1.0, Math.PI / 2, "wall", "brick");
  b.spot(-4.36, 0, 6.0, Math.PI / 2, "wall", "brick");
  b.spot(-4.36, 0, 9.8, Math.PI / 2, "wall", "moss");
  b.spot(4.36, 0, -8.0, -Math.PI / 2, "wall", "moss");
  b.spot(4.36, 0, -12.0, -Math.PI / 2, "armsup", "brick");
  b.spot(-3.55, 0, 1.75, Math.PI / 2, "stand", "vendblue");
  b.spot(3.55, 0, 12.6, -Math.PI / 2, "stand", "vendred");
  b.spot(-4.3, 0, -3.5, Math.PI / 2, "armsup", "rust");
  b.spot(-3.9, 0, 3.4, 0, "crouch", "moss");
  b.spot(3.9, 0, 5.0, 0, "crouch", "moss");
  b.spot(3.9, 0, -3.0, 0.2, "sit", "wood");
  b.spot(-3.95, 0, -7.0, 0, "crouch", "teal");
  b.spot(-4.3, 0, -9.0, Math.PI / 2, "wall", "shutter");
  b.spot(-4.3, 0, -13.5, Math.PI / 2, "wall", "corrugated");
  b.spot(0.5, 0, 15.3, Math.PI, "lie", "concrete");
  b.spot(6.0, 3.4, -6.2, 0, "lie", "mosswood");
  b.spot(10.9, 3.4, 5.5, -Math.PI / 2, "wall", "brick");
  b.spot(7.0, 3.4, 6.1, 0, "sit", "wood");
  b.spot(9.6, 3.4, -1.0, 0, "crouch", "shutter");
  b.spot(3.75, 1.7, -2.0, -Math.PI / 2, "crouch", "concrete");
}

// ---------------- Night Market ----------------
function buildMarket(b, data) {
  b.bounds = { minX: -9.3, maxX: 9.3, minZ: -17.3, maxZ: 17.3 };
  b.box("floortile", 19.4, 0.2, 35.4, 0, -0.1, 0, 0, false);
  b.floor(-9.7, 9.7, -17.7, 17.7, 0);
  b.box("plaster", 0.6, 6, 35.4, -9.9, 3, 0);
  b.box("wood", 0.6, 6, 35.4, 9.9, 3, 0);
  b.box("redbrick", 20, 6, 0.6, 0, 3, 17.9);
  b.box("redbrick", 20, 6, 0.6, 0, 3, -17.9);
  // stalls
  const stallZ = [-12, -6, 0, 6, 12];
  for (const z of stallZ) {
    b.prop("stall", -7.6, 0, z, Math.PI / 2, 1, [0.5, 1.15, 0.95]);
    b.prop("stall", 7.6, 0, z + 3, -Math.PI / 2, 1, [0.5, 1.15, 0.95]);
  }
  // crates & barrels
  for (const [x, z, r] of [[-5.8, -9, 0.3], [-5.6, -8.2, 0], [5.8, 2, 0.2], [5.6, -4, 0.5], [-5.5, 8, 0.1], [0, 16.8, 0], [-2, 16.6, 0.4]]) b.prop("crate", x, 0, z, r, 1, [0.36, 0.36, 0.6]);
  for (const [x, z] of [[-5.5, 3.5], [5.5, -10], [5.6, 14], [-5.6, -15]]) b.prop("barrel", x, 0, z, 0, 1, [0.31, 0.31, 0.9]);
  for (const [x, z] of [[-8.9, -3], [8.9, 8], [-8.9, 15]]) b.prop("plant_pot", x, 0, z, 0, 1, [0.27, 0.27, 0.7]);
  b.prop("vending_machine", 9.1, 0, -14, -Math.PI / 2, 1, [0.42, 0.5, 1.9]);
  b.prop("trash_bin", -9.0, 0, 10, 0, 1, [0.3, 0.28, 0.86]);
  // wall panels
  b.box("shutter", 0.06, 2.4, 2.0, -9.56, 1.2, -9, 0, false);
  b.box("corrugated", 0.06, 2.4, 3.0, 9.56, 1.2, -6, 0, false);
  b.box("moss", 0.06, 1.4, 3.0, -9.56, 0.7, 13, 0, false);
  b.graffiti(9.55, 2.6, 12, -Math.PI / 2, 5);
  b.graffiti(-9.55, 2.6, 4, Math.PI / 2, 6);
  // lantern strings across the street
  for (let z = -15; z <= 15; z += 3) {
    for (const x of [-4.5, 0, 4.5]) b.lantern(x, 4.2 - Math.abs(x) * 0.05, z, Math.abs(x) < 1 || z % 6 === 0, 0.9);
  }
  b.sign(-9.4, 3.4, -1, Math.PI / 2, "夜市");
  b.sign(9.4, 3.4, 5, -Math.PI / 2, "市");
  skyline(b, true);

  data.seekerSpawn.set(0, 0, -15.8);
  data.dareCenter = new THREE.Vector3(0, 0, -15.8);
  data.exit = new THREE.Vector3(0, 0, 16.6);
  for (let i = 0; i < 9; i++) data.hiderSpawns.push(new THREE.Vector3(-3 + (i % 5) * 1.5, 0, -12 + Math.floor(i / 5) * 1.2));
  for (const z of stallZ) {
    b.spot(-6.9, 0, z, Math.PI / 2, "crouch", "wood");
    b.spot(-8.9, 0, z + 1.3, Math.PI / 2, "wall", "awning");
    b.spot(6.9, 0, z + 3, -Math.PI / 2, "crouch", "wood");
  }
  b.spot(-5.8, 0, -9, 0.3, "sit", "wood");
  b.spot(5.5, 0, -10, 0, "crouch", "rust");
  b.spot(-9.35, 0, -9, Math.PI / 2, "wall", "shutter");
  b.spot(9.35, 0, -6, -Math.PI / 2, "wall", "corrugated");
  b.spot(-9.35, 0, 13, Math.PI / 2, "wall", "moss");
  b.spot(9.1, 0, -14, -Math.PI / 2, "stand", "vendblue");
  b.spot(0, 0, 17.3, Math.PI, "lie", "floortile");
  b.spot(-5.6, 0, -15, 0, "ball", "rust");
}

// ---------------- Station Laundromat ----------------
function buildStation(b, data) {
  b.bounds = { minX: -11.3, maxX: 11.3, minZ: -15.3, maxZ: 15.3 };
  b.box("floortile", 23.4, 0.2, 31.4, 0, -0.1, 0, 0, false);
  b.floor(-11.7, 11.7, -15.7, 15.7, 0);
  // tiled walls
  b.box("tiles", 0.6, 5.5, 31.4, -11.9, 2.75, 0);
  b.box("tiles", 0.6, 5.5, 31.4, 11.9, 2.75, 0);
  b.box("tiles", 24, 5.5, 0.6, 0, 2.75, 15.9);
  b.box("concrete", 24, 5.5, 0.6, 0, 2.75, -15.9);
  // platform edge strip (visual only)
  b.box("corrugated", 0.6, 0.02, 31, -10.6, 0.01, 0, 0, false);
  // pillars
  for (const z of [-10, -3, 4, 11]) for (const x of [-5, 5]) b.box("concrete", 0.7, 5.5, 0.7, x, 2.75, z);
  // roof beams
  for (const z of [-10, -3, 4, 11]) b.box("shutter", 22.8, 0.3, 0.4, 0, 5.2, z, 0, false);
  // washers along left wall (laundromat)
  for (let i = 0; i < 6; i++) b.prop("washer", -11.1, 0, -8 + i * 1.0, Math.PI / 2, 1, [0.36, 0.4, 0.95]);
  for (let i = 0; i < 6; i++) b.prop("washer", -11.1, 0.95, -8 + i * 1.0, Math.PI / 2, 1, null);
  // benches
  for (const [x, z, r] of [[5, -6.5, 0], [5, 0.5, 0], [-5, 7.5, 0], [0, 12, Math.PI / 2]]) b.prop("bench", x, 0, z, r, 1, [0.85, 0.3, 0.9]);
  b.vendRed = true;
  b.prop("vending_machine", 11.1, 0, -8, -Math.PI / 2, 1, [0.42, 0.5, 1.9]);
  b.vendRed = false;
  b.prop("vending_machine", 11.1, 0, -6.9, -Math.PI / 2, 1, [0.42, 0.5, 1.9]);
  for (const [x, z] of [[-11.1, 6], [11.1, 9], [11.1, 2]]) b.prop("trash_bin", x, 0, z, 0, 1, [0.3, 0.28, 0.86]);
  for (const [x, z] of [[10.8, 13.5], [-10.8, 13.5], [-10.8, -12]]) b.prop("plant_pot", x, 0, z, 0, 1, [0.27, 0.27, 0.7]);
  b.box("shutter", 0.06, 2.2, 1.8, 11.56, 1.1, 5, 0, false);
  b.box("wood", 0.06, 2.4, 2.2, -11.56, 1.2, 10, 0, false);
  b.graffiti(11.55, 2.4, 12.5, -Math.PI / 2, 7);
  for (const z of [-10, -3, 4, 11]) { b.lantern(-5, 4.4, z, true, 0.8); b.lantern(5, 4.4, z, false, 0.8); }
  b.sign(0, 4.2, 15.4, Math.PI, "駅");
  skyline(b, true);

  data.seekerSpawn.set(0, 0, -13.8);
  data.dareCenter = new THREE.Vector3(0, 0, -13.8);
  data.exit = new THREE.Vector3(0, 0, 14.4);
  for (let i = 0; i < 9; i++) data.hiderSpawns.push(new THREE.Vector3(-3 + (i % 5) * 1.5, 0, -10.5 + Math.floor(i / 5) * 1.2));
  for (let i = 0; i < 6; i++) b.spot(-10.45, 0, -8 + i * 1.0, Math.PI / 2, "stand", "shutter");
  b.spot(5, 0, -6.5, 0, "sit", "wood");
  b.spot(-5, 0, 7.5, 0, "sit", "wood");
  b.spot(-4.55, 0, -3, -Math.PI / 2, "wall", "concrete");
  b.spot(5.45, 0, 4, Math.PI / 2, "wall", "concrete");
  b.spot(11.35, 0, -7.4, -Math.PI / 2, "stand", "vendred");
  b.spot(11.35, 0, 5, -Math.PI / 2, "wall", "shutter");
  b.spot(-11.35, 0, 10, Math.PI / 2, "wall", "wood");
  b.spot(0, 0, 15.3, Math.PI, "lie", "floortile");
  b.spot(-11.1, 0, 6, 0, "crouch", "teal");
}
