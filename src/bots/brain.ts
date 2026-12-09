// The "beginner brain": the engine scores every legal move, then the bot makes human-style
// errors on purpose (random moves, blindness to replies, noise, personality). Moves always come
// from chess.js, so a bot can never play an illegal move.
import { Chess, type Move } from 'chess.js';
import { scoreMoves, type ScoredMove } from '../engine/engine';
import type { BotBrain } from './roster';

export type Rng = () => number;

/** Small seeded generator so bot-vs-bot tests are repeatable. */
export function seededRng(seed: number): Rng {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

function gaussian(rng: Rng): number {
  const u = Math.max(rng(), 1e-9);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const PIECE_CP: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

function styleBonus(m: Move, chess: Chess, brain: BotBrain): number {
  const s = brain.style;
  let bonus = 0;
  const fullmove = chess.moveNumber();
  const rankTo = Number(m.to[1]);
  const ownSideRank = m.color === 'w' ? rankTo : 9 - rankTo; // 1 = own back rank

  if (s.pawnPush && m.piece === 'p') bonus += s.pawnPush;
  if (s.passive) {
    if (ownSideRank >= 5 && m.piece !== 'p') bonus -= s.passive;
    if (ownSideRank <= 2) bonus += s.passive / 2;
  }
  if (s.trade && m.captured) {
    const ratio = PIECE_CP[m.captured] / Math.max(PIECE_CP[m.piece], 100);
    if (ratio >= 0.8) bonus += s.trade;
  }
  if (s.earlyQueen && m.piece === 'q' && fullmove <= 12) bonus += s.earlyQueen;
  if (s.f7Attack) {
    const target = m.color === 'w' ? 'f7' : 'f2';
    chess.move(m);
    const hits = chess.attackers(target, m.color).includes(m.to);
    chess.undo();
    if (hits) bonus += s.f7Attack;
  }
  return bonus;
}

export interface BotChoice {
  move: Move;
  kind: 'random' | 'blind' | 'thinking';
}

export function chooseMove(fen: string, brain: BotBrain, rng: Rng = Math.random): BotChoice {
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  if (legal.length === 0) throw new Error('No legal moves');
  if (legal.length === 1) return { move: legal[0], kind: 'thinking' };

  if (rng() < brain.randomRate) {
    return { move: legal[Math.floor(rng() * legal.length)], kind: 'random' };
  }

  const blind = rng() < brain.blindRate;
  const scored: ScoredMove[] = scoreMoves(fen, blind ? 0 : brain.depth);
  let best = scored[0];
  let bestValue = -Infinity;
  for (const s of scored) {
    const value = s.score + styleBonus(s.move, chess, brain) + gaussian(rng) * brain.noise;
    if (value > bestValue) {
      bestValue = value;
      best = s;
    }
  }
  return { move: best.move, kind: blind ? 'blind' : 'thinking' };
}
