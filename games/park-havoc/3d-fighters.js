// Park Havoc 3D — Articulated Low-Poly 3D Fighters & Giant Transformer Mech Suit
import * as THREE from "./vendor/three.module.min.js";

export const FIGHTER_ORDER = ["deadeye", "arsenal", "commander", "titan"];

export const FIGHTERS = {
  deadeye: {
    id: "deadeye",
    name: "Deadeye",
    role: "Sniper",
    icon: "🎯",
    maxHp: 110,
    speed: 14.5,
    jumpVel: 11.8,
    color: "#38bdf8",
    coatColor: "#334155",
    accent: "#ef4444",
    desc: "Red-laser sniper with Scope zoom, shotgun, bouncing frag grenade & Orbital Railshot.",
    moves: [
      { id: "sniper", name: "Sniper", icon: "🎯", cd: 0.95, dmg: 34, key: "1 / LMB" },
      { id: "shotgun", name: "Shotgun", icon: "💥", cd: 1.25, dmg: 26, key: "2 / Q" },
      { id: "grenade", name: "Frag", icon: "💣", cd: 2.2, dmg: 32, key: "3 / E" },
      { id: "railshot", name: "Railshot", icon: "⚡", cd: 0, dmg: 54, ult: true, key: "4 / R" },
    ],
  },
  arsenal: {
    id: "arsenal",
    name: "Arsenal",
    role: "Special Guns",
    icon: "🔫",
    maxHp: 120,
    speed: 15.2,
    jumpVel: 12.2,
    color: "#ff9f1c",
    coatColor: "#7c2d12",
    accent: "#38bdf8",
    desc: "Dual plasma blasters, heavy buckshot, smoking bazooka rocket & Hyper Gunstorm.",
    moves: [
      { id: "plasma", name: "Plasma", icon: "🔫", cd: 0.24, dmg: 13, key: "1 / LMB" },
      { id: "buckshot", name: "Buckshot", icon: "🔥", cd: 1.15, dmg: 30, key: "2 / Q" },
      { id: "bazooka", name: "Bazooka", icon: "🚀", cd: 2.1, dmg: 38, key: "3 / E" },
      { id: "gunstorm", name: "Gunstorm", icon: "🌋", cd: 0, dmg: 60, ult: true, key: "4 / R" },
    ],
  },
  commander: {
    id: "commander",
    name: "Commander",
    role: "Airstrike & Nuke",
    icon: "☢️",
    maxHp: 115,
    speed: 14.0,
    jumpVel: 11.6,
    color: "#38d97c",
    coatColor: "#1e3a5f",
    accent: "#ffd166",
    desc: "Tactical burst, 3D Fighter Jet Air Strike, 3-Missile Salvo & Tactical Nuke.",
    moves: [
      { id: "rifle", name: "Burst", icon: "🔫", cd: 0.42, dmg: 16, key: "1 / LMB" },
      { id: "airstrike", name: "Air Strike", icon: "✈️", cd: 4.5, dmg: 44, key: "2 / Q" },
      { id: "missiles", name: "Missiles", icon: "🚀", cd: 3.2, dmg: 36, key: "3 / E" },
      { id: "nuke", name: "TAC NUKE", icon: "☢️", cd: 0, dmg: 76, ult: true, key: "4 / R" },
    ],
  },
  titan: {
    id: "titan",
    name: "Titan",
    role: "Giant Mech Suit",
    icon: "🤖",
    maxHp: 145,
    speed: 13.5,
    mechSpeed: 11.2,
    jumpVel: 11.5,
    mechJumpVel: 13.2,
    color: "#c084fc",
    coatColor: "#312e81",
    accent: "#22d3ee",
    desc: "Transform on demand into a 2x Giant Transformer Mech Suit with 40% armor & Jet Stomp!",
    moves: [
      { id: "autocannon", name: "Autocannon", icon: "🤖", cd: 0.34, dmg: 17, key: "1 / LMB" },
      { id: "micromissiles", name: "Missiles", icon: "🚀", cd: 2.6, dmg: 34, key: "2 / Q" },
      { id: "jetstomp", name: "Jet Stomp", icon: "⚡", cd: 3.4, dmg: 40, key: "3 / E" },
      { id: "overdrive", name: "Overdrive", icon: "🌟", cd: 0, dmg: 64, ult: true, key: "4 / R" },
    ],
  },
};

function createHudSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 0.9, 1);
  return { sprite, canvas, ctx, tex };
}

export function createFighterMesh(fighterId, colorHex, name, isSelf = false) {
  const def = FIGHTERS[fighterId] || FIGHTERS.deadeye;
  const root = new THREE.Group();

  const primaryMat = new THREE.MeshStandardMaterial({ color: colorHex || def.color, roughness: 0.55, metalness: 0.15, flatShading: true });
  const coatMat = new THREE.MeshStandardMaterial({ color: def.coatColor, roughness: 0.7, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: "#f1c29b", roughness: 0.75, flatShading: true });
  const darkMat = new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.5, metalness: 0.4, flatShading: true });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accent,
    emissive: def.accent,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });

  // ---- Humanoid Fighter Group ----
  const humanGroup = new THREE.Group();
  root.add(humanGroup);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.24, 0.9, 0);
  const legGeo = new THREE.BoxGeometry(0.32, 0.9, 0.34);
  const llMesh = new THREE.Mesh(legGeo, darkMat);
  llMesh.position.y = -0.45;
  leftLeg.add(llMesh);
  humanGroup.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.24, 0.9, 0);
  const rlMesh = new THREE.Mesh(legGeo, darkMat);
  rlMesh.position.y = -0.45;
  rightLeg.add(rlMesh);
  humanGroup.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.05, 0.56), coatMat);
  torso.position.y = 1.42;
  humanGroup.add(torso);

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.55, 0.62), primaryMat);
  chestPlate.position.y = 1.5;
  humanGroup.add(chestPlate);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.58, 0.58), skinMat);
  head.position.y = 2.26;
  humanGroup.add(head);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.28, 0.66), primaryMat);
  helmet.position.set(0, 2.52, -0.02);
  humanGroup.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.12), accentMat);
  visor.position.set(0, 2.28, -0.28);
  humanGroup.add(visor);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.62, 1.82, 0);
  const armMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, 0.3), primaryMat);
  armMeshL.position.y = -0.35;
  leftArm.add(armMeshL);
  humanGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.62, 1.82, 0);
  const armMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, 0.3), primaryMat);
  armMeshR.position.y = -0.35;
  rightArm.add(armMeshR);
  humanGroup.add(rightArm);

  // Signature weapon on right arm (pointing along -Z = forward)
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.25, -0.45);
  rightArm.add(weaponGroup);

  let laserBeam = null;
  if (fighterId === "deadeye") {
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 1.55), darkMat);
    rifle.position.z = -0.45;
    weaponGroup.add(rifle);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.45, 6), primaryMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.15, -0.3);
    weaponGroup.add(scope);

    // Glowing red sniper laser sightline
    const lGeo = new THREE.CylinderGeometry(0.018, 0.018, 38, 4);
    lGeo.rotateX(Math.PI / 2);
    const lMat = new THREE.MeshBasicMaterial({ color: "#ff2a4b", transparent: true, opacity: 0.45 });
    laserBeam = new THREE.Mesh(lGeo, lMat);
    laserBeam.position.set(0, 0.02, -20);
    weaponGroup.add(laserBeam);
  } else if (fighterId === "arsenal") {
    const gunR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.85), darkMat);
    gunR.position.z = -0.25;
    weaponGroup.add(gunR);
    const tipR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.16), accentMat);
    tipR.position.z = -0.7;
    weaponGroup.add(tipR);
    // Shoulder bazooka pack
    const zooka = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.3, 8), primaryMat);
    zooka.rotation.x = Math.PI / 2;
    zooka.position.set(-0.45, 2.02, 0.15);
    humanGroup.add(zooka);
  } else if (fighterId === "commander") {
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 1.05), darkMat);
    rifle.position.z = -0.35;
    weaponGroup.add(rifle);
    // Radio pack + antenna
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.34), darkMat);
    pack.position.set(0, 1.5, 0.42);
    humanGroup.add(pack);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 5), accentMat);
    ant.position.set(-0.18, 2.35, 0.45);
    humanGroup.add(ant);
  } else {
    // Titan Pilot
    const carbine = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.9), darkMat);
    carbine.position.z = -0.3;
    weaponGroup.add(carbine);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), accentMat);
    core.position.set(0, 1.52, -0.33);
    humanGroup.add(core);
  }

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0, -1.15);
  weaponGroup.add(muzzleAnchor);

  // ---- Giant Transformer Mech Suit Group (2x height ~ 4.7m tall!) ----
  const mechGroup = new THREE.Group();
  mechGroup.visible = false;
  root.add(mechGroup);

  const mechArmor = new THREE.MeshStandardMaterial({ color: "#475569", roughness: 0.4, metalness: 0.55, flatShading: true });
  const mechTrim = new THREE.MeshStandardMaterial({ color: colorHex || "#c084fc", roughness: 0.42, metalness: 0.45, flatShading: true });
  const mechGlow = new THREE.MeshStandardMaterial({
    color: "#22d3ee",
    emissive: "#06b6d4",
    emissiveIntensity: 1.4,
    roughness: 0.15,
  });

  const mLeftLeg = new THREE.Group();
  mLeftLeg.position.set(-0.72, 1.9, 0);
  const mLegBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.9, 0.85), mechArmor);
  mLegBox.position.y = -0.95;
  mLeftLeg.add(mLegBox);
  const mFootL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 1.25), mechTrim);
  mFootL.position.set(0, -1.78, -0.15);
  mLeftLeg.add(mFootL);
  mechGroup.add(mLeftLeg);

  const mRightLeg = new THREE.Group();
  mRightLeg.position.set(0.72, 1.9, 0);
  const mLegBoxR = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.9, 0.85), mechArmor);
  mLegBoxR.position.y = -0.95;
  mRightLeg.add(mLegBoxR);
  const mFootR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 1.25), mechTrim);
  mFootR.position.set(0, -1.78, -0.15);
  mRightLeg.add(mFootR);
  mechGroup.add(mRightLeg);

  const mTorso = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.05, 1.5), mechArmor);
  mTorso.position.y = 2.95;
  mechGroup.add(mTorso);

  const mShoulderL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.9, 1.15), mechTrim);
  mShoulderL.position.set(-1.55, 3.85, 0);
  mechGroup.add(mShoulderL);

  const mShoulderR = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.9, 1.15), mechTrim);
  mShoulderR.position.set(1.55, 3.85, 0);
  mechGroup.add(mShoulderR);

  // Shoulder Micro-Missile Pods
  const podL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.85), darkMat);
  podL.position.set(-1.55, 4.5, -0.1);
  mechGroup.add(podL);
  const podR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.85), darkMat);
  podR.position.set(1.55, 4.5, -0.1);
  mechGroup.add(podR);

  // Glowing Cyan Arc-Reactor Chest Core
  const mCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), mechGlow);
  mCore.position.set(0, 3.05, -0.78);
  mechGroup.add(mCore);

  // Armored RoboCop/Transformer Head + Glowing Visor
  const mHead = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.82, 0.95), mechTrim);
  mHead.position.y = 4.38;
  mechGroup.add(mHead);
  const mVisor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.16), mechGlow);
  mVisor.position.set(0, 4.42, -0.46);
  mechGroup.add(mVisor);

  // Twin Arm Autocannons
  const mArmL = new THREE.Group();
  mArmL.position.set(-1.62, 3.35, 0);
  const mCannonL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.58, 2.2), darkMat);
  mCannonL.position.set(0, -0.4, -0.9);
  mArmL.add(mCannonL);
  mechGroup.add(mArmL);

  const mArmR = new THREE.Group();
  mArmR.position.set(1.62, 3.35, 0);
  const mCannonR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.58, 2.2), darkMat);
  mCannonR.position.set(0, -0.4, -0.9);
  mArmR.add(mCannonR);
  mechGroup.add(mArmR);

  const mechMuzzle = new THREE.Object3D();
  mechMuzzle.position.set(0, -0.4, -2.1);
  mArmR.add(mechMuzzle);

  // Jetpack Thrusters on back
  for (const jx of [-0.55, 0.55]) {
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.35, 8), darkMat);
    jet.position.set(jx, 2.95, 0.95);
    mechGroup.add(jet);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.75, 6), mechGlow);
    flame.rotation.x = Math.PI;
    flame.position.set(jx, 1.95, 0.95);
    mechGroup.add(flame);
  }

  // Spawn Shield Bubble
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(1.75, 14, 10),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.22, wireframe: true })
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

  // Floating Name + HP Bar above enemies / remote players
  let hud = null;
  if (!isSelf) {
    hud = createHudSprite();
    hud.sprite.position.y = 3.35;
    root.add(hud.sprite);
  }

  let isMech = false;
  let walkPhase = 0;

  function updateHud(hp, maxHp, label, mechOn) {
    if (!hud) return;
    const { ctx, canvas, tex, sprite } = hud;
    sprite.position.y = mechOn ? 5.65 : 3.35;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "rgba(11, 19, 34, 0.82)";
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
      shield.scale.setScalar(isMech ? 1.8 : 1.0);
      shield.position.y = isMech ? 2.5 : 1.4;
    },
    setLaserVisible(v) {
      if (laserBeam) laserBeam.visible = Boolean(v);
    },
    setSpawnShield(v) {
      shield.visible = Boolean(v);
    },
    animate(dt, horizSpeed, isGrounded, recoil, aimPitch) {
      if (horizSpeed > 0.5 && isGrounded) {
        walkPhase += dt * (isMech ? 6.5 : 11.5);
        const swing = Math.sin(walkPhase) * (isMech ? 0.35 : 0.6);
        leftLeg.rotation.x = swing;
        rightLeg.rotation.x = -swing;
        mLeftLeg.rotation.x = swing;
        mRightLeg.rotation.x = -swing;
        leftArm.rotation.x = -swing * 0.6;
      } else {
        leftLeg.rotation.x *= 0.8;
        rightLeg.rotation.x *= 0.8;
        mLeftLeg.rotation.x *= 0.8;
        mRightLeg.rotation.x *= 0.8;
        leftArm.rotation.x *= 0.8;
      }
      const pitchClamp = Math.max(-0.65, Math.min(0.65, aimPitch || 0));
      rightArm.rotation.x = pitchClamp + (recoil || 0) * 0.28;
      mArmL.rotation.x = pitchClamp + (recoil || 0) * 0.35;
      mArmR.rotation.x = pitchClamp + (recoil || 0) * 0.35;
    },
    updateHud,
    getMuzzleWorldPos(out) {
      root.updateMatrixWorld(true);
      return (isMech ? mechMuzzle : muzzleAnchor).getWorldPosition(out);
    },
  };
}
