// Wormageddon Smart Tactical AI (Easy / Normal / Pro)
import { WEAPON_MAP } from "./weapons.js";

const GRAVITY = 520;

export function planAiTurn(game, worm, difficulty = "normal") {
  const enemies = game.worms.filter((w) => w.alive && w.teamIndex !== worm.teamIndex);
  if (enemies.length === 0) return { action: "skip" };

  const team = game.teams[worm.teamIndex];
  const ammo = team.ammo;

  // Accuracy & thinking calibration per difficulty
  const cfg =
    difficulty === "easy"
      ? { angleJitter: 0.19, powerJitter: 0.18, simStep: 0.05, smartWeaponChance: 0.35 }
      : difficulty === "pro"
      ? { angleJitter: 0.025, powerJitter: 0.03, simStep: 0.025, smartWeaponChance: 0.95 }
      : { angleJitter: 0.075, powerJitter: 0.08, simStep: 0.035, smartWeaponChance: 0.72 };

  // Sort enemies by strategic priority (low HP, close, near water edge)
  const scoredTargets = enemies
    .map((e) => {
      const dist = Math.hypot(e.x - worm.x, e.y - worm.y);
      const lowHpBonus = (100 - Math.min(100, e.hp)) * 1.4;
      const waterBonus = e.y > game.terrain.waterY - 120 ? 55 : 0;
      return { e, dist, score: 420 - dist * 0.45 + lowHpBonus + waterBonus };
    })
    .sort((a, b) => b.score - a.score);

  const primary = scoredTargets[0].e;
  const distToPrimary = scoredTargets[0].dist;

  // 1. Check for nearby crate to walk toward if safe
  let walkDir = 0;
  let walkDuration = 0;
  if (game.crates.length > 0 && Math.random() < cfg.smartWeaponChance) {
    const nearCrate = game.crates.find(
      (c) => c.grounded && Math.abs(c.x - worm.x) < 160 && Math.abs(c.y - worm.y) < 55
    );
    if (nearCrate) {
      walkDir = nearCrate.x > worm.x ? 1 : -1;
      walkDuration = Math.min(1.1, Math.abs(nearCrate.x - worm.x) / 95);
    }
  }

  // 2. Close-range melee (Baseball Bat or Fire Punch)
  if (distToPrimary < 42 && Math.abs(primary.y - worm.y) < 34) {
    const facing = primary.x >= worm.x ? 1 : -1;
    if (ammo.bat > 0 && Math.random() < cfg.smartWeaponChance) {
      return {
        weaponId: "bat",
        facing,
        aimAngle: -0.45,
        power: 1,
        walkDir: 0,
        walkDuration: 0,
      };
    }
    return {
      weaponId: "firepunch",
      facing,
      aimAngle: -0.7,
      power: 1,
      walkDir: 0,
      walkDuration: 0,
    };
  }

  // 3. Medium-close clear line-of-sight Shotgun
  if (distToPrimary < 260 && hasLineOfSight(game.terrain, worm.x, worm.y - 12, primary.x, primary.y - 10)) {
    const facing = primary.x >= worm.x ? 1 : -1;
    const dx = Math.abs(primary.x - worm.x);
    const dy = (primary.y - 10) - (worm.y - 12);
    const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * cfg.angleJitter * 0.7;
    if (Math.random() < 0.55) {
      return {
        weaponId: "shotgun",
        facing,
        aimAngle: clampAngle(angle),
        power: 1,
        walkDir,
        walkDuration,
      };
    }
  }

  // 4. Ballistic solver for Bazooka / Grenade / Cluster / Banana / Holy
  const candidates = ["bazooka", "grenade"];
  if (ammo.cluster > 0 && Math.random() < cfg.smartWeaponChance) candidates.push("cluster");
  if (ammo.holy > 0 && distToPrimary > 180 && distToPrimary < 520 && Math.random() < cfg.smartWeaponChance * 0.45) {
    candidates.push("holy");
  }
  if (ammo.banana > 0 && distToPrimary > 170 && Math.random() < cfg.smartWeaponChance * 0.4) {
    candidates.push("banana");
  }

  let bestShot = null;
  for (const wid of candidates) {
    const shot = solveBallisticShot(game, worm, primary, wid, cfg.simStep);
    if (shot && (!bestShot || shot.error < bestShot.error)) {
      bestShot = shot;
    }
  }

  if (bestShot && bestShot.error < 78) {
    return {
      weaponId: bestShot.weaponId,
      facing: bestShot.facing,
      aimAngle: clampAngle(bestShot.aimAngle + (Math.random() - 0.5) * cfg.angleJitter),
      power: Math.max(0.22, Math.min(1, bestShot.power + (Math.random() - 0.5) * cfg.powerJitter)),
      walkDir,
      walkDuration,
    };
  }

  // 5. Blocked by high hills? Use Air Strike or Homing Missile!
  if (ammo.airstrike > 0 && Math.random() < cfg.smartWeaponChance) {
    return {
      weaponId: "airstrike",
      facing: primary.x >= worm.x ? 1 : -1,
      aimAngle: -0.5,
      power: 1,
      targetX: primary.x + (Math.random() - 0.5) * (difficulty === "easy" ? 90 : 28),
      targetY: primary.y - 10,
      walkDir: 0,
      walkDuration: 0,
    };
  }

  if (ammo.homing > 0 && Math.random() < cfg.smartWeaponChance) {
    return {
      weaponId: "homing",
      facing: primary.x >= worm.x ? 1 : -1,
      aimAngle: -1.05,
      power: 0.72,
      targetX: primary.x,
      targetY: primary.y - 10,
      walkDir: 0,
      walkDuration: 0,
    };
  }

  // 6. Fallback high-arc Bazooka or Sheep
  if (ammo.sheep > 0 && Math.abs(primary.y - worm.y) < 110 && distToPrimary < 380 && Math.random() < 0.45) {
    return {
      weaponId: "sheep",
      facing: primary.x >= worm.x ? 1 : -1,
      aimAngle: -0.2,
      power: 0.6,
      walkDir: 0,
      walkDuration: 0,
    };
  }

  const facing = primary.x >= worm.x ? 1 : -1;
  const fallbackPower = Math.max(0.35, Math.min(0.95, distToPrimary / 680));
  return {
    weaponId: "bazooka",
    facing,
    aimAngle: clampAngle(-0.78 + (Math.random() - 0.5) * 0.25),
    power: fallbackPower,
    walkDir: facing,
    walkDuration: 0.35,
  };
}

function clampAngle(a) {
  return Math.max(-1.42, Math.min(1.15, a));
}

function hasLineOfSight(terrain, x1, y1, x2, y2) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(6, Math.ceil(dist / 6));
  for (let i = 2; i < steps - 1; i++) {
    const t = i / steps;
    if (terrain.isSolid(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) return false;
  }
  return true;
}

function solveBallisticShot(game, worm, target, weaponId, dt) {
  const wDef = WEAPON_MAP[weaponId];
  const facing = target.x >= worm.x ? 1 : -1;
  const windAx = wDef.windAffected ? game.wind * 2.15 : 0;
  const maxSpeed = weaponId === "bazooka" ? 760 : 680;
  const startX = worm.x + facing * 16;
  const startY = worm.y - 14;

  let best = null;
  const angles = [-1.25, -1.05, -0.88, -0.72, -0.55, -0.38, -0.22, -0.05, 0.14];
  const powers = [0.28, 0.42, 0.56, 0.7, 0.84, 0.96];

  for (const ang of angles) {
    for (const pwr of powers) {
      let x = startX;
      let y = startY;
      const spd = 160 + pwr * (maxSpeed - 160);
      let vx = Math.cos(ang) * spd * facing;
      let vy = Math.sin(ang) * spd;
      let minErr = Infinity;
      let selfHit = false;

      for (let t = 0; t < 3.6; t += dt) {
        vx += windAx * dt;
        vy += GRAVITY * dt;
        x += vx * dt;
        y += vy * dt;

        const dTarget = Math.hypot(x - target.x, y - (target.y - 10));
        if (dTarget < minErr) minErr = dTarget;

        if (x < 0 || x >= game.terrain.width || y >= game.terrain.waterY) break;
        if (game.terrain.isSolid(x, y)) {
          const hitSelf = Math.hypot(x - worm.x, y - worm.y) < wDef.radius + 14;
          if (hitSelf) selfHit = true;
          const impactErr = Math.hypot(x - target.x, y - (target.y - 10));
          minErr = Math.min(minErr, impactErr);
          break;
        }
      }

      if (!selfHit && (!best || minErr < best.error)) {
        best = { weaponId, facing, aimAngle: ang, power: pwr, error: minErr };
      }
    }
  }
  return best;
}
