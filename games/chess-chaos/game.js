// Chess: Chaos Edition — Main UI, SVG Renderer, Audio, Voice Coach, Multiplayer & VIP Coach
import {
  WHITE, BLACK, FILES, CHAOS_META,
  other, sqOf, rowOf, colOf, sqName, parseSq,
  createInitialState, stateFromFEN, cloneState,
  getLegalMoves, applyMove, applyWarp, isInCheck, materialScore
} from './chess-engine.js';
import {
  pickBestMove, pickWarpTarget, analyzeForCoach, DRILLS, verifyDrillMove
} from './ai-coach.js';

const MP_HTTP = 'https://chess-mp.boring-hub.workers.dev';
const MP_WS   = 'wss://chess-mp.boring-hub.workers.dev';
const STORE_KEYS = {
  theme: 'chessChaos_theme',
  mute: 'chessChaos_mute',
  voice: 'chessChaos_voice',
  drills: 'chessChaos_drillsMastered',
  vipToken: 'boringHub_vipToken',
  bugReports: 'boringHub_bugReports',
  adFreeUntil: 'boringHub_adFreeUntil',
};

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
  getRaw(k) { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } },
  setRaw(k, v) { try { localStorage.setItem(k, v); } catch (_) {} },
};

// ---------------- High-Contrast SVG Staunton Pieces ----------------
const PIECE_PATHS = {
  P: '<path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"/>',
  R: '<g><path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5"/><path d="M34 14l-3 3H14l-3-3"/><path d="M31 17v12.5H14V17"/><path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/></g>',
  N: '<g><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/><circle cx="15" cy="15.5" r="1.2"/></g>',
  B: '<g><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><circle cx="22.5" cy="8" r="2.5"/><path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" fill="none"/></g>',
  Q: '<g><circle cx="6" cy="12" r="2.4"/><circle cx="14" cy="9" r="2.4"/><circle cx="22.5" cy="8" r="2.4"/><circle cx="31" cy="9" r="2.4"/><circle cx="39" cy="12" r="2.4"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/></g>',
  K: '<g><path d="M22.5 11.63V6M20 8h5" fill="none" stroke-width="2.2"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/><path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" fill="none"/></g>',
};
const CAP_UNICODE = {
  1: { P: '♙', N: '♘', B: '♗', R: '♖', Q: '♕', K: '♔' },
  2: { P: '♟', N: '♞', B: '♝', R: '♜', Q: '♛', K: '♚' },
};

function pieceSVG(type, color) {
  const isW = color === WHITE;
  const fill = isW ? '#ffffff' : '#18181b';
  const stroke = isW ? '#18181b' : '#e4e4e7';
  const sw = isW ? '1.7' : '1.45';
  return `<svg viewBox="0 0 45 45" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${PIECE_PATHS[type]}</svg>`;
}

// ---------------- Web Audio SFX ----------------
let audioCtx = null;
let muted = !!store.get(STORE_KEYS.mute, false);
function ensureAudio() {
  if (muted) return null;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}
function playTone(freq, dur, type = 'triangle', vol = 0.14, delay = 0) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g); g.connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.01);
}
function sfx(kind) {
  if (muted) return;
  if (kind === 'move')    { playTone(210, 0.07, 'triangle', 0.15); playTone(120, 0.05, 'sine', 0.1, 0.02); }
  else if (kind === 'capture') { playTone(150, 0.11, 'sawtooth', 0.13); playTone(95, 0.12, 'triangle', 0.14, 0.03); }
  else if (kind === 'castle')  { playTone(220, 0.06, 'triangle', 0.14); playTone(260, 0.07, 'triangle', 0.14, 0.08); }
  else if (kind === 'check')   { playTone(580, 0.12, 'sine', 0.15); playTone(740, 0.16, 'sine', 0.13, 0.09); }
  else if (kind === 'chaos')   { playTone(440, 0.09, 'sine', 0.13); playTone(660, 0.1, 'sine', 0.13, 0.07); playTone(880, 0.16, 'triangle', 0.13, 0.14); }
  else if (kind === 'win')     { [523, 659, 784, 1046].forEach((f, i) => playTone(f, 0.22, 'triangle', 0.14, i * 0.1)); }
  else if (kind === 'wrong')   { playTone(190, 0.14, 'sawtooth', 0.1); playTone(145, 0.18, 'sawtooth', 0.1, 0.1); }
}

// ---------------- Spoken Voice Coach (Web Speech API) ----------------
let voiceEnabled = store.get(STORE_KEYS.voice, true);
let lastSpokenText = '';
function voiceSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function';
}
function voiceCancel() {
  try { if (voiceSupported()) window.speechSynthesis.cancel(); } catch (_) {}
}
function speak(text) {
  lastSpokenText = String(text || '').replace(/[⚡🛡️🌀❄️👑⚔️🎯🏰💡🎓🔊🔇]/g, '').trim();
  if (!voiceEnabled || muted || !lastSpokenText || !voiceSupported()) return;
  try {
    voiceCancel();
    const u = new SpeechSynthesisUtterance(lastSpokenText);
    u.rate = 1.02;
    u.pitch = 1.0;
    const voices = window.speechSynthesis.getVoices() || [];
    const pref = voices.find((v) => /en-US/i.test(v.lang) && /Samantha|Google US|Natural|Aria|Guy/i.test(v.name)) || voices.find((v) => /^en/i.test(v.lang));
    if (pref) u.voice = pref;
    window.speechSynthesis.speak(u);
  } catch (_) {}
}

// ---------------- App State ----------------
const THEMES = [
  { id: 'walnut', label: '🎨 Walnut' },
  { id: 'emerald', label: '🎨 Emerald' },
  { id: 'obsidian', label: '🎨 Obsidian' },
];
let themeIdx = Math.max(0, THEMES.findIndex((t) => t.id === store.get(STORE_KEYS.theme, 'walnut')));

let menuRules = 'chaos';
let aiDiff = 'normal';
let aiSidePref = 1; // 1=White, 2=Black, 0=Random
let autoFlip = true;

let mode = 'menu'; // 'menu' | 'ai' | 'local' | 'online' | 'drills' | 'coached'
let state = createInitialState('chaos');
let undoStack = [];
let playerSide = WHITE;
let boardFlipped = false;
let selectedSq = -1;
let legalForSelected = [];
let pendingPromo = null; // { from, to }
let coachHint = null; // { fromSq, toSq, headline, reason, san }
let aiThinking = false;

// Drills state
let drillIndex = 0;
let drillSolved = false;
let masteredDrills = store.get(STORE_KEYS.drills, {});

// Online MP state
let mpSocket = null;
let lobbySocket = null;
let mpCode = '';
let mpToken = '';
let mpMySide = WHITE;
let mpStatus = 'idle'; // 'idle' | 'lobby' | 'waiting' | 'playing' | 'finished'
let mpPresence = { 1: { joined: false, connected: false }, 2: { joined: false, connected: false } };
let wsSentCount = 0;
let coachWsCount = 0; // MUST ALWAYS REMAIN 0!

// VIP Live Coach state
let vipActive = false;
let vipCoachOn = true;
let vipVoiceOn = false;

// ---------------- Toast & Hooks ----------------
let toastTimer = null;
function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
function callHook(name, payload) {
  try {
    const h = window.BoringHubHooks;
    if (h && typeof h[name] === 'function') h[name](payload);
  } catch (_) {}
}
function checkAdFreeBadge() {
  const until = Number(store.get(STORE_KEYS.adFreeUntil, 0) || 0);
  const isPass = !!(window.BoringHubHooks && window.BoringHubHooks.isHubPass);
  $('adFreeBadge').classList.toggle('hidden', !(isPass || until > Date.now()));
}

// ---------------- Theme & Audio Controls ----------------
function applyTheme() {
  const t = THEMES[themeIdx];
  document.documentElement.setAttribute('data-theme', t.id);
  $('themeBtn').textContent = t.label;
  store.set(STORE_KEYS.theme, t.id);
}
function syncMuteUI() {
  $('muteBtn').textContent = muted ? '🔇' : '🔊';
  if (muted) voiceCancel();
}
function syncVoiceUI() {
  const lbl = voiceEnabled ? '🔊 Voice On' : '🔇 Voice Off';
  $('voiceToggleBtn').textContent = lbl;
  $('voiceToggleBtn').classList.toggle('pill-active', voiceEnabled);
  $('coachedVoiceToggle').textContent = lbl;
  $('coachedVoiceToggle').classList.toggle('pill-active', voiceEnabled);
  $('vipVoiceToggle').textContent = vipVoiceOn ? '🔊 Voice' : '🔇 Voice';
  $('vipVoiceToggle').classList.toggle('pill-active', vipVoiceOn);
  store.set(STORE_KEYS.voice, voiceEnabled);
}

// ---------------- VIP Entitlement Verification ----------------
async function verifyStoredVip() {
  const tok = store.getRaw(STORE_KEYS.vipToken);
  if (!tok) { vipActive = false; updateVipUI(); return false; }
  try {
    const res = await fetch(MP_HTTP + '/api/vip/status', { headers: { Authorization: 'Bearer ' + tok } });
    const data = await res.json();
    vipActive = !!(data && data.ok && data.active);
    if (!vipActive) store.setRaw(STORE_KEYS.vipToken, '');
  } catch (_) {
    vipActive = false;
  }
  updateVipUI();
  return vipActive;
}

async function unlockVipWithCode(code) {
  $('vipErrorMsg').textContent = '';
  const clean = String(code || '').trim();
  if (!clean) { $('vipErrorMsg').textContent = 'Enter an access code.'; return false; }
  try {
    const res = await fetch(MP_HTTP + '/api/vip/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: clean }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.token) {
      $('vipErrorMsg').textContent = data.error || 'Invalid access code.';
      return false;
    }
    store.setRaw(STORE_KEYS.vipToken, data.token);
    vipActive = true;
    vipCoachOn = true;
    updateVipUI();
    showToast('👑 VIP Live Strategy Coach unlocked!');
    runVipLiveCoachIfReady();
    return true;
  } catch (_) {
    $('vipErrorMsg').textContent = 'Could not reach VIP verification server.';
    return false;
  }
}

function updateVipUI() {
  $('vipLockedBox').classList.toggle('hidden', vipActive);
  $('vipUnlockedBox').classList.toggle('hidden', !vipActive);
  $('vipCoachToggle').textContent = vipCoachOn ? '🧠 Live Coach: ON' : '🧠 Live Coach: OFF';
  $('vipCoachToggle').classList.toggle('btn-emerald', vipCoachOn);
}

// 100% LOCAL & PRIVATE — NEVER sends any WebSocket message!
function runVipLiveCoachIfReady() {
  if (mode !== 'online' || !vipActive || !vipCoachOn) {
    if (mode === 'online') { coachHint = null; renderCoachArrow(); }
    return;
  }
  if (mpStatus !== 'playing' || state.status !== 'playing') return;
  if (state.turn !== mpMySide) {
    coachHint = null;
    $('vipCoachAdvice').className = 'coach-box';
    $('vipCoachAdvice').innerHTML = 'Opponent is thinking... Live Coach will auto-analyze on your turn (100% private).';
    renderCoachArrow();
    return;
  }
  const analysis = analyzeForCoach(state, mpMySide);
  if (!analysis) return;
  coachHint = analysis;
  $('vipCoachAdvice').className = 'coach-box good';
  $('vipCoachAdvice').innerHTML = `<strong>${analysis.headline} (${analysis.san})</strong><br/>${analysis.reason}`;
  if (vipVoiceOn) speak(analysis.headline + '. ' + analysis.reason);
  renderBoard();
}

// ---------------- Rendering ----------------
function renderBoard() {
  const grid = $('boardGrid');
  grid.innerHTML = '';
  const kingInCheckSq = isInCheck(state.board, state.turn)
    ? state.board.findIndex((p) => p && p.c === state.turn && p.t === 'K')
    : -1;
  const warpTargets = state.pendingWarp ? state.pendingWarp.targets : [];

  for (let vr = 0; vr < 8; vr++) {
    for (let vc = 0; vc < 8; vc++) {
      const r = boardFlipped ? 7 - vr : vr;
      const c = boardFlipped ? 7 - vc : vc;
      const sq = sqOf(r, c);
      const isLight = (r + c) % 2 === 0;
      const cell = document.createElement('div');
      cell.className = 'sq ' + (isLight ? 'light' : 'dark');
      cell.dataset.sq = sq;
      cell.dataset.name = sqName(sq);

      if (state.lastMove && state.lastMove.from === sq) cell.classList.add('last-from');
      if (state.lastMove && state.lastMove.to === sq) cell.classList.add('last-to');
      if (selectedSq === sq) cell.classList.add('selected');
      if (kingInCheckSq === sq) cell.classList.add('in-check');
      if (coachHint && coachHint.fromSq === sq) cell.classList.add('coach-from');
      if (coachHint && coachHint.toSq === sq) cell.classList.add('coach-to');
      if (warpTargets.includes(sq)) cell.classList.add('warp-target');

      if (vc === 0) {
        const rk = document.createElement('span');
        rk.className = 'coord-rank';
        rk.textContent = String(8 - r);
        cell.appendChild(rk);
      }
      if (vr === 7) {
        const fl = document.createElement('span');
        fl.className = 'coord-file';
        fl.textContent = FILES[c];
        cell.appendChild(fl);
      }

      // Power-up tile
      const pu = state.rules === 'chaos' ? state.powerups[sq] : null;
      if (pu && !state.board[sq]) {
        const tile = document.createElement('div');
        tile.className = 'pu-tile pu-' + pu;
        tile.textContent = CHAOS_META[pu].icon;
        tile.title = CHAOS_META[pu].name + ': ' + CHAOS_META[pu].desc;
        cell.appendChild(tile);
      }

      // Piece
      const piece = state.board[sq];
      if (piece) {
        const wrap = document.createElement('div');
        wrap.className = 'piece-wrap';
        wrap.innerHTML = pieceSVG(piece.t, piece.c);
        if (piece.shield) {
          const sh = document.createElement('div');
          sh.className = 'piece-shield';
          wrap.appendChild(sh);
        }
        if (piece.frozen > 0) {
          const fr = document.createElement('div');
          fr.className = 'piece-frozen';
          wrap.appendChild(fr);
        }
        cell.appendChild(wrap);
      }

      // Legal move indicator
      const lm = legalForSelected.find((m) => m.to === sq);
      if (lm) {
        const mark = document.createElement('div');
        mark.className = (lm.capture || state.board[sq]) ? 'move-cap' : 'move-dot';
        cell.appendChild(mark);
      }

      cell.addEventListener('click', () => onSquareClick(sq));
      grid.appendChild(cell);
    }
  }
  renderCoachArrow();
  renderHUD();
}

function sqCenterSvg(sq) {
  const r = rowOf(sq), c = colOf(sq);
  const vr = boardFlipped ? 7 - r : r;
  const vc = boardFlipped ? 7 - c : c;
  return { x: vc * 100 + 50, y: vr * 100 + 50 };
}

function renderCoachArrow() {
  const svg = $('coachSvg');
  if (!coachHint || coachHint.fromSq === undefined || coachHint.toSq === undefined || coachHint.fromSq === coachHint.toSq) {
    svg.innerHTML = '';
    return;
  }
  const a = sqCenterSvg(coachHint.fromSq);
  const b = sqCenterSvg(coachHint.toSq);
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const endX = b.x - (dx / len) * 18;
  const endY = b.y - (dy / len) * 18;
  svg.innerHTML = `
    <defs>
      <marker id="coachHead" markerWidth="10" markerHeight="10" refX="6" refY="3.5" orient="auto">
        <polygon points="0 0, 8 3.5, 0 7" fill="#10b981"/>
      </marker>
    </defs>
    <line x1="${a.x}" y1="${a.y}" x2="${endX}" y2="${endY}" stroke="#10b981" stroke-width="14" stroke-linecap="round" opacity="0.88" marker-end="url(#coachHead)"/>
  `;
}

function renderHUD() {
  const topColor = boardFlipped ? WHITE : BLACK;
  const botColor = boardFlipped ? BLACK : WHITE;
  const labelFor = (col) => {
    const name = col === WHITE ? 'White' : 'Black';
    if (mode === 'ai' || mode === 'coached') return col === playerSide ? `You (${name})` : `AI · ${aiDiff[0].toUpperCase() + aiDiff.slice(1)} (${name})`;
    if (mode === 'online') return col === mpMySide ? `You (${name})` : `Opponent (${name})`;
    if (mode === 'drills') return col === WHITE ? 'You (White)' : 'Target (Black)';
    return `Player ${col === WHITE ? '1' : '2'} (${name})`;
  };
  $('topLabel').textContent = labelFor(topColor);
  $('botLabel').textContent = labelFor(botColor);

  const topTurn = state.status === 'playing' && state.turn === topColor;
  const botTurn = state.status === 'playing' && state.turn === botColor;
  $('topStrip').classList.toggle('active-turn', topTurn);
  $('botStrip').classList.toggle('active-turn', botTurn);
  $('topDot').className = 'dot ' + (mode === 'online' ? (mpPresence[topColor]?.connected ? 'on' : '') : (topTurn ? 'turn' : ''));
  $('botDot').className = 'dot ' + (mode === 'online' ? (mpPresence[botColor]?.connected ? 'on' : '') : (botTurn ? 'turn' : ''));

  // Captured pieces & material advantage
  const mat = materialScore(state.board);
  const renderCaps = (el, col, adv) => {
    const caps = state.captured[col] || [];
    const opp = other(col);
    el.innerHTML = caps.map((t) => CAP_UNICODE[opp][t] || '').join('') +
      (adv > 0 ? `<span class="mat-adv">+${adv}</span>` : '');
  };
  renderCaps($('topCaptured'), topColor, topColor === WHITE ? mat.diff : -mat.diff);
  renderCaps($('botCaptured'), botColor, botColor === WHITE ? mat.diff : -mat.diff);

  // Status banner
  const banner = $('statusBanner');
  banner.className = 'status-banner';
  let txt = '';
  if (state.pendingWarp) {
    banner.classList.add('chaos');
    txt = '🌀 WARP! Tap a glowing ally to swap positions (or tap your piece again to skip).';
  } else if (state.status === 'playing') {
    const sideName = state.turn === WHITE ? 'White' : 'Black';
    if (mode === 'online' && mpStatus === 'waiting') txt = 'Waiting for opponent to join room ' + mpCode + '...';
    else if (mode === 'online' && mpStatus === 'lobby') txt = 'Searching public lobby for an opponent...';
    else if (isInCheck(state.board, state.turn)) {
      banner.classList.add('check');
      txt = `⚠️ CHECK! ${sideName} must defend the King.`;
    } else if (state.lastMove?.chaosEvent) {
      banner.classList.add('chaos');
      txt = state.lastMove.chaosEvent.text + ` · ${sideName} to move`;
    } else if (aiThinking) {
      txt = '🤖 AI is thinking...';
    } else {
      txt = `${sideName} to move`;
    }
  } else {
    txt = endReasonText(state);
  }
  $('statusText').textContent = txt;
  $('modeTag').textContent = state.rules === 'chaos' ? '⚡ Chaos' : '♟️ Classic';

  // Move history
  const ml = $('moveList');
  $('moveCountBadge').textContent = state.history.length + ' moves';
  if (state.history.length === 0) {
    ml.innerHTML = '<span class="muted" style="grid-column:1/-1;text-align:center;padding:12px">No moves yet</span>';
  } else {
    let html = '';
    for (let i = 0; i < state.history.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const m1 = state.history[i]?.san || '';
      const m2 = state.history[i + 1]?.san || '';
      html += `<span class="move-num">${num}.</span><span class="move-san">${m1}</span><span class="move-san">${m2}</span>`;
    }
    ml.innerHTML = html;
    ml.scrollTop = ml.scrollHeight;
  }

  // Controls visibility
  $('undoBtn').disabled = (mode === 'online' || mode === 'drills' || undoStack.length === 0 || aiThinking);
  $('askCoachBtn').classList.toggle('hidden', mode !== 'coached');
  $('drawBtn').classList.toggle('hidden', mode === 'drills');
  $('resignBtn').classList.toggle('hidden', mode === 'drills');
  $('sideChaosLegend').classList.toggle('hidden', state.rules !== 'chaos');

  // Online draw offer banner
  const showDrawOffer = mode === 'online' && state.status === 'playing' && state.drawOffer && state.drawOffer !== mpMySide;
  $('drawOfferBox').classList.toggle('hidden', !showDrawOffer);
}

function endReasonText(st) {
  const w = st.winner === WHITE ? 'White' : st.winner === BLACK ? 'Black' : '';
  if (st.status === 'checkmate') return `👑 Checkmate! ${w} wins!`;
  if (st.status === 'stalemate') return '🤝 Stalemate — Draw!';
  if (st.status === 'draw_insufficient') return '🤝 Draw — Insufficient Material';
  if (st.status === 'draw_50') return '🤝 Draw — 50-Move Rule';
  if (st.status === 'draw_repetition') return '🤝 Draw — Threefold Repetition';
  if (st.status === 'draw_agreed') return '🤝 Draw by Agreement';
  if (st.status === 'resigned') return `🏳️ ${w} wins by resignation!`;
  return 'Game Over';
}

// ---------------- Interaction & Move Execution ----------------
function canHumanInteract() {
  if (state.status !== 'playing' || aiThinking) return false;
  if (mode === 'ai' || mode === 'coached') return state.turn === playerSide;
  if (mode === 'online') return mpStatus === 'playing' && state.turn === mpMySide;
  if (mode === 'drills') return !drillSolved && state.turn === WHITE;
  return true; // local 2P
}

function onSquareClick(sq) {
  if (!canHumanInteract()) return;

  // Handle pending Chaos Warp selection
  if (state.pendingWarp) {
    const isSkip = sq === state.pendingWarp.sq;
    const isTarget = state.pendingWarp.targets.includes(sq);
    if (!isSkip && !isTarget) return;
    if (mode === 'online') {
      sendWs({ type: 'warp', skip: isSkip, targetSq: isSkip ? null : sq });
      return;
    }
    const res = applyWarp(state, isSkip ? null : sq);
    if (res.ok) {
      state = res.state;
      sfx('chaos');
      coachHint = null;
      afterMoveCommon();
    }
    return;
  }

  // If clicking a legal destination for currently selected piece
  const matched = legalForSelected.filter((m) => m.to === sq);
  if (selectedSq >= 0 && matched.length > 0) {
    if (matched.some((m) => m.promo)) {
      openPromoModal(selectedSq, sq);
      return;
    }
    commitHumanMove(selectedSq, sq, null);
    return;
  }

  // Select own piece
  const p = state.board[sq];
  if (p && p.c === state.turn && !p.frozen) {
    selectedSq = sq;
    legalForSelected = getLegalMoves(state, state.turn).filter((m) => m.from === sq);
    renderBoard();
  } else {
    selectedSq = -1;
    legalForSelected = [];
    renderBoard();
  }
}

function openPromoModal(from, to) {
  pendingPromo = { from, to };
  const grid = $('promoGrid');
  grid.innerHTML = '';
  for (const t of ['Q', 'R', 'B', 'N']) {
    const btn = document.createElement('button');
    btn.className = 'promo-btn';
    btn.innerHTML = pieceSVG(t, state.turn) + `<span style="font-size:12px">${t}</span>`;
    btn.addEventListener('click', () => {
      $('promoModal').classList.remove('open');
      const pp = pendingPromo;
      pendingPromo = null;
      if (pp) commitHumanMove(pp.from, pp.to, t);
    });
    grid.appendChild(btn);
  }
  $('promoModal').classList.add('open');
}

function commitHumanMove(from, to, promo) {
  selectedSq = -1;
  legalForSelected = [];

  // Drill mode validation
  if (mode === 'drills') {
    const drill = DRILLS[drillIndex];
    if (verifyDrillMove(drill, from, to)) {
      const res = applyMove(state, { from, to, promo: promo || 'Q' });
      if (res.ok) state = res.state;
      drillSolved = true;
      masteredDrills[drill.id] = true;
      store.set(STORE_KEYS.drills, masteredDrills);
      updateDrillProgressBadge();
      coachHint = null;
      sfx('win');
      $('drillPrompt').className = 'coach-box good';
      $('drillPrompt').innerHTML = `<strong>✅ Brilliant! Why this wins:</strong><br/>${drill.takeaway}`;
      $('drillNextBtn').classList.remove('hidden');
      renderDrillPills();
      renderBoard();
      speak('Brilliant move! ' + drill.takeaway);
    } else {
      sfx('wrong');
      $('drillPrompt').className = 'coach-box warn';
      $('drillPrompt').innerHTML = `<strong>Not quite!</strong> ${drill.wrongTip}`;
      renderBoard();
      speak(drill.wrongTip);
    }
    return;
  }

  // Online mode sends move to authoritative Worker
  if (mode === 'online') {
    coachHint = null;
    sendWs({ type: 'move', from, to, promo: promo || undefined });
    renderBoard();
    return;
  }

  // Local / AI / Coached
  undoStack.push(cloneState(state));
  if (undoStack.length > 60) undoStack.shift();
  const res = applyMove(state, { from, to, promo: promo || 'Q' });
  if (!res.ok) return;
  state = res.state;
  coachHint = null;
  playMoveSfx(res);
  afterMoveCommon();
}

function playMoveSfx(res) {
  if (state.status === 'checkmate') sfx('win');
  else if (res.chaosEvent) sfx('chaos');
  else if (isInCheck(state.board, state.turn)) sfx('check');
  else if (res.san && res.san.startsWith('O-O')) sfx('castle');
  else if (res.san && res.san.includes('x')) sfx('capture');
  else sfx('move');
}

function afterMoveCommon() {
  if (mode === 'local' && autoFlip && state.status === 'playing' && !state.pendingWarp) {
    boardFlipped = state.turn === BLACK;
  }
  renderBoard();
  if (state.status !== 'playing') {
    showGameOverModal();
    return;
  }
  if ((mode === 'ai' || mode === 'coached') && state.turn !== playerSide && !state.pendingWarp) {
    scheduleAiMove();
  }
}

function scheduleAiMove() {
  aiThinking = true;
  renderHUD();
  setTimeout(() => {
    if (state.status !== 'playing' || (mode !== 'ai' && mode !== 'coached')) {
      aiThinking = false;
      return;
    }
    const pick = pickBestMove(state, aiDiff);
    if (pick && pick.move) {
      const res = applyMove(state, pick.move);
      if (res.ok) {
        state = res.state;
        if (state.pendingWarp) {
          const wt = pickWarpTarget(state);
          state = applyWarp(state, wt).state;
        }
        playMoveSfx(res);
      }
    }
    aiThinking = false;
    renderBoard();
    if (state.status !== 'playing') {
      showGameOverModal();
    } else if (state.turn !== playerSide) {
      // AI got a Chaos Surge extra turn!
      scheduleAiMove();
    }
  }, 240);
}

// ---------------- Game Over & Share Card ----------------
function showGameOverModal() {
  $('goTitle').textContent = state.status === 'checkmate' ? '👑 Checkmate!' : state.status === 'resigned' ? '🏳️ Match Resigned' : '🤝 Draw!';
  $('goSubtitle').textContent = endReasonText(state);
  const modeLabel = mode === 'online' ? 'Online Match' : mode === 'local' ? '2P Pass & Play' : mode === 'coached' ? 'Coached Practice' : `vs AI (${aiDiff})`;
  $('goStats').innerHTML = `Mode: <strong>${modeLabel}</strong> · Rules: <strong>${state.rules === 'chaos' ? '⚡ Chaos' : '♟️ Classic'}</strong> · Total Moves: <strong>${state.history.length}</strong>`;
  $('gameOverModal').classList.add('open');
  callHook('onGameOver', { game: 'chess-chaos', mode, rules: state.rules, status: state.status, winner: state.winner, moves: state.history.length });
}

function buildShareCard() {
  const outcome = state.winner === 0 ? '🤝 Draw' : (state.winner === WHITE ? '♔ White Won' : '♚ Black Won');
  const badge = state.rules === 'chaos' ? '⚡ Chaos Mode' : '♟️ Classic';
  return `♟️ Chess: Chaos Edition (Boring Hub)\n${badge} · ${outcome} in ${state.history.length} moves!\nPlay free: ${location.origin + location.pathname}`;
}

// ---------------- Mode Launchers ----------------
function showView(isGame) {
  $('menuView').classList.toggle('hidden', isGame);
  $('gameView').classList.toggle('hidden', !isGame);
  $('menuNavBtn').classList.toggle('hidden', !isGame);
  if (!isGame) {
    voiceCancel();
    closeSockets();
  }
}

function startLocalOrAi(targetMode) {
  closeSockets();
  voiceCancel();
  mode = targetMode;
  state = createInitialState(menuRules);
  undoStack = [];
  selectedSq = -1;
  legalForSelected = [];
  coachHint = null;
  aiThinking = false;

  if (mode === 'ai' || mode === 'coached') {
    playerSide = aiSidePref === 0 ? (Math.random() < 0.5 ? WHITE : BLACK) : aiSidePref;
    boardFlipped = playerSide === BLACK;
  } else {
    playerSide = WHITE;
    boardFlipped = false;
  }

  $('onlineCard').classList.add('hidden');
  $('vipCoachCard').classList.add('hidden');
  $('drillCard').classList.add('hidden');
  $('coachedMatchCard').classList.toggle('hidden', mode !== 'coached');
  showView(true);
  renderBoard();
  callHook('onGameStart', { game: 'chess-chaos', mode, rules: state.rules });

  if ((mode === 'ai' || mode === 'coached') && state.turn !== playerSide) {
    scheduleAiMove();
  }
}

// ---------------- Drills & Voice Coach ----------------
function updateDrillProgressBadge() {
  const count = DRILLS.filter((d) => masteredDrills[d.id]).length;
  $('drillProgressBadge').textContent = `${count}/${DRILLS.length}`;
  $('drillMasteryText').textContent = `${count}/${DRILLS.length} Mastered`;
}

function renderDrillPills() {
  const box = $('drillPills');
  box.innerHTML = '';
  DRILLS.forEach((d, idx) => {
    const b = document.createElement('button');
    b.className = 'drill-pill' + (masteredDrills[d.id] ? ' done' : '') + (idx === drillIndex ? ' pill-active' : '');
    b.textContent = (idx + 1) + (masteredDrills[d.id] ? '✓' : '');
    b.addEventListener('click', () => loadDrill(idx));
    box.appendChild(b);
  });
}

function loadDrill(idx) {
  voiceCancel();
  drillIndex = idx % DRILLS.length;
  drillSolved = false;
  const d = DRILLS[drillIndex];
  state = stateFromFEN(d.fen, 'classic');
  boardFlipped = false;
  selectedSq = -1;
  legalForSelected = [];
  coachHint = null;
  $('drillTitle').textContent = d.title;
  $('drillPrompt').className = 'coach-box';
  $('drillPrompt').textContent = d.prompt;
  $('drillNextBtn').classList.add('hidden');
  renderDrillPills();
  renderBoard();
  speak(d.title + '. ' + d.prompt);
}

function startDrillsMode() {
  closeSockets();
  mode = 'drills';
  $('onlineCard').classList.add('hidden');
  $('vipCoachCard').classList.add('hidden');
  $('coachedMatchCard').classList.add('hidden');
  $('drillCard').classList.remove('hidden');
  showView(true);
  updateDrillProgressBadge();
  loadDrill(0);
}

// ---------------- Online Multiplayer (Cloudflare Durable Objects) ----------------
function closeSockets() {
  try { if (mpSocket) mpSocket.close(); } catch (_) {}
  try { if (lobbySocket) lobbySocket.close(); } catch (_) {}
  mpSocket = null;
  lobbySocket = null;
  mpStatus = 'idle';
}

function sendWs(payload) {
  if (!mpSocket || mpSocket.readyState !== 1) return;
  wsSentCount++;
  mpSocket.send(JSON.stringify(payload));
}

function setupOnlinePanels() {
  $('onlineCard').classList.remove('hidden');
  $('vipCoachCard').classList.remove('hidden');
  $('drillCard').classList.add('hidden');
  $('coachedMatchCard').classList.add('hidden');
  $('onlineRulesBadge').textContent = menuRules === 'chaos' ? '⚡ Chaos' : '♟️ Classic';
  showView(true);
  verifyStoredVip();
}

async function createPrivateRoom() {
  closeSockets();
  mode = 'online';
  setupOnlinePanels();
  $('lobbyWaitBox').classList.add('hidden');
  $('roomInfoBox').classList.remove('hidden');
  $('roomCodeVal').textContent = '...';
  $('roomPresenceText').textContent = 'Creating room...';
  try {
    const res = await fetch(MP_HTTP + '/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rules: menuRules }),
    });
    const data = await res.json();
    if (!res.ok || !data.code) throw new Error(data.error || 'Failed to create room');
    connectRoomWs(data.code, data.token);
  } catch (e) {
    showToast('Could not create room: ' + e.message);
  }
}

function joinPrivateRoom(rawCode) {
  const code = String(rawCode || '').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6);
  if (code.length !== 6) { showToast('Enter a valid 6-character room code.'); return; }
  closeSockets();
  mode = 'online';
  setupOnlinePanels();
  $('lobbyWaitBox').classList.add('hidden');
  $('roomInfoBox').classList.remove('hidden');
  connectRoomWs(code, '');
}

function startQuickMatch() {
  closeSockets();
  mode = 'online';
  mpStatus = 'lobby';
  setupOnlinePanels();
  $('lobbyWaitBox').classList.remove('hidden');
  $('roomInfoBox').classList.add('hidden');
  $('lobbyStatusText').textContent = `Searching ${menuRules === 'chaos' ? 'Chaos' : 'Classic'} lobby...`;
  lobbySocket = new WebSocket(`${MP_WS}/ws/lobby?rules=${menuRules}`);
  lobbySocket.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === 'searching' || msg.type === 'lobby_stats') {
      $('lobbyStatusText').textContent = `Searching ${menuRules} match... (${msg.online || 1} in lobby)`;
    } else if (msg.type === 'matched') {
      try { lobbySocket.close(); } catch (_) {}
      lobbySocket = null;
      $('lobbyWaitBox').classList.add('hidden');
      $('roomInfoBox').classList.remove('hidden');
      connectRoomWs(msg.code, msg.token);
    }
  };
}

function connectRoomWs(code, token) {
  mpCode = code;
  mpToken = token || '';
  $('roomCodeVal').textContent = code;
  const qs = mpToken ? '?token=' + encodeURIComponent(mpToken) : '';
  mpSocket = new WebSocket(`${MP_WS}/ws/room/${code}${qs}`);

  mpSocket.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === 'error') {
      showToast(msg.message || 'Room error');
      return;
    }
    if (msg.type === 'welcome') {
      mpMySide = msg.mySide;
      mpToken = msg.token || mpToken;
      mpStatus = msg.status;
      mpPresence = msg.players || mpPresence;
      state = msg.state;
      boardFlipped = mpMySide === BLACK;
      $('onlineRulesBadge').textContent = msg.rules === 'chaos' ? '⚡ Chaos' : '♟️ Classic';
      updateRoomPresenceText();
      renderBoard();
      runVipLiveCoachIfReady();
    } else if (msg.type === 'match_start' || msg.type === 'rematch_start') {
      mpStatus = 'playing';
      mpPresence = msg.players || mpPresence;
      state = msg.state;
      $('gameOverModal').classList.remove('open');
      updateRoomPresenceText();
      sfx('chaos');
      showToast('Match started! Good luck!');
      renderBoard();
      runVipLiveCoachIfReady();
    } else if (msg.type === 'state') {
      mpStatus = msg.status;
      mpPresence = msg.players || mpPresence;
      state = msg.state;
      selectedSq = -1;
      legalForSelected = [];
      playMoveSfx({ san: msg.san, chaosEvent: msg.chaosEvent });
      renderBoard();
      if (state.status !== 'playing') showGameOverModal();
      else runVipLiveCoachIfReady();
    } else if (msg.type === 'presence') {
      mpStatus = msg.status || mpStatus;
      mpPresence = msg.players || mpPresence;
      updateRoomPresenceText();
      renderHUD();
    } else if (msg.type === 'rematch_vote') {
      showToast('Opponent requested a rematch!');
    }
  };
}

function updateRoomPresenceText() {
  const opp = other(mpMySide);
  const p = mpPresence[opp];
  if (!p || !p.joined) $('roomPresenceText').textContent = 'Waiting for friend to join via code or link...';
  else if (p.connected) $('roomPresenceText').textContent = '🟢 Opponent connected — Live match active!';
  else $('roomPresenceText').textContent = '🟡 Opponent disconnected — waiting for reconnect...';
}

// ---------------- Event Wiring ----------------
function wireEvents() {
  // Rules toggle
  const setRules = (r) => {
    menuRules = r;
    $('rulesChaosBtn').classList.toggle('pill-active', r === 'chaos');
    $('rulesClassicBtn').classList.toggle('pill-active', r === 'classic');
    $('chaosLegendMenu').classList.toggle('hidden', r !== 'chaos');
  };
  $('rulesChaosBtn').addEventListener('click', () => setRules('chaos'));
  $('rulesClassicBtn').addEventListener('click', () => setRules('classic'));

  // AI settings
  document.querySelectorAll('.ai-diff-btn').forEach((b) => {
    b.addEventListener('click', () => {
      aiDiff = b.dataset.diff;
      document.querySelectorAll('.ai-diff-btn').forEach((x) => x.classList.toggle('pill-active', x === b));
    });
  });
  document.querySelectorAll('.ai-side-btn').forEach((b) => {
    b.addEventListener('click', () => {
      aiSidePref = Number(b.dataset.side);
      document.querySelectorAll('.ai-side-btn').forEach((x) => x.classList.toggle('pill-active', x === b));
    });
  });
  $('autoFlipToggle').addEventListener('click', () => {
    autoFlip = !autoFlip;
    $('autoFlipToggle').textContent = '🔄 Auto-Flip: ' + (autoFlip ? 'ON' : 'OFF');
    $('autoFlipToggle').classList.toggle('pill-active', autoFlip);
  });

  // Launchers
  $('startAiBtn').addEventListener('click', () => startLocalOrAi('ai'));
  $('startLocalBtn').addEventListener('click', () => startLocalOrAi('local'));
  $('startCoachedBtn').addEventListener('click', () => startLocalOrAi('coached'));
  $('startDrillsBtn').addEventListener('click', () => startDrillsMode());
  $('createRoomBtn').addEventListener('click', () => createPrivateRoom());
  $('quickMatchBtn').addEventListener('click', () => startQuickMatch());
  $('joinRoomBtn').addEventListener('click', () => joinPrivateRoom($('joinCodeInput').value));
  $('cancelLobbyBtn').addEventListener('click', () => { closeSockets(); showView(false); });

  // Top bar
  $('themeBtn').addEventListener('click', () => { themeIdx = (themeIdx + 1) % THEMES.length; applyTheme(); });
  $('muteBtn').addEventListener('click', () => { muted = !muted; store.set(STORE_KEYS.mute, muted); syncMuteUI(); });
  $('menuNavBtn').addEventListener('click', () => showView(false));
  $('bugBtn').addEventListener('click', () => $('bugModal').classList.add('open'));
  $('bugCancelBtn').addEventListener('click', () => $('bugModal').classList.remove('open'));
  $('bugSubmitBtn').addEventListener('click', () => {
    const text = $('bugText').value.trim();
    if (!text) return;
    const reports = store.get(STORE_KEYS.bugReports, []);
    const item = { game: 'chess-chaos', version: '1.0.0', text, at: new Date().toISOString() };
    reports.push(item);
    store.set(STORE_KEYS.bugReports, reports);
    try { if (window.BoringHubFeedback) window.BoringHubFeedback.send({ gameId: 'chess-chaos', version: item.version, category: 'bug', message: text, mode, at: item.at }); else fetch('https://feedback.boring-hub.workers.dev/api/bug-report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gameId: 'chess-chaos', version: item.version, message: text }) }).catch(() => {}); } catch (_) {}
    callHook('onBugReport', item);
    $('bugText').value = '';
    $('bugModal').classList.remove('open');
    showToast('🐛 Bug report saved — thank you!');
  });

  // Board controls
  $('flipBtn').addEventListener('click', () => { boardFlipped = !boardFlipped; renderBoard(); });
  $('undoBtn').addEventListener('click', () => {
    if (undoStack.length === 0 || aiThinking) return;
    state = undoStack.pop();
    if ((mode === 'ai' || mode === 'coached') && state.turn !== playerSide && undoStack.length > 0) {
      state = undoStack.pop();
    }
    selectedSq = -1; legalForSelected = []; coachHint = null;
    renderBoard();
  });
  $('newGameBtn').addEventListener('click', () => {
    if (mode === 'drills') loadDrill(drillIndex);
    else if (mode === 'online') createPrivateRoom();
    else startLocalOrAi(mode);
  });
  $('resignBtn').addEventListener('click', () => {
    if (state.status !== 'playing') return;
    if (mode === 'online') { sendWs({ type: 'resign' }); return; }
    state.status = 'resigned';
    state.winner = other(state.turn);
    renderBoard();
    showGameOverModal();
  });
  $('drawBtn').addEventListener('click', () => {
    if (state.status !== 'playing') return;
    if (mode === 'online') { sendWs({ type: 'draw_offer' }); showToast('Draw offer sent.'); return; }
    state.status = 'draw_agreed';
    state.winner = 0;
    renderBoard();
    showGameOverModal();
  });
  $('acceptDrawBtn').addEventListener('click', () => sendWs({ type: 'draw_accept' }));

  // Copy Invite Link
  $('copyInviteBtn').addEventListener('click', () => {
    const url = location.origin + location.pathname + '?room=' + mpCode;
    navigator.clipboard?.writeText(url).catch(() => {});
    showToast('📋 Invite link copied: ' + mpCode);
  });

  // Drills & Voice Coach
  $('voiceToggleBtn').addEventListener('click', () => {
    voiceEnabled = !voiceEnabled;
    if (!voiceEnabled) voiceCancel();
    syncVoiceUI();
  });
  $('coachedVoiceToggle').addEventListener('click', () => {
    voiceEnabled = !voiceEnabled;
    if (!voiceEnabled) voiceCancel();
    syncVoiceUI();
  });
  $('voiceReplayBtn').addEventListener('click', () => speak(lastSpokenText || DRILLS[drillIndex].prompt));
  $('drillHintBtn').addEventListener('click', () => {
    const d = DRILLS[drillIndex];
    coachHint = { fromSq: parseSq(d.hintSq.from), toSq: parseSq(d.hintSq.to), headline: 'Hint', reason: d.hintText };
    $('drillPrompt').className = 'coach-box warn';
    $('drillPrompt').innerHTML = `<strong>💡 Hint:</strong> ${d.hintText}`;
    renderBoard();
    speak(d.hintText);
  });
  $('drillNextBtn').addEventListener('click', () => loadDrill((drillIndex + 1) % DRILLS.length));

  // Coached Practice Match Ask Coach
  const doAskCoach = () => {
    if (state.status !== 'playing' || state.turn !== playerSide) return;
    const analysis = analyzeForCoach(state, playerSide);
    if (!analysis) return;
    coachHint = analysis;
    $('coachedAdviceBox').className = 'coach-box good';
    $('coachedAdviceBox').innerHTML = `<strong>${analysis.headline} (${analysis.san})</strong><br/>${analysis.reason}`;
    renderBoard();
    speak(analysis.headline + '. ' + analysis.reason);
  };
  $('askCoachBtn').addEventListener('click', doAskCoach);
  $('coachedAskBtn').addEventListener('click', doAskCoach);

  // VIP Live Coach
  $('vipUnlockBtn').addEventListener('click', () => unlockVipWithCode($('vipCodeInput').value));
  $('vipCoachToggle').addEventListener('click', () => {
    vipCoachOn = !vipCoachOn;
    updateVipUI();
    runVipLiveCoachIfReady();
  });
  $('vipVoiceToggle').addEventListener('click', () => {
    vipVoiceOn = !vipVoiceOn;
    if (!vipVoiceOn) voiceCancel();
    syncVoiceUI();
  });

  // Game Over modal
  $('shareCardBtn').addEventListener('click', () => {
    navigator.clipboard?.writeText(buildShareCard()).catch(() => {});
    showToast('📤 Spoiler-free Share Card copied!');
  });
  $('rematchBtn').addEventListener('click', () => {
    $('gameOverModal').classList.remove('open');
    if (mode === 'online') { sendWs({ type: 'rematch' }); showToast('Rematch requested!'); }
    else startLocalOrAi(mode);
  });
  $('goMenuBtn').addEventListener('click', () => {
    $('gameOverModal').classList.remove('open');
    showView(false);
  });

  // Keyboard shortcut: M for mute
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'm' || e.key === 'M') {
      muted = !muted; store.set(STORE_KEYS.mute, muted); syncMuteUI();
    }
  });
}

// ---------------- QA & Hub Hooks ----------------
window.__CHESS_QA__ = {
  getState: () => state,
  getMode: () => mode,
  getRules: () => state.rules,
  getVipStatus: () => ({ active: vipActive, coachOn: vipCoachOn, hint: coachHint }),
  getDrillProgress: () => ({ mastered: masteredDrills, count: DRILLS.filter((d) => masteredDrills[d.id]).length }),
  getWsMetrics: () => ({ wsSentCount, coachWsCount, mpCode, mpMySide, mpStatus }),
  playMove: (fromStr, toStr, promo) => commitHumanMove(parseSq(fromStr), parseSq(toStr), promo || null),
  startMode: (m, rules) => {
    if (rules) { menuRules = rules; }
    if (m === 'drills') startDrillsMode();
    else startLocalOrAi(m);
  },
};

// ---------------- Init ----------------
applyTheme();
syncMuteUI();
syncVoiceUI();
checkAdFreeBadge();
updateDrillProgressBadge();
wireEvents();

// Auto-join ?room=XXXXXX if present
try {
  const params = new URLSearchParams(location.search);
  const rCode = params.get('room');
  if (rCode && rCode.trim().length >= 6) {
    joinPrivateRoom(rCode.trim());
  }
} catch (_) {}
