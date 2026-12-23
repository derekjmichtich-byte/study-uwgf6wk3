import * as THREE from "./vendor/three.module.min.js";
import { createSkyAndEnv } from "./textures.js";
import { AIRFIELDS, FF_SPAWNS, FF_WEATHERS, buildFreeFlightWorld, surfaceAt } from "./freeflight-world.js";
import { LANDMARKS } from "./landmarks.js";

// ============================================================================
// Touchdown Pro v3.0.0 — Free Flight Simulator (True Quaternion Aerodynamics,
// Centered Chase Camera, Wingtip Contrails & World Wonders Navigation)
// ============================================================================

const KT = 0.514444;
const FPM = 196.850394;
const M2FT = 3.28084;
const D2R = Math.PI / 180;
const G = 9.81;
const clamp = THREE.MathUtils.clamp;
const AF = Object.fromEntries(AIRFIELDS.map((a) => [a.id, a]));
const LM = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));

const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3();
const _v = new THREE.Vector3(), _dq = new THREE.Quaternion(), _e = new THREE.Euler();
const _look = new THREE.Vector3(), _tmp = new THREE.Vector3(), _vDir = new THREE.Vector3();
const _upW = new THREE.Vector3(0, 1, 0);

function _u_y(q) { _tmp.set(0, 1, 0).applyQuaternion(q); return _tmp.y; }

function headingOf(q) {
  _v.set(0, 0, -1).applyQuaternion(q);
  return (Math.atan2(_v.x, -_v.z) / D2R + 360) % 360;
}
function pitchOf(q) {
  _v.set(0, 0, -1).applyQuaternion(q);
  return Math.asin(clamp(_v.y, -1, 1));
}
function rollOf(q) {
  _v.set(0, 1, 0).applyQuaternion(q);
  _tmp.set(1, 0, 0).applyQuaternion(q);
  return Math.atan2(_tmp.y, _v.y);
}
function afLocal(a, x, z) {
  const dx = x - a.x, dz = z - a.z;
  return { u: dx * a.fx + dz * a.fz, v: dx * a.rx + dz * a.rz };
}
function compassLabel(h) {
  const names = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return names[Math.round(h / 45) % 8];
}

export function createFreeFlight(ctx) {
  const { scene, camera, renderer, opts, keys, touchCtrl, audio, $, showCallout, saveOpts, getCraft, getCraftObj, syncSwitches } = ctx;

  const ff = {
    loaded: false,
    active: false,
    preview: false,
    paused: false,
    world: null,
    sky: null,
    weather: "daylight",
    quality: "high",
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    throttle: 0,
    speed: 0,
    vFwd: 0,
    velFwdDot: 1,
    onGround: true,
    gearDown: true,
    flaps: 1,
    brakes: false,
    tiltTarget: 90,
    tiltDeg: 90,
    hookDown: false,
    stalled: false,
    spawn: "coastal",
    spawnAf: "coastal",
    catapult: "none",
    catTimer: 0,
    takeoffFromCat: false,
    groundTime: 1,
    rocket: false,
    time: 0,
    vs: 0,
    agl: 0,
    altFt: 0,
    heading: 0,
    cam: "chase",
    ringsPassed: 0,
    ringsTotal: 0,
    nextRing: -1,
    wondersVisited: new Set(),
    underGoldenGate: false,
    ggCooldown: 0,
    landings: 0,
    ringBannerTimer: 0,
    airTime: 0,
    lightningTimer: 4,
    lightning: 0,
    windX: 0, windZ: 0, windKts: 0,
    landedOn: null,
    takeoffs: 0,
    maxAlt: 0,
    distFlown: 0,
    turnAccum: 0,
    lastHeading: 0,
    fps: 60,
    frames: 0,
    fpsT: 0,
  };

  const camPos = new THREE.Vector3();
  const camLookPos = new THREE.Vector3();

  // Lightweight wingtip condensation contrail ring buffer
  const TRAIL_MAX = 220;
  let trailPoints = null;
  let trailArr = null;
  let trailIdx = 0;
  let trailTimer = 0;

  function buildContrails() {
    if (trailPoints) {
      scene.remove(trailPoints);
      trailPoints.geometry.dispose();
      trailPoints.material.dispose();
      trailPoints = null;
    }
    trailArr = new Float32Array(TRAIL_MAX * 3);
    for (let i = 0; i < TRAIL_MAX; i++) {
      trailArr[i * 3 + 1] = -9999;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(trailArr, 3));
    const tc = document.createElement("canvas");
    tc.width = 32; tc.height = 32;
    const tctx = tc.getContext("2d");
    const tg = tctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    tg.addColorStop(0, "rgba(255,255,255,0.92)");
    tg.addColorStop(0.45, "rgba(240,248,255,0.45)");
    tg.addColorStop(1, "rgba(255,255,255,0)");
    tctx.fillStyle = tg;
    tctx.fillRect(0, 0, 32, 32);
    const trailTex = new THREE.CanvasTexture(tc);
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: trailTex,
      size: 2.2,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    trailPoints = new THREE.Points(geo, mat);
    trailPoints.frustumCulled = false;
    scene.add(trailPoints);
    trailIdx = 0;
  }

  function clearContrails() {
    if (!trailArr || !trailPoints) return;
    for (let i = 0; i < TRAIL_MAX; i++) trailArr[i * 3 + 1] = -9999;
    trailPoints.geometry.attributes.position.needsUpdate = true;
    trailIdx = 0;
  }

  function emitContrails(dt, c) {
    if (!trailPoints || !trailArr || ff.onGround || c.isHeli) return;
    const kts = ff.speed / KT;
    const bankDeg = Math.abs(rollOf(ff.q) / D2R);
    const highG = bankDeg > 18 && kts > 85;
    const highSpd = kts > 210;
    if (!highG && !highSpd) return;
    trailTimer += dt;
    if (trailTimer < 0.03) return;
    trailTimer = 0;
    _r.set(1, 0, 0).applyQuaternion(ff.q);
    _f.set(0, 0, -1).applyQuaternion(ff.q);
    const span = c.id === "747" ? 15.2 : c.id === "b2" ? 12.6 : c.id === "shuttle" ? 8.5 : 6.1;
    for (const side of [-1, 1]) {
      const i = trailIdx % TRAIL_MAX;
      trailIdx++;
      trailArr[i * 3] = ff.pos.x + _r.x * side * span - _f.x * 2.5;
      trailArr[i * 3 + 1] = ff.pos.y + _r.y * side * span - _f.y * 2.5;
      trailArr[i * 3 + 2] = ff.pos.z + _r.z * side * span - _f.z * 2.5;
    }
    trailPoints.geometry.attributes.position.needsUpdate = true;
  }

  function disposeWorld() {
    if (ff.world) {
      scene.remove(ff.world.group);
      ff.world.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      ff.world = null;
    }
    if (ff.sky) {
      scene.remove(ff.sky.skyMesh);
      if (ff.sky.envRT) ff.sky.envRT.dispose();
      ff.sky = null;
    }
    if (trailPoints) {
      scene.remove(trailPoints);
      trailPoints.geometry.dispose();
      trailPoints.material.dispose();
      trailPoints = null;
      trailArr = null;
    }
  }

  function loadWorld(weather, quality) {
    disposeWorld();
    ff.weather = weather;
    ff.quality = quality;
    ff.sky = createSkyAndEnv(renderer, weather);
    ff.sky.skyMesh.scale.setScalar(6);
    scene.add(ff.sky.skyMesh);
    scene.environment = ff.sky.envMap;
    const fogDensity = quality === "perf" ? ff.sky.cfg.fogDensity * 1.45 : ff.sky.cfg.fogDensity * 0.85;
    scene.fog = new THREE.FogExp2(ff.sky.cfg.fogColor, fogDensity);
    renderer.toneMappingExposure = ff.sky.cfg.exposure;
    ctx.applySkyLights(ff.sky.cfg);
    const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), quality === "ultra" ? 8 : 4);
    ff.world = buildFreeFlightWorld(weather, quality, aniso);
    scene.add(ff.world.group);
    buildContrails();
    ff.ringsTotal = ff.world.rings.length;
    camera.far = 60000;
    camera.updateProjectionMatrix();
    ff.loaded = true;
  }

  function setQuatFromHeading(hdgDeg, pitch = 0) {
    _e.set(pitch, -hdgDeg * D2R, 0, "YXZ");
    ff.q.setFromEuler(_e);
  }

  function craft() { return getCraft(); }

  function snapChaseCam() {
    camPos.set(0, 0, 0);
    camLookPos.set(0, 0, 0);
  }

  function spawn(spawnId) {
    const c = craft();
    ff.spawn = spawnId || ff.spawn;
    ff.onGround = true;
    ff.vel.set(0, 0, 0);
    ff.speed = 0;
    ff.vFwd = 0;
    ff.velFwdDot = 1;
    ff.gearDown = true;
    ff.flaps = c.isGlider ? 0 : 1;
    ff.brakes = false;
    ff.catapult = "none";
    ff.takeoffFromCat = false;
    ff.groundTime = 1;
    ff.stalled = false;
    ff.airTime = 0;
    ff.tiltTarget = c.isTiltrotor ? 90 : 0;
    ff.tiltDeg = ff.tiltTarget;
    ff.rocket = false;
    ff.hookDown = false;
    const gh = c.gearHeight;

    if (ff.spawn === "air") {
      // Air start looking straight over the Golden Gate Bridge & Statue of Liberty!
      ff.pos.set(-2250, 420, 1250);
      setQuatFromHeading(350, 0.0);
      const kts = c.isHeli ? 75 : c.isGlider ? 215 : Math.max(c.approachKts + 25, 135);
      ff.speed = kts * KT;
      _f.set(0, 0, -1).applyQuaternion(ff.q);
      ff.vel.copy(_f).multiplyScalar(ff.speed);
      ff.vFwd = ff.speed;
      ff.velFwdDot = 1;
      ff.onGround = false;
      ff.gearDown = false;
      ff.flaps = 0;
      ff.spawnAf = null;
      ff.throttle = c.isHeli ? 0.54 : c.isGlider ? 0 : 0.72;
    } else {
      const a = AF[ff.spawn] || AF.coastal;
      ff.spawnAf = a.id;
      let u, v = 0;
      if (a.carrier) { u = a.len / 2 - 80; v = 8; }
      else { u = -a.len / 2 + 40; }
      ff.pos.set(a.x + a.fx * u + a.rx * v, a.elev + gh, a.z + a.fz * u + a.rz * v);
      setQuatFromHeading(a.hdg, 0);
      ff.throttle = c.isHeli ? 0.2 : 0;
      if (a.carrier && !c.isHeli && !c.isTiltrotor) ff.catapult = "armed";
      if (a.carrier && c.isTiltrotor) { ff.tiltTarget = 90; ff.tiltDeg = 90; }
    }
    ff.lastHeading = headingOf(ff.q);
    ff.turnAccum = 0;
    clearContrails();
    snapChaseCam();
    updateCraftTransform();
    syncSwitches();
    updateThrottleUI();
  }

  function enterPreview(weather, quality) {
    if (!ff.loaded || ff.weather !== weather || ff.quality !== quality) loadWorld(weather, quality);
    ff.preview = true;
    ff.active = false;
    ff.paused = false;
    ff.world.ringGroup.visible = opts.ffRings !== false;
    spawn(opts.ffSpawn || "coastal");
    document.body.classList.add("ff-preview");
    document.body.classList.remove("ff-active");
  }

  function start(spawnId) {
    const weather = opts.ffWeather || "daylight";
    if (!ff.loaded || ff.weather !== weather || ff.quality !== opts.quality) loadWorld(weather, opts.quality);
    ff.preview = false;
    ff.active = true;
    ff.paused = false;
    ff.ringsPassed = 0;
    ff.wondersVisited.clear();
    ff.underGoldenGate = false;
    ff.ggCooldown = 0;
    ff.landings = 0;
    ff.takeoffs = 0;
    ff.maxAlt = 0;
    ff.distFlown = 0;
    ff.world.rings.forEach((r) => { r.passed = false; });
    ff.world.ringGroup.visible = opts.ffRings !== false;
    spawn(spawnId || opts.ffSpawn || "coastal");
    ff.cam = opts.camera === "cockpit" ? "cockpit" : "chase";
    document.body.classList.add("ff-active");
    document.body.classList.remove("ff-preview");
    $("ffPauseOverlay").classList.add("hidden");
    $("ffGrade").classList.remove("show");
    const c = craft();
    const a = ff.spawnAf ? AF[ff.spawnAf] : null;
    showCallout(
      ff.spawn === "air" ? "AIR START · WORLD WONDERS TOUR" :
      a && a.carrier ? (c.isHeli || c.isTiltrotor ? "DECK READY · VERTICAL DEPARTURE" : ff.catapult === "armed" ? "CATAPULT ARMED · FULL THROTTLE TO LAUNCH" : "CARRIER DECK · TAKEOFF ROLL") :
      a.name.toUpperCase() + " · CLEARED FOR TAKEOFF",
      "good", 2.6
    );
  }

  function exit() {
    ff.active = false;
    ff.preview = false;
    ff.paused = false;
    disposeWorld();
    ff.loaded = false;
    camera.far = 9000;
    camera.updateProjectionMatrix();
    document.body.classList.remove("ff-active", "ff-preview");
    $("ffPauseOverlay").classList.add("hidden");
    $("ffGrade").classList.remove("show");
    const obj = getCraftObj();
    if (obj) obj.root.visible = true;
  }

  function rebuildForQuality() {
    if (!ff.loaded) return;
    const passed = ff.world.rings.map((r) => r.passed);
    loadWorld(ff.weather, opts.quality);
    ff.world.ringGroup.visible = opts.ffRings !== false;
    ff.world.rings.forEach((r, i) => { r.passed = !!passed[i]; });
  }

  function vtolBlend() {
    const c = craft();
    if (c.isHeli) return 1;
    if (c.isTiltrotor) return ff.tiltDeg / 90;
    return 0;
  }

  function updateCraftTransform() {
    const obj = getCraftObj();
    if (!obj) return;
    obj.root.position.copy(ff.pos);
    obj.root.quaternion.copy(ff.q);
  }

  function updateThrottleUI() {
    const pct = Math.round(ff.throttle * 100);
    $("thrFill").style.height = pct + "%";
    $("thrKnob").style.bottom = pct + "%";
    $("thrPct").textContent = pct + "%";
  }

  function nearestAirfield() {
    let best = AIRFIELDS[0], bd = Infinity;
    for (const a of AIRFIELDS) {
      const d = Math.hypot(a.x - ff.pos.x, a.z - ff.pos.z);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  function placeOnStrip(a) {
    const c = craft();
    const u = a.carrier ? a.len / 2 - 80 : -a.len / 2 + 40;
    const v = a.carrier ? 8 : 0;
    ff.pos.set(a.x + a.fx * u + a.rx * v, a.elev + c.gearHeight, a.z + a.fz * u + a.rz * v);
    setQuatFromHeading(a.hdg, 0);
    ff.vel.set(0, 0, 0); ff.speed = 0; ff.vFwd = 0; ff.velFwdDot = 1;
    ff.onGround = true; ff.gearDown = true;
    ff.catapult = a.carrier && !c.isHeli && !c.isTiltrotor ? "armed" : "none";
    ff.takeoffFromCat = false;
    ff.groundTime = 1;
    ff.throttle = c.isHeli ? 0.2 : 0;
    ff.spawnAf = a.id;
    ff.tiltTarget = c.isTiltrotor ? 90 : 0; ff.tiltDeg = ff.tiltTarget;
    ff.brakes = false;
    clearContrails();
    snapChaseCam();
    updateCraftTransform();
    syncSwitches();
    updateThrottleUI();
  }

  function teleportToWonder(lm) {
    const c = craft();
    const fromRad = (lm.spawnFromHdg || 180) * D2R;
    const sx = lm.x + Math.sin(fromRad) * (lm.spawnDist || 950);
    const sz = lm.z - Math.cos(fromRad) * (lm.spawnDist || 950);
    const baseY = Math.max(surfaceAt(lm.x, lm.z).h, 0);
    const sy = Math.max(surfaceAt(sx, sz).h + 90, baseY + (lm.spawnAlt || 180));
    const faceHdg = (Math.atan2(lm.x - sx, -(lm.z - sz)) / D2R + 360) % 360;
    ff.pos.set(sx, sy, sz);
    setQuatFromHeading(faceHdg, 0);
    const kts = c.isHeli ? 75 : c.isGlider ? 210 : Math.max(c.approachKts + 25, 135);
    ff.speed = kts * KT;
    _f.set(0, 0, -1).applyQuaternion(ff.q);
    ff.vel.copy(_f).multiplyScalar(ff.speed);
    ff.vFwd = ff.speed;
    ff.velFwdDot = 1;
    ff.onGround = false;
    ff.gearDown = false;
    ff.flaps = 0;
    ff.brakes = false;
    ff.stalled = false;
    ff.airTime = 4;
    ff.throttle = c.isHeli ? 0.54 : c.isGlider ? 0 : 0.72;
    ff.tiltTarget = 0;
    ff.tiltDeg = 0;
    clearContrails();
    snapChaseCam();
    updateCraftTransform();
    syncSwitches();
    updateThrottleUI();
    showCallout(lm.icon + " APPROACHING " + lm.name.toUpperCase(), "good", 2.4);
  }

  function teleport(id) {
    if (id && id.startsWith("wonder:")) {
      const lm = LM[id.slice(7)];
      if (lm) { teleportToWonder(lm); return; }
    }
    if (LM[id]) { teleportToWonder(LM[id]); return; }
    if (id === "air" || id === "coastal" || id === "carrier" || id === "pine") spawn(id);
    else if (id === "redrock") placeOnStrip(AF.redrock);
    else if (id === "nearest") placeOnStrip(nearestAirfield());
    const label = id === "air" ? "AIR START" : id === "nearest" ? nearestAirfield().name.toUpperCase() : (AF[id] ? AF[id].name.toUpperCase() : id.toUpperCase());
    showCallout("TELEPORTED · " + label, "good", 2);
  }

  function crashRecover(reason) {
    const a = ff.spawnAf ? AF[ff.spawnAf] : nearestAirfield();
    audio.touchdownSound(true, false);
    ctx.spawnSmoke(ff.pos.x, ff.pos.y, ff.pos.z, 16);
    showCallout(reason + " · RESET TO " + a.short, "danger", 2.6);
    placeOnStrip(a);
  }

  function gradeTouchdown(surf, sinkFpm, bankDeg, centerErr) {
    const c = craft();
    ff.landings++;
    ff.landedOn = surf.af ? surf.af.name : "Off-Field";
    let grade = "GOOD LANDING", cls = "good";
    if (surf.af && surf.af.carrier && c.hasTailhook && ff.hookDown) {
      grade = sinkFpm < 450 ? "⚓ 3-WIRE TRAP · BUTTER!" : "⚓ ARRESTED LANDING!";
    } else if (!surf.onRunway) {
      grade = "OFF-FIELD TOUCHDOWN"; cls = "warn";
    } else if (sinkFpm < 180 && bankDeg < 4 && centerErr < 6) {
      grade = "✨ BUTTER TOUCHDOWN!";
    } else if (sinkFpm < 360 && bankDeg < 8) {
      grade = "🎯 FIRM PRECISION LANDING";
    } else {
      grade = "HARD TOUCHDOWN"; cls = "warn";
    }
    const el = $("ffGrade");
    el.innerHTML = grade + "<small>" + ff.landedOn + " · " + sinkFpm + " FPM · Bank " + bankDeg.toFixed(1) + "° · Landings: " + ff.landings + "</small>";
    el.className = "ff-grade show " + cls;
    ff.ringBannerTimer = 4.2;
    audio.touchdownSound(false, sinkFpm < 220);
    ctx.spawnSmoke(ff.pos.x, ff.pos.y - c.gearHeight + 0.5, ff.pos.z, 10);
  }

  function readInputs(dt) {
    const qa = ctx.getQaCtrl();
    let pitch = 0, roll = 0, yaw = 0;
    if (keys.KeyS || keys.ArrowDown) pitch += 1;
    if (keys.KeyW || keys.ArrowUp) pitch -= 1;
    if (keys.KeyD || keys.ArrowRight) roll += 1;
    if (keys.KeyA || keys.ArrowLeft) roll -= 1;
    if (keys.KeyE) yaw -= 1;
    if (keys.KeyQ) yaw += 1;
    if (touchCtrl.active) {
      roll = clamp(roll + touchCtrl.roll, -1, 1);
      pitch = clamp(pitch - touchCtrl.pitch, -1, 1);
    }
    if (keys.ShiftLeft || keys.ShiftRight || keys.Equal || keys.KeyR) { ff.throttle = clamp(ff.throttle + dt * 0.6, 0, 1); updateThrottleUI(); }
    if (keys.ControlLeft || keys.ControlRight || keys.Minus) { ff.throttle = clamp(ff.throttle - dt * 0.6, 0, 1); updateThrottleUI(); }
    if (qa) {
      if (qa.pitch != null) pitch = qa.pitch;
      if (qa.roll != null) roll = qa.roll;
      if (qa.yaw != null) yaw = qa.yaw;
      if (qa.throttle != null) { ff.throttle = clamp(qa.throttle, 0, 1); updateThrottleUI(); }
    }
    return { pitch, roll, yaw };
  }

  function rotateBody(dp, dy, dr) {
    _e.set(dp, dy, dr, "XYZ");
    _dq.setFromEuler(_e);
    ff.q.multiply(_dq).normalize();
  }

  function updateLandmarks(dt) {
    if (!ff.world || !ff.world.landmarks) return;
    if (ff.ggCooldown > 0) ff.ggCooldown -= dt;
    for (const lm of ff.world.landmarks) {
      const dist = Math.hypot(ff.pos.x - lm.x, ff.pos.z - lm.z);
      if (dist < lm.discoverRadius && !ff.wondersVisited.has(lm.id)) {
        ff.wondersVisited.add(lm.id);
        const count = ff.wondersVisited.size;
        showCallout(lm.icon + " " + lm.name.toUpperCase() + " DISCOVERED! (" + count + "/" + LANDMARKS.length + ")", "good", 3.0);
        audio.beep(count === LANDMARKS.length ? 880 : 620, 0.22, "triangle", 0.14);
        if (count === LANDMARKS.length) {
          const el = $("ffGrade");
          el.innerHTML = "🌍 ALL 8 WORLD WONDERS VISITED!<small>Master Aviator · World Wonders Tour Complete</small>";
          el.className = "ff-grade show good";
          ff.ringBannerTimer = 5.0;
        }
      }
      // Special Golden Gate Bridge fly-under stunt callout!
      if (lm.flyUnder && !ff.onGround && ff.ggCooldown <= 0) {
        const b = lm.flyUnder;
        if (
          ff.pos.x >= b.minX && ff.pos.x <= b.maxX &&
          ff.pos.z >= b.minZ && ff.pos.z <= b.maxZ &&
          ff.pos.y >= b.minY && ff.pos.y <= b.maxY
        ) {
          ff.underGoldenGate = true;
          ff.ggCooldown = 6.0;
          showCallout("🌉 UNDER THE GOLDEN GATE BRIDGE! · STUNT BONUS!", "good", 3.2);
          audio.beep(780, 0.26, "triangle", 0.15);
        }
      }
    }
  }

  function step(dt) {
    ff.time += dt;
    const c = craft();
    const assisted = opts.assist !== "pro";

    if (ff.world) {
      if (ff.world.anim.oceanMat) ff.world.anim.oceanMat.uniforms.uTime.value = ff.time;
      for (const b of ff.world.beacons) b.mesh.visible = Math.sin(ff.time * 4 + b.phase) > -0.2;
      if (ff.world.anim.rain) {
        ff.world.anim.rain.position.copy(ff.pos);
        const p = ff.world.anim.rain.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          let ry = p.getY(i) - dt * 110;
          if (ry < -90) ry = 90;
          p.setY(i, ry);
        }
        p.needsUpdate = true;
      }
      if (ff.weather === "storm" && ff.sky) {
        ff.lightningTimer -= dt;
        if (ff.lightningTimer <= 0) { ff.lightning = 1; ff.lightningTimer = 4 + Math.random() * 6; }
        ff.lightning = Math.max(0, ff.lightning - dt * 3.8);
        ff.sky.skyMat.uniforms.uLightning.value = ff.lightning;
      }
    }
    if (ff.sky) ff.sky.skyMesh.position.copy(camera.position);

    if (!ff.active || ff.paused) {
      audio.updateEngine(0, 0, false, false, false);
      return;
    }

    const inp = readInputs(dt);
    if (c.isTiltrotor) {
      if (opts.ffAutoTilt !== false) {
        // Smooth transition from vertical hover to winged forward flight above ~45 kts
        ff.tiltTarget = ff.onGround ? 90 : ff.speed / KT < 42 ? 90 : ff.speed / KT < 82 ? 45 : 0;
      }
      const d = ff.tiltTarget - ff.tiltDeg;
      ff.tiltDeg += Math.sign(d) * Math.min(Math.abs(d), dt * 32);
    }
    const vb = vtolBlend();
    const s = surfaceAt(ff.pos.x, ff.pos.z);
    ff.agl = Math.max(0, ff.pos.y - c.gearHeight - s.h);

    if (ff.weather === "storm") {
      ff.windKts = 18 + Math.sin(ff.time * 0.7) * 6;
      ff.windX = -ff.windKts * KT * 0.9; ff.windZ = ff.windKts * KT * 0.3;
    } else { ff.windKts = 4; ff.windX = -1.2; ff.windZ = 0.6; }

    const prevY = ff.pos.y;
    if (ff.onGround) stepGround(dt, inp, c, s, vb);
    else stepAir(dt, inp, c, s, vb, assisted);

    // Update forward-alignment telemetry
    _f.set(0, 0, -1).applyQuaternion(ff.q);
    ff.vFwd = ff.vel.dot(_f);
    ff.velFwdDot = ff.speed > 0.5 ? ff.vFwd / ff.speed : 1;

    ff.vs = (ff.pos.y - prevY) / Math.max(dt, 1e-4);
    ff.heading = headingOf(ff.q);
    let dh = ff.heading - ff.lastHeading;
    if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
    if (!ff.onGround) ff.turnAccum += dh;
    ff.lastHeading = ff.heading;
    ff.altFt = Math.max(0, (ff.pos.y - c.gearHeight) * M2FT);
    ff.maxAlt = Math.max(ff.maxAlt, ff.altFt);
    ff.distFlown += ff.speed * dt;

    const lim = 8600;
    ff.pos.x = clamp(ff.pos.x, -lim, lim);
    ff.pos.z = clamp(ff.pos.z, -lim, lim);
    if (ff.pos.y > 9000) { ff.pos.y = 9000; if (ff.vel.y > 0) ff.vel.y = 0; }

    if (ff.world && ff.world.ringGroup.visible) updateRings(dt);
    updateLandmarks(dt);
    emitContrails(dt, c);

    if (ff.ringBannerTimer > 0) {
      ff.ringBannerTimer -= dt;
      if (ff.ringBannerTimer <= 0) $("ffGrade").classList.remove("show");
    }

    updateCraftTransform();
    audio.updateEngine(ff.throttle, ff.speed / KT, c.isHeli || ff.tiltDeg > 55, c.isGlider && !ff.rocket, true);
  }

  function stepGround(dt, inp, c, s, vb) {
    const a = s.af;
    let hdg = headingOf(ff.q);
    ff.groundTime += dt;

    if (ff.catapult === "armed") {
      if (ff.throttle > 0.92) {
        ff.catapult = "firing";
        ff.catTimer = 0;
        ff.takeoffFromCat = true;
        ff.speed = 0;
        showCallout("CATAPULT LAUNCH!", "good", 1.6);
        audio.beep(180, 0.4, "sawtooth", 0.12);
      }
      ff.speed = 0;
    }
    if (ff.catapult === "firing") {
      ff.catTimer += dt;
      ff.speed += 64 * dt;
      if (ff.catTimer > 2.4) ff.catapult = "none";
    }

    const isVtol = vb > 0.6;
    const power = c.isGlider ? (ff.rocket ? ff.throttle : 0) : ff.throttle;
    const maxThr = c.isGlider ? 60 : c.accel * (c.hasAfterburner && ff.throttle > 0.9 ? 1.45 : 1.2);
    let acc = ff.catapult === "firing" ? 0 : power * maxThr;
    if (c.isHeli) acc = 0;
    let dec = 0.35 + ff.speed * 0.012 + ff.speed * ff.speed * 0.0003;
    if (ff.brakes && ff.catapult !== "firing") dec += 9.5;
    if (a && a.carrier && c.hasTailhook && ff.hookDown && ff.speed > 0) dec += 30;
    if (!s.onRunway) dec += s.terrain < 0 ? 0 : 3.5;

    if (ff.catapult !== "armed") ff.speed += (acc - dec) * dt;
    ff.speed = clamp(ff.speed, 0, c.maxKts * KT);

    // Steering: D / right roll or E rudder turns right (+hdg)
    const steer = clamp(inp.roll * 0.85 + inp.yaw * -1, -1, 1);
    const steerAuth = clamp(ff.speed / 6, 0, 1) * (1 - clamp((ff.speed - 75) / 70, 0, 0.7));
    hdg = (hdg + steer * 34 * steerAuth * dt * (c.id === "747" ? 0.65 : 1) + 360) % 360;

    const vr = Math.max(c.stallKts * 1.12, 38);
    const kts = ff.speed / KT;
    const pull = inp.pitch; // +1 = pull back
    let pitch = 0;
    if (!isVtol && pull > 0.1 && kts > vr * 0.8) pitch = clamp(0.2 * pull * (kts / vr), 0, 0.24);
    setQuatFromHeading(hdg, pitch);
    // True right-handed nose forward vector on ground
    _f.set(0, 0, -1).applyQuaternion(ff.q);
    const hLen = Math.hypot(_f.x, _f.z) || 1;
    const fx = _f.x / hLen, fz = _f.z / hLen;
    ff.pos.x += fx * ff.speed * dt;
    ff.pos.z += fz * ff.speed * dt;

    let liftOff = false;
    let catBowLaunch = false;
    if (c.isHeli) {
      if (ff.throttle > 0.53 && ff.groundTime >= 0.35) liftOff = true;
    } else if (c.isTiltrotor && vb > 0.6) {
      if (ff.throttle > 0.55 && ff.groundTime >= 0.35) liftOff = true;
    } else if (kts >= vr && pull > 0.15 && pitch > 0.04 && (power >= 0.35 || ff.catapult === "firing") && ff.groundTime >= 0.5) {
      liftOff = true;
    } else if (a && a.carrier && ff.takeoffFromCat && kts >= vr && afLocal(a, ff.pos.x, ff.pos.z).u >= a.len / 2 - 15) {
      liftOff = true;
      catBowLaunch = true;
    }

    const surf = surfaceAt(ff.pos.x, ff.pos.z);
    ff.pos.y = surf.h + c.gearHeight;

    if (liftOff) {
      if (catBowLaunch) setQuatFromHeading(hdg, Math.max(pitch, 0.12));
      ff.onGround = false;
      ff.airTime = 0;
      ff.takeoffFromCat = false;
      ff.catapult = "none";
      ff.takeoffs++;
      _f.set(0, 0, -1).applyQuaternion(ff.q);
      ff.vel.copy(_f).multiplyScalar(Math.max(ff.speed, isVtol ? 0 : vr * KT));
      ff.vel.y = Math.max(ff.vel.y, isVtol ? 2.0 : ff.speed * 0.05);
      ff.hookDown = false;
      ff.speed = ff.vel.length();
      showCallout(isVtol ? "VERTICAL LIFTOFF" : "LIFTOFF · " + Math.round(kts) + " KTS", "good", 1.6);
      return;
    }

    if (!surf.onRunway && surf.terrain < 0 && ff.speed > 14) { crashRecover("RAN OFF INTO THE OCEAN"); return; }
    if (a && a.carrier && !surf.onRunway) { crashRecover("ROLLED OFF THE CARRIER DECK"); return; }
    ff.vel.set(fx * ff.speed, 0, fz * ff.speed);
  }

  // ==========================================================================
  // True 3D Quaternion Aerodynamic Flight Physics (ZERO Backward Drift!)
  // ==========================================================================
  function stepAir(dt, inp, c, s, vb, assisted) {
    ff.airTime += dt;
    const spd = Math.max(0.1, ff.vel.length());
    const kts = spd / KT;

    if (vb >= 0.55) {
      // VTOL / Helicopter / Osprey hover mode (intuitive, damped, no runaway backward drift)
      const hdg = headingOf(ff.q);
      let pitch = pitchOf(ff.q);
      let roll = rollOf(ff.q);
      const tgtPitch = -inp.pitch * 0.30;
      const tgtRoll = -inp.roll * 0.48;
      pitch += (tgtPitch - pitch) * Math.min(1, dt * 2.8);
      roll += (tgtRoll - roll) * Math.min(1, dt * 3.0);
      const nh = (hdg + inp.yaw * -58 * dt + 360) % 360;
      _e.set(pitch, -nh * D2R, roll, "YXZ");
      ff.q.setFromEuler(_e);
      _f.set(0, 0, -1).applyQuaternion(ff.q);
      _u.set(0, 1, 0).applyQuaternion(ff.q);

      const thrust = (ff.throttle / 0.5) * G;
      ff.vel.addScaledVector(_u, thrust * vb * dt);
      ff.vel.y -= G * dt;
      if (vb < 1) ff.vel.addScaledVector(_f, ff.throttle * c.accel * 1.35 * (1 - vb) * dt);
      // Aerodynamic rotor damping prevents runaway backward/sideways drift
      const dragK = 0.68 + ff.vel.length() * 0.007;
      ff.vel.addScaledVector(ff.vel, -dragK * dt);
      ff.speed = ff.vel.length();
    } else {
      // --- FIXED-WING 3D QUATERNION AERODYNAMICS ---
      _f.set(0, 0, -1).applyQuaternion(ff.q);
      _u.set(0, 1, 0).applyQuaternion(ff.q);
      _r.set(1, 0, 0).applyQuaternion(ff.q);

      let vFwd = ff.vel.dot(_f);
      const stallK = (c.stallKts - ff.flaps * 7) * (ff.gearDown ? 0.98 : 1);
      const stallSpd = stallK * KT;
      ff.stalled = (vFwd / KT) < stallK;

      // 1. Attitude control in aircraft body frame
      const pitchRate = 0.48 + c.pitchRate * 0.24;
      const rollRate = 1.2 + c.rollRate * 0.58;
      const controlAuth = clamp((vFwd / KT) / Math.max(30, stallK * 0.85), 0.35, 1.15);

      let pIn = inp.pitch; // +1 = pull back = nose up
      const rIn = inp.roll; // +1 = roll right
      if (assisted && ff.stalled && pIn > 0) pIn *= 0.25;

      let pitch = Math.asin(clamp(_f.y, -1, 1));
      let roll = rollOf(ff.q);

      let dp = pIn * pitchRate * controlAuth * dt;
      // Gentle auto-level pitch trim in assisted mode when stick is centered
      if (assisted && Math.abs(pIn) < 0.05 && !ff.stalled && _u.y > 0.2) {
        dp += (0.005 - pitch) * Math.min(1, dt * 0.9);
      }
      // Natural stall recovery: nose gently drops so aircraft accelerates forward out of stall
      if (ff.stalled && pitch > -0.26) {
        dp -= 0.34 * dt * (assisted ? 0.8 : 1.15);
      }

      let dr = -rIn * rollRate * controlAuth * dt;
      if (assisted && _u.y > -0.15) {
        // Assisted: stick commands smooth bank up to ~62° for crisp coordinated turns
        const targetBank = -rIn * 1.08;
        dr = (targetBank - roll) * Math.min(1, dt * 3.8);
      }
      const dy = inp.yaw * -0.52 * dt;

      rotateBody(dp, dy, dr);

      if (assisted && _u_y(ff.q) > 0.2) {
        const pa = pitchOf(ff.q);
        const lim = 34 * D2R;
        if (pa > lim) rotateBody(-(pa - lim) * Math.min(1, dt * 3.5), 0, 0);
        else if (pa < -lim) rotateBody((-lim - pa) * Math.min(1, dt * 3.5), 0, 0);
      }

      // Coordinated banking turn: world-up yaw rate derived from bank angle & airspeed
      // Banking right => roll < 0 => sin(roll) < 0 => negative Y-axis rotation turns nose RIGHT (+X)!
      _u.set(0, 1, 0).applyQuaternion(ff.q);
      roll = rollOf(ff.q);
      if (Math.abs(inp.yaw) < 0.05 && _u.y > 0.15) {
        const bankAbs = clamp(Math.abs(roll), 0, 1.18);
        const turnRate = Math.min(0.85, (G * Math.tan(bankAbs)) / Math.max(vFwd, 48));
        const yawAmt = Math.sign(roll) * turnRate * dt;
        _dq.setFromAxisAngle(_upW, yawAmt);
        ff.q.premultiply(_dq).normalize();
      }

      // Recompute orthonormal body frame after rotation
      _f.set(0, 0, -1).applyQuaternion(ff.q).normalize();
      _u.set(0, 1, 0).applyQuaternion(ff.q).normalize();
      _r.set(1, 0, 0).applyQuaternion(ff.q).normalize();

      // 2. True 3D Aerodynamic Forces (Thrust + Lift + Drag + Gravity)
      vFwd = Math.max(12, ff.vel.dot(_f));
      const vSide = ff.vel.dot(_r);
      const vUp = ff.vel.dot(_u);

      // Angle of attack (positive when nose is above velocity vector)
      const aoa = clamp(Math.atan2(-vUp, Math.max(12, vFwd)), -0.35, 0.42);

      // Thrust along nose (+_f)
      const abBoost = c.hasAfterburner && ff.throttle > 0.9 ? 1.38 : 1.0;
      const maxSpd = (c.maxKts * (c.hasAfterburner ? 1.12 : 1.0) + (c.isGlider && ff.rocket ? 60 : 0)) * KT;
      const cruiseSpd = Math.max(c.approachKts * 1.12, 105) * KT;
      const power = c.isGlider ? (ff.rocket ? ff.throttle : 0) : ff.throttle;
      // Calibrate thrust so 100% throttle reaches maxSpd cleanly against quadratic drag
      const baseDragC = (c.accel * 1.15) / (maxSpd * maxSpd);
      const thrustAcc = power * (c.isGlider ? 52 : c.accel * 1.18 * abBoost);

      // Drag (parasitic + flaps + gear + airbrake + induced from AoA)
      const extraDrag = 1 + ff.flaps * 0.22 + (ff.gearDown ? 0.14 : 0) + (ff.brakes ? 1.15 : 0) + aoa * aoa * 4.5;
      const curSpd = Math.max(1, ff.vel.length());
      const dragAcc = baseDragC * extraDrag * curSpd * curSpd + (c.isGlider && !ff.rocket ? 0.00018 * curSpd * curSpd : 0.12);

      // Wing lift along +_u: balances gravity in level cruise; when banked, horizontal
      // component of _u curves the velocity vector smoothly in the exact bank direction!
      const speedRatio = clamp((vFwd / cruiseSpd) * (vFwd / cruiseSpd), 0.18, 2.4);
      const cl = 1.0 + ff.flaps * 0.18 + aoa * 2.6;
      const liftAcc = (ff.stalled ? 0.62 : 1.0) * G * speedRatio * cl;

      // Apply forces directly in 3D world space
      ff.vel.addScaledVector(_f, thrustAcc * dt);
      ff.vel.addScaledVector(_u, liftAcc * dt);
      _vDir.copy(ff.vel).divideScalar(curSpd);
      ff.vel.addScaledVector(_vDir, -Math.min(dragAcc * dt, curSpd * 0.35));
      ff.vel.y -= G * dt;

      // Subtle atmospheric wind drift (never enough to reverse forward flight)
      ff.vel.x += ff.windX * dt * 0.03;
      ff.vel.z += ff.windZ * dt * 0.03;

      // 3. Natural Aerodynamic Weathervane Stability & Hard Forward-Flight Invariant
      // Decompose velocity into aircraft body frame (_f, _r, _u)
      let fwdComp = ff.vel.dot(_f);
      let sideComp = ff.vel.dot(_r);
      let upComp = ff.vel.dot(_u);

      // Strongly damp lateral sideslip (vertical tail fin weathervaning!)
      sideComp *= Math.exp(-8.5 * dt);
      // Damp excessive vertical slip while preserving realistic AoA / climb / sink
      upComp *= Math.exp(-3.4 * dt);

      // HARD INVARIANT: fixed-wing aircraft ALWAYS fly forward along +_f (ZERO backward drift!)
      const minFwd = Math.max(14, stallSpd * 0.58);
      fwdComp = clamp(fwdComp, minFwd, maxSpd * 1.15);

      // Reassemble world-space velocity from body components
      ff.vel.set(0, 0, 0)
        .addScaledVector(_f, fwdComp)
        .addScaledVector(_r, sideComp)
        .addScaledVector(_u, upComp);

      ff.speed = ff.vel.length();
    }

    ff.pos.addScaledVector(ff.vel, dt);

    // Terrain / Runway / Ocean collision & touchdown grading
    const surf = surfaceAt(ff.pos.x, ff.pos.z);
    if (ff.pos.y - c.gearHeight <= surf.h) {
      const sinkFpm = Math.round(Math.max(0, -ff.vel.y) * FPM);
      const bankDeg = Math.abs(rollOf(ff.q) / D2R);
      const pitch = pitchOf(ff.q);
      const horiz = Math.hypot(ff.vel.x, ff.vel.z);
      const water = !surf.af && surf.terrain < 0;
      const vtol = vb > 0.55;
      ff.pos.y = surf.h + c.gearHeight;

      if (!ff.gearDown) { crashRecover("GEAR-UP LANDING"); return; }
      if (water) { crashRecover("DITCHED IN THE OCEAN"); return; }
      if (sinkFpm > (vtol ? 900 : 1100) || (bankDeg > 35 && !vtol) || Math.abs(pitch) > 0.6) {
        crashRecover(bankDeg > 35 && !vtol ? "WING STRIKE" : "HARD IMPACT");
        return;
      }
      if (!surf.onRunway && horiz > 45 && !vtol) { crashRecover("OFF-FIELD CRASH"); return; }

      ff.onGround = true;
      ff.groundTime = 0;
      ff.takeoffFromCat = false;
      ff.speed = horiz;
      ff.vel.set(ff.vel.x, 0, ff.vel.z);
      const hdg = horiz > 3 ? (Math.atan2(ff.vel.x, -ff.vel.z) / D2R + 360) % 360 : headingOf(ff.q);
      setQuatFromHeading(hdg, 0);
      if (surf.af && surf.af.carrier && c.hasTailhook && !vtol) ff.hookDown = true;
      if (ff.airTime > 3) {
        let centerErr = 0;
        if (surf.af) centerErr = Math.abs(afLocal(surf.af, ff.pos.x, ff.pos.z).v);
        gradeTouchdown(surf, sinkFpm, bankDeg, centerErr);
      } else {
        audio.touchdownSound(false, false);
      }
      ff.catapult = "none";
    }
  }

  function updateRings(dt) {
    const rings = ff.world.rings;
    let best = -1, bd = Infinity;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (r.passed) { r.mesh.material = ff.world.ringMats.doneMat; continue; }
      const d = Math.hypot(ff.pos.x - r.x, ff.pos.y - r.y, ff.pos.z - r.z);
      if (d < r.r) {
        r.passed = true;
        ff.ringsPassed++;
        r.mesh.material = ff.world.ringMats.doneMat;
        showCallout(r.kind === "arch" ? "🏜️ CANYON ARCH FLY-THROUGH!" : "◯ RING " + ff.ringsPassed + "/" + ff.ringsTotal + "!", "good", 1.8);
        audio.beep(660 + ff.ringsPassed * 20, 0.14, "triangle", 0.12);
        continue;
      }
      if (d < bd) { bd = d; best = i; }
    }
    ff.nextRing = best;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (!r.passed) r.mesh.material = i === best ? ff.world.ringMats.nextMat : ff.world.ringMats.goldMat;
    }
  }

  // ==========================================================================
  // Cinematic Centered Chase Camera (Tail-Centered + Sweeping Panoramic View)
  // ==========================================================================
  function updateCamera(dt) {
    const c = craft();
    const obj = getCraftObj();
    if (ff.preview) {
      const a = ff.time * 0.18;
      const dist = c.chaseOffset[2] * 1.25;
      _f.set(0, 0, -1).applyQuaternion(ff.q);
      camera.position.set(
        ff.pos.x + Math.sin(a) * dist - _f.x * 10,
        ff.pos.y + c.chaseOffset[1] * 0.9 + 3,
        ff.pos.z + Math.cos(a) * dist - _f.z * 10
      );
      camera.lookAt(ff.pos.x + _f.x * 30, ff.pos.y + 2, ff.pos.z + _f.z * 30);
      if (obj) obj.root.visible = true;
      return;
    }

    _f.set(0, 0, -1).applyQuaternion(ff.q);
    _u.set(0, 1, 0).applyQuaternion(ff.q);
    _r.set(1, 0, 0).applyQuaternion(ff.q);

    if (ff.cam === "cockpit") {
      if (obj) obj.root.visible = false;
      const [cx, cy, cz] = c.cockpitOffset;
      _v.set(cx, cy, cz).applyQuaternion(ff.q);
      camera.position.copy(ff.pos).add(_v);
      _look.copy(camera.position).addScaledVector(_f, 200);
      camera.up.copy(_u);
      camera.lookAt(_look);
      camera.up.set(0, 1, 0);
    } else if (ff.cam === "wing") {
      if (obj) obj.root.visible = true;
      const span = c.chaseOffset[2] * 0.95;
      _v.copy(ff.pos).addScaledVector(_r, span).addScaledVector(_f, -span * 0.25).addScaledVector(_upW, span * 0.16);
      if (camPos.lengthSq() === 0) camPos.copy(_v);
      camPos.lerp(_v, Math.min(1, dt * 6));
      camera.position.copy(camPos);
      camera.lookAt(ff.pos);
    } else {
      // Centered cinematic chase camera directly behind the tail & slightly above
      if (obj) obj.root.visible = true;
      const [, oy, oz] = c.chaseOffset;
      const back = Math.max(oz * 1.12, 16);
      const lift = oy * 0.92 + 2.0;

      // Blend nose forward with gentle horizontal component so banking keeps plane dead-center
      _tmp.set(_f.x, _f.y * 0.55, _f.z).normalize();
      _v.copy(ff.pos).addScaledVector(_tmp, -back).addScaledVector(_upW, lift);

      const gs = surfaceAt(_v.x, _v.z).h + 2.5;
      if (_v.y < gs) _v.y = gs;

      // Look ahead of the nose so aircraft rests cleanly in the lower-middle third
      _look.copy(ff.pos).addScaledVector(_f, 34).addScaledVector(_upW, 2.4);

      if (camPos.lengthSq() === 0) {
        camPos.copy(_v);
        camLookPos.copy(_look);
      } else {
        const k = 1 - Math.exp(-7.5 * dt);
        camPos.lerp(_v, k);
        camLookPos.lerp(_look, 1 - Math.exp(-10 * dt));
      }
      camera.position.copy(camPos);
      camera.up.set(0, 1, 0);
      camera.lookAt(camLookPos);
    }
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  function drawHud(g, w, h) {
    if (!ff.active) return;
    const c = craft();
    const mobile = w < 560;
    $("tSpd").textContent = Math.round(ff.speed / KT);
    $("tAlt").textContent = Math.round(ff.altFt);
    const vsF = Math.round(ff.vs * FPM);
    const vsEl = $("tVs");
    vsEl.textContent = (vsF > 0 ? "+" : "") + vsF;
    vsEl.className = "telem-val " + (vsF < -1500 ? "danger" : vsF < -900 ? "warn" : "good");
    $("tDist").textContent = Math.round(ff.throttle * 100) + "%";
    $("windText").textContent = Math.round(ff.windKts) + " kt";
    const cfg = $("tCfg");
    cfg.textContent = (ff.gearDown ? "G↓" : "G↑") + " " + (c.isTiltrotor ? "T" + Math.round(ff.tiltDeg) + "°" : "F" + [0, 15, 30][ff.flaps]) + (ff.brakes ? " BRK" : "") + (c.hasTailhook && ff.hookDown ? " HK" : "");

    const hudGreen = "rgba(56, 255, 140, 0.92)";
    g.save();

    // ---- 360° Compass Heading Tape (Airfields + World Wonders) ----
    const topY = mobile ? 106 : 62;
    const tapeW = mobile ? Math.min(250, w - 110) : Math.min(540, w * 0.44);
    const cx = w / 2;
    const pxPerDeg = tapeW / (mobile ? 90 : 120);
    const tapeH = mobile ? 32 : 36;
    g.fillStyle = "rgba(8, 15, 28, 0.74)";
    g.strokeStyle = "rgba(148, 185, 255, 0.35)";
    g.lineWidth = 1;
    roundRect(g, cx - tapeW / 2, topY, tapeW, tapeH, 8);
    g.fill(); g.stroke();
    g.save();
    g.beginPath(); g.rect(cx - tapeW / 2 + 2, topY, tapeW - 4, tapeH); g.clip();
    const hdg = ff.heading;
    g.font = "800 " + (mobile ? 10 : 12) + "px ui-monospace, monospace";
    g.textAlign = "center";
    for (let d = -80; d <= 80; d += 5) {
      const deg = (Math.round(hdg / 5) * 5 + d + 360) % 360;
      let diff = deg - hdg; if (diff > 180) diff -= 360; if (diff < -180) diff += 360;
      const x = cx + diff * pxPerDeg;
      const major = deg % 30 === 0;
      g.strokeStyle = "rgba(226, 240, 255, 0.85)";
      g.beginPath(); g.moveTo(x, topY + tapeH); g.lineTo(x, topY + tapeH - (major ? 9 : 4)); g.stroke();
      if (major) {
        const lbl = deg % 90 === 0 ? ["N", "E", "S", "W"][deg / 90] : String(deg / 10).padStart(2, "0");
        g.fillStyle = deg % 90 === 0 ? "#fbbf24" : "#e2f0ff";
        g.fillText(lbl, x, topY + (mobile ? 13 : 15));
      }
    }
    // Airfields on compass tape
    for (const a of AIRFIELDS) {
      const brg = (Math.atan2(a.x - ff.pos.x, -(a.z - ff.pos.z)) / D2R + 360) % 360;
      let diff = brg - hdg; if (diff > 180) diff -= 360; if (diff < -180) diff += 360;
      const x = cx + diff * pxPerDeg;
      if (Math.abs(x - cx) > tapeW / 2 - 8) continue;
      g.font = (mobile ? 10 : 12) + "px sans-serif";
      g.fillText(a.icon, x, topY + tapeH - 3);
    }
    // World Wonders on compass tape (gold dot underneath if unvisited, emerald if visited)
    for (const lm of LANDMARKS) {
      const brg = (Math.atan2(lm.x - ff.pos.x, -(lm.z - ff.pos.z)) / D2R + 360) % 360;
      let diff = brg - hdg; if (diff > 180) diff -= 360; if (diff < -180) diff += 360;
      const x = cx + diff * pxPerDeg;
      if (Math.abs(x - cx) > tapeW / 2 - 8) continue;
      const visited = ff.wondersVisited.has(lm.id);
      g.fillStyle = visited ? "#34d399" : "#fbbf24";
      g.beginPath(); g.arc(x, topY + tapeH - 2, 2.2, 0, Math.PI * 2); g.fill();
      g.font = (mobile ? 10 : 12) + "px sans-serif";
      g.fillText(lm.icon, x, topY + tapeH - 6);
    }
    g.restore();
    g.fillStyle = "#38bdf8";
    g.beginPath(); g.moveTo(cx, topY + tapeH + 1); g.lineTo(cx - 6, topY + tapeH + 8); g.lineTo(cx + 6, topY + tapeH + 8); g.fill();
    g.fillStyle = "rgba(8, 15, 28, 0.82)";
    roundRect(g, cx - 32, topY - 16, 64, 15, 5); g.fill();
    g.fillStyle = "#fff"; g.font = "800 11px ui-monospace, monospace"; g.textAlign = "center";
    g.fillText(String(Math.round(hdg) % 360).padStart(3, "0") + "° " + compassLabel(hdg), cx, topY - 4);

    // ---- Tactical Mini-Radar (Airfields = Squares, World Wonders = Diamonds) ----
    const R = mobile ? 40 : 72;
    const rx = w - R - (mobile ? 8 : 18);
    const ry = mobile ? topY + 50 + R : h - R - 84;
    g.save();
    g.beginPath(); g.arc(rx, ry, R, 0, Math.PI * 2); g.clip();
    g.fillStyle = "rgba(4, 20, 14, 0.74)"; g.fillRect(rx - R, ry - R, R * 2, R * 2);
    g.strokeStyle = "rgba(56, 255, 140, 0.35)";
    g.beginPath(); g.arc(rx, ry, R * 0.5, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(rx - R, ry); g.lineTo(rx + R, ry); g.moveTo(rx, ry - R); g.lineTo(rx, ry + R); g.stroke();
    const range = 9000;
    const hr = hdg * D2R;
    // Right-handed radar projection: fwd = (+sin(hr), -cos(hr)), right = (+cos(hr), +sin(hr))
    const toRadar = (x, z) => {
      const dx = x - ff.pos.x, dz = z - ff.pos.z;
      const fwx = dx * Math.sin(hr) - dz * Math.cos(hr);
      const rgx = dx * Math.cos(hr) + dz * Math.sin(hr);
      return [rx + (rgx / range) * R, ry - (fwx / range) * R];
    };
    g.font = "700 " + (mobile ? 8 : 9) + "px ui-monospace, monospace";
    g.textAlign = "center";
    if (ff.world && ff.world.ringGroup.visible) {
      ff.world.rings.forEach((r, i) => {
        if (r.passed) return;
        const [x, y] = toRadar(r.x, r.z);
        g.fillStyle = i === ff.nextRing ? "#7df9ff" : "rgba(251, 191, 36, 0.55)";
        g.beginPath(); g.arc(x, y, i === ff.nextRing ? 3.2 : 1.7, 0, Math.PI * 2); g.fill();
      });
    }
    // World Wonders as glowing diamonds
    for (const lm of LANDMARKS) {
      const [x, y] = toRadar(lm.x, lm.z);
      const visited = ff.wondersVisited.has(lm.id);
      g.fillStyle = visited ? "#34d399" : "#f59e0b";
      g.beginPath();
      g.moveTo(x, y - 4); g.lineTo(x + 4, y); g.lineTo(x, y + 4); g.lineTo(x - 4, y);
      g.closePath(); g.fill();
      if (!mobile) { g.fillStyle = visited ? "#a7f3d0" : "#fde68a"; g.fillText(lm.short, x, y - 6); }
    }
    // Airfields as crisp squares
    for (const a of AIRFIELDS) {
      const [x, y] = toRadar(a.x, a.z);
      g.fillStyle = a.carrier ? "#fbbf24" : "#38bdf8";
      g.fillRect(x - 3, y - 3, 6, 6);
      if (!mobile) { g.fillStyle = "#e2f0ff"; g.fillText(a.short, x, y + 11); }
    }
    g.restore();
    g.strokeStyle = "rgba(56, 255, 140, 0.72)"; g.lineWidth = 1.5;
    g.beginPath(); g.arc(rx, ry, R, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#38ff8c";
    g.beginPath(); g.moveTo(rx, ry - 7); g.lineTo(rx + 5, ry + 5); g.lineTo(rx, ry + 2); g.lineTo(rx - 5, ry + 5); g.closePath(); g.fill();
    g.fillStyle = "rgba(200,255,220,0.8)"; g.font = "700 9px ui-monospace, monospace";
    g.fillText("9km", rx, ry + R + 10);

    // ---- Left HUD Badges: World Wonders Visited + Sky Rings ----
    let badgeY = mobile ? topY + 44 : topY + 50;
    const bw = mobile ? 104 : 154;
    g.fillStyle = "rgba(8, 15, 28, 0.74)";
    roundRect(g, 8, badgeY, bw, 22, 7); g.fill();
    g.fillStyle = "#34d399"; g.font = "800 " + (mobile ? 10 : 12) + "px ui-monospace, monospace"; g.textAlign = "left";
    g.fillText("🌍 " + ff.wondersVisited.size + "/" + LANDMARKS.length + (mobile ? " WONDERS" : " WONDERS VISITED"), 14, badgeY + 15);
    badgeY += 26;

    if (ff.world && ff.world.ringGroup.visible) {
      g.fillStyle = "rgba(8, 15, 28, 0.74)";
      roundRect(g, 8, badgeY, bw, 22, 7); g.fill();
      g.fillStyle = "#fbbf24"; g.font = "800 " + (mobile ? 10 : 12) + "px ui-monospace, monospace"; g.textAlign = "left";
      let extra = "";
      if (ff.nextRing >= 0 && !mobile) {
        const r = ff.world.rings[ff.nextRing];
        extra = " · " + (Math.hypot(r.x - ff.pos.x, r.z - ff.pos.z) / 1000).toFixed(1) + "km";
      }
      g.fillText("◯ " + ff.ringsPassed + "/" + ff.ringsTotal + extra, 14, badgeY + 15);
    }

    // Status flags
    const flags = [];
    if (ff.stalled && !ff.onGround) flags.push(["STALL · LOWER NOSE", "#ff4d5e"]);
    if (!ff.gearDown && ff.agl < 120 && ff.vs < -1) flags.push(["GEAR UP", "#ff4d5e"]);
    if (ff.catapult === "armed") {
      flags.push(["CATAPULT ARMED · FULL THROTTLE", "#fbbf24"]);
    } else if (ff.onGround) {
      const vbHud = vtolBlend();
      const isVtolHud = c.isHeli || (c.isTiltrotor && vbHud > 0.6);
      const vrHud = Math.max(c.stallKts * 1.12, 38);
      const ktsHud = ff.speed / KT;
      const pwrHud = c.isGlider ? (ff.rocket ? ff.throttle : 0) : ff.throttle;
      if (!isVtolHud && ktsHud >= vrHud * 0.9 && (pwrHud >= 0.35 || ff.catapult === "firing")) {
        flags.push([mobile ? "ROTATE! PULL BACK ON YOKE" : "ROTATE! PULL BACK (S / ↓)", "#34d399"]);
      } else if (ff.speed < 2 && ff.throttle < 0.05) {
        if (isVtolHud) flags.push(["READY · RAISE THROTTLE > 55% TO LIFT OFF", "#7dd3fc"]);
        else if (c.isGlider && !ff.rocket) flags.push(["PRESS T FOR ROCKET BOOST", "#fbbf24"]);
        else flags.push([mobile ? "RUNWAY READY · RAISE THROTTLE · PULL YOKE" : "RUNWAY READY · SHIFT THROTTLE · S/↓ ROTATE", "#7dd3fc"]);
      }
    }
    if (c.isGlider) flags.push([ff.rocket ? "ROCKET BOOST" : "UNPOWERED GLIDE", ff.rocket ? "#fb923c" : "#93c5fd"]);
    if (c.isTiltrotor) flags.push(["NACELLES " + Math.round(ff.tiltDeg) + "°", "#7dd3fc"]);
    if (flags.length) {
      g.textAlign = "center"; g.font = "800 " + (mobile ? 11 : 13) + "px ui-monospace, monospace";
      let fy = mobile ? h - 215 : h - 118;
      for (const [t, colr] of flags) {
        const tw = g.measureText(t).width + 18;
        g.fillStyle = "rgba(8, 15, 28, 0.78)"; roundRect(g, cx - tw / 2, fy - 14, tw, 20, 6); g.fill();
        g.fillStyle = colr; g.fillText(t, cx, fy);
        fy -= 24;
      }
    }

    // Cockpit HUD pitch ladder
    if (ff.cam === "cockpit") {
      const cy = h * 0.46;
      const roll = rollOf(ff.q);
      const pitch = pitchOf(ff.q) / D2R;
      g.strokeStyle = hudGreen; g.fillStyle = hudGreen; g.lineWidth = 1.8;
      g.font = "700 12px ui-monospace, monospace";
      const halfW = mobile ? 150 : 330;
      g.save();
      g.beginPath(); g.rect(cx - halfW, cy - h * 0.3, halfW * 2, h * 0.6); g.clip();
      g.translate(cx, cy);
      g.rotate(-roll);
      const ppd = mobile ? 5.2 : 7.5;
      for (let deg = -90; deg <= 90; deg += 5) {
        const y2 = -(deg - pitch) * ppd;
        if (Math.abs(y2) > h * 0.3) continue;
        const hw = deg === 0 ? (mobile ? 110 : 170) : deg % 10 === 0 ? 52 : 30;
        if (deg < 0) g.setLineDash([6, 4]); else g.setLineDash([]);
        g.beginPath();
        g.moveTo(-hw, y2); g.lineTo(-16, y2);
        g.moveTo(16, y2); g.lineTo(hw, y2);
        if (deg !== 0 && deg % 10 === 0) {
          const dir = deg > 0 ? 6 : -6;
          g.moveTo(-hw, y2); g.lineTo(-hw, y2 + dir);
          g.moveTo(hw, y2); g.lineTo(hw, y2 + dir);
        }
        g.stroke();
        if (deg !== 0 && deg % 10 === 0) { g.textAlign = "left"; g.fillText(String(deg), hw + 6, y2 + 4); }
      }
      g.setLineDash([]);
      g.restore();
      g.beginPath(); g.arc(cx, cy, 3, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(cx - 26, cy); g.lineTo(cx - 8, cy); g.moveTo(cx + 8, cy); g.lineTo(cx + 26, cy); g.moveTo(cx, cy - 8); g.lineTo(cx, cy - 16); g.stroke();
      const vh = Math.hypot(ff.vel.x, ff.vel.z);
      const gamma = Math.atan2(ff.vel.y, Math.max(1, vh)) / D2R;
      const fpy = cy + (pitch - gamma) * ppd;
      if (Math.abs(fpy - cy) < h * 0.28) { g.beginPath(); g.arc(cx, fpy, 7, 0, Math.PI * 2); g.stroke(); }
      const off = mobile ? Math.min(120, w * 0.31) : Math.min(250, w * 0.3);
      g.textAlign = "left";
      g.strokeRect(cx - off - 62, cy - 14, 62, 28);
      g.fillText(Math.round(ff.speed / KT) + "KT", cx - off - 57, cy + 4);
      g.strokeRect(cx + off, cy - 14, 70, 28);
      g.fillText(Math.round(ff.altFt) + "FT", cx + off + 5, cy + 4);
      g.textAlign = "center";
      g.fillText("VS " + (vsF > 0 ? "+" : "") + vsF, cx + off + 35, cy + 32);
      g.fillText("HDG " + String(Math.round(hdg) % 360).padStart(3, "0"), cx, cy + (mobile ? 120 : 150));
    }
    g.restore();
  }

  function cycleCamera() {
    const order = ["chase", "cockpit", "wing"];
    ff.cam = order[(order.indexOf(ff.cam) + 1) % order.length];
    snapChaseCam();
    $("btnCam").textContent = ff.cam === "cockpit" ? "HUD" : ff.cam === "wing" ? "WING" : "CHASE";
    showCallout("CAMERA · " + (ff.cam === "cockpit" ? "COCKPIT HUD" : ff.cam === "wing" ? "WING VIEW" : "CHASE CAM"), "good", 1.1);
  }

  function setPaused(p) {
    ff.paused = p;
    $("ffPauseOverlay").classList.toggle("hidden", !p);
    if (p) {
      $("ffPauseStats").textContent =
        "Wonders: " + ff.wondersVisited.size + "/" + LANDMARKS.length +
        " · Rings: " + ff.ringsPassed + "/" + ff.ringsTotal +
        " · Landings: " + ff.landings +
        " · Max Alt: " + Math.round(ff.maxAlt) + " ft" +
        " · Dist: " + (ff.distFlown / 1852).toFixed(1) + " NM";
    }
  }

  function getState() {
    const s = surfaceAt(ff.pos.x, ff.pos.z);
    return {
      loaded: ff.loaded, active: ff.active, preview: ff.preview, paused: ff.paused,
      weather: ff.weather, quality: ff.quality, aircraft: craft().id, spawn: ff.spawn,
      x: +ff.pos.x.toFixed(1), y: +ff.pos.y.toFixed(1), z: +ff.pos.z.toFixed(1),
      speedKts: +(ff.speed / KT).toFixed(1), altFt: +ff.altFt.toFixed(1), aglFt: +(ff.agl * M2FT).toFixed(1),
      vFwd: +ff.vFwd.toFixed(2), velFwdDot: +ff.velFwdDot.toFixed(4),
      vsFpm: Math.round(ff.vs * FPM), heading: +ff.heading.toFixed(1),
      pitchDeg: +(pitchOf(ff.q) / D2R).toFixed(1), rollDeg: +(rollOf(ff.q) / D2R).toFixed(1),
      turnAccum: +ff.turnAccum.toFixed(1),
      throttle: +ff.throttle.toFixed(2), onGround: ff.onGround, gearDown: ff.gearDown, flaps: ff.flaps,
      brakes: ff.brakes, tiltDeg: +ff.tiltDeg.toFixed(1), rocket: ff.rocket, stalled: ff.stalled,
      catapult: ff.catapult, cam: ff.cam,
      ringsPassed: ff.ringsPassed, ringsTotal: ff.ringsTotal,
      wondersVisited: Array.from(ff.wondersVisited),
      wondersCount: ff.wondersVisited.size,
      wondersTotal: LANDMARKS.length,
      underGoldenGate: ff.underGoldenGate,
      ringsVisible: ff.world ? ff.world.ringGroup.visible : false,
      landings: ff.landings, takeoffs: ff.takeoffs, landedOn: ff.landedOn, surfaceH: +s.h.toFixed(1),
      fps: Math.round(ff.fps), drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    };
  }

  function tickFps(dt) {
    ff.frames++; ff.fpsT += dt;
    if (ff.fpsT >= 0.5) { ff.fps = ff.frames / ff.fpsT; ff.frames = 0; ff.fpsT = 0; }
  }

  return {
    ff, loadWorld, enterPreview, start, exit, step, updateCamera, drawHud, spawn, teleport, cycleCamera, setPaused,
    getState, tickFps, rebuildForQuality, updateThrottleUI,
    toggleGear() { if (ff.onGround && ff.speed > 2) return; ff.gearDown = !ff.gearDown; showCallout(ff.gearDown ? "LANDING GEAR DOWN" : "LANDING GEAR UP", "good", 1.1); syncSwitches(); },
    cycleFlaps() { ff.flaps = (ff.flaps + 1) % 3; showCallout(craft().isGlider ? "SPEEDBRAKE " + ff.flaps * 50 + "%" : "FLAPS " + [0, 15, 30][ff.flaps] + "°", "good", 1.0); syncSwitches(); },
    toggleBrake() { ff.brakes = !ff.brakes; syncSwitches(); },
    toggleTiltOrRocket() {
      const c = craft();
      if (c.isTiltrotor) {
        opts.ffAutoTilt = false;
        const steps = [0, 45, 90];
        ff.tiltTarget = steps[(steps.indexOf(ff.tiltTarget) + 1) % 3];
        showCallout("NACELLES " + ff.tiltTarget + "° · MANUAL", "good", 1.2);
      } else if (c.isGlider) {
        ff.rocket = !ff.rocket;
        showCallout(ff.rocket ? "ROCKET BOOST ARMED · THROTTLE = THRUST" : "ROCKET OFF · UNPOWERED GLIDE", ff.rocket ? "warn" : "good", 1.6);
      }
      syncSwitches();
    },
    toggleRings() {
      opts.ffRings = !(opts.ffRings !== false);
      saveOpts();
      if (ff.world) ff.world.ringGroup.visible = opts.ffRings;
      showCallout(opts.ffRings ? "SKY RINGS ON" : "SKY RINGS OFF", "good", 1.0);
    },
  };
}
