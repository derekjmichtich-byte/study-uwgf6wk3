// Park Havoc 3D v1.3.0 — Sculpted Faceted Hero, Oversized 3D Scoped Sniper & Sunlit Gunmetal/Orange Transformer Mech Suit
import * as THREE from "./vendor/three.module.min.js";
import { createArmorTexture, createVfxTextures } from "./3d-textures.js";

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
    color: "#3f4678",
    coatColor: "#262b42",
    accent: "#38bdf8",
    desc: "Scoped bipod sniper rifle with red laser, shotgun, frag grenade & Orbital Railshot.",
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
    color: "#d95b26",
    coatColor: "#3b1d14",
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
    color: "#2b7a6c",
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
    color: "#f5821f",
    coatColor: "#334155",
    accent: "#38bdf8",
    desc: "Transform on demand into a chunky sunlit Armored Transformer Mech with 40% armor & Jet Stomp!",
    moves: [
      { id: "autocannon", name: "Autocannon", icon: "🤖", cd: 0.3, dmg: 18, key: "1 / LMB" },
      { id: "micromissiles", name: "Missiles", icon: "🚀", cd: 2.5, dmg: 36, key: "2 / Q" },
      { id: "jetstomp", name: "Jet Stomp", icon: "⚡", cd: 3.2, dmg: 42, key: "3 / E" },
      { id: "overdrive", name: "Overdrive", icon: "🌟", cd: 0, dmg: 66, ult: true, key: "4 / R" },
    ],
  },
};

let sharedArmorTex = null;
let sharedFlareTex = null;
function getArmorTex() {
  if (!sharedArmorTex) sharedArmorTex = createArmorTexture();
  return sharedArmorTex;
}
function getFlareTex() {
  if (!sharedFlareTex) sharedFlareTex = createVfxTextures().flareTex;
  return sharedFlareTex;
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

  const shirtMat = new THREE.MeshStandardMaterial({ color: colorHex || def.color, roughness: 0.62, metalness: 0.08, flatShading: true });
  const vestMat = new THREE.MeshStandardMaterial({ color: "#2d323c", roughness: 0.68, metalness: 0.18, flatShading: true });
  const strapMat = new THREE.MeshStandardMaterial({ color: "#4a4f59", roughness: 0.58, metalness: 0.25, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: "#d69a6c", roughness: 0.66, flatShading: true });
  const hairMat = new THREE.MeshStandardMaterial({ color: "#4a301d", roughness: 0.82, flatShading: true });
  const gunMat = new THREE.MeshStandardMaterial({ color: "#323944", roughness: 0.36, metalness: 0.68, flatShading: true });
  const gunDarkMat = new THREE.MeshStandardMaterial({ color: "#1d2229", roughness: 0.44, metalness: 0.52, flatShading: true });
  const lensMat = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    emissive: "#0284c7",
    emissiveIntensity: 1.4,
    roughness: 0.1,
    metalness: 0.8,
  });

  // ---- Truly Sculpted Low-Poly Hero (Synty/Polygon Style — Built for Close-Up Right-Shoulder Framing!) ----
  const humanGroup = new THREE.Group();
  root.add(humanGroup);

  const legGeo = new THREE.CylinderGeometry(0.19, 0.14, 0.96, 7);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.22, 0.96, 0);
  const llM = new THREE.Mesh(legGeo, vestMat); llM.position.y = -0.48; leftLeg.add(llM);
  humanGroup.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.22, 0.96, 0);
  const rlM = new THREE.Mesh(legGeo, vestMat); rlM.position.y = -0.48; rightLeg.add(rlM);
  humanGroup.add(rightLeg);

  // Sculpted athletic V-taper torso + layered tactical vest + buckled shoulder straps (Mockup #3!)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.34, 1.08, 8), shirtMat);
  torso.position.y = 1.5;
  torso.scale.set(1.18, 1, 0.74);
  humanGroup.add(torso);

  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.38, 0.88, 8), vestMat);
  vest.position.y = 1.52;
  vest.scale.set(1.12, 1, 0.82);
  humanGroup.add(vest);

  // Sleek crossed tactical back harness (no boxy backpack!)
  const crossA = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.06), strapMat);
  crossA.position.set(0, 1.58, 0.33); crossA.rotation.z = 0.35; humanGroup.add(crossA);
  const crossB = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.06), strapMat);
  crossB.position.set(0, 1.58, 0.33); crossB.rotation.z = -0.35; humanGroup.add(crossB);

  for (const sx of [-0.26, 0.26]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.56), strapMat);
    strap.position.set(sx, 1.76, 0.04);
    humanGroup.add(strap);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.1), gunMat);
    buckle.position.set(sx, 1.72, 0.34);
    humanGroup.add(buckle);
  }

  // Broad sculpted shoulders
  for (const sx of [-0.56, 0.56]) {
    const deltoid = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), shirtMat);
    deltoid.position.set(sx, 1.88, 0);
    deltoid.scale.set(1.15, 0.92, 1.02);
    humanGroup.add(deltoid);
  }

  // Neck + Sculpted Faceted Head + Styled Hair Cap + Wrap-Around Tactical Sunglasses
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.26, 7), skinMat);
  neck.position.y = 2.08;
  humanGroup.add(neck);

  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), skinMat);
  head.position.set(0, 2.38, -0.02);
  head.scale.set(0.88, 1.08, 0.96);
  humanGroup.add(head);

  const hairTop = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), hairMat);
  hairTop.position.set(0, 2.52, 0.04);
  hairTop.scale.set(0.94, 0.72, 1.04);
  humanGroup.add(hairTop);

  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.13, 0.22), gunDarkMat);
  shades.position.set(0, 2.39, -0.24);
  humanGroup.add(shades);

  // Left support arm reaching forward under the weapon barrel (Mockup #3 aim pose!)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.56, 1.82, -0.05);
  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.56, 7), shirtMat);
  lUpper.position.set(0.06, -0.18, -0.18);
  lUpper.rotation.set(0.85, 0, 0.35);
  leftArm.add(lUpper);
  const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.58, 7), skinMat);
  lFore.position.set(0.32, -0.14, -0.64);
  lFore.rotation.set(1.35, 0, 0.48);
  leftArm.add(lFore);
  const lGlove = new THREE.Mesh(new THREE.DodecahedronGeometry(0.115, 0), vestMat);
  lGlove.position.set(0.52, -0.06, -0.94);
  leftArm.add(lGlove);
  humanGroup.add(leftArm);

  // Right weapon arm holding the detailed oversized 3D weapon cleanly forward!
  const rightArm = new THREE.Group();
  rightArm.position.set(0.54, 1.82, -0.04);
  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.52, 7), shirtMat);
  rUpper.position.set(-0.04, -0.18, -0.14);
  rUpper.rotation.x = 0.72;
  rightArm.add(rUpper);
  const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.48, 7), skinMat);
  rFore.position.set(-0.08, -0.22, -0.46);
  rFore.rotation.x = 1.42;
  rightArm.add(rFore);
  const rGlove = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), vestMat);
  rGlove.position.set(-0.1, -0.2, -0.66);
  rightArm.add(rGlove);
  humanGroup.add(rightArm);

  // Detailed Oversized 3D Signature Weapon positioned prominently across foreground aim-line (Mockup #3!)
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(-0.46, 0.04, -0.68);
  weaponGroup.rotation.set(0.02, 0.16, 0.0);
  weaponGroup.scale.setScalar(1.32);
  rightArm.add(weaponGroup);

  let laserBeam = null;
  if (fighterId === "deadeye") {
    // Detailed Mockup #3 Tactical Sniper Rifle (receiver, fluted barrel, suppressor, oversized scope w/ turrets & cyan lens, magazine, folding bipod!)
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.58), gunDarkMat);
    stock.position.set(0, -0.04, 0.36);
    weaponGroup.add(stock);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.92), gunMat);
    receiver.position.set(0, 0, -0.26);
    weaponGroup.add(receiver);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.24), gunDarkMat);
    mag.position.set(0, -0.24, -0.34);
    mag.rotation.x = 0.18;
    weaponGroup.add(mag);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 1.3, 8), gunMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, -1.26);
    weaponGroup.add(barrel);

    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.42, 8), gunDarkMat);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.05, -2.02);
    weaponGroup.add(suppressor);

    // Oversized Multi-Segment Tactical Scope
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.072, 0.68, 10), gunMat);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.24, -0.34);
    weaponGroup.add(scopeTube);

    const scopeBell = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.078, 0.24, 10), gunDarkMat);
    scopeBell.rotation.x = Math.PI / 2;
    scopeBell.position.set(0, 0.24, -0.74);
    weaponGroup.add(scopeBell);

    const scopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.04, 10), lensMat);
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(0, 0.24, -0.86);
    weaponGroup.add(scopeLens);

    const turretTop = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 8), gunDarkMat);
    turretTop.position.set(0, 0.34, -0.34);
    weaponGroup.add(turretTop);

    for (const rz of [-0.15, -0.52]) {
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.08), gunDarkMat);
      mount.position.set(0, 0.15, rz);
      weaponGroup.add(mount);
    }

    // Folding Twin Bipod Legs
    for (const bx of [-0.12, 0.12]) {
      const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.56, 6), gunDarkMat);
      bp.position.set(bx, -0.24, -1.1);
      bp.rotation.z = bx > 0 ? -0.32 : 0.32;
      weaponGroup.add(bp);
    }

    // Subtle crisp red laser sightline
    const lGeo = new THREE.CylinderGeometry(0.014, 0.014, 58, 4);
    lGeo.rotateX(Math.PI / 2);
    laserBeam = new THREE.Mesh(lGeo, new THREE.MeshBasicMaterial({ color: "#ff2a4b", transparent: true, opacity: 0.32 }));
    laserBeam.position.set(0, 0.05, -31);
    weaponGroup.add(laserBeam);
  } else if (fighterId === "arsenal") {
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 1.1), gunMat);
    gun.position.z = -0.36;
    weaponGroup.add(gun);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 8), lensMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = -0.96;
    weaponGroup.add(tip);
    const zooka = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 1.7, 8), shirtMat);
    zooka.rotation.x = Math.PI / 2;
    zooka.position.set(-0.48, 2.1, 0.12);
    humanGroup.add(zooka);
  } else if (fighterId === "commander") {
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 1.25), gunMat);
    rifle.position.z = -0.4;
    weaponGroup.add(rifle);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.22), lensMat);
    optic.position.set(0, 0.18, -0.32);
    weaponGroup.add(optic);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 5), lensMat);
    ant.position.set(-0.22, 2.48, 0.42);
    humanGroup.add(ant);
  } else {
    const carbine = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 1.15), gunMat);
    carbine.position.z = -0.38;
    weaponGroup.add(carbine);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), lensMat);
    core.position.set(0, 1.54, -0.38);
    humanGroup.add(core);
  }

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0.05, -2.15);
  weaponGroup.add(muzzleAnchor);

  // ---- CHUNKY SUNLIT ARMORED GIANT TRANSFORMER MECH SUIT (Mockup #3!) ----
  const mechGroup = new THREE.Group();
  mechGroup.visible = false;
  root.add(mechGroup);

  const mechArmor = new THREE.MeshStandardMaterial({
    color: "#9aa6b5",
    map: getArmorTex(),
    roughness: 0.34,
    metalness: 0.55,
    flatShading: true,
  });
  const mechSlate = new THREE.MeshStandardMaterial({
    color: "#606b7a",
    map: getArmorTex(),
    roughness: 0.4,
    metalness: 0.5,
    flatShading: true,
  });
  const mechOrange = new THREE.MeshStandardMaterial({
    color: "#f5821f",
    emissive: "#d95b00",
    emissiveIntensity: 0.35,
    roughness: 0.32,
    metalness: 0.3,
    flatShading: true,
  });
  const mechPlasmaCore = new THREE.MeshBasicMaterial({ color: "#e0f7ff" });
  const mechPlasmaHalo = new THREE.MeshBasicMaterial({
    color: "#00b4ff",
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Heavy articulated armored legs + beveled knee guards + wide mech feet
  const makeMechLeg = (sx) => {
    const leg = new THREE.Group();
    leg.position.set(sx * 1.05, 2.75, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.5, 1.2), mechArmor);
    thigh.position.y = -0.65;
    leg.add(thigh);
    const knee = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), mechSlate);
    knee.position.set(0, -1.35, -0.4);
    leg.add(knee);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.5, 1.32), mechArmor);
    shin.position.y = -2.0;
    leg.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.56, 1.9), mechSlate);
    foot.position.set(0, -2.55, -0.25);
    leg.add(foot);
    return leg;
  };
  const mLeftLeg = makeMechLeg(-1);
  const mRightLeg = makeMechLeg(1);
  mechGroup.add(mLeftLeg, mRightLeg);

  // Pelvis + Broad Beveled Armored Torso + Bold Faceted Orange Chest Core (Mockup #3!)
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 1.65), mechSlate);
  pelvis.position.y = 2.85;
  mechGroup.add(pelvis);

  const mTorso = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.4, 2.6, 6), mechArmor);
  mTorso.position.y = 4.45;
  mTorso.scale.set(1.2, 1, 0.85);
  mechGroup.add(mTorso);

  const orangeChest = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.62, 0.78), mechOrange);
  orangeChest.position.set(0, 4.5, -1.24);
  mechGroup.add(orangeChest);

  // Layered Angled Shoulder Pauldrons
  for (const sx of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.45, 1.85), mechArmor);
    pauldron.position.set(sx * 2.48, 5.45, 0);
    pauldron.rotation.z = sx * -0.18;
    mechGroup.add(pauldron);

    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 1.15), mechSlate);
    pod.position.set(sx * 2.25, 6.38, -0.1);
    mechGroup.add(pod);
  }

  // Armored Transformer Head + Glowing Orange Visor Slit
  const mHead = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.05, 1.18), mechArmor);
  mHead.position.y = 6.28;
  mechGroup.add(mHead);
  const mVisor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.18), mechOrange);
  mVisor.position.set(0, 6.32, -0.58);
  mechGroup.add(mVisor);

  // Dual Forearm Plasma Cannons with Blinding Glowing Cyan-Blue Muzzle Beams & Lens Flare Sprites!
  const flareTex = getFlareTex();
  const makeMechArm = (sx) => {
    const arm = new THREE.Group();
    arm.position.set(sx * 2.6, 4.75, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.35, 1.05), mechSlate);
    upper.position.y = -0.5;
    arm.add(upper);
    const cannon = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.12, 2.9), mechArmor);
    cannon.position.set(0, -0.85, -1.25);
    arm.add(cannon);

    // Bright white-core + electric-blue plasma jet + lens flare sprite (matching Mockup #3!)
    const jetCore = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.6, 8), mechPlasmaCore);
    jetCore.rotation.x = -Math.PI / 2;
    jetCore.position.set(0, -0.85, -3.7);
    arm.add(jetCore);

    const jetHalo = new THREE.Mesh(new THREE.ConeGeometry(0.62, 3.3, 8), mechPlasmaHalo);
    jetHalo.rotation.x = -Math.PI / 2;
    jetHalo.position.set(0, -0.85, -3.9);
    arm.add(jetHalo);

    const flare = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: flareTex, color: 0x38bdf8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    flare.scale.set(3.4, 3.4, 1);
    flare.position.set(0, -0.85, -2.85);
    arm.add(flare);

    return arm;
  };
  const mArmL = makeMechArm(-1);
  const mArmR = makeMechArm(1);
  mechGroup.add(mArmL, mArmR);

  const mechMuzzle = new THREE.Object3D();
  mechMuzzle.position.set(0, -0.85, -3.4);
  mArmR.add(mechMuzzle);

  // Rear Twin Jetpack Thrusters
  for (const jx of [-0.78, 0.78]) {
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 1.85, 8), mechSlate);
    jet.position.set(jx, 4.45, 1.3);
    mechGroup.add(jet);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.1, 6), mechPlasmaHalo);
    flame.rotation.x = Math.PI;
    flame.position.set(jx, 3.05, 1.3);
    mechGroup.add(flame);
  }

  // Subtle Spawn Shield Ground Ring (NEVER an ugly wireframe cage!)
  const shieldRing = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.35, 24),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  shieldRing.rotation.x = -Math.PI / 2;
  shieldRing.position.y = 0.08;
  shieldRing.visible = false;
  root.add(shieldRing);

  root.traverse((obj) => {
    if (obj.isMesh && obj !== laserBeam && obj !== shieldRing && obj.material !== mechPlasmaCore && obj.material !== mechPlasmaHalo) {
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
    sprite.position.y = mechOn ? 7.8 : 3.5;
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
      shieldRing.scale.setScalar(isMech ? 2.2 : 1.0);
    },
    setLaserVisible(v) { if (laserBeam) laserBeam.visible = Boolean(v); },
    setSpawnShield(v) { shieldRing.visible = Boolean(v); },
    animate(dt, horizSpeed, isGrounded, recoil, aimPitch) {
      if (horizSpeed > 0.5 && isGrounded) {
        walkPhase += dt * (isMech ? 5.8 : 12.0);
        const swing = Math.sin(walkPhase) * (isMech ? 0.34 : 0.6);
        leftLeg.rotation.x = swing;
        rightLeg.rotation.x = -swing;
        mLeftLeg.rotation.x = swing;
        mRightLeg.rotation.x = -swing;
      } else {
        leftLeg.rotation.x *= 0.8;
        rightLeg.rotation.x *= 0.8;
        mLeftLeg.rotation.x *= 0.8;
        mRightLeg.rotation.x *= 0.8;
      }
      const pitchClamp = Math.max(-0.65, Math.min(0.65, aimPitch || 0));
      rightArm.rotation.x = pitchClamp + (recoil || 0) * 0.22;
      mArmL.rotation.x = pitchClamp + (recoil || 0) * 0.28;
      mArmR.rotation.x = pitchClamp + (recoil || 0) * 0.28;
    },
    updateHud,
    getMuzzleWorldPos(out) {
      root.updateMatrixWorld(true);
      return (isMech ? mechMuzzle : muzzleAnchor).getWorldPosition(out);
    },
  };
}
