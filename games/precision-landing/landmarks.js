import * as THREE from "./vendor/three.module.min.js";

// ============================================================================
// Touchdown Pro v3.0.0 — Iconic World Wonders & Monuments (8 Landmarks)
// Spread across the 16 km x 16 km open-world archipelago with clear flight
// corridors from all 4 landable airfields.
// ============================================================================

export const LANDMARKS = [
  {
    id: "goldengate",
    name: "Golden Gate Bridge",
    short: "GGB",
    icon: "🌉",
    x: -2600,
    z: -300,
    discoverRadius: 560,
    spawnDist: 1050,
    spawnAlt: 155,
    spawnFromHdg: 180, // spawn south of bridge, heading North (0°) straight toward & under the span!
    flyUnder: { minX: -3000, maxX: -2200, minZ: -365, maxZ: -235, minY: 5, maxY: 75 },
  },
  {
    id: "liberty",
    name: "Statue of Liberty",
    short: "LIB",
    icon: "🗽",
    x: -1150,
    z: 850,
    discoverRadius: 460,
    spawnDist: 820,
    spawnAlt: 145,
    spawnFromHdg: 215,
  },
  {
    id: "eiffel",
    name: "Eiffel Tower",
    short: "EIF",
    icon: "🗼",
    x: 300,
    z: -300,
    discoverRadius: 520,
    spawnDist: 980,
    spawnAlt: 240,
    spawnFromHdg: 200,
  },
  {
    id: "pyramids",
    name: "Pyramids of Giza & Sphinx",
    short: "GIZA",
    icon: "🔺",
    x: 3250,
    z: -1650,
    discoverRadius: 580,
    spawnDist: 1150,
    spawnAlt: 260,
    spawnFromHdg: 210,
  },
  {
    id: "colosseum",
    name: "Roman Colosseum",
    short: "COLO",
    icon: "🏛️",
    x: -4400,
    z: -850,
    discoverRadius: 480,
    spawnDist: 880,
    spawnAlt: 195,
    spawnFromHdg: 155,
  },
  {
    id: "taj",
    name: "Taj Mahal",
    short: "TAJ",
    icon: "🕌",
    x: 1950,
    z: 750,
    discoverRadius: 480,
    spawnDist: 900,
    spawnAlt: 165,
    spawnFromHdg: 200,
  },
  {
    id: "redeemer",
    name: "Christ the Redeemer",
    short: "RIO",
    icon: "✝️",
    x: -3650,
    z: -4450,
    discoverRadius: 520,
    spawnDist: 980,
    spawnAlt: 180,
    spawnFromHdg: 140,
  },
  {
    id: "greatwall",
    name: "Great Wall of China",
    short: "WALL",
    icon: "🧱",
    x: 200,
    z: -6100,
    discoverRadius: 620,
    spawnDist: 1050,
    spawnAlt: 210,
    spawnFromHdg: 170,
  },
];

// 1. Golden Gate Bridge — twin vermilion-orange Art Deco towers, sweeping
// catenary suspension cables, vertical suspenders, road deck & night beacons.
function buildGoldenGate(isNight, isSunset, perf, beacons) {
  const g = new THREE.Group();
  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xc83e2b,
    roughness: 0.48,
    metalness: 0.35,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0xb63524,
    roughness: 0.42,
    metalness: 0.45,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    roughness: 0.85,
    metalness: 0.08,
  });
  const pierMat = new THREE.MeshStandardMaterial({
    color: 0x8b929a,
    roughness: 0.92,
  });
  const lampMat = new THREE.MeshBasicMaterial({
    color: isNight ? 0xffe49c : isSunset ? 0xffd17a : 0xfff5d6,
  });
  const redBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff2233 });

  const spanLen = 1900; // total bridge length along X
  const towerX = 430;   // towers at x = -430 and +430 (860m main span!)
  const deckY = 78;     // generous 78m clearance to fly right underneath!
  const towerH = 248;

  // Road deck + steel truss under-girder
  const deck = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 4.5, 28), deckMat);
  deck.position.y = deckY;
  deck.receiveShadow = !perf;
  g.add(deck);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 6.5, 2.2), orangeMat);
    rail.position.set(0, deckY - 1.5, side * 14.2);
    g.add(rail);
  }

  // Twin Art Deco towers
  for (const sx of [-1, 1]) {
    const tx = sx * towerX;
    // Concrete marine fender pier
    const pier = new THREE.Mesh(new THREE.BoxGeometry(44, 24, 62), pierMat);
    pier.position.set(tx, 6, 0);
    g.add(pier);

    // Two stepped legs per tower
    for (const sz of [-1, 1]) {
      const tz = sz * 18;
      // Lower, mid, upper stepped shafts
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(15, 110, 13), orangeMat);
      leg1.position.set(tx, 55, tz);
      leg1.castShadow = !perf;
      g.add(leg1);

      const leg2 = new THREE.Mesh(new THREE.BoxGeometry(12.5, 78, 10.5), orangeMat);
      leg2.position.set(tx, 148, tz);
      leg2.castShadow = !perf;
      g.add(leg2);

      const leg3 = new THREE.Mesh(new THREE.BoxGeometry(10, 62, 8.5), orangeMat);
      leg3.position.set(tx, 217, tz);
      g.add(leg3);

      // Red aviation warning beacon atop each leg
      const bc = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 8), redBeaconMat);
      bc.position.set(tx, towerH + 3, tz);
      g.add(bc);
      beacons.push({ mesh: bc, phase: sx * 0.9 + sz * 0.4 });
    }

    // Horizontal Art Deco cross struts (4 above deck, 2 below)
    for (const sy of [34, 60, 118, 158, 198, 236]) {
      const h = sy > 200 ? 11 : 9.5;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(11, h, 36), orangeMat);
      strut.position.set(tx, sy, 0);
      g.add(strut);
    }
  }

  // End anchorage piers
  for (const sx of [-1, 1]) {
    const anch = new THREE.Mesh(new THREE.BoxGeometry(56, deckY + 14, 44), pierMat);
    anch.position.set(sx * (spanLen / 2 - 20), (deckY + 14) / 2 - 4, 0);
    g.add(anch);
  }

  // Sweeping catenary main cables (both Z sides) + vertical suspenders
  const cableYAt = (x) => {
    const ax = Math.abs(x);
    if (ax <= towerX) {
      const t = x / towerX; // -1..1
      return deckY + 14 + (towerH - deckY - 14) * t * t;
    }
    const endX = spanLen / 2 - 20;
    const t = Math.min(1, (ax - towerX) / (endX - towerX));
    return towerH - (towerH - (deckY + 6)) * Math.pow(t, 0.78);
  };

  const suspGeo = new THREE.CylinderGeometry(0.55, 0.55, 1, 5);
  const lampGeo = new THREE.SphereGeometry(isNight ? 1.5 : 1.0, 6, 6);

  for (const sz of [-1, 1]) {
    const cz = sz * 16.5;
    const pts = [];
    const steps = perf ? 36 : 56;
    for (let i = 0; i <= steps; i++) {
      const x = -(spanLen / 2 - 20) + (i / steps) * (spanLen - 40);
      pts.push(new THREE.Vector3(x, cableYAt(x), cz));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, steps, 2.2, 7, false), cableMat);
    g.add(tube);

    // Vertical suspenders
    const sStep = perf ? 65 : 42;
    for (let x = -(spanLen / 2 - 60); x <= spanLen / 2 - 60; x += sStep) {
      if (Math.abs(Math.abs(x) - towerX) < 22) continue;
      const cy = cableYAt(x);
      const len = Math.max(2, cy - deckY);
      const susp = new THREE.Mesh(suspGeo, cableMat);
      susp.scale.set(1, len, 1);
      susp.position.set(x, deckY + len / 2, cz);
      g.add(susp);
    }

    // Golden bridge deck lights
    const lStep = perf ? 95 : 55;
    for (let x = -(spanLen / 2 - 50); x <= spanLen / 2 - 50; x += lStep) {
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(x, deckY + 6.5, sz * 13.5);
      g.add(lamp);
    }
  }

  return g;
}

// 2. Statue of Liberty — 11-point star fortress, granite pedestal, oxidized
// copper-patina statue, spiked crown, raised arm with glowing golden torch.
function buildStatueOfLiberty(isNight, perf) {
  const g = new THREE.Group();
  const fortMat = new THREE.MeshStandardMaterial({ color: 0x9c9588, roughness: 0.9 });
  const pedMat = new THREE.MeshStandardMaterial({ color: 0xc2b9a7, roughness: 0.85 });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0x5ea892,
    roughness: 0.42,
    metalness: 0.38,
  });
  const torchMat = new THREE.MeshStandardMaterial({
    color: 0xffc83d,
    emissive: 0xff9d00,
    emissiveIntensity: isNight ? 3.2 : 1.4,
    roughness: 0.2,
    metalness: 0.7,
  });

  // Star-shaped Fort Wood base (11-point star)
  const starShape = new THREE.Shape();
  const pts = 11;
  for (let i = 0; i < pts * 2; i++) {
    const a = (i / (pts * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? 52 : 37;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i === 0) starShape.moveTo(px, py); else starShape.lineTo(px, py);
  }
  starShape.closePath();
  const fortGeo = new THREE.ExtrudeGeometry(starShape, { depth: 18, bevelEnabled: false });
  fortGeo.rotateX(-Math.PI / 2);
  const fort = new THREE.Mesh(fortGeo, fortMat);
  fort.position.y = -4;
  g.add(fort);

  // Tiered granite pedestal
  const ped1 = new THREE.Mesh(new THREE.BoxGeometry(36, 16, 36), pedMat);
  ped1.position.y = 22;
  g.add(ped1);
  const ped2 = new THREE.Mesh(new THREE.BoxGeometry(27, 46, 27), pedMat);
  ped2.position.y = 53;
  ped2.castShadow = !perf;
  g.add(ped2);
  const pedCap = new THREE.Mesh(new THREE.BoxGeometry(31, 5, 31), pedMat);
  pedCap.position.y = 77;
  g.add(pedCap);

  // Copper statue (monumental scale ~115m tall above pedestal so visible from afar)
  const base = 80;
  const robeLower = new THREE.Mesh(new THREE.CylinderGeometry(10, 15.5, 42, 12), copperMat);
  robeLower.position.y = base + 21;
  robeLower.castShadow = !perf;
  g.add(robeLower);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 11, 26, 12), copperMat);
  torso.position.y = base + 53;
  g.add(torso);

  // Draped sash
  const sash = new THREE.Mesh(new THREE.TorusGeometry(10.5, 2.2, 6, 16), copperMat);
  sash.position.set(0, base + 46, 1);
  sash.rotation.set(0.45, 0.2, 0.55);
  g.add(sash);

  // Head + neck
  const head = new THREE.Mesh(new THREE.SphereGeometry(6.2, 12, 10), copperMat);
  head.scale.set(0.88, 1.15, 0.92);
  head.position.y = base + 73;
  g.add(head);

  // 7-spike radiant crown
  const crownBand = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.85, 6, 16), copperMat);
  crownBand.rotation.x = Math.PI / 2;
  crownBand.position.y = base + 77;
  g.add(crownBand);
  for (let i = 0; i < 7; i++) {
    const ang = -1.15 + (i / 6) * 2.3;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.9, 8.5, 5), copperMat);
    spike.position.set(Math.sin(ang) * 7.5, base + 80.5, Math.cos(ang) * 4.5);
    spike.rotation.z = -ang * 0.75;
    spike.rotation.x = 0.2;
    g.add(spike);
  }

  // Left arm holding tablet
  const lArm = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.0, 20, 8), copperMat);
  lArm.position.set(-10, base + 52, 4);
  lArm.rotation.set(0.3, 0, 0.35);
  g.add(lArm);
  const tablet = new THREE.Mesh(new THREE.BoxGeometry(6.5, 13, 2.2), copperMat);
  tablet.position.set(-11.5, base + 54, 7);
  tablet.rotation.set(-0.15, 0.35, 0.2);
  g.add(tablet);

  // Right arm raised high holding golden torch
  const rArm = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.0, 34, 8), copperMat);
  rArm.position.set(10.5, base + 78, 1.5);
  rArm.rotation.z = -0.18;
  g.add(rArm);
  const torchCup = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 2.0, 7, 10), copperMat);
  torchCup.position.set(13.5, base + 97, 1.5);
  g.add(torchCup);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(4.2, 13, 10), torchMat);
  flame.position.set(13.5, base + 106, 1.5);
  g.add(flame);

  if (isNight) {
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(9, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffb833, transparent: true, opacity: 0.35, depthWrite: false })
    );
    halo.position.set(13.5, base + 105, 1.5);
    g.add(halo);
  }
  return g;
}

// 3. Eiffel Tower — 4 curved iron-lattice legs, 3 observation decks, spire,
// warm golden night illumination & summit beacon.
function buildEiffelTower(isNight, isSunset, perf, beacons) {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x9b7a45 : 0x5c4a3d,
    emissive: isNight ? 0x5e3c10 : isSunset ? 0x241406 : 0x000000,
    emissiveIntensity: isNight ? 0.65 : isSunset ? 0.25 : 0,
    roughness: 0.52,
    metalness: 0.62,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0xd9a84e : 0x6f5a4a,
    emissive: isNight ? 0x8a5812 : 0x000000,
    emissiveIntensity: isNight ? 0.7 : 0,
    roughness: 0.45,
    metalness: 0.55,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffe299 });

  // 4 sweeping curved legs from corners (±58m) converging to spire
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pts = [
        new THREE.Vector3(sx * 58, 0, sz * 58),
        new THREE.Vector3(sx * 41, 62, sz * 41),
        new THREE.Vector3(sx * 24, 128, sz * 24),
        new THREE.Vector3(sx * 11, 200, sz * 11),
        new THREE.Vector3(sx * 4.5, 290, sz * 4.5),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      const leg = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 4.4, 6, false), ironMat);
      leg.castShadow = !perf;
      g.add(leg);

      // Decorative base footpad
      const pad = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 20), deckMat);
      pad.position.set(sx * 58, 3, sz * 58);
      g.add(pad);
    }
  }

  // Arches between the 4 legs at y = 44m
  for (let i = 0; i < 4; i++) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(36, 3.2, 6, 18, Math.PI), ironMat);
    arch.rotation.y = (i * Math.PI) / 2;
    const rad = 42;
    arch.position.set(Math.sin((i * Math.PI) / 2) * rad, 14, Math.cos((i * Math.PI) / 2) * rad);
    g.add(arch);
  }

  // 1st, 2nd, and 3rd observation decks
  const decks = [
    { y: 66, w: 76, h: 9 },
    { y: 132, w: 46, h: 8 },
    { y: 282, w: 18, h: 12 },
  ];
  for (const d of decks) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(d.w, d.h, d.w), deckMat);
    box.position.y = d.y;
    g.add(box);
    if (isNight || isSunset) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(d.w + 1.5, 2.2, d.w + 1.5), glowMat);
      strip.position.y = d.y;
      g.add(strip);
    }
  }

  // Cross-bracing rings along upper shaft
  for (let y = 152; y < 276; y += 22) {
    const t = (y - 132) / 150;
    const w = THREE.MathUtils.lerp(36, 12, t);
    const ring = new THREE.Mesh(new THREE.BoxGeometry(w, 2.8, w), ironMat);
    ring.position.y = y;
    g.add(ring);
  }

  // Spire & broadcast antenna (total height ~336m)
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 4.5, 48, 8), ironMat);
  spire.position.y = 312;
  g.add(spire);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(2.6, 8, 8), glowMat);
  tip.position.y = 338;
  g.add(tip);
  beacons.push({ mesh: tip, phase: 1.4 });

  // Stone plaza base
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(86, 94, 4, 24),
    new THREE.MeshStandardMaterial({ color: 0xbcb6aa, roughness: 0.92 })
  );
  plaza.position.y = -1;
  g.add(plaza);

  return g;
}

// 4. Great Pyramids of Giza & Great Sphinx — 3 monumental pyramids with gleaming
// golden capstones + sculpted Sphinx facing East.
function buildPyramidsAndSphinx(isNight, perf) {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x665438 : 0xdcb97a,
    roughness: 0.88,
    metalness: 0.04,
  });
  const stoneDark = new THREE.MeshStandardMaterial({
    color: isNight ? 0x54442c : 0xc9a362,
    roughness: 0.92,
  });
  const goldCapMat = new THREE.MeshStandardMaterial({
    color: 0xf7c948,
    emissive: isNight ? 0x6b4b08 : 0x261800,
    emissiveIntensity: isNight ? 0.8 : 0.25,
    roughness: 0.22,
    metalness: 0.88,
  });

  const pyrs = [
    { x: 0, z: 0, r: 175, h: 195 },       // Great Pyramid of Khufu
    { x: -245, z: 220, r: 148, h: 168 },  // Pyramid of Khafre
    { x: -425, z: 390, r: 96, h: 108 },   // Pyramid of Menkaure
  ];

  for (const p of pyrs) {
    // 4-sided pyramid (ConeGeometry with 4 radial segments rotated 45°)
    const body = new THREE.Mesh(new THREE.ConeGeometry(p.r, p.h, 4), stoneMat);
    body.rotation.y = Math.PI / 4;
    body.position.set(p.x, p.h / 2 - 8, p.z);
    body.castShadow = !perf;
    body.receiveShadow = !perf;
    g.add(body);

    // Gleaming golden capstone
    const capH = p.h * 0.13;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(p.r * 0.135, capH, 4), goldCapMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(p.x, p.h - capH / 2 - 7.5, p.z);
    g.add(cap);
  }

  // Great Sphinx standing guard to the east-southeast
  const sp = new THREE.Group();
  sp.position.set(220, -4, 155);
  sp.rotation.y = 0.4;
  // Lion body
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(86, 26, 30), stoneDark);
  sBody.position.set(0, 13, 0);
  sp.add(sBody);
  // Haunches
  const sRear = new THREE.Mesh(new THREE.SphereGeometry(17, 10, 8), stoneDark);
  sRear.scale.set(1.3, 0.9, 1.0);
  sRear.position.set(-34, 15, 0);
  sp.add(sRear);
  // Two outstretched front paws
  for (const sz of [-1, 1]) {
    const paw = new THREE.Mesh(new THREE.BoxGeometry(44, 10, 10), stoneMat);
    paw.position.set(52, 5, sz * 11);
    sp.add(paw);
  }
  // Chest + Nemes royal headdress + face
  const chest = new THREE.Mesh(new THREE.BoxGeometry(24, 34, 26), stoneMat);
  chest.position.set(30, 24, 0);
  sp.add(chest);
  const headdress = new THREE.Mesh(new THREE.ConeGeometry(19, 26, 4), goldCapMat);
  headdress.rotation.y = Math.PI / 4;
  headdress.scale.set(0.85, 1.0, 1.35);
  headdress.position.set(30, 46, 0);
  sp.add(headdress);
  const face = new THREE.Mesh(new THREE.BoxGeometry(12, 16, 13), stoneMat);
  face.position.set(38, 45, 0);
  sp.add(face);
  g.add(sp);

  return g;
}

// 5. Roman Colosseum — multi-tiered elliptical travertine amphitheater with
// recessed arched colonnade, historic outer wall crown & arena floor.
function buildColosseum(isNight, isSunset, perf) {
  const g = new THREE.Group();
  const travMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x857862 : 0xe3d5bc,
    emissive: isNight ? 0x2a1d0b : 0x000000,
    emissiveIntensity: isNight ? 0.45 : 0,
    roughness: 0.84,
  });
  const archDark = new THREE.MeshStandardMaterial({
    color: isNight ? 0xffb85c : 0x3b3126,
    emissive: isNight ? 0xd9822b : 0x000000,
    emissiveIntensity: isNight ? 0.9 : 0,
    roughness: 0.9,
  });
  const arenaMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x5c503e : 0xcfb991,
    roughness: 0.95,
  });

  // Elliptical scale (major axis 135m, minor 112m)
  const ell = new THREE.Group();
  ell.scale.set(1.2, 1, 1);

  // Arena floor
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(72, 72, 4, 32), arenaMat);
  floor.position.y = 2;
  ell.add(floor);

  // 3 full amphitheater tiers (open hollow cylinders)
  const tiers = [
    { r: 108, y: 12, h: 20, arc: Math.PI * 2 },
    { r: 108, y: 34, h: 20, arc: Math.PI * 2 },
    { r: 108, y: 56, h: 20, arc: Math.PI * 2 },
    { r: 111, y: 78, h: 22, arc: Math.PI * 1.18 }, // Iconic partial 4th attic wall!
  ];
  for (const t of tiers) {
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(t.r, t.r + 1.5, t.h, 40, 1, true, 0, t.arc),
      new THREE.MeshStandardMaterial({
        color: travMat.color,
        emissive: travMat.emissive,
        emissiveIntensity: travMat.emissiveIntensity,
        roughness: 0.84,
        side: THREE.DoubleSide,
      })
    );
    wall.position.y = t.y;
    wall.castShadow = !perf;
    ell.add(wall);

    // Cornice ledge ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(t.r, 2.2, 6, 40, t.arc), travMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = t.y + t.h / 2;
    ell.add(ring);
  }

  // Interior stepped seating bowl
  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(103, 72, 54, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: isNight ? 0x625745 : 0xc8b698, roughness: 0.9, side: THREE.DoubleSide })
  );
  bowl.position.y = 30;
  ell.add(bowl);

  // Arched openings around the 3 main tiers (instanced boxes for crisp silhouette + night glow)
  const archCount = perf ? 24 : 36;
  const archGeo = new THREE.BoxGeometry(6.5, 13, 3.2);
  const archIM = new THREE.InstancedMesh(archGeo, archDark, archCount * 3);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let tier = 0; tier < 3; tier++) {
    const y = 12 + tier * 22;
    for (let i = 0; i < archCount; i++) {
      const a = (i / archCount) * Math.PI * 2;
      dummy.position.set(Math.sin(a) * 108.6, y, Math.cos(a) * 108.6);
      dummy.rotation.set(0, a, 0);
      dummy.updateMatrix();
      archIM.setMatrixAt(idx++, dummy.matrix);
    }
  }
  ell.add(archIM);

  g.add(ell);
  return g;
}

// 6. Taj Mahal — white marble plinth, grand onion dome, 4 minarets, front iwan
// arch, turquoise reflecting pool & cypress trees.
function buildTajMahal(isNight, isSunset, perf) {
  const g = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0xcfd8e8 : isSunset ? 0xfff0e0 : 0xf9f7f2,
    emissive: isNight ? 0x2a3548 : 0x000000,
    emissiveIntensity: isNight ? 0.55 : 0,
    roughness: 0.24,
    metalness: 0.08,
  });
  const archMat = new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.7 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.22, metalness: 0.88 });
  const poolMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x0e4459 : 0x22b8cf,
    roughness: 0.12,
    metalness: 0.35,
  });
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x1d522a, roughness: 0.9 });

  // Elevated marble plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(156, 14, 156), marbleMat);
  plinth.position.y = 7;
  g.add(plinth);

  // Main mausoleum block
  const main = new THREE.Mesh(new THREE.BoxGeometry(88, 52, 88), marbleMat);
  main.position.y = 40;
  main.castShadow = !perf;
  g.add(main);

  // Recessed grand iwan arches on all 4 facades
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const iwan = new THREE.Mesh(new THREE.BoxGeometry(30, 38, 3), archMat);
    iwan.position.set(Math.sin(a) * 44.2, 34, Math.cos(a) * 44.2);
    iwan.rotation.y = a;
    g.add(iwan);
  }

  // Grand central onion dome via LatheGeometry
  const domePts = [
    new THREE.Vector2(28, 0),
    new THREE.Vector2(30, 10),
    new THREE.Vector2(33, 24),
    new THREE.Vector2(28, 40),
    new THREE.Vector2(17, 54),
    new THREE.Vector2(6, 65),
    new THREE.Vector2(0.4, 72),
  ];
  const dome = new THREE.Mesh(new THREE.LatheGeometry(domePts, 24), marbleMat);
  dome.position.y = 65;
  dome.castShadow = !perf;
  g.add(dome);

  // Golden finial spire atop dome
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.8, 18, 8), goldMat);
  finial.position.y = 144;
  g.add(finial);

  // 4 corner chhatri domes
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const ch = new THREE.Mesh(new THREE.SphereGeometry(10, 14, 10), marbleMat);
      ch.position.set(sx * 32, 72, sz * 32);
      g.add(ch);
      const cf = new THREE.Mesh(new THREE.ConeGeometry(1.4, 7, 6), goldMat);
      cf.position.set(sx * 32, 85, sz * 32);
      g.add(cf);
    }
  }

  // 4 slender corner minarets
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const mx = sx * 68, mz = sz * 68;
      const min = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 6.2, 86, 12), marbleMat);
      min.position.set(mx, 56, mz);
      min.castShadow = !perf;
      g.add(min);
      for (const by of [44, 68, 92]) {
        const balc = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 2.2, 12), marbleMat);
        balc.position.set(mx, by, mz);
        g.add(balc);
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(4.8, 10, 8), marbleMat);
      cap.position.set(mx, 101, mz);
      g.add(cap);
    }
  }

  // Turquoise reflecting pool + cypress promenade extending South (+Z)
  const pool = new THREE.Mesh(new THREE.BoxGeometry(28, 1.6, 170), poolMat);
  pool.position.set(0, 1.2, 165);
  g.add(pool);
  const border = new THREE.Mesh(new THREE.BoxGeometry(36, 1.2, 178), marbleMat);
  border.position.set(0, 0.7, 165);
  g.add(border);
  for (let z = 95; z <= 235; z += 28) {
    for (const sx of [-1, 1]) {
      const cyp = new THREE.Mesh(new THREE.ConeGeometry(4.5, 22, 7), treeMat);
      cyp.position.set(sx * 28, 11, z);
      g.add(cyp);
    }
  }

  return g;
}

// 7. Christ the Redeemer — stone summit pedestal + Art Deco statue with wide
// outstretched arms overlooking Pine Ridge and the bay.
function buildChristRedeemer(isNight, perf) {
  const g = new THREE.Group();
  const pedMat = new THREE.MeshStandardMaterial({ color: 0x8d887e, roughness: 0.9 });
  const statueMat = new THREE.MeshStandardMaterial({
    color: 0xedeae2,
    emissive: isNight ? 0x454035 : 0x000000,
    emissiveIntensity: isNight ? 0.75 : 0,
    roughness: 0.55,
  });

  // Summit pedestal
  const base = new THREE.Mesh(new THREE.CylinderGeometry(24, 30, 26, 8), pedMat);
  base.position.y = 10;
  g.add(base);

  // Monumental draped body (~105m tall so unmistakable atop the peak)
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(11, 16, 84, 12), statueMat);
  robe.position.y = 65;
  robe.castShadow = !perf;
  g.add(robe);

  // Wide outstretched arms spanning 96m
  const arms = new THREE.Mesh(new THREE.BoxGeometry(96, 12, 10), statueMat);
  arms.position.y = 92;
  arms.castShadow = !perf;
  g.add(arms);

  // Draped sleeves hanging slightly beneath arms
  for (const sx of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.ConeGeometry(10, 36, 4), statueMat);
    sleeve.rotation.z = sx * (Math.PI / 2);
    sleeve.position.set(sx * 24, 83, 0);
    g.add(sleeve);
  }

  // Head slightly bowed looking down over the bay
  const head = new THREE.Mesh(new THREE.SphereGeometry(8.5, 12, 10), statueMat);
  head.scale.set(0.9, 1.15, 0.95);
  head.position.set(0, 113, 2);
  g.add(head);

  return g;
}

// 8. Great Wall of China — winding terrain-hugging stone rampart with
// crenellations & 7 square watchtowers across the northern mountain ridge.
function buildGreatWall(isNight, perf, surfaceAt, cx, cz, beacons) {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x5c5850 : 0xb5aa96,
    roughness: 0.92,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x2d333b : 0x4b5563,
    roughness: 0.72,
  });
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });

  const pts = [];
  const segs = 28;
  const span = 1800;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const wx = cx - span / 2 + t * span;
    const wz = cz + Math.sin(t * Math.PI * 2.4) * 240;
    const wy = Math.max(surfaceAt(wx, wz).terrain, 2);
    pts.push(new THREE.Vector3(wx - cx, wy, wz - cz));
  }

  const wallH = 22;
  const wallW = 14;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = a.distanceTo(b) + 3;
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(wallW, wallH, len), wallMat);
    seg.position.set(mid.x, mid.y + wallH / 2 - 4, mid.z);
    seg.lookAt(b.x, b.y + wallH / 2 - 4, b.z);
    seg.castShadow = !perf;
    g.add(seg);

    // Watchtower every 4 segments
    if (i % 4 === 0 || i === segs - 1) {
      const p = i === segs - 1 ? b : a;
      const tw = new THREE.Mesh(new THREE.BoxGeometry(26, 38, 26), wallMat);
      tw.position.set(p.x, p.y + 16, p.z);
      tw.castShadow = !perf;
      g.add(tw);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(21, 11, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(p.x, p.y + 40, p.z);
      g.add(roof);
      if (isNight) {
        const lan = new THREE.Mesh(new THREE.SphereGeometry(2.6, 8, 8), lanternMat);
        lan.position.set(p.x, p.y + 33, p.z);
        g.add(lan);
        beacons.push({ mesh: lan, phase: i * 0.7 });
      }
    }
  }
  return g;
}

export function buildLandmarks(weather, quality, surfaceAt, beacons) {
  const group = new THREE.Group();
  const isNight = weather === "night" || weather === "storm";
  const isSunset = weather === "sunset";
  const perf = quality === "perf";

  const instances = LANDMARKS.map((lm) => ({ ...lm, y: 0 }));

  for (const lm of instances) {
    let meshGroup = null;
    if (lm.id === "goldengate") {
      lm.y = 0;
      meshGroup = buildGoldenGate(isNight, isSunset, perf, beacons);
      meshGroup.position.set(lm.x, 0, lm.z);
    } else if (lm.id === "liberty") {
      const h = Math.max(surfaceAt(lm.x, lm.z).terrain, 4);
      lm.y = h;
      meshGroup = buildStatueOfLiberty(isNight, perf);
      meshGroup.position.set(lm.x, h, lm.z);
      meshGroup.rotation.y = 0.35;
    } else if (lm.id === "eiffel") {
      const h = Math.max(surfaceAt(lm.x, lm.z).terrain, 6);
      lm.y = h;
      meshGroup = buildEiffelTower(isNight, isSunset, perf, beacons);
      meshGroup.position.set(lm.x, h, lm.z);
    } else if (lm.id === "pyramids") {
      const h = Math.max(surfaceAt(lm.x, lm.z).terrain, 12);
      lm.y = h;
      meshGroup = buildPyramidsAndSphinx(isNight, perf);
      meshGroup.position.set(lm.x, h, lm.z);
    } else if (lm.id === "colosseum") {
      const h = Math.max(surfaceAt(lm.x, lm.z).terrain, 8);
      lm.y = h;
      meshGroup = buildColosseum(isNight, isSunset, perf);
      meshGroup.position.set(lm.x, h, lm.z);
    } else if (lm.id === "taj") {
      const h = Math.max(surfaceAt(lm.x, lm.z).terrain, 5);
      lm.y = h;
      meshGroup = buildTajMahal(isNight, isSunset, perf);
      meshGroup.position.set(lm.x, h, lm.z);
    } else if (lm.id === "redeemer") {
      const h = Math.max(surfaceAt(lm.x, lm.z).terrain, 420);
      lm.y = h;
      meshGroup = buildChristRedeemer(isNight, perf);
      meshGroup.position.set(lm.x, h - 4, lm.z);
      meshGroup.rotation.y = 0.45;
    } else if (lm.id === "greatwall") {
      const h = Math.max(surfaceAt(lm.x, lm.z).terrain, 20);
      lm.y = h;
      meshGroup = buildGreatWall(isNight, perf, surfaceAt, lm.x, lm.z, beacons);
      meshGroup.position.set(lm.x, 0, lm.z);
    }
    if (meshGroup) group.add(meshGroup);
  }

  return { group, landmarks: instances };
}
