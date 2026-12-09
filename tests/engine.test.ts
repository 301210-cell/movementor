// The fast board must generate exactly the legal moves: checked with published perft counts
// and against chess.js on many random positions.
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { FastBoard, perft, toUci } from '../src/engine/fast';
import { PST_TABLES } from '../src/engine/engine';

const cases: [string, number[]][] = [
  ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
];

describe('fast board perft', () => {
  for (const [fen, counts] of cases) {
    it(fen, () => {
      counts.forEach((n, i) => expect(perft(new FastBoard(fen), i + 1)).toBe(n));
    });
  }
});

describe('fast board agrees with chess.js', () => {
  it('same legal moves in 3000 positions from random games', () => {
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let checked = 0;
    for (let g = 0; g < 60; g++) {
      const c = new Chess();
      for (let p = 0; p < 120 && !c.isGameOver(); p++) {
        const a = c.moves({ verbose: true }).map((m) => m.lan).sort();
        const fb = new FastBoard(c.fen());
        const b = fb.moves().map(toUci).sort();
        expect(b).toEqual(a);
        expect(fb.inCheck()).toBe(c.inCheck());
        checked++;
        const ms = c.moves();
        c.move(ms[Math.floor(rnd() * ms.length)]);
      }
    }
    expect(checked).toBeGreaterThan(3000);
  });
  it('piece-square tables have 64 entries each', () => {
    for (const t of [1, 2, 3, 4, 5, 6]) expect(PST_TABLES[t].length).toBe(64);
  });
});
