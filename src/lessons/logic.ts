// Lesson rules: building positions, checking answers and "collect the stars" moves.
// Lesson boards may leave out the kings, so chess.js loads them with skipValidation; the tests
// check every lesson position separately.
import { Chess, type Move, type Square } from 'chess.js';
import type { Goal } from './types';

/** Builds a FEN from tokens like "Ra1 pa5 ke8" (upper case = White, lower case = Black). */
export function place(spec: string, turn: 'w' | 'b' = 'w', castling = '-', ep = '-'): string {
  const board: (string | null)[][] = Array.from({ length: 8 }, () => Array<string | null>(8).fill(null));
  for (const tok of spec.trim().split(/\s+/).filter(Boolean)) {
    const m = /^([KQRBNPkqrbnp])([a-h])([1-8])$/.exec(tok);
    if (!m) throw new Error(`bad piece token "${tok}"`);
    const row = 8 - Number(m[3]);
    const col = m[2].charCodeAt(0) - 97;
    if (board[row][col]) throw new Error(`two pieces on ${m[2]}${m[3]}`);
    board[row][col] = m[1];
  }
  const rows = board.map((r) => {
    let out = '';
    let gap = 0;
    for (const c of r) {
      if (!c) gap++;
      else {
        if (gap) out += gap;
        gap = 0;
        out += c;
      }
    }
    return gap ? out + gap : out;
  });
  return `${rows.join('/')} ${turn} ${castling} ${ep} 0 1`;
}

export const lessonChess = (fen: string) => new Chess(fen, { skipValidation: true });

/** Legal destinations for one piece (or all pieces of the side to move). */
export function destsFor(chess: Chess, only?: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const m of chess.moves({ verbose: true })) {
    if (only && m.from !== only) continue;
    const list = out.get(m.from) ?? [];
    if (!list.includes(m.to)) list.push(m.to);
    out.set(m.from, list);
  }
  return out;
}

export type GoalResult = { ok: true } | { ok: false; reason: string };

/** Did `move` (already played on `after`) meet the goal? `before` is the position it was played from. */
export function checkGoal(goal: Goal, before: Chess, move: Move, after: Chess): GoalResult {
  const no = (reason = 'other'): GoalResult => ({ ok: false, reason });
  switch (goal.type) {
    case 'move':
      return goal.uci.includes(move.lan) ? { ok: true } : no();
    case 'check':
      return after.inCheck() ? { ok: true } : no();
    case 'mate':
      if (after.isCheckmate()) return { ok: true };
      return no(after.isStalemate() ? 'stalemate' : 'other');
    case 'escape': {
      const checkers = checkersOf(before);
      if (goal.by === 'king') return move.piece === 'k' ? { ok: true } : no();
      if (goal.by === 'capture') return checkers.includes(move.to) ? { ok: true } : no();
      return move.piece !== 'k' && !checkers.includes(move.to) ? { ok: true } : no();
    }
    case 'castle': {
      const k = move.isKingsideCastle();
      const q = move.isQueensideCastle();
      if (!k && !q) return no();
      if (goal.side === 'k' && !k) return no('wrong-side');
      if (goal.side === 'q' && !q) return no('wrong-side');
      return { ok: true };
    }
    case 'promote':
      if (!move.promotion) return no();
      return !goal.piece || move.promotion === goal.piece ? { ok: true } : no('underpromote');
    case 'enPassant':
      return move.isEnPassant() ? { ok: true } : no();
  }
}

/** Squares of the pieces giving check to the side to move. */
export function checkersOf(chess: Chess): Square[] {
  const us = chess.turn();
  const kingSq = chess.findPiece({ type: 'k', color: us })[0];
  if (!kingSq) return [];
  return chess.attackers(kingSq, us === 'w' ? 'b' : 'w');
}

/** Targets of a stars step: the stars plus every black piece on the board (unless onlyStars). */
export function starTargets(fen: string, stars: string[], onlyStars = false): string[] {
  if (onlyStars) return [...stars];
  const chess = lessonChess(fen);
  const enemies = chess.board().flat().filter((p) => p && p.color === 'b').map((p) => p!.square);
  return [...stars, ...enemies];
}

/** The single white piece that moves in a stars step (the first white piece that has a target). */
export function starPiece(fen: string): string {
  const chess = lessonChess(fen);
  const whites = chess.board().flat().filter((p) => p && p.color === 'w');
  // Prefer the non-pawn piece when obstacles are white pawns; a lone pawn is the piece itself.
  const main = whites.find((p) => p!.type !== 'p') ?? whites[0];
  if (!main) throw new Error(`no white piece in ${fen}`);
  return main.square;
}

/** Plays a stars move and gives the turn back to White (Black never moves in these drills). */
export function starMove(fen: string, from: string, to: string, promotion?: string): { fen: string; move: Move } {
  const chess = lessonChess(fen);
  const move = chess.move({ from, to, promotion });
  const parts = chess.fen().split(' ');
  parts[1] = 'w';
  parts[3] = '-';
  return { fen: parts.join(' '), move };
}

/** Fewest moves to collect every target, or -1 if not possible within `limit` (used by tests). */
export function solveStars(fen: string, stars: string[], onlyStars = false, limit = 8): number {
  const start = { fen, piece: starPiece(fen), left: starTargets(fen, stars, onlyStars) };
  let frontier = [start];
  const seen = new Set<string>();
  for (let depth = 1; depth <= limit; depth++) {
    const next: typeof frontier = [];
    for (const s of frontier) {
      for (const to of destsFor(lessonChess(s.fen), s.piece).get(s.piece) ?? []) {
        const { fen: f } = starMove(s.fen, s.piece, to, 'q');
        const left = s.left.filter((t) => t !== to);
        if (left.length === 0) return depth;
        const key = `${to}|${left.sort().join(',')}`;
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ fen: f, piece: to, left });
      }
    }
    frontier = next;
  }
  return -1;
}
