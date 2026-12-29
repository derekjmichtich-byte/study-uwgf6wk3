// Fourth Down Duel v1.0.0 — pure game rules engine (no DOM). Works in browser and Node.
(function (root) {
  'use strict';

  // ---------- Seeded RNG ----------
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeRng(seed) {
    const f = mulberry32(typeof seed === 'string' ? hashStr(seed) : (seed >>> 0));
    return {
      next: f,
      int: (n) => Math.floor(f() * n),
      range: (a, b) => a + Math.floor(f() * (b - a + 1)),
      chance: (p) => f() < p,
      pick: (arr) => arr[Math.floor(f() * arr.length)],
    };
  }

  // ---------- Daily "Matchup of the Day" ----------
  // City names + color palettes + original emblem shapes only. No league marks, nicknames, or player names.
  const TEAMS = [
    { city: 'Cincinnati',   primary: '#f97316', secondary: '#111111', emblem: 'bolt' },
    { city: 'Pittsburgh',   primary: '#facc15', secondary: '#1f2937', emblem: 'star' },
    { city: 'Philadelphia', primary: '#0f766e', secondary: '#e5e7eb', emblem: 'shield' },
    { city: 'Dallas',       primary: '#1d4ed8', secondary: '#cbd5e1', emblem: 'star5' },
    { city: 'Green Bay',    primary: '#166534', secondary: '#fde047', emblem: 'pine' },
    { city: 'Chicago',      primary: '#1e3a8a', secondary: '#fb923c', emblem: 'diamond' },
    { city: 'Miami',        primary: '#14b8a6', secondary: '#fb7185', emblem: 'wave' },
    { city: 'Seattle',      primary: '#1e40af', secondary: '#84cc16', emblem: 'peak' },
    { city: 'Denver',       primary: '#ea580c', secondary: '#1e3a8a', emblem: 'peak' },
    { city: 'Buffalo',      primary: '#1d4ed8', secondary: '#dc2626', emblem: 'bolt' },
    { city: 'Baltimore',    primary: '#6d28d9', secondary: '#111111', emblem: 'shield' },
    { city: 'Kansas City',  primary: '#dc2626', secondary: '#facc15', emblem: 'arrow' },
    { city: 'Detroit',      primary: '#0284c7', secondary: '#e5e7eb', emblem: 'gear' },
    { city: 'Atlanta',      primary: '#b91c1c', secondary: '#111111', emblem: 'flame' },
    { city: 'Minneapolis',  primary: '#6d28d9', secondary: '#fde047', emblem: 'star' },
    { city: 'Tampa',        primary: '#b91c1c', secondary: '#9ca3af', emblem: 'sun' },
    { city: 'Charlotte',    primary: '#0891b2', secondary: '#111111', emblem: 'crown' },
    { city: 'Indianapolis', primary: '#1e40af', secondary: '#f1f5f9', emblem: 'horseshoe' },
    { city: 'Nashville',    primary: '#1e3a8a', secondary: '#7dd3fc', emblem: 'note' },
    { city: 'Jacksonville', primary: '#0f766e', secondary: '#d4a017', emblem: 'wave' },
    { city: 'Las Vegas',    primary: '#111111', secondary: '#d1d5db', emblem: 'diamond' },
    { city: 'Houston',      primary: '#1e3a8a', secondary: '#ef4444', emblem: 'star5' },
    { city: 'Cleveland',    primary: '#9a3412', secondary: '#f97316', emblem: 'shield' },
    { city: 'New Orleans',  primary: '#d4a017', secondary: '#111111', emblem: 'lily' },
    { city: 'Phoenix',      primary: '#b91c1c', secondary: '#fbbf24', emblem: 'sun' },
    { city: 'Boston',       primary: '#1e3a8a', secondary: '#dc2626', emblem: 'anchor' },
    { city: 'San Francisco',primary: '#b91c1c', secondary: '#d4a017', emblem: 'bridge' },
    { city: 'Los Angeles',  primary: '#2563eb', secondary: '#facc15', emblem: 'sun' },
  ];
  const DAILY_EPOCH = '2026-12-29';
  function dayNumber(dateKey) {
    const a = Date.parse(DAILY_EPOCH + 'T00:00:00Z'), b = Date.parse(dateKey + 'T00:00:00Z');
    return Math.round((b - a) / 86400000) + 1;
  }
  // Local calendar date (the player's own day) as YYYY-MM-DD.
  function localDateKey(d) {
    d = d || new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function dailyMatchup(dateKey) {
    const rng = makeRng('fdd-daily-' + dateKey);
    const a = rng.int(TEAMS.length);
    let b = rng.int(TEAMS.length - 1); if (b >= a) b++;
    const swap = rng.chance(0.5);
    const home = TEAMS[swap ? b : a], away = TEAMS[swap ? a : b];
    return { dateKey, day: dayNumber(dateKey), home, away, seed: hashStr('fdd-game-' + dateKey) };
  }

  // ---------- Plays ----------
  const OFFENSE_PLAYS = {
    run:   { id: 'run',   name: 'Run',       icon: '🏃', desc: 'Safe, steady yards. Beats Blitz.' },
    pass:  { id: 'pass',  name: 'Pass',      icon: '🎯', desc: 'Medium gains. Beats Run Stop.' },
    deep:  { id: 'deep',  name: 'Deep Shot', icon: '🚀', desc: 'Big-play gamble. Beats Coverage.' },
    trick: { id: 'trick', name: 'Trick Play',icon: '🎩', desc: 'Fakes out any defense for solid yards.' },
    hail:  { id: 'hail',  name: 'Hail Mary', icon: '🙏', desc: 'Desperation heave: touchdown or turnover.' },
  };
  const DEFENSE_PLAYS = {
    runstop:  { id: 'runstop',  name: 'Run Stop', icon: '🧱', desc: 'Stacks the box. Stops Run, weak vs Pass.' },
    coverage: { id: 'coverage', name: 'Coverage', icon: '🛡️', desc: 'Drops deep. Stops passes, weak vs Run.' },
    blitz:    { id: 'blitz',    name: 'Blitz',    icon: '⚡', desc: 'All-out rush. Crushes passes, weak vs Run.' },
  };
  // outcome of offense play vs defense play
  const MATRIX = {
    run:   { runstop: 'loss', coverage: 'neutral', blitz: 'win' },
    pass:  { runstop: 'win',  coverage: 'loss',    blitz: 'loss' },
    deep:  { runstop: 'neutral', coverage: 'loss', blitz: 'win' },
    trick: { runstop: 'win',  coverage: 'win',     blitz: 'win' },
    hail:  { runstop: 'neutral', coverage: 'loss', blitz: 'neutral' },
  };
  const COUNTER_DEF = { run: 'runstop', pass: 'coverage', deep: 'coverage', trick: null, hail: 'coverage' };
  const COUNTER_OFF = { runstop: 'pass', coverage: 'run', blitz: 'run' };

  const DIFFICULTY = {
    rookie: { name: 'Rookie', cpuAdapt: 0.15, cpuSpecial: 0.0, cpuFgNerve: 0.0, label: 'CPU calls plays mostly at random.' },
    pro:    { name: 'Pro',    cpuAdapt: 0.5,  cpuSpecial: 0.5, cpuFgNerve: 0.5, label: 'CPU studies your habits and adjusts.' },
    allpro: { name: 'All-Pro',cpuAdapt: 0.82, cpuSpecial: 0.9, cpuFgNerve: 1.0, label: 'CPU reads you hard and punishes patterns.' },
  };

  const FG_MAX = 55; // longest allowed field-goal attempt (yards)
  function fgDistance(ball) { return (100 - ball) + 17; }
  function fgChance(ball, kickerBonus) {
    const d = fgDistance(ball);
    let p = 0.97 - Math.max(0, d - 25) * 0.016;
    p = Math.max(0.3, Math.min(0.97, p));
    return Math.max(0.25, Math.min(0.98, p + (kickerBonus || 0)));
  }
  function inFgRange(ball) { return fgDistance(ball) <= FG_MAX; }

  // ---------- Game ----------
  function newGame(opts) {
    opts = opts || {};
    const diff = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'pro';
    const g = {
      version: 1,
      mode: opts.mode || 'daily',
      dateKey: opts.dateKey || null,
      day: opts.day || null,
      difficulty: diff,
      player: opts.player, cpu: opts.cpu,
      seed: opts.seed != null ? opts.seed : Math.floor(Math.random() * 1e9),
      rngState: null,
      score: { player: 0, cpu: 0 },
      driveIndex: 0,          // 0..3 (4+ = overtime)
      overtime: false,
      drives: [],             // results
      phase: 'pregame',       // pregame | call | driveEnd | gameEnd
      ball: 25, down: 1, toGo: 10, losStart: 25,
      clock: 15 * 60,
      specials: {
        player: { peek: 1, audible: 1, trick: 1, hail: 1 },
        cpu:    { trick: 1, hail: 1 },
      },
      peekActive: false,
      habits: { playerOff: { run: 0, pass: 0, deep: 0, trick: 0, hail: 0 }, playerDef: { runstop: 0, coverage: 0, blitz: 0 },
                cpuOff: { run: 0, pass: 0, deep: 0, trick: 0, hail: 0 } },
      lastPlayerCalls: { off: [], def: [] },
      highlight: null,
      log: [],
      drivePlays: 0,
      driveStartBall: 25,
    };
    return g;
  }

  function offenseSide(g) { return (g.driveIndex % 2 === 0) ? 'player' : 'cpu'; }
  function playerOnOffense(g) { return offenseSide(g) === 'player'; }
  function driveLabel(i) { if (i >= 4) return 'Overtime ' + (Math.floor((i - 4) / 2) + 1) + (i % 2 === 0 ? ' · Your Offense' : ' · Your Defense');
    return ['Drive 1 · Your Offense', 'Drive 2 · Your Defense', 'Drive 3 · Your Offense', 'Drive 4 · Your Defense'][i]; }

  function startDrive(g, rng) {
    g.ball = rng.range(20, 32);
    g.driveStartBall = g.ball;
    g.down = 1;
    g.losStart = g.ball;
    g.toGo = Math.min(10, 100 - g.ball);
    g.drivePlays = 0;
    g.peekActive = false;
    g.phase = 'call';
    g.clock = Math.max(g.clock, 0);
  }

  function ordinal(n) { return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : '4th'; }
  function downText(g) {
    const goal = g.losStart + g.toGo >= 100;
    return ordinal(g.down) + ' & ' + (goal ? 'Goal' : g.toGo);
  }
  function yardLineText(ball) {
    if (ball === 50) return '50';
    if (ball < 50) return 'OWN ' + ball;
    return 'OPP ' + (100 - ball);
  }

  // CPU tendency model -------------------------------------------------
  function tendency(counts) {
    const keys = Object.keys(counts);
    let total = 0; keys.forEach((k) => total += counts[k]);
    if (!total) return null;
    let best = keys[0]; keys.forEach((k) => { if (counts[k] > counts[best]) best = k; });
    return { key: best, share: counts[best] / total, total };
  }

  // CPU scouting: predict the player's next OFFENSE call from overall habits + what they did last time in this situation.
  function predictPlayerOff(g) {
    const h = g.habits.playerOff;
    const w = { run: h.run + 0.6, pass: h.pass + 0.6, deep: h.deep + 0.6 };
    const seq = g.lastPlayerCalls.off;
    if (seq.length >= 2) {
      const prev = seq[seq.length - 2];
      for (let i = 1; i < seq.length - 1; i++) if (seq[i - 1] === prev) w[seq[i]] = (w[seq[i]] || 0) + 1.6;
      w[seq[seq.length - 1]] += 0.8;
    }
    if (g.toGo <= 2) w.run += 1.2;
    if (g.down >= 3 && g.toGo >= 8) { w.pass += 0.8; w.deep += 0.8; }
    return w;
  }
  function predictPlayerDef(g) {
    const h = g.habits.playerDef;
    const w = { runstop: h.runstop + 0.6, coverage: h.coverage + 0.6, blitz: h.blitz + 0.6 };
    const seq = g.lastPlayerCalls.def;
    if (seq.length >= 2) {
      const prev = seq[seq.length - 2];
      for (let i = 1; i < seq.length - 1; i++) if (seq[i - 1] === prev) w[seq[i]] = (w[seq[i]] || 0) + 1.6;
      w[seq[seq.length - 1]] += 0.8;
    }
    if (g.toGo <= 2) w.runstop += 1.0;
    return w;
  }
  function cpuPickDefense(g, rng) {
    const D = DIFFICULTY[g.difficulty];
    const base = ['runstop', 'coverage', 'blitz'];
    let pick = rng.pick(base);
    const reads = (g.habits.playerOff.run + g.habits.playerOff.pass + g.habits.playerOff.deep) >= 2;
    if (reads && rng.chance(D.cpuAdapt)) {
      const w = predictPlayerOff(g);
      const EV = {
        runstop:  { run: 1.2, pass: 9.5, deep: 11 },
        coverage: { run: 4.3, pass: 2.2, deep: 5.5 },
        blitz:    { run: 10.4, pass: 3.0, deep: 16 },
      };
      let best = null, bv = 1e9;
      base.forEach((d) => { let v = 0; ['run', 'pass', 'deep'].forEach((o) => v += w[o] * EV[d][o]); if (v < bv) { bv = v; best = d; } });
      pick = best;
      if (rng.chance(0.18)) pick = rng.pick(base);
    } else {
      if (g.toGo <= 2 && rng.chance(0.35)) pick = 'runstop';
      if (g.down >= 3 && g.toGo >= 8 && rng.chance(0.3)) pick = rng.chance(0.5) ? 'coverage' : 'blitz';
    }
    return pick;
  }
  function cpuPickOffense(g, rng) {
    const D = DIFFICULTY[g.difficulty];
    const base = ['run', 'pass', 'deep'];
    let pick = rng.pick(base);
    const reads = (g.habits.playerDef.runstop + g.habits.playerDef.coverage + g.habits.playerDef.blitz) >= 2;
    if (reads && rng.chance(D.cpuAdapt)) {
      const w = predictPlayerDef(g);
      const EV = {
        run:  { runstop: 1.2, coverage: 4.3, blitz: 10.4 },
        pass: { runstop: 9.5, coverage: 2.2, blitz: 3.0 },
        deep: { runstop: 11,  coverage: 5.5, blitz: 16 },
      };
      let best = null, bv = -1e9;
      base.forEach((o) => { const v = EV[o].runstop * w.runstop + EV[o].coverage * w.coverage + EV[o].blitz * w.blitz; if (v > bv) { bv = v; best = o; } });
      pick = best;
      if (rng.chance(0.18)) pick = rng.pick(base);
    } else {
      if (g.toGo <= 2 && rng.chance(0.45)) pick = 'run';
      if (g.down >= 3 && g.toGo >= 12 && rng.chance(0.45)) pick = 'deep';
    }
    const needBig = (g.down === 4 && g.toGo >= 8) || (g.driveIndex >= 3 && g.score.cpu <= g.score.player && g.down >= 3);
    if (g.specials.cpu.hail > 0 && needBig && g.ball >= 40 && rng.chance(D.cpuSpecial * 0.6)) pick = 'hail';
    else if (g.specials.cpu.trick > 0 && g.down >= 3 && rng.chance(D.cpuSpecial * 0.25)) pick = 'trick';
    return pick;
  }
  function cpuFourthDownChoice(g, rng) {
    const D = DIFFICULTY[g.difficulty];
    const losing = g.score.cpu < g.score.player;
    const lastDrive = g.driveIndex === 3;
    if (inFgRange(g.ball)) {
      if (g.toGo <= 1 && g.ball < 90 && rng.chance(0.3)) return 'go';
      if (lastDrive && losing && (g.score.player - g.score.cpu) > 3 && g.ball >= 60) return 'go';
      if (g.ball < 52 && rng.chance(0.5 + 0.3 * D.cpuFgNerve)) return 'punt';
      return 'fg';
    }
    if (g.toGo <= 2) return 'go';
    if (lastDrive && losing) return 'go';
    if (g.ball >= 60 && g.toGo <= 4) return 'go';
    return 'punt';
  }

  // Dice helpers: returns { dice:[a,b], total }
  function roll2(rng) { const a = rng.range(1, 6), b = rng.range(1, 6); return { dice: [a, b], total: a + b }; }

  function resolvePlay(g, offPlay, defPlay, rng) {
    const off = offenseSide(g);
    const before = { ball: g.ball, down: g.down, toGo: g.toGo, downText: downText(g) };
    const outcome = MATRIX[offPlay][defPlay];
    const roll = roll2(rng);
    const r = roll.total; // 2..12
    let yards = 0, event = 'gain', note = '';
    if (offPlay === 'run') {
      if (outcome === 'win') yards = 5 + Math.round(r * 0.9);
      else if (outcome === 'neutral') yards = 1 + Math.round(r * 0.55);
      else yards = -2 + Math.round(r * 0.45);
      if (outcome === 'loss' && r <= 3 && rng.chance(0.12)) { event = 'fumble'; }
    } else if (offPlay === 'pass') {
      if (outcome === 'win') { if (r <= 3) { yards = 0; event = 'incomplete'; } else yards = 4 + r; }
      else if (outcome === 'loss' && defPlay === 'blitz') {
        if (r <= 6) { yards = -(2 + rng.range(1, 6)); event = 'sack'; }
        else if (r <= 8) { yards = 0; event = 'incomplete'; }
        else yards = 6 + r;
      } else { // coverage
        if (r <= 5) { yards = 0; event = 'incomplete'; }
        else if (r <= 7) yards = 1 + rng.range(0, 3);
        else yards = 4 + rng.range(0, 5);
        if (r === 2 && rng.chance(0.5)) event = 'interception';
      }
    } else if (offPlay === 'deep') {
      if (outcome === 'win') { if (r <= 4) { yards = 0; event = 'incomplete'; } else yards = 16 + r * 2; }
      else if (outcome === 'neutral') { if (r <= 6) { yards = 0; event = 'incomplete'; } else yards = 12 + r * 2; }
      else { if (r <= 7) { yards = 0; event = 'incomplete'; } else yards = 10 + r; if (r <= 3) event = 'interception'; }
    } else if (offPlay === 'trick') {
      yards = 7 + Math.round(r * 0.8);
    } else if (offPlay === 'hail') {
      const p = defPlay === 'coverage' ? 0.2 : 0.38;
      if (rng.chance(p)) { yards = 100 - g.ball; event = 'gain'; note = 'HAIL MARY CAUGHT!'; }
      else { yards = 0; event = rng.chance(0.45) ? 'interception' : 'incomplete'; }
    }
    if (event === 'incomplete' || event === 'interception') yards = 0;

    const res = {
      type: 'play', offense: off, offPlay, defPlay, outcome, dice: roll.dice, rollTotal: r,
      before, yards, event, note, firstDown: false, touchdown: false, turnover: false, safety: false, driveOver: false,
    };

    if (event === 'interception' || event === 'fumble') {
      res.turnover = true; res.driveOver = true;
      if (event === 'fumble') g.ball = Math.max(0, g.ball + yards);
      res.after = snapshot(g);
      endDrive(g, off === 'player' ? 'cpu' : 'player', event === 'fumble' ? 'Fumble lost' : 'Interception', res);
      return res;
    }

    let nb = g.ball + yards;
    if (nb <= 0 && yards < 0) {
      nb = 0; g.ball = 0; res.safety = true; res.driveOver = true;
      g.score[off === 'player' ? 'cpu' : 'player'] += 2;
      res.after = snapshot(g);
      endDrive(g, off === 'player' ? 'cpu' : 'player', 'Safety', res);
      return res;
    }
    nb = Math.max(0, nb);
    if (nb >= 100) {
      g.ball = 100; res.touchdown = true; res.driveOver = true; res.yards = 100 - before.ball;
      g.score[off] += 7;
      res.after = snapshot(g);
      endDrive(g, off, 'Touchdown', res);
      return res;
    }
    g.ball = nb;
    g.drivePlays++;
    const gained = g.ball - g.losStart;
    if (gained >= g.toGo) {
      res.firstDown = true;
      g.down = 1; g.losStart = g.ball; g.toGo = Math.min(10, 100 - g.ball);
    } else {
      g.down++;
      if (g.down > 4) {
        res.turnover = true; res.driveOver = true; res.event = 'downs';
        res.after = snapshot(g);
        endDrive(g, off === 'player' ? 'cpu' : 'player', 'Turnover on downs', res);
        return res;
      }
    }
    res.after = snapshot(g);
    return res;
  }

  function snapshot(g) { return { ball: g.ball, down: g.down, toGo: g.toGo, downText: downText(g), score: { player: g.score.player, cpu: g.score.cpu } }; }

  function resolveKick(g, kind, rng) {
    const off = offenseSide(g);
    const before = { ball: g.ball, down: g.down, toGo: g.toGo, downText: downText(g) };
    const res = { type: kind, offense: off, before, driveOver: true, dice: [], event: kind };
    if (kind === 'fg') {
      const roll = roll2(rng); res.dice = roll.dice;
      const chance = fgChance(g.ball, 0);
      // dice total 2..12 mapped: success if roll/12 under chance-ish, but keep probability ~= chance
      const ok = rng.chance(chance);
      res.distance = fgDistance(g.ball);
      res.chance = chance;
      if (ok) { res.good = true; g.score[off] += 3; endDrive(g, off, 'Field Goal', res); }
      else { res.good = false; endDrive(g, off === 'player' ? 'cpu' : 'player', 'Missed Field Goal', res); }
    } else {
      const dist = rng.range(34, 46);
      res.puntDistance = dist;
      let land = g.ball + dist;
      if (land >= 100) land = 80; // touchback
      res.land = land;
      endDrive(g, off === 'player' ? 'cpu' : 'player', 'Punt', res);
    }
    res.after = snapshot(g);
    return res;
  }

  function endDrive(g, scoredBy, how, res) {
    const off = offenseSide(g);
    // "won" from the player's perspective: player scored on offense, or CPU failed to score on defense
    const cpuScored = (how === 'Touchdown' || how === 'Field Goal' || how === 'Safety') && scoredBy === 'cpu';
    const playerScored = (how === 'Touchdown' || how === 'Field Goal' || how === 'Safety') && scoredBy === 'player';
    const won = off === 'player' ? playerScored : !cpuScored;
    const d = {
      index: g.driveIndex, offense: off, how, scoredBy, won,
      points: how === 'Touchdown' ? 7 : how === 'Field Goal' ? 3 : how === 'Safety' ? 2 : 0,
      downText: res && res.before ? res.before.downText : downText(g),
      plays: g.drivePlays, startBall: g.driveStartBall,
    };
    g.drives.push(d);
    // highlight: prefer a player TD, especially late down
    const tag = how === 'Touchdown' ? 'TD' : how === 'Field Goal' ? 'FG' : null;
    if (tag && scoredBy === 'player') {
      const score = (tag === 'TD' ? 10 : 4) + (res.before.down === 4 ? 3 : 0) + (g.highlight ? 0 : 1);
      if (!g.highlight || score > g.highlight.score) g.highlight = { score, text: tag + ' on ' + res.before.downText };
    } else if (off === 'cpu' && won) {
      const score = 3 + (how === 'Interception' || how === 'Fumble lost' ? 2 : 0);
      if (!g.highlight || score > g.highlight.score) g.highlight = { score, text: 'Defensive stop (' + how + ')' };
    }
    g.clock = Math.max(0, g.clock - (60 + g.drivePlays * 25));
    g.phase = 'driveEnd';
    g.peekActive = false;
  }

  function nextDrive(g, rng) {
    const i = g.driveIndex;
    if (i >= 3) {
      const tied = g.score.player === g.score.cpu;
      const otPairDone = i >= 5 && (i - 4) % 2 === 1;
      if (i === 3 && !tied) { g.phase = 'gameEnd'; return false; }
      if (otPairDone && !tied) { g.phase = 'gameEnd'; return false; }
      if (i >= 9) { g.phase = 'gameEnd'; return false; }
      if (i === 3) g.overtime = true;
    }
    g.driveIndex++;
    startDrive(g, rng);
    return true;
  }

  function resultText(g) {
    const reg = g.drives.filter((d) => d.index < 4);
    const won = reg.filter((d) => d.won).length;
    const squares = reg.map((d) => d.won ? '🟢' : '🔴').join('');
    const hl = g.highlight ? g.highlight.text : (g.score.player > g.score.cpu ? 'Hard-fought win' : 'Tough day at the office');
    let ot = '';
    if (g.overtime) {
      const r = g.score.player > g.score.cpu ? 'won in OT' : g.score.player < g.score.cpu ? 'lost in OT' : 'tied in OT';
      ot = ' · ' + r + ' ' + g.score.player + '–' + g.score.cpu;
    }
    return '🏈 Fourth Down Duel: ' + hl + ' · ' + won + '/4 drives scored · ' + squares + ot;
  }

  const api = {
    TEAMS, OFFENSE_PLAYS, DEFENSE_PLAYS, MATRIX, DIFFICULTY, COUNTER_DEF, COUNTER_OFF, FG_MAX,
    hashStr, makeRng, dailyMatchup, localDateKey, dayNumber,
    newGame, offenseSide, playerOnOffense, driveLabel, startDrive, downText, yardLineText, ordinal,
    cpuPickDefense, cpuPickOffense, cpuFourthDownChoice, resolvePlay, resolveKick, nextDrive, resultText,
    fgDistance, fgChance, inFgRange, tendency,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FDDEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
