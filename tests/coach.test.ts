import { afterAll, describe, expect, it } from 'vitest';
import createEngine from 'stockfish';
import { Chess } from 'chess.js';
import { Stockfish, localLine, type Transport } from '../src/engine/stockfish';
import { HELP_LEVELS, classify, judgeMove, levelForRating, points, shouldGuard, winPct } from '../src/coach/judge';
import { exchangeGain, findChance, findThreats, passTurn } from '../src/coach/threats';

/** Runs the same Stockfish 19 lite build the app ships, inside Node. */
function nodeTransport(): Transport {
  let eng: ReturnType<typeof createEngine> | null = null;
  const pending: string[] = [];
  return {
    send: (cmd) => (eng ? eng.processCommand(cmd) : pending.push(cmd)),
    listen: (onLine) => {
      eng = createEngine('lite-single', (line) => onLine(String(line)));
      for (const cmd of pending.splice(0)) eng.processCommand(cmd);
    },
    terminate: () => eng?.terminate(),
  };
}

const sf = new Stockfish(nodeTransport());
afterAll(() => sf.terminate());

const after = (fen: string, uci: string) => {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return c.fen();
};

describe('Stockfish', () => {
  it('analyses the start position with a legal best move', async () => {
    const line = await sf.analyse(new Chess().fen(), 10);
    expect(line.source).toBe('stockfish');
    expect(new Chess().moves({ verbose: true }).map((m) => m.lan)).toContain(line.best);
    expect(Math.abs(line.cp ?? 999)).toBeLessThan(120);
  });

  it('finds mate in one', async () => {
    const line = await sf.analyse('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 10);
    expect(line.mate).toBe(1);
    expect(line.best).toBe('a1a8');
  });

  it('answers checkmate and stalemate without searching', async () => {
    expect((await sf.analyse('R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1')).mate).toBe(0);
    expect((await sf.analyse('k7/2Q5/1K6/8/8/8/8/8 b - - 0 1')).cp).toBe(0);
  });

  it('flags a move that allows mate as a blunder Blunder Guard stops', async () => {
    // 1.e4 e5 2.Qh5 Nc6 3.Bc4 and now 3...Nf6?? allows Qxf7#.
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3';
    const before = await sf.analyse(fen, 12);
    const aft = await sf.analyse(after(fen, 'g8f6'), 12);
    const j = judgeMove(before, aft, 'g8f6');
    expect(j.cls).toBe('blunder');
    expect(j.allowsMate).toBe(true);
    expect(j.threat).toBe('h5f7');
    for (const lvl of HELP_LEVELS.slice(0, 4)) expect(shouldGuard(lvl, j)).toBe(true);
    expect(shouldGuard(HELP_LEVELS[4], j)).toBe(false);
  });

  it('does not stop a normal opening move', async () => {
    const fen = new Chess().fen();
    const before = await sf.analyse(fen, 12);
    const aft = await sf.analyse(after(fen, 'e2e4'), 12);
    const j = judgeMove(before, aft, 'e2e4');
    expect(['best', 'excellent', 'good']).toContain(j.cls);
    expect(shouldGuard(HELP_LEVELS[0], j)).toBe(false);
  });

  it('flags hanging the queen', async () => {
    // White to move; Qd1-g4?? walks into ...Bc8xg4.
    const fen = 'rnbqkbnr/ppp2ppp/8/3pp3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3';
    const before = await sf.analyse(fen, 12);
    const aft = await sf.analyse(after(fen, 'd1g4'), 12);
    const j = judgeMove(before, aft, 'd1g4');
    expect(j.cls).toBe('blunder');
    expect(j.cpDrop).toBeGreaterThan(500);
    expect(j.threat).toBe('c8g4');
  });
});

describe('judge', () => {
  it('uses the Lichess win formula and Chess.com cut-offs', () => {
    expect(winPct(0)).toBe(50);
    expect(winPct(300)).toBeGreaterThan(75);
    expect(points({ cp: null, mate: 3 })).toBe(1);
    expect(points({ cp: null, mate: -2 })).toBe(0);
    expect(classify(0.01, false)).toBe('excellent');
    expect(classify(0.04, false)).toBe('good');
    expect(classify(0.08, false)).toBe('inaccuracy');
    expect(classify(0.15, false)).toBe('mistake');
    expect(classify(0.3, false)).toBe('blunder');
    expect(classify(0.3, true)).toBe('best');
  });

  it('picks help by rating as in the App Map', () => {
    expect(levelForRating(200).id).toBe(0);
    expect(levelForRating(450).id).toBe(1);
    expect(levelForRating(800).id).toBe(2);
    expect(levelForRating(1100).id).toBe(3);
    expect(levelForRating(1400).id).toBe(4);
  });
});

describe('threats', () => {
  it('spots a queen attacked by a pawn', () => {
    const t = findThreats('rnbqkbnr/pppp1ppp/8/4p3/3Q4/8/PPP1PPPP/RNB1KBNR w KQkq - 0 3');
    expect(t[0]).toMatchObject({ from: 'e5', to: 'd4' });
  });

  it('spots a mate threat', () => {
    // Black threatens ...Qxf2#? No: White to move, Black's queen and bishop eye f2.
    const t = findThreats('r1b1k1nr/pppp1ppp/2n5/2b1p3/4P2q/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 0 1'.replace('2N2N2', '2N5'));
    expect(t.some((x) => x.mate && x.to === 'f2')).toBe(true);
  });

  it('spots a free piece for the side to move', () => {
    expect(findChance('rnb1kbnr/pppp1ppp/8/4p3/7q/5N2/PPPPPPPP/RNBQKB1R w KQkq - 2 3')).toMatchObject({ from: 'f3', to: 'h4' });
  });

  it('passes the turn and clears en passant', () => {
    expect(passTurn('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1')).toBe('4k3/8/8/3pP3/8/8/8/4K3 b - - 0 1');
  });

  it('local fallback still finds mate in one', () => {
    expect(localLine('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1').best).toBe('a1a8');
  });
});

describe('exchange-based threats', () => {
  const STARTER = 'r2qk3/8/8/8/8/8/8/R1BQKB1R w - - 0 1';

  it('does not call a defended queen "under attack" when the trade is even', () => {
    const t = findThreats(STARTER);
    expect(t.some((x) => x.to === 'd1')).toBe(false);
    // The rook on a1 really is loose: nothing can take back on a1.
    expect(t[0]).toMatchObject({ from: 'a8', to: 'a1', gain: 500 });
  });

  it('values exchanges with the cheapest recapture', () => {
    // Knight takes a pawn defended by a pawn: loses 220.
    expect(exchangeGain('4k3/8/2p5/3p4/8/4N3/8/4K3 w - - 0 1', 'e3', 'd5')).toBe(100 - 320);
    // Rook takes an undefended knight: wins it.
    expect(exchangeGain('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', 'd1', 'd5')).toBe(320);
    // Doubled rooks against a pawn defended by a pawn: Rxd5 exd5 Rxd5 still loses 300.
    expect(exchangeGain('4k3/8/4p3/3p4/8/8/3R4/3RK3 w - - 0 1', 'd2', 'd5')).toBe(-300);
    // Doubled rooks against a pawn defended by one rook: Black should not take back, White wins the pawn.
    expect(exchangeGain('3rk3/8/8/3p4/8/8/3R4/3RK3 w - - 0 1', 'd2', 'd5')).toBe(100);
    // Rook takes a rook defended by the queen: an even trade.
    expect(Math.abs(exchangeGain('4k3/4q3/8/4r3/8/8/8/4RK2 w - - 0 1', 'e1', 'e5'))).toBe(0);
  });

  it('respects pins when recapturing', () => {
    // The c6 knight defends e5 but is pinned to the king by the b5 bishop, so the rook is free.
    expect(exchangeGain('4k3/8/2n5/1B2r3/8/8/8/4RK2 w - - 0 1', 'e1', 'e5')).toBe(500);
  });
});

describe('big-drop rule', () => {
  const line = (cp: number | null, mate: number | null, best = 'a1a2') => ({ best, cp, mate, depth: 12, pv: [best], source: 'stockfish' as const });

  it('does not stop a move that keeps a crushing position (mate in 9 to +7.8)', () => {
    const j = judgeMove(line(null, 9, 'd1h5'), line(-784, null, 'a8d8'), 'd1d8');
    expect(j.cpDrop).toBeLessThan(300);
    expect(shouldGuard(HELP_LEVELS[0], j)).toBe(false);
  });

  it('still stops throwing away a won game (+15 to +1)', () => {
    const j = judgeMove(line(1500, null), line(-100, null), 'h1h2');
    expect(j.cpDrop).toBeGreaterThanOrEqual(300);
    expect(shouldGuard(HELP_LEVELS[1], j)).toBe(true);
  });

  it('still stops a move that lets the opponent mate, even from a winning position', () => {
    const j = judgeMove(line(900, null), line(null, 2), 'h1h2');
    expect(j.allowsMate).toBe(true);
    expect(shouldGuard(HELP_LEVELS[3], j)).toBe(true);
  });
});
