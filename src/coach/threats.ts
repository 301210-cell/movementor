// Threat spotting (a few milliseconds): "what could the opponent take or mate if it were their
// move?" and "what did the opponent leave hanging?". Each capture is judged by a static exchange
// on its own square, so a defended piece is not called "under attack" because of some other
// threat elsewhere on the board.
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { MATE } from '../engine/engine';

const VALUE: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

export interface Threat {
  from: Square;
  to: Square;
  /** Centipawns the opponent would win (MATE-sized for a mate threat). */
  gain: number;
  mate: boolean;
}

/** The same position with the other side to move (en passant cleared). Null if that is illegal. */
export function passTurn(fen: string): string | null {
  const parts = fen.split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  const flipped = parts.join(' ');
  try {
    new Chess(flipped);
    return flipped;
  } catch {
    return null;
  }
}

/**
 * Static exchange on `to`, starting with the capture from `from`: material the side to move ends
 * up winning there if both sides keep recapturing with their cheapest piece and either may stop.
 * Real legal moves are used, so pins and pieces lined up behind each other count correctly.
 */
export function exchangeGain(fen: string, from: Square, to: Square): number {
  const c = new Chess(fen);
  const target = c.get(to);
  const first = c.get(from);
  if (!target || !first) return 0;
  const gains = [VALUE[target.type]];
  let onSquare = first.type;
  c.move({ from, to, promotion: 'q' });
  for (;;) {
    const caps = c.moves({ verbose: true }).filter((m) => m.to === to);
    if (!caps.length) break;
    caps.sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);
    const m = caps[0];
    gains.push(VALUE[onSquare] - gains[gains.length - 1]);
    onSquare = m.promotion ?? m.piece;
    c.move({ from: m.from, to: m.to, promotion: m.promotion });
  }
  for (let d = gains.length - 1; d > 0; d--) gains[d - 1] = -Math.max(-gains[d - 1], gains[d]);
  return gains[0];
}

/** What the side to move can win right now: mates in one, and captures that win material. */
function bestGains(fen: string, minGain: number): Threat[] {
  const c = new Chess(fen);
  const out: Threat[] = [];
  for (const m of c.moves({ verbose: true })) {
    c.move(m);
    const mate = c.isCheckmate();
    c.undo();
    if (mate) out.push({ from: m.from, to: m.to, gain: MATE, mate: true });
    else if (m.captured) {
      const gain = exchangeGain(fen, m.from, m.to);
      if (gain >= minGain) out.push({ from: m.from, to: m.to, gain, mate: false });
    }
  }
  out.sort((a, b) => b.gain - a.gain);
  // One arrow per target square.
  const seen = new Set<string>();
  return out.filter((t) => (seen.has(t.to) ? false : (seen.add(t.to), true)));
}

/** Threats against the side to move (what the opponent wants next). Empty when in check. */
export function findThreats(fen: string, minGain = 200): Threat[] {
  const chess = new Chess(fen);
  if (chess.inCheck() || chess.isGameOver()) return [];
  const flipped = passTurn(fen);
  if (!flipped) return [];
  return bestGains(flipped, minGain).slice(0, 2);
}

/** A free piece or mate the side to move could take now (the coach hints it exists, not where). */
export function findChance(fen: string, minGain = 200): Threat | null {
  const chess = new Chess(fen);
  if (chess.isGameOver()) return null;
  return bestGains(fen, minGain)[0] ?? null;
}
