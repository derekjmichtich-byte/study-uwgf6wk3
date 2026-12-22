// Chess: Chaos Edition — Alpha-Beta AI, Tactical Coach & 6 Curated Drills (ES Module)
import {
  WHITE, BLACK, other, rowOf, colOf, sqName, parseSq,
  getLegalMoves, applyMove, applyWarp, isInCheck, stateFromFEN,
  CHAOS_META, PIECE_VALUES
} from './chess-engine.js';

const VAL_CP = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

// Piece-square tables (from White's perspective: index 0 = a8, index 63 = h1)
const PST = {
  P: [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 27, 27, 10,  5,  5,
     0,  0,  0, 24, 24,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0
  ],
  N: [
   -50,-40,-30,-30,-30,-30,-40,-50,
   -40,-20,  0,  0,  0,  0,-20,-40,
   -30,  0, 10, 15, 15, 10,  0,-30,
   -30,  5, 15, 20, 20, 15,  5,-30,
   -30,  0, 15, 20, 20, 15,  0,-30,
   -30,  5, 10, 15, 15, 10,  5,-30,
   -40,-20,  0,  5,  5,  0,-20,-40,
   -50,-40,-30,-30,-30,-30,-40,-50
  ],
  B: [
   -20,-10,-10,-10,-10,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  5, 10, 10,  5,  0,-10,
   -10,  5,  5, 10, 10,  5,  5,-10,
   -10,  0, 10, 10, 10, 10,  0,-10,
   -10, 10, 10, 10, 10, 10, 10,-10,
   -10,  5,  0,  0,  0,  0,  5,-10,
   -20,-10,-10,-10,-10,-10,-10,-20
  ],
  R: [
     0,  0,  0,  0,  0,  0,  0,  0,
     5, 10, 10, 10, 10, 10, 10,  5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  0,  5,  5,  0,  0,  0
  ],
  Q: [
   -20,-10,-10, -5, -5,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  5,  5,  5,  5,  0,-10,
    -5,  0,  5,  5,  5,  5,  0, -5,
     0,  0,  5,  5,  5,  5,  0, -5,
   -10,  5,  5,  5,  5,  5,  0,-10,
   -10,  0,  5,  0,  0,  0,  0,-10,
   -20,-10,-10, -5, -5,-10,-10,-20
  ],
  K: [
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -20,-30,-30,-40,-40,-30,-30,-20,
   -10,-20,-20,-20,-20,-20,-20,-10,
    20, 20,  0,  0,  0,  0, 20, 20,
    20, 30, 10,  0,  0, 10, 30, 20
  ],
};

function mirrorSq(sq) {
  return (7 - rowOf(sq)) * 8 + colOf(sq);
}

export function evaluateState(st, perspective) {
  if (st.status === 'checkmate') {
    return st.winner === perspective ? 100000 : -100000;
  }
  if (st.status !== 'playing') return 0;

  let score = 0;
  for (let i = 0; i < 64; i++) {
    const p = st.board[i];
    if (!p) continue;
    const pstSq = p.c === WHITE ? i : mirrorSq(i);
    let val = VAL_CP[p.t] + (PST[p.t]?.[pstSq] || 0);
    if (p.shield) val += 140;
    if (p.frozen > 0) val -= 90;
    score += p.c === perspective ? val : -val;
  }
  if (isInCheck(st.board, other(perspective))) score += 28;
  if (isInCheck(st.board, perspective)) score -= 28;
  return score;
}

function orderMoves(st, moves) {
  return moves.slice().sort((a, b) => scoreMoveOrder(st, b) - scoreMoveOrder(st, a));
}

function scoreMoveOrder(st, m) {
  let s = 0;
  const tgt = st.board[m.to];
  const src = st.board[m.from];
  if (tgt) {
    if (tgt.shield) s -= 60; // Shield bounces attacker
    else s += 10 * VAL_CP[tgt.t] - VAL_CP[src?.t || 'P'];
  }
  if (m.promo) s += VAL_CP[m.promo];
  if (m.castle) s += 80;
  if (st.rules === 'chaos' && st.powerups[m.to]) {
    const pt = st.powerups[m.to];
    s += pt === 'surge' ? 160 : pt === 'aegis' ? 120 : pt === 'frost' ? 100 : 50;
  }
  return s;
}

function alphaBeta(st, depth, alpha, beta, maximizing, perspective) {
  if (depth <= 0 || st.status !== 'playing') {
    return evaluateState(st, perspective);
  }
  if (st.pendingWarp) {
    const res = applyWarp(st, null);
    return alphaBeta(res.state, depth - 1, alpha, beta, res.state.turn === perspective, perspective);
  }
  const moves = orderMoves(st, getLegalMoves(st, st.turn));
  if (moves.length === 0) return evaluateState(st, perspective);

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      const res = applyMove(st, m);
      if (!res.ok) continue;
      let nextSt = res.state;
      if (nextSt.pendingWarp) nextSt = applyWarp(nextSt, null).state;
      const val = alphaBeta(nextSt, depth - 1, alpha, beta, nextSt.turn === perspective, perspective);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const res = applyMove(st, m);
      if (!res.ok) continue;
      let nextSt = res.state;
      if (nextSt.pendingWarp) nextSt = applyWarp(nextSt, null).state;
      const val = alphaBeta(nextSt, depth - 1, alpha, beta, nextSt.turn === perspective, perspective);
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function pickBestMove(st, difficulty = 'normal') {
  const legal = getLegalMoves(st, st.turn);
  if (legal.length === 0) return null;
  if (legal.length === 1) return { move: legal[0], score: 0 };

  const perspective = st.turn;
  const depth = difficulty === 'hard' ? 3 : difficulty === 'normal' ? 2 : 1;
  const ordered = orderMoves(st, legal);

  // Easy mode occasionally picks a decent random move
  if (difficulty === 'easy' && Math.random() < 0.35) {
    const pick = ordered[Math.floor(Math.random() * Math.min(ordered.length, 6))];
    return { move: pick, score: 0 };
  }

  let bestScore = -Infinity;
  let bestMoves = [];
  let alpha = -Infinity;
  const beta = Infinity;

  for (const m of ordered) {
    const res = applyMove(st, m);
    if (!res.ok) continue;
    let nextSt = res.state;
    if (nextSt.pendingWarp) nextSt = applyWarp(nextSt, null).state;
    // Prefer faster checkmates
    let val = nextSt.status === 'checkmate' && nextSt.winner === perspective
      ? 100000 + depth * 10
      : alphaBeta(nextSt, depth - 1, alpha, beta, nextSt.turn === perspective, perspective);
    if (difficulty === 'easy') val += (Math.random() - 0.5) * 90;
    else if (difficulty === 'normal') val += (Math.random() - 0.5) * 18;

    if (val > bestScore) {
      bestScore = val;
      bestMoves = [m];
    } else if (val === bestScore) {
      bestMoves.push(m);
    }
    if (val > alpha) alpha = val;
  }

  const chosen = bestMoves[Math.floor(Math.random() * bestMoves.length)] || ordered[0];
  return { move: chosen, score: bestScore };
}

export function pickWarpTarget(st) {
  if (!st.pendingWarp || !st.pendingWarp.targets.length) return null;
  const perspective = st.pendingWarp.color;
  let bestSq = null;
  let bestVal = evaluateState(applyWarp(st, null).state, perspective);
  for (const t of st.pendingWarp.targets) {
    const res = applyWarp(st, t);
    if (res.ok) {
      const v = evaluateState(res.state, perspective);
      if (v > bestVal + 20) {
        bestVal = v;
        bestSq = t;
      }
    }
  }
  return bestSq;
}

const PIECE_NAMES = { P: 'Pawn', N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' };

export function analyzeForCoach(st, forColor = st.turn) {
  if (st.status !== 'playing' || st.turn !== forColor) return null;
  if (st.pendingWarp) {
    const bestWarp = pickWarpTarget(st);
    return {
      isWarp: true,
      fromSq: st.pendingWarp.sq,
      toSq: bestWarp ?? st.pendingWarp.sq,
      san: bestWarp !== null ? 'Warp ⇄ ' + sqName(bestWarp) : 'Skip Warp',
      headline: bestWarp !== null ? '🌀 Smart Warp Swap' : '🌀 Keep Current Squares',
      reason: bestWarp !== null
        ? 'Swap with your ' + PIECE_NAMES[st.board[bestWarp].t] + ' on ' + sqName(bestWarp) + ' to improve piece activity.'
        : 'Your pieces are already well-placed — click the glowing piece again to skip the swap.',
      scoreCp: 0,
    };
  }

  const result = pickBestMove(st, 'hard');
  if (!result || !result.move) return null;
  const m = result.move;
  const piece = st.board[m.from];
  const target = st.board[m.to];
  const sim = applyMove(st, m);
  const san = sim.ok ? sim.san : sqName(m.from) + '→' + sqName(m.to);
  const pName = PIECE_NAMES[piece.t];
  const wasInCheck = isInCheck(st.board, forColor);
  const powerup = st.rules === 'chaos' ? st.powerups[m.to] : null;

  let headline = 'Strong Positional Move';
  let reason = 'Move ' + pName + ' from ' + sqName(m.from) + ' to ' + sqName(m.to) + ' (' + san + ') to improve board control.';

  if (sim.ok && sim.state.status === 'checkmate') {
    headline = '👑 Checkmate in One!';
    reason = 'Play ' + san + ' (' + sqName(m.from) + ' → ' + sqName(m.to) + ') to deliver immediate checkmate and win the game!';
  } else if (wasInCheck) {
    headline = '🛡️ Escape Check Safely';
    reason = 'Your King is under attack! Play ' + san + ' to get out of check while keeping your position solid.';
  } else if (powerup) {
    const meta = CHAOS_META[powerup];
    headline = meta.icon + ' Grab ' + meta.name + ' Power-Up';
    reason = 'Play ' + san + ' to claim the ' + meta.name + ' tile on ' + sqName(m.to) + ' — ' + meta.desc;
  } else if (m.castle) {
    headline = '🏰 Castle to Safety';
    reason = 'Play ' + san + ' to tuck your King behind pawns and bring your Rook into the fight.';
  } else if (m.promo) {
    headline = '👑 Promote Your Pawn!';
    reason = 'Advance to ' + sqName(m.to) + ' (' + san + ') to crown a new Queen and dominate the board.';
  } else if (target && !target.shield) {
    const tName = PIECE_NAMES[target.t];
    headline = '⚔️ Win the ' + tName;
    reason = 'Capture the enemy ' + tName + ' on ' + sqName(m.to) + ' with ' + san + ' to gain material advantage.';
  } else if (sim.ok && isInCheck(sim.state.board, other(forColor))) {
    headline = '⚡ Deliver Tactical Check';
    reason = 'Play ' + san + ' to check the enemy King and seize the initiative.';
  } else if ((m.to === 27 || m.to === 28 || m.to === 35 || m.to === 36) && st.history.length < 12) {
    headline = '🎯 Control the Center';
    reason = 'Play ' + san + ' to claim key central squares and open lines for your pieces.';
  }

  return {
    move: m,
    fromSq: m.from,
    toSq: m.to,
    san,
    headline,
    reason,
    scoreCp: result.score,
  };
}

// ---------------- 6 Curated Interactive Strategy Drills ----------------
export const DRILLS = [
  {
    id: 'knight-fork',
    title: '1. Knight Fork (Royal Family)',
    badge: 'Tactics',
    fen: 'q3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
    prompt: 'Your Knight on d5 can attack TWO royal pieces at once! Find the jump that checks Black’s King AND attacks the Queen on a8.',
    solutions: [{ from: 'd5', to: 'c7' }],
    hintSq: { from: 'd5', to: 'c7' },
    hintText: 'Look for an L-shaped jump from d5 that lands two squares from e8 and a8: c7!',
    wrongTip: 'Not quite — remember Knights move in an L-shape and can attack the King on e8 and Queen on a8 simultaneously from c7.',
    takeaway: 'A Royal Fork forces the King to move out of check, letting your Knight scoop up the undefended Queen on the very next turn!',
  },
  {
    id: 'pin-to-king',
    title: '2. Pin to the King',
    badge: 'Tactics',
    fen: '4k3/8/8/4q3/8/6B1/8/3R2K1 w - - 0 1',
    prompt: 'Black’s Queen on e5 is lined up directly in front of Black’s King on e8. Slide your Rook to pin the Queen to the King!',
    solutions: [{ from: 'd1', to: 'e1' }],
    hintSq: { from: 'd1', to: 'e1' },
    hintText: 'Move your Rook from d1 to e1. Your Bishop on g3 safely guards e1!',
    wrongTip: 'Look down the e-file: if your Rook lands on e1 (guarded by your Bishop on g3), Black’s Queen is legally frozen in front of the King.',
    takeaway: 'An absolute pin locks a valuable piece in front of the King — Black cannot move the Queen off the e-file, so you win it!',
  },
  {
    id: 'back-rank-mate',
    title: '3. Back-Rank Checkmate',
    badge: 'Checkmate',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    prompt: 'Black’s King on g8 is trapped behind its own wall of pawns! Deliver checkmate in one move on the 8th rank.',
    solutions: [{ from: 'd1', to: 'd8' }],
    hintSq: { from: 'd1', to: 'd8' },
    hintText: 'Send your Rook all the way up the open d-file to d8!',
    wrongTip: 'Black’s own pawns on f7, g7, and h7 block the King’s escape. Slide your Rook straight to the 8th rank (d8) for instant checkmate.',
    takeaway: 'Always watch for back-rank weakness! When a King has no "luft" (escape square), a single Rook on the 8th rank ends the game.',
  },
  {
    id: 'skewer-crown',
    title: '4. Skewer the Crown',
    badge: 'Tactics',
    fen: '4q3/8/8/4k3/8/8/8/3R2K1 w - - 0 1',
    prompt: 'A skewer is the reverse of a pin: attack the MORE valuable piece in front so it must step aside. Check Black’s King to win the Queen behind it!',
    solutions: [{ from: 'd1', to: 'e1' }],
    hintSq: { from: 'd1', to: 'e1' },
    hintText: 'Slide your Rook from d1 to e1 to check the King on e5 along the e-file!',
    wrongTip: 'Find the check that lines up Black’s King on e5 right in front of Black’s Queen on e8 — slide the Rook to e1!',
    takeaway: 'Because the King MUST move out of check, your Rook slices right through to capture the helpless Queen on e8!',
  },
  {
    id: 'castle-safety',
    title: '5. Center Control & Castling',
    badge: 'Opening',
    fen: 'r3r1k1/ppp2ppp/2n1pn2/3p4/3P4/2NB1N2/PPP2PPP/R3K2R w KQ - 0 1',
    prompt: 'Black’s Rook on e8 is aiming straight down the open e-file at your King on e1! Castle kingside right now to get safe and activate your Rook.',
    solutions: [{ from: 'e1', to: 'g1' }],
    hintSq: { from: 'e1', to: 'g1' },
    hintText: 'Select your King on e1 and move it two squares right to g1 to castle kingside (O-O).',
    wrongTip: 'Your King is exposed on the open e-file! Click your King on e1 and move it to g1 to castle kingside.',
    takeaway: 'Castling early does two huge jobs in one turn: it shields your King behind pawns and brings your Rook toward the center.',
  },
  {
    id: 'discovered-attack',
    title: '6. Discovered Attack',
    badge: 'Advanced',
    fen: '4q1k1/5p1p/8/8/4B3/8/5PPP/4R1K1 w - - 0 1',
    prompt: 'Your Rook on e1 is secretly aiming at Black’s Queen on e8, blocked only by your Bishop on e4. Move the Bishop WITH CHECK to unleash a lethal discovered attack!',
    solutions: [{ from: 'e4', to: 'h7' }],
    hintSq: { from: 'e4', to: 'h7' },
    hintText: 'Capture on h7 with your Bishop (Bxh7+)! Black must answer the check while your Rook takes the Queen.',
    wrongTip: 'Move your Bishop off the e-file WITH CHECK (e4 to h7) so Black has no time to save their Queen on e8!',
    takeaway: 'A discovered check is one of chess’s deadliest weapons — the moving piece gives check while the hidden Rook wins the Queen!',
  },
];

export function verifyDrillMove(drill, fromSq, toSq) {
  const f = sqName(fromSq), t = sqName(toSq);
  return drill.solutions.some((s) => s.from === f && s.to === t);
}
