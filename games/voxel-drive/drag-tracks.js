// Voxel Drive Chaos v2.2.0 — Drag Race tracks (deterministic) + CPU driver
import { VoxelPhysics, LOG_MIN_SPEED, LOG_MAX_SPEED } from "./physics.js";

const seg = (x1, y1, x2, y2, type = "grass", extra = {}) => ({ x1, y1, x2, y2, type, ...extra });
function hill(x, y, len, h, n = 8, type = "grass") {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    out.push(seg(x + len * t0, y + h * 0.5 * (1 - Math.cos(Math.PI * 2 * t0)), x + len * t1, y + h * 0.5 * (1 - Math.cos(Math.PI * 2 * t1)), type));
  }
  return out;
}
function kicker(x, y, len, h, n = 5) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    out.push(seg(x + len * t0, y + h * t0 * t0, x + len * t1, y + h * t1 * t1, "ramp"));
  }
  return out;
}
function flat(a, b, y = 0, type = "grass") {
  const out = [];
  for (let x = a; x < b - 0.01; x += 30) out.push(seg(x, y, Math.min(b, x + 30), y, type));
  return out;
}
function tiles(x, y, n, w, prefix, delay = 0.6) {
  return Array.from({ length: n }, (_, i) => seg(x + i * w, y, x + (i + 1) * w - 0.1, y, "collapse", { tileId: prefix + "_" + i, delay }));
}
const log = (x, y = 0) => ({ type: "log", x, y: y + 0.36, r: 0.36 });
const pend = (x, period, phase) => ({ type: "pendulum", x, roadY: 0, pivotY: 9.2, length: 7.4, radius: 1.3, amplitude: 0.6, period, phase });
const crush = (x, period, phase) => ({ type: "crusher", x, roadY: 0, width: 3.4, height: 1.9, stroke: 4.5, period, phase });
const crates = (x, y = 0) => [
  { type: "crate", x, y: y + 0.55, size: 1.05 },
  { type: "crate", x: x + 1.1, y: y + 0.55, size: 1.05 },
  { type: "crate", x: x + 0.5, y: y + 1.65, size: 1.05 },
];

function track(o) {
  return {
    objective: "Beat your rival to the finish line",
    objectiveShort: "Beat your rival",
    objectiveType: "finish",
    startX: 4, startY: 1.6, killY: -14, gateColor: 0xffd23f,
    seesaws: [], platforms: [], obstacles: [], loops: [], spirals: [],
    drag: true,
    ...o,
  };
}

export const DRAG_TRACKS = [
  track({
    id: "quarter", num: "D1", name: "Quarter Mile", tag: "Pure Straight", difficulty: "Easy", parTime: 16,
    tip: "Launch on green, not before! Burn Turbo Boost off the line and hold it through the finish.",
    finishX: 406, checkpoints: [4, 100, 200, 300],
    segments: [...flat(-14, 400), seg(400, 0, 440, 0, "finish")],
  }),
  track({
    id: "ramps", num: "D2", name: "Ramp Rush", tag: "Ramps & Jumps", difficulty: "Medium", parTime: 12,
    tip: "Carry speed into every kicker. Let go of Gas in the air to land flat.",
    finishX: 330, checkpoints: [4, 74, 146, 210, 280],
    segments: [
      ...flat(-14, 50), ...kicker(50, 0, 10, 2.2), ...flat(64, 120),
      ...kicker(120, 0, 11, 2.6), seg(136, -0.4, 144, 0), ...flat(144, 190),
      ...kicker(190, 0, 9, 2.0), ...flat(203, 250),
      ...kicker(250, 0, 12, 2.8), seg(267, -0.5, 276, 0), ...flat(276, 322), seg(322, 0, 360, 0, "finish"),
    ],
    obstacles: [...crates(100)],
  }),
  track({
    id: "seesaw", num: "D3", name: "Timber & Tilt", tag: "Seesaws & Logs", difficulty: "Medium", parTime: 16,
    tip: "Hit logs at 40–77 km/h and roll smoothly over both seesaws.",
    finishX: 300, checkpoints: [4, 30, 110, 170, 240],
    segments: [
      ...flat(-14, 80), ...flat(101, 200), ...flat(221, 292), seg(292, 0, 330, 0, "finish"),
    ],
    seesaws: [
      { id: "d3a", x: 90.5, y: 0.1, length: 18.5, maxAngle: 0.32, stiffness: 1.9 },
      { id: "d3b", x: 210.5, y: 0.1, length: 18.5, maxAngle: 0.32, stiffness: 1.9 },
    ],
    obstacles: [log(50), log(64), log(130), log(144), log(158), ...crates(185), log(262), log(276)],
  }),
  track({
    id: "chaos", num: "D4", name: "Chaos Sprint", tag: "Boulders & Crushers", difficulty: "Hard", parTime: 24,
    tip: "Time the swinging boulders and crushers. Wrecks cost time — a clean run wins.",
    finishX: 470, checkpoints: [4, 30, 75, 135, 180, 250, 295, 372, 418],
    segments: [
      ...flat(-14, 110), ...kicker(110, 0, 10, 2.2), ...flat(124, 220),
      ...tiles(220, 0, 5, 4, "d4t"), ...flat(240, 340),
      ...kicker(340, 0, 10, 2.0), ...flat(354, 462), seg(462, 0, 500, 0, "finish"),
    ],
    obstacles: [
      pend(60, 3.6, 0.0), crush(95, 3.6, 0.8), pend(165, 3.4, 1.6), crush(200, 3.4, 1.9),
      log(270), log(284), pend(320, 3.4, 0.6), crush(405, 3.4, 0.3), pend(440, 3.3, 2.2),
    ],
  }),
  track({
    id: "canyon", num: "D5", name: "Canyon Blitz", tag: "Hills & Launches", difficulty: "Hard", parTime: 15,
    tip: "Ride the rolling hills, then hit the spring launch at full speed.",
    finishX: 380, checkpoints: [4, 70, 140, 185, 225, 280, 335],
    segments: [
      ...flat(-14, 40), ...hill(40, 0, 24, 2.4), ...flat(64, 100),
      ...flat(106, 160), ...hill(160, 0, 18, 1.8), ...flat(178, 230),
      ...kicker(230, 0, 11, 2.6), seg(246, -0.5, 256, 0), ...flat(256, 262), ...flat(262, 372), seg(372, 0, 410, 0, "finish"),
    ],
    obstacles: [
      { type: "launchPad", x: 96, y: 0, width: 4.4, boostVy: 9.5, boostVx: 3 },
      pend(212, 3.5, 0.4), crush(320, 3.4, 1.1), ...crates(350),
    ],
  }),
];

export function getTrack(id) { return DRAG_TRACKS.find((t) => t.id === id) || DRAG_TRACKS[0]; }

export function surfaceY(level, x) {
  for (const s of level.segments) {
    if (x >= s.x1 && x <= s.x2) return s.y1 + (s.y2 - s.y1) * ((x - s.x1) / Math.max(0.001, s.x2 - s.x1));
  }
  return 0;
}

export function respawnAt(p, x) {
  const wt = p.worldTime, boost = p.boost, top = p.maxSpeedKmh, el = p.elapsed, flips = p.flips;
  p.reset();
  const y = surfaceY(p.level, x) + p.truck.wheelRadius + p.truck.suspRest * 0.8;
  p.chassis.x = x; p.chassis.y = y;
  for (const w of p.wheels) { w.worldX = x + w.localX; w.worldY = y - p.truck.suspRest; }
  p.worldTime = wt; p.boost = Math.max(boost, 40); p.maxSpeedKmh = top; p.elapsed = el; p.flips = flips;
  p.state = "playing";
  p._stepDynamicHazards(0, false);
}

export function checkpointFor(level, x) {
  let c = level.checkpoints[0];
  for (const cp of level.checkpoints) if (x >= cp) c = cp;
  return c;
}

function hazardBlocked(o, t) {
  if (o.type === "pendulum") {
    const omega = (Math.PI * 2) / o.period;
    const th = Math.sin(t * omega + o.phase) * o.amplitude;
    return Math.abs(Math.sin(th) * o.length) < o.radius + 1.5;
  }
  const u = (((t + o.phase) % o.period) + o.period) % o.period / o.period;
  return u > 0.58 && u < 0.99;
}

const CPU = {
  easy:   { react: 0.7, speed: 0.78, boost: 0, look: 30, margin: 3.0 },
  medium: { react: 0.4, speed: 0.95, boost: 0.5, look: 36, margin: 3.4 },
  hard:   { react: 0.18, speed: 1.2, boost: 1, look: 42, margin: 3.6 },
};
export function cpuProfile(d) { return CPU[d] || CPU.medium; }

// Drag tune: a little extra launch grunt on every rig, applied identically to both racers.
export function dragSpec(tr) { return { ...tr, engineForce: tr.engineForce * 1.1 }; }

export function autopilot(p, diff = "medium") {
  const c = cpuProfile(diff);
  const ch = p.chassis;
  const inp = { gas: true, brake: false, boost: false };
  const grounded = p.wheels.some((w) => w.grounded);
  if (!grounded && p.airTime > 0.06) {
    let a = ch.angle % (Math.PI * 2);
    if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2;
    const target = Math.max(-0.25, Math.min(0.25, Math.atan2(ch.vy, Math.max(ch.vx, 4)) * 0.5));
    const err = (a - target) + ch.angVel * 0.3;
    inp.gas = err < -0.08;
    inp.brake = err > 0.08;
    return inp;
  }
  const cruise = p.truck.engineForce / (p.truck.mass * 1.9);
  let cap = cruise * c.speed;
  let boostOk = c.boost > 0 && (p.isBoosting ? p.boost > (diff === "hard" ? 5 : 55) : p.boost > (diff === "hard" ? 30 : 98));
  for (const o of p.obstacles) {
    const dx = o.x - ch.x;
    if (dx < -1 || dx > 70) continue;
    if (o.type === "log" && dx < 36) { cap = Math.min(Math.max(cap, 15), diff === "hard" ? 20 : diff === "medium" ? 18 : 15.5); boostOk = false; }
    if ((o.type === "pendulum" || o.type === "crusher") && dx > 0) {
        boostOk = false;
        if (dx >= c.look) continue;
      const v = Math.max(ch.vx, 12);
      const t0 = p.worldTime + Math.max(0, dx - c.margin) / v;
      const t1 = p.worldTime + (dx + c.margin + 0.5) / v;
      let blocked = false;
      for (let k = 0; k <= 6; k++) if (hazardBlocked(o, t0 + (t1 - t0) * k / 6)) { blocked = true; break; }
      if (blocked && dx > 3.2) {
        boostOk = false;
        const stopAt = 7;
        const safeV = Math.sqrt(Math.max(0, (dx - stopAt) * 2 * 6));
        if (ch.vx > safeV) { inp.gas = false; inp.brake = ch.vx > 1.3; return inp; }
        cap = Math.min(cap, Math.max(safeV, 0));
      }
    }
  }
  for (const s of p.seesaws) {
    const dx = s.x - ch.x;
    if (dx > -s.length / 2 && dx < s.length / 2 + 22) { cap = Math.min(cap, diff === "hard" ? 19 : diff === "medium" ? 17 : 15); boostOk = false; }
  }
  if (boostOk && cap >= cruise * c.speed - 0.01) { inp.boost = true; return inp; }
  if (ch.vx > cap + 3) { inp.gas = false; inp.brake = true; }
  else if (ch.vx > cap) inp.gas = false;
  return inp;
}

export function makeCpu(level, truck, diff) {
  const k = diff === "hard" ? 1.12 : diff === "easy" ? 0.92 : 1;
  return new VoxelPhysics(level, { ...truck, engineForce: truck.engineForce * k }, () => {});
}
