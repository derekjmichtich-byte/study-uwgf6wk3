import * as THREE from "./vendor/three.module.min.js";
import { createSkyAndEnv } from "./textures.js";
import { AIRFIELDS, FF_SPAWNS, FF_WEATHERS, buildFreeFlightWorld, surfaceAt } from "./freeflight-world.js";

// ============================================================================
// Touchdown Pro v2.0.0 — Free Flight Simulator runtime (physics, cameras, HUD)
// ============================================================================

const KT = 0.514444;
const FPM = 196.850394;
const M2FT = 3.28084;
const D2R = Math.PI / 180;
const clamp = THREE.MathUtils.clamp;
const AF = Object.fromEntries(AIRFIELDS.map((a) => [a.id, a]));

const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3();
const _v = new THREE.Vector3(), _dq = new THREE.Quaternion(), _e = new THREE.Euler();
const _look = new THREE.Vector3(), _tmp = new THREE.Vector3();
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
  }

  function loadWorld(weather, quality) {
    disposeWorld();
    ff.weather = weather;
    ff.quality = quality;
    ff.sky = createSkyAndEnv(renderer, weather);
    ff.sky.skyMesh.scale.setScalar(6);
    scene.add(ff.sky.skyMesh);
    scene.environment = ff.sky.envMap;
    const fogDensity = quality === "perf" ? ff.sky.cfg.fogDensity * 1.5 : ff.sky.cfg.fogDensity * 0.8;
    scene.fog = new THREE.FogExp2(ff.sky.cfg.fogColor, fogDensity);
    renderer.toneMappingExposure = ff.sky.cfg.exposure;
    ctx.applySkyLights(ff.sky.cfg);
    const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), quality === "ultra" ? 8 : 4);
    ff.world = buildFreeFlightWorld(weather, quality, aniso);
    scene.add(ff.world.group);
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

  function spawn(spawnId) {
    const c = craft();
    ff.spawn = spawnId || ff.spawn;
    ff.onGround = true;
    ff.vel.set(0, 0, 0);
    ff.speed = 0;
    ff.gearDown = true;
    ff.flaps = c.isGlider ? 0 : 1;
    ff.brakes = false;
    ff.catapult = "none";
    ff.stalled = false;
    ff.airTime = 0;
    ff.tiltTarget = c.isTiltrotor ? 90 : 0;
    ff.tiltDeg = ff.tiltTarget;
    ff.rocket = false;
    ff.hookDown = false;
    const gh = c.gearHeight;

    if (ff.spawn === "air") {
      ff.pos.set(-900, 3000 / M2FT, 600);
      setQuatFromHeading(0, 0.02);
      const kts = c.isHeli ? 70 : c.isGlider ? 220 : Math.max(c.approachKts + 20, 120);
      ff.speed = kts * KT;
      _f.set(0, 0, -1).applyQuaternion(ff.q);
      ff.vel.copy(_f).multiplyScalar(ff.speed);
      ff.onGround = false;
      ff.gearDown = true;
      ff.flaps = 0;
      ff.spawnAf = null;
      ff.throttle = c.isHeli ? 0.55 : c.isGlider ? 0 : 0.7;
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
    camPos.set(0, 0, 0);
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
      ff.spawn === "air" ? "AIR START · FREE FLIGHT" :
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
    ff.vel.set(0, 0, 0); ff.speed = 0; ff.onGround = true; ff.gearDown = true;
    ff.catapult = a.carrier && !c.isHeli && !c.isTiltrotor ? "armed" : "none";
    ff.throttle = c.isHeli ? 0.2 : 0;
    ff.spawnAf = a.id;
    ff.tiltTarget = c.isTiltrotor ? 90 : 0; ff.tiltDeg = ff.tiltTarget;
    ff.brakes = false;
    camPos.set(0, 0, 0);
    updateCraftTransform();
    syncSwitches();
    updateThrottleUI();
  }

  function teleport(id) {
    if (id === "air" || id === "coastal" || id === "carrier" || id === "pine") spawn(id);
    else if (id === "redrock") placeOnStrip(AF.redrock);
    else if (id === "nearest") placeOnStrip(nearestAirfield());
    const label = id === "air" ? "AIR START" : id === "nearest" ? nearestAirfield().name.toUpperCase() : AF[id].name.toUpperCase();
    showCallout("TELEPORTED · " + label, "good", 2);
  }

  function crashRecover(reason) {
    const a = ff.spawnAf ? AF[ff.spawnAf] : nearestAirfield();
    audio.touchdownSound(true, false);
    ctx.spawnSmoke(ff.pos.x, ff.pos.y, ff.pos.z, 16);
    showCallout(reason + " · RESET TO " + a.name.toUpperCase(), "danger", 2.6);
    placeOnStrip(a);
  }

  function gradeTouchdown(surf, sinkFpm, bankDeg, centerErr) {
    const c = craft();
    ff.landings++;
    let score = 1000;
    score -= Math.max(0, sinkFpm - 90) * 0.9;
    score -= centerErr * 14;
    score -= bankDeg * 8;
    if (!surf.onRunway) score -= 150;
    score = Math.round(clamp(score, 100, 1000));
    const grade = score >= 900 ? "ACE" : score >= 780 ? "GOLD" : score >= 620 ? "SILVER" : "BRONZE";
    const medal = score >= 900 ? "🏆" : score >= 780 ? "🥇" : score >= 620 ? "🥈" : "🥉";
    let title = sinkFpm <= 120 ? "BUTTER LANDING" : "TOUCHDOWN";
    if (surf.af && surf.af.carrier) {
      if (c.hasTailhook && ff.hookDown) title = "CARRIER TRAP · WIRE CAUGHT";
      else if (c.isHeli || (c.isTiltrotor && ff.tiltDeg > 60)) title = "VTOL DECK LANDING";
      else title = "CARRIER TOUCHDOWN";
    }
    const where = surf.af ? surf.af.name : "Open Terrain";
    const el = $("ffGrade");
    el.innerHTML = '<div class="ffg-medal">' + medal + '</div><div><div class="ffg-title">' + title + " · " + where + '</div><div class="ffg-sub">' + grade + " · " + score + "/1000 · " + sinkFpm + " FPM · " + centerErr.toFixed(1) + ' m off center · Add power for TOUCH &amp; GO</div></div>';
    el.classList.add("show");
    ff.ringBannerTimer = 5.0;
    audio.touchdownSound(false, !!(surf.af && surf.af.carrier && c.hasTailhook));
    ctx.spawnSmoke(ff.pos.x, surf.h, ff.pos.z, 10);
    ff.landedOn = where;
  }

  function readInputs(dt) {
    let pitch = 0, roll = 0, yaw = 0;
    if (keys["KeyW"] || keys["ArrowUp"]) pitch -= 1;
    if (keys["KeyS"] || keys["ArrowDown"]) pitch += 1;
    if (keys["KeyA"] || keys["ArrowLeft"]) roll -= 1;
    if (keys["KeyD"] || keys["ArrowRight"]) roll += 1;
    if (keys["KeyQ"]) yaw -= 1;
    if (keys["KeyE"]) yaw += 1;
    if (touchCtrl.active) { pitch = touchCtrl.pitch; roll = touchCtrl.roll; }
    const qa = ctx.getQaCtrl();
    if (qa) {
      if (typeof qa.pitch === "number") pitch = qa.pitch;
      if (typeof qa.roll === "number") roll = qa.roll;
      if (typeof qa.yaw === "number") yaw = qa.yaw;
      if (typeof qa.throttle === "number") ff.throttle = qa.throttle;
      if (typeof qa.brake === "boolean") ff.brakes = qa.brake;
    }
    if (opts.invertPitch) pitch = -pitch;
    const up = keys["ShiftLeft"] || keys["ShiftRight"] || keys["KeyR"];
    const down = keys["ControlLeft"] || keys["ControlRight"];
    if (up) ff.throttle = Math.min(1, ff.throttle + dt * 0.5);
    if (down) ff.throttle = Math.max(0, ff.throttle - dt * 0.5);
    if (up || down) updateThrottleUI();
    return { pitch, roll, yaw };
  }

  function rotateBody(dp, dy, dr) {
    _e.set(dp, dy, dr, "XYZ");
    _dq.setFromEuler(_e);
    ff.q.multiply(_dq).normalize();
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
        ff.tiltTarget = ff.onGround ? 90 : ff.speed / KT < 55 ? 90 : ff.speed / KT < 95 ? 45 : 0;
      }
      const d = ff.tiltTarget - ff.tiltDeg;
      ff.tiltDeg += Math.sign(d) * Math.min(Math.abs(d), dt * 30);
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

    if (ff.catapult === "armed") {
      if (ff.throttle > 0.92) {
        ff.catapult = "firing";
        ff.catTimer = 0;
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
    ff.speed = Math.max(0, ff.speed);

    // steering: D / right roll or E rudder turns right
    const steer = clamp(inp.roll * 0.85 + inp.yaw * -1, -1, 1);
    const steerAuth = clamp(ff.speed / 6, 0, 1) * (1 - clamp((ff.speed - 75) / 70, 0, 0.7));
    hdg = (hdg + steer * 34 * steerAuth * dt * (c.id === "747" ? 0.65 : 1) + 360) % 360;

    const vr = Math.max(c.stallKts * 1.12, 38);
    const kts = ff.speed / KT;
    const pull = inp.pitch; // +1 = pull back
    let pitch = 0;
    if (!isVtol && pull > 0.1 && kts > vr * 0.8) pitch = clamp(0.2 * pull * (kts / vr), 0, 0.24);
    setQuatFromHeading(hdg, pitch);
    const hr = hdg * D2R;
    const fx = -Math.sin(hr), fz = -Math.cos(hr);
    ff.pos.x += fx * ff.speed * dt;
    ff.pos.z += fz * ff.speed * dt;

    let liftOff = false;
    if (c.isHeli) {
      if (ff.throttle > 0.53) liftOff = true;
    } else if (c.isTiltrotor && vb > 0.6) {
      if (ff.throttle > 0.55) liftOff = true;
    } else if (kts >= vr && pull > 0.15 && pitch > 0.04) {
      liftOff = true;
    } else if (kts >= vr * 1.3) {
      liftOff = true;
    } else if (a && a.carrier && ff.catapult === "none" && kts >= vr && ff.speed > 0 && ff.takeoffFromCat) {
      liftOff = true;
    }

    const surf = surfaceAt(ff.pos.x, ff.pos.z);
    ff.pos.y = surf.h + c.gearHeight;

    if (liftOff) {
      ff.onGround = false;
      ff.airTime = 0;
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

  function stepAir(dt, inp, c, s, vb, assisted) {
    ff.airTime += dt;
    const spd = Math.max(0.1, ff.vel.length());
    const kts = spd / KT;

    if (vb >= 0.55) {
      const hdg = headingOf(ff.q);
      let pitch = pitchOf(ff.q);
      let roll = rollOf(ff.q);
      const tgtPitch = -inp.pitch * 0.32;
      const tgtRoll = -inp.roll * 0.5;
      pitch += (tgtPitch - pitch) * Math.min(1, dt * 2.4);
      roll += (tgtRoll - roll) * Math.min(1, dt * 2.6);
      const nh = hdg + inp.yaw * -55 * dt;
      _e.set(pitch, -nh * D2R, roll, "YXZ");
      ff.q.setFromEuler(_e);
      _f.set(0, 0, -1).applyQuaternion(ff.q);
      _u.set(0, 1, 0).applyQuaternion(ff.q);

      const g = 9.81;
      const thrust = (ff.throttle / 0.5) * g;
      ff.vel.addScaledVector(_u, thrust * vb * dt);
      ff.vel.y -= g * dt;
      if (vb < 1) ff.vel.addScaledVector(_f, ff.throttle * c.accel * 1.2 * (1 - vb) * dt);
      const dragK = 0.55 + ff.vel.length() * 0.006;
      ff.vel.addScaledVector(ff.vel, -dragK * dt);
      ff.speed = ff.vel.length();
    } else {
      const pitchRate = 0.42 + c.pitchRate * 0.22; // ~30-36 deg/s
      const rollRate = 1.1 + c.rollRate * 0.55; // ~90-110 deg/s
      const controlAuth = clamp(kts / Math.max(30, c.stallKts * 0.8), 0.3, 1.1);
      let pIn = inp.pitch; // +1 = pull back = nose up
      const rIn = inp.roll;
      const stallK = (c.stallKts - ff.flaps * 7) * (ff.gearDown ? 0.98 : 1);
      ff.stalled = kts < stallK;
      if (assisted && ff.stalled && pIn > 0) pIn *= 0.3;

      let pitch = pitchOf(ff.q);
      let dp = pIn * pitchRate * controlAuth * dt;
      // Assisted: gentle auto-trim toward a shallow climb attitude when the stick is centered
      if (assisted && Math.abs(pIn) < 0.05 && !ff.stalled && _u_y(ff.q) > 0.15) {
        dp += (0.012 - pitch) * Math.min(1, dt * 0.9);
      }
      // Stall: nose drops, but never into an unrecoverable dive
      if (ff.stalled && pitch > -0.2) dp -= 0.28 * dt * (assisted ? 0.7 : 1.1);
      let dr = -rIn * rollRate * controlAuth * dt;
      if (assisted && _u_y(ff.q) > -0.2) {
        // Assisted: stick commands a bank angle (max ~50 deg) for easy coordinated turns
        const rl0 = rollOf(ff.q);
        const targetBank = -rIn * 0.87;
        dr = (targetBank - rl0) * Math.min(1, dt * 3.2);
      }
      let dy = inp.yaw * -0.5 * dt;
      const roll = rollOf(ff.q);
      _u.set(0, 1, 0).applyQuaternion(ff.q);
      const coordinated = Math.abs(inp.yaw) < 0.05 && _u.y > 0.2;
      rotateBody(dp, dy, dr);
      if (assisted && _u_y(ff.q) > 0.2) {
        // Assisted pitch envelope: keep kids & casual players inside +/-25 deg (Pro allows loops)
        const pa = pitchOf(ff.q);
        const lim = 25 * D2R;
        if (pa > lim) rotateBody(-(pa - lim) * Math.min(1, dt * 3), 0, 0);
        else if (pa < -lim) rotateBody((-lim - pa) * Math.min(1, dt * 3), 0, 0);
      }
      if (coordinated) {
        // yaw the heading toward the bank without disturbing pitch/roll (world-up yaw)
        const yawAmt = Math.sin(roll) * 0.55 * dt * clamp(kts / 120, 0.4, 1.3) * (assisted ? 1.2 : 1.0);
        _dq.setFromAxisAngle(_upW, yawAmt);
        ff.q.premultiply(_dq).normalize();
      }

      if (assisted && Math.abs(rIn) < 0.05) {
        const rl = rollOf(ff.q);
        _u.set(0, 1, 0).applyQuaternion(ff.q);
        if (_u.y > 0.1) rotateBody(0, 0, -rl * Math.min(1, dt * 1.8));
      }

      _f.set(0, 0, -1).applyQuaternion(ff.q);
      _u.set(0, 1, 0).applyQuaternion(ff.q);
      pitch = Math.asin(clamp(_f.y, -1, 1));

      // --- speed: stable target-speed model (throttle sets cruise speed; climb slows, dive speeds up)
      let v = ff.vel.length();
      const ab = c.hasAfterburner && ff.throttle > 0.9 ? 1.12 : 1;
      let targetK;
      if (c.isGlider && !ff.rocket) {
        targetK = 215 - Math.sin(pitch) * 110 - ff.flaps * 18 - (ff.brakes ? 25 : 0);
      } else {
        const thr = c.isGlider ? ff.throttle : ff.throttle;
        const top = c.maxKts * ab + (c.isGlider ? 60 : 0);
        const idle = Math.max(45, c.stallKts * 0.55);
        targetK = idle + thr * (top - idle) - Math.sin(pitch) * 70;
        targetK -= ff.flaps * 6 + (ff.gearDown ? 8 : 0) + (ff.brakes ? 30 : 0);
      }
      if (ff.stalled) targetK = Math.max(targetK, stallK * 0.8);
      const target = Math.max(8, targetK * KT);
      const rate = c.isGlider && !ff.rocket ? 0.25 : 0.45;
      v += (target - v) * Math.min(1, dt * rate) + (-Math.sin(pitch) * 9.81 * 0.35) * dt;
      v = clamp(v, 6, (c.maxKts * 1.2 + 60) * KT);

      // --- flight path follows pitch, with lift loss from low speed / bank
      const inverted = _u.y < 0;
      const vLevel = (c.isGlider && !ff.rocket ? 200 : Math.max(c.approachKts, 90)) * KT;
      const liftRatio = clamp((v / vLevel) * (v / vLevel), 0, 1.5);
      let gamma = pitch * 0.95;
      gamma += (liftRatio - 1) * 0.07 * (inverted ? -1 : 1);
      gamma -= (1 - Math.max(0, _u.y)) * 0.12;
      if (ff.stalled) gamma -= 0.25 * clamp((stallK - kts) / 20, 0, 1.5);
      gamma = clamp(gamma, -1.45, 1.45);

      const bh = headingOf(ff.q) * D2R;
      const cosG = Math.cos(gamma);
      _tmp.set(-Math.sin(bh) * cosG, Math.sin(gamma), -Math.cos(bh) * cosG).multiplyScalar(v);
      ff.vel.lerp(_tmp, Math.min(1, dt * 4.0));
      ff.vel.setLength(v);
      ff.vel.x += ff.windX * dt * 0.04;
      ff.speed = v;
    }

    ff.pos.addScaledVector(ff.vel, dt);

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
      if (water) {
        if (vtol && sinkFpm < 500) { /* heli can settle on water? no */ }
        crashRecover("DITCHED IN THE OCEAN"); return;
      }
      if (sinkFpm > (vtol ? 900 : 1100) || (bankDeg > 35 && !vtol) || Math.abs(pitch) > 0.6) {
        crashRecover(bankDeg > 35 && !vtol ? "WING STRIKE" : "HARD IMPACT");
        return;
      }
      if (!surf.onRunway && horiz > 45 && !vtol) { crashRecover("OFF-FIELD CRASH"); return; }

      ff.onGround = true;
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
      const d = Math.hypot(r.x - ff.pos.x, r.y - ff.pos.y, r.z - ff.pos.z);
      if (d < r.r * 0.95 + 6) {
        r.passed = true;
        ff.ringsPassed++;
        audio.beep(880, 0.1, "sine", 0.09);
        setTimeout(() => audio.beep(1320, 0.14, "sine", 0.08), 90);
        showCallout((r.kind === "arch" ? "ARCH FLY-THROUGH! · " : "RING! ") + ff.ringsPassed + "/" + ff.ringsTotal, "good", 1.4);
        continue;
      }
      if (d < bd) { bd = d; best = i; }
      r.mesh.material = ff.world.ringMats.goldMat;
      if (r.kind !== "arch") r.mesh.rotateZ(dt * 0.4);
    }
    ff.nextRing = best;
    if (best >= 0) {
      rings[best].mesh.material = ff.world.ringMats.nextMat;
      rings[best].mesh.scale.setScalar(1 + Math.sin(ff.time * 5) * 0.06);
    }
  }

  function updateCamera(dt) {
    if (!ff.loaded) return;
    const c = craft();
    const obj = getCraftObj();
    if (ff.preview || !ff.active) {
      const a = ff.time * 0.18;
      const dist = c.chaseOffset[2] * 1.25;
      _f.set(0, 0, -1).applyQuaternion(ff.q);
      camera.position.set(ff.pos.x + Math.sin(a) * dist - _f.x * 10, ff.pos.y + c.chaseOffset[1] * 0.9 + 3, ff.pos.z + Math.cos(a) * dist - _f.z * 10);
      camera.lookAt(ff.pos.x + _f.x * 30, ff.pos.y + 2, ff.pos.z + _f.z * 30);
      if (obj) obj.root.visible = true;
      return;
    }
    _f.set(0, 0, -1).applyQuaternion(ff.q);
    _u.set(0, 1, 0).applyQuaternion(ff.q);
    _r.set(1, 0, 0).applyQuaternion(ff.q);
    const flat = _tmp.set(_f.x, 0, _f.z);
    if (flat.lengthSq() < 0.01) flat.set(0, 0, -1);
    flat.normalize();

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
      const span = c.chaseOffset[2] * 0.9;
      _v.copy(ff.pos).addScaledVector(_r, span).addScaledVector(flat, span * 0.35).addScaledVector(_u, span * 0.12);
      if (camPos.lengthSq() === 0) camPos.copy(_v);
      camPos.lerp(_v, Math.min(1, dt * 4));
      camera.position.copy(camPos);
      camera.lookAt(ff.pos);
    } else {
      if (obj) obj.root.visible = true;
      const [, oy, oz] = c.chaseOffset;
      const back = Math.max(oz, 16);
      _v.copy(ff.pos).addScaledVector(flat, -back);
      _v.y += oy + 1.5;
      const gs = surfaceAt(_v.x, _v.z).h + 2;
      if (_v.y < gs) _v.y = gs;
      if (camPos.lengthSq() === 0) camPos.copy(_v);
      camPos.lerp(_v, Math.min(1, dt * 5));
      camera.position.copy(camPos);
      _look.copy(ff.pos).addScaledVector(flat, 40);
      _look.y += 2;
      camera.lookAt(_look);
    }
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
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

    // Compass tape
    const topY = mobile ? 106 : 62;
    const tapeW = mobile ? Math.min(250, w - 110) : Math.min(520, w * 0.42);
    const cx = w / 2;
    const pxPerDeg = tapeW / (mobile ? 90 : 120);
    const tapeH = mobile ? 30 : 34;
    g.fillStyle = "rgba(8, 15, 28, 0.72)";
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
      g.beginPath(); g.moveTo(x, topY + tapeH); g.lineTo(x, topY + tapeH - (major ? 10 : 5)); g.stroke();
      if (major) {
        const lbl = deg % 90 === 0 ? ["N", "E", "S", "W"][deg / 90] : String(deg / 10).padStart(2, "0");
        g.fillStyle = deg % 90 === 0 ? "#fbbf24" : "#e2f0ff";
        g.fillText(lbl, x, topY + (mobile ? 15 : 17));
      }
    }
    for (const a of AIRFIELDS) {
      const brg = (Math.atan2(a.x - ff.pos.x, -(a.z - ff.pos.z)) / D2R + 360) % 360;
      let diff = brg - hdg; if (diff > 180) diff -= 360; if (diff < -180) diff += 360;
      const x = cx + diff * pxPerDeg;
      if (Math.abs(x - cx) > tapeW / 2 - 8) continue;
      g.font = (mobile ? 11 : 13) + "px sans-serif";
      g.fillText(a.icon, x, topY + tapeH - 3);
    }
    g.restore();
    g.fillStyle = "#38bdf8";
    g.beginPath(); g.moveTo(cx, topY + tapeH + 1); g.lineTo(cx - 6, topY + tapeH + 8); g.lineTo(cx + 6, topY + tapeH + 8); g.fill();
    g.fillStyle = "rgba(8, 15, 28, 0.8)";
    roundRect(g, cx - 30, topY - 16, 60, 15, 5); g.fill();
    g.fillStyle = "#fff"; g.font = "800 11px ui-monospace, monospace"; g.textAlign = "center";
    g.fillText(String(Math.round(hdg) % 360).padStart(3, "0") + "° " + compassLabel(hdg), cx, topY - 4);

    // Radar
    const R = mobile ? 38 : 68;
    const rx = w - R - (mobile ? 8 : 18);
    const ry = mobile ? topY + 50 + R : h - R - 84;
    g.save();
    g.beginPath(); g.arc(rx, ry, R, 0, Math.PI * 2); g.clip();
    g.fillStyle = "rgba(4, 20, 14, 0.72)"; g.fillRect(rx - R, ry - R, R * 2, R * 2);
    g.strokeStyle = "rgba(56, 255, 140, 0.35)";
    g.beginPath(); g.arc(rx, ry, R * 0.5, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(rx - R, ry); g.lineTo(rx + R, ry); g.moveTo(rx, ry - R); g.lineTo(rx, ry + R); g.stroke();
    const range = 9000;
    const hr = hdg * D2R;
    const toRadar = (x, z) => {
      const dx = x - ff.pos.x, dz = z - ff.pos.z;
      const fwx = dx * -Math.sin(hr) + dz * -Math.cos(hr);
      const rgx = dx * Math.cos(hr) - dz * Math.sin(hr);
      return [rx + (rgx / range) * R, ry - (fwx / range) * R];
    };
    g.font = "700 " + (mobile ? 9 : 10) + "px ui-monospace, monospace";
    g.textAlign = "center";
    if (ff.world && ff.world.ringGroup.visible) {
      ff.world.rings.forEach((r, i) => {
        if (r.passed) return;
        const [x, y] = toRadar(r.x, r.z);
        g.fillStyle = i === ff.nextRing ? "#7df9ff" : "rgba(251, 191, 36, 0.9)";
        g.beginPath(); g.arc(x, y, i === ff.nextRing ? 3.5 : 2, 0, Math.PI * 2); g.fill();
      });
    }
    for (const a of AIRFIELDS) {
      const [x, y] = toRadar(a.x, a.z);
      g.fillStyle = a.carrier ? "#fbbf24" : "#38bdf8";
      g.fillRect(x - 3, y - 3, 6, 6);
      if (!mobile) { g.fillStyle = "#e2f0ff"; g.fillText(a.short, x, y - 6); }
    }
    g.restore();
    g.strokeStyle = "rgba(56, 255, 140, 0.7)"; g.lineWidth = 1.5;
    g.beginPath(); g.arc(rx, ry, R, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#38ff8c";
    g.beginPath(); g.moveTo(rx, ry - 7); g.lineTo(rx + 5, ry + 5); g.lineTo(rx, ry + 2); g.lineTo(rx - 5, ry + 5); g.closePath(); g.fill();
    g.fillStyle = "rgba(200,255,220,0.8)"; g.font = "700 9px ui-monospace, monospace";
    g.fillText("9km", rx, ry + R + 10);

    // Rings counter
    if (ff.world && ff.world.ringGroup.visible) {
      g.fillStyle = "rgba(8, 15, 28, 0.7)";
      const bw = mobile ? 92 : 130;
      const by = mobile ? topY + 44 : topY + 50;
      roundRect(g, 8, by, bw, 22, 7); g.fill();
      g.fillStyle = "#fbbf24"; g.font = "800 " + (mobile ? 10 : 12) + "px ui-monospace, monospace"; g.textAlign = "left";
      let extra = "";
      if (ff.nextRing >= 0 && !mobile) {
        const r = ff.world.rings[ff.nextRing];
        extra = " · " + (Math.hypot(r.x - ff.pos.x, r.z - ff.pos.z) / 1000).toFixed(1) + "km";
      }
      g.fillText("◯ " + ff.ringsPassed + "/" + ff.ringsTotal + extra, 14, by + 15);
    }

    // status flags
    const flags = [];
    if (ff.stalled && !ff.onGround) flags.push(["STALL", "#ff4d5e"]);
    if (!ff.gearDown && ff.agl < 120 && ff.vs < -1) flags.push(["GEAR UP", "#ff4d5e"]);
    if (ff.catapult === "armed") flags.push(["CATAPULT ARMED · FULL THROTTLE", "#fbbf24"]);
    if (c.isGlider) flags.push([ff.rocket ? "ROCKET BOOST" : "UNPOWERED GLIDE", ff.rocket ? "#fb923c" : "#93c5fd"]);
    if (c.isTiltrotor) flags.push(["NACELLES " + Math.round(ff.tiltDeg) + "°", "#7dd3fc"]);
    if (flags.length) {
      g.textAlign = "center"; g.font = "800 " + (mobile ? 11 : 13) + "px ui-monospace, monospace";
      let fy = mobile ? h - 215 : h - 118;
      for (const [t, colr] of flags) {
        const tw = g.measureText(t).width + 18;
        g.fillStyle = "rgba(8, 15, 28, 0.75)"; roundRect(g, cx - tw / 2, fy - 14, tw, 20, 6); g.fill();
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
    ff.cam = ff.cam === "chase" ? "cockpit" : ff.cam === "cockpit" ? "wing" : "chase";
    camPos.set(0, 0, 0);
    const obj = getCraftObj();
    if (obj) obj.root.visible = ff.cam !== "cockpit";
    const names = { chase: "CHASE CAM", cockpit: "COCKPIT HUD CAM", wing: "WING / FLYBY CAM" };
    showCallout(names[ff.cam], "good", 1.0);
    $("btnCam").textContent = ff.cam === "cockpit" ? "HUD" : ff.cam === "wing" ? "WING" : "CHASE";
    $("swCamMob").firstElementChild.textContent = ff.cam === "cockpit" ? "HUD ON" : ff.cam === "wing" ? "WING" : "CHASE";
  }

  function setPaused(p) {
    if (!ff.active) return;
    ff.paused = p;
    $("ffPauseOverlay").classList.toggle("hidden", !p);
    if (p) {
      $("ffPauseStats").textContent = craft().name + " · Rings " + ff.ringsPassed + "/" + ff.ringsTotal + " · Landings " + ff.landings + " · Max alt " + Math.round(ff.maxAlt).toLocaleString() + " ft";
    }
  }

  function getState() {
    const s = ff.loaded ? surfaceAt(ff.pos.x, ff.pos.z) : { h: 0 };
    return {
      active: ff.active, preview: ff.preview, paused: ff.paused, loaded: ff.loaded,
      aircraft: craft().id, weather: ff.weather, spawn: ff.spawn, camera: ff.cam,
      x: +ff.pos.x.toFixed(1), y: +ff.pos.y.toFixed(1), z: +ff.pos.z.toFixed(1),
      speedKts: Math.round(ff.speed / KT), altFt: Math.round(ff.altFt), aglFt: Math.round(ff.agl * M2FT),
      vsFpm: Math.round(ff.vs * FPM), heading: +ff.heading.toFixed(1),
      pitchDeg: +(pitchOf(ff.q) / D2R).toFixed(1), rollDeg: +(rollOf(ff.q) / D2R).toFixed(1),
      throttle: +ff.throttle.toFixed(2), onGround: ff.onGround, gearDown: ff.gearDown, flaps: ff.flaps,
      tiltDeg: Math.round(ff.tiltDeg), brakes: ff.brakes, catapult: ff.catapult, stalled: ff.stalled, rocket: ff.rocket,
      turnAccumDeg: Math.round(ff.turnAccum), ringsPassed: ff.ringsPassed, ringsTotal: ff.ringsTotal,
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
