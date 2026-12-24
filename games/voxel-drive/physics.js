// Voxel Drive Chaos — Multi-Wheel Spring-Damper Physics, Seesaws, Loops & 3D Spirals

const GRAVITY = -26.5;
const SUBSTEPS = 4;
// Turbo Boost tuning
const BOOST_DRAIN = 40; // per second (~2.5s full burn)
const BOOST_REGEN = 22; // per second
const BOOST_REGEN_DELAY = 0.35;
const BOOST_MAX_MULT = 1.38; // +38% effective max speed
const BOOST_FLIP_BONUS = 30;

// Log obstacle three-band speed physics (m/s; 1 m/s = 3.6 km/h)
export const LOG_MIN_SPEED = 11.0; // ~40 km/h — below this, log physically blocks/stalls the truck
export const LOG_MAX_SPEED = 21.5; // ~77 km/h — above this, violent flip kick + structural damage
const LOG_COOLDOWN = 0.52;
const LOG_STALL_COOLDOWN = 0.45;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class VoxelPhysics {
  constructor(level, truck, onEvent = () => {}) {
    this.level = level;
    this.truck = truck;
    this.onEvent = onEvent;
    this.reset();
  }

  reset() {
    const lv = this.level;
    const tr = this.truck;
    this.elapsed = 0;
    this.worldTime = 0;
    this.state = "ready"; // "ready" | "playing" | "crashed" | "finished"
    this.crashReason = "";
    this.lastCrashInfo = null;

    // Chassis state
    this.chassis = {
      x: lv.startX,
      y: lv.startY,
      z: 0,
      vx: 0,
      vy: 0,
      angle: 0, // pitch in XY plane (positive = nose up / wheelie)
      angVel: 0,
      yaw: 0,   // Y-axis yaw (used in 3D spiral)
      roll: 0,  // banking roll (used in 3D spiral)
    };

    // Per-axle wheel states
    this.wheels = tr.axles.map((ax) => ({
      localX: ax,
      worldX: lv.startX + ax,
      worldY: lv.startY - tr.suspRest,
      worldZ: 0,
      compression: 0,
      grounded: false,
      spin: 0,
      surfaceType: "grass",
    }));

    // Dynamic tiles (fragile & collapse)
    this.tileStates = new Map();
    for (const s of lv.segments) {
      if (s.tileId) {
        this.tileStates.set(s.tileId, {
          triggered: false,
          timer: 0,
          delay: s.delay ?? 0.5,
          fallen: false,
          fallY: 0,
          fallVy: 0,
          shake: 0,
        });
      }
    }

    // Seesaws
    this.seesaws = (lv.seesaws || []).map((ss) => ({
      ...ss,
      angle: 0,
      angVel: 0,
      touched: false,
    }));

    // Moving shuttle platforms
    this.platforms = (lv.platforms || []).map((p) => ({
      ...p,
      px: p.x1,
      py: p.y1,
      pvx: 0,
      pvy: 0,
      zOffset: p.zOffset || 0,
    }));

    // Obstacles (crates, logs, hurdles, boulders)
    this.obstacles = lv.obstacles.map((o, idx) => ({
      ...o,
      id: idx,
      ox: o.x,
      oy: o.y,
      vx: o.vx || 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      smashed: false,
      active: true,
      zOffset: o.zOffset || 0,
      lastHitTime: -10,
      lastStallTime: -10,
      shake: 0,
      // Dynamic hazard state (pendulum / crusher / launchPad)
      theta: 0,
      bx: o.x,
      by: o.pivotY != null ? o.pivotY - (o.length || 7) : o.y,
      bvx: 0,
      bvy: 0,
      pressY: (o.roadY || 0) + (o.stroke || 4.5),
      warning: false,
      wasDown: false,
      popTimer: 0,
      lastLaunchTime: -10,
    }));
    // Compute initial positions for moving platforms & dynamic hazards at worldTime=0
    this._stepPlatforms(0);
    this._stepDynamicHazards(0, false);

    // Special spline traversal state (loop-the-loop or 3D spiral)
    this.splineMode = null; // null | { kind: "loop", def, theta, speed } | { kind: "spiral", def, phi, speed }

    // Objective & stunt metrics
    this.flips = 0;
    this.airTime = 0;
    this.airAngleAccum = 0;
    this.cratesSmashed = 0;
    this.seesawsCrossed = new Set();
    this.loopsCompleted = new Set();
    this.spiralsCompleted = new Set();
    this.speedViolation = false;
    this.inSpeedZone = false;
    this.maxSpeedKmh = 0;
    this.currentSpeedKmh = 0;
    this.starsEarned = 0;
    this.objectiveMet = false;
    this.prevGrounded = 0;

    // Turbo Boost resource (0..100), full at every level start / restart
    this.boost = 100;
    this.isBoosting = false;
    this.boostRegenDelay = 0;

    // Structural damage (0..100) & log hop rhythm state
    this.damage = 0;
    this.logHopStreak = 0;
    this.lastLogHopTime = -10;
    this.logHopAssistTimer = 0;
  }

  // Query highest terrain surface under (x, yRef, z)
  sampleSurface(x, yRef, z) {
    let best = null;

    // 1. Static & tile segments
    for (const s of this.level.segments) {
      if (x < s.x1 || x > s.x2) continue;
      const sz = s.zOffset || 0;
      if (Math.abs(z - sz) > 2.4) continue;

      let yOffset = 0;
      if (s.tileId) {
        const ts = this.tileStates.get(s.tileId);
        if (ts && ts.fallen) continue;
        if (ts) yOffset = ts.fallY;
      }

      const span = s.x2 - s.x1 || 0.001;
      const t = (x - s.x1) / span;
      const sy = s.y1 + (s.y2 - s.y1) * t + yOffset;

      // Ignore ceilings far above the truck (e.g. upper spiral exit deck at y=10 when truck is at y=0)
      if (sy > yRef + 2.8) continue;

      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      if (!best || sy > best.y) {
        best = { y: sy, nx, ny, type: s.type, tileId: s.tileId || null, seesaw: null };
      }
    }

    // 2. Dynamic seesaws
    for (const ss of this.seesaws) {
      const half = ss.length * 0.5;
      const dx = x - ss.x;
      if (Math.abs(dx) > half * Math.cos(ss.angle) + 0.3) continue;
      const sy = ss.y + dx * Math.tan(ss.angle);
      if (sy > yRef + 2.8) continue;
      const nx = -Math.sin(ss.angle);
      const ny = Math.cos(ss.angle);
      if (!best || sy > best.y) {
        best = { y: sy, nx, ny, type: "seesaw", tileId: null, seesaw: ss, seesawDx: dx };
      }
    }

    // 2b. Moving shuttle platforms
    for (const p of this.platforms) {
      if (Math.abs(z - (p.zOffset || 0)) > 2.4) continue;
      const half = p.width * 0.5;
      if (x < p.px - half || x > p.px + half) continue;
      const sy = p.py;
      if (sy > yRef + 2.8) continue;
      if (!best || sy > best.y) {
        best = { y: sy, nx: 0, ny: 1, type: "movingPlatform", tileId: null, seesaw: null, platform: p };
      }
    }

    // 3. Static logs & hurdles (act as driveable bumps!)
    for (const o of this.obstacles) {
      if (o.type === "log") {
        if (Math.abs(z - (o.zOffset || 0)) > 2.4) continue;
        const dx = x - o.x;
        // When approaching too slowly on the leading face, _stepLogImpacts physically arrests the tire
        // instead of letting the suspension smoothly climb over the log.
        if (dx < 0 && this.chassis.vx >= -0.5 && this.chassis.vx < LOG_MIN_SPEED && (this.elapsed - o.lastHitTime > LOG_COOLDOWN)) {
          continue;
        }
        if (Math.abs(dx) < o.r) {
          const sy = o.y + Math.sqrt(Math.max(0, o.r * o.r - dx * dx)) * 0.65;
          if (sy <= yRef + 2.2 && (!best || sy > best.y)) {
            best = { y: sy, nx: dx / o.r * 0.35, ny: 0.94, type: "log", tileId: null, seesaw: null };
          }
        }
      } else if (o.type === "hurdle") {
        const hw = o.w * 0.5;
        if (x >= o.x - hw && x <= o.x + hw) {
          const edge = Math.min(x - (o.x - hw), (o.x + hw) - x);
          const rampH = Math.min(o.h, edge * 1.4);
          const sy = o.y + rampH;
          if (sy <= yRef + 2.2 && (!best || sy > best.y)) {
            best = { y: sy, nx: 0, ny: 1, type: "hurdle", tileId: null, seesaw: null };
          }
        }
      }
    }

    return best;
  }

  step(dt, input) {
    if (this.state === "crashed" || this.state === "finished") return;

    const clampedDt = Math.min(dt, 0.05);
    const gas = input.gas ? 1 : 0;
    const brake = input.brake ? 1 : 0;
    const boostHeld = !!input.boost;

    if (this.state === "ready" && (gas || brake || boostHeld)) {
      this.state = "playing";
    }
    this.worldTime += clampedDt;
    if (this.state === "playing") {
      this.elapsed += clampedDt;
    }

    // Turbo Boost meter: drain while firing, short delay, then auto-recharge
    const wasBoosting = this.isBoosting;
    this.isBoosting = boostHeld && this.boost > 0 && (this.state === "playing" || this.state === "ready");
    if (this.isBoosting) {
      this.boost = Math.max(0, this.boost - BOOST_DRAIN * clampedDt);
      this.boostRegenDelay = BOOST_REGEN_DELAY;
      if (this.boost <= 0) this.isBoosting = false;
    } else if (this.boostRegenDelay > 0) {
      this.boostRegenDelay = Math.max(0, this.boostRegenDelay - clampedDt);
    } else if (this.boost < 100) {
      const before = this.boost;
      this.boost = Math.min(100, this.boost + BOOST_REGEN * (this.truck.boostRegenMult || 1) * clampedDt);
      if (before < 100 && this.boost >= 100) this.onEvent("boost_full", {});
    }
    if (this.isBoosting && !wasBoosting) this.onEvent("boost_start", {});
    if (!this.isBoosting && wasBoosting) this.onEvent("boost_end", {});
    const boosting = this.isBoosting;

    const subDt = clampedDt / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s++) {
      if (this.state === "crashed" || this.state === "finished") break;
      if (this.splineMode) {
        this._stepSpline(subDt, gas, brake, boosting);
      } else {
        this._stepRigid(subDt, gas, brake, boosting);
        this._stepLogImpacts(subDt);
      }
      this._stepPlatforms(subDt);
      this._stepTiles(subDt);
      this._stepObstacles(subDt);
      this._stepDynamicHazards(subDt, true);
      this._checkSpecialEntries();
      this._checkFinishAndCrash();
    }

    const spd = Math.hypot(this.chassis.vx, this.chassis.vy);
    this.currentSpeedKmh = Math.round(spd * 3.6);
    if (this.currentSpeedKmh > this.maxSpeedKmh) this.maxSpeedKmh = this.currentSpeedKmh;

    // Live objective check
    this.objectiveMet = this._evaluateObjective(false);
  }

  _stepRigid(dt, gas, brake, boosting = false) {
    const ch = this.chassis;
    const tr = this.truck;
    if (this.logHopAssistTimer > 0) this.logHopAssistTimer = Math.max(0, this.logHopAssistTimer - dt);
    const cosA = Math.cos(ch.angle);
    const sinA = Math.sin(ch.angle);

    let fx = 0;
    let fy = GRAVITY * tr.mass;
    let torque = 0;
    let groundedCount = 0;
    let onSpeedZone = false;

    const seesawTorques = new Map();

    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      // Axle mount in world space
      const mountX = ch.x + w.localX * cosA;
      const mountY = ch.y + w.localX * sinA;
      const maxReach = tr.suspRest + tr.wheelRadius;

      const surf = this.sampleSurface(mountX, mountY + 0.5, ch.z);
      w.grounded = false;
      w.compression = 0;
      w.worldZ = ch.z;

      if (surf) {
        const wheelBottomY = mountY - maxReach;
        const pen = surf.y - wheelBottomY;
        if (pen > 0) {
          w.grounded = true;
          groundedCount++;
          w.surfaceType = surf.type;
          const comp = clamp(pen, 0, tr.suspRest * 1.15);
          w.compression = comp / tr.suspRest;

          // Velocity of wheel mount point (relative to moving shuttle platform if grounded on one)
          const pvx = surf.platform ? surf.platform.pvx : 0;
          const pvy = surf.platform ? surf.platform.pvy : 0;
          const vxMount = (ch.vx - pvx) - ch.angVel * (w.localX * sinA);
          const vyMount = (ch.vy - pvy) + ch.angVel * (w.localX * cosA);
          const vn = vxMount * surf.nx + vyMount * surf.ny;

          // Spring-damper normal force
          const springF = Math.max(0, comp * tr.suspStiff - vn * tr.suspDamp);
          const nfx = surf.nx * springF;
          const nfy = surf.ny * springF;
          fx += nfx;
          fy += nfy;

          // Torque on chassis from normal force
          const rx = mountX - ch.x;
          const ry = mountY - ch.y;
          torque += rx * nfy - ry * nfx;

          // Tangent vector (pointing forward along surface)
          const tx = surf.ny;
          const ty = -surf.nx;
          const vt = vxMount * tx + vyMount * ty;

          // Drive & braking force per wheel
          const dmgFactor = 1 - this.damage * 0.0022;
          const perWheelEngine = (tr.engineForce * dmgFactor) / this.wheels.length;
          let driveF = 0;
          const effMax = boosting ? tr.maxSpeed * BOOST_MAX_MULT : tr.maxSpeed;
          if (gas && vt < effMax) {
            driveF += perWheelEngine * (1 - clamp(vt / (effMax * 1.15), 0, 0.85));
          }
          // Turbo wheel torque on grounded wheels (extra push up steep ramps)
          if (boosting && vt < effMax) {
            driveF += perWheelEngine * 0.9;
          }
          if (brake) {
            if (vt > 1.2) {
              driveF -= perWheelEngine * 1.35; // strong braking
            } else if (vt > -11) {
              driveF -= perWheelEngine * 0.65; // reverse
            }
          }
          // Gentle rolling resistance
          driveF -= vt * 0.35;

          fx += tx * driveF;
          fy += ty * driveF;

          // Wheelie / squat reaction torque (gives iconic Drive Mad lively bounce!)
          torque += (gas ? 0.85 : 0) * (perWheelEngine * 0.08);
          torque -= (brake && vt > 1 ? 0.65 : 0) * (perWheelEngine * 0.07);

          // Wheel visual position & spin
          w.worldX = mountX;
          w.worldY = surf.y + tr.wheelRadius;
          w.spin -= (vt / tr.wheelRadius) * dt;

          // Trigger fragile / collapsing tiles
          if (surf.tileId) {
            const ts = this.tileStates.get(surf.tileId);
            if (ts && !ts.triggered) {
              ts.triggered = true;
              this.onEvent("tile_crack", { x: mountX, y: surf.y });
            }
          }

          // Apply weight torque to seesaw
          if (surf.seesaw) {
            surf.seesaw.touched = true;
            const prev = seesawTorques.get(surf.seesaw) || 0;
            seesawTorques.set(surf.seesaw, prev + surf.seesawDx * springF * 0.012);
          }

          if (surf.platform) {
            // Smooth friction coupling to carry the truck cleanly on moving shuttle platforms
            const carry = 1 / this.wheels.length;
            fx += (surf.platform.pvx - ch.vx) * tr.mass * (brake ? 14 : 6.5) * carry;
          }

          if (surf.type === "speedZone") {
            onSpeedZone = true;
          }
        }
      }

      if (!w.grounded) {
        // Hanging wheel position
        w.worldX = mountX + sinA * tr.suspRest;
        w.worldY = mountY - cosA * tr.suspRest;
        if (gas) w.spin -= 14 * dt;
        else if (brake) w.spin += 10 * dt;
      }
    }

    // Check seesaw crossing completion
    for (const ss of this.seesaws) {
      const extTorque = seesawTorques.get(ss) || 0;
      const restore = -ss.angle * ss.stiffness - ss.angVel * 2.6;
      ss.angVel += (extTorque + restore) * dt;
      ss.angle = clamp(ss.angle + ss.angVel * dt, -ss.maxAngle, ss.maxAngle);
      if (Math.abs(ss.angle) >= ss.maxAngle - 0.001) ss.angVel *= 0.2;
      if (ss.touched && ch.x > ss.x + ss.length * 0.5 + 1.0) {
        this.seesawsCrossed.add(ss.id);
      }
    }

    // Speed limit check (Level 5 Red Zone)
    this.inSpeedZone = onSpeedZone;
    if (onSpeedZone && this.level.speedLimitKmh) {
      const kmh = Math.hypot(ch.vx, ch.vy) * 3.6;
      if (kmh > this.level.speedLimitKmh + 1.5) {
        if (!this.speedViolation) {
          this.speedViolation = true;
          this.onEvent("speed_warn", { kmh: Math.round(kmh) });
        }
      }
    }

    // Airborne pitch control (Backflip / Frontflip!)
    if (groundedCount === 0) {
      this.airTime += dt;
      // While Turbo Boost fires, midair pitch stays stable (gyro assist) so boost never flips the truck uncontrollably
      if (boosting) {
        // Turbo gyro-stabilizer: gently align the chassis with its flight path so boost jumps land flat
        if (Math.hypot(ch.vx, ch.vy) > 3) {
          const flightAng = Math.atan2(ch.vy, Math.max(ch.vx, 0.5));
          const err = normalizeAngle(flightAng - ch.angle);
          torque += err * tr.mass * 26 - ch.angVel * tr.mass * 7;
        }
      } else if (this.logHopAssistTimer > 0) {
        // Gentle leveling after a sweet-spot log hop so the truck lands cleanly on all wheels
        torque += (-ch.angle * tr.mass * 16 - ch.angVel * tr.mass * 4.5);
        if (gas) torque += tr.airTorque * 0.35;
        if (brake) torque -= tr.airTorque * 0.55;
      } else {
        if (gas) torque += tr.airTorque;
        if (brake) torque -= tr.airTorque;
      }
      this.airAngleAccum += ch.angVel * dt;
    } else {
      // Just landed!
      if (this.prevGrounded === 0 && this.airTime > 0.25) {
        const absRot = Math.abs(this.airAngleAccum);
        if (absRot >= 4.65 && Math.abs(normalizeAngle(ch.angle)) < 1.25) {
          const gained = Math.max(1, Math.round(absRot / (Math.PI * 2)));
          this.flips += gained;
          // Instant +30% boost bonus for every landed flip!
          const boostBefore = this.boost;
          this.boost = Math.min(100, this.boost + BOOST_FLIP_BONUS * gained);
          const kind = this.airAngleAccum > 0 ? "BACKFLIP" : "FRONTFLIP";
          this.onEvent("flip", { count: gained, kind, total: this.flips, boostBonus: Math.round(this.boost - boostBefore) });
        } else if (this.airTime > 0.45) {
          this.onEvent("land", { impact: Math.abs(ch.vy) });
        }
      }
      this.airTime = 0;
      this.airAngleAccum = 0;
    }
    this.prevGrounded = groundedCount;

    // Turbo Boost thrust: applied at the center of mass along the chassis forward
    // vector (no extra torque), so it never flips the truck uncontrollably.
    if (boosting) {
      const fwdX = cosA;
      const fwdY = sinA;
      const fwdSpeed = ch.vx * fwdX + ch.vy * fwdY;
      const cap = tr.maxSpeed * BOOST_MAX_MULT;
      if (fwdSpeed < cap) {
        const bMult = tr.boostForceMult || 1.0;
        const thrust = (groundedCount > 0 ? tr.mass * 24 : tr.mass * 11) * bMult; // light kick in air
        fx += fwdX * thrust;
        fy += fwdY * thrust;
      }
    }

    // Gentle aerodynamic & angular damping
    fx -= ch.vx * 0.08;
    const inertia = tr.mass * 1.95;
    ch.angVel += (torque / inertia) * dt;
    ch.angVel *= Math.pow(groundedCount > 0 ? 0.14 : 0.42, dt);
    ch.angVel = clamp(ch.angVel, -7.5, 7.5);

    ch.vx += (fx / tr.mass) * dt;
    ch.vy += (fy / tr.mass) * dt;
    ch.vx = clamp(ch.vx, -16, boosting ? tr.maxSpeed * BOOST_MAX_MULT + 10 : tr.maxSpeed + 10);
    ch.vy = clamp(ch.vy, -36, 30);

    ch.x += ch.vx * dt;
    ch.y += ch.vy * dt;
    ch.angle += ch.angVel * dt;

    // Smoothly return yaw & roll to 0 when on regular track
    ch.yaw *= Math.pow(0.02, dt);
    ch.roll *= Math.pow(0.02, dt);
  }

  _checkSpecialEntries() {
    if (this.splineMode) return;
    const ch = this.chassis;

    // 1. Check 360° Vertical Loop entry
    for (const lp of this.level.loops) {
      if (this.loopsCompleted.has(lp.id)) continue;
      if (
        ch.x >= lp.entryX - 0.6 &&
        ch.x <= lp.entryX + 2.5 &&
        Math.abs(ch.y - (lp.entryY + 1.2)) < 3.0 &&
        ch.vx > 6.5
      ) {
        const entrySpeed = Math.max(ch.vx, lp.minSpeed + 5.5);
        this.splineMode = {
          kind: "loop",
          def: lp,
          theta: -Math.PI / 2,
          speed: entrySpeed,
          startZ: ch.z,
        };
        this.onEvent("loop_enter", { id: lp.id });
        return;
      }
    }

    // 2. Check 3D Corkscrew Spiral entry
    for (const sp of this.level.spirals) {
      if (this.spiralsCompleted.has(sp.id)) continue;
      if (
        ch.x >= sp.entryX - 0.8 &&
        ch.x <= sp.entryX + 2.8 &&
        Math.abs(ch.y - (sp.entryY + 1.2)) < 3.2 &&
        ch.vx > 3.5
      ) {
        this.splineMode = {
          kind: "spiral",
          def: sp,
          phi: 0,
          speed: Math.max(ch.vx, 14.5),
        };
        this.onEvent("spiral_enter", { id: sp.id });
        return;
      }
    }
  }

  _stepSpline(dt, gas, brake, boosting = false) {
    const ch = this.chassis;
    const tr = this.truck;
    const sm = this.splineMode;
    const rideH = tr.wheelRadius + tr.suspRest * 0.62;

    if (sm.kind === "loop") {
      const lp = sm.def;
      const R = lp.radius - rideH;
      // Throttle maintains thrilling speed around the loop; gravity pulls back slightly on ascent
      const gravDrag = -Math.cos(sm.theta) * 9.5;
      const drive = gas ? 22 : brake ? -16 : 6.0;
      const loopBoost = boosting ? 20 : 0;
      sm.speed = clamp(sm.speed + (drive + gravDrag + loopBoost) * dt, 10.5, boosting ? 34 * BOOST_MAX_MULT : 34);
      sm.theta += (sm.speed / R) * dt;

      const prog = clamp((sm.theta + Math.PI / 2) / (Math.PI * 2), 0, 1);
      const cx = lp.entryX;
      const cy = lp.entryY + lp.radius;

      ch.x = cx + R * Math.cos(sm.theta);
      ch.y = cy + R * Math.sin(sm.theta);
      ch.z = sm.startZ + lp.zShift * prog;
      ch.angle = sm.theta + Math.PI / 2;
      ch.vx = -Math.sin(sm.theta) * sm.speed;
      ch.vy = Math.cos(sm.theta) * sm.speed;
      ch.angVel = 0;
      ch.yaw = 0;
      ch.roll = 0;

      // Update wheel visuals along chassis
      const cosA = Math.cos(ch.angle);
      const sinA = Math.sin(ch.angle);
      for (const w of this.wheels) {
        w.grounded = true;
        w.compression = 0.55;
        w.worldX = ch.x + w.localX * cosA + sinA * (tr.suspRest * 0.62);
        w.worldY = ch.y + w.localX * sinA - cosA * (tr.suspRest * 0.62);
        w.worldZ = ch.z;
        w.spin -= (sm.speed / tr.wheelRadius) * dt;
      }

      if (sm.theta >= Math.PI * 1.5) {
        this.loopsCompleted.add(lp.id);
        this.splineMode = null;
        ch.x = lp.entryX + 1.2;
        ch.y = lp.entryY + rideH + 0.15;
        ch.z = sm.startZ + lp.zShift;
        ch.angle = 0;
        ch.vx = Math.max(sm.speed, 16);
        ch.vy = 0;
        this.onEvent("loop_complete", { id: lp.id });
      }
    } else if (sm.kind === "spiral") {
      const sp = sm.def;
      const R = sp.radius;
      const totalPhi = Math.PI * 2 * sp.turns;
      const drive = gas ? 18 : brake ? -12 : 4;
      const spiralBoost = boosting ? 16 : 0;
      sm.speed = clamp(sm.speed + (drive + spiralBoost) * dt, 9.5, boosting ? 26 * BOOST_MAX_MULT : 26);
      sm.phi += (sm.speed / R) * dt;

      const prog = clamp(sm.phi / totalPhi, 0, 1);
      const cx = sp.entryX;
      const cz = sp.entryZ - R;
      const slopeAngle = Math.atan2(sp.heightGain, totalPhi * R);

      ch.x = cx + R * Math.sin(sm.phi);
      ch.z = cz + R * Math.cos(sm.phi);
      ch.y = sp.entryY + sp.heightGain * prog + rideH;
      ch.yaw = -sm.phi;
      ch.angle = slopeAngle;
      ch.roll = 0.22 * Math.sin(Math.min(1, prog * 5) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - prog) * 5) * Math.PI * 0.5);
      ch.vx = Math.cos(sm.phi) * sm.speed;
      ch.vy = Math.sin(slopeAngle) * sm.speed;
      ch.angVel = 0;

      // Update wheel visuals in 3D space
      const cosY = Math.cos(ch.yaw);
      const sinY = Math.sin(ch.yaw);
      for (const w of this.wheels) {
        w.grounded = true;
        w.compression = 0.42;
        w.worldX = ch.x + w.localX * cosY;
        w.worldY = ch.y - tr.suspRest * 0.62 + w.localX * Math.sin(slopeAngle);
        w.worldZ = ch.z - w.localX * sinY;
        w.spin -= (sm.speed / tr.wheelRadius) * dt;
      }

      if (sm.phi >= totalPhi) {
        this.spiralsCompleted.add(sp.id);
        this.splineMode = null;
        ch.x = sp.entryX + 1.4;
        ch.y = sp.entryY + sp.heightGain + rideH + 0.1;
        ch.z = sp.entryZ;
        ch.yaw = 0;
        ch.roll = 0;
        ch.angle = 0;
        ch.vx = Math.max(sm.speed, 16);
        ch.vy = 0;
        this.onEvent("spiral_complete", { id: sp.id });
      }
    }
  }

  _stepTiles(dt) {
    for (const [, ts] of this.tileStates) {
      if (!ts.triggered) continue;
      ts.timer += dt;
      if (ts.timer < ts.delay) {
        ts.shake = Math.sin(ts.timer * 70) * 0.08;
      } else {
        ts.fallen = true;
        ts.shake = 0;
        ts.fallVy += GRAVITY * dt;
        ts.fallY += ts.fallVy * dt;
      }
    }
  }

  _stepLogImpacts(dt) {
    if (this.state === "crashed" || this.state === "finished" || this.splineMode) return;
    const ch = this.chassis;
    const tr = this.truck;
    const cosA = Math.cos(ch.angle);
    const sinA = Math.sin(ch.angle);

    // Leading wheel world position
    const frontAxleX = tr.axles[tr.axles.length - 1];
    const frontX = ch.x + frontAxleX * cosA;
    const lowestWheelBottom = ch.y - tr.suspRest - tr.wheelRadius;

    for (const o of this.obstacles) {
      if (o.type !== "log") continue;
      if (Math.abs(ch.z - (o.zOffset || 0)) > 2.4) continue;

      // Vertical proximity check: tire must be low enough to strike the log
      const logTop = o.y + o.r;
      if (lowestWheelBottom > logTop + 0.16 || ch.y < o.y - 1.5) continue;

      // Horizontal contact window between leading tire and log
      const contactLeft = o.x - o.r - tr.wheelRadius * 0.85;
      const contactRight = o.x + o.r * 0.45;
      if (frontX < contactLeft || frontX > contactRight) continue;

      // Only trigger on forward travel into the log
      if (ch.vx <= 0.15) continue;

      // Skip if we just hopped/slammed this same log (prevents rear axle double-kick)
      if (this.elapsed - o.lastHitTime < LOG_COOLDOWN) continue;

      const spd = ch.vx;
      const kmh = Math.round(spd * 3.6);

      if (spd < LOG_MIN_SPEED) {
        // BAND 1: TOO SLOW — log physically stops/blocks the truck with firm tire rebound
        const stopFrontX = o.x - o.r - tr.wheelRadius * 0.78;
        if (frontX > stopFrontX) {
          ch.x -= (frontX - stopFrontX);
        }
        ch.vx = -Math.max(1.2, Math.min(2.6, spd * 0.28));
        ch.vy = Math.max(ch.vy, 0.9);
        ch.angVel = clamp(ch.angVel + 0.85, -7.5, 7.5);
        o.shake = 0.09;
        o.vrot = -2.5;
        this.logHopStreak = 0;

        if (this.elapsed - o.lastStallTime > LOG_STALL_COOLDOWN) {
          o.lastStallTime = this.elapsed;
          this.onEvent("log_stall", {
            x: o.x,
            y: o.y,
            z: o.zOffset || 0,
            kmh,
            minKmh: Math.round(LOG_MIN_SPEED * 3.6),
            maxKmh: Math.round(LOG_MAX_SPEED * 3.6),
          });
        }
      } else if (spd <= LOG_MAX_SPEED) {
        // BAND 2: SWEET SPOT — crisp, controlled air/hop over the log
        o.lastHitTime = this.elapsed;
        const hopVy = 7.4 + (spd - LOG_MIN_SPEED) * 0.22;
        ch.vy = Math.max(ch.vy, hopVy);
        ch.vx = spd * 0.96; // gentle scrub keeps multi-log rhythm locked in the sweet spot
        ch.angVel = clamp(ch.angVel * 0.25 + 1.05, -1.6, 2.0);
        this.logHopAssistTimer = 0.48;
        o.shake = 0.14;
        o.vrot = -6.5;

        if (this.elapsed - this.lastLogHopTime < 2.2) {
          this.logHopStreak++;
        } else {
          this.logHopStreak = 1;
        }
        this.lastLogHopTime = this.elapsed;

        this.onEvent("log_hop", {
          x: o.x,
          y: o.y,
          z: o.zOffset || 0,
          kmh,
          streak: this.logHopStreak,
        });
      } else {
        // BAND 3: TOO FAST — violent pitch/flip kick + visible structural damage
        o.lastHitTime = this.elapsed;
        const excess = spd - LOG_MAX_SPEED;
        ch.vy = Math.max(ch.vy, 9.6 + excess * 0.36);
        ch.angVel = clamp(ch.angVel + 5.6 + excess * 0.38, -7.5, 7.5);
        ch.vx = spd * 0.58;
        this.logHopAssistTimer = 0;
        this.logHopStreak = 0;

        const armor = tr.armorMult || 1.0;
        const dmg = Math.round((38 + excess * 4.8) / armor);
        this.damage = clamp(this.damage + dmg, 0, 100);
        o.shake = 0.24;
        o.vrot = -15;

        this.onEvent("log_slam", {
          x: o.x,
          y: o.y,
          z: o.zOffset || 0,
          kmh,
          damageAdded: dmg,
          totalDamage: this.damage,
          maxKmh: Math.round(LOG_MAX_SPEED * 3.6),
        });

        if (this.damage >= 100) {
          this._triggerCrash("Ripped apart on a log! Too fast!", {
            ripApart: true,
            impactX: o.x,
            impactY: o.y + 0.4,
            impactVx: ch.vx * 0.85,
            impactVy: 9.5,
          });
        }
      }
    }
  }

  _stepObstacles(dt) {
    const ch = this.chassis;
    for (const o of this.obstacles) {
      if (o.type === "log") {
        if (o.shake > 0.001) o.shake *= Math.pow(0.001, dt);
        else o.shake = 0;
        if (Math.abs(o.vrot) > 0.01) {
          o.rot += o.vrot * dt;
          o.vrot *= Math.pow(0.02, dt);
        }
      } else if (o.type === "crate") {
        // Simple dynamic crate collision with truck
        const dx = o.x - ch.x;
        const dy = o.y - ch.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 2.25) {
          if (!o.smashed) {
            o.smashed = true;
            this.cratesSmashed++;
            this.onEvent("crate_smash", { x: o.x, y: o.y, total: this.cratesSmashed });
          }
          o.vx = Math.max(ch.vx * 1.15, 7) + (Math.random() - 0.3) * 4;
          o.vy = 5.5 + Math.random() * 4;
          o.vrot = (Math.random() - 0.5) * 14;
        }
        if (o.smashed) {
          o.vy += GRAVITY * 0.8 * dt;
          o.x += o.vx * dt;
          o.y += o.vy * dt;
          o.rot += o.vrot * dt;
          const surf = this.sampleSurface(o.x, o.y + 0.5, 0);
          if (surf && o.y - o.size * 0.5 < surf.y) {
            o.y = surf.y + o.size * 0.5;
            o.vy *= -0.35;
            o.vx *= 0.78;
            o.vrot *= 0.75;
          }
        }
      } else if (o.type === "boulder") {
        // Rolling boulder hazard
        o.x += o.vx * dt;
        o.rot -= (o.vx / o.r) * dt;
        const surf = this.sampleSurface(o.x, o.y + 1, 0);
        if (surf) {
          o.y = surf.y + o.r;
        } else {
          o.vy += GRAVITY * dt;
          o.y += o.vy * dt;
        }
        // Bounce truck slightly if hit
        const dx = o.x - ch.x;
        const dy = o.y - ch.y;
        if (Math.hypot(dx, dy) < o.r + 1.45) {
          o.vx = Math.max(ch.vx * 1.25, 10);
          o.vy = 6;
          ch.vx *= 0.78;
          this.onEvent("crate_smash", { x: o.x, y: o.y, total: this.cratesSmashed });
        }
      }
    }
  }

  _stepPlatforms(dt) {
    for (const p of this.platforms) {
      const omega = (Math.PI * 2) / (p.period || 5.5);
      const arg = this.worldTime * omega + (p.phase || 0);
      const u = 0.5 * (1 - Math.cos(arg));
      const du = 0.5 * Math.sin(arg) * omega;
      p.px = p.x1 + (p.x2 - p.x1) * u;
      p.py = p.y1 + (p.y2 - p.y1) * u;
      p.pvx = (p.x2 - p.x1) * du;
      p.pvy = (p.y2 - p.y1) * du;
    }
  }

  _stepDynamicHazards(dt, checkCollisions = true) {
    const ch = this.chassis;
    const tr = this.truck;
    const canCollide = checkCollisions && this.state === "playing" && !this.splineMode;

    for (const o of this.obstacles) {
      if (o.type === "pendulum") {
        // Swing PERPENDICULAR to the track (side-to-side across the Z-axis!)
        const omega = (Math.PI * 2) / (o.period || 2.8);
        const arg = this.worldTime * omega + (o.phase || 0);
        const amp = o.amplitude || 1.06;
        const len = o.length || 7.4;
        const theta = Math.sin(arg) * amp;
        const dTheta = Math.cos(arg) * amp * omega;
        const baseZ = o.zOffset || 0;
        o.theta = theta;
        o.bx = o.x;
        o.bz = baseZ + Math.sin(theta) * len;
        o.by = o.pivotY - Math.cos(theta) * len;
        o.bvx = 0;
        o.bvz = Math.cos(theta) * len * dTheta;
        o.bvy = Math.sin(theta) * len * dTheta;

        if (canCollide) {
          const r = o.radius || 1.4;
          const halfW = (tr.chassisW || 3.4) * 0.45;
          const halfD = (tr.chassisD || 1.8) * 0.46;
          const xOverlap = Math.abs(ch.x - o.bx) < (r + halfW);
          const zOverlap = Math.abs(ch.z - o.bz) < (r + halfD * 0.92);
          const yOverlap = (o.by - r < ch.y + 1.25) && (o.by + r > ch.y - 0.65);
          if (xOverlap && zOverlap && yOverlap) {
            this._triggerCrash("Wiped out by a swinging boulder!", {
              ripApart: true,
              impactX: o.bx,
              impactY: o.by,
              impactZ: o.bz,
              impactVx: ch.vx * 0.65,
              impactVy: 10.5,
              impactVz: o.bvz * 0.75,
            });
            return;
          }
        }
      } else if (o.type === "crusher") {
        const period = o.period || 2.8;
        const cyc = (((this.worldTime + (o.phase || 0)) % period) + period) % period;
        const u = cyc / period;
        const roadY = o.roadY || 0;
        const stroke = o.stroke || 4.5;
        let lift = 1; // 1 = retracted high, 0 = slammed on deck
        o.warning = false;
        let isDown = false;
        if (u < 0.52) {
          lift = 1;
        } else if (u < 0.64) {
          lift = 1 - Math.sin(((u - 0.52) / 0.12) * Math.PI * 3) * 0.04;
          o.warning = true;
        } else if (u < 0.74) {
          const s = (u - 0.64) / 0.10;
          lift = 1 - s * s; // accelerating hydraulic slam
          o.warning = true;
        } else if (u < 0.85) {
          lift = 0;
          isDown = true;
        } else {
          const r = (u - 0.85) / 0.15;
          lift = r * r * (3 - 2 * r); // smooth retract
        }
        if (isDown && !o.wasDown && checkCollisions) {
          this.onEvent("crusher_slam", { x: o.x, y: roadY, z: o.zOffset || 0 });
        }
        o.wasDown = isDown;
        o.pressY = roadY + 0.18 + lift * stroke;

        if (canCollide && Math.abs(ch.z - (o.zOffset || 0)) <= 2.4) {
          const halfW = (o.width || 3.4) * 0.5 + 1.05;
          if (Math.abs(ch.x - o.x) < halfW && o.pressY < ch.y + 1.15 && ch.y > roadY - 1.5) {
            this._triggerCrash("Crushed by a hydraulic press!", {
              ripApart: true,
              crush: true,
              impactX: o.x,
              impactY: o.pressY,
              impactVx: ch.vx * 0.55,
              impactVy: 7.5,
            });
            return;
          }
        }
      } else if (o.type === "launchPad") {
        if (o.popTimer > 0) o.popTimer = Math.max(0, o.popTimer - dt);
        if (canCollide && Math.abs(ch.z - (o.zOffset || 0)) <= 2.4) {
          const halfW = (o.width || 4.2) * 0.5;
          if (
            ch.x >= o.x - halfW &&
            ch.x <= o.x + halfW &&
            Math.abs(ch.y - (o.y + tr.wheelRadius + tr.suspRest * 0.5)) < 2.0 &&
            this.elapsed - o.lastLaunchTime > 0.65
          ) {
            o.lastLaunchTime = this.elapsed;
            o.popTimer = 0.45;
            ch.vy = Math.max(ch.vy, o.boostVy || 13.8);
            ch.vx = Math.max(ch.vx + (o.boostVx || 4.5), 18);
            ch.angVel = clamp(ch.angVel * 0.25 + 0.6, -2, 2);
            this.onEvent("spring_launch", { x: o.x, y: o.y, z: o.zOffset || 0 });
          }
        }
      } else if (o.type === "hurdle" && canCollide) {
        // High-speed hurdle smash rips the truck apart instead of stopping dead!
        const hw = (o.w || 1.2) * 0.5;
        const armor = tr.armorMult || 1.0;
        if (
          ch.x + 1.4 >= o.x - hw &&
          ch.x - 1.0 <= o.x + hw &&
          ch.y < o.y + o.h + 1.0 &&
          ch.vx > 19.5 * armor
        ) {
          this._triggerCrash("Ripped apart slamming a barrier too fast!", {
            ripApart: true,
            impactX: o.x,
            impactY: o.y + o.h * 0.5,
            impactVx: ch.vx * 0.9,
            impactVy: 9.0,
          });
          return;
        }
      }
    }
  }

  _checkFinishAndCrash() {
    const ch = this.chassis;
    const lv = this.level;

    // 1. Finish gate check
    if (!this.splineMode && ch.x >= lv.finishX) {
      this.state = "finished";
      this.objectiveMet = this._evaluateObjective(true);
      let stars = 1;
      if (this.objectiveMet) {
        stars = 2;
        if (this.elapsed <= lv.parTime) stars = 3;
      }
      this.starsEarned = stars;
      this.onEvent("finish", {
        time: this.elapsed,
        stars,
        objectiveMet: this.objectiveMet,
        flips: this.flips,
      });
      return;
    }

    // 2. Fall off world
    if (ch.y < lv.killY) {
      this._triggerCrash("Fell off the track!");
      return;
    }

    // 3. Upside-down roof impact check (not during loop/spiral)
    if (!this.splineMode) {
      const cosA = Math.cos(ch.angle);
      const sinA = Math.sin(ch.angle);
      if (cosA < -0.35) {
        const roofX = ch.x - sinA * 1.25;
        const roofY = ch.y + cosA * 1.25;
        const surf = this.sampleSurface(roofX, roofY + 1.0, ch.z);
        if (surf && roofY <= surf.y + 0.18) {
          const spd = Math.hypot(ch.vx, ch.vy);
          this._triggerCrash("Flipped upside down!", {
            ripApart: spd > 8.5,
            impactX: roofX,
            impactY: roofY,
            impactVx: ch.vx * 0.85,
            impactVy: Math.max(6, Math.abs(ch.vy) * 0.6),
          });
        }
      }
    }
  }

  _triggerCrash(reason, info = {}) {
    if (this.state === "crashed") return;
    this.state = "crashed";
    this.crashReason = reason;
    this.lastCrashInfo = {
      reason,
      x: this.chassis.x,
      y: this.chassis.y,
      z: this.chassis.z,
      vx: this.chassis.vx,
      vy: this.chassis.vy,
      ripApart: !!info.ripApart,
      ...info,
    };
    this.onEvent("crash", this.lastCrashInfo);
  }

  _evaluateObjective(isFinished) {
    const lv = this.level;
    switch (lv.objectiveType) {
      case "finish":
      case "smooth_climb":
      case "collapse_run":
        return isFinished;
      case "smash_crates":
        return this.cratesSmashed >= (lv.targetCrates || 3);
      case "seesaw_balance":
        return this.seesawsCrossed.size >= (lv.targetSeesaws || 2);
      case "speed_limit":
        return !this.speedViolation;
      case "flip":
        return this.flips >= (lv.targetFlips || 1);
      case "flip_par":
        return this.flips >= (lv.targetFlips || 1) && this.elapsed <= lv.parTime;
      case "loop":
        return this.loopsCompleted.size >= 1;
      case "spiral":
        return this.spiralsCompleted.size >= 1;
      case "grand_finale":
        return this.loopsCompleted.size >= 1 && this.flips >= (lv.targetFlips || 1);
      default:
        return isFinished;
    }
  }
}
