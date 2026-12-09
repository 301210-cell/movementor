// Small built-in engine for the beginner bots (100-750). Searches on a fast 0x88 board; the moves it
// scores are matched to chess.js's legal moves, so a bot can never play an illegal move.
// The bot "brain" (src/bots/brain.ts) then adds human-style errors on top.
import { Chess, type Move } from 'chess.js';
import { FastBoard, toUci, movePromo, BLACK, P, N, B, R, Q, K } from './fast';

export const MATE = 100000;
const VALUE = [0, 100, 320, 330, 500, 900, 0]; // indexed by piece type P..K

// Piece-square tables from White's point of view, a8..h8 first row (simplified evaluation function).
const PST: number[][] = [];
PST[P] = [
  0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0,
];
PST[N] = [
  -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20,
  20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40,
  -30, -30, -30, -30, -40, -50,
];
PST[B] = [
  -20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5,
  5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10,
  -10, -10, -10, -20,
];
PST[R] = [
  0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0,
  0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0,
];
PST[Q] = [
  -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20,
];
PST[K] = [
  -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20,
];
export const PST_TABLES = PST;

/** Static evaluation in centipawns from the side to move's point of view. */
export function evaluateBoard(fb: FastBoard): number {
  let score = 0;
  const b = fb.b;
  for (let sq = 0; sq < 128; sq++) {
    if (sq & 0x88) { sq += 7; continue; }
    const p = b[sq];
    if (!p) continue;
    const t = p & 7, rank = sq >> 4, file = sq & 7;
    if (p & BLACK) score -= VALUE[t] + PST[t][rank * 8 + file];
    else score += VALUE[t] + PST[t][(7 - rank) * 8 + file];
  }
  return fb.side === BLACK ? -score : score;
}

export function evaluateFen(fen: string): number {
  return evaluateBoard(new FastBoard(fen));
}

function ordered(fb: FastBoard, moves: number[]): number[] {
  const key = (m: number) => {
    const cap = fb.captured(m);
    return (cap ? 10 * VALUE[cap] - VALUE[fb.b[m & 127] & 7] / 10 : 0) + (movePromo(m) ? 800 : 0);
  };
  return moves.map((m) => [key(m), m]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}

/** Captures-only search so exchanges are counted to the end. */
function quiesce(fb: FastBoard, alpha: number, beta: number, qdepth: number): number {
  const stand = evaluateBoard(fb);
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  if (qdepth === 0) return stand;
  for (const m of ordered(fb, fb.moves(true))) {
    fb.make(m);
    const score = -quiesce(fb, -beta, -alpha, qdepth - 1);
    fb.unmake();
    if (score >= beta) return score;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(fb: FastBoard, depth: number, alpha: number, beta: number, ply: number): number {
  const moves = fb.moves();
  if (moves.length === 0) return fb.inCheck() ? -MATE + ply : 0;
  if (fb.half >= 100 || fb.insufficient()) return 0;
  if (depth === 0) return quiesce(fb, alpha, beta, 6);
  let best = -Infinity;
  for (const m of ordered(fb, moves)) {
    fb.make(m);
    const score = -negamax(fb, depth - 1, -beta, -alpha, ply + 1);
    fb.unmake();
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

export interface ScoredMove {
  move: Move;
  /** Centipawns from the mover's point of view after this move. */
  score: number;
}

/**
 * Scores every legal move.
 * depth 0 = "blind": looks only at the position right after the move (does not consider any reply).
 * depth 1 = sees the opponent's best reply and the captures that follow.
 * depth 2+ = deeper look.
 */
export function scoreMoves(fen: string, depth: number): ScoredMove[] {
  const fb = new FastBoard(fen);
  const byUci = new Map<string, number>();
  for (const m of fb.moves()) {
    fb.make(m);
    let score: number;
    const replies = fb.moves();
    if (replies.length === 0 && fb.inCheck()) score = MATE;
    else if (depth === 0) score = -evaluateBoard(fb);
    else if (replies.length === 0 || fb.insufficient() || fb.half >= 100) score = 0;
    else score = -negamax(fb, depth, -Infinity, Infinity, 1);
    fb.unmake();
    byUci.set(toUci(m), score);
  }
  const legal = new Chess(fen).moves({ verbose: true });
  return legal.map((move) => {
    const score = byUci.get(move.lan);
    if (score === undefined) throw new Error(`engine missed legal move ${move.lan} in ${fen}`);
    return { move, score };
  });
}

/** Best score for the side to move (used for draw-offer decisions). */
export function positionScore(fen: string, depth = 1): number {
  const scored = scoreMoves(fen, depth);
  return scored.length ? Math.max(...scored.map((s) => s.score)) : 0;
}

