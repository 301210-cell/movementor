// Habit checks for one reviewed game (App Map section 9, "Check your habits"). Each check reads
// only the moves, the move times and the engine's win chances, so it is the same every time.
import { Chess } from 'chess.js';
import type { Color, GameResult } from '../chess/game';
import { START_FEN } from '../chess/game';
import type { GameReview, ParsedGame } from '../review/analysis';
import { endgameKind, phaseOf } from './tags';

export interface GameHabits {
  gameId: string;
  t: number;
  botId?: string;
  userMoves: number;
  /** Queen brought out (past its second rank) in your first 5 moves, not to take something. */
  queenEarly: boolean;
  /** The same piece moved again in your first 10 moves while a knight or bishop was still at home (not to capture, give or escape check, flee an attack, or play the engine's best move). */
  pieceTwice: number;
  /** Not castled by your 12th move, with queens still on the board. */
  lateCastle: boolean;
  /** Pawn moves in your first 10 moves; 6 or more is "too many". */
  pawnMoves: number;
  tooManyPawns: boolean;
  /** Mistakes, misses and blunders, and how many of those took under 5 seconds. */
  errors: number;
  fastErrors: number;
  timedMoves: number;
  /** You were winning (85%+) at some point; and the game was not won. */
  reachedWinning: boolean;
  conversionLost: boolean;
  /** You were losing (15% or less) at some point; and the game was not lost. */
  wasLosing: boolean;
  saved: boolean;
  stalemateWhileWinning: boolean;
  /** You resigned a position the engine gave you 35% or more in. */
  resignedSavable: boolean;
  /** The first endgame type reached (a Lichess theme key). */
  endgame: string | null;
  /** Average move accuracy in each part of the game (null when there were no such moves). */
  openingAcc: number | null;
  endgameAcc: number | null;
  /** Accuracy in positions where you were worse (35% or less). */
  worseAcc: number | null;
  accuracy: number | null;
}

export interface HabitGame {
  id: string;
  date: string;
  botId?: string;
  userColor: Color;
  result: GameResult;
  /** Milliseconds taken over each move (by ply), when the game recorded it. */
  times?: (number | null)[];
}

const FAST_MS = 5000;
const GOOD_MOVES = new Set(['brilliant', 'great', 'best', 'forced']);
/**
 * Accuracy over a set of moves, Lichess style: the average of the plain mean and the harmonic mean,
 * so one blunder among good moves still pulls the number down.
 */
function mean(xs: number[]): number | null {
  if (!xs.length) return null;
  const plain = xs.reduce((a, b) => a + b, 0) / xs.length;
  const harmonic = xs.length / xs.reduce((a, b) => a + 1 / Math.max(1, b), 0);
  return (plain + harmonic) / 2;
}

const HOME_MINORS: Record<Color, [string, string][]> = {
  w: [['b1', 'n'], ['g1', 'n'], ['c1', 'b'], ['f1', 'b']],
  b: [['b8', 'n'], ['g8', 'n'], ['c8', 'b'], ['f8', 'b']],
};

function minorAtHome(fen: string, color: Color): boolean {
  const c = new Chess(fen);
  return HOME_MINORS[color].some(([sq, t]) => {
    const p = c.get(sq as never);
    return !!p && p.color === color && p.type === t;
  });
}

export function habitsOf(game: HabitGame, parsed: ParsedGame, review: GameReview): GameHabits {
  const me = game.userColor;
  const opp: Color = me === 'w' ? 'b' : 'w';
  const standard = parsed.startFen.split(' ').slice(0, 4).join(' ') === START_FEN.split(' ').slice(0, 4).join(' ');
  let own = 0;
  let queenEarly = false;
  let pieceTwice = 0;
  let castledBy: number | null = null;
  let queensAt12 = false;
  let pawnMoves = 0;
  let errors = 0;
  let fastErrors = 0;
  let timedMoves = 0;
  let reachedWinning = false;
  let wasLosing = false;
  let endgame: string | null = null;
  const moved = new Set<string>();
  const acc: Record<'opening' | 'endgame' | 'worse' | 'all', number[]> = { opening: [], endgame: [], worse: [], all: [] };

  parsed.plies.forEach((ply, i) => {
    const mv = review.moves[i];
    if (ply.color !== me) {
      // A piece of yours taken off its square no longer counts as "moved".
      moved.delete(ply.to);
      return;
    }
    own++;
    const before = new Chess(ply.fenBefore);
    const inCheck = before.inCheck();
    const castle = ply.san.startsWith('O-O');
    if (castle && castledBy === null) castledBy = own;

    if (standard && own <= 5 && ply.piece === 'q' && !ply.captured && !inCheck) {
      const rank = Number(ply.to[1]);
      if (me === 'w' ? rank >= 3 : rank <= 6) queenEarly = true;
    }
    if (standard && own <= 10) {
      if (ply.piece === 'p') pawnMoves++;
      const attacked = before.attackers(ply.from, opp).length > 0;
      // Checks and moves the engine rated best are not lost time, even with a piece that moved before.
      const fine = /[+#]/.test(ply.san) || (!!mv && GOOD_MOVES.has(mv.label));
      if ('nbrq'.includes(ply.piece) && moved.has(ply.from) && !ply.captured && !inCheck && !attacked && !fine && minorAtHome(ply.fenBefore, me)) pieceTwice++;
    }
    if (own === 12) {
      const c = new Chess(ply.fenBefore);
      queensAt12 = c.findPiece({ type: 'q', color: 'w' }).length + c.findPiece({ type: 'q', color: 'b' }).length > 0;
    }
    moved.delete(ply.from);
    moved.add(ply.to);

    if (!mv || mv.label === 'forced') return;
    const ms = game.times?.[i];
    if (typeof ms === 'number') timedMoves++;
    if (mv.label === 'mistake' || mv.label === 'blunder' || mv.label === 'miss') {
      errors++;
      if (typeof ms === 'number' && ms < FAST_MS) fastErrors++;
    }
    if (mv.winAfter >= 85) reachedWinning = true;
    if (mv.winBefore <= 15) wasLosing = true;
    const phase = phaseOf(ply.fenBefore);
    if (phase === 'opening') acc.opening.push(mv.accuracy);
    if (phase === 'endgame') {
      acc.endgame.push(mv.accuracy);
      endgame ??= endgameKind(ply.fenBefore);
    }
    if (mv.winBefore <= 35) acc.worse.push(mv.accuracy);
    acc.all.push(mv.accuracy);
  });

  const won = game.result.winner === me;
  const lost = game.result.winner === opp;
  const last = parsed.plies.length - 1;
  const lastMove = review.moves[last];
  const userWinAtEnd = review.whiteWins.length ? (me === 'w' ? review.whiteWins[review.whiteWins.length - 1] : 100 - review.whiteWins[review.whiteWins.length - 1]) : 0;
  const stalemateWhileWinning =
    game.result.reason === 'stalemate' && last >= 0 && parsed.plies[last].color === me && !!lastMove && lastMove.winBefore >= 70;

  return {
    gameId: game.id,
    t: Date.parse(game.date),
    botId: game.botId,
    userMoves: own,
    queenEarly,
    pieceTwice,
    lateCastle: standard && own >= 12 && (castledBy === null || castledBy > 12) && queensAt12,
    pawnMoves,
    tooManyPawns: standard && own >= 10 && pawnMoves >= 6,
    errors,
    fastErrors,
    timedMoves,
    reachedWinning,
    conversionLost: reachedWinning && !won,
    wasLosing,
    saved: wasLosing && !lost,
    stalemateWhileWinning,
    resignedSavable: game.result.reason === 'resign' && lost && userWinAtEnd >= 35,
    endgame,
    openingAcc: mean(acc.opening),
    endgameAcc: mean(acc.endgame),
    worseAcc: mean(acc.worse),
    accuracy: review.accuracy[me],
  };
}
