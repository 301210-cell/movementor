// Bot brain checks: legal moves only, sensible choices, styles show up.
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { chooseMove, seededRng } from '../src/bots/brain';
import { BOTS } from '../src/bots/roster';
import { evaluateFen, scoreMoves, MATE } from '../src/engine/engine';

const playable = BOTS.filter((b) => b.brain);

describe('engine', () => {
  it('start position is roughly level', () => {
    expect(Math.abs(evaluateFen(new Chess().fen()))).toBeLessThan(30);
  });
  it('finds mate in one', () => {
    const scored = scoreMoves('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 1);
    const best = scored.reduce((a, b) => (b.score > a.score ? b : a));
    expect(best.move.san).toBe('Rd8#');
    expect(best.score).toBe(MATE);
  });
  it('sees that a defended pawn is poisoned when not blind', () => {
    // White queen can take a pawn on d5 that a black pawn on e6... use: Qxd5 exd5 loses the queen
    const fen = 'rnbqkbnr/ppp2ppp/4p3/3p4/8/5Q2/PPPPPPPP/RNB1KBNR w KQkq - 0 3';
    const seeing = scoreMoves(fen, 1).find((s) => s.move.san === 'Qxd5')!;
    const blind = scoreMoves(fen, 0).find((s) => s.move.san === 'Qxd5')!;
    expect(seeing.score).toBeLessThan(-500);
    expect(blind.score).toBeGreaterThan(0);
  });
});

describe('bots', () => {
  it('there are 29 bots from 100 to 1500 in steps of 50, with unique ids', () => {
    expect(BOTS.length).toBe(29);
    BOTS.forEach((b, i) => expect(b.rating).toBe(100 + 50 * i));
    expect(new Set(BOTS.map((b) => b.id)).size).toBe(29);
    expect(playable.map((b) => b.rating)).toEqual([100, 150, 200, 250, 300, 350]);
  });

  it('every bot move in 40 random games is legal and games finish', () => {
    const rng = seededRng(7);
    for (let g = 0; g < 40; g++) {
      const white = playable[g % playable.length];
      const black = playable[(g * 5 + 1) % playable.length];
      const c = new Chess();
      let plies = 0;
      while (!c.isGameOver() && plies < 300) {
        const bot = c.turn() === 'w' ? white : black;
        const { move } = chooseMove(c.fen(), bot.brain!, rng);
        const legal = c.moves({ verbose: true }).map((m) => m.lan);
        expect(legal).toContain(move.lan);
        c.move(move.lan);
        plies++;
      }
    }
  });

  it('a thinking bot takes a free queen', () => {
    const fen = 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const brain = { ...playable[5].brain!, randomRate: 0, blindRate: 0, noise: 0, style: {} };
    expect(chooseMove(fen, brain, seededRng(1)).move.san).toBe('Nxh4');
  });

  it('Juniper moves her queen early more than Tilly does', () => {
    const count = (id: string) => {
      const bot = playable.find((b) => b.id === id)!;
      let queenMoves = 0;
      const rng = seededRng(3);
      for (let g = 0; g < 12; g++) {
        const c = new Chess();
        for (let p = 0; p < 16 && !c.isGameOver(); p++) {
          const { move } = chooseMove(c.fen(), bot.brain!, rng);
          if (move.piece === 'q') queenMoves++;
          c.move(move.lan);
        }
      }
      return queenMoves;
    };
    expect(count('juniper')).toBeGreaterThan(count('tilly'));
  });
});
