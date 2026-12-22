// Chess: Chaos Edition — Core FIDE + Chaos Rules Engine (ES Module)
export const WHITE = 1;
export const BLACK = 2;
export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const PIECE_VALUES = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
export const CHAOS_TYPES = ['surge', 'aegis', 'warp', 'frost'];
export const CHAOS_META = {
  surge: { icon: '⚡', name: 'Surge', desc: 'Extra Turn — move again immediately (unless giving check).' },
  aegis: { icon: '🛡️', name: 'Aegis', desc: 'Golden Shield — absorbs one capture attempt (attacker bounces back).' },
  warp:  { icon: '🌀', name: 'Warp',  desc: 'Swap — switch places with any friendly non-king piece safely.' },
  frost: { icon: '❄️', name: 'Frost', desc: 'Freeze — locks the nearest enemy non-king piece for 1 turn.' },
};

export const other = (c) => (c === WHITE ? BLACK : WHITE);
export const sqOf = (r, c) => r * 8 + c;
export const rowOf = (sq) => sq >> 3;
export const colOf = (sq) => sq & 7;
export const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
export const sqName = (sq) => FILES[colOf(sq)] + (8 - rowOf(sq));
export const parseSq = (s) => {
  if (!s || s.length < 2) return -1;
  const c = FILES.indexOf(s[0]);
  const r = 8 - parseInt(s[1], 10);
  return inside(r, c) ? sqOf(r, c) : -1;
};

export function cloneBoard(b) {
  return b.map((p) => (p ? { ...p } : null));
}

export function cloneState(st) {
  return {
    board: cloneBoard(st.board),
    turn: st.turn,
    castling: { ...st.castling },
    ep: st.ep,
    halfmove: st.halfmove,
    fullmove: st.fullmove,
    rules: st.rules,
    powerups: { ...st.powerups },
    surgeChain: st.surgeChain,
    pendingWarp: st.pendingWarp ? { ...st.pendingWarp } : null,
    captured: { 1: [...st.captured[1]], 2: [...st.captured[2]] },
    history: st.history.map((h) => ({ ...h })),
    positionCounts: { ...st.positionCounts },
    lastMove: st.lastMove ? { ...st.lastMove } : null,
    status: st.status,
    winner: st.winner,
    drawOffer: st.drawOffer || 0,
  };
}

export function positionKey(st) {
  let s = '';
  for (let i = 0; i < 64; i++) {
    const p = st.board[i];
    if (!p) s += '.';
    else s += (p.c === WHITE ? p.t : p.t.toLowerCase()) + (p.shield ? '!' : '') + (p.frozen ? '*' : '');
  }
  const ca = (st.castling.wK ? 'K' : '') + (st.castling.wQ ? 'Q' : '') + (st.castling.bK ? 'k' : '') + (st.castling.bQ ? 'q' : '');
  return s + '|' + st.turn + '|' + ca + '|' + st.ep;
}

export function spawnChaosTiles(board, existing = {}, count = 4) {
  const out = { ...existing };
  const empty = [];
  for (let r = 2; r <= 5; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = sqOf(r, c);
      if (!board[sq] && !out[sq]) empty.push(sq);
    }
  }
  // Shuffle empty squares
  for (let i = empty.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [empty[i], empty[j]] = [empty[j], empty[i]];
  }
  const presentTypes = Object.values(out);
  const missingTypes = CHAOS_TYPES.filter((t) => !presentTypes.includes(t));
  let idx = 0;
  while (Object.keys(out).length < count && idx < empty.length) {
    const type = missingTypes.length > 0
      ? missingTypes.shift()
      : CHAOS_TYPES[Math.floor(Math.random() * CHAOS_TYPES.length)];
    out[empty[idx++]] = type;
  }
  return out;
}

export function createInitialState(rules = 'classic') {
  const board = new Array(64).fill(null);
  const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  for (let c = 0; c < 8; c++) {
    board[sqOf(0, c)] = { t: back[c], c: BLACK, shield: false, frozen: 0 };
    board[sqOf(1, c)] = { t: 'P', c: BLACK, shield: false, frozen: 0 };
    board[sqOf(6, c)] = { t: 'P', c: WHITE, shield: false, frozen: 0 };
    board[sqOf(7, c)] = { t: back[c], c: WHITE, shield: false, frozen: 0 };
  }
  const st = {
    board,
    turn: WHITE,
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    ep: -1,
    halfmove: 0,
    fullmove: 1,
    rules: rules === 'chaos' ? 'chaos' : 'classic',
    powerups: {},
    surgeChain: 0,
    pendingWarp: null,
    captured: { 1: [], 2: [] },
    history: [],
    positionCounts: {},
    lastMove: null,
    status: 'playing',
    winner: 0,
    drawOffer: 0,
  };
  if (st.rules === 'chaos') {
    st.powerups = spawnChaosTiles(st.board, {}, 4);
  }
  const pk = positionKey(st);
  st.positionCounts[pk] = 1;
  return st;
}

export function stateFromFEN(fen, rules = 'classic') {
  const parts = fen.trim().split(/\s+/);
  const rows = parts[0].split('/');
  const board = new Array(64).fill(null);
  for (let r = 0; r < 8; r++) {
    let c = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        c += parseInt(ch, 10);
      } else {
        const isW = ch === ch.toUpperCase();
        board[sqOf(r, c)] = { t: ch.toUpperCase(), c: isW ? WHITE : BLACK, shield: false, frozen: 0 };
        c++;
      }
    }
  }
  const turn = parts[1] === 'b' ? BLACK : WHITE;
  const cast = parts[2] || '-';
  const epStr = parts[3] || '-';
  const st = {
    board,
    turn,
    castling: {
      wK: cast.includes('K'),
      wQ: cast.includes('Q'),
      bK: cast.includes('k'),
      bQ: cast.includes('q'),
    },
    ep: epStr === '-' ? -1 : parseSq(epStr),
    halfmove: parseInt(parts[4] || '0', 10) || 0,
    fullmove: parseInt(parts[5] || '1', 10) || 1,
    rules: rules === 'chaos' ? 'chaos' : 'classic',
    powerups: {},
    surgeChain: 0,
    pendingWarp: null,
    captured: { 1: [], 2: [] },
    history: [],
    positionCounts: {},
    lastMove: null,
    status: 'playing',
    winner: 0,
    drawOffer: 0,
  };
  st.positionCounts[positionKey(st)] = 1;
  return st;
}

export function findKing(board, color) {
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.c === color && p.t === 'K') return i;
  }
  return -1;
}

export function isSquareAttacked(board, sq, byColor) {
  const r = rowOf(sq), c = colOf(sq);
  // Pawn attacks
  const pawnDir = byColor === WHITE ? 1 : -1; // white pawns sit below (higher r) and attack upward (r-1)
  for (const dc of [-1, 1]) {
    const pr = r + pawnDir, pc = c + dc;
    if (inside(pr, pc)) {
      const p = board[sqOf(pr, pc)];
      if (p && p.c === byColor && p.t === 'P') return true;
    }
  }
  // Knight attacks
  const kn = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  for (const [dr, dc] of kn) {
    const nr = r + dr, nc = c + dc;
    if (inside(nr, nc)) {
      const p = board[sqOf(nr, nc)];
      if (p && p.c === byColor && p.t === 'N') return true;
    }
  }
  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr, nc = c + dc;
      if (inside(nr, nc)) {
        const p = board[sqOf(nr, nc)];
        if (p && p.c === byColor && p.t === 'K') return true;
      }
    }
  }
  // Rook / Queen orthogonal
  const ortho = [[-1,0],[1,0],[0,-1],[0,1]];
  for (const [dr, dc] of ortho) {
    let nr = r + dr, nc = c + dc;
    while (inside(nr, nc)) {
      const p = board[sqOf(nr, nc)];
      if (p) {
        if (p.c === byColor && (p.t === 'R' || p.t === 'Q')) return true;
        break;
      }
      nr += dr; nc += dc;
    }
  }
  // Bishop / Queen diagonal
  const diag = [[-1,-1],[-1,1],[1,-1],[1,1]];
  for (const [dr, dc] of diag) {
    let nr = r + dr, nc = c + dc;
    while (inside(nr, nc)) {
      const p = board[sqOf(nr, nc)];
      if (p) {
        if (p.c === byColor && (p.t === 'B' || p.t === 'Q')) return true;
        break;
      }
      nr += dr; nc += dc;
    }
  }
  return false;
}

export function isInCheck(board, color) {
  const ksq = findKing(board, color);
  if (ksq < 0) return false;
  return isSquareAttacked(board, ksq, other(color));
}

function generatePseudoMoves(st, color) {
  const b = st.board;
  const moves = [];
  const opp = other(color);

  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (!p || p.c !== color) continue;
    if (p.frozen > 0) continue; // Frozen by Chaos Frost
    const r = rowOf(sq), c = colOf(sq);

    if (p.t === 'P') {
      const dir = color === WHITE ? -1 : 1;
      const startRow = color === WHITE ? 6 : 1;
      const promoRow = color === WHITE ? 0 : 7;
      const r1 = r + dir;
      if (inside(r1, c) && !b[sqOf(r1, c)]) {
        if (r1 === promoRow) {
          for (const promo of ['Q', 'R', 'B', 'N']) moves.push({ from: sq, to: sqOf(r1, c), promo });
        } else {
          moves.push({ from: sq, to: sqOf(r1, c) });
          const r2 = r + 2 * dir;
          if (r === startRow && !b[sqOf(r2, c)]) {
            moves.push({ from: sq, to: sqOf(r2, c), doublePawn: true });
          }
        }
      }
      for (const dc of [-1, 1]) {
        const nc = c + dc;
        if (!inside(r1, nc)) continue;
        const to = sqOf(r1, nc);
        const target = b[to];
        if (target && target.c === opp) {
          if (r1 === promoRow) {
            for (const promo of ['Q', 'R', 'B', 'N']) moves.push({ from: sq, to, capture: true, promo });
          } else {
            moves.push({ from: sq, to, capture: true });
          }
        } else if (to === st.ep && st.ep >= 0) {
          moves.push({ from: sq, to, capture: true, ep: true });
        }
      }
    } else if (p.t === 'N') {
      const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
      for (const [dr, dc] of jumps) {
        const nr = r + dr, nc = c + dc;
        if (!inside(nr, nc)) continue;
        const to = sqOf(nr, nc);
        if (!b[to] || b[to].c === opp) moves.push({ from: sq, to, capture: !!b[to] });
      }
    } else if (p.t === 'B' || p.t === 'R' || p.t === 'Q') {
      const dirs = [];
      if (p.t === 'B' || p.t === 'Q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
      if (p.t === 'R' || p.t === 'Q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
      for (const [dr, dc] of dirs) {
        let nr = r + dr, nc = c + dc;
        while (inside(nr, nc)) {
          const to = sqOf(nr, nc);
          if (!b[to]) {
            moves.push({ from: sq, to });
          } else {
            if (b[to].c === opp) moves.push({ from: sq, to, capture: true });
            break;
          }
          nr += dr; nc += dc;
        }
      }
    } else if (p.t === 'K') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr, nc = c + dc;
          if (!inside(nr, nc)) continue;
          const to = sqOf(nr, nc);
          if (!b[to] || b[to].c === opp) moves.push({ from: sq, to, capture: !!b[to] });
        }
      }
      // Castling
      const homeRow = color === WHITE ? 7 : 0;
      if (r === homeRow && c === 4 && !isSquareAttacked(b, sq, opp)) {
        const canK = color === WHITE ? st.castling.wK : st.castling.bK;
        const canQ = color === WHITE ? st.castling.wQ : st.castling.bQ;
        const rkK = b[sqOf(homeRow, 7)];
        if (canK && rkK && rkK.c === color && rkK.t === 'R' && !rkK.frozen &&
            !b[sqOf(homeRow, 5)] && !b[sqOf(homeRow, 6)] &&
            !isSquareAttacked(b, sqOf(homeRow, 5), opp) &&
            !isSquareAttacked(b, sqOf(homeRow, 6), opp)) {
          moves.push({ from: sq, to: sqOf(homeRow, 6), castle: 'K' });
        }
        const rkQ = b[sqOf(homeRow, 0)];
        if (canQ && rkQ && rkQ.c === color && rkQ.t === 'R' && !rkQ.frozen &&
            !b[sqOf(homeRow, 1)] && !b[sqOf(homeRow, 2)] && !b[sqOf(homeRow, 3)] &&
            !isSquareAttacked(b, sqOf(homeRow, 3), opp) &&
            !isSquareAttacked(b, sqOf(homeRow, 2), opp)) {
          moves.push({ from: sq, to: sqOf(homeRow, 2), castle: 'Q' });
        }
      }
    }
  }
  return moves;
}

function simulateBoardMove(board, m) {
  const nb = cloneBoard(board);
  const piece = nb[m.from];
  const target = nb[m.to];
  if (!piece) return nb;
  // Aegis shield bounce simulation: defender stays, attacker stays on origin
  if (target && target.shield) {
    nb[m.to] = { ...target, shield: false };
    return nb;
  }
  nb[m.from] = null;
  if (m.ep) {
    const capSq = sqOf(rowOf(m.from), colOf(m.to));
    nb[capSq] = null;
  }
  if (m.castle === 'K') {
    const hr = rowOf(m.from);
    nb[sqOf(hr, 5)] = nb[sqOf(hr, 7)];
    nb[sqOf(hr, 7)] = null;
  } else if (m.castle === 'Q') {
    const hr = rowOf(m.from);
    nb[sqOf(hr, 3)] = nb[sqOf(hr, 0)];
    nb[sqOf(hr, 0)] = null;
  }
  nb[m.to] = { ...piece, t: m.promo || piece.t };
  return nb;
}

export function getLegalMoves(st, color = st.turn) {
  if (st.status !== 'playing') return [];
  if (st.pendingWarp) return [];
  const pseudo = generatePseudoMoves(st, color);
  const legal = [];
  for (const m of pseudo) {
    // Cannot capture a king directly
    const tgt = st.board[m.to];
    if (tgt && tgt.t === 'K') continue;
    const nb = simulateBoardMove(st.board, m);
    if (!isInCheck(nb, color)) legal.push(m);
  }
  return legal;
}

export function getWarpTargets(st, fromSq, color) {
  const targets = [];
  for (let sq = 0; sq < 64; sq++) {
    if (sq === fromSq) continue;
    const p = st.board[sq];
    if (!p || p.c !== color || p.t === 'K') continue;
    const nb = cloneBoard(st.board);
    const tmp = nb[fromSq];
    nb[fromSq] = nb[sq];
    nb[sq] = tmp;
    if (!isInCheck(nb, color)) targets.push(sq);
  }
  return targets;
}

export function isInsufficientMaterial(board) {
  const pieces = [];
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.t !== 'K') pieces.push({ ...p, sq: i });
  }
  if (pieces.length === 0) return true; // K vs K
  if (pieces.length === 1 && (pieces[0].t === 'N' || pieces[0].t === 'B')) return true; // K+B/N vs K
  if (pieces.length === 2 && pieces[0].t === 'B' && pieces[1].t === 'B' && pieces[0].c !== pieces[1].c) {
    const c0 = (rowOf(pieces[0].sq) + colOf(pieces[0].sq)) % 2;
    const c1 = (rowOf(pieces[1].sq) + colOf(pieces[1].sq)) % 2;
    if (c0 === c1) return true; // Same-colored bishops
  }
  return false;
}

function buildSAN(st, m, legalMoves, nextBoard, isCheck, isMate, chaosTag) {
  if (m.castle === 'K') return 'O-O' + (isMate ? '#' : isCheck ? '+' : '');
  if (m.castle === 'Q') return 'O-O-O' + (isMate ? '#' : isCheck ? '+' : '');
  const piece = st.board[m.from];
  let san = '';
  if (piece.t === 'P') {
    if (m.capture) san += FILES[colOf(m.from)] + 'x';
    san += sqName(m.to);
    if (m.promo) san += '=' + m.promo;
  } else {
    san += piece.t;
    const ambig = legalMoves.filter((x) => x.to === m.to && x.from !== m.from && st.board[x.from]?.t === piece.t);
    if (ambig.length > 0) {
      const sameFile = ambig.some((x) => colOf(x.from) === colOf(m.from));
      const sameRank = ambig.some((x) => rowOf(x.from) === rowOf(m.from));
      if (!sameFile) san += FILES[colOf(m.from)];
      else if (!sameRank) san += (8 - rowOf(m.from));
      else san += sqName(m.from);
    }
    if (m.capture) san += 'x';
    san += sqName(m.to);
  }
  if (isMate) san += '#';
  else if (isCheck) san += '+';
  if (chaosTag) san += chaosTag;
  return san;
}

export function evaluateEndConditions(st) {
  if (st.status !== 'playing' || st.pendingWarp) return st;
  const moves = getLegalMoves(st, st.turn);
  const inCheck = isInCheck(st.board, st.turn);
  if (moves.length === 0) {
    if (inCheck) {
      st.status = 'checkmate';
      st.winner = other(st.turn);
    } else {
      st.status = 'stalemate';
      st.winner = 0;
    }
    return st;
  }
  if (isInsufficientMaterial(st.board)) {
    st.status = 'draw_insufficient';
    st.winner = 0;
    return st;
  }
  if (st.halfmove >= 100) {
    st.status = 'draw_50';
    st.winner = 0;
    return st;
  }
  const pk = positionKey(st);
  if ((st.positionCounts[pk] || 0) >= 3) {
    st.status = 'draw_repetition';
    st.winner = 0;
    return st;
  }
  return st;
}

export function applyMove(st, moveInput) {
  const legal = getLegalMoves(st, st.turn);
  const m = legal.find((x) => x.from === moveInput.from && x.to === moveInput.to && (!x.promo || x.promo === (moveInput.promo || 'Q')));
  if (!m) return { ok: false, error: 'Illegal move' };

  const next = cloneState(st);
  next.drawOffer = 0;
  const color = next.turn;
  const opp = other(color);
  const piece = next.board[m.from];
  const target = next.board[m.to];
  let chaosEvent = null;
  let chaosTag = '';
  let capturedType = null;
  let aegisBlocked = false;

  // Decrement own frozen pieces at end of this player's move (after they moved another piece)
  for (let i = 0; i < 64; i++) {
    if (next.board[i] && next.board[i].c === color && next.board[i].frozen > 0) {
      next.board[i].frozen = Math.max(0, next.board[i].frozen - 1);
    }
  }

  // Handle Aegis shield bounce
  if (target && target.shield) {
    next.board[m.to].shield = false;
    aegisBlocked = true;
    chaosEvent = { type: 'aegis_block', sq: m.to, attackerSq: m.from, text: '🛡️ Aegis Shield shattered! Capture blocked.' };
    chaosTag = '🛡️';
    next.halfmove++;
    next.ep = -1;
  } else {
    // Normal move execution
    next.board[m.from] = null;
    if (m.ep) {
      const capSq = sqOf(rowOf(m.from), colOf(m.to));
      capturedType = next.board[capSq]?.t || 'P';
      next.board[capSq] = null;
    } else if (target) {
      capturedType = target.t;
    }
    if (capturedType) {
      next.captured[color].push(capturedType);
    }
    if (m.castle === 'K') {
      const hr = rowOf(m.from);
      next.board[sqOf(hr, 5)] = next.board[sqOf(hr, 7)];
      next.board[sqOf(hr, 7)] = null;
    } else if (m.castle === 'Q') {
      const hr = rowOf(m.from);
      next.board[sqOf(hr, 3)] = next.board[sqOf(hr, 0)];
      next.board[sqOf(hr, 0)] = null;
    }
    const movedPiece = { ...piece, t: m.promo || piece.t };
    next.board[m.to] = movedPiece;

    // Update castling rights
    if (piece.t === 'K') {
      if (color === WHITE) { next.castling.wK = false; next.castling.wQ = false; }
      else { next.castling.bK = false; next.castling.bQ = false; }
    }
    if (m.from === 63 || m.to === 63) next.castling.wK = false;
    if (m.from === 56 || m.to === 56) next.castling.wQ = false;
    if (m.from === 7  || m.to === 7)  next.castling.bK = false;
    if (m.from === 0  || m.to === 0)  next.castling.bQ = false;

    // Update en passant square
    if (m.doublePawn) {
      next.ep = sqOf((rowOf(m.from) + rowOf(m.to)) >> 1, colOf(m.from));
    } else {
      next.ep = -1;
    }

    // Halfmove clock
    if (piece.t === 'P' || capturedType) next.halfmove = 0;
    else next.halfmove++;
  }

  // Chaos Power-Up Activation
  let extraTurn = false;
  if (next.rules === 'chaos' && !aegisBlocked && next.powerups[m.to]) {
    const pType = next.powerups[m.to];
    delete next.powerups[m.to];

    if (pType === 'surge') {
      const oppInCheck = isInCheck(next.board, opp);
      if (next.surgeChain < 1 && !oppInCheck) {
        extraTurn = true;
        next.surgeChain++;
        chaosEvent = { type: 'surge', sq: m.to, text: '⚡ SURGE! Extra turn granted!' };
        chaosTag = '⚡';
      } else {
        chaosEvent = { type: 'surge_spent', sq: m.to, text: '⚡ Surge absorbed (check or chain cap).' };
      }
    } else if (pType === 'aegis') {
      const lander = next.board[m.to];
      if (lander.t !== 'K') {
        lander.shield = true;
        chaosEvent = { type: 'aegis', sq: m.to, text: '🛡️ AEGIS! Piece gained a Golden Shield.' };
        chaosTag = '🛡️';
      } else {
        // Grant shield to nearest friendly non-king piece if available
        let bestSq = -1, bestD = 99;
        for (let i = 0; i < 64; i++) {
          const fp = next.board[i];
          if (fp && fp.c === color && fp.t !== 'K' && !fp.shield) {
            const d = Math.abs(rowOf(i) - rowOf(m.to)) + Math.abs(colOf(i) - colOf(m.to));
            if (d < bestD) { bestD = d; bestSq = i; }
          }
        }
        if (bestSq >= 0) {
          next.board[bestSq].shield = true;
          chaosEvent = { type: 'aegis', sq: bestSq, text: '🛡️ AEGIS! Shield transferred to nearest ally.' };
          chaosTag = '🛡️';
        } else {
          chaosEvent = { type: 'aegis', sq: m.to, text: '🛡️ Aegis tile cleared.' };
        }
      }
    } else if (pType === 'frost') {
      // Freeze nearest enemy non-king piece (only if enemy has > 1 non-king piece or king can move)
      let bestSq = -1, bestD = 99;
      for (let i = 0; i < 64; i++) {
        const ep = next.board[i];
        if (ep && ep.c === opp && ep.t !== 'K' && !ep.frozen) {
          const d = Math.abs(rowOf(i) - rowOf(m.to)) + Math.abs(colOf(i) - colOf(m.to));
          if (d < bestD) { bestD = d; bestSq = i; }
        }
      }
      if (bestSq >= 0) {
        next.board[bestSq].frozen = 1;
        chaosEvent = { type: 'frost', sq: bestSq, text: '❄️ FROST! Froze enemy ' + next.board[bestSq].t + ' on ' + sqName(bestSq) + ' for 1 turn.' };
        chaosTag = '❄️';
      } else {
        chaosEvent = { type: 'frost', sq: m.to, text: '❄️ Frost fizzled (no target).' };
      }
    } else if (pType === 'warp') {
      const warpTargets = getWarpTargets(next, m.to, color);
      if (warpTargets.length > 0 && next.board[m.to].t !== 'K') {
        next.pendingWarp = { sq: m.to, color, targets: warpTargets };
        chaosEvent = { type: 'warp', sq: m.to, text: '🌀 WARP! Pick a highlighted ally to swap (or click again to skip).' };
        chaosTag = '🌀';
      } else {
        chaosEvent = { type: 'warp', sq: m.to, text: '🌀 Warp tile cleared.' };
      }
    }
  }

  // Turn transition (deferred if pendingWarp)
  if (!next.pendingWarp) {
    if (!extraTurn) {
      next.turn = opp;
      next.surgeChain = 0;
      if (color === BLACK) next.fullmove++;
    }
    // Periodically respawn Chaos tiles
    if (next.rules === 'chaos' && Object.keys(next.powerups).length < 3 && (next.history.length + 1) % 6 === 0) {
      next.powerups = spawnChaosTiles(next.board, next.powerups, 4);
    }
  }

  // Record position & check end conditions
  const pk = positionKey(next);
  next.positionCounts[pk] = (next.positionCounts[pk] || 0) + 1;
  evaluateEndConditions(next);

  const oppCheck = isInCheck(next.board, next.turn);
  const isMate = next.status === 'checkmate';
  const san = aegisBlocked
    ? (piece.t === 'P' ? FILES[colOf(m.from)] : piece.t) + '×' + sqName(m.to) + '🛡️'
    : buildSAN(st, m, legal, next.board, oppCheck, isMate, chaosTag);

  next.lastMove = { from: m.from, to: m.to, chaosEvent, aegisBlocked };
  next.history.push({
    san,
    from: m.from,
    to: m.to,
    color,
    piece: piece.t,
    captured: capturedType,
    promo: m.promo || null,
    chaosEvent,
  });

  return { ok: true, state: next, san, chaosEvent, aegisBlocked };
}

export function applyWarp(st, targetSq) {
  if (!st.pendingWarp) return { ok: false, error: 'No pending warp' };
  const next = cloneState(st);
  const { sq, color, targets } = next.pendingWarp;
  let swapped = false;

  if (targetSq !== null && targetSq !== undefined && targetSq !== sq) {
    if (!targets.includes(targetSq)) return { ok: false, error: 'Invalid warp target' };
    const tmp = next.board[sq];
    next.board[sq] = next.board[targetSq];
    next.board[targetSq] = tmp;
    swapped = true;
    next.lastMove = {
      from: sq,
      to: targetSq,
      chaosEvent: { type: 'warp_done', sq: targetSq, text: '🌀 Warped ' + sqName(sq) + ' ⇄ ' + sqName(targetSq) + '!' },
    };
  }
  next.pendingWarp = null;
  next.turn = other(color);
  next.surgeChain = 0;
  if (color === BLACK) next.fullmove++;

  const pk = positionKey(next);
  next.positionCounts[pk] = (next.positionCounts[pk] || 0) + 1;
  evaluateEndConditions(next);
  return { ok: true, state: next, swapped };
}

export function materialScore(board) {
  let w = 0, b = 0;
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p) continue;
    if (p.c === WHITE) w += PIECE_VALUES[p.t];
    else b += PIECE_VALUES[p.t];
  }
  return { white: w, black: b, diff: w - b };
}
