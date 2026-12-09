// How good was a move? Engine score -> win chance (the Lichess formula) -> expected points lost,
// labelled with Chess.com's cut-offs. Also the help levels from the App Map (section 7).
import type { EngineLine } from '../engine/stockfish';

/** Win chance (0-100) for a centipawn score (Lichess formula). */
export const winPct = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);

/** Expected points (0 = lost, 0.5 = level, 1 = won) for the side to move. */
export function points(line: Pick<EngineLine, 'cp' | 'mate'>): number {
  if (line.mate !== null) return line.mate > 0 ? 1 : 0;
  return winPct(line.cp ?? 0) / 100;
}

/** Centipawns for the side to move, with mates counted as ±2000 (enough to compare material). */
export function cpOf(line: Pick<EngineLine, 'cp' | 'mate'>): number {
  if (line.mate !== null) return line.mate > 0 ? 2000 : -2000;
  return Math.max(-2000, Math.min(2000, line.cp ?? 0));
}

export type MoveClass = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export function classify(loss: number, isBest: boolean): MoveClass {
  if (isBest || loss <= 0) return 'best';
  if (loss <= 0.02) return 'excellent';
  if (loss <= 0.05) return 'good';
  if (loss <= 0.1) return 'inaccuracy';
  if (loss <= 0.2) return 'mistake';
  return 'blunder';
}

export interface Judgement {
  cls: MoveClass;
  /** Expected points lost by the move (0-1). */
  loss: number;
  /** Centipawns lost (mates count as 2000). */
  cpDrop: number;
  /** The mover's score after the move, in centipawns (mates count as 2000). */
  cpAfter: number;
  /** The engine's best move in the position before (UCI). */
  best: string;
  /** The opponent's best reply after the move: the threat Remy points at (UCI). */
  threat?: string;
  /** The move allows the opponent a forced mate. */
  allowsMate: boolean;
}

/**
 * Judges a move.
 * @param before engine line for the mover, in the position before the move
 * @param after engine line for the opponent, in the position after the move
 *              (a checkmate there means the mover just won)
 */
const CRUSHING = 1000;

export function judgeMove(before: EngineLine, after: EngineLine, played: string): Judgement {
  const isBest = played === before.best;
  const moverAfter = 1 - points(after);
  const loss = Math.max(0, points(before) - moverAfter);
  // Anything past +/-10 pawns counts as "crushing", so going from a long forced mate to +8 is not a
  // big drop, while going from +15 to +1 still is.
  const crush = (cp: number) => Math.max(-CRUSHING, Math.min(CRUSHING, cp));
  const cpDrop = Math.max(0, crush(cpOf(before)) + crush(cpOf(after)));
  return {
    cls: classify(isBest ? 0 : loss, isBest),
    loss: isBest ? 0 : loss,
    cpDrop: isBest ? 0 : cpDrop,
    cpAfter: -cpOf(after),
    best: before.best,
    threat: after.best || undefined,
    allowsMate: after.mate !== null && after.mate > 0,
  };
}

// ---------------------------------------------------------------- help levels (App Map section 7)

export interface HelpLevel {
  id: number;
  name: string;
  /** Rating band this level is the default for. */
  band: string;
  /** Which moves Blunder Guard stops. */
  guard: 'mistakes' | 'blunders' | 'big' | 'off';
  /** Free retries per game (Infinity = unlimited). */
  retries: number;
  /** Red arrows for the opponent's threats. */
  threats: 'on' | 'request' | 'off';
  hints: number;
  /** How much Remy talks during the game. */
  talk: 'lots' | 'key' | 'little' | 'none';
}

export const HELP_LEVELS: HelpLevel[] = [
  { id: 0, name: 'Lots of help', band: '0-400', guard: 'mistakes', retries: Infinity, threats: 'on', hints: Infinity, talk: 'lots' },
  { id: 1, name: 'Some help', band: '400-700', guard: 'blunders', retries: 3, threats: 'request', hints: 3, talk: 'key' },
  { id: 2, name: 'A little help', band: '700-1000', guard: 'blunders', retries: 2, threats: 'off', hints: 2, talk: 'key' },
  { id: 3, name: 'Light help', band: '1000-1300', guard: 'big', retries: 1, threats: 'off', hints: 1, talk: 'little' },
  { id: 4, name: 'No help', band: '1300+', guard: 'off', retries: 0, threats: 'off', hints: 0, talk: 'none' },
];

export function levelForRating(rating: number): HelpLevel {
  if (rating < 400) return HELP_LEVELS[0];
  if (rating < 700) return HELP_LEVELS[1];
  if (rating < 1000) return HELP_LEVELS[2];
  if (rating < 1300) return HELP_LEVELS[3];
  return HELP_LEVELS[4];
}

/**
 * Should Blunder Guard stop this move? Losing 3+ pawns' worth counts even when the expected
 * points barely change, unless the mover is still far ahead afterwards.
 */
export function shouldGuard(level: HelpLevel, j: Judgement): boolean {
  const bigDrop = (j.cpDrop >= 300 && j.cpAfter < 900) || j.allowsMate;
  switch (level.guard) {
    case 'mistakes':
      return j.cls === 'mistake' || j.cls === 'blunder' || bigDrop;
    case 'blunders':
      return j.cls === 'blunder' || bigDrop;
    case 'big':
      return (j.cls === 'blunder' && j.cpDrop >= 250) || bigDrop;
    default:
      return false;
  }
}
