// Voxel Drive Chaos — Truck Specs & 17 Handcrafted Levels (extended ~1.6x–2x for longer drives)
// All coordinates in world units (1 unit ≈ 1 meter). Track runs primarily along +X, Y is up, Z is depth.

export const TRUCKS = [
  {
    id: "hauler6x6",
    name: "6x6 Flatbed Hauler",
    badge: "DEFAULT · 6x6",
    desc: "Iconic 6-wheel voxel flatbed with bouncy 3-axle suspension & rock-solid traction.",
    cabColor: 0xf7f9fc,
    stripeColor: 0xffd23f,
    bedColor: 0xff70a6,
    accentColor: 0x3b82f6,
    wheelCount: 6,
    axles: [-1.45, -0.15, 1.35],
    wheelRadius: 0.62,
    wheelWidth: 0.56,
    chassisW: 3.7,
    chassisH: 0.72,
    chassisD: 1.65,
    suspRest: 0.58,
    suspStiff: 58,
    suspDamp: 9.2,
    engineForce: 30,
    maxSpeed: 28,
    airTorque: 6.2,
    mass: 1.08,
  },
  {
    id: "bigfoot",
    name: "Bigfoot Monster",
    badge: "MONSTER · 4x4",
    desc: "Oversized mega-tires, lifted red/blue voxel cab & huge spring travel for giant jumps.",
    cabColor: 0xef3b3b,
    stripeColor: 0x2563eb,
    bedColor: 0xdc2626,
    accentColor: 0xfacc15,
    wheelCount: 4,
    axles: [-1.32, 1.32],
    wheelRadius: 0.80,
    wheelWidth: 0.72,
    chassisW: 3.4,
    chassisH: 0.82,
    chassisD: 1.75,
    suspRest: 0.78,
    suspStiff: 52,
    suspDamp: 8.2,
    engineForce: 32,
    maxSpeed: 29,
    airTorque: 6.8,
    mass: 1.0,
  },
  {
    id: "crawler",
    name: "Stunt Crawler",
    badge: "AGILE · FLIPS",
    desc: "Compact yellow/cyan stunt 4x4 tuned for lightning-fast backflips & precision balance.",
    cabColor: 0xffd23f,
    stripeColor: 0x06b6d4,
    bedColor: 0x0891b2,
    accentColor: 0xf97316,
    wheelCount: 4,
    axles: [-1.18, 1.18],
    wheelRadius: 0.64,
    wheelWidth: 0.58,
    chassisW: 3.0,
    chassisH: 0.68,
    chassisD: 1.55,
    suspRest: 0.60,
    suspStiff: 64,
    suspDamp: 9.8,
    engineForce: 33,
    maxSpeed: 30,
    airTorque: 8.4,
    mass: 0.90,
  },
];

// Segment helper: creates a piecewise terrain block from x1..x2 with surface y1..y2
// type: "grass" | "ramp" | "speedZone" | "fragile" | "collapse" | "finish" | "stair"
function seg(x1, y1, x2, y2, type = "grass", extra = {}) {
  return { x1, y1, x2, y2, type, ...extra };
}

// Smooth hill helper: generates n segments following a cosine bump
function hill(xStart, yBase, length, height, steps = 8, type = "grass", extra = {}) {
  const out = [];
  const dx = length / steps;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const x1 = xStart + i * dx;
    const x2 = xStart + (i + 1) * dx;
    const y1 = yBase + height * 0.5 * (1 - Math.cos(Math.PI * 2 * t0));
    const y2 = yBase + height * 0.5 * (1 - Math.cos(Math.PI * 2 * t1));
    out.push(seg(x1, y1, x2, y2, type, extra));
  }
  return out;
}

// Curved kicker ramp helper (smooth upward curve)
function kicker(xStart, yBase, length, height, steps = 5, type = "ramp", extra = {}) {
  const out = [];
  const dx = length / steps;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const x1 = xStart + i * dx;
    const x2 = xStart + (i + 1) * dx;
    const y1 = yBase + height * (t0 * t0);
    const y2 = yBase + height * (t1 * t1);
    out.push(seg(x1, y1, x2, y2, type, extra));
  }
  return out;
}

// Step stairs helper
function stairs(xStart, yStart, count, stepW, stepH) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const x1 = xStart + i * stepW;
    const y1 = yStart + i * stepH;
    // Slight bevel on leading edge so tires climb smoothly without snagging
    out.push(seg(x1, y1, x1 + stepW * 0.22, y1 + stepH, "stair"));
    out.push(seg(x1 + stepW * 0.22, y1 + stepH, x1 + stepW, y1 + stepH, "stair"));
  }
  return out;
}

// Breakaway / collapsing tile bridge helper
function tileBridge(xStart, y, count, tileW, type = "fragile", extra = {}) {
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(
      seg(xStart + i * tileW, y, xStart + (i + 1) * tileW - 0.1, y, type, {
        tileId: `${extra.tilePrefix || type}_${i}`,
        ...extra,
      })
    );
  }
  return out;
}

export const LEVELS = [
  // 01 · Voxel Warmup
  {
    id: 1,
    num: "01",
    name: "Voxel Warmup",
    tag: "Jumps & Hills",
    objective: "Cross the pink finish gate intact",
    objectiveShort: "Reach the finish intact",
    objectiveType: "finish",
    parTime: 25.5,
    startX: 4,
    startY: 2.2,
    finishX: 230,
    killY: -12,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 14, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(14, 0, 20, 0, "grass"),
      ...hill(20, 0, 18, 2.2, 8, "grass"),
      seg(38, 0, 46, 0, "grass"),
      seg(46, 0, 54, 0, "grass"),
      ...hill(54, 0, 18, 2.6, 8, "grass"),
      seg(72, 0, 77, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(77, 0, 99, 0, "grass"),
      seg(99, 0, 104, 0, "grass"),
      ...kicker(104, 0, 9, 2.6, 4, "ramp"),
      // small gap 113 -> 118
      seg(118, 0, 122, 0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(122, 0, 148, 0, "grass"),
      seg(148, 0, 160, 0, "grass"),
      ...hill(160, 0, 16, 2.2, 6, "grass"),
      seg(176, 0, 188, 0, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(188, 0, 194, 0, "finish"),
      ...hill(194, 0, 18, 2.2, 8, "finish"),
      seg(212, 0, 220, 0, "finish"),
      seg(220, 0, 246, 0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 88, y: 0.35, r: 0.35 },
      { type: "log", x: 135, y: 0.36, r: 0.36 },
      { type: "log", x: 152, y: 0.35, r: 0.35 },
    ],
    loops: [],
    spirals: [],
  },

  // 02 · Canyon Leap
  {
    id: 2,
    num: "02",
    name: "Canyon Leap",
    tag: "Big Jumps",
    objective: "Clear both canyon gaps without crashing",
    objectiveShort: "Clear both canyon gaps",
    objectiveType: "finish",
    parTime: 28.5,
    startX: 4,
    startY: 2.2,
    finishX: 288,
    killY: -15,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 15, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(15, 0, 21, 0, "grass"),
      ...hill(21, 0, 18, 2.2, 8, "grass"),
      seg(39, 0, 47, 0, "grass"),
      seg(47, 0, 60, 0, "grass"),
      ...kicker(60, 0, 12, 3.8, 5, "ramp"),
      // Gap 1: 72 -> 84 (12m jump!)
      seg(84, -0.5, 94, 0, "grass"),
      seg(94, 0, 98, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(98, 0, 120, 0, "grass"),
      seg(120, 0, 131, 0, "grass"),
      // Longer-levels extension: bonus canyon jump (same shape as Gap 1)
      seg(131, 0, 139, 0, "grass"),
      ...kicker(139, 0, 12, 3.8, 5, "ramp"),
      // Bonus gap: 151 -> 163
      seg(163, -0.5, 173, 0, "grass"),
      seg(173, 0, 187, 0, "grass"),
      seg(187, 0, 192, 0, "grass"),
      ...kicker(192, 0, 14, 4.8, 6, "ramp"),
      // Gap 2: 206 -> 222 (16m mega jump!)
      seg(222, -1.0, 234, 0, "grass"),
      seg(234, 0, 246, 0, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(246, 0, 252, 0, "finish"),
      ...hill(252, 0, 18, 2.2, 8, "finish"),
      seg(270, 0, 278, 0, "finish"),
      seg(278, 0, 304, 0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 109, y: 0.35, r: 0.35 },
      { type: "crate", x: 124, y: 0.6, size: 1.1 },
      { type: "crate", x: 125.2, y: 0.6, size: 1.1 },
      { type: "crate", x: 124.6, y: 1.7, size: 1.1 },
    ],
    loops: [],
    spirals: [],
  },

  // 03 · Obstacle Yard
  {
    id: 3,
    num: "03",
    name: "Obstacle Yard",
    tag: "Obstacles",
    objective: "Smash 3+ crates & cross the finish intact",
    objectiveShort: "Smash 3+ crates & finish",
    objectiveType: "smash_crates",
    targetCrates: 3,
    parTime: 32.0,
    startX: 4,
    startY: 2.2,
    finishX: 258,
    killY: -12,
    gateColor: 0xa855f7,
    segments: [
      seg(-8, 0, 14, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(14, 0, 20, 0, "grass"),
      ...hill(20, 0, 18, 2.2, 8, "grass"),
      seg(38, 0, 46, 0, "grass"),
      seg(46, 0, 63, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(63, 0, 85, 0, "grass"),
      seg(85, 0, 98, 0, "grass"),
      ...hill(98, 0, 14, 1.8, 6, "grass"),
      seg(112, 0, 124, 0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(124, 0, 150, 0, "grass"),
      seg(150, 0, 166, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(166, 0, 180, 0, "grass"),
      seg(180, 0, 184, 0, "grass"),
      ...kicker(184, 0, 8, 2.2, 4, "ramp"),
      seg(196, 0, 218, 0, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(218, 0, 224, 0, "finish"),
      ...hill(224, 0, 18, 2.2, 8, "finish"),
      seg(242, 0, 250, 0, "finish"),
      seg(250, 0, 272, 0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 74, y: 0.35, r: 0.35 },
      { type: "log", x: 137, y: 0.36, r: 0.36 },
      { type: "log", x: 177, y: 0.35, r: 0.35 },
      { type: "log", x: 52, y: 0.38, r: 0.38 },
      { type: "log", x: 55, y: 0.38, r: 0.38 },
      { type: "log", x: 58, y: 0.38, r: 0.38 },
      { type: "crate", x: 89, y: 0.55, size: 1.05 },
      { type: "crate", x: 90.1, y: 0.55, size: 1.05 },
      { type: "crate", x: 89.5, y: 1.65, size: 1.05 },
      { type: "hurdle", x: 119, y: 0, w: 1.8, h: 0.85 },
      { type: "crate", x: 155, y: 0.55, size: 1.05 },
      { type: "crate", x: 156.1, y: 0.55, size: 1.05 },
      { type: "crate", x: 155.5, y: 1.65, size: 1.05 },
      { type: "log", x: 164, y: 0.42, r: 0.42 },
      { type: "crate", x: 206, y: 0.55, size: 1.05 },
      { type: "crate", x: 207.1, y: 0.55, size: 1.05 },
    ],
    loops: [],
    spirals: [],
  },

  // 04 · Seesaw Ridge
  {
    id: 4,
    num: "04",
    name: "Seesaw Ridge",
    tag: "Balance Exercise",
    objective: "Balance across both seesaws without falling",
    objectiveShort: "Balance across 2 seesaws",
    objectiveType: "seesaw_balance",
    targetSeesaws: 2,
    parTime: 33.0,
    startX: 4,
    startY: 2.2,
    finishX: 236,
    killY: -14,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 13, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(13, 0, 19, 0, "grass"),
      ...hill(19, 0, 18, 2.2, 8, "grass"),
      seg(37, 0, 45, 0, "grass"),
      seg(45, 0, 56, 0, "grass"),
      // Seesaw 1 spans x: 57..75 (center 34, len 18)
      seg(77, 0, 82, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(82, 0, 104, 0, "grass"),
      seg(104, 0, 119, 0, "grass"),
      // Seesaw 2 spans x: 120..140 (center 76, len 20) slightly uphill exit
      seg(142, 1.0, 149, 1.0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(149, 1, 175, 1, "grass"),
      seg(175, 1.0, 182, 1.0, "grass"),
      seg(182, 1.0, 194, 1.0, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(194, 1, 200, 1, "finish"),
      ...hill(200, 1, 18, 2.2, 8, "finish"),
      seg(218, 1, 226, 1, "finish"),
      seg(226, 1.0, 250, 1.0, "finish"),
    ],
    seesaws: [
      { id: "ss1", x: 66.5, y: 0.1, length: 18.5, maxAngle: 0.34, stiffness: 1.8 },
      { id: "ss2", x: 130.5, y: 0.6, length: 20.0, maxAngle: 0.36, stiffness: 1.6 },
    ],
    obstacles: [
      { type: "log", x: 93, y: 0.35, r: 0.35 },
      { type: "log", x: 162, y: 1.36, r: 0.36 },
      { type: "log", x: 108, y: 0.34, r: 0.34 },
    ],
    loops: [],
    spirals: [],
  },

  // 05 · Fragile Crossing
  {
    id: 5,
    num: "05",
    name: "Fragile Crossing",
    tag: "Speed Control",
    objective: "Stay under 45 km/h on the red zone & finish",
    objectiveShort: "Keep <45 km/h in Red Zone",
    objectiveType: "speed_limit",
    speedLimitKmh: 45,
    parTime: 31.0,
    startX: 4,
    startY: 2.2,
    finishX: 216,
    killY: -14,
    gateColor: 0xf43f5e,
    segments: [
      seg(-8, 0, 13, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(13, 0, 19, 0, "grass"),
      ...hill(19, 0, 18, 2.2, 8, "grass"),
      seg(37, 0, 45, 0, "grass"),
      seg(45, 0, 56, 0, "grass"),
      // Red speed-control zone (88 -> 126) with gentle bumps
      seg(56, 0, 68, 0, "speedZone"),
      ...hill(68, 0, 12, 1.2, 6, "speedZone"),
      seg(80, 0, 94, 0, "speedZone"),
      // Fragile glass tiles (126 -> 154) — collapse if you stop too long or slam hard
      ...tileBridge(94, 0, 7, 4.0, "fragile", { delay: 0.68 }),
      // Precision drop pad
      seg(122, -1.8, 129, -1.8, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(129, -1.8, 155, -1.8, "grass"),
      seg(155, -1.8, 162, -1.8, "grass"),
      seg(162, -1.8, 172, -1.8, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(172, -1.8, 178, -1.8, "finish"),
      ...hill(178, -1.8, 18, 2.2, 8, "finish"),
      seg(196, -1.8, 204, -1.8, "finish"),
      seg(204, -1.8, 230, -1.8, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 142, y: -1.44, r: 0.36 },
    ],
    loops: [],
    spirals: [],
  },

  // 06 · Backflip Mesa
  {
    id: 6,
    num: "06",
    name: "Backflip Mesa",
    tag: "Flips & Stunts",
    objective: "Land 1 clean Backflip & cross the finish",
    objectiveShort: "Land 1 clean Backflip",
    objectiveType: "flip",
    targetFlips: 1,
    parTime: 25.0,
    startX: 4,
    startY: 2.2,
    finishX: 226,
    killY: -18,
    gateColor: 0xec4899,
    segments: [
      seg(-8, 0, 15, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(15, 0, 21, 0, "grass"),
      ...hill(21, 0, 18, 2.2, 8, "grass"),
      seg(39, 0, 47, 0, "grass"),
      seg(47, 0, 64, 0, "grass"),
      // Big steep stunt kicker for clean backflip
      ...kicker(64, 0, 13, 6.2, 6, "ramp"),
      // Wide forgiving landing basin slightly lower for plenty of air time
      seg(86, -4.0, 98, -4.5, "grass"),
      seg(98, -4.5, 110, -4.5, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(110, -4.5, 136, -4.5, "grass"),
      seg(136, -4.5, 150, -4.5, "grass"),
      // Second mini kicker for bonus flip
      ...kicker(150, -4.5, 10, 4.2, 5, "ramp"),
      seg(166, -4.5, 182, -4.5, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(182, -4.5, 188, -4.5, "finish"),
      ...hill(188, -4.5, 18, 2.2, 8, "finish"),
      seg(206, -4.5, 214, -4.5, "finish"),
      seg(214, -4.5, 240, -4.5, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 123, y: -4.14, r: 0.36 },
    ],
    loops: [],
    spirals: [],
  },

  // 07 · Sky Loop 360
  {
    id: 7,
    num: "07",
    name: "Sky Loop 360",
    tag: "360° Loop",
    objective: "Complete the 360° loop-the-loop & finish",
    objectiveShort: "Complete the 360° Loop",
    objectiveType: "loop",
    parTime: 29.0,
    startX: 4,
    startY: 2.2,
    finishX: 248,
    killY: -14,
    gateColor: 0xd946ef,
    segments: [
      seg(-8, 0, 15, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(15, 0, 21, 0, "grass"),
      ...hill(21, 0, 18, 2.2, 8, "grass"),
      seg(39, 0, 47, 0, "grass"),
      seg(47, 0, 72, 0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(72, 0, 98, 0, "grass"),
      seg(98, 0, 114, 0, "grass"),
      // Loop sits at entryX = 56, radius = 9.5, zShift = -3.8
      seg(114, 0, 130, 0, "grass", { zOffset: -3.8 }),
      // Longer-levels extension: extra straight
      seg(130, 0, 152, 0, "grass", { zOffset: -3.8 }),
      seg(152, 0, 166, 0, "grass", { zOffset: -3.8 }),
      ...kicker(166, 0, 9, 2.4, 4, "ramp", { zOffset: -3.8 }),
      seg(179, 0, 200, 0, "finish", { zOffset: -3.8 }),
      // Longer-levels extension: straight + rolling hill
      seg(200, 0, 206, 0, "finish", { zOffset: -3.8 }),
      ...hill(206, 0, 18, 2.2, 8, "finish", { zOffset: -3.8 }),
      seg(224, 0, 232, 0, "finish", { zOffset: -3.8 }),
      seg(232, 0, 262, 0, "finish", { zOffset: -3.8 }),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 85, y: 0.36, r: 0.36 },
      { type: "log", x: 141, y: 0.35, r: 0.35 },
    ],
    loops: [
      { id: "loop1", entryX: 114, entryY: 0, radius: 9.5, zShift: -3.8, minSpeed: 11.5 },
    ],
    spirals: [],
  },

  // 08 · Stairway Balance
  {
    id: 8,
    num: "08",
    name: "Stairway Balance",
    tag: "Balance & Throttle",
    objective: "Climb the voxel stairs without tipping over",
    objectiveShort: "Climb stairs smoothly",
    objectiveType: "smooth_climb",
    parTime: 29.0,
    startX: 4,
    startY: 2.2,
    finishX: 202,
    killY: -14,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 12, 0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(12, 0, 38, 0, "grass"),
      seg(38, 0, 48, 0, "grass"),
      ...stairs(48, 0, 10, 3.0, 0.72), // ends at x=52, y=7.2
      seg(78, 7.2, 89, 7.2, "grass"),
      // Longer-levels extension: extra straight
      seg(89, 7.2, 111, 7.2, "grass"),
      seg(111, 7.2, 114, 7.2, "grass"),
      // Gentle downhill ramp + second steeper stair section
      seg(114, 7.2, 126, 5.2, "grass"),
      ...stairs(126, 5.2, 8, 2.8, 0.78), // ends at x=100.4, y=11.44
      seg(148.4, 11.44, 160, 11.44, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(160, 11.44, 166, 11.44, "finish"),
      ...hill(166, 11.44, 18, 2.2, 8, "finish"),
      seg(184, 11.44, 192, 11.44, "finish"),
      seg(192, 11.44, 216, 11.44, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 25, y: 0.36, r: 0.36 },
      { type: "log", x: 100, y: 7.55, r: 0.35 },
      { type: "crate", x: 84, y: 7.75, size: 1.0 },
      { type: "crate", x: 85.1, y: 7.75, size: 1.0 },
    ],
    loops: [],
    spirals: [],
  },

  // 09 · Double Stunt Drop
  {
    id: 9,
    num: "09",
    name: "Double Stunt Drop",
    tag: "Mega Drop & Flip",
    objective: "Land 1+ clean flip & beat par time (24s)",
    objectiveShort: "1+ Flip & under 24s",
    objectiveType: "flip_par",
    targetFlips: 1,
    parTime: 24.0,
    startX: 4,
    startY: 12.2,
    finishX: 234,
    killY: -22,
    gateColor: 0xf472b6,
    segments: [
      // Elevated cliff start
      seg(-8, 10, 12, 10, "grass"),
      // Longer-levels extension: extra straight
      seg(12, 10, 42, 10, "grass"),
      seg(42, 10, 52, 10, "grass"),
      seg(52, 10, 68, 5.0, "ramp"),
      ...kicker(68, 5.0, 10, 4.0, 5, "ramp"),
      // Huge drop gap 78 -> 96 onto lower mesa at y = -2
      seg(92, -2.0, 104, -2.0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(104, -2, 130, -2, "grass"),
      seg(130, -2.0, 142, -2.0, "grass"),
      ...kicker(142, -2.0, 12, 5.5, 6, "ramp"),
      // Second huge drop gap 154 -> 170 onto canyon floor at y = -8
      seg(166, -8.0, 188, -8.0, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(188, -8, 194, -8, "finish"),
      ...hill(194, -8, 18, 2.2, 8, "finish"),
      seg(212, -8, 220, -8, "finish"),
      seg(220, -8.0, 248, -8.0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 23, y: 10.35, r: 0.35 },
      { type: "log", x: 117, y: -1.64, r: 0.36 },
    ],
    loops: [],
    spirals: [],
  },

  // 10 · Corkscrew Spiral
  {
    id: 10,
    num: "10",
    name: "Corkscrew Spiral",
    tag: "3D Spiral Ramp",
    objective: "Ride the full 3D helical spiral & finish",
    objectiveShort: "Ride the 3D Spiral",
    objectiveType: "spiral",
    parTime: 34.0,
    startX: 4,
    startY: 2.2,
    finishX: 244,
    killY: -16,
    gateColor: 0x06b6d4,
    segments: [
      seg(-8, 0, 14, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(14, 0, 20, 0, "grass"),
      ...hill(20, 0, 18, 2.2, 8, "grass"),
      seg(38, 0, 46, 0, "grass"),
      seg(46, 0, 68, 0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(68, 0, 94, 0, "grass"),
      seg(94, 0, 106, 0, "grass"),
      // Spiral entry at x=48, y=0, z=0 -> climbs 10m in a full 360° 3D helix around center (48, y, -11.5)
      // Exits at x=48, y=10, z=0 heading +X!
      seg(106, 10.0, 124, 10.0, "grass"),
      // Longer-levels extension: extra straight
      seg(124, 10, 146, 10, "grass"),
      seg(146, 10.0, 160, 10.0, "grass"),
      ...kicker(160, 10.0, 10, 3.0, 4, "ramp"),
      seg(175, 8.0, 196, 8.0, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(196, 8, 202, 8, "finish"),
      ...hill(202, 8, 18, 2.2, 8, "finish"),
      seg(220, 8, 228, 8, "finish"),
      seg(228, 8.0, 258, 8.0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 81, y: 0.36, r: 0.36 },
      { type: "log", x: 135, y: 10.35, r: 0.35 },
    ],
    loops: [],
    spirals: [
      {
        id: "spiral1",
        entryX: 106,
        entryY: 0,
        entryZ: 0,
        radius: 11.5,
        heightGain: 10.0,
        turns: 1.0,
      },
    ],
  },

  // 11 · Collapse Gauntlet
  {
    id: 11,
    num: "11",
    name: "Collapse Gauntlet",
    tag: "Speed & Hazards",
    objective: "Cross the collapsing bridge before it drops",
    objectiveShort: "Outrun collapsing bridge",
    objectiveType: "collapse_run",
    parTime: 26.0,
    startX: 4,
    startY: 2.2,
    finishX: 228,
    killY: -16,
    gateColor: 0xf97316,
    segments: [
      seg(-8, 0, 13, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(13, 0, 19, 0, "grass"),
      ...hill(19, 0, 18, 2.2, 8, "grass"),
      seg(37, 0, 45, 0, "grass"),
      seg(45, 0, 58, 0, "grass"),
      // Collapsing bridge 1: 90 -> 130 (10 tiles of 4m, drops 0.42s after touch)
      ...tileBridge(58, 0, 10, 4.0, "collapse", { delay: 0.42 }),
      seg(98, 0, 104, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(104, 0, 126, 0, "grass"),
      seg(126, 0, 144, 0, "grass"),
      // Collapsing bridge 2: 198 -> 226 (7 tiles of 4m, drops 0.36s after touch)
      ...tileBridge(144, 0, 7, 4.0, "collapse", { delay: 0.36 }),
      seg(172, 0, 186, 0, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(186, 0, 192, 0, "finish"),
      ...hill(192, 0, 18, 2.2, 8, "finish"),
      seg(210, 0, 218, 0, "finish"),
      seg(218, 0, 242, 0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 115, y: 0.35, r: 0.35 },
      { type: "boulder", x: 138, y: 1.2, r: 0.85, vx: -2.2 },
      { type: "crate", x: 130, y: 0.55, size: 1.05 },
      { type: "crate", x: 131.1, y: 0.55, size: 1.05 },
    ],
    loops: [],
    spirals: [],
  },

  // 12 · Grand Chaos Finale
  {
    id: 12,
    num: "12",
    name: "Grand Chaos Finale",
    tag: "Everything!",
    objective: "Complete the 360° loop + land 1 flip & finish",
    objectiveShort: "Loop + Flip & Finish",
    objectiveType: "grand_finale",
    targetFlips: 1,
    parTime: 41.5,
    startX: 4,
    startY: 2.2,
    finishX: 352,
    killY: -18,
    gateColor: 0xff4fa3,
    segments: [
      seg(-8, 0, 13, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(13, 0, 19, 0, "grass"),
      ...hill(19, 0, 18, 2.2, 8, "grass"),
      seg(37, 0, 45, 0, "grass"),
      seg(45, 0, 58, 0, "grass"),
      // Seesaw balance
      // Seesaw spans 59..77
      seg(79, 0, 86, 0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(86, 0, 112, 0, "grass"),
      seg(112, 0, 128, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(128, 0, 150, 0, "grass"),
      seg(150, 0, 162, 0, "grass"),
      // 360° loop at entryX = 82, radius = 9.5, zShift = -3.8
      seg(162, 0, 180, 0, "grass", { zOffset: -3.8 }),
      // Longer-levels extension: extra straight
      seg(180, 0, 202, 0, "grass", { zOffset: -3.8 }),
      seg(202, 0, 216, 0, "grass", { zOffset: -3.8 }),
      // Mega backflip kicker!
      ...kicker(216, 0, 13, 5.8, 6, "ramp", { zOffset: -3.8 }),
      // Forgiving landing deck
      seg(237, -3.5, 252, -3.5, "grass", { zOffset: -3.8 }),
      // Longer-levels extension: straight + rolling hill
      seg(252, -3.5, 258, -3.5, "grass", { zOffset: -3.8 }),
      ...hill(258, -3.5, 18, 2.2, 8, "grass", { zOffset: -3.8 }),
      seg(276, -3.5, 284, -3.5, "grass", { zOffset: -3.8 }),
      seg(284, -3.5, 300, -3.5, "grass", { zOffset: -3.8 }),
      // Final sprint across fragile tiles to pink checkered gate
      ...tileBridge(300, -3.5, 4, 4.0, "fragile", { delay: 0.55, zOffset: -3.8 }),
      seg(316, -3.5, 324, -3.5, "finish", { zOffset: -3.8 }),
      // Longer-levels extension: extra straight
      seg(324, -3.5, 346, -3.5, "finish", { zOffset: -3.8 }),
      seg(346, -3.5, 368, -3.5, "finish", { zOffset: -3.8 }),
    ],
    seesaws: [
      { id: "ss_fin", x: 68, y: 0.1, length: 18.0, maxAngle: 0.34, stiffness: 1.7 },
    ],
    obstacles: [
      { type: "log", x: 99, y: 0.36, r: 0.36 },
      { type: "log", x: 139, y: 0.35, r: 0.35 },
      { type: "log", x: 191, y: 0.35, r: 0.35 },
      { type: "log", x: 335, y: -3.15, r: 0.35 },
      { type: "crate", x: 118, y: 0.55, size: 1.05 },
      { type: "crate", x: 119.1, y: 0.55, size: 1.05 },
      { type: "crate", x: 118.5, y: 1.65, size: 1.05 },
    ],
    loops: [
      { id: "loop_fin", entryX: 162, entryY: 0, radius: 9.5, zShift: -3.8, minSpeed: 11.5 },
    ],
    spirals: [],
  },

  // 13 · Boulder Alley (NEW in v1.2)
  {
    id: 13,
    num: "13",
    name: "Boulder Alley",
    tag: "Rolling Boulders",
    objective: "Dodge the rolling boulders & smash 2+ crates",
    objectiveShort: "Dodge boulders & smash 2+ crates",
    objectiveType: "smash_crates",
    targetCrates: 2,
    parTime: 28.5,
    startX: 4,
    startY: 2.2,
    finishX: 262,
    killY: -14,
    gateColor: 0xf97316,
    segments: [
      seg(-8, 0, 14, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(14, 0, 20, 0, "grass"),
      ...hill(20, 0, 18, 2.2, 8, "grass"),
      seg(38, 0, 46, 0, "grass"),
      seg(46, 0, 62, 0, "grass"),
      ...hill(62, 0, 16, 2.2, 8, "grass"),
      seg(78, 0, 84, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(84, 0, 106, 0, "grass"),
      seg(106, 0, 132, 0, "grass"),
      ...hill(132, 0, 14, 1.8, 6, "grass"),
      seg(146, 0, 154, 0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(154, 0, 180, 0, "grass"),
      seg(180, 0, 202, 0, "grass"),
      ...kicker(202, 0, 8, 2.0, 4, "ramp"),
      seg(214, 0, 224, 0, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(224, 0, 230, 0, "finish"),
      ...hill(230, 0, 18, 2.2, 8, "finish"),
      seg(248, 0, 256, 0, "finish"),
      seg(256, 0, 278, 0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 95, y: 0.35, r: 0.35 },
      { type: "log", x: 167, y: 0.36, r: 0.36 },
      { type: "log", x: 52, y: 0.36, r: 0.36 },
      { type: "boulder", x: 112, y: 1.2, r: 0.85, vx: -2.0 },
      { type: "crate", x: 120, y: 0.55, size: 1.05 },
      { type: "crate", x: 121.1, y: 0.55, size: 1.05 },
      { type: "boulder", x: 186, y: 1.2, r: 0.9, vx: -2.4 },
      { type: "crate", x: 192, y: 0.55, size: 1.05 },
      { type: "crate", x: 193.1, y: 0.55, size: 1.05 },
      { type: "hurdle", x: 222, y: 0, w: 1.8, h: 0.8 },
    ],
    loops: [],
    spirals: [],
  },

  // 14 · Seesaw Canyon (NEW in v1.2)
  {
    id: 14,
    num: "14",
    name: "Seesaw Canyon",
    tag: "Balance + Big Jump",
    objective: "Balance both seesaws & clear the canyon gap",
    objectiveShort: "2 seesaws + canyon jump",
    objectiveType: "seesaw_balance",
    targetSeesaws: 2,
    parTime: 31.0,
    startX: 4,
    startY: 2.2,
    finishX: 252,
    killY: -16,
    gateColor: 0x22c55e,
    segments: [
      seg(-8, 0, 12, 0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(12, 0, 38, 0, "grass"),
      seg(38, 0, 48, 0, "grass"),
      // Seesaw 1 spans 23..41
      seg(69, 0, 76, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(76, 0, 98, 0, "grass"),
      seg(98, 0, 106, 0, "grass"),
      // Seesaw 2 spans 59..77
      seg(127, 0, 133, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(133, 0, 155, 0, "grass"),
      seg(155, 0, 162, 0, "grass"),
      ...kicker(162, 0, 12, 4.0, 5, "ramp"),
      // Canyon gap 174 -> 178.5 (shortened so a plain-gas jump clears & lands flat)
      seg(178.5, 0, 198, 0, "grass"),
      seg(198, 0, 210, 0, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(210, 0, 216, 0, "finish"),
      ...hill(216, 0, 18, 2.2, 8, "finish"),
      seg(234, 0, 242, 0, "finish"),
      seg(242, 0, 268, 0, "finish"),
    ],
    seesaws: [
      { id: "ss_can1", x: 58, y: 0.1, length: 18.0, maxAngle: 0.34, stiffness: 1.8 },
      { id: "ss_can2", x: 116, y: 0.1, length: 18.0, maxAngle: 0.34, stiffness: 1.7 },
    ],
    obstacles: [
      { type: "log", x: 25, y: 0.36, r: 0.36 },
      { type: "log", x: 87, y: 0.35, r: 0.35 },
      { type: "log", x: 144, y: 0.35, r: 0.35 },
      { type: "crate", x: 242, y: 0.55, size: 1.05 },
      { type: "crate", x: 243.1, y: 0.55, size: 1.05 },
    ],
    loops: [],
    spirals: [],
  },

  // 15 · Stairway Loop (NEW in v1.2)
  {
    id: 15,
    num: "15",
    name: "Stairway Loop",
    tag: "Stairs + 360° Loop",
    objective: "Climb the voxel stairs & complete the 360° loop",
    objectiveShort: "Climb stairs + 360° Loop",
    objectiveType: "loop",
    parTime: 34.0,
    startX: 4,
    startY: 2.2,
    finishX: 252,
    killY: -14,
    gateColor: 0xd946ef,
    segments: [
      seg(-8, 0, 10, 0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(10, 0, 36, 0, "grass"),
      seg(36, 0, 44, 0, "grass"),
      ...stairs(44, 0, 8, 3.0, 0.7), // ends at x=42, y=5.6
      seg(68, 5.6, 76, 5.6, "grass"),
      // Longer-levels extension: extra straight
      seg(76, 5.6, 98, 5.6, "grass"),
      seg(98, 5.6, 108, 5.6, "grass"),
      // 360° loop at entryX = 60, radius = 9.5, zShift = -3.8
      seg(108, 5.6, 126, 5.6, "grass", { zOffset: -3.8 }),
      // Longer-levels extension: extra straight
      seg(126, 5.6, 148, 5.6, "grass", { zOffset: -3.8 }),
      seg(148, 5.6, 162, 5.6, "grass", { zOffset: -3.8 }),
      seg(162, 5.6, 174, 3.6, "grass", { zOffset: -3.8 }),
      ...kicker(174, 3.6, 9, 2.4, 4, "ramp", { zOffset: -3.8 }),
      seg(187, 3.6, 210, 3.6, "finish", { zOffset: -3.8 }),
      // Longer-levels extension: straight + rolling hill
      seg(210, 3.6, 216, 3.6, "finish", { zOffset: -3.8 }),
      ...hill(216, 3.6, 18, 2.2, 8, "finish", { zOffset: -3.8 }),
      seg(234, 3.6, 242, 3.6, "finish", { zOffset: -3.8 }),
      seg(242, 3.6, 268, 3.6, "finish", { zOffset: -3.8 }),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 23, y: 0.36, r: 0.36 },
      { type: "log", x: 87, y: 5.95, r: 0.35 },
      { type: "log", x: 137, y: 5.95, r: 0.35 },
      { type: "crate", x: 98, y: 6.15, size: 1.05 },
      { type: "crate", x: 99.1, y: 6.15, size: 1.05 },
      { type: "log", x: 196, y: 3.95, r: 0.36 },
    ],
    loops: [
      { id: "loop_stair", entryX: 108, entryY: 5.6, radius: 9.5, zShift: -3.8, minSpeed: 11.5 },
    ],
    spirals: [],
  },

  // 16 · Spiral Collapse Run (NEW in v1.2)
  {
    id: 16,
    num: "16",
    name: "Spiral Collapse Run",
    tag: "Spiral + Collapse",
    objective: "Ride the 3D spiral, then outrun the collapsing bridge",
    objectiveShort: "Spiral + collapsing bridge",
    objectiveType: "spiral",
    parTime: 35.5,
    startX: 4,
    startY: 2.2,
    finishX: 248,
    killY: -16,
    gateColor: 0x06b6d4,
    segments: [
      seg(-8, 0, 13, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(13, 0, 19, 0, "grass"),
      ...hill(19, 0, 18, 2.2, 8, "grass"),
      seg(37, 0, 45, 0, "grass"),
      seg(45, 0, 58, 0, "grass"),
      // Collapsing bridge 1: 90 -> 110 (5 tiles of 4m)
      ...tileBridge(58, 0, 5, 4.0, "collapse", { delay: 0.5, tilePrefix: "collapse_a" }),
      seg(78, 0, 88, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(88, 0, 110, 0, "grass"),
      seg(110, 0, 118, 0, "grass"),
      // Spiral entry at x=64, y=0 -> exits at x=64, y=10
      seg(118, 10.0, 134, 10.0, "grass"),
      // Longer-levels extension: extra straight
      seg(134, 10, 156, 10, "grass"),
      seg(156, 10.0, 172, 10.0, "grass"),
      // Collapsing bridge 2 (sky bridge): 248 -> 268
      ...tileBridge(172, 10.0, 5, 4.0, "collapse", { delay: 0.5, tilePrefix: "collapse_b" }),
      seg(192, 10.0, 196, 10.0, "grass"),
      // Longer-levels extension: rolling straight with a log
      seg(196, 10, 222, 10, "grass"),
      seg(222, 10.0, 226, 10.0, "grass"),
      ...kicker(226, 10.0, 8, 2.4, 4, "ramp"),
      seg(238, 8.0, 252, 8.0, "finish"),
      // Longer-levels extension: extra straight
      seg(252, 8, 274, 8, "finish"),
      seg(274, 8.0, 286, 8.0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 99, y: 0.35, r: 0.35 },
      { type: "log", x: 145, y: 10.35, r: 0.35 },
      { type: "log", x: 209, y: 10.36, r: 0.36 },
      { type: "crate", x: 86, y: 0.55, size: 1.05 },
      { type: "crate", x: 87.1, y: 0.55, size: 1.05 },
    ],
    loops: [],
    spirals: [
      {
        id: "spiral_col",
        entryX: 118,
        entryY: 0,
        entryZ: 0,
        radius: 11.5,
        heightGain: 10.0,
        turns: 1.0,
      },
    ],
  },

  // 17 · Turbo Chaos Cup (NEW in v1.2)
  {
    id: 17,
    num: "17",
    name: "Turbo Chaos Cup",
    tag: "Ultimate Mix",
    objective: "Seesaw + 360° loop + 1 flip, then finish the cup!",
    objectiveShort: "Seesaw + Loop + 1 Flip",
    objectiveType: "grand_finale",
    targetFlips: 1,
    parTime: 45.0,
    startX: 4,
    startY: 2.2,
    finishX: 370,
    killY: -18,
    gateColor: 0xffd23f,
    segments: [
      seg(-8, 0, 12, 0, "grass"),
      // Longer-levels extension: straight + rolling hill
      seg(12, 0, 18, 0, "grass"),
      ...hill(18, 0, 18, 2.2, 8, "grass"),
      seg(36, 0, 44, 0, "grass"),
      seg(44, 0, 54, 0, "grass"),
      // Seesaw spans 55..73
      seg(75, 0, 82, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(82, 0, 104, 0, "grass"),
      seg(104, 0, 112, 0, "grass"),
      seg(112, 0, 120, 0, "grass"),
      // 360° loop at entryX = 66, radius = 9.5, zShift = -3.8
      seg(120, 0, 138, 0, "grass", { zOffset: -3.8 }),
      // Longer-levels extension: extra straight
      seg(138, 0, 160, 0, "grass", { zOffset: -3.8 }),
      seg(160, 0, 174, 0, "grass", { zOffset: -3.8 }),
      // Mega backflip kicker
      ...kicker(174, 0, 13, 5.8, 6, "ramp", { zOffset: -3.8 }),
      // Forgiving landing deck
      seg(191.5, -3.5, 208, -3.5, "grass", { zOffset: -3.8 }), // landing extended back so the default hauler clears the gap
      // Longer-levels extension: rolling straight with a log
      seg(208, -3.5, 234, -3.5, "grass", { zOffset: -3.8 }),
      seg(234, -3.5, 248, -3.5, "grass", { zOffset: -3.8 }),
      // Fragile glass sprint
      ...tileBridge(248, -3.5, 4, 4.0, "fragile", { delay: 0.55, zOffset: -3.8, tilePrefix: "fragile_cup" }),
      seg(264, -3.5, 274, -3.5, "grass", { zOffset: -3.8 }),
      // Longer-levels extension: extra straight
      seg(274, -3.5, 296, -3.5, "grass", { zOffset: -3.8 }),
      seg(296, -3.5, 306, -3.5, "grass", { zOffset: -3.8 }),
      // Final collapsing dash to the gold gate
      ...tileBridge(306, -3.5, 4, 4.0, "collapse", { delay: 0.5, zOffset: -3.8, tilePrefix: "collapse_cup" }),
      seg(322, -3.5, 332, -3.5, "finish", { zOffset: -3.8 }),
      // Longer-levels extension: straight + rolling hill
      seg(332, -3.5, 338, -3.5, "finish", { zOffset: -3.8 }),
      ...hill(338, -3.5, 18, 2.2, 8, "finish", { zOffset: -3.8 }),
      seg(356, -3.5, 364, -3.5, "finish", { zOffset: -3.8 }),
      seg(364, -3.5, 386, -3.5, "finish", { zOffset: -3.8 }),
    ],
    seesaws: [
      { id: "ss_cup", x: 64, y: 0.1, length: 18.0, maxAngle: 0.34, stiffness: 1.7 },
    ],
    obstacles: [
      { type: "log", x: 93, y: 0.35, r: 0.35 },
      { type: "log", x: 149, y: 0.35, r: 0.35 },
      { type: "log", x: 221, y: -3.14, r: 0.36 },
      { type: "log", x: 285, y: -3.15, r: 0.35 },
      { type: "crate", x: 106, y: 0.55, size: 1.05 },
      { type: "crate", x: 107.1, y: 0.55, size: 1.05 },
      { type: "crate", x: 106.5, y: 1.65, size: 1.05 },
      { type: "log", x: 274, y: -3.15, r: 0.36 },
    ],
    loops: [
      { id: "loop_cup", entryX: 120, entryY: 0, radius: 9.5, zShift: -3.8, minSpeed: 11.5 },
    ],
    spirals: [],
  },
];
