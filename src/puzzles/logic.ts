// Puzzle rules, kept apart from the screen so they can be tested.
// Lichess convention: moves[0] is the opponent's move; the solver plays moves[1], moves[3], ...
// Any move that gives checkmate is also accepted, as on Lichess.
import { Chess } from 'chess.js';
import type { Color } from '../chess/game';
import { updateRating, type Rating } from '../store/glicko2';
import type { Puzzle } from './data';

export const PUZZLE_START: Rating = { r: 400, rd: 200, vol: 0.06 };
/** The set only holds puzzles with a Lichess rating deviation of 80 or less. */
export const PUZZLE_RD = 75;
export const PUZZLE_FLOOR = 100;

/** The solver's colour: the side that moves after the opponent's first move. */
export function solverColor(p: Puzzle): Color {
  return new Chess(p.fen).turn() === 'w' ? 'b' : 'w';
}

/** The position the solver first sees (after the opponent's move). */
export function startPosition(p: Puzzle): string {
  const c = new Chess(p.fen);
  playUci(c, p.moves[0]);
  return c.fen();
}

export function playUci(c: Chess, uci: string) {
  return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}

/** Number of moves the solver has to find. */
export const solverMoves = (p: Puzzle) => Math.floor(p.moves.length / 2);

export type MoveVerdict =
  /** The expected move: the opponent replies, or the puzzle is solved if it was the last. */
  | { kind: 'correct'; solved: boolean }
  /** Another move that gives checkmate: solved. */
  | { kind: 'mate' }
  | { kind: 'wrong' }
  | { kind: 'illegal' };

/**
 * Judges the solver's move at ply `ply` (an odd index into p.moves), given the position before it.
 * `uci` may omit the promotion piece only if it is not a promotion.
 */
export function judgePuzzleMove(p: Puzzle, ply: number, fenBefore: string, uci: string): MoveVerdict {
  const c = new Chess(fenBefore);
  let mv;
  try {
    mv = playUci(c, uci);
  } catch {
    return { kind: 'illegal' };
  }
  const expected = p.moves[ply];
  if (mv.lan === expected) return { kind: 'correct', solved: ply >= p.moves.length - 1 };
  if (c.isCheckmate()) return { kind: 'mate' };
  return { kind: 'wrong' };
}

/** New puzzle rating after a rated puzzle. A hint or a wrong move counts as a loss. */
export function ratePuzzle(player: Rating, puzzleRating: number, solved: boolean): Rating {
  const next = updateRating(player, [{ r: puzzleRating, rd: PUZZLE_RD, score: solved ? 1 : 0 }]);
  return { ...next, r: Math.max(PUZZLE_FLOOR, next.r) };
}

/** Target time in seconds, shown as a goal only (it does not change the rating). */
export const targetSeconds = (p: Puzzle) => 30 + 20 * (solverMoves(p) - 1);

// ---------------------------------------------------------------- Puzzle Rush

export type RushMode = '3' | '5' | 'survival';
export const RUSH_MODES: Record<RushMode, { label: string; seconds: number | null }> = {
  '3': { label: '3 minutes', seconds: 180 },
  '5': { label: '5 minutes', seconds: 300 },
  survival: { label: 'Survival', seconds: null },
};
export const RUSH_STRIKES = 3;

/** Rush puzzles start easy and get harder with every puzzle, as on Chess.com. */
export function rushTarget(index: number): number {
  return Math.min(2050, 420 + 45 * index);
}

// ---------------------------------------------------------------- Daily Puzzle

export const DAILY_HEARTS = 5;

/** Today's date as YYYY-MM-DD in the device's time zone. */
export function today(d = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

/** The Daily Puzzle is a little above your puzzle rating, so it is a real challenge. */
export const dailyTarget = (puzzleRating: number) => Math.min(2000, Math.max(450, Math.round(puzzleRating) + 150));
