// Park Havoc — 4 Distinct Playable Fighters & Custom Renderer
export const FIGHTERS = {
  deadeye: {
    id: "deadeye",
    name: "Deadeye",
    role: "Sniper Specialist",
    icon: "🎯",
    color: "#38bdf8",
    accent: "#0ea5e9",
    maxHp: 110,
    speed: 285,
    jump: 515,
    moves: [
      { id: "sniper", name: "Sniper Rifle", icon: "🎯", cd: 0.85, desc: "Piercing laser shot + sonic crack" },
      { id: "shotgun", name: "Shotgun", icon: "💥", cd: 1.15, desc: "Close-range 6-pellet knockback blast" },
      { id: "grenade", name: "Frag Grenade", icon: "💣", cd: 2.1, desc: "Bouncing timed park crater bomb" },
      { id: "railshot", name: "Orbital Railshot", icon: "⚡", cd: 0, isUlt: true, desc: "Full-park cyan-gold mega railbeam" },
    ],
  },
  arsenal: {
    id: "arsenal",
    name: "Arsenal",
    role: "Special Guns",
    icon: "🔫",
    color: "#ff4d6d",
    accent: "#f43f5e",
    maxHp: 120,
    speed: 295,
    jump: 525,
    moves: [
      { id: "plasma", name: "Dual Plasma", icon: "⚡", cd: 0.34, desc: "Rapid ricocheting neon plasma bolts" },
      { id: "buckshot", name: "Buckshot", icon: "🔥", cd: 1.1, desc: "Wide 7-pellet incendiary shotgun" },
      { id: "bazooka", name: "Bazooka", icon: "🚀", cd: 1.95, desc: "Heavy rocket with huge crater" },
      { id: "gunstorm", name: "Hyper Gunstorm", icon: "🌪️", cd: 0, isUlt: true, desc: "Barrage of explosive special rounds" },
    ],
  },
  commander: {
    id: "commander",
    name: "Commander",
    role: "Airstrike & Nuke",
    icon: "☢️",
    color: "#ffd166",
    accent: "#f59e0b",
    maxHp: 115,
    speed: 275,
    jump: 505,
    moves: [
      { id: "rifle", name: "Tactical Burst", icon: "🔫", cd: 0.52, desc: "3-round tactical rifle burst" },
      { id: "airstrike", name: "Air Strike", icon: "✈️", cd: 3.6, desc: "Roaring jet carpet-bombs 5 explosives" },
      { id: "missiles", name: "Missile Launch", icon: "🚀", cd: 2.6, desc: "3 whistling homing/arcing missiles" },
      { id: "nuke", name: "Tactical Nuke", icon: "☢️", cd: 0, isUlt: true, desc: "Siren + warhead + mushroom cloud!" },
    ],
  },
  titan: {
    id: "titan",
    name: "Titan",
    role: "Giant Mech Suit",
    icon: "🤖",
    color: "#38d97c",
    accent: "#10b981",
    maxHp: 145,
    speed: 270,
    jump: 500,
    canTransform: true,
    moves: [
      { id: "autocannon", name: "Twin Cannons", icon: "🔫", cd: 0.44, desc: "Pilot blaster / Mech Twin Autocannons" },
      { id: "micromissile", name: "Shoulder Pods", icon: "🚀", cd: 2.0, desc: "Micro-grenade / Mech Shoulder Missiles" },
      { id: "mechslam", name: "Jet Stomp", icon: "☄️", cd: 2.5, desc: "Boost & slam to shatter park & ground" },
      { id: "overdrive", name: "Titan Overdrive", icon: "🤖", cd: 0, isUlt: true, desc: "Supercharged Mech + Mega Plasma Beam" },
    ],
  },
};

export const FIGHTER_LIST = Object.values(FIGHTERS);

export function drawFighter(ctx, f, time) {
  if (!f.alive) return;
  const spec = FIGHTERS[f.fighterId] || FIGHTERS.deadeye;
  const isMech = f.fighterId === "titan" && f.isMech;
  const scale = isMech ? 1.82 : 1.0;

  ctx.save();
  ctx.translate(f.x, f.y);

  // Spawn protection shimmer ring
  if (f.spawnProtect > 0) {
    ctx.strokeStyle = "rgba(56, 189, 248, 0.75)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -24 * scale, 32 * scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
  ctx.beginPath();
  ctx.ellipse(0, 2, 18 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const walkBob = Math.abs(f.vx) > 20 && f.onGround ? Math.sin(time * 16) * 3 : 0;
  const legSwing = Math.abs(f.vx) > 20 && f.onGround ? Math.sin(time * 16) * 8 : 0;

  ctx.save();
  ctx.scale(f.facing * scale, scale);
  ctx.translate(0, walkBob);

  if (isMech) {
    // === GIANT TRANSFORMER / ROBOCOP MECH SUIT ===
    // Heavy armored legs
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-13 + legSwing * 0.4, -22, 10, 22);
    ctx.fillRect(3 - legSwing * 0.4, -22, 10, 22);
    ctx.fillStyle = "#38d97c";
    ctx.fillRect(-14 + legSwing * 0.4, -12, 12, 5);
    ctx.fillRect(2 - legSwing * 0.4, -12, 12, 5);

    // Massive armored torso + glowing core
    ctx.fillStyle = "#334155";
    ctx.fillRect(-18, -50, 36, 30);
    ctx.fillStyle = "#475569";
    ctx.fillRect(-15, -47, 30, 24);
    // Chest reactor core
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(2, -36, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(2, -36, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Shoulder missile pod
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(-20, -60, 14, 12);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(-18, -58, 4, 4);
    ctx.fillRect(-12, -58, 4, 4);

    // Mech Head + Glowing RoboCop Visor
    ctx.fillStyle = "#64748b";
    ctx.fillRect(-10, -64, 20, 15);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(-2, -60, 13, 5);

    // Twin Rotary Arm Cannons
    ctx.save();
    ctx.translate(8, -36);
    const localAim = f.facing === 1 ? f.aim : Math.PI - f.aim;
    ctx.rotate(Math.max(-0.9, Math.min(0.9, localAim)));
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, -6, 24, 5);
    ctx.fillRect(0, 1, 24, 5);
    ctx.fillStyle = "#38d97c";
    ctx.fillRect(2, -3, 10, 6);
    ctx.restore();
  } else {
    // === HUMAN FIGHTER SILHOUETTES ===
    // Legs
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-8 + legSwing * 0.5, -18, 6, 18);
    ctx.fillRect(2 - legSwing * 0.5, -18, 6, 18);

    // Cape for Deadeye
    if (f.fighterId === "deadeye") {
      ctx.fillStyle = "#0369a1";
      ctx.beginPath();
      ctx.moveTo(-6, -38);
      ctx.lineTo(-20 - Math.abs(f.vx) * 0.02, -12);
      ctx.lineTo(-6, -16);
      ctx.closePath();
      ctx.fill();
    }

    // Torso
    ctx.fillStyle = f.color || spec.color;
    ctx.fillRect(-10, -40, 20, 23);
    ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
    ctx.fillRect(-10, -25, 20, 6);

    // Head
    ctx.fillStyle = "#fde6c8";
    ctx.beginPath();
    ctx.arc(0, -48, 9, 0, Math.PI * 2);
    ctx.fill();

    // Class headgear
    if (f.fighterId === "deadeye") {
      ctx.fillStyle = "#0c4a6e";
      ctx.beginPath();
      ctx.arc(0, -50, 10, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(2, -50, 8, 4);
    } else if (f.fighterId === "arsenal") {
      ctx.fillStyle = "#be123c";
      ctx.fillRect(-10, -55, 20, 5);
      ctx.fillStyle = "#111827";
      ctx.fillRect(1, -50, 8, 3);
    } else if (f.fighterId === "commander") {
      ctx.fillStyle = "#b45309";
      ctx.beginPath();
      ctx.ellipse(-1, -56, 11, 5, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(4, -57, 4, 4);
    } else {
      // Titan Pilot helmet
      ctx.fillStyle = "#065f46";
      ctx.beginPath();
      ctx.arc(0, -49, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(2, -52, 8, 5);
    }

    // Weapon in hand
    ctx.save();
    ctx.translate(4, -32);
    const localAim = f.facing === 1 ? f.aim : Math.PI - f.aim;
    ctx.rotate(Math.max(-1.0, Math.min(1.0, localAim)));
    if (f.fighterId === "deadeye") {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-4, -3, 32, 5);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(6, -6, 9, 3);
      // Red sniper laser sightline
      ctx.strokeStyle = "rgba(239, 68, 68, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(28, -1);
      ctx.lineTo(150, -1);
      ctx.stroke();
    } else if (f.fighterId === "arsenal") {
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(-2, -4, 18, 6);
      ctx.fillStyle = "#ff4d6d";
      ctx.fillRect(10, -3, 6, 4);
    } else if (f.fighterId === "commander") {
      ctx.fillStyle = "#334155";
      ctx.fillRect(-3, -3, 22, 6);
      ctx.fillStyle = "#ffd166";
      ctx.fillRect(6, -5, 6, 3);
    } else {
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, -4, 16, 6);
      ctx.fillStyle = "#38d97c";
      ctx.fillRect(8, -3, 6, 3);
    }
    ctx.restore();
  }

  // Hit flash tint
  if (f.hitFlash > 0) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fillRect(-16, -62, 32, 64);
  }
  ctx.restore();

  // Floating Name + HP Bar above fighter
  const barY = isMech ? -130 : -74;
  ctx.font = "800 12px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(8, 12, 24, 0.88)";
  const label = isMech ? `🤖 ${f.name} [MECH]` : f.name;
  ctx.strokeText(label, 0, barY - 9);
  ctx.fillStyle = f.isSelf ? "#fef08a" : "#f8fafc";
  ctx.fillText(label, 0, barY - 9);

  const bw = isMech ? 66 : 48;
  ctx.fillStyle = "rgba(10, 15, 28, 0.78)";
  ctx.fillRect(-bw / 2 - 1, barY - 4, bw + 2, 8);
  const ratio = Math.max(0, Math.min(1, f.hp / f.maxHp));
  ctx.fillStyle = ratio > 0.5 ? "#38d97c" : ratio > 0.25 ? "#ffd166" : "#ff4d6d";
  ctx.fillRect(-bw / 2, barY - 3, bw * ratio, 6);

  ctx.restore();
}
