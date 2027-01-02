// Urban Camo v1.2.2 — map builders with procedural skyline & alley architectural detail
import { THREE, surfaceMaterial, BAKED_MAPS } from "./render.js";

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
  box(matId, w, h, d, x, y, z, ry = 0, collide = true, extraOpts = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), surfaceMaterial(matId, extraOpts));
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
  prop(name, x, y, z, ry = 0, scale = 1, collide = null, surfOverride = null, keepNativeMat = false) {
    const src = this.models[name];
    if (!src) return null;
    const o = src.clone(true);
    o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(scale);
    const isPhotoScanned = keepNativeMat || name.startsWith("ph_");
    o.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true;
      const mn = (m.material && m.material.name) || "";
      let sid = surfOverride;
      if (!sid) {
        if (/vending_body/.test(mn)) sid = (name === "vending_machine" || name === "vending_machine_hd") && this.vendRed ? "vendred" : "vendblue";
        else if (/pipe_rust|barrel/.test(mn)) sid = "rust";
        else if (/wood|crate|bench_wood|stall/.test(mn)) sid = "wood";
        else if (/pot_/.test(mn)) sid = "redbrick";
        else if (/leaf/.test(mn)) sid = "moss";
        else if (/ac_metal|tank_metal|washer_body/.test(mn)) sid = "shutter";
        else if (/bin_/.test(mn)) sid = "teal";
        else if (/stall_cloth/.test(mn)) sid = "awning";
      }
      if (isPhotoScanned) {
        // Keep photo-scanned Poly Haven PBR textures! Just tag surfId so camo sampler still blends!
        if (m.material) {
          m.material = m.material.clone();
          if (/leaf|foliage|plant|frond/i.test(m.name + " " + mn)) m.material.side = THREE.DoubleSide;
        }
        const tag = sid || (name.includes("plant") ? "moss" : name.includes("barrel") || name.includes("gutter") || name.includes("manhole") ? "rust" : name.includes("box") ? "wood" : "shutter");
        m.userData.surfId = tag;
        this.surfaces.push(m);
      } else if (sid) {
        const sm = surfaceMaterial(sid);
        if (/leaf/.test(mn)) sm.side = THREE.DoubleSide;
        m.material = sm;
        m.userData.surfId = sid;
        this.surfaces.push(m);
      } else if (/lantern_paper_hd/.test(mn)) {
        if (m.material) {
          m.material = m.material.clone();
          m.material.emissiveIntensity = 2.0;
        }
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
    const lname = this.models["lantern_hd"] ? "lantern_hd" : "lantern";
    const o = this.prop(lname, x, y, z, 0, scale);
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

// ---------------- Procedural Skyline & Sunset Vista (built in code) ----------------
function buildingFacadeTexture(seed, night) {
  return canvasTexture(256, 512, (g, w, h) => {
    let s = seed * 997 + 13;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    // Base weathered concrete / warm twilight facade
    const baseL = night ? 18 : Math.floor(38 + rnd() * 24);
    g.fillStyle = night ? `rgb(${baseL},${baseL + 2},${baseL + 10})` : `rgb(${baseL + 18},${baseL + 6},${baseL})`;
    g.fillRect(0, 0, w, h);
    // Horizontal floor slab bands
    const cols = 4 + Math.floor(rnd() * 4);
    const rows = 10 + Math.floor(rnd() * 8);
    const padX = 10, padY = 10;
    const cw = (w - padX * 2) / cols;
    const rh = (h - padY * 2) / rows;
    for (let r = 0; r < rows; r++) {
      const y = padY + r * rh;
      g.fillStyle = "rgba(0,0,0,0.22)";
      g.fillRect(0, y + rh - 3, w, 3);
      for (let c = 0; c < cols; c++) {
        const x = padX + c * cw + 3;
        const ww = cw - 6, wh = rh - 8;
        const litRoll = rnd();
        const litChance = night ? 0.55 : 0.34;
        if (litRoll < litChance) {
          // Warm interior apartment/office glow
          const warm = rnd();
          g.fillStyle = warm < 0.5 ? "#ffd28a" : warm < 0.8 ? "#ffb35c" : "#fff1d0";
          g.fillRect(x, y + 3, ww, wh);
          // Subtle mullion / blinds line
          g.fillStyle = "rgba(40,22,12,0.28)";
          g.fillRect(x, y + 3 + wh * 0.48, ww, 2);
        } else {
          // Dark reflective glass catching golden-hour sky tint
          g.fillStyle = night ? "rgba(25,35,58,0.85)" : "rgba(110,82,72,0.55)";
          g.fillRect(x, y + 3, ww, wh);
          g.fillStyle = "rgba(255,190,120,0.14)";
          g.fillRect(x, y + 3, ww, wh * 0.35);
        }
      }
    }
  });
}

function sunGlowTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    grd.addColorStop(0.0, "rgba(255,252,235,1.0)");
    grd.addColorStop(0.14, "rgba(255,222,145,0.92)");
    grd.addColorStop(0.36, "rgba(255,156,64,0.48)");
    grd.addColorStop(0.68, "rgba(235,105,42,0.14)");
    grd.addColorStop(1.0, "rgba(220,90,35,0.0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

function grimeStripTexture() {
  return canvasTexture(256, 128, (g, w, h) => {
    const grd = g.createLinearGradient(0, h, 0, 0);
    grd.addColorStop(0.0, "rgba(18,16,12,0.72)");
    grd.addColorStop(0.45, "rgba(32,38,24,0.34)");
    grd.addColorStop(1.0, "rgba(32,38,24,0.0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

function buildTower(b, x, yBase, z, w, h, d, facadeMat, roofMat, detailMat, beaconMat, rnd) {
  // Main tower shaft
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat);
  body.position.set(x, yBase + h / 2, z);
  b.group.add(body);

  // Rooftop parapet trim
  const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.35, d + 0.25), roofMat);
  trim.position.set(x, yBase + h + 0.12, z);
  b.group.add(trim);

  // Optional stepped setback upper tier
  let topY = yBase + h;
  if (rnd() > 0.42) {
    const sw = w * (0.58 + rnd() * 0.22), sd = d * (0.58 + rnd() * 0.22), sh = 1.8 + rnd() * 3.8;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), facadeMat);
    upper.position.set(x + (rnd() - 0.5) * (w - sw) * 0.4, topY + sh / 2, z + (rnd() - 0.5) * (d - sd) * 0.4);
    b.group.add(upper);
    topY += sh;
  }

  // Rooftop penthouse / mechanical box
  if (rnd() > 0.3) {
    const pw = Math.min(w * 0.4, 2.4), pd = Math.min(d * 0.4, 2.4), ph = 1.2 + rnd() * 1.4;
    const pent = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), roofMat);
    pent.position.set(x - w * 0.15, topY + ph / 2, z);
    b.group.add(pent);
  }

  // Elevated rooftop water tank on stilts
  if (rnd() > 0.45) {
    const tx = x + w * 0.22, tz = z - d * 0.15;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.35, 12), detailMat);
    tank.position.set(tx, topY + 1.4, tz);
    b.group.add(tank);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.42, 12), detailMat);
    cone.position.set(tx, topY + 2.28, tz);
    b.group.add(cone);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.85, 6), detailMat);
    leg.position.set(tx, topY + 0.42, tz);
    b.group.add(leg);
  }

  // Radio mast / antenna spire with red aviation beacon on taller towers
  if (h > 11 && rnd() > 0.35) {
    const ah = 2.8 + rnd() * 4.5;
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, ah, 6), detailMat);
    ant.position.set(x + (rnd() - 0.5) * w * 0.3, topY + ah / 2, z);
    b.group.add(ant);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), beaconMat);
    beacon.position.set(ant.position.x, topY + ah + 0.08, z);
    b.group.add(beacon);
  }

  // Rooftop billboard / signage frame silhouette
  if (rnd() > 0.62) {
    const bw = w * 0.55, bh = 1.6 + rnd() * 1.4;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.18), detailMat);
    sign.position.set(x, topY + bh / 2 + 0.4, z - d * 0.32);
    b.group.add(sign);
  }
}

function skyline(b, night) {
  let s = 17;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const facadeMats = [1, 2, 3, 4].map((seed) => {
    const tex = buildingFacadeTexture(seed, night);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissive: night ? 0xffb85c : 0xffaa4c,
      emissiveMap: tex,
      emissiveIntensity: night ? 1.35 : 0.48,
      roughness: 0.78,
      metalness: 0.12,
    });
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: night ? 0x191c28 : 0x3d2e2a, roughness: 0.88, metalness: 0.15 });
  const detailMat = new THREE.MeshStandardMaterial({ color: night ? 0x141722 : 0x2a201e, roughness: 0.72, metalness: 0.45 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });

  // Outer 360-degree urban ring
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    // Leave the hero open sunset corridor (around +Z) to be framed by the curated vista below
    if (!night && Math.sin(a) > 0.78 && Math.abs(Math.cos(a)) < 0.48) continue;
    const r = 44 + rnd() * 20;
    const w = 5.5 + rnd() * 6.5, h = 10 + rnd() * 22, d = 5.5 + rnd() * 6.5;
    buildTower(b, Math.cos(a) * r, -3.5, Math.sin(a) * r, w, h, d, facadeMats[i % facadeMats.length], roofMat, detailMat, beaconMat, rnd);
  }
}

function buildAlleySunsetVista(b) {
  let s = 31;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const nearMats = [11, 12, 13].map((seed) => {
    const tex = buildingFacadeTexture(seed, false);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffa64a,
      emissiveMap: tex,
      emissiveIntensity: 0.55,
      roughness: 0.76,
      metalness: 0.14,
    });
  });
  const farMats = [21, 22].map((seed) => {
    const tex = buildingFacadeTexture(seed, false);
    return new THREE.MeshStandardMaterial({
      color: 0xb9856a,
      map: tex,
      emissive: 0xffa858,
      emissiveMap: tex,
      emissiveIntensity: 0.35,
      roughness: 0.88,
      metalness: 0.08,
    });
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b2c28, roughness: 0.88, metalness: 0.18 });
  const detailMat = new THREE.MeshStandardMaterial({ color: 0x261d1c, roughness: 0.65, metalness: 0.5 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });

  // Curated 3-depth-band golden-hour city skyline framed through the open alley railing (+Z)
  // Leaves a low valley in the center (x around 0..3) so the blazing golden sunset sun pours directly down the alley!
  const nearBand = [
    [-14.5, 16.5, 27, 7.2, 7.5],
    [-8.2, 11.2, 30, 5.8, 6.2],
    [-3.6, 5.6, 33, 4.6, 5.2],
    [5.8, 7.4, 31, 5.4, 6.0],
    [11.8, 13.8, 28, 6.8, 7.0],
    [18.0, 17.5, 26, 7.5, 7.5],
  ];
  nearBand.forEach(([x, h, z, w, d], i) =>
    buildTower(b, x, -4.5, z, w, h, d, nearMats[i % nearMats.length], roofMat, detailMat, beaconMat, rnd)
  );

  const midBand = [
    [-17.5, 22.0, 44, 8.5, 8.0],
    [-10.2, 15.8, 46, 7.0, 7.2],
    [-4.8, 9.2, 49, 6.2, 6.4],
    [1.8, 7.0, 51, 5.8, 6.0],
    [8.2, 13.5, 47, 7.2, 7.0],
    [15.2, 19.8, 44, 8.0, 7.8],
  ];
  midBand.forEach(([x, h, z, w, d], i) =>
    buildTower(b, x, -5.0, z, w, h, d, nearMats[(i + 1) % nearMats.length], roofMat, detailMat, beaconMat, rnd)
  );

  const farBand = [
    [-22, 29, 66, 10, 9],
    [-13, 23, 68, 9, 9],
    [-5, 16, 72, 8.5, 8],
    [9, 19, 70, 9.5, 8],
    [19, 27, 65, 10, 9],
  ];
  farBand.forEach(([x, h, z, w, d], i) =>
    buildTower(b, x, -6.0, z, w, h, d, farMats[i % farMats.length], roofMat, detailMat, beaconMat, rnd)
  );

  // Layered warm golden-hour sunset sun & atmospheric glow (soft radial sprite planes — no flat orange ball!)
  const glowTex = sunGlowTexture();
  const sunGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  );
  sunGlow.position.set(1.6, 6.8, 62);
  sunGlow.rotation.y = Math.PI;
  b.group.add(sunGlow);

  // Soft golden horizon haze veil between mid & far skyline bands
  const hazeTex = canvasTexture(256, 128, (g, w, h) => {
    const grd = g.createLinearGradient(0, h, 0, 0);
    grd.addColorStop(0.0, "rgba(255,152,72,0.42)");
    grd.addColorStop(0.5, "rgba(255,176,98,0.16)");
    grd.addColorStop(1.0, "rgba(255,190,120,0.0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
  const hazePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(68, 22),
    new THREE.MeshBasicMaterial({ map: hazeTex, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })
  );
  hazePlane.position.set(0, 6.5, 56);
  b.group.add(hazePlane);
}

// ---------------- Procedural Alley Architectural Detail (non-colliding visual polish) ----------------
function addAlleyArchitecturalDetail(b) {
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x50463e, roughness: 0.88, metalness: 0.05 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262426, roughness: 0.55, metalness: 0.72 });
  const rustPipeMat = new THREE.MeshStandardMaterial({ color: 0x5e3b28, roughness: 0.72, metalness: 0.55 });
  const winGlassMat = new THREE.MeshStandardMaterial({ color: 0x261d1c, emissive: 0xffb868, emissiveIntensity: 0.22, roughness: 0.14, metalness: 0.85 });
  const winWarmMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, emissive: 0xffbe66, emissiveIntensity: 0.95, roughness: 0.2, metalness: 0.5 });

  // 1. Wall top stone coping ledges & horizontal stringcourses along left and right brick walls
  b.place(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 31.6), stoneMat), -4.9, 7.06, 0, 0, 0, 0, true);
  b.place(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 31.4), stoneMat), -4.85, 3.65, 0, 0, 0, 0, false);
  b.place(new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.16, 9.8), stoneMat), 4.9, 3.46, -10.85, 0, 0, 0, true);
  b.place(new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.16, 7.8), stoneMat), 4.9, 3.46, 11.85, 0, 0, 0, true);

  // 2. Recessed upper-story apartment windows along the left brick wall (y = 4.9)
  for (const [wz, lit] of [[-11.2, false], [-6.4, true], [-1.6, false], [3.8, true], [8.6, false], [12.8, true]]) {
    // Window frame & sill
    b.place(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.38, 1.12), ironMat), -4.58, 4.9, wz);
    b.place(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.22, 0.96), lit ? winWarmMat : winGlassMat), -4.54, 4.9, wz);
    // Horizontal mullion bar
    b.place(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 1.06), ironMat), -4.55, 4.9, wz);
    // Stone sill underneath
    b.place(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 1.28), stoneMat), -4.54, 4.18, wz, 0, 0, 0, true);
  }

  // 3. Vertical metal drain pipes & horizontal conduit runs with wall brackets
  for (const [px, pz, ph] of [[-4.54, -8.2, 6.9], [-4.54, 0.55, 6.9], [-4.54, 7.0, 6.9], [4.54, -9.8, 3.4], [4.54, 11.1, 3.4]]) {
    b.place(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, ph, 10), rustPipeMat), px, ph / 2, pz, 0, 0, 0, true);
    for (let by = 0.8; by < ph; by += 1.8) {
      b.place(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.14), ironMat), px + (px < 0 ? -0.05 : 0.05), by, pz);
    }
  }
  // Horizontal conduit pipe along left wall
  const hPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 28, 8), ironMat);
  hPipe.rotation.x = Math.PI / 2;
  b.place(hPipe, -4.54, 3.55, 0);

  // 4. Multi-strand thin catenary utility cable bundles with porcelain insulators
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x151418, roughness: 0.7, metalness: 0.3 });
  const insulMat = new THREE.MeshStandardMaterial({ color: 0xdcd6cc, roughness: 0.3, metalness: 0.1 });
  const bundles = [
    [-3.2, -1.8, 5.45, 0.55],
    [1.4, 2.8, 5.7, 0.62],
    [5.8, 4.9, 5.2, 0.48],
    [9.8, 10.8, 5.75, 0.68],
    [13.1, 12.5, 5.25, 0.42],
  ];
  for (const [z1, z2, yTop, sag] of bundles) {
    for (let strand = 0; strand < 2; strand++) {
      const dy = strand * 0.14;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-4.58, yTop - dy, z1 + strand * 0.08),
        new THREE.Vector3(0.1, yTop - dy - sag - strand * 0.06, (z1 + z2) * 0.5),
        new THREE.Vector3(4.78, yTop + 0.15 - dy, z2 - strand * 0.06)
      );
      b.place(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.0085, 5, false), cableMat));
    }
    b.place(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 8), insulMat), -4.52, yTop, z1, 0, 0, Math.PI / 2);
  }

  // 5. Baseboard damp grime / moss strips along both alley walls (soft alpha decals)
  const grimeTex = grimeStripTexture();
  const grimeMat = new THREE.MeshStandardMaterial({ map: grimeTex, transparent: true, roughness: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  b.place(new THREE.Mesh(new THREE.PlaneGeometry(31.0, 0.65), grimeMat), -4.58, 0.32, 0, 0, Math.PI / 2, 0);
  b.place(new THREE.Mesh(new THREE.PlaneGeometry(9.6, 0.58), grimeMat), 4.58, 0.29, -10.85, 0, -Math.PI / 2, 0);
  b.place(new THREE.Mesh(new THREE.PlaneGeometry(7.6, 0.58), grimeMat), 4.58, 0.29, 11.85, 0, -Math.PI / 2, 0);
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

// ---------------- Rooftop Alley (v1.3.0: Cycles-baked static GLB + CC0 Poly Haven photo-scanned props) ----------------
function buildAlley(b, data) {
  b.bounds = { minX: -4.3, maxX: 11.2, minZ: -15.3, maxZ: 15.3 };

  // Helper: prefer HD/Poly Haven model if loaded, else fall back to STD model
  const pick = (hdName, stdName) => (b.models[hdName] ? hdName : stdName);
  const lmOpts = BAKED_MAPS.alleyLM ? {
    lightMap: BAKED_MAPS.alleyLM,
    lightMapIntensity: 1.32,
    aoMap: BAKED_MAPS.alleyAO,
    aoMapIntensity: 0.94,
  } : {};

  // ---- 1. Static Alley Architecture (Blender Cycles-baked lightmaps + AO, exact v1.2.2 collision geometry!) ----
  if (b.models["alley_static_baked"]) {
    const baked = b.models["alley_static_baked"].clone(true);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x544a42, roughness: 0.88, metalness: 0.06, ...lmOpts });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x252428, roughness: 0.50, metalness: 0.78, ...lmOpts });
    const winDarkMat = new THREE.MeshStandardMaterial({ color: 0x1a161a, emissive: 0xffa852, emissiveIntensity: 0.14, roughness: 0.14, metalness: 0.85, ...lmOpts });
    const winWarmMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, emissive: 0xffb858, emissiveIntensity: 1.05, roughness: 0.22, metalness: 0.45, ...lmOpts });
    const matBrick = surfaceMaterial("brick", lmOpts);
    const matFloor = surfaceMaterial("concrete", { ...lmOpts, wetPuddles: true });
    const matStair = surfaceMaterial("mossconcrete", lmOpts);
    const matTiles = surfaceMaterial("tiles", lmOpts);

    baked.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      const mn = (m.material && m.material.name) || "";
      const nm = m.name || "";
      if (mn.includes("surf_brick")) {
        m.material = matBrick; m.userData.surfId = "brick"; b.surfaces.push(m);
      } else if (mn.includes("surf_concrete")) {
        const isFloor = nm.includes("AlleyFloor");
        m.material = isFloor ? matFloor : matStair;
        m.userData.surfId = isFloor ? "concrete" : "mossconcrete";
        b.surfaces.push(m);
      } else if (mn.includes("surf_tiles")) {
        m.material = matTiles; m.userData.surfId = "tiles"; b.surfaces.push(m);
      } else if (mn.includes("detail_stone")) {
        m.material = stoneMat;
      } else if (mn.includes("detail_iron")) {
        m.material = ironMat;
      } else if (mn.includes("detail_win_warm")) {
        m.material = winWarmMat;
      } else if (mn.includes("detail_win_dark")) {
        m.material = winDarkMat;
      }
    });
    b.group.add(baked);

    // Exact static wall & parapet colliders matching v1.2.2 (unchanged!)
    const addCol = (w, h, d, x, y, z) => b.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY: y - h / 2, maxY: y + h / 2 });
    addCol(0.6, 7.0, 31.4, -4.9, 3.5, 0);        // left wall
    addCol(0.6, 3.4, 9.7, 4.9, 1.7, -10.85);     // right lower wall 1
    addCol(0.6, 3.4, 7.7, 4.9, 1.7, 11.85);      // right lower wall 2
    addCol(10.4, 7.0, 0.6, 0, 3.5, -15.9);       // near end wall
    addCol(0.4, 1.0, 18.0, 11.5, 3.9, 1);        // rooftop parapet E
    addCol(6.9, 1.0, 0.4, 8.05, 3.9, 10);        // rooftop parapet N
    addCol(6.9, 1.0, 0.4, 8.05, 3.9, -8);        // rooftop parapet S
    addCol(0.4, 1.0, 6.0, 4.6, 3.9, -5);         // rooftop parapet W
    addCol(6.9, 3.1, 18.0, 8.05, 1.55, 1);       // fill under rooftop
  } else {
    // Fallback if baked GLB not present
    b.box("concrete", 9.2, 0.2, 31.4, 0, -0.1, 0, 0, false, { wetPuddles: true });
    b.box("brick", 0.6, 7, 31.4, -4.9, 3.5, 0);
    b.box("brick", 0.6, 3.4, 9.7, 4.9, 1.7, -10.85);
    b.box("brick", 0.6, 3.4, 7.7, 4.9, 1.7, 11.85);
    b.box("concrete", 10.4, 7, 0.6, 0, 3.5, -15.9);
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      const z = -6 + (i + 0.5) * (8 / steps);
      const y = ((i + 1) / steps) * 3.4;
      b.box("mossconcrete", 1.5, y, 8 / steps, 3.75, y / 2, z, 0, false);
    }
    b.box("tiles", 6.9, 0.3, 18, 8.05, 3.25, 1, 0, false);
    b.box("brick", 0.4, 1.0, 18, 11.5, 3.9, 1);
    b.box("brick", 6.9, 1.0, 0.4, 8.05, 3.9, 10);
    b.box("brick", 6.9, 1.0, 0.4, 8.05, 3.9, -8);
    b.box("brick", 0.4, 1.0, 6.0, 4.6, 3.9, -5, 0);
    b.box("brick", 6.9, 3.1, 18, 8.05, 1.55, 1, 0, true);
  }

  // Exact floors & stair ramp (unchanged!)
  b.floor(-4.6, 4.6, -15.7, 15.7, 0);
  b.floor(3.0, 4.6, -6, 2, 0, { axis: "z", z0: -6, z1: 2, y0: 0, y1: 3.4 });
  b.floor(4.6, 11.5, -8, 10, 3.4);

  // Far end open rooftop railing overlooking blazing golden sunset + Tokyo skyline
  const railMat = new THREE.MeshStandardMaterial({ color: 0x22242a, roughness: 0.42, metalness: 0.85 });
  b.place(new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.08, 0.08), railMat), 0, 1.08, 15.55);
  b.place(new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.05, 0.05), railMat), 0, 0.55, 15.55);
  for (let rx = -4.5; rx <= 4.51; rx += 0.45) {
    b.place(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.05, 8), railMat), rx, 0.55, 15.55);
  }

  // Overhead catenary utility cable bundles & conduit runs
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x121216, roughness: 0.7, metalness: 0.3 });
  const bundles = [[-3.2, -1.8, 5.45, 0.55], [1.4, 2.8, 5.7, 0.62], [5.8, 4.9, 5.2, 0.48], [9.8, 10.8, 5.75, 0.68], [13.1, 12.5, 5.25, 0.42]];
  for (const [z1, z2, yTop, sag] of bundles) {
    for (let strand = 0; strand < 2; strand++) {
      const dy = strand * 0.14;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-4.58, yTop - dy, z1 + strand * 0.08),
        new THREE.Vector3(0.1, yTop - dy - sag - strand * 0.06, (z1 + z2) * 0.5),
        new THREE.Vector3(4.78, yTop + 0.15 - dy, z2 - strand * 0.06)
      );
      b.place(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.009, 5, false), cableMat));
    }
  }


  // ---- 2. Hero Vending Machines (Blender HD with 3D cans & backlit shelves) ----
  const vendModel = pick("vending_machine_hd", "vending_machine");
  b.vendRed = false;
  b.prop(vendModel, -4.1, 0, 1.2, Math.PI / 2, 1, [0.42, 0.5, 1.9]);
  b.prop(vendModel, -4.1, 0, 2.25, Math.PI / 2, 1, [0.42, 0.5, 1.9]);
  b.vendRed = true;
  b.prop(vendModel, 4.1, 0, 12.6, -Math.PI / 2, 1, [0.42, 0.5, 1.9]);
  b.vendRed = false;

  // ---- 3. Rusted Industrial Pipes & Poly Haven Metal Gutters ----
  const pipeModel = pick("pipes_hd", "pipes");
  b.prop(pipeModel, -4.45, 0, -0.05, 0, 1.05, [0.25, 0.12, 3.4]);
  b.prop(pipeModel, 4.32, 0, -1.2, Math.PI, 1.18, [0.28, 0.14, 3.8]);
  b.prop(pipeModel, 4.42, 0, 8.6, Math.PI, 1.0, [0.25, 0.12, 3.2]);
  b.prop(pipeModel, -4.45, 0, -3.5, 0, 1, [0.25, 0.12, 3.2]);
  b.prop(pipeModel, -4.45, 0, 7.5, 0, 1, [0.25, 0.12, 3.2]);
  b.prop(pipeModel, 4.45, 0, -13.2, Math.PI, 1, [0.25, 0.12, 3.2]);
  // (vertical wall pipes handled cleanly by Blender pipes_hd.glb)

  // ---- 4. Photo-scanned Poly Haven CC0 Lush Potted Plants (3 varieties!) ----
  const plantPool = [
    pick("ph_potted_plant_01", "plant_pot"),
    pick("ph_potted_plant_02", "plant_pot"),
    pick("ph_potted_plant_04", "plant_pot"),
  ];
  const heroPots = [
    [-3.95, 0, 0.35, 0.6, 1.05, [0.27, 0.27, 0.7]],
    [-3.9, 0, 2.95, 1.2, 0.95, [0.25, 0.25, 0.65]],
    [3.85, 0, 1.2, 0.3, 1.15, [0.28, 0.28, 0.75]],
    [3.9, 0, 3.6, 2.1, 1.0, [0.27, 0.27, 0.7]],
    [3.8, 0, 6.4, 0.8, 1.1, [0.27, 0.27, 0.7]],
    [-4.0, 0, -1.0, 0.4, 1.0, [0.27, 0.27, 0.7]],
    [-3.9, 0, 3.4, 1.7, 1.0, [0.27, 0.27, 0.7]],
    [-4.0, 0, 6.0, 2.4, 1.05, [0.27, 0.27, 0.7]],
    [3.9, 0, -8.5, 0.9, 1.0, [0.27, 0.27, 0.7]],
    [3.9, 0, 5.0, 1.5, 1.05, [0.27, 0.27, 0.7]],
    [-3.9, 0, 11.5, 0.2, 1.0, [0.27, 0.27, 0.7]],
    [2.8, 0, 14.8, 2.0, 1.0, [0.27, 0.27, 0.7]],
    [-2.5, 0, -14.8, 1.1, 1.0, [0.27, 0.27, 0.7]],
    [6.2, 3.4, 8.6, 0.5, 1.2, [0.32, 0.32, 0.8]],
    [10.6, 3.4, -6.8, 1.3, 1.1, [0.3, 0.3, 0.8]],
    [9.8, 3.4, 8.8, 2.2, 1.0, [0.27, 0.27, 0.7]],
  ];
  heroPots.forEach(([x, y, z, ry, sc, col], idx) => {
    const pm = plantPool[idx % plantPool.length];
    b.prop(pm, x, y, z, ry, sc * 1.32, col, "moss", pm.startsWith("ph_"));
  });

  // ---- 5. Photo-scanned Poly Haven CC0 Urban Alley Props (AC, trash cans, utility boxes, roller shutter, barrel, boxes, manhole, security lights/cam) ----
  b.prop("ac_unit", -4.55, 3.1, -1.8, Math.PI / 2, 1.05, null);
  b.prop("ac_unit", 4.55, 2.5, 9.8, -Math.PI / 2, 1.05, null);
  b.prop("ac_unit", 10.9, 3.4, 3.0, -Math.PI / 2, 1.2, [0.25, 0.55, 0.8]);
  b.prop("ac_unit", -4.55, 2.6, 4.6, Math.PI / 2, 1.0, null);

  const binModel = pick("ph_metal_trash_can", "trash_bin");
  b.prop(binModel, 3.95, 0, 9.6, 0.3, 1.0, [0.3, 0.28, 0.86], "teal", binModel.startsWith("ph_"));
  b.prop(binModel, -3.95, 0, -7.0, 1.1, 1.0, [0.3, 0.28, 0.86], "teal", binModel.startsWith("ph_"));

  const barrelModel = pick("ph_barrel_01", "barrel");
  b.prop(barrelModel, -3.9, 0, -11.0, 0.5, 1.0, [0.31, 0.31, 0.9], "rust", barrelModel.startsWith("ph_"));

  const boxModel = pick("ph_cardboard_box_01", "crate");
  b.prop(boxModel, 3.9, 0, -3.0, 0.2, 1.15, [0.36, 0.36, 0.6], "wood", boxModel.startsWith("ph_"));
  b.prop(boxModel, 3.9, 0.52, -3.0, -0.15, 0.95, null, "wood", boxModel.startsWith("ph_"));
  b.prop(boxModel, -3.9, 0, 13.8, 0.4, 1.15, [0.36, 0.36, 0.6], "wood", boxModel.startsWith("ph_"));

  // Extra authentic Poly Haven Hidden Alley props (zero impact on walkability!)
  if (b.models["ph_utility_box_01"]) {
    b.prop("ph_utility_box_01", -4.46, 1.35, -2.4, Math.PI / 2, 1.0, null, "shutter", true);
    b.prop("ph_utility_box_01", 4.46, 1.4, 8.0, -Math.PI / 2, 1.0, null, "shutter", true);
  }
  if (b.models["ph_utility_box_02"]) {
    b.prop("ph_utility_box_02", -4.46, 1.45, 5.2, Math.PI / 2, 1.0, null, "shutter", true);
    b.prop("ph_utility_box_02", 4.46, 1.35, -10.4, -Math.PI / 2, 1.0, null, "shutter", true);
  }
  if (b.models["ph_water_manhole_cover"]) {
    b.prop("ph_water_manhole_cover", -0.6, 0.008, -2.2, 0.4, 1.05, null, "rust", true);
    b.prop("ph_water_manhole_cover", 0.5, 0.008, 7.2, 1.2, 1.05, null, "rust", true);
  }
  b.box("shutter", 0.06, 2.2, 1.6, -4.56, 1.1, -9.0, 0, false);
  if (b.models["ph_security_light"]) {
    b.prop("ph_security_light", -4.44, 3.85, 1.7, Math.PI / 2, 1.0, null, "shutter", true);
    b.prop("ph_security_light", 4.44, 3.15, 11.2, -Math.PI / 2, 1.0, null, "shutter", true);
  }
  if (b.models["ph_security_camera_01"]) {
    b.prop("ph_security_camera_01", -4.42, 4.1, -5.8, Math.PI / 3, 1.0, null, "shutter", true);
  }

  b.prop("water_tank", 9.6, 3.4, -2.0, 0, 1, [0.75, 0.75, 2.3]);
  b.prop("bench", 7.0, 3.4, 6.5, 0, 1, [0.85, 0.3, 0.9]);

  // Moss patches, wood door & corrugated panel (camo variety spots — unchanged!)
  b.box("moss", 0.05, 1.6, 3.2, -4.57, 0.8, 9.8, 0, false);
  b.box("moss", 0.05, 1.2, 2.2, 4.57, 0.6, -8.0, 0, false);
  b.box("mosswood", 2.6, 0.04, 2.2, 6.0, 3.42, -6.2, 0, false);
  b.box("wood", 0.06, 2.1, 1.1, 4.56, 1.05, 14.2, 0, false);
  b.box("corrugated", 0.06, 2.0, 2.4, -4.56, 1.0, -13.5, 0, false);

  // Graffiti decals on brick walls
  b.graffiti(4.55, 1.8, 10.6, -Math.PI / 2, 1, 2.4, 1.3);
  b.graffiti(-4.55, 2.2, 12.0, Math.PI / 2, 1);
  b.graffiti(4.55, 2.0, -12.5, -Math.PI / 2, 2, 2.0, 1.0);
  b.graffiti(-4.55, 2.4, -5.6, Math.PI / 2, 3, 2.0, 1.0);

  // Hero Japanese Chochin Lanterns (Blender HD with 百軒店 calligraphy & warm amber point lights)
  for (const [x, y, z] of [[-4.0, 3.1, -2.0], [-4.0, 3.1, 5.0], [4.0, 2.8, 1.4], [4.0, 3.1, -6.5], [4.0, 3.1, 7.0], [-4.0, 3.1, 10.5], [6.5, 5.6, 9.4]]) {
    b.lantern(x, y, z, true, 1.05);
  }

  skyline(b, false);
  buildAlleySunsetVista(b);

  data.seekerSpawn.set(0, 0, -13.6);
  data.dareCenter = new THREE.Vector3(0, 0, -13.6);
  data.exit = new THREE.Vector3(0, 0, 14.6);
  for (let i = 0; i < 9; i++) data.hiderSpawns.push(new THREE.Vector3(-2.5 + (i % 5) * 1.2, 0, -10 + Math.floor(i / 5) * 1.2));

  // Hiding spots (100% unchanged!)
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
  b.spot(3.75, 1.7, -2.0, -Math.PI / 2, "crouch", "mossconcrete");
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
