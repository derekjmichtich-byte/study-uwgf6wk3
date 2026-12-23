// Park Havoc 3D v1.2.0 — Sculpted Low-Poly Fighters & Chunky Armored Transformer Mech Suit
import * as THREE from "./vendor/three.module.min.js";
import { createArmorTexture } from "./3d-textures.js";

export const FIGHTER_ORDER = ["deadeye", "arsenal", "commander", "titan"];

export const FIGHTERS = {
  deadeye: {
    id: "deadeye",
    name: "Deadeye",
    role: "Sniper",
    icon: "🎯",
    maxHp: 110,
    speed: 17.5,
    sprintSpeed: 24.5,
    jumpVel: 12.6,
    color: "#3b4d7a",
    coatColor: "#2e3654",
    accent: "#38bdf8",
    desc: "Scoped sniper rifle with bipod & red laser, shotgun, frag grenade & Orbital Railshot.",
    moves: [
      { id: "sniper", name: "Sniper", icon: "🎯", cd: 0.9, dmg: 36, key: "1 / LMB" },
      { id: "shotgun", name: "Shotgun", icon: "💥", cd: 1.2, dmg: 28, key: "2 / Q" },
      { id: "grenade", name: "Frag", icon: "💣", cd: 2.1, dmg: 34, key: "3 / E" },
      { id: "railshot", name: "Railshot", icon: "⚡", cd: 0, dmg: 56, ult: true, key: "4 / R" },
    ],
  },
  arsenal: {
    id: "arsenal",
    name: "Arsenal",
    role: "Special Guns",
    icon: "🔫",
    maxHp: 120,
    speed: 18.2,
    sprintSpeed: 25.5,
    jumpVel: 13.0,
    color: "#ea580c",
    coatColor: "#431407",
    accent: "#38bdf8",
    desc: "Dual plasma blasters, buckshot, heavy bazooka rocket & Hyper Gunstorm.",
    moves: [
      { id: "plasma", name: "Plasma", icon: "🔫", cd: 0.22, dmg: 14, key: "1 / LMB" },
      { id: "buckshot", name: "Buckshot", icon: "🔥", cd: 1.15, dmg: 30, key: "2 / Q" },
      { id: "bazooka", name: "Bazooka", icon: "🚀", cd: 2.0, dmg: 40, key: "3 / E" },
      { id: "gunstorm", name: "Gunstorm", icon: "🌋", cd: 0, dmg: 62, ult: true, key: "4 / R" },
    ],
  },
  commander: {
    id: "commander",
    name: "Commander",
    role: "Airstrike & Nuke",
    icon: "☢️",
    maxHp: 115,
    speed: 17.0,
    sprintSpeed: 24.0,
    jumpVel: 12.4,
    color: "#2a9d8f",
    coatColor: "#1d3557",
    accent: "#ffd166",
    desc: "Tactical burst, Supersonic Jet Air Strike, 3-Missile Salvo & Tactical Nuke.",
    moves: [
      { id: "rifle", name: "Burst", icon: "🔫", cd: 0.38, dmg: 17, key: "1 / LMB" },
      { id: "airstrike", name: "Air Strike", icon: "✈️", cd: 4.5, dmg: 46, key: "2 / Q" },
      { id: "missiles", name: "Missiles", icon: "🚀", cd: 3.0, dmg: 38, key: "3 / E" },
      { id: "nuke", name: "TAC NUKE", icon: "☢️", cd: 0, dmg: 78, ult: true, key: "4 / R" },
    ],
  },
  titan: {
    id: "titan",
    name: "Titan",
    role: "Giant Mech Suit",
    icon: "🤖",
    maxHp: 145,
    speed: 16.5,
    sprintSpeed: 23.0,
    mechSpeed: 14.2,
    jumpVel: 12.2,
    mechJumpVel: 14.6,
    color: "#ff8c24",
    coatColor: "#334155",
    accent: "#38bdf8",
    desc: "Transform on demand into a chunky 2x Armored Transformer Mech with 40% armor & Jet Stomp!",
    moves: [
      { id: "autocannon", name: "Autocannon", icon: "🤖", cd: 0.3, dmg: 18, key: "1 / LMB" },
      { id: "micromissiles", name: "Missiles", icon: "🚀", cd: 2.5, dmg: 36, key: "2 / Q" },
      { id: "jetstomp", name: "Jet Stomp", icon: "⚡", cd: 3.2, dmg: 42, key: "3 / E" },
      { id: "overdrive", name: "Overdrive", icon: "🌟", cd: 0, dmg: 66, ult: true, key: "4 / R" },
    ],
  },
};

let sharedArmorTex = null;
function getArmorTex() {
  if (!sharedArmorTex) sharedArmorTex = createArmorTexture();
  return sharedArmorTex;
}

function createHudSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.8, 1.05, 1);
  return { sprite, canvas, ctx, tex };
}

export function createFighterMesh(fighterId, colorHex, name, isSelf = false) {
  const def = FIGHTERS[fighterId] || FIGHTERS.deadeye;
  const root = new THREE.Group();

  const shirtMat = new THREE.MeshStandardMaterial({ color: colorHex || def.color, roughness: 0.65, flatShading: true });
  const vestMat = new THREE.MeshStandardMaterial({ color: "#2b303a", roughness: 0.72, metalness: 0.15, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: "#dfa87c", roughness: 0.7, flatShading: true });
  const hairMat = new THREE.MeshStandardMaterial({ color: "#3b2718", roughness: 0.85, flatShading: true });
  const gunMat = new THREE.MeshStandardMaterial({ color: "#1e242c", roughness: 0.42, metalness: 0.55, flatShading: true });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accent,
    emissive: def.accent,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  // ---- Sculpted Low-Poly Humanoid Fighter ----
  const humanGroup = new THREE.Group();
  root.add(humanGroup);

  const legGeo = new THREE.CylinderGeometry(0.18, 0.15, 0.95, 6);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.24, 0.95, 0);
  const llM = new THREE.Mesh(legGeo, vestMat); llM.position.y = -0.47; leftLeg.add(llM);
  humanGroup.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.24, 0.95, 0);
  const rlM = new THREE.Mesh(legGeo, vestMat); rlM.position.y = -0.47; rightLeg.add(rlM);
  humanGroup.add(rightLeg);

  // Broad sculpted upper torso + tactical combat vest & shoulder straps (mockup look!)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 1.05, 7), shirtMat);
  torso.position.y = 1.48;
  torso.scale.set(1.15, 1, 0.78);
  humanGroup.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.88, 0.62), vestMat);
  vest.position.y = 1.5;
  humanGroup.add(vest);

  // Shoulder pads
  for (const sx of [-0.54, 0.54]) {
    const pad = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), shirtMat);
    pad.position.set(sx, 1.88, 0);
    pad.scale.set(1.1, 0.85, 1.0);
    humanGroup.add(pad);
  }

  // Sculpted faceted head + hair + dark tactical sunglasses
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), skinMat);
  head.position.y = 2.34;
  head.scale.set(0.92, 1.08, 0.96);
  humanGroup.add(head);

  const hair = new THREE.Mesh(new THREE.DodecahedronGeometry(0.37, 0), hairMat);
  hair.position.set(0, 2.48, 0.05);
  hair.scale.set(0.96, 0.72, 1.04);
  humanGroup.add(hair);

  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.2), gunMat);
  shades.position.set(0, 2.35, -0.26);
  humanGroup.add(shades);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.56, 1.82, 0);
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.82, 6), shirtMat);
  armL.position.y = -0.34;
  leftArm.add(armL);
  humanGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.56, 1.82, 0);
  const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.82, 6), skinMat);
  armR.position.set(0, -0.26, -0.18);
  armR.rotation.x = 0.9;
  rightArm.add(armR);
  humanGroup.add(rightArm);

  // Detailed 3D Signature Weapon pointing cleanly forward along -Z
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(-0.08, -0.2, -0.52);
  rightArm.add(weaponGroup);

  let laserBeam = null;
  if (fighterId === "deadeye") {
    // Detailed Scoped Sniper Rifle with bipod & blue lens (matching mockup!)
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.95), gunMat);
    receiver.position.z = -0.2;
    weaponGroup.add(receiver);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.35, 8), gunMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, -1.1);
    weaponGroup.add(barrel);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.56, 8), gunMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.19, -0.25);
    weaponGroup.add(scope);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 8), accentMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.19, -0.54);
    weaponGroup.add(lens);
    // Bipod legs
    for (const bx of [-0.08, 0.08]) {
      const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 5), gunMat);
      bp.position.set(bx, -0.18, -0.95);
      bp.rotation.z = bx > 0 ? -0.35 : 0.35;
      weaponGroup.add(bp);
    }
    // Red laser sightline
    const lGeo = new THREE.CylinderGeometry(0.018, 0.018, 55, 4);
    lGeo.rotateX(Math.PI / 2);
    laserBeam = new THREE.Mesh(lGeo, new THREE.MeshBasicMaterial({ color: "#ff2a4b", transparent: true, opacity: 0.42 }));
    laserBeam.position.set(0, 0.04, -29);
    weaponGroup.add(laserBeam);
  } else if (fighterId === "arsenal") {
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.95), gunMat);
    gun.position.z = -0.28;
    weaponGroup.add(gun);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 8), accentMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = -0.82;
    weaponGroup.add(tip);
    const zooka = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.55, 8), shirtMat);
    zooka.rotation.x = Math.PI / 2;
    zooka.position.set(-0.48, 2.08, 0.12);
    humanGroup.add(zooka);
  } else if (fighterId === "commander") {
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.24, 1.15), gunMat);
    rifle.position.z = -0.35;
    weaponGroup.add(rifle);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.78, 0.38), vestMat);
    pack.position.set(0, 1.52, 0.44);
    humanGroup.add(pack);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.35, 5), accentMat);
    ant.position.set(-0.2, 2.45, 0.46);
    humanGroup.add(ant);
  } else {
    const carbine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 1.0), gunMat);
    carbine.position.z = -0.32;
    weaponGroup.add(carbine);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), accentMat);
    core.position.set(0, 1.54, -0.35);
    humanGroup.add(core);
  }

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0.04, -1.55);
  weaponGroup.add(muzzleAnchor);

  // ---- Chunky Beveled Armored Giant Transformer Mech Suit (Mockup Silhouette!) ----
  const mechGroup = new THREE.Group();
  mechGroup.visible = false;
  root.add(mechGroup);

  const mechArmor = new THREE.MeshStandardMaterial({
    color: "#9aa6b5",
    map: getArmorTex(),
    roughness: 0.48,
    metalness: 0.16,
    flatShading: true,
  });
  const mechDark = new THREE.MeshStandardMaterial({ color: "#4c5868", roughness: 0.55, metalness: 0.16, flatShading: true });
  const mechOrange = new THREE.MeshStandardMaterial({
    color: "#f97316",
    emissive: "#c2410c",
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.35,
    flatShading: true,
  });
  const mechPlasma = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    emissive: "#0ea5e9",
    emissiveIntensity: 1.8,
    roughness: 0.1,
  });

  // Heavy articulated armored legs + knee guards + chunky feet
  const makeMechLeg = (sx) => {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.92, 2.35, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.3, 1.05), mechArmor);
    thigh.position.y = -0.55;
    leg.add(thigh);
    const knee = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), mechDark);
    knee.position.set(0, -1.15, -0.35);
    leg.add(knee);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.25, 1.15), mechArmor);
    shin.position.y = -1.72;
    leg.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.48, 1.65), mechDark);
    foot.position.set(0, -2.18, -0.22);
    leg.add(foot);
    return leg;
  };
  const mLeftLeg = makeMechLeg(-1);
  const mRightLeg = makeMechLeg(1);
  mechGroup.add(mLeftLeg, mRightLeg);

  // Pelvis + Broad Beveled Armored Torso + Bold Orange Chest Plate (matching mockup!)
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 1.45), mechDark);
  pelvis.position.y = 2.45;
  mechGroup.add(pelvis);

  const mTorso = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.25, 2.25, 6), mechArmor);
  mTorso.position.y = 3.8;
  mTorso.scale.set(1.18, 1, 0.82);
  mechGroup.add(mTorso);

  const orangeChest = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.35, 0.65), mechOrange);
  orangeChest.position.set(0, 3.85, -1.05);
  mechGroup.add(orangeChest);

  // Broad Angled Shoulder Pauldrons + Micro-Missile Pods
  for (const sx of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.25, 1.6), mechArmor);
    pauldron.position.set(sx * 2.15, 4.65, 0);
    pauldron.rotation.z = sx * -0.18;
    mechGroup.add(pauldron);

    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.65, 1.05), mechDark);
    pod.position.set(sx * 1.95, 5.45, -0.1);
    mechGroup.add(pod);
  }

  // Armored Transformer Head + Glowing Orange Visor
  const mHead = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.92, 1.05), mechArmor);
  mHead.position.y = 5.38;
  mechGroup.add(mHead);
  const mVisor = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.24, 0.18), mechOrange);
  mVisor.position.set(0, 5.42, -0.52);
  mechGroup.add(mVisor);

  // Twin Glowing-Blue-Muzzle Arm Plasma Cannons (matching mockup!)
  const makeMechArm = (sx) => {
    const arm = new THREE.Group();
    arm.position.set(sx * 2.25, 4.05, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.15, 0.92), mechDark);
    upper.position.y = -0.45;
    arm.add(upper);
    const cannon = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 2.55), mechArmor);
    cannon.position.set(0, -0.75, -1.1);
    arm.add(cannon);
    const muzzleGlow = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.35, 8), mechPlasma);
    muzzleGlow.rotation.x = -Math.PI / 2;
    muzzleGlow.position.set(0, -0.75, -2.75);
    arm.add(muzzleGlow);
    return arm;
  };
  const mArmL = makeMechArm(-1);
  const mArmR = makeMechArm(1);
  mechGroup.add(mArmL, mArmR);

  const mechMuzzle = new THREE.Object3D();
  mechMuzzle.position.set(0, -0.75, -2.9);
  mArmR.add(mechMuzzle);

  // Rear Twin Jetpack Thrusters
  for (const jx of [-0.68, 0.68]) {
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 1.65, 8), mechDark);
    jet.position.set(jx, 3.85, 1.15);
    mechGroup.add(jet);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.95, 6), mechPlasma);
    flame.rotation.x = Math.PI;
    flame.position.set(jx, 2.65, 1.15);
    mechGroup.add(flame);
  }

  // Spawn Shield Bubble
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(1.85, 14, 10),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.18, wireframe: true })
  );
  shield.position.y = 1.4;
  shield.visible = false;
  root.add(shield);

  root.traverse((obj) => {
    if (obj.isMesh && obj !== laserBeam && obj !== shield) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  let hud = null;
  if (!isSelf) {
    hud = createHudSprite();
    hud.sprite.position.y = 3.5;
    root.add(hud.sprite);
  }

  let isMech = false;
  let walkPhase = 0;

  function updateHud(hp, maxHp, label, mechOn) {
    if (!hud) return;
    const { ctx, canvas, tex, sprite } = hud;
    sprite.position.y = mechOn ? 6.85 : 3.5;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "rgba(11, 19, 34, 0.84)";
    ctx.beginPath();
    ctx.roundRect(8, 6, 240, 58, 12);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText((mechOn ? "🤖 " : "") + (label || name), 128, 30);

    const pct = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(22, 42, 212, 13);
    ctx.fillStyle = pct > 0.45 ? "#38d97c" : pct > 0.22 ? "#ffd166" : "#ff4d6d";
    ctx.fillRect(22, 42, Math.round(212 * pct), 13);
    tex.needsUpdate = true;
  }

  if (hud) updateHud(def.maxHp, def.maxHp, name, false);

  return {
    root,
    setMechMode(active) {
      isMech = Boolean(active);
      humanGroup.visible = !isMech;
      mechGroup.visible = isMech;
      shield.scale.setScalar(isMech ? 2.1 : 1.0);
      shield.position.y = isMech ? 3.2 : 1.4;
    },
    setLaserVisible(v) { if (laserBeam) laserBeam.visible = Boolean(v); },
    setSpawnShield(v) { shield.visible = Boolean(v); },
    animate(dt, horizSpeed, isGrounded, recoil, aimPitch) {
      if (horizSpeed > 0.5 && isGrounded) {
        walkPhase += dt * (isMech ? 6.0 : 12.0);
        const swing = Math.sin(walkPhase) * (isMech ? 0.36 : 0.62);
        leftLeg.rotation.x = swing;
        rightLeg.rotation.x = -swing;
        mLeftLeg.rotation.x = swing;
        mRightLeg.rotation.x = -swing;
        leftArm.rotation.x = -swing * 0.55;
      } else {
        leftLeg.rotation.x *= 0.8;
        rightLeg.rotation.x *= 0.8;
        mLeftLeg.rotation.x *= 0.8;
        mRightLeg.rotation.x *= 0.8;
        leftArm.rotation.x *= 0.8;
      }
      const pitchClamp = Math.max(-0.65, Math.min(0.65, aimPitch || 0));
      rightArm.rotation.x = pitchClamp + (recoil || 0) * 0.26;
      mArmL.rotation.x = pitchClamp + (recoil || 0) * 0.3;
      mArmR.rotation.x = pitchClamp + (recoil || 0) * 0.3;
    },
    updateHud,
    getMuzzleWorldPos(out) {
      root.updateMatrixWorld(true);
      return (isMech ? mechMuzzle : muzzleAnchor).getWorldPosition(out);
    },
  };
}
