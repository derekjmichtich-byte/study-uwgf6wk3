/* Fourth Down Duel v1.0.0 — UI, rendering, audio, voice coach */
(function () {
  'use strict';
  const E = window.FDDEngine;
  const $ = (id) => document.getElementById(id);
  const VERSION = '1.0.0';
  const GAME_ID = 'fourth-down-duel';
  const SHARE_URL = 'https://boring-hub-preview.vercel.app/games/fourth-down-duel/';

  // ---------------- storage ----------------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  let soundOn = store.get('fdd_sound', true);
  let voiceOn = store.get('fdd_voice', true);
  let difficulty = store.get('fdd_difficulty', 'pro');
  if (!E.DIFFICULTY[difficulty]) difficulty = 'pro';

  // ---------------- audio (Web Audio, no assets) ----------------
  const AudioFX = (() => {
    let ctx = null;
    function ac() {
      if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; } }
      if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      return ctx;
    }
    function tone(freq, dur, type, gain, when, slideTo) {
      const c = ac(); if (!c || !soundOn) return;
      const t0 = c.currentTime + (when || 0);
      const o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain || 0.2, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.05);
    }
    function noise(dur, gain, freq, when, type) {
      const c = ac(); if (!c || !soundOn) return;
      const t0 = c.currentTime + (when || 0);
      const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
      const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 1200;
      const g = c.createGain(); g.gain.setValueAtTime(gain || 0.2, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f).connect(g).connect(c.destination); src.start(t0);
    }
    return {
      unlock: ac,
      click() { tone(620, 0.06, 'triangle', 0.12); },
      whistle() { tone(2300, 0.18, 'square', 0.06); tone(2450, 0.22, 'square', 0.05, 0.16); noise(0.35, 0.05, 3000); },
      flip() { noise(0.08, 0.18, 2500, 0, 'highpass'); tone(420, 0.05, 'triangle', 0.08); },
      dice() { for (let i = 0; i < 6; i++) noise(0.05, 0.16, 1800 + Math.random() * 1500, i * 0.09, 'bandpass'); },
      flick() { noise(0.12, 0.2, 900, 0, 'bandpass'); tone(300, 0.18, 'sine', 0.08, 0, 120); },
      crowd(big) { noise(big ? 1.8 : 0.9, big ? 0.22 : 0.12, 700, 0, 'bandpass'); },
      thud() { tone(90, 0.25, 'sine', 0.35, 0, 40); noise(0.15, 0.2, 300, 0, 'lowpass'); },
      td() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'square', 0.09, i * 0.13)); [523, 659, 784, 1047].forEach((f) => tone(f, 0.9, 'triangle', 0.06, 0.55)); this.crowd(true); },
      good() { tone(660, 0.12, 'triangle', 0.15); tone(880, 0.18, 'triangle', 0.15, 0.1); },
      bad() { tone(220, 0.3, 'sawtooth', 0.1, 0, 140); },
      win() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'square', 0.08, i * 0.15)); this.crowd(true); },
    };
  })();

  // ---------------- Voice Coach (Web Speech API) ----------------
  const Voice = {
    speaking: false,
    supported() { try { return 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function'; } catch (e) { return false; } },
    pick() {
      try {
        const list = window.speechSynthesis.getVoices() || [];
        return list.find((v) => /en[-_]US/i.test(v.lang) && /natural|google|samantha|aria/i.test(v.name)) || list.find((v) => /^en/i.test(v.lang)) || null;
      } catch (e) { return null; }
    },
    say(text) {
      if (!voiceOn || !this.supported()) return false;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(String(text).replace(/[🏈📋🎓🗣️]/g, ''));
        const v = this.pick(); if (v) u.voice = v;
        u.rate = 1.0; u.pitch = 1.0; u.volume = 1;
        window.speechSynthesis.speak(u);
        return true;
      } catch (e) { return false; }
    },
    stop() { try { if (this.supported()) window.speechSynthesis.cancel(); } catch (e) {} },
  };

  // ---------------- Emblems (original shapes) ----------------
  function emblemSVG(team, size) {
    const p = team.primary, s = team.secondary;
    const shapes = {
      bolt: '<path d="M54 14 L30 54 H46 L40 86 L72 42 H54 Z" fill="' + s + '"/>',
      star: '<path d="M50 16 L58 40 L84 40 L63 55 L71 80 L50 65 L29 80 L37 55 L16 40 L42 40 Z" fill="' + s + '"/>',
      star5: '<path d="M50 16 L58 40 L84 40 L63 55 L71 80 L50 65 L29 80 L37 55 L16 40 L42 40 Z" fill="' + s + '" stroke="#fff" stroke-width="2"/>',
      shield: '<path d="M50 14 L80 24 V50 C80 68 66 80 50 86 C34 80 20 68 20 50 V24 Z" fill="' + s + '"/><path d="M50 26 L68 32 V50 C68 61 60 69 50 73 C40 69 32 61 32 50 V32 Z" fill="' + p + '"/>',
      pine: '<path d="M50 14 L66 38 H58 L72 58 H62 L76 76 H24 L38 58 H28 L42 38 H34 Z" fill="' + s + '"/><rect x="46" y="76" width="8" height="10" fill="' + s + '"/>',
      diamond: '<path d="M50 14 L82 50 L50 86 L18 50 Z" fill="' + s + '"/><path d="M50 30 L68 50 L50 70 L32 50 Z" fill="' + p + '"/>',
      wave: '<path d="M16 56 Q28 40 40 56 T64 56 T88 56" stroke="' + s + '" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M16 72 Q28 56 40 72 T64 72 T88 72" stroke="' + s + '" stroke-width="6" fill="none" stroke-linecap="round" opacity="0.8"/>',
      peak: '<path d="M14 78 L38 34 L50 54 L64 26 L86 78 Z" fill="' + s + '"/><path d="M58 38 L64 26 L71 40 L64 44 Z" fill="#fff"/>',
      arrow: '<path d="M20 66 L50 24 L80 66 L66 66 L50 44 L34 66 Z" fill="' + s + '"/>',
      gear: '<circle cx="50" cy="50" r="26" fill="' + s + '"/><circle cx="50" cy="50" r="11" fill="' + p + '"/>' + [0, 60, 120, 180, 240, 300].map((a) => '<rect x="45" y="14" width="10" height="14" fill="' + s + '" transform="rotate(' + a + ' 50 50)"/>').join(''),
      flame: '<path d="M50 12 C62 32 76 40 72 62 C70 76 60 86 50 86 C38 86 28 76 28 62 C28 50 38 46 40 34 C46 42 48 30 50 12 Z" fill="' + s + '"/><path d="M50 46 C56 56 60 60 58 70 C56 77 44 77 42 70 C40 62 47 58 50 46 Z" fill="' + p + '"/>',
      sun: '<circle cx="50" cy="50" r="17" fill="' + s + '"/>' + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => '<rect x="47" y="12" width="6" height="14" rx="3" fill="' + s + '" transform="rotate(' + a + ' 50 50)"/>').join(''),
      crown: '<path d="M20 72 L24 34 L38 52 L50 26 L62 52 L76 34 L80 72 Z" fill="' + s + '"/><rect x="20" y="72" width="60" height="8" fill="' + s + '"/>',
      horseshoe: '<path d="M30 82 V50 A20 20 0 0 1 70 50 V82" stroke="' + s + '" stroke-width="12" fill="none" stroke-linecap="round"/>',
      note: '<ellipse cx="38" cy="70" rx="12" ry="9" fill="' + s + '" transform="rotate(-20 38 70)"/><rect x="47" y="22" width="6" height="46" fill="' + s + '"/><path d="M47 22 Q70 24 70 42 Q62 32 53 34 Z" fill="' + s + '"/>',
      lily: '<path d="M50 14 C56 30 66 36 66 52 C66 64 58 70 50 70 C42 70 34 64 34 52 C34 36 44 30 50 14 Z" fill="' + s + '"/><path d="M34 50 C20 50 16 62 24 72 C32 66 36 60 38 56 Z" fill="' + s + '"/><path d="M66 50 C80 50 84 62 76 72 C68 66 64 60 62 56 Z" fill="' + s + '"/><rect x="30" y="74" width="40" height="6" rx="3" fill="' + s + '"/>',
      anchor: '<circle cx="50" cy="24" r="7" stroke="' + s + '" stroke-width="5" fill="none"/><rect x="47" y="30" width="6" height="50" fill="' + s + '"/><rect x="34" y="38" width="32" height="6" fill="' + s + '"/><path d="M22 58 Q26 82 50 82 Q74 82 78 58" stroke="' + s + '" stroke-width="6" fill="none" stroke-linecap="round"/>',
      bridge: '<path d="M14 70 Q50 20 86 70" stroke="' + s + '" stroke-width="6" fill="none"/><rect x="12" y="66" width="76" height="6" fill="' + s + '"/><rect x="28" y="44" width="4" height="24" fill="' + s + '"/><rect x="48" y="38" width="4" height="30" fill="' + s + '"/><rect x="68" y="44" width="4" height="24" fill="' + s + '"/>',
    };
    const inner = shapes[team.emblem] || shapes.star;
    return '<svg class="crest" viewBox="0 0 100 100" width="' + (size || 40) + '" height="' + (size || 40) + '" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="47" fill="' + p + '" stroke="' + s + '" stroke-width="5"/>' +
      '<circle cx="50" cy="50" r="38" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="2"/>' + inner + '</svg>';
  }

  // ---------------- state ----------------
  let mode = 'daily';
  let todayKey = E.localDateKey();
  let matchup = E.dailyMatchup(todayKey);
  let exhibition = null;
  let playerSide = 'home';
  let G = null;
  let rng = null;
  let busy = false;
  let fast = false;
  let pendingFourth = null; // 'go' chosen
  let armedSpecial = null;  // 'trick' | 'hail'
  let lastResult = null;    // last resolved play for audible
  let audibleSnapshot = null;
  let anim = { ballPos: 25, ballAnim: null, ballRot: 0, ballAir: 0, particles: [], shake: 0, chains: null, flash: 0 };
  let tutIndex = 0;
  let tutReturnToPre = false;

  const canvas = $('field');
  const ctx = canvas.getContext('2d');

  function curMatchup() { return mode === 'daily' ? matchup : exhibition; }
  function makeExhibition() {
    const seed = Math.floor(Math.random() * 1e9);
    const r = E.makeRng(seed);
    const a = r.int(E.TEAMS.length); let b = r.int(E.TEAMS.length - 1); if (b >= a) b++;
    return { dateKey: null, day: null, home: E.TEAMS[a], away: E.TEAMS[b], seed };
  }
  exhibition = makeExhibition();

  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200); }
  const wait = (ms) => new Promise((res) => setTimeout(res, fast ? Math.min(ms, 5) : ms));

  // ---------------- pre-game ----------------
  function renderPre() {
    const m = curMatchup();
    $('preBadge').textContent = mode === 'daily' ? ('MATCHUP OF THE DAY #' + m.day + ' · ' + prettyDate(m.dateKey)) : 'EXHIBITION MATCHUP';
    $('dailyTag').textContent = mode === 'daily' ? ('Matchup of the Day #' + m.day + ' · ' + m.home.city + ' vs ' + m.away.city) : ('Exhibition · ' + m.home.city + ' vs ' + m.away.city);
    $('preCrestH').innerHTML = emblemSVG(m.home, 58);
    $('preCrestA').innerHTML = emblemSVG(m.away, 58);
    $('preNameH').textContent = m.home.city;
    $('preNameA').textContent = m.away.city;
    $('pickHome').classList.toggle('sel', playerSide === 'home');
    $('pickAway').classList.toggle('sel', playerSide === 'away');
    $('modeDaily').classList.toggle('sel', mode === 'daily');
    $('modeExh').classList.toggle('sel', mode === 'exhibition');
    document.querySelectorAll('#diffs button').forEach((b) => b.classList.toggle('sel', b.dataset.diff === difficulty));
    const tips = {
      rookie: '💡 Tip: Run beats Blitz, Pass beats Run Stop, Deep Shot beats Coverage. Mix your calls so the CPU can’t read you.',
      pro: '💡 Tip: The Pro CPU studies your habits. Check the Scouting Report, and save your Peek for a big 3rd or 4th down.',
      allpro: '💡 Tip: All-Pro reads patterns — if you repeat a play or a sequence, it will counter. Change up after every snap.',
    };
    $('preTip').textContent = tips[difficulty] + ' On 4th down in range, kick the field goal. You play offense on drives 1 & 3 and defense on drives 2 & 4.';
    renderScoreboardTeams();
  }
  function prettyDate(k) { if (!k) return ''; const [y, mo, d] = k.split('-').map(Number); return new Date(y, mo - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }

  function renderScoreboardTeams() {
    const m = curMatchup();
    const you = playerSide === 'home' ? m.home : m.away;
    const cpu = playerSide === 'home' ? m.away : m.home;
    $('crestL').innerHTML = emblemSVG(you, 40);
    $('crestR').innerHTML = emblemSVG(cpu, 40);
    $('nameL').textContent = you.city;
    $('nameR').textContent = cpu.city;
  }

  // ---------------- game flow ----------------
  function startGame() {
    const m = curMatchup();
    const you = playerSide === 'home' ? m.home : m.away;
    const cpu = playerSide === 'home' ? m.away : m.home;
    const seed = mode === 'daily' ? (m.seed ^ E.hashStr(difficulty + playerSide)) : Math.floor(Math.random() * 1e9);
    G = E.newGame({ mode, dateKey: m.dateKey, day: m.day, difficulty, player: you, cpu, seed });
    G.rngSeed = seed >>> 0;
    rng = E.makeRng(G.rngSeed);
    E.startDrive(G, rng);
    anim.ballPos = G.ball; anim.particles = [];
    pendingFourth = null; armedSpecial = null; lastResult = null;
    $('preModal').classList.add('hidden');
    $('resultModal').classList.add('hidden');
    $('driveModal').classList.add('hidden');
    AudioFX.unlock(); AudioFX.whistle();
    resetCards();
    renderAll();
    showBanner('KICKOFF!', E.driveLabel(0), '', 1400);
    if (voiceOn && !store.get('fdd_tutorialDone', false)) { setTimeout(() => openTutorial(false), 600); }
  }

  function resetCards() {
    ['cardL', 'cardR'].forEach((id) => { $(id).classList.remove('flip', 'win', 'lose'); });
    $('outcomeText').textContent = 'Pick your play card to snap the ball.';
    $('outcomeText').className = 'outcome';
    setDie($('die1'), 0); setDie($('die2'), 0);
  }

  function renderAll() {
    if (!G) { renderScoreboardTeams(); return; }
    $('ptsL').textContent = G.score.player;
    $('ptsR').textContent = G.score.cpu;
    const pOff = E.playerOnOffense(G);
    $('teamL').classList.toggle('poss', pOff && G.phase !== 'gameEnd');
    $('teamR').classList.toggle('poss', !pOff && G.phase !== 'gameEnd');
    $('drvText').textContent = G.phase === 'gameEnd' ? 'FINAL' : (G.driveIndex >= 4 ? 'OVERTIME' : 'DRIVE ' + (G.driveIndex + 1) + ' OF 4') + ' · ' + (pOff ? 'YOUR OFFENSE' : 'YOUR DEFENSE');
    $('ddText').textContent = G.phase === 'gameEnd' ? (G.score.player + ' – ' + G.score.cpu) : (E.downText(G) + ' · ' + E.yardLineText(G.ball));
    const q = G.driveIndex < 2 ? 'Q4' : 'Q4';
    const mm = Math.floor(G.clock / 60), ss = G.clock % 60;
    $('clkText').textContent = (G.overtime ? 'OT' : q) + ' · ' + mm + ':' + String(ss).padStart(2, '0');
    const dots = $('driveDots'); dots.innerHTML = '';
    const n = Math.max(4, G.drives.length + (G.phase === 'gameEnd' ? 0 : 1));
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i');
      const d = G.drives[i];
      if (d) el.className = d.won ? 'w' : 'l'; else if (i === G.driveIndex && G.phase !== 'gameEnd') el.className = 'cur';
      dots.appendChild(el);
    }
    renderCalls();
    renderScout();
  }

  function renderCalls() {
    const box = $('calls'); box.innerHTML = '';
    const pOff = E.playerOnOffense(G);
    const canCall = G.phase === 'call' && !busy;
    $('callTitle').textContent = pOff ? 'Your Offense · Pick a play' : 'Your Defense · Pick a call';
    $('callHint').textContent = pOff ? 'CPU defense is hidden' : 'CPU offense is hidden';
    const plays = pOff ? ['run', 'pass', 'deep'] : ['runstop', 'coverage', 'blitz'];
    plays.forEach((id) => {
      const p = pOff ? E.OFFENSE_PLAYS[id] : E.DEFENSE_PLAYS[id];
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'call ' + (pOff ? 'off-' : 'df-') + id; b.dataset.play = id;
      b.innerHTML = '<span class="ic">' + p.icon + '</span><span class="nm">' + p.name + '</span><span class="ds">' + p.desc + '</span>';
      b.disabled = !canCall || (pOff && G.down === 4 && pendingFourth !== 'go');
      b.onclick = () => onCall(id);
      box.appendChild(b);
    });
    // 4th down row (player offense only)
    const showFourth = pOff && G.down === 4 && G.phase === 'call' && pendingFourth !== 'go';
    $('fourthRow').classList.toggle('hidden', !showFourth);
    if (showFourth) {
      const dist = E.fgDistance(G.ball);
      const inRange = E.inFgRange(G.ball);
      $('btnFG').disabled = !inRange || busy;
      $('fgInfo').textContent = inRange ? (dist + ' yd · ' + Math.round(E.fgChance(G.ball) * 100) + '%') : (dist + ' yd · too far');
      $('btnGo').disabled = busy; $('btnPunt').disabled = busy;
    }
    // specials
    const sp = G.specials.player;
    $('spPeekN').textContent = sp.peek + ' left';
    $('spAudN').textContent = sp.audible + ' left';
    $('spTrickN').textContent = sp.trick + ' left';
    $('spHailN').textContent = sp.hail + ' left';
    $('spPeek').disabled = !(canCall && sp.peek > 0 && !G.peekActive);
    const audOk = sp.audible > 0 && lastResult && lastResult.type === 'play' && G.phase === 'call' && !busy && lastResult.playerLost && lastResult.driveIndex === G.driveIndex;
    $('spAudible').disabled = !audOk;
    $('spTrick').disabled = !(canCall && pOff && sp.trick > 0);
    const hailOk = canCall && pOff && sp.hail > 0 && (G.down >= 3 || G.ball >= 55);
    $('spHail').disabled = !hailOk;
    $('spTrick').classList.toggle('armed', armedSpecial === 'trick');
    $('spHail').classList.toggle('armed', armedSpecial === 'hail');
    $('callBox').classList.toggle('hidden', G.phase !== 'call');
  }

  function renderScout() {
    const pOff = E.playerOnOffense(G);
    const D = E.DIFFICULTY[G.difficulty];
    let txt = '';
    const bars = $('scoutBars'); bars.innerHTML = '';
    if (pOff) {
      const h = G.habits.playerOff; const tot = h.run + h.pass + h.deep;
      if (tot < 2) txt = 'CPU coach has no film on you yet. Mix Run, Pass, and Deep Shot early.';
      else {
        const t = E.tendency({ run: h.run, pass: h.pass, deep: h.deep });
        const nm = E.OFFENSE_PLAYS[t.key].name;
        const counter = E.DEFENSE_PLAYS[E.COUNTER_DEF[t.key]].name;
        txt = 'You’ve called <b>' + nm + '</b> ' + Math.round(t.share * 100) + '% of the time. ' +
          (G.difficulty === 'rookie' ? 'The Rookie CPU rarely adjusts.' : 'Expect the ' + D.name + ' CPU to lean <b>' + counter + '</b>' + (t.key !== 'run' ? ' or Blitz' : '') + ' — consider switching it up.');
        [['Run', h.run], ['Pass', h.pass], ['Deep', h.deep]].forEach(([n, v]) => { bars.innerHTML += '<span>' + n + '</span><span class="bar"><i style="width:' + (tot ? (v / tot) * 100 : 0) + '%"></i></span><span>' + v + '</span>'; });
      }
    } else {
      const h = G.habits.cpuOff; const tot = h.run + h.pass + h.deep;
      const pd = G.habits.playerDef; const ptot = pd.runstop + pd.coverage + pd.blitz;
      if (tot < 2) txt = 'No film on the CPU offense yet. Watch what it likes to call.';
      else {
        const t = E.tendency({ run: h.run, pass: h.pass, deep: h.deep });
        txt = 'CPU offense leans <b>' + E.OFFENSE_PLAYS[t.key].name + '</b> (' + Math.round(t.share * 100) + '%). Counter with <b>' + E.DEFENSE_PLAYS[E.COUNTER_DEF[t.key]].name + '</b>.';
        [['Run', h.run], ['Pass', h.pass], ['Deep', h.deep]].forEach(([n, v]) => { bars.innerHTML += '<span>CPU ' + n + '</span><span class="bar"><i style="width:' + (tot ? (v / tot) * 100 : 0) + '%"></i></span><span>' + v + '</span>'; });
      }
      if (ptot >= 3 && G.difficulty !== 'rookie') {
        const t2 = E.tendency(pd);
        txt += ' It has seen your <b>' + E.DEFENSE_PLAYS[t2.key].name + '</b> tendency and may attack it with <b>' + E.OFFENSE_PLAYS[E.COUNTER_OFF[t2.key]].name + '</b>.';
      }
    }
    $('scoutText').innerHTML = txt;
    const pk = $('peekText');
    if (G.peekActive && G.peekCall) {
      const p = (G.peekSide === 'def' ? E.DEFENSE_PLAYS : E.OFFENSE_PLAYS)[G.peekCall];
      pk.textContent = '👀 Peek: the CPU coach is signaling ' + p.icon + ' ' + p.name + '!';
      pk.classList.remove('hidden');
    } else pk.classList.add('hidden');
  }

  // ---------------- resolving a snap ----------------
  async function onCall(id) {
    if (!G || busy || G.phase !== 'call') return;
    const pOff = E.playerOnOffense(G);
    if (pOff && G.down === 4 && pendingFourth !== 'go') return;
    AudioFX.click();
    let offPlay, defPlay;
    if (pOff) {
      offPlay = armedSpecial || id;
      defPlay = G.peekActive && G.peekCall ? G.peekCall : E.cpuPickDefense(G, rng);
      if (offPlay === 'trick') G.specials.player.trick--;
      if (offPlay === 'hail') G.specials.player.hail--;
      G.habits.playerOff[offPlay] = (G.habits.playerOff[offPlay] || 0) + 1;
      if (offPlay === 'run' || offPlay === 'pass' || offPlay === 'deep') G.lastPlayerCalls.off.push(offPlay);
    } else {
      defPlay = id;
      offPlay = G.peekActive && G.peekCall ? G.peekCall : E.cpuPickOffense(G, rng);
      if (offPlay === 'trick') G.specials.cpu.trick--;
      if (offPlay === 'hail') G.specials.cpu.hail--;
      if (offPlay in G.habits.cpuOff) G.habits.cpuOff[offPlay]++;
      G.habits.playerDef[defPlay]++;
      G.lastPlayerCalls.def.push(defPlay);
    }
    armedSpecial = null;
    G.peekActive = false; G.peekCall = null;
    audibleSnapshot = JSON.stringify({ G, rngState: null });
    const before = JSON.parse(JSON.stringify(G));
    await playSnap(pOff, offPlay, defPlay, before);
  }

  async function playSnap(pOff, offPlay, defPlay, beforeState) {
    busy = true; renderAll();
    const driveIdx = G.driveIndex;
    // show backs, then flip
    resetCards();
    setCardFaces(pOff, offPlay, defPlay);
    await wait(250);
    AudioFX.flip();
    $('cardL').classList.add('flip'); $('cardR').classList.add('flip');
    await wait(700);
    AudioFX.dice();
    $('die1').classList.add('rolling'); $('die2').classList.add('rolling');
    const rollAnim = (async () => { for (let i = 0; i < 7; i++) { setDie($('die1'), 1 + Math.floor(Math.random() * 6)); setDie($('die2'), 1 + Math.floor(Math.random() * 6)); await wait(90); } })();
    await rollAnim;
    const res = E.resolvePlay(G, offPlay, defPlay, rng);
    $('die1').classList.remove('rolling'); $('die2').classList.remove('rolling');
    setDie($('die1'), res.dice[0]); setDie($('die2'), res.dice[1]);
    // highlight winner card
    const playerWonMatch = pOff ? (res.outcome === 'win') : (res.outcome === 'loss');
    const neutral = res.outcome === 'neutral';
    if (!neutral) {
      $('cardL').classList.add(playerWonMatch ? 'win' : 'lose');
      $('cardR').classList.add(playerWonMatch ? 'lose' : 'win');
    }
    // animate ball
    AudioFX.flick();
    const target = res.touchdown ? 100 : (res.after ? res.after.ball : G.ball);
    await animateBall(res.before.ball, target, res.event);
    describeResult(res, pOff);
    lastResult = { type: 'play', playerLost: !playerWonMatch && !neutral && !res.touchdown, driveIndex: driveIdx, before: beforeState, pOff };
    G.clock = Math.max(0, G.clock - rng.range(18, 38));
    busy = false;
    pendingFourth = null;
    renderAll();
    if (res.driveOver) { await wait(900); showDriveEnd(); }
    else await maybeCpuFourth();
  }

  function setCardFaces(pOff, offPlay, defPlay) {
    const o = E.OFFENSE_PLAYS[offPlay], d = E.DEFENSE_PLAYS[defPlay];
    const left = pOff ? o : d, right = pOff ? d : o;
    $('whoL').textContent = 'Your call'; $('whoR').textContent = 'CPU call';
    $('sideL').textContent = pOff ? 'OFFENSE' : 'DEFENSE';
    $('sideR').textContent = pOff ? 'DEFENSE' : 'OFFENSE';
    $('icL').textContent = left.icon; $('pnL').textContent = left.name;
    $('icR').textContent = right.icon; $('pnR').textContent = right.name;
    $('cardL').classList.toggle('def', !pOff);
    $('cardR').classList.toggle('def', pOff);
  }

  function describeResult(res, pOff) {
    const offName = E.OFFENSE_PLAYS[res.offPlay].name, defName = E.DEFENSE_PLAYS[res.defPlay].name;
    let txt = '', cls = '';
    const y = res.yards;
    if (res.touchdown) { txt = '🙌 TOUCHDOWN! ' + offName + ' beats ' + defName + ' · +7'; cls = pOff ? 'good' : 'bad'; showBanner('TOUCHDOWN!', G.player.city && pOff ? G.player.city : G.cpu.city, 'good', 1800); AudioFX.td(); fireworks(); }
    else if (res.event === 'interception') { txt = '🛑 INTERCEPTION! ' + defName + ' picks off the ' + offName + '.'; cls = pOff ? 'bad' : 'good'; showBanner('INTERCEPTION!', 'Turnover', pOff ? 'bad' : 'good', 1600); AudioFX.bad(); }
    else if (res.event === 'fumble') { txt = '💥 FUMBLE! The defense recovers.'; cls = pOff ? 'bad' : 'good'; showBanner('FUMBLE!', 'Turnover', pOff ? 'bad' : 'good', 1600); AudioFX.thud(); }
    else if (res.safety) { txt = 'SAFETY! 2 points for the defense.'; cls = pOff ? 'bad' : 'good'; }
    else if (res.event === 'downs') { txt = 'Turnover on downs. ' + playLine(res, offName, defName); cls = pOff ? 'bad' : 'good'; showBanner('TURNOVER ON DOWNS', '', pOff ? 'bad' : 'good', 1500); }
    else {
      txt = playLine(res, offName, defName);
      if (res.firstDown) txt += ' · FIRST DOWN!';
      const goodForPlayer = pOff ? (y > 0 && (res.firstDown || y >= 4)) : (y <= 2 && !res.firstDown);
      cls = goodForPlayer ? 'good' : ((pOff ? y <= 0 : res.firstDown) ? 'bad' : '');
      if (res.firstDown) { AudioFX.good(); if (pOff) AudioFX.crowd(false); } else if (y <= 0) AudioFX.thud();
      if (res.firstDown && pOff) showBanner('FIRST DOWN!', '', 'good', 1000);
    }
    $('outcomeText').textContent = txt + ' · Dice ' + res.dice[0] + '+' + res.dice[1];
    $('outcomeText').className = 'outcome ' + cls;
  }
  function playLine(res, offName, defName) {
    const y = res.yards;
    if (res.event === 'incomplete') return offName + ' vs ' + defName + ': incomplete pass.';
    if (res.event === 'sack') return offName + ' vs ' + defName + ': SACK for ' + y + ' yards.';
    const verdict = res.outcome === 'win' ? offName + ' beats ' + defName : res.outcome === 'loss' ? defName + ' stops ' + offName : offName + ' vs ' + defName;
    return verdict + ': ' + (y > 0 ? '+' : '') + y + ' yd.';
  }

  async function onKick(kind, byCpu) {
    if (!G || busy || G.phase !== 'call') return;
    busy = true; renderAll();
    const pOff = E.playerOnOffense(G);
    resetCards();
    $('whoL').textContent = byCpu ? 'CPU call' : 'Your call';
    $('sideL').textContent = 'SPECIAL TEAMS';
    $('icL').textContent = kind === 'fg' ? '🥅' : '🦵'; $('pnL').textContent = kind === 'fg' ? 'Field Goal' : 'Punt';
    $('cardL').classList.toggle('def', byCpu ? true : !pOff); $('cardR').classList.toggle('def', pOff);
    $('whoR').textContent = byCpu ? 'Your defense' : 'CPU call';
    await wait(200);
    $('cardL').classList.add('flip'); AudioFX.flip();
    await wait(500);
    const before = G.ball;
    const res = E.resolveKick(G, kind, rng);
    if (kind === 'fg') {
      AudioFX.dice();
      for (let i = 0; i < 6; i++) { setDie($('die1'), 1 + Math.floor(Math.random() * 6)); setDie($('die2'), 1 + Math.floor(Math.random() * 6)); await wait(80); }
      setDie($('die1'), res.dice[0]); setDie($('die2'), res.dice[1]);
      AudioFX.flick();
      await animateBall(before, res.good ? 104 : 100, 'kick');
      if (res.good) { AudioFX.good(); AudioFX.crowd(false); showBanner('FIELD GOAL!', res.distance + ' yards · +3', pOff ? 'good' : 'bad', 1600); }
      else { AudioFX.bad(); showBanner('NO GOOD!', res.distance + ' yard attempt', pOff ? 'bad' : 'good', 1600); }
      $('outcomeText').textContent = (res.good ? '🥅 Field goal GOOD from ' : '🥅 Field goal MISSED from ') + res.distance + ' yards.';
      $('outcomeText').className = 'outcome ' + ((res.good === pOff) ? 'good' : 'bad');
      if (res.good) $('cardL').classList.add(pOff ? 'win' : 'lose');
    } else {
      AudioFX.flick();
      await animateBall(before, Math.min(100, res.land), 'kick');
      showBanner('PUNT', res.puntDistance + ' yards', '', 1200);
      $('outcomeText').textContent = '🦵 Punt of ' + res.puntDistance + ' yards. Drive over.';
      $('outcomeText').className = 'outcome';
    }
    lastResult = null;
    busy = false; pendingFourth = null;
    renderAll();
    await wait(700);
    showDriveEnd();
  }

  async function maybeCpuFourth() {
    if (!G || G.phase !== 'call' || E.playerOnOffense(G) || G.down !== 4 || G.cpuFourthDecided === G.driveIndex + ':' + G.drivePlays) return;
    const choice = E.cpuFourthDownChoice(G, rng);
    G.cpuFourthDecided = G.driveIndex + ':' + G.drivePlays;
    if (choice === 'go') { showBanner('4TH DOWN', G.cpu.city + ' is going for it!', '', 1300); return; }
    busy = true; renderAll();
    showBanner('4TH DOWN', G.cpu.city + (choice === 'fg' ? ' sends out the field goal unit' : ' lines up to punt'), '', 1200);
    await wait(900);
    busy = false;
    await onKick(choice, true);
  }

  function showDriveEnd() {
    const d = G.drives[G.drives.length - 1];
    if (!d) return;
    $('driveBadge').textContent = (d.index >= 4 ? 'OVERTIME DRIVE ' : 'DRIVE ') + (d.index + 1) + ' COMPLETE';
    const offTeam = d.offense === 'player' ? G.player.city : G.cpu.city;
    $('driveTitle').textContent = d.how + (d.points ? ' · ' + (d.scoredBy === 'player' ? G.player.city : G.cpu.city) + ' +' + d.points : '');
    $('driveSub').textContent = (d.offense === 'player' ? 'Your offense' : offTeam + ' offense') + ' ended with: ' + d.how + '. ' + (d.won ? '✅ Drive won!' : '❌ Drive lost.');
    $('driveList').innerHTML = driveListHTML();
    const more = !(G.driveIndex >= 3 && G.score.player !== G.score.cpu && (G.driveIndex === 3 || (G.driveIndex - 4) % 2 === 1)) && G.driveIndex < 9;
    $('btnNextDrive').textContent = more ? (G.driveIndex === 3 ? 'Overtime ▶' : 'Next Drive ▶') : 'Final Score ▶';
    $('driveModal').classList.remove('hidden');
  }

  function driveListHTML() {
    return G.drives.map((d) => '<div><span>' + (d.won ? '🟢' : '🔴') + ' ' + (d.index >= 4 ? 'OT' + (Math.floor((d.index - 4) / 2) + 1) : 'Drive ' + (d.index + 1)) + ' · ' + (d.offense === 'player' ? 'Your Offense' : 'Your Defense') + '</span><span>' + d.how + (d.points ? ' (+' + d.points + ' ' + (d.scoredBy === 'player' ? 'You' : 'CPU') + ')' : '') + '</span></div>').join('') +
      '<div><span>Score</span><span>' + G.player.city + ' ' + G.score.player + ' – ' + G.score.cpu + ' ' + G.cpu.city + '</span></div>';
  }

  function nextDrive() {
    $('driveModal').classList.add('hidden');
    const cont = E.nextDrive(G, rng);
    pendingFourth = null; armedSpecial = null; lastResult = null;
    if (!cont) { showResult(); return; }
    anim.ballPos = G.ball;
    resetCards();
    AudioFX.whistle();
    renderAll();
    showBanner(G.driveIndex >= 4 ? 'OVERTIME' : 'DRIVE ' + (G.driveIndex + 1), E.playerOnOffense(G) ? 'Your Offense' : 'Your Defense — stop them!', '', 1400);
  }

  function shareText() {
    return E.resultText(G) + '\n' + SHARE_URL;
  }

  function showResult() {
    const win = G.score.player > G.score.cpu, tie = G.score.player === G.score.cpu;
    $('resBadge').textContent = (G.mode === 'daily' ? 'MATCHUP OF THE DAY #' + G.day + ' · ' : 'EXHIBITION · ') + E.DIFFICULTY[G.difficulty].name.toUpperCase() + (G.overtime ? ' · OT' : '');
    $('resTitle').textContent = win ? '🏆 Victory!' : tie ? '🤝 Tie Game' : '😤 Defeat';
    $('resScore').textContent = G.player.city + ' ' + G.score.player + ' – ' + G.score.cpu + ' ' + G.cpu.city;
    $('resList').innerHTML = driveListHTML();
    $('sharePreview').textContent = shareText();
    $('resultModal').classList.remove('hidden');
    renderAll();
    if (win) AudioFX.win(); else AudioFX.whistle();
    if (win) fireworks();
    const rec = store.get('fdd_record', { w: 0, l: 0, t: 0 });
    if (win) rec.w++; else if (tie) rec.t++; else rec.l++;
    store.set('fdd_record', rec);
  }

  // ---------------- specials ----------------
  function usePeek() {
    if (!G || busy || G.phase !== 'call' || G.specials.player.peek <= 0 || G.peekActive) return;
    const pOff = E.playerOnOffense(G);
    G.peekCall = pOff ? E.cpuPickDefense(G, rng) : E.cpuPickOffense(G, rng);
    G.peekSide = pOff ? 'def' : 'off';
    G.peekActive = true;
    G.specials.player.peek--;
    AudioFX.flip();
    renderAll();
    toast('Peek used — CPU call revealed in the Scouting Report.');
  }
  async function useAudible() {
    if (!G || busy || !lastResult || !lastResult.playerLost || G.specials.player.audible <= 0) return;
    G = lastResult.before;
    G.specials.player.audible = 0;
    lastResult = null;
    anim.ballPos = G.ball;
    resetCards();
    AudioFX.whistle();
    toast('Audible! The last snap is replayed — call a different play.');
    renderAll();
  }
  function armSpecial(kind) {
    if (!G || busy || G.phase !== 'call' || !E.playerOnOffense(G)) return;
    if (G.down === 4 && pendingFourth !== 'go') { pendingFourth = 'go'; }
    armedSpecial = armedSpecial === kind ? null : kind;
    AudioFX.click();
    renderAll();
    if (armedSpecial) toast((kind === 'trick' ? 'Trick Play' : 'Hail Mary') + ' armed — tap any play card to snap it.');
  }

  // ---------------- dice ----------------
  const PIPS = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function setDie(el, v) {
    if (!el.childElementCount) for (let i = 0; i < 9; i++) el.appendChild(document.createElement('i'));
    [...el.children].forEach((p, i) => { p.style.visibility = PIPS[v].includes(i) ? 'visible' : 'hidden'; });
  }

  // ---------------- banner ----------------
  function showBanner(main, sub, cls, ms) {
    const b = $('banner');
    b.innerHTML = main + (sub ? '<small>' + sub + '</small>' : '');
    b.className = 'banner show ' + (cls || '');
    clearTimeout(showBanner._t);
    showBanner._t = setTimeout(() => b.classList.remove('show'), fast ? 20 : (ms || 1200));
  }

  // ---------------- canvas field ----------------
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const portrait = rect.width < 560;
    let cssH = portrait ? Math.round(rect.width * 0.92) : Math.round(rect.width * 0.56);
    if (!portrait && window.innerWidth >= 900) { const top = canvas.getBoundingClientRect().top + window.scrollY; cssH = Math.max(cssH, Math.min(Math.round(rect.width * 0.66), Math.round(window.innerHeight - top - 46))); }
    canvas.style.height = cssH + 'px';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout.w = rect.width; layout.h = cssH; layout.portrait = portrait;
  }
  const layout = { w: 900, h: 500, portrait: false };

  function fieldGeom() {
    const w = layout.w, h = layout.h;
    if (layout.portrait) {
      // vertical field: yard 0 at bottom, 100 at top
      const pad = 14, top = 18, bot = h - 14;
      return { vertical: true, x0: pad, x1: w - pad, y0: bot, y1: top };
    }
    const pad = 16, top = 22, bot = h - 18;
    return { vertical: false, x0: pad, y0: top, x1: w - pad, y1: bot };
  }
  // map (yard 0..100+, lateral -1..1) to screen with slight perspective
  function pt(fg, yard, lat) {
    if (fg.vertical) {
      const t = yard / 100; // 0 bottom -> 1 top
      const y = fg.y0 + (fg.y1 - fg.y0) * t;
      const inset = (1 - t) * 0 + t * (fg.x1 - fg.x0) * 0.06;
      const cx = (fg.x0 + fg.x1) / 2;
      const half = (fg.x1 - fg.x0) / 2 - inset;
      return { x: cx + lat * half, y, s: 1 - t * 0.12 };
    }
    const t = yard / 100;
    const x = fg.x0 + (fg.x1 - fg.x0) * t;
    const cy = (fg.y0 + fg.y1) / 2;
    const half = (fg.y1 - fg.y0) / 2;
    const persp = 0.86 + 0.14 * (lat + 1) / 2; void persp;
    return { x, y: cy + lat * half, s: 1 };
  }

  function drawField(time) {
    const w = layout.w, h = layout.h;
    // wooden table
    const wood = ctx.createLinearGradient(0, 0, w, h);
    wood.addColorStop(0, '#6b4226'); wood.addColorStop(0.5, '#7c4f2c'); wood.addColorStop(1, '#5a351c');
    ctx.fillStyle = wood; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1;
    for (let y = 6; y < h; y += 14) { ctx.beginPath(); ctx.moveTo(0, y + Math.sin(y) * 2); ctx.bezierCurveTo(w * 0.3, y + 4, w * 0.6, y - 4, w, y + 1); ctx.stroke(); }
    // stadium light glow
    const lg = ctx.createRadialGradient(w * 0.5, 0, 10, w * 0.5, 0, h * 0.9);
    lg.addColorStop(0, 'rgba(255, 248, 220, 0.22)'); lg.addColorStop(1, 'rgba(255, 248, 220, 0)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, w, h);

    const fg = fieldGeom();
    const shake = anim.shake > 0 ? (Math.random() - 0.5) * anim.shake : 0;
    ctx.save();
    ctx.translate(shake, shake * 0.5);
    // paper sheet shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#fbf7ea';
    paperPath(fg, -8); ctx.fill();
    ctx.restore();
    // notebook paper
    ctx.save();
    paperPath(fg, -8); ctx.clip();
    ctx.fillStyle = '#fbf7ea'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.28)'; ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 18) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    // pencil-drawn grass tint
    const you = G ? G.player : curMatchup().home, cpu = G ? G.cpu : curMatchup().away;
    // offense direction: offense always drives toward 100 (drawn right or top)
    drawTurf(fg, you, cpu);
    ctx.restore();
    // paper edge
    ctx.strokeStyle = 'rgba(120, 90, 40, 0.35)'; ctx.lineWidth = 1.5; paperPath(fg, -8); ctx.stroke();

    if (G) drawMarkers(fg);
    drawBall(fg, time);
    drawParticles();
    ctx.restore();
  }
  function paperPath(fg, m) {
    ctx.beginPath();
    if (fg.vertical) ctx.rect(fg.x0 + m, fg.y1 + m, (fg.x1 - fg.x0) - 2 * m, (fg.y0 - fg.y1) - 2 * m);
    else ctx.rect(fg.x0 + m, fg.y0 + m, (fg.x1 - fg.x0) - 2 * m, (fg.y1 - fg.y0) - 2 * m);
  }
  function poly(points) { ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); }
  function drawTurf(fg, you, cpu) {
    // playing area from yard -10..110 (end zones)
    const A = (y, l) => pt(fg, y, l);
    // grass
    poly([A(-10, -1), A(110, -1), A(110, 1), A(-10, 1)]);
    const grd = ctx.createLinearGradient(0, 0, fg.vertical ? 0 : layout.w, fg.vertical ? layout.h : 0);
    grd.addColorStop(0, '#2f8f3e'); grd.addColorStop(0.5, '#3aa34a'); grd.addColorStop(1, '#2b8539');
    ctx.fillStyle = grd; ctx.fill();
    // stripes every 10
    for (let y = 0; y < 100; y += 20) { poly([A(y, -1), A(y + 10, -1), A(y + 10, 1), A(y, 1)]); ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill(); }
    // end zones: offense drives toward 100 => far end zone is CPU's (defense), near is yours
    poly([A(-10, -1), A(0, -1), A(0, 1), A(-10, 1)]); ctx.fillStyle = you.primary; ctx.fill();
    poly([A(100, -1), A(110, -1), A(110, 1), A(100, 1)]); ctx.fillStyle = cpu.primary; ctx.fill();
    // yard lines
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
    for (let y = 0; y <= 100; y += 5) {
      const a = A(y, -1), b = A(y, 1);
      ctx.lineWidth = y % 10 === 0 ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // hash marks
    ctx.lineWidth = 1;
    for (let y = 1; y < 100; y++) { if (y % 5 === 0) continue; [-0.36, 0.36].forEach((l) => { const a = A(y, l - 0.03), b = A(y, l + 0.03); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }); }
    // numbers
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold ' + Math.max(9, Math.round(layout.w / (layout.portrait ? 26 : 48))) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let y = 10; y <= 90; y += 10) {
      const n = y <= 50 ? y : 100 - y;
      [-0.72, 0.72].forEach((l) => {
        const p = A(y, l); ctx.save(); ctx.translate(p.x, p.y);
        if (fg.vertical) ctx.rotate(-Math.PI / 2);
        ctx.fillText(String(n), 0, 0); ctx.restore();
      });
    }
    // end zone labels
    [[-5, you.city, you.secondary], [105, cpu.city, cpu.secondary]].forEach(([y, name, col]) => {
      const p = A(y, 0); ctx.save(); ctx.translate(p.x, p.y);
      if (!fg.vertical) ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = col; ctx.font = '900 ' + Math.max(9, Math.round(layout.w / (layout.portrait ? 30 : 60))) + 'px system-ui, sans-serif';
      ctx.fillText(name.toUpperCase(), 0, 0); ctx.restore();
    });
    // boundary
    poly([A(-10, -1), A(110, -1), A(110, 1), A(-10, 1)]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
  }
  function drawMarkers(fg) {
    const A = (y, l) => pt(fg, y, l);
    // line of scrimmage (blue) and first down line (yellow)
    const los = A(G.ball, 0);
    const fdYard = Math.min(100, G.losStart + G.toGo);
    const fd = A(fdYard, 0);
    [[G.ball, '#38bdf8'], [fdYard, '#fde047']].forEach(([y, col]) => {
      const a = A(y, -1), b = A(y, 1);
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.setLineDash([]);
      ctx.shadowColor = col; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.shadowBlur = 0;
    });
    // chain gang on sideline
    const side = -1.0;
    const c1 = A(G.losStart, side), c2 = A(fdYard, side);
    ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 2; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke(); ctx.setLineDash([]);
    [c1, c2].forEach((c, i) => {
      ctx.fillStyle = i ? '#f97316' : '#f97316';
      ctx.fillRect(c.x - 3, c.y - 12, 6, 24);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center';
    });
    void los; void fd;
    // down marker box near LOS
    const dm = A(G.ball, 1.0);
    const label = G.phase === 'gameEnd' ? '' : String(G.down);
    if (label && G.phase !== 'driveEnd') {
      ctx.fillStyle = '#111827'; ctx.fillRect(dm.x - 9, dm.y - 9, 18, 18);
      ctx.strokeStyle = '#f97316'; ctx.lineWidth = 2; ctx.strokeRect(dm.x - 9, dm.y - 9, 18, 18);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, dm.x, dm.y + 1);
    }
  }
  function drawBall(fg, time) {
    const pos = anim.ballPos;
    const lat = 0.0;
    const p = pt(fg, Math.max(-6, Math.min(106, pos)), lat);
    const size = Math.max(16, layout.w / (layout.portrait ? 13 : 26)) * p.s;
    const air = anim.ballAir || 0;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 4, size * 0.55, size * 0.25, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y - air * size * 1.6);
    ctx.rotate(anim.ballRot + (fg.vertical ? -Math.PI / 2 : 0));
    const sc = 1 + air * 0.35; ctx.scale(sc, sc);
    // folded paper football triangle
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 4;
    ctx.beginPath(); ctx.moveTo(-size * 0.6, size * 0.32); ctx.lineTo(size * 0.62, 0); ctx.lineTo(-size * 0.6, -size * 0.32); ctx.closePath();
    const pg = ctx.createLinearGradient(-size * 0.6, -size * 0.3, size * 0.6, size * 0.3);
    pg.addColorStop(0, '#ffffff'); pg.addColorStop(1, '#e7dfc8');
    ctx.fillStyle = pg; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#6b5b3a'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-size * 0.6, size * 0.32); ctx.lineTo(-size * 0.15, 0); ctx.lineTo(-size * 0.6, -size * 0.32); ctx.strokeStyle = 'rgba(107,91,58,0.6)'; ctx.stroke();
    // notebook lines on the ball
    ctx.strokeStyle = 'rgba(59,130,246,0.35)';
    ctx.beginPath(); ctx.moveTo(-size * 0.45, -size * 0.1); ctx.lineTo(size * 0.2, -size * 0.04); ctx.moveTo(-size * 0.45, size * 0.1); ctx.lineTo(size * 0.2, size * 0.04); ctx.stroke();
    ctx.restore();
    void time;
  }
  function drawParticles() {
    anim.particles.forEach((p) => {
      ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
    });
  }
  function fireworks() {
    const w = layout.w, h = layout.h;
    const colors = ['#fde047', '#f97316', '#22c55e', '#38bdf8', '#f472b6', '#ffffff', G ? G.player.primary : '#fff'];
    for (let b = 0; b < 4; b++) {
      const cx = w * (0.2 + Math.random() * 0.6), cy = h * (0.15 + Math.random() * 0.4);
      for (let i = 0; i < 36; i++) {
        const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3.5;
        anim.particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: Math.random() * 6, vr: 0.2, s: 5 + Math.random() * 5, c: colors[i % colors.length], life: 1.2 });
      }
    }
    anim.shake = 8;
  }
  function animateBall(from, to, event) {
    return new Promise((resolve) => {
      if (fast) { anim.ballPos = to; resolve(); return; }
      const dur = 750, t0 = performance.now();
      const spin = (event === 'incomplete' || event === 'interception') ? 0 : (to >= from ? 1 : -1);
      function step(now) {
        const t = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - t, 3);
        anim.ballPos = from + (to - from) * e;
        anim.ballAir = Math.sin(t * Math.PI);
        anim.ballRot += 0.35 * spin;
        if (t < 1) requestAnimationFrame(step);
        else { anim.ballAir = 0; anim.ballRot = 0; if (Math.abs(to - from) < 0.1 || event === 'sack') anim.shake = 5; resolve(); }
      }
      requestAnimationFrame(step);
    });
  }
  let lastT = 0;
  function loop(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016); lastT = t;
    anim.particles.forEach((p) => { p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.r += p.vr; p.life -= dt * 0.55; });
    anim.particles = anim.particles.filter((p) => p.life > 0);
    if (anim.shake > 0) anim.shake = Math.max(0, anim.shake - dt * 18);
    if (!G && anim.ballPos !== 25) anim.ballPos = 25;
    drawField(t);
    requestAnimationFrame(loop);
  }

  // ---------------- tutorial ----------------
  const TUT = [
    { title: 'Welcome, Coach!', text: 'Welcome to Fourth Down Duel! You are a paper-football coach. Each game has four drives: you play offense on drives 1 and 3, and defense on drives 2 and 4. Win a drive by scoring, or by stopping the CPU.', demo: [['🏈', '4 Drives'], ['🟢', 'Score / Stop'], ['🏆', 'Most Points']] },
    { title: 'Pick your play card', text: 'On offense, choose Run, Pass, or Deep Shot. On defense, choose Run Stop, Coverage, or Blitz. Both coaches reveal their cards at the same time, then the dice decide the yardage.', demo: [['🏃 Run', 'off'], ['🎯 Pass', 'off'], ['🚀 Deep Shot', 'off']] },
    { title: 'Learn the matchups', text: 'Run beats Blitz. Pass beats Run Stop. Deep Shot beats Coverage, but it can fall incomplete. Run Stop stops the Run, Coverage stops passes, and Blitz can sack the quarterback.', demo: [['🏃 beats ⚡', 'hl'], ['🎯 beats 🧱', 'hl'], ['🚀 beats 🛡️', 'hl']] },
    { title: 'Downs and first downs', text: 'You get four downs to gain ten yards. Reach the yellow first-down line and you earn a fresh set of downs. Score a touchdown for seven points, or kick a field goal for three on fourth down when you are in range.', demo: [['1st & 10', ''], ['🟡 First Down Line', 'hl'], ['🥅 FG = 3', '']] },
    { title: 'Special cards', text: 'You have one of each special card per game. Peek reveals the CPU call before you choose. Audible replays the last snap if you lost the matchup. Trick Play beats any defense, and Hail Mary is a desperation heave for a touchdown.', demo: [['👀 Peek'], ['🔁 Audible'], ['🎩 Trick'], ['🙏 Hail Mary']] },
    { title: 'Scout the CPU', text: 'The Scouting Report shows tendencies. The smarter CPU coaches study your habits, so mix up your calls. On fourth down you can go for it, kick, or punt. Good luck, coach!', demo: [['📋 Scouting'], ['🎲 Rookie · Pro · All-Pro'], ['📅 Daily Matchup']] },
  ];
  function renderTut() {
    const s = TUT[tutIndex];
    $('tutTitle').textContent = s.title;
    $('tutProgress').textContent = 'Step ' + (tutIndex + 1) + ' of ' + TUT.length;
    $('tutText').textContent = s.text;
    $('tutDemo').innerHTML = s.demo.map((d) => '<div class="mini ' + (d[1] === 'hl' ? 'hl' : '') + '">' + d[0] + '</div>').join('');
    $('tutBack').disabled = tutIndex === 0;
    $('tutNext').textContent = tutIndex === TUT.length - 1 ? 'Done ✔' : 'Next ▶';
    $('coachStatus').textContent = !Voice.supported() ? '🗣️ Voice Coach: unavailable on this device' : (voiceOn ? '🗣️ Voice Coach: ON' : '🔇 Voice Coach: MUTED');
    $('tutVoiceToggle').textContent = voiceOn ? '🔊 Mute Voice' : '🔇 Unmute Voice';
  }
  function speakTut() { Voice.say(TUT[tutIndex].title + '. ' + TUT[tutIndex].text); }
  function openTutorial(fromPre) {
    tutReturnToPre = !!fromPre;
    tutIndex = 0;
    if (fromPre) $('preModal').classList.add('hidden');
    $('tutModal').classList.remove('hidden');
    renderTut(); speakTut();
  }
  function closeTutorial() {
    Voice.stop();
    $('tutModal').classList.add('hidden');
    store.set('fdd_tutorialDone', true);
    if (tutReturnToPre || !G) $('preModal').classList.remove('hidden');
  }
  function updateVoiceBtn() {
    $('btnVoice').classList.toggle('off', !voiceOn);
    $('btnVoice').textContent = voiceOn ? '🗣️' : '🤐';
    $('btnMute').classList.toggle('off', !soundOn);
    $('btnMute').textContent = soundOn ? '🔊' : '🔇';
  }

  // ---------------- bug report ----------------
  function openBug() {
    $('bugModal').classList.remove('hidden'); $('bugFormWrap').hidden = false; $('bugThanks').hidden = true; $('bugNote').value = '';
    setTimeout(() => { try { $('bugNote').focus({ preventScroll: true }); } catch (e) {} }, 50);
  }
  function submitBug() {
    const note = $('bugNote').value.trim();
    if (!note) { $('bugError').hidden = false; return; }
    $('bugError').hidden = true;
    const payload = { gameId: GAME_ID, version: VERSION, note, viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio || 1 }, mode: G ? G.mode : mode, difficulty, drive: G ? G.driveIndex : null, timestamp: new Date().toISOString() };
    try { const q = JSON.parse(localStorage.getItem('boringHub_bugReports') || '[]'); q.push(payload); localStorage.setItem('boringHub_bugReports', JSON.stringify(q.slice(-100))); } catch (e) {}
    if (window.BoringHubFeedback && typeof window.BoringHubFeedback.send === 'function') { try { window.BoringHubFeedback.send(payload); } catch (e) {} }
    else { try { fetch('https://feedback.boring-hub.workers.dev/api/bug-report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => {}); } catch (e) {} }
    $('bugFormWrap').hidden = true; $('bugThanks').hidden = false;
  }

  // ---------------- ad-free pill ----------------
  function updateAdFree() {
    let until = 0; try { until = parseInt(localStorage.getItem('boringHub_adFreeUntil') || '0', 10) || 0; } catch (e) {}
    const rem = until - Date.now();
    const pill = $('adFreePill');
    if (rem > 0) { pill.style.display = 'inline-block'; pill.textContent = '✨ AD-FREE ' + Math.ceil(rem / 60000) + 'm'; }
    else pill.style.display = 'none';
  }

  // ---------------- events ----------------
  $('pickHome').onclick = () => { playerSide = 'home'; AudioFX.click(); renderPre(); };
  $('pickAway').onclick = () => { playerSide = 'away'; AudioFX.click(); renderPre(); };
  $('modeDaily').onclick = () => { mode = 'daily'; AudioFX.click(); renderPre(); };
  $('modeExh').onclick = () => { mode = 'exhibition'; exhibition = makeExhibition(); AudioFX.click(); renderPre(); };
  document.querySelectorAll('#diffs button').forEach((b) => b.onclick = () => { difficulty = b.dataset.diff; store.set('fdd_difficulty', difficulty); AudioFX.click(); renderPre(); });
  $('btnKickoff').onclick = startGame;
  $('btnHowPre').onclick = () => openTutorial(true);
  $('btnHelp').onclick = () => openTutorial($('preModal').classList.contains('hidden') ? false : true);
  $('btnVoice').onclick = () => { voiceOn = !voiceOn; store.set('fdd_voice', voiceOn); if (!voiceOn) Voice.stop(); updateVoiceBtn(); toast(voiceOn ? 'Voice Coach on' : 'Voice Coach muted'); if (voiceOn && !$('tutModal').classList.contains('hidden')) speakTut(); };
  $('btnMute').onclick = () => { soundOn = !soundOn; store.set('fdd_sound', soundOn); updateVoiceBtn(); if (soundOn) AudioFX.click(); };
  $('btnBug').onclick = openBug;
  $('bugClose').onclick = () => $('bugModal').classList.add('hidden');
  $('bugThanksClose').onclick = () => $('bugModal').classList.add('hidden');
  $('bugSubmit').onclick = submitBug;
  $('btnGo').onclick = () => { pendingFourth = 'go'; AudioFX.click(); renderAll(); toast('Going for it — pick a play card.'); };
  $('btnFG').onclick = () => onKick('fg');
  $('btnPunt').onclick = () => onKick('punt');
  $('spPeek').onclick = usePeek;
  $('spAudible').onclick = useAudible;
  $('spTrick').onclick = () => armSpecial('trick');
  $('spHail').onclick = () => armSpecial('hail');
  $('btnNextDrive').onclick = nextDrive;
  $('btnRematch').onclick = () => { if (mode === 'exhibition') exhibition = makeExhibition(); renderPre(); startGame(); };
  $('btnMenu').onclick = () => { $('resultModal').classList.add('hidden'); G = null; renderPre(); $('preModal').classList.remove('hidden'); };
  $('btnShare').onclick = async () => {
    if (!G) return;
    const text = shareText();
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) {}
    try { await navigator.clipboard.writeText(text); toast('Share card copied!'); } catch (e) { toast('Copy the share card above.'); }
  };
  $('tutNext').onclick = () => { if (tutIndex >= TUT.length - 1) { closeTutorial(); return; } tutIndex++; renderTut(); speakTut(); };
  $('tutBack').onclick = () => { if (tutIndex > 0) { tutIndex--; renderTut(); speakTut(); } };
  $('tutClose').onclick = closeTutorial;
  $('tutReplay').onclick = speakTut;
  $('tutVoiceToggle').onclick = () => { voiceOn = !voiceOn; store.set('fdd_voice', voiceOn); if (!voiceOn) Voice.stop(); updateVoiceBtn(); renderTut(); if (voiceOn) speakTut(); };
  window.addEventListener('resize', () => { resizeCanvas(); });
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 200));

  // keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (!G || G.phase !== 'call' || busy) return;
    const btns = [...document.querySelectorAll('#calls .call')];
    const i = ['1', '2', '3'].indexOf(e.key);
    if (i >= 0 && btns[i] && !btns[i].disabled) btns[i].click();
  });

  // ---------------- init ----------------
  updateVoiceBtn();
  updateAdFree(); setInterval(updateAdFree, 15000);
  renderPre();
  resizeCanvas();
  requestAnimationFrame(loop);
  if (!store.get('fdd_seenIntro', false)) { store.set('fdd_seenIntro', true); }

  // Debug / QA hooks
  window.__FDD = {
    get G() { return G; },
    get busy() { return busy; },
    setFast(v) { fast = !!v; },
    start: startGame,
    setDifficulty(d) { difficulty = d; renderPre(); },
    setMode(m) { mode = m; renderPre(); },
    matchup: () => curMatchup(),
    daily: (k) => E.dailyMatchup(k),
    call: (id) => onCall(id),
    kick: (k) => onKick(k),
    goForIt() { pendingFourth = 'go'; renderAll(); },
    next: nextDrive,
    peek: usePeek,
    audible: useAudible,
    arm: armSpecial,
    shareText: () => (G ? shareText() : null),
    engine: E,
    voice: Voice,
    voiceOn: () => voiceOn,
    version: VERSION,
  };
})();
