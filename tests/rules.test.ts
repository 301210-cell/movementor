// Rules checks: MoveMentor must never allow an illegal move or miss a game end.
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { positionResult, legalDests, needsPromotion, materialInfo, toPly, buildPgn, START_FEN } from '../src/chess/game';

function perft(chess: Chess, depth: number): number {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of chess.moves({ verbose: true })) {
    chess.move(m);
    n += perft(chess, depth - 1);
    chess.undo();
  }
  return n;
}

function play(sans: string[], fen?: string) {
  const c = new Chess(fen);
  for (const s of sans) c.move(s);
  return c;
}

describe('move generation (perft against published counts)', () => {
  it('start position depth 1-3', () => {
    const c = new Chess();
    expect(perft(c, 1)).toBe(20);
    expect(perft(c, 2)).toBe(400);
    expect(perft(c, 3)).toBe(8902);
  });
  it('Kiwipete (castling, en passant, promotions, pins) depth 1-2', () => {
    const c = new Chess('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
    expect(perft(c, 1)).toBe(48);
    expect(perft(c, 2)).toBe(2039);
  });
  it('position 3 (en passant edge cases) depth 1-3', () => {
    const c = new Chess('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
    expect(perft(c, 1)).toBe(14);
    expect(perft(c, 2)).toBe(191);
    expect(perft(c, 3)).toBe(2812);
  });
  it('position 5 (promotion + castling tricks) depth 1-2', () => {
    const c = new Chess('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8');
    expect(perft(c, 1)).toBe(44);
    expect(perft(c, 2)).toBe(1486);
  });
});

describe('castling rules', () => {
  it('cannot castle through an attacked square', () => {
    // Black rook on f8 attacks f1, which the king must cross
    const c = new Chess('4kr2/8/8/8/8/8/8/4K2R w K - 0 1');
    expect(c.moves()).not.toContain('O-O');
  });
  it('cannot castle out of check', () => {
    const c = new Chess('4r1k1/8/8/8/8/8/8/4K2R w K - 0 1');
    expect(c.moves()).not.toContain('O-O');
  });
  it('may castle when only the rook is attacked (FIDE: only king squares matter)', () => {
    const c = new Chess('r6k/8/8/8/8/8/8/R3K3 w Q - 0 1'); // black rook on a8 attacks the white rook on a1
    expect(c.isAttacked('a1', 'b')).toBe(true);
    expect(c.moves()).toContain('O-O-O');
  });
  it('b1 may be attacked for queenside castling (king never crosses it)', () => {
    const c = new Chess('1r5k/8/8/8/8/8/8/R3K3 w Q - 0 1');
    expect(c.moves()).toContain('O-O-O');
  });
  it('castling rights end once the king has moved', () => {
    const c = play(['e4', 'e5', 'Ke2', 'Ke7', 'Ke1', 'Ke8', 'Nf3', 'Nf6', 'Bc4', 'Bc5']);
    expect(c.moves()).not.toContain('O-O');
  });
});

describe('en passant', () => {
  it('allowed only on the very next move', () => {
    const c = play(['e4', 'a6', 'e5', 'd5']);
    expect(c.moves()).toContain('exd6');
    const later = play(['e4', 'a6', 'e5', 'd5', 'a3', 'a5']);
    expect(later.moves()).not.toContain('exd6');
  });
  it('removes the captured pawn', () => {
    const c = play(['e4', 'a6', 'e5', 'd5', 'exd6']);
    expect(c.get('d5')).toBeUndefined();
    expect(c.get('d6')).toMatchObject({ type: 'p', color: 'w' });
  });
});

describe('promotion', () => {
  it('offers all four pieces and flags the move for the promotion picker', () => {
    const c = new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    expect(c.moves()).toEqual(expect.arrayContaining(['a8=Q', 'a8=R', 'a8=B', 'a8=N']));
    expect(needsPromotion(c, 'a7', 'a8')).toBe(true);
    expect(needsPromotion(c, 'a1', 'a2')).toBe(false);
  });
});

describe('game end detection', () => {
  it("fool's mate is checkmate, black wins", () => {
    const c = play(['f3', 'e5', 'g4', 'Qh4#']);
    expect(positionResult(c)).toEqual({ winner: 'b', reason: 'checkmate' });
  });
  it('stalemate is a draw', () => {
    const c = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(positionResult(c)).toEqual({ winner: null, reason: 'stalemate' });
  });
  it('a pinned piece still gives check', () => {
    // White rook e4 is pinned to the white king on h1 by the black bishop on b7, yet it checks the black king on e8.
    const c = new Chess('4k3/1b6/8/8/4R3/8/8/7K b - - 0 1');
    expect(c.inCheck()).toBe(true);
  });
  it('insufficient material cases', () => {
    const draw = ['8/8/8/4k3/8/8/8/4K3 w - - 0 1', '8/8/8/4k3/8/8/8/3NK3 w - - 0 1', '8/8/8/4k3/8/8/8/3BK3 w - - 0 1',
      '8/8/2b5/4k3/8/8/8/3BK3 w - - 0 1']; // KB v KB, both bishops on light squares (c6 and d1)
    for (const f of draw) expect(positionResult(new Chess(f))?.reason).toBe('insufficient');
    const notDraw = ['8/8/8/4k3/8/8/8/2NNK3 w - - 0 1', '8/8/3b4/4k3/8/8/8/3BK3 w - - 0 1', '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1'];
    for (const f of notDraw) expect(positionResult(new Chess(f))).toBeNull();
  });
  it('threefold repetition ends the game automatically', () => {
    const c = play(['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']);
    expect(positionResult(c)).toEqual({ winner: null, reason: 'threefold' });
  });
  it('repetition counts castling rights: losing them makes a new position', () => {
    // King steps out and back: same pieces, but castling rights are gone, so it is not the start position again.
    const c = play(['e4', 'e5', 'Ke2', 'Ke7', 'Ke1', 'Ke8', 'Ke2', 'Ke7', 'Ke1', 'Ke8']);
    // positions with no rights after Ke1/Ke8 occurred twice (moves 6 and 10) -> not yet threefold
    expect(c.isThreefoldRepetition()).toBe(false);
  });
  it('50-move rule ends the game automatically', () => {
    const c = new Chess('8/8/8/4k3/8/8/R7/4K3 w - - 99 80');
    c.move('Ra3');
    expect(positionResult(c)).toEqual({ winner: null, reason: 'fifty-move' });
  });
});

describe('helpers', () => {
  it('legal destinations match chess.js', () => {
    const d = legalDests(new Chess());
    expect(d.get('e2')).toEqual(['e3', 'e4']);
    expect(d.get('g1')?.sort()).toEqual(['f3', 'h3']);
    expect(d.size).toBe(10);
  });
  it('material tracking counts captures and promotions', () => {
    const c = new Chess();
    const plies = ['e4', 'd5', 'exd5', 'Qxd5'].map((s) => toPly(c.move(s), c));
    const info = materialInfo(plies, plies.length);
    expect(info.capturedBy.w).toEqual(['p']);
    expect(info.capturedBy.b).toEqual(['p']);
    expect(info.balance).toBe(0);
  });
  it('PGN has the seven tags and the moves', () => {
    const c = new Chess(START_FEN);
    const plies = ['e4', 'e5'].map((s) => toPly(c.move(s), c));
    const pgn = buildPgn(plies, { white: 'You', black: 'Pip', result: '*', date: new Date(2026, 11, 8) });
    expect(pgn).toContain('[Date "2026.12.08"]');
    expect(pgn).toContain('1. e4 e5 *');
    expect(new Chess().loadPgn(pgn)).toBeUndefined();
  });
});
