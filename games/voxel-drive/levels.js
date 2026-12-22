// Voxel Drive Chaos — Truck Specs & 12 Handcrafted Levels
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
        tileId: `${type}_${i}`,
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
    parTime: 13.5,
    startX: 4,
    startY: 2.2,
    finishX: 118,
    killY: -12,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 22, 0, "grass"),
      ...hill(22, 0, 18, 2.6, 8, "grass"),
      seg(40, 0, 50, 0, "grass"),
      ...kicker(50, 0, 9, 2.6, 4, "ramp"),
      // small gap 59 -> 64
      seg(64, 0, 80, 0, "grass"),
      ...hill(80, 0, 16, 2.2, 6, "grass"),
      seg(96, 0, 134, 0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 72, y: 0.35, r: 0.35 },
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
    parTime: 15.0,
    startX: 4,
    startY: 2.2,
    finishX: 146,
    killY: -15,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 28, 0, "grass"),
      ...kicker(28, 0, 12, 3.8, 5, "ramp"),
      // Gap 1: 40 -> 52 (12m jump!)
      seg(52, -0.5, 62, 0, "grass"),
      seg(62, 0, 82, 0, "grass"),
      ...kicker(82, 0, 14, 4.8, 6, "ramp"),
      // Gap 2: 96 -> 112 (16m mega jump!)
      seg(112, -1.0, 124, 0, "grass"),
      seg(124, 0, 162, 0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "crate", x: 70, y: 0.6, size: 1.1 },
      { type: "crate", x: 71.2, y: 0.6, size: 1.1 },
      { type: "crate", x: 70.6, y: 1.7, size: 1.1 },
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
    parTime: 16.5,
    startX: 4,
    startY: 2.2,
    finishX: 132,
    killY: -12,
    gateColor: 0xa855f7,
    segments: [
      seg(-8, 0, 44, 0, "grass"),
      ...hill(44, 0, 14, 1.8, 6, "grass"),
      seg(58, 0, 90, 0, "grass"),
      ...kicker(90, 0, 8, 2.2, 4, "ramp"),
      seg(102, 0, 146, 0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "log", x: 20, y: 0.38, r: 0.38 },
      { type: "log", x: 23, y: 0.38, r: 0.38 },
      { type: "log", x: 26, y: 0.38, r: 0.38 },
      { type: "crate", x: 35, y: 0.55, size: 1.05 },
      { type: "crate", x: 36.1, y: 0.55, size: 1.05 },
      { type: "crate", x: 35.5, y: 1.65, size: 1.05 },
      { type: "hurdle", x: 65, y: 0, w: 1.8, h: 0.85 },
      { type: "crate", x: 75, y: 0.55, size: 1.05 },
      { type: "crate", x: 76.1, y: 0.55, size: 1.05 },
      { type: "crate", x: 75.5, y: 1.65, size: 1.05 },
      { type: "log", x: 84, y: 0.42, r: 0.42 },
      { type: "crate", x: 112, y: 0.55, size: 1.05 },
      { type: "crate", x: 113.1, y: 0.55, size: 1.05 },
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
    parTime: 18.0,
    startX: 4,
    startY: 2.2,
    finishX: 124,
    killY: -14,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 24, 0, "grass"),
      // Seesaw 1 spans x: 25..43 (center 34, len 18)
      seg(45, 0, 65, 0, "grass"),
      // Seesaw 2 spans x: 66..86 (center 76, len 20) slightly uphill exit
      seg(88, 1.0, 102, 1.0, "grass"),
      seg(102, 1.0, 138, 1.0, "finish"),
    ],
    seesaws: [
      { id: "ss1", x: 34.5, y: 0.1, length: 18.5, maxAngle: 0.34, stiffness: 1.8 },
      { id: "ss2", x: 76.5, y: 0.6, length: 20.0, maxAngle: 0.36, stiffness: 1.6 },
    ],
    obstacles: [
      { type: "log", x: 54, y: 0.34, r: 0.34 },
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
    parTime: 18.5,
    startX: 4,
    startY: 2.2,
    finishX: 126,
    killY: -14,
    gateColor: 0xf43f5e,
    segments: [
      seg(-8, 0, 24, 0, "grass"),
      // Red speed-control zone (24 -> 62) with gentle bumps
      seg(24, 0, 36, 0, "speedZone"),
      ...hill(36, 0, 12, 1.2, 6, "speedZone"),
      seg(48, 0, 62, 0, "speedZone"),
      // Fragile glass tiles (62 -> 90) — collapse if you stop too long or slam hard
      ...tileBridge(62, 0, 7, 4.0, "fragile", { delay: 0.68 }),
      // Precision drop pad
      seg(90, -1.8, 104, -1.8, "grass"),
      seg(104, -1.8, 140, -1.8, "finish"),
    ],
    seesaws: [],
    obstacles: [],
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
    parTime: 15.5,
    startX: 4,
    startY: 2.2,
    finishX: 136,
    killY: -18,
    gateColor: 0xec4899,
    segments: [
      seg(-8, 0, 32, 0, "grass"),
      // Big steep stunt kicker for clean backflip
      ...kicker(32, 0, 13, 6.2, 6, "ramp"),
      // Wide forgiving landing basin slightly lower for plenty of air time
      seg(54, -4.0, 66, -4.5, "grass"),
      seg(66, -4.5, 92, -4.5, "grass"),
      // Second mini kicker for bonus flip
      ...kicker(92, -4.5, 10, 4.2, 5, "ramp"),
      seg(108, -4.5, 150, -4.5, "finish"),
    ],
    seesaws: [],
    obstacles: [],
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
    parTime: 16.5,
    startX: 4,
    startY: 2.2,
    finishX: 136,
    killY: -14,
    gateColor: 0xd946ef,
    segments: [
      seg(-8, 0, 56, 0, "grass"),
      // Loop sits at entryX = 56, radius = 9.5, zShift = -3.8
      seg(56, 0, 86, 0, "grass", { zOffset: -3.8 }),
      ...kicker(86, 0, 9, 2.4, 4, "ramp", { zOffset: -3.8 }),
      seg(99, 0, 150, 0, "finish", { zOffset: -3.8 }),
    ],
    seesaws: [],
    obstacles: [],
    loops: [
      { id: "loop1", entryX: 56, entryY: 0, radius: 9.5, zShift: -3.8, minSpeed: 11.5 },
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
    parTime: 18.0,
    startX: 4,
    startY: 2.2,
    finishX: 122,
    killY: -14,
    gateColor: 0xff5fa2,
    segments: [
      seg(-8, 0, 22, 0, "grass"),
      ...stairs(22, 0, 10, 3.0, 0.72), // ends at x=52, y=7.2
      seg(52, 7.2, 66, 7.2, "grass"),
      // Gentle downhill ramp + second steeper stair section
      seg(66, 7.2, 78, 5.2, "grass"),
      ...stairs(78, 5.2, 8, 2.8, 0.78), // ends at x=100.4, y=11.44
      seg(100.4, 11.44, 136, 11.44, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "crate", x: 58, y: 7.75, size: 1.0 },
      { type: "crate", x: 59.1, y: 7.75, size: 1.0 },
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
    objective: "Land 1+ clean flip & beat par time (16s)",
    objectiveShort: "1+ Flip & under 16s",
    objectiveType: "flip_par",
    targetFlips: 1,
    parTime: 16.0,
    startX: 4,
    startY: 12.2,
    finishX: 146,
    killY: -22,
    gateColor: 0xf472b6,
    segments: [
      // Elevated cliff start
      seg(-8, 10, 22, 10, "grass"),
      seg(22, 10, 38, 5.0, "ramp"),
      ...kicker(38, 5.0, 10, 4.0, 5, "ramp"),
      // Huge drop gap 48 -> 66 onto lower mesa at y = -2
      seg(62, -2.0, 86, -2.0, "grass"),
      ...kicker(86, -2.0, 12, 5.5, 6, "ramp"),
      // Second huge drop gap 98 -> 114 onto canyon floor at y = -8
      seg(110, -8.0, 160, -8.0, "finish"),
    ],
    seesaws: [],
    obstacles: [],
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
    parTime: 19.0,
    startX: 4,
    startY: 2.2,
    finishX: 132,
    killY: -16,
    gateColor: 0x06b6d4,
    segments: [
      seg(-8, 0, 48, 0, "grass"),
      // Spiral entry at x=48, y=0, z=0 -> climbs 10m in a full 360° 3D helix around center (48, y, -11.5)
      // Exits at x=48, y=10, z=0 heading +X!
      seg(48, 10.0, 80, 10.0, "grass"),
      ...kicker(80, 10.0, 10, 3.0, 4, "ramp"),
      seg(95, 8.0, 146, 8.0, "finish"),
    ],
    seesaws: [],
    obstacles: [],
    loops: [],
    spirals: [
      {
        id: "spiral1",
        entryX: 48,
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
    parTime: 16.5,
    startX: 4,
    startY: 2.2,
    finishX: 142,
    killY: -16,
    gateColor: 0xf97316,
    segments: [
      seg(-8, 0, 26, 0, "grass"),
      // Collapsing bridge 1: 26 -> 66 (10 tiles of 4m, drops 0.42s after touch)
      ...tileBridge(26, 0, 10, 4.0, "collapse", { delay: 0.42 }),
      seg(66, 0, 90, 0, "grass"),
      // Collapsing bridge 2: 90 -> 118 (7 tiles of 4m, drops 0.36s after touch)
      ...tileBridge(90, 0, 7, 4.0, "collapse", { delay: 0.36 }),
      seg(118, 0, 156, 0, "finish"),
    ],
    seesaws: [],
    obstacles: [
      { type: "boulder", x: 84, y: 1.2, r: 0.85, vx: -2.2 },
      { type: "crate", x: 76, y: 0.55, size: 1.05 },
      { type: "crate", x: 77.1, y: 0.55, size: 1.05 },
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
    parTime: 24.0,
    startX: 4,
    startY: 2.2,
    finishX: 196,
    killY: -18,
    gateColor: 0xff4fa3,
    segments: [
      seg(-8, 0, 26, 0, "grass"),
      // Seesaw balance
      // Seesaw spans 27..45
      seg(47, 0, 82, 0, "grass"),
      // 360° loop at entryX = 82, radius = 9.5, zShift = -3.8
      seg(82, 0, 114, 0, "grass", { zOffset: -3.8 }),
      // Mega backflip kicker!
      ...kicker(114, 0, 13, 5.8, 6, "ramp", { zOffset: -3.8 }),
      // Forgiving landing deck
      seg(135, -3.5, 166, -3.5, "grass", { zOffset: -3.8 }),
      // Final sprint across fragile tiles to pink checkered gate
      ...tileBridge(166, -3.5, 4, 4.0, "fragile", { delay: 0.55, zOffset: -3.8 }),
      seg(182, -3.5, 212, -3.5, "finish", { zOffset: -3.8 }),
    ],
    seesaws: [
      { id: "ss_fin", x: 36, y: 0.1, length: 18.0, maxAngle: 0.34, stiffness: 1.7 },
    ],
    obstacles: [
      { type: "crate", x: 60, y: 0.55, size: 1.05 },
      { type: "crate", x: 61.1, y: 0.55, size: 1.05 },
      { type: "crate", x: 60.5, y: 1.65, size: 1.05 },
    ],
    loops: [
      { id: "loop_fin", entryX: 82, entryY: 0, radius: 9.5, zShift: -3.8, minSpeed: 11.5 },
    ],
    spirals: [],
  },
];
