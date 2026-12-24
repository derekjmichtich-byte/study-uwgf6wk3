// Voxel Drive Chaos — Truck Specs & 17 Handcrafted Levels (extended ~1.6x–2x for longer drives)
// All coordinates in world units (1 unit ≈ 1 meter). Track runs primarily along +X, Y is up, Z is depth.

export const TRUCKS = [
  {
    id: "hauler6x6",
    name: "6x6 Flatbed Hauler",
    badge: "CLASSIC · 6x6",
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
    armorMult: 1.05,
    boostRegenMult: 1.0,
    boostForceMult: 1.0,
    stats: { speed: 6, torque: 7, armor: 7, boost: 6 },
  },
  {
    id: "bigfoot",
    name: "Bigfoot Monster",
    badge: "MONSTER · 4x4",
    desc: "Oversized mega-tires, lifted red/blue voxel cab & huge spring travel for giant jumps.",
    cabColor: 0xdc2626,
    stripeColor: 0x2563eb,
    bedColor: 0xb91c1c,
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
    armorMult: 1.1,
    boostRegenMult: 1.0,
    boostForceMult: 1.05,
    stats: { speed: 7, torque: 8, armor: 8, boost: 7 },
  },
  {
    id: "crawler",
    name: "Stunt Crawler",
    badge: "AGILE · FLIPS",
    desc: "Compact yellow/cyan stunt 4x4 tuned for lightning-fast backflips & precision balance.",
    cabColor: 0xf59e0b,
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
    armorMult: 0.92,
    boostRegenMult: 1.1,
    boostForceMult: 1.05,
    stats: { speed: 8, torque: 7, armor: 5, boost: 8 },
  },
  {
    id: "duneRipper",
    name: "Dune Ripper",
    badge: "NEW · BAJA BUGGY",
    desc: "Desert trophy baja buggy with matte sand/orange cage, exposed coilovers & roof LED bar.",
    cabColor: 0xea7a28,
    stripeColor: 0xd6b07c,
    bedColor: 0x262930,
    accentColor: 0xffb703,
    wheelCount: 4,
    axles: [-1.36, 1.38],
    wheelRadius: 0.72,
    wheelWidth: 0.62,
    chassisW: 3.25,
    chassisH: 0.64,
    chassisD: 1.72,
    suspRest: 0.74,
    suspStiff: 54,
    suspDamp: 8.0,
    engineForce: 34,
    maxSpeed: 31.5,
    airTorque: 7.8,
    mass: 0.92,
    armorMult: 0.96,
    boostRegenMult: 1.15,
    boostForceMult: 1.12,
    stats: { speed: 8, torque: 8, armor: 6, boost: 8 },
  },
  {
    id: "apexRally",
    name: "Apex Rally",
    badge: "NEW · SUPERCAR",
    desc: "Widebody carbon-and-crimson rally supercar with GT wing, cyan underglow & blistering speed.",
    cabColor: 0x9f1239,
    stripeColor: 0x1e293b,
    bedColor: 0x111827,
    accentColor: 0x38bdf8,
    wheelCount: 4,
    axles: [-1.28, 1.28],
    wheelRadius: 0.56,
    wheelWidth: 0.58,
    chassisW: 3.45,
    chassisH: 0.54,
    chassisD: 1.78,
    suspRest: 0.46,
    suspStiff: 72,
    suspDamp: 10.6,
    engineForce: 37,
    maxSpeed: 34.5,
    airTorque: 7.2,
    mass: 0.95,
    armorMult: 0.90,
    boostRegenMult: 1.1,
    boostForceMult: 1.22,
    stats: { speed: 10, torque: 8, armor: 5, boost: 9 },
  },
  {
    id: "ironTank",
    name: "Iron Tank",
    badge: "NEW · ARMORED",
    desc: "Heavy olive-and-gunmetal armored tracked crawler with twin rear thrusters & max armor.",
    cabColor: 0x4b5338,
    stripeColor: 0x374151,
    bedColor: 0x2f3624,
    accentColor: 0xf97316,
    wheelCount: 6,
    axles: [-1.42, 0.0, 1.42],
    wheelRadius: 0.58,
    wheelWidth: 0.68,
    chassisW: 3.75,
    chassisH: 0.84,
    chassisD: 1.92,
    suspRest: 0.50,
    suspStiff: 74,
    suspDamp: 11.2,
    engineForce: 36,
    maxSpeed: 27.5,
    airTorque: 5.2,
    mass: 1.28,
    armorMult: 1.45,
    boostRegenMult: 0.95,
    boostForceMult: 1.15,
    stats: { speed: 6, torque: 10, armor: 10, boost: 7 },
  },
  {
    id: "voltWedge",
    name: "Volt Wedge",
    badge: "NEW · ELECTRIC",
    desc: "Brushed-stainless electric off-road wedge with full-width cyan LED bar & rapid boost recharge.",
    cabColor: 0xcbd5e1,
    stripeColor: 0x1e293b,
    bedColor: 0x94a3b8,
    accentColor: 0x22d3ee,
    wheelCount: 4,
    axles: [-1.34, 1.34],
    wheelRadius: 0.68,
    wheelWidth: 0.62,
    chassisW: 3.6,
    chassisH: 0.72,
    chassisD: 1.82,
    suspRest: 0.62,
    suspStiff: 64,
    suspDamp: 9.6,
    engineForce: 36,
    maxSpeed: 32.5,
    airTorque: 6.8,
    mass: 1.05,
    armorMult: 1.18,
    boostRegenMult: 1.45,
    boostForceMult: 1.14,
    stats: { speed: 9, torque: 9, armor: 8, boost: 10 },
  },
  {
    id: "nitroRig",
    name: "Nitro Rig",
    badge: "NEW · HEAVY SEMI",
    desc: "Chrome-and-flame heavy semi-truck cab with twin vertical exhaust stacks & unstoppable boost.",
    cabColor: 0x7f1d1d,
    stripeColor: 0xf97316,
    bedColor: 0x1f2937,
    accentColor: 0xe2e8f0,
    wheelCount: 6,
    axles: [-1.52, -0.25, 1.42],
    wheelRadius: 0.70,
    wheelWidth: 0.64,
    chassisW: 3.95,
    chassisH: 0.86,
    chassisD: 1.85,
    suspRest: 0.62,
    suspStiff: 66,
    suspDamp: 10.2,
    engineForce: 38,
    maxSpeed: 32.0,
    airTorque: 5.6,
    mass: 1.24,
    armorMult: 1.32,
    boostRegenMult: 1.08,
    boostForceMult: 1.28,
    stats: { speed: 9, torque: 10, armor: 9, boost: 10 },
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
let _tileBridgeSeq = 0;
function tileBridge(xStart, y, count, tileW, type = "fragile", extra = {}) {
  const prefix = extra.tilePrefix || `${type}_${++_tileBridgeSeq}`;
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(
      seg(xStart + i * tileW, y, xStart + (i + 1) * tileW - 0.1, y, type, {
        tileId: `${prefix}_${i}`,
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
      { type: "log", x: 86, y: 0.36, r: 0.36 },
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
      // Longer-levels extension: straight + rolling hill
      seg(131, 0, 137, 0, "grass"),
      ...hill(137, 0, 18, 2.2, 8, "grass"),
      seg(155, 0, 163, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(163, 0, 187, 0, "grass"),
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
      // Timed 3-log rhythm section (14m spacing matches sweet-spot ~55-65 km/h hop arc + settle)
      { type: "log", x: 50, y: 0.38, r: 0.38 },
      { type: "log", x: 64, y: 0.38, r: 0.38 },
      { type: "log", x: 78, y: 0.38, r: 0.38 },
      { type: "crate", x: 92, y: 0.55, size: 1.05 },
      { type: "crate", x: 93.1, y: 0.55, size: 1.05 },
      { type: "crate", x: 92.5, y: 1.65, size: 1.05 },
      { type: "hurdle", x: 119, y: 0, w: 1.8, h: 0.85 },
      { type: "crate", x: 138, y: 0.55, size: 1.05 },
      { type: "crate", x: 139.1, y: 0.55, size: 1.05 },
      { type: "crate", x: 138.5, y: 1.65, size: 1.05 },
      // Timed 2-log rhythm pair (14m spacing) with clean 16m landing before kicker
      { type: "log", x: 154, y: 0.40, r: 0.40 },
      { type: "log", x: 168, y: 0.40, r: 0.40 },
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
      { type: "log", x: 96, y: 0.36, r: 0.36 },
      // Timed 2-log rhythm pair on post-seesaw ridge (14m spacing)
      { type: "log", x: 158, y: 1.36, r: 0.36 },
      { type: "log", x: 172, y: 1.36, r: 0.36 },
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
      ...tileBridge(58, 0, 10, 4.0, "collapse", { delay: 0.42, tilePrefix: "collapse_1" }),
      seg(98, 0, 104, 0, "grass"),
      // Longer-levels extension: extra straight
      seg(104, 0, 126, 0, "grass"),
      seg(126, 0, 144, 0, "grass"),
      // Collapsing bridge 2: 198 -> 226 (7 tiles of 4m, drops 0.36s after touch)
      ...tileBridge(144, 0, 7, 4.0, "collapse", { delay: 0.36, tilePrefix: "collapse_2" }),
      seg(172, 0, 186, 0, "finish"),
      // Longer-levels extension: straight + rolling hill
      seg(186, 0, 192, 0, "finish"),
      ...hill(192, 0, 18, 2.2, 8, "finish"),
      seg(210, 0, 218, 0, "finish"),
      seg(218, 0, 242, 0, "finish"),
    ],
    seesaws: [],
    obstacles: [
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
      { type: "log", x: 49, y: 0.36, r: 0.36 },
      { type: "boulder", x: 112, y: 1.2, r: 0.85, vx: -2.0 },
      { type: "crate", x: 120, y: 0.55, size: 1.05 },
      { type: "crate", x: 121.1, y: 0.55, size: 1.05 },
      // Timed 2-log rhythm pair (14m spacing) leading into boulder & crates
      { type: "log", x: 158, y: 0.36, r: 0.36 },
      { type: "log", x: 172, y: 0.36, r: 0.36 },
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
      { type: "log", x: 26, y: 0.36, r: 0.36 },
      { type: "crate", x: 98, y: 6.15, size: 1.05 },
      { type: "crate", x: 99.1, y: 6.15, size: 1.05 },
      { type: "log", x: 200, y: 3.96, r: 0.36, zOffset: -3.8 },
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
      { type: "crate", x: 106, y: 0.55, size: 1.05 },
      { type: "crate", x: 107.1, y: 0.55, size: 1.05 },
      { type: "crate", x: 106.5, y: 1.65, size: 1.05 },
      // Timed 2-log rhythm pair (14m spacing) on lower straight
      { type: "log", x: 274, y: -3.14, r: 0.36, zOffset: -3.8 },
      { type: "log", x: 288, y: -3.14, r: 0.36, zOffset: -3.8 },
    ],
    loops: [
      { id: "loop_cup", entryX: 120, entryY: 0, radius: 9.5, zShift: -3.8, minSpeed: 11.5 },
    ],
    spirals: [],
  },

  // 18 · Boulder Pass (NEW in v1.4 — introduces Swinging Chained Boulders!)
  {
    id: 18,
    num: "18",
    name: "Boulder Pass",
    tag: "Swinging Boulders",
    difficulty: "Medium",
    tip: "Watch the moving road shadow — zip underneath as the chained boulder swings high!",
    objective: "Time the swinging chained boulders and reach the finish intact",
    objectiveShort: "Time the swinging boulders",
    objectiveType: "finish",
    parTime: 30.0,
    startX: 4,
    startY: 2.2,
    finishX: 256,
    killY: -14,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 32, 0, "grass"),
      ...hill(32, 0, 18, 2.0, 8, "grass"),
      seg(50, 0, 108, 0, "grass"),
      ...kicker(108, 0, 10, 2.8, 5, "ramp"),
      // Gap 118 -> 124
      seg(124, 0, 182, 0, "grass"),
      ...hill(182, 0, 18, 2.2, 8, "grass"),
      seg(200, 0, 236, 0, "grass"),
      seg(236, 0, 272, 0, "finish"),
    ],
    seesaws: [],
    platforms: [],
    obstacles: [
      { type: "pendulum", x: 76, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.35, amplitude: 1.06, period: 3.1, phase: 0.0 },
      { type: "pendulum", x: 152, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.4, amplitude: 1.08, period: 2.85, phase: 1.4 },
      { type: "pendulum", x: 218, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.7, phase: 2.5 },
    ],
    loops: [],
    spirals: [],
  },

  // 19 · Twin Pendulums (NEW in v1.4 — out-of-phase boulder pairs + ramps)
  {
    id: 19,
    num: "19",
    name: "Twin Pendulums",
    tag: "Dual Swings",
    difficulty: "Medium",
    tip: "Modulate your throttle between paired boulders — they swing out of phase!",
    objective: "Thread the twin out-of-phase swinging boulders without getting smashed",
    objectiveShort: "Thread the twin boulders",
    objectiveType: "finish",
    parTime: 33.0,
    startX: 4,
    startY: 2.2,
    finishX: 278,
    killY: -15,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 44, 0, "grass"),
      ...hill(44, 0, 16, 1.8, 6, "grass"),
      seg(60, 0, 118, 0, "grass"),
      ...kicker(118, 0, 10, 3.0, 5, "ramp"),
      // Gap 128 -> 135
      seg(135, 0, 196, 0, "grass"),
      ...kicker(196, 0, 9, 2.4, 4, "ramp"),
      seg(209, 0, 256, 0, "grass"),
      seg(256, 0, 294, 0, "finish"),
    ],
    seesaws: [],
    platforms: [],
    obstacles: [
      { type: "pendulum", x: 78, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.4, amplitude: 1.06, period: 2.8, phase: 0.0 },
      { type: "pendulum", x: 96, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.4, amplitude: 1.06, period: 2.8, phase: Math.PI },
      { type: "pendulum", x: 164, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.55, phase: 0.8 },
      { type: "pendulum", x: 226, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.5, phase: 0.4 },
      { type: "pendulum", x: 244, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.5, phase: 0.4 + Math.PI },
    ],
    loops: [],
    spirals: [],
  },

  // 20 · Crusher Alley (NEW in v1.4 — introduces Hydraulic Crushers + Collapsing Tiles)
  {
    id: 20,
    num: "20",
    name: "Crusher Alley",
    tag: "Crushers & Tiles",
    difficulty: "Hard",
    tip: "Wait for the hydraulic press to slam and start rising, then floor it across the collapsing tiles!",
    objective: "Beat the hydraulic crushers and collapsing bridges to the finish",
    objectiveShort: "Survive Crusher Alley",
    objectiveType: "finish",
    parTime: 34.0,
    startX: 4,
    startY: 2.2,
    finishX: 286,
    killY: -16,
    gateColor: 0xf97316,
    segments: [
      seg(-8, 0, 56, 0, "grass"),
      ...tileBridge(56, 0, 5, 4.0, "collapse", { delay: 0.55, tilePrefix: "l20_col1" }),
      seg(76, 0, 140, 0, "grass"),
      ...kicker(140, 0, 10, 2.8, 5, "ramp"),
      // Gap 150 -> 156
      seg(156, 0, 198, 0, "grass"),
      ...tileBridge(198, 0, 6, 4.0, "collapse", { delay: 0.50, tilePrefix: "l20_col2" }),
      seg(222, 0, 264, 0, "grass"),
      seg(264, 0, 302, 0, "finish"),
    ],
    seesaws: [],
    platforms: [],
    obstacles: [
      { type: "crusher", x: 42, roadY: 0, width: 3.4, height: 1.9, stroke: 4.5, period: 3.1, phase: 0.0 },
      { type: "crusher", x: 96, roadY: 0, width: 3.4, height: 1.9, stroke: 4.5, period: 2.85, phase: 1.2 },
      { type: "crusher", x: 118, roadY: 0, width: 3.4, height: 1.9, stroke: 4.5, period: 2.85, phase: 2.7 },
      { type: "crusher", x: 180, roadY: 0, width: 3.5, height: 1.9, stroke: 4.6, period: 2.7, phase: 0.6 },
      { type: "crusher", x: 244, roadY: 0, width: 3.6, height: 1.9, stroke: 4.6, period: 2.55, phase: 1.8 },
    ],
    loops: [],
    spirals: [],
  },

  // 21 · Sky Shuttle (NEW in v1.4 — introduces Moving Shuttle Platforms across deep chasms)
  {
    id: 21,
    num: "21",
    name: "Sky Shuttle",
    tag: "Moving Shuttles",
    difficulty: "Hard",
    tip: "Board the cyan shuttle smoothly, hold Brake while riding, then accelerate off onto the far deck!",
    objective: "Ride the moving sky shuttles across the chasms to the finish",
    objectiveShort: "Ride the sky shuttles",
    objectiveType: "finish",
    parTime: 38.0,
    startX: 4,
    startY: 2.2,
    finishX: 292,
    killY: -18,
    gateColor: 0x38bdf8,
    segments: [
      seg(-8, 0, 46, 0, "grass"),
      seg(84, 0, 126, 0, "grass"),
      ...hill(126, 0, 16, 2.2, 6, "grass"),
      seg(142, 0, 154, 0, "grass"),
      seg(196, 4.5, 224, 4.5, "grass"),
      seg(262, 4.5, 308, 4.5, "finish"),
    ],
    seesaws: [],
    platforms: [
      { id: "shuttle_21_1", x1: 52, y1: 0, x2: 78, y2: 0, width: 11.5, period: 5.8, phase: 0.0 },
      { id: "shuttle_21_2", x1: 160, y1: 0, x2: 190, y2: 4.5, width: 11.5, period: 6.4, phase: 1.5 },
      { id: "shuttle_21_3", x1: 230, y1: 4.5, x2: 256, y2: 4.5, width: 11.0, period: 5.4, phase: 0.8 },
    ],
    obstacles: [
      { type: "pendulum", x: 108, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.4, amplitude: 1.08, period: 2.8, phase: 0.4 },
      { type: "crusher", x: 210, roadY: 4.5, width: 3.4, height: 1.9, stroke: 4.5, period: 2.8, phase: 0.9 },
    ],
    loops: [],
    spirals: [],
  },

  // 22 · Wrecking Rhythm (NEW in v1.4 — Swinging Boulders + Timed Sweet-Spot Logs)
  {
    id: 22,
    num: "22",
    name: "Wrecking Rhythm",
    tag: "Boulders & Logs",
    difficulty: "Hard",
    tip: "Hit logs at 40–77 km/h for clean hops — too fast rips your rig apart, and watch the swinging boulders!",
    objective: "Chain clean log hops between swinging boulders to reach the finish",
    objectiveShort: "Logs + swinging boulders",
    objectiveType: "finish",
    parTime: 35.0,
    startX: 4,
    startY: 2.2,
    finishX: 296,
    killY: -15,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 110, 0, "grass"),
      ...kicker(110, 0, 10, 3.0, 5, "ramp"),
      seg(127, 0, 214, 0, "grass"),
      ...hill(214, 0, 18, 2.4, 8, "grass"),
      seg(232, 0, 274, 0, "grass"),
      seg(274, 0, 312, 0, "finish"),
    ],
    seesaws: [],
    platforms: [],
    obstacles: [
      { type: "log", x: 38, y: 0.36, r: 0.36 },
      { type: "log", x: 54, y: 0.36, r: 0.36 },
      { type: "pendulum", x: 84, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.65, phase: 0.2 },
      { type: "pendulum", x: 148, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.55, phase: 1.4 },
      { type: "log", x: 170, y: 0.36, r: 0.36 },
      { type: "log", x: 185, y: 0.36, r: 0.36 },
      { type: "log", x: 200, y: 0.36, r: 0.36 },
      { type: "pendulum", x: 248, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.5, amplitude: 1.08, period: 2.45, phase: 0.0 },
      { type: "pendulum", x: 266, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.5, amplitude: 1.08, period: 2.45, phase: Math.PI },
    ],
    loops: [],
    spirals: [],
  },

  // 23 · Piston Canyon (NEW in v1.4 — Fast Crushers + Spring Launch Pads + Seesaw)
  {
    id: 23,
    num: "23",
    name: "Piston Canyon",
    tag: "Crushers & Springs",
    difficulty: "Extreme",
    tip: "Hit the glowing spring launch pads for massive chasm clears, then balance the seesaw between crushers!",
    objective: "Clear Piston Canyon crushers, spring launches, and seesaw bridge",
    objectiveShort: "Conquer Piston Canyon",
    objectiveType: "finish",
    parTime: 36.0,
    startX: 4,
    startY: 2.2,
    finishX: 308,
    killY: -18,
    gateColor: 0xf97316,
    segments: [
      seg(-8, 0, 74, 0, "grass"),
      seg(92, 0, 140, 0, "grass"),
      seg(160, 0, 214, 0, "grass"),
      seg(234, 1.5, 286, 1.5, "grass"),
      seg(286, 1.5, 324, 1.5, "finish"),
    ],
    seesaws: [
      { id: "ss_23", x: 150, y: 0.1, length: 18.0, maxAngle: 0.34, stiffness: 1.8 },
    ],
    platforms: [],
    obstacles: [
      { type: "crusher", x: 36, roadY: 0, width: 3.4, height: 1.9, stroke: 4.5, period: 2.6, phase: 0.0 },
      { type: "crusher", x: 54, roadY: 0, width: 3.4, height: 1.9, stroke: 4.5, period: 2.6, phase: 1.3 },
      { type: "launchPad", x: 70, y: 0, width: 4.2, boostVy: 13.5, boostVx: 4.5 },
      { type: "crusher", x: 116, roadY: 0, width: 3.5, height: 1.9, stroke: 4.5, period: 2.5, phase: 0.7 },
      { type: "pendulum", x: 182, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.5, phase: 0.5 },
      { type: "launchPad", x: 210, y: 0, width: 4.2, boostVy: 14.5, boostVx: 5.0 },
      { type: "crusher", x: 254, roadY: 1.5, width: 3.5, height: 1.9, stroke: 4.5, period: 2.4, phase: 0.0 },
      { type: "crusher", x: 272, roadY: 1.5, width: 3.5, height: 1.9, stroke: 4.5, period: 2.4, phase: 1.2 },
    ],
    loops: [],
    spirals: [],
  },

  // 24 · Pendulum Spiral (NEW in v1.4 — 3D Corkscrew Spiral + Elevated Triple Staggered Boulders)
  {
    id: 24,
    num: "24",
    name: "Pendulum Spiral",
    tag: "Spiral & Triple Swings",
    difficulty: "Extreme",
    tip: "Climb the 3D corkscrew spiral, then thread the triple staggered sky boulders at y=10!",
    objective: "Climb the 3D spiral and survive the triple sky pendulums",
    objectiveShort: "Spiral + triple pendulums",
    objectiveType: "spiral",
    parTime: 39.0,
    startX: 4,
    startY: 2.2,
    finishX: 318,
    killY: -18,
    gateColor: 0xa855f7,
    segments: [
      seg(-8, 0, 52, 0, "grass"),
      ...tileBridge(52, 0, 4, 4.0, "fragile", { delay: 0.55, tilePrefix: "l24_frag1" }),
      seg(68, 0, 108, 0, "grass"),
      seg(108, 10.0, 206, 10.0, "grass"),
      ...kicker(206, 10.0, 10, 3.0, 5, "ramp"),
      seg(226, 6.0, 294, 6.0, "grass"),
      seg(294, 6.0, 334, 6.0, "finish"),
    ],
    seesaws: [],
    platforms: [],
    obstacles: [
      { type: "pendulum", x: 34, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.4, amplitude: 1.06, period: 2.6, phase: 0.0 },
      { type: "crusher", x: 86, roadY: 0, width: 3.4, height: 1.9, stroke: 4.5, period: 2.6, phase: 1.1 },
      { type: "pendulum", x: 144, roadY: 10, pivotY: 19.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.5, phase: 0.0 },
      { type: "pendulum", x: 164, roadY: 10, pivotY: 19.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.5, phase: 1.05 },
      { type: "pendulum", x: 184, roadY: 10, pivotY: 19.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.5, phase: 2.1 },
      { type: "pendulum", x: 256, roadY: 6, pivotY: 15.2, length: 7.4, radius: 1.5, amplitude: 1.08, period: 2.35, phase: 0.4 },
      { type: "crusher", x: 278, roadY: 6, width: 3.5, height: 1.9, stroke: 4.5, period: 2.35, phase: 1.5 },
    ],
    loops: [],
    spirals: [
      { id: "spiral_24", entryX: 108, entryY: 0, entryZ: 0, radius: 11.5, heightGain: 10.0, turns: 1.0 },
    ],
  },

  // 25 · Iron Factory (NEW in v1.4 — Moving Shuttles + Hydraulic Crushers + Collapsing Bridges)
  {
    id: 25,
    num: "25",
    name: "Iron Factory",
    tag: "Factory Gauntlet",
    difficulty: "Extreme",
    tip: "Time the factory crushers right off each shuttle landing and never pause on collapsing bridges!",
    objective: "Survive the Iron Factory shuttles, crushers, and collapsing decks",
    objectiveShort: "Survive Iron Factory",
    objectiveType: "finish",
    parTime: 42.0,
    startX: 4,
    startY: 2.2,
    finishX: 326,
    killY: -18,
    gateColor: 0xf97316,
    segments: [
      seg(-8, 0, 56, 0, "grass"),
      ...tileBridge(56, 0, 5, 4.0, "collapse", { delay: 0.48, tilePrefix: "l25_col1" }),
      seg(76, 0, 102, 0, "grass"),
      seg(140, 0, 198, 0, "grass"),
      seg(238, 4.0, 266, 4.0, "grass"),
      ...tileBridge(266, 4.0, 5, 4.0, "collapse", { delay: 0.46, tilePrefix: "l25_col2" }),
      seg(286, 4.0, 308, 4.0, "grass"),
      seg(308, 4.0, 342, 4.0, "finish"),
    ],
    seesaws: [],
    platforms: [
      { id: "shuttle_25_1", x1: 108, y1: 0, x2: 134, y2: 0, width: 11.0, period: 5.2, phase: 0.0 },
      { id: "shuttle_25_2", x1: 204, y1: 0, x2: 232, y2: 4.0, width: 11.0, period: 5.6, phase: 1.2 },
    ],
    obstacles: [
      { type: "crusher", x: 38, roadY: 0, width: 3.5, height: 1.9, stroke: 4.5, period: 2.5, phase: 0.0 },
      { type: "crusher", x: 88, roadY: 0, width: 3.5, height: 1.9, stroke: 4.5, period: 2.4, phase: 1.1 },
      { type: "crusher", x: 158, roadY: 0, width: 3.5, height: 1.9, stroke: 4.5, period: 2.35, phase: 0.4 },
      { type: "pendulum", x: 178, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.4, phase: 1.5 },
      { type: "crusher", x: 252, roadY: 4.0, width: 3.5, height: 1.9, stroke: 4.5, period: 2.35, phase: 0.8 },
      { type: "pendulum", x: 296, roadY: 4.0, pivotY: 13.2, length: 7.4, radius: 1.5, amplitude: 1.08, period: 2.3, phase: 0.2 },
    ],
    loops: [],
    spirals: [],
  },

  // 26 · Chaos Express (NEW in v1.4 — High-Speed Boost Runs, Boulders, Crushers, Spring Pads & Logs)
  {
    id: 26,
    num: "26",
    name: "Chaos Express",
    tag: "High-Speed Chaos",
    difficulty: "Master",
    tip: "Use Turbo Boost to blast through open crusher windows, then ease to ~60 km/h for the log wave!",
    objective: "Thread the high-speed obstacle gauntlet and cross the finish intact",
    objectiveShort: "Survive Chaos Express",
    objectiveType: "finish",
    parTime: 38.0,
    startX: 4,
    startY: 2.2,
    finishX: 342,
    killY: -18,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 96, 0, "grass"),
      seg(116, 0, 194, 0, "grass"),
      ...kicker(194, 0, 11, 3.6, 5, "ramp"),
      seg(215, 0, 266, 0, "grass"),
      ...tileBridge(266, 0, 5, 4.0, "collapse", { delay: 0.45, tilePrefix: "l26_col1" }),
      seg(286, 0, 322, 0, "grass"),
      seg(322, 0, 358, 0, "finish"),
    ],
    seesaws: [],
    platforms: [],
    obstacles: [
      { type: "pendulum", x: 40, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.35, phase: 0.0 },
      { type: "crusher", x: 64, roadY: 0, width: 3.5, height: 1.9, stroke: 4.5, period: 2.3, phase: 1.1 },
      { type: "launchPad", x: 92, y: 0, width: 4.2, boostVy: 14.2, boostVx: 5.0 },
      { type: "log", x: 136, y: 0.36, r: 0.36 },
      { type: "log", x: 151, y: 0.36, r: 0.36 },
      { type: "pendulum", x: 174, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.5, amplitude: 1.08, period: 2.25, phase: 0.7 },
      { type: "crusher", x: 234, roadY: 0, width: 3.5, height: 1.9, stroke: 4.5, period: 2.25, phase: 0.3 },
      { type: "pendulum", x: 252, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.5, amplitude: 1.08, period: 2.25, phase: 1.9 },
      { type: "crusher", x: 300, roadY: 0, width: 3.6, height: 1.9, stroke: 4.5, period: 2.2, phase: 0.9 },
      { type: "pendulum", x: 314, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.5, amplitude: 1.08, period: 2.2, phase: 2.5 },
    ],
    loops: [],
    spirals: [],
  },

  // 27 · The Grand Gauntlet (NEW in v1.4 — Ultimate Finale combining EVERY mechanic!)
  {
    id: 27,
    num: "27",
    name: "The Grand Gauntlet",
    tag: "Ultimate Finale",
    difficulty: "Master",
    tip: "Every hazard in the game: boulders, crushers, shuttle, logs, seesaw, collapsing deck & a mega launch to the gold gate!",
    objective: "Conquer every hazard in The Grand Gauntlet and cross the gold gate!",
    objectiveShort: "Conquer The Grand Gauntlet",
    objectiveType: "finish",
    parTime: 52.0,
    startX: 4,
    startY: 2.2,
    finishX: 386,
    killY: -20,
    gateColor: 0xffd23f,
    segments: [
      seg(-8, 0, 74, 0, "grass"),
      seg(94, 0, 146, 0, "grass"),
      seg(184, 0, 250, 0, "grass"),
      ...tileBridge(250, 0, 5, 4.0, "collapse", { delay: 0.46, tilePrefix: "l27_col1" }),
      seg(270, 0, 326, 0, "grass"),
      seg(346, 1.0, 368, 1.0, "finish"),
      ...hill(368, 1.0, 16, 2.0, 6, "finish"),
      seg(384, 1.0, 404, 1.0, "finish"),
    ],
    seesaws: [
      { id: "ss_27", x: 84, y: 0.1, length: 18.0, maxAngle: 0.34, stiffness: 1.75 },
    ],
    platforms: [
      { id: "shuttle_27_1", x1: 152, y1: 0, x2: 178, y2: 0, width: 11.2, period: 5.2, phase: 0.0 },
    ],
    obstacles: [
      { type: "pendulum", x: 38, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.45, amplitude: 1.08, period: 2.4, phase: 0.0 },
      { type: "crusher", x: 58, roadY: 0, width: 3.5, height: 1.9, stroke: 4.5, period: 2.4, phase: 1.1 },
      { type: "log", x: 112, y: 0.36, r: 0.36 },
      { type: "log", x: 127, y: 0.36, r: 0.36 },
      { type: "pendulum", x: 204, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.5, amplitude: 1.08, period: 2.3, phase: 0.2 },
      { type: "pendulum", x: 222, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.5, amplitude: 1.08, period: 2.3, phase: 0.2 + Math.PI },
      { type: "crusher", x: 238, roadY: 0, width: 3.5, height: 1.9, stroke: 4.5, period: 2.3, phase: 0.8 },
      { type: "crusher", x: 286, roadY: 0, width: 3.5, height: 1.9, stroke: 4.5, period: 2.25, phase: 0.4 },
      { type: "pendulum", x: 304, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.5, amplitude: 1.08, period: 2.25, phase: 1.6 },
      { type: "launchPad", x: 322, y: 0, width: 4.4, boostVy: 14.5, boostVx: 5.5 },
    ],
    loops: [],
    spirals: [],
  },
];

// Pre-Level Overview helper: derives difficulty, length, hazards & tactical tip for any level (1..27)
export function getLevelOverview(level) {
  const id = level.id;
  const difficulty = level.difficulty || (id <= 4 ? "Easy" : id <= 10 ? "Medium" : id <= 15 ? "Hard" : id <= 17 ? "Extreme" : "Master");
  const lengthM = Math.max(80, Math.round(level.finishX - level.startX));
  const hazards = [];
  const obs = level.obstacles || [];
  const plats = level.platforms || [];
  const segs = level.segments || [];
  const count = (type) => obs.filter((o) => o.type === type).length;
  const pendCount = count("pendulum");
  const crushCount = count("crusher");
  const logCount = count("log");
  const launchCount = count("launchPad");
  const crateCount = count("crate");
  const collapseCount = segs.some((s) => s.type === "collapse" || s.type === "fragile") ? 1 : 0;
  const speedZoneCount = segs.some((s) => s.type === "speedZone") ? 1 : 0;
  if (pendCount) hazards.push({ icon: "🪨", label: pendCount + " Swinging Boulder" + (pendCount > 1 ? "s" : ""), type: "pendulum" });
  if (crushCount) hazards.push({ icon: "🔨", label: crushCount + " Hydraulic Crusher" + (crushCount > 1 ? "s" : ""), type: "crusher" });
  if (plats.length) hazards.push({ icon: "🚠", label: plats.length + " Moving Shuttle" + (plats.length > 1 ? "s" : ""), type: "platform" });
  if (launchCount) hazards.push({ icon: "🚀", label: launchCount + " Spring Launch" + (launchCount > 1 ? "es" : ""), type: "launchPad" });
  if (logCount) hazards.push({ icon: "🪵", label: logCount + " Speed Log" + (logCount > 1 ? "s" : ""), type: "log" });
  if (collapseCount) hazards.push({ icon: "🧱", label: "Collapsing Bridge", type: "collapse" });
  if ((level.seesaws || []).length) hazards.push({ icon: "⚖️", label: level.seesaws.length + " Seesaw" + (level.seesaws.length > 1 ? "s" : ""), type: "seesaw" });
  if ((level.loops || []).length) hazards.push({ icon: "🌀", label: "360° Loop", type: "loop" });
  if ((level.spirals || []).length) hazards.push({ icon: "🌪️", label: "3D Spiral", type: "spiral" });
  if (speedZoneCount) hazards.push({ icon: "⚠️", label: "Speed Zone", type: "speedZone" });
  if (crateCount) hazards.push({ icon: "📦", label: crateCount + " Crates", type: "crate" });
  let tip = level.tip;
  if (!tip) {
    if ((level.loops || []).length) tip = "Build strong speed (or tap Turbo Boost) before entering the 360° vertical loop!";
    else if ((level.spirals || []).length) tip = "Keep steady throttle through the 3D corkscrew spiral and watch your exit landing!";
    else if (collapseCount) tip = "Do not stop on crumbling tiles — keep smooth momentum across the bridge!";
    else if ((level.seesaws || []).length) tip = "Roll smoothly onto the seesaw and balance your weight as it tips forward!";
    else if (speedZoneCount) tip = "Feather the brake through the yellow speed zone so you stay under the limit!";
    else if (logCount) tip = "Hit logs at 40–77 km/h for clean hops — too slow stalls, too fast rips your truck apart!";
    else tip = "Hold Gas in midair to backflip, Brake to frontflip, and tap Boost for huge jumps!";
  }
  return { difficulty, lengthM, parTime: level.parTime, hazards, tip };
}
