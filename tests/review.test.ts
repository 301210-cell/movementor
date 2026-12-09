// Phase 3: Game Review. Labels, accuracy and Remy's explanations are checked on real positions
// (every move legal by chess.js), with made-up engine lines where the rule itself is under test
// and with the real Stockfish 19 build for whole games.
import { afterAll, describe, expect, it, vi } from 'vitest';
import createEngine from 'stockfish';
import { Chess } from 'chess.js';
import { Stockfish, abortError, type EngineLine, type Transport } from '../src/engine/stockfish';
import {
  analyseGame, cappedCp, gameAccuracy, labelMove, moveAccuracy, parseGame, sacrificeSize, winPercent,
  type ReviewPly,
} from '../src/review/analysis';
import { explainBest, explainReply, forkTargets, lessonFromGame, namesFor, pickKeyMoments, standing } from '../src/review/moments';
import { START_FEN } from '../src/chess/game';
import { KEEP_REVIEWS, loadReview, saveReview } from '../src/review/store';
import { getProgress, recordGame, resetProgress, setGameReview } from '../src/store/progress';
import type { GameReview } from '../src/review/analysis';
import { STARTER_FEN } from '../src/lessons/stage0';

// ------------------------------------------------------------------ helpers

const L = (best: string, cp: number | null, mate: number | null = null, second?: EngineLine['second']): EngineLine => ({
  best, cp, mate, depth: 12, pv: best ? [best] : [], source: 'stockfish', second,
});

/** Centipawns that give this win% (inverse of the Lichess formula). */
const cpFor = (win: number) => {
  const y = (win - 50) / 50;
  return -Math.log((1 - y) / (1 + y)) / 0.00368208;
};

/** The position after the moves of a PGN (SAN, space-separated, no numbers needed). */
const fenAfter = (sans: string, start = START_FEN) => {
  const c = new Chess(start);
  for (const s of sans.split(/\s+/).filter((t) => t && !/^\d+\.$/.test(t))) c.move(s);
  return c.fen();
};

function plyOf(fen: string, uci: string): ReviewPly {
  const c = new Chess(fen);
  const legalCount = c.moves().length;
  const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return {
    san: m.san, lan: m.lan, from: m.from, to: m.to, color: m.color, piece: m.piece, captured: m.captured, promotion: m.promotion,
    fenBefore: fen, fenAfter: c.fen(), legalCount,
  };
}

const LEGAL_MATE = '1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5#';
const FRIED_LIVER = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Ncb4 9. a3 Nxc2+';
const BLACKBURNE = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2';
const SCHOLAR = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6';
const pip = namesFor('w', 'Pip');

// ------------------------------------------------------------------ win chance and accuracy

describe('win chance and accuracy (Lichess formulas)', () => {
  it('caps scores at ±1000 and counts a mate as 1000', () => {
    expect(cappedCp({ cp: 2500, mate: null })).toBe(1000);
    expect(cappedCp({ cp: -1800, mate: null })).toBe(-1000);
    expect(cappedCp({ cp: null, mate: 3 })).toBe(1000);
    expect(cappedCp({ cp: null, mate: -2 })).toBe(-1000);
    expect(cappedCp({ cp: null, mate: 0 })).toBe(-1000); // the side to move is checkmated
    expect(winPercent({ cp: 0, mate: null })).toBe(50);
    expect(winPercent({ cp: null, mate: 4 })).toBeCloseTo(97.55, 1);
  });

  it('scores a move by the win chance it gives away', () => {
    expect(moveAccuracy(50, 50)).toBe(100);
    expect(moveAccuracy(50, 70)).toBe(100);
    // 103.1668 * e^(-0.04354 * 10) - 3.1669 + 1
    expect(moveAccuracy(60, 50)).toBeCloseTo(64.59, 1);
    expect(moveAccuracy(95, 5)).toBe(0);
  });

  it('gives a perfect game 100 for both sides', () => {
    const acc = gameAccuracy([50, 50, 50, 50, 50, 50], 'w');
    expect(acc.w).toBe(100);
    expect(acc.b).toBe(100);
  });

  it('marks down the side that blundered, and only that side', () => {
    // White's third move drops its win chance from 50% to 20%.
    const acc = gameAccuracy([50, 50, 50, 20, 20, 20, 20], 'w');
    expect(acc.b).toBe(100);
    expect(acc.w!).toBeLessThan(70);
    expect(acc.w!).toBeGreaterThan(20);
  });

  it('handles a game that starts with Black to move', () => {
    // Black's first move is the bad one.
    const acc = gameAccuracy([50, 80, 80, 80], 'b');
    expect(acc.w).toBe(100);
    expect(acc.b!).toBeLessThan(70);
  });

  it('names the standing in plain words', () => {
    expect([90, 70, 50, 25, 5].map(standing)).toEqual(['winning', 'better', 'about equal', 'worse', 'losing']);
  });
});

// ------------------------------------------------------------------ labels

describe('move labels', () => {
  const quiet = plyOf(START_FEN, 'e2e4');
  const before = L('d2d4', 0);
  const lose = (win: number) => labelMove({ ply: quiet, before, after: L('e7e5', cpFor(100 - win)) }).label;

  it('uses the Chess.com cut-offs on win chance lost', () => {
    expect(labelMove({ ply: quiet, before: L('e2e4', 0), after: L('e7e5', 0) }).label).toBe('best');
    expect(lose(48.5)).toBe('excellent');
    expect(lose(46.5)).toBe('good');
    expect(lose(43)).toBe('inaccuracy');
    expect(lose(35)).toBe('mistake');
    expect(lose(20)).toBe('blunder');
  });

  it('labels the only legal move Forced', () => {
    const fen = '7k/8/6K1/8/8/8/8/R7 b - - 0 1';
    expect(new Chess(fen).moves()).toEqual(['Kg8']);
    expect(labelMove({ ply: plyOf(fen, 'h8g8'), before: L('h8g8', -900), after: L('a1a8', 900) }).label).toBe('forced');
  });

  it('calls checkmate Best, even when it was the only good move', () => {
    const fen = fenAfter(SCHOLAR);
    const r = labelMove({ ply: plyOf(fen, 'h5f7'), before: L('h5f7', null, 1, { best: 'g1f3', cp: -50, mate: null }), after: L('', null, 0) });
    expect(r.label).toBe('best');
    expect(r.loss).toBe(0);
  });

  it('calls a missed mate in one a Miss (or a Blunder if it also loses)', () => {
    const fen = fenAfter(SCHOLAR);
    const ply = plyOf(fen, 'g1f3');
    expect(labelMove({ ply, before: L('h5f7', null, 1), after: L('d7d5', -150) }).label).toBe('miss');
    expect(labelMove({ ply, before: L('h5f7', null, 1), after: L('d7d5', 500) }).label).toBe('blunder');
  });

  it("calls it a Miss when the opponent's mistake goes unpunished", () => {
    const prev = { ply: plyOf(START_FEN, 'g1f3'), loss: 0.25 };
    const args = { ply: quiet, before: L('d2d4', 400), prev, winTwoBack: 50 };
    expect(labelMove({ ...args, after: L('e7e5', 0) }).label).toBe('miss'); // back to equal: the gift is gone
    expect(labelMove({ ...args, after: L('e7e5', cpFor(60)) }).label).toBe('blunder'); // worse than before the gift
  });

  it('finds a Brilliant sacrifice (Légal: Nxe5 offers the queen)', () => {
    const fen = fenAfter('1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6');
    const ply = plyOf(fen, 'f3e5');
    // Bxd1 wins the queen (900) for the bishop it costs back (330), minus the pawn Nxe5 took.
    expect(sacrificeSize(ply)).toBe(900 - 330 - 100);
    expect(labelMove({ ply, before: L('f3e5', 300), after: L('d6e5', -300) }).label).toBe('brilliant');
    // Not brilliant when already completely winning, or when it loses.
    expect(labelMove({ ply, before: L('f3e5', 900), after: L('d6e5', -900) }).label).toBe('best');
    expect(labelMove({ ply, before: L('a2a3', 300), after: L('g4d1', 300) }).label).toBe('blunder');
  });

  it('counts a piece moved out of danger into a new capture as a sacrifice (Fried Liver Nxf7)', () => {
    const fen = fenAfter('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5');
    expect(sacrificeSize(plyOf(fen, 'g5f7'))).toBeGreaterThanOrEqual(150);
  });

  it('does not call stepping out of a fork a sacrifice (Blackburne: Qxg2 leaves the rook it already had hanging)', () => {
    const fen = fenAfter('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7');
    const ply = plyOf(fen, 'g5g2');
    expect(sacrificeSize(ply)).toBeLessThan(150);
    expect(labelMove({ ply, before: L('g5g2', 300), after: L('h1f1', -300) }).label).toBe('best');
  });

  it('gives Great to the only good move, but not to obvious ones', () => {
    const second = { best: 'd2d4', cp: -300, mate: null };
    expect(labelMove({ ply: quiet, before: L('e2e4', 0, null, second), after: L('e7e5', 0) }).label).toBe('great');
    expect(labelMove({ ply: quiet, before: L('e2e4', 0, null, { ...second, cp: -60 }), after: L('e7e5', 0) }).label).toBe('best');
    // A recapture.
    const re = fenAfter('1. e4 d5 2. exd5');
    const prev = { ply: plyOf(fenAfter('1. e4 d5'), 'e4d5'), loss: 0 };
    expect(labelMove({ ply: plyOf(re, 'd8d5'), before: L('d8d5', 0, null, second), after: L('b1c3', 0), prev }).label).toBe('best');
    // Getting out of check.
    const chk = fenAfter('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+');
    expect(labelMove({ ply: plyOf(chk, 'f7e6'), before: L('f7e6', 0, null, second), after: L('b1c3', 0) }).label).toBe('best');
    // Taking a free queen.
    const free = 'rnb1kbnr/pppp1ppp/8/4q3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1';
    expect(labelMove({ ply: plyOf(free, 'f3e5'), before: L('f3e5', 800, null, second), after: L('d7d6', -800) }).label).toBe('best');
  });
});

// ------------------------------------------------------------------ reading the game

describe('reading a saved game', () => {
  it('replays a game from a set-up position (the starter game)', () => {
    const c = new Chess(STARTER_FEN);
    const first = c.moves({ verbose: true })[0];
    c.move(first.san);
    c.move(c.moves()[0]);
    const g = parseGame(c.pgn());
    expect(g.startFen).toBe(STARTER_FEN);
    expect(g.plies).toHaveLength(2);
    expect(g.plies[0].fenBefore).toBe(STARTER_FEN);
    expect(g.plies[0].legalCount).toBe(new Chess(STARTER_FEN).moves().length);
    expect(g.plies[1].fenBefore).toBe(g.plies[0].fenAfter);
  });

  it('chains every position of a normal game', () => {
    const c = new Chess();
    c.loadPgn(LEGAL_MATE);
    const g = parseGame(c.pgn());
    expect(g.startFen).toBe(START_FEN);
    expect(g.plies).toHaveLength(13);
    g.plies.forEach((p, i) => {
      if (i) expect(p.fenBefore).toBe(g.plies[i - 1].fenAfter);
      expect(new Chess(p.fenBefore).move(p.san).after).toBe(p.fenAfter);
    });
    expect(g.plies[12].san).toBe('Nd5#');
  });
});

// ------------------------------------------------------------------ Remy's explanations

describe("Remy's explanations", () => {
  it('spots a fork (Fried Liver: a3 allows Nxc2+)', () => {
    const fen = fenAfter('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Ncb4');
    const ply = plyOf(fen, 'a2a3');
    const afterFork = fenAfter('Nxc2+', ply.fenAfter);
    expect(forkTargets(afterFork, 'c2').sort()).toEqual(['k', 'r']);
    const e = explainReply(ply, L('b4c2', 200), pip)!;
    expect(e.theme).toBe('fork');
    expect(e.text).toBe('This allows Nxc2+, a fork: it attacks your king and rook at once.');
  });

  it('spots an allowed checkmate', () => {
    const ply = plyOf(fenAfter('1. e4 e5 2. Bc4 Nc6 3. Qh5'), 'g8f6');
    const e = explainReply(ply, L('h5f7', null, 1), namesFor('b', 'Pip'))!;
    expect(e).toEqual({ theme: 'allowed-mate', text: 'This lets Pip checkmate with Qxf7#.' });
    expect(explainReply(ply, L('h5f7', null, 3), namesFor('b', 'Pip'))!.text).toBe('This lets Pip force checkmate in 3 moves, starting with Qxf7#.');
  });

  it('says whether a lost piece was unprotected or just not protected enough', () => {
    // 7.Bxf7+? Kxf7: nothing can take back on f7.
    const fen = fenAfter('1. e4 e5 2. Qh5 Nc6 3. Bc4 g6 4. Qf3 Nf6 5. Ne2 Nd4 6. Nxd4 exd4');
    const e = explainReply(plyOf(fen, 'c4f7'), L('e8f7', 300), pip)!;
    expect(e.theme).toBe('hung-piece');
    expect(e.text).toBe('This leaves your bishop on f7 unprotected, so Pip can just take it with Kxf7.');
    // A knight on d5 attacked by a pawn, defended once: still lost.
    const d = '4k3/8/4p3/3N4/8/8/8/3RK3 w - - 0 1';
    const ply = plyOf(d, 'e1e2');
    const e2 = explainReply(ply, L('e6d5', 300), pip)!;
    expect(e2.text).toBe('This leaves your knight on d5 without enough protection: Pip can win it with exd5.');
  });

  it('explains the better move: mate, a free piece, a rescue', () => {
    const scholar = fenAfter(SCHOLAR);
    expect(explainBest(plyOf(scholar, 'g1f3'), L('h5f7', null, 1), pip)).toEqual({ theme: 'missed-mate', text: 'Qxf7# was checkmate!' });
    const free = 'rnb1kbnr/pppp1ppp/8/4q3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1';
    expect(explainBest(plyOf(free, 'a2a3'), L('f3e5', 900), pip)).toEqual({ theme: 'missed-win', text: "Nxe5 takes Pip's queen on e5 for free." });
    const attacked = 'rnbqkbnr/ppp2ppp/8/3pp3/4N3/8/PPPP1PPP/R1BQKBNR w KQkq - 0 1';
    expect(explainBest(plyOf(attacked, 'a2a3'), L('e4g3', 0), pip)!.text).toBe('Ng3 moves your knight out of danger.');
  });

  it("talks about the bot's moves from your side of the board", () => {
    // Pip (Black) misses that Qh5 hangs: the text must say "your queen", never "you's queen".
    const fen = fenAfter('1. e4 g6 2. Bc4 f5 3. Qh5 c6 4. exf5');
    const ply = plyOf(fen, 'a7a6');
    expect(explainBest(ply, L('g6h5', 600), pip)).toEqual({ theme: 'missed-win', text: 'gxh5 takes your queen on h5 for free.' });
    expect(explainReply(ply, L('f5g6', 300), pip)!.text).toMatch(/^Your strongest answer is fxg6\.$|^This lets you /);
    expect(explainBest(ply, L('g6h5', 600), namesFor(null, 'Pip'))!.text).toBe("gxh5 takes White's queen on h5 for free.");
  });

  it('notices a stalemate', () => {
    const ply = plyOf('k7/8/1K6/8/8/8/8/2Q5 w - - 0 1', 'c1c7');
    expect(new Chess(ply.fenAfter).isStalemate()).toBe(true);
    expect(explainReply(ply, L('', 0), pip)!.text).toBe('This is stalemate, so the game ends in a draw.');
  });
});

// ------------------------------------------------------------------ saving

describe('saving reviews', () => {
  it('keeps the latest full reviews (trimmed), the summary on the game, and clears them on reset', () => {
    const mem = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, String(v)),
      removeItem: (k: string) => void mem.delete(k),
    });
    try {
      const long = { ...L('e2e4', 20), pv: Array.from({ length: 20 }, () => 'e2e4') };
      const fake: GameReview = { depth: 12, moves: [], whiteWins: [50], accuracy: { w: 91.2, b: 64 }, counts: { w: { best: 1 }, b: {} }, lines: [long] };
      for (let i = 0; i < KEEP_REVIEWS + 5; i++) saveReview(`g${i}`, fake);
      expect(loadReview(`g${KEEP_REVIEWS + 4}`)?.lines[0].pv).toHaveLength(8);
      expect(loadReview('g0')).toBeNull();
      expect(JSON.parse(mem.get('movementor.reviews.v1')!)).toHaveLength(KEEP_REVIEWS);

      const { id } = recordGame({ mode: 'friend', userColor: 'w', result: { winner: 'w', reason: 'resign' }, pgn: '1. e4 e5 1-0', takebacks: 2 });
      setGameReview(id, { accuracy: fake.accuracy, counts: fake.counts });
      expect(getProgress().games[0]).toMatchObject({ id, takebacks: 2, review: { accuracy: { w: 91.2, b: 64 } } });

      resetProgress();
      expect(loadReview(`g${KEEP_REVIEWS + 4}`)).toBeNull();
      expect(getProgress().games).toHaveLength(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// ------------------------------------------------------------------ with Stockfish

function nodeTransport(): Transport {
  let eng: ReturnType<typeof createEngine> | null = null;
  const pending: string[] = [];
  return {
    send: (cmd) => (eng ? eng.processCommand(cmd) : pending.push(cmd)),
    listen: (onLine) => {
      eng = createEngine('lite-single', (line) => onLine(String(line)));
      for (const c of pending.splice(0)) eng.processCommand(c);
    },
    terminate: () => eng?.terminate(),
  };
}

const sf = new Stockfish(nodeTransport());
afterAll(() => sf.terminate());

const game = (pgn: string) => {
  const c = new Chess();
  c.loadPgn(pgn);
  return parseGame(c.pgn());
};

describe('engine for Game Review', () => {
  it('a synchronous engine answer does not leave the watchdog running (the bug that killed long reviews)', async () => {
    vi.useFakeTimers();
    try {
      let onLine: (l: string) => void = () => {};
      const t: Transport = {
        send: (cmd) => {
          if (cmd === 'isready') onLine('readyok');
          if (cmd.startsWith('go')) {
            onLine('info depth 5 score cp 20 pv e2e4 e7e5');
            onLine('bestmove e2e4');
          }
        },
        listen: (l) => (onLine = l),
        terminate: () => {},
      };
      const fake = new Stockfish(t);
      for (let i = 0; i < 3; i++) expect((await fake.analyse(START_FEN, 5, 100)).best).toBe('e2e4');
      vi.advanceTimersByTime(60000);
      expect(fake.usingFallback).toBe(false);
      expect((await fake.analyse(START_FEN, 5, 100)).source).toBe('stockfish');
    } finally {
      vi.useRealTimers();
    }
  });

  it('finds a second-best move on request', async () => {
    const line = await sf.analyse(START_FEN, 10, 1500, { multipv: 2 });
    const legal = new Chess().moves({ verbose: true }).map((m) => m.lan);
    expect(line.second).toBeDefined();
    expect(legal).toContain(line.best);
    expect(legal).toContain(line.second!.best);
    expect(line.second!.best).not.toBe(line.best);
    // One-move positions have no second line.
    expect((await sf.analyse('7k/8/6K1/8/8/8/8/R7 b - - 0 1', 8, 1000, { multipv: 2 })).second).toBeUndefined();
    // And plain analysis still works after MultiPV was switched on.
    expect((await sf.analyse(START_FEN, 8)).second).toBeUndefined();
  });

  it('cancels queued work when the review page closes, and keeps working', async () => {
    const ac = new AbortController();
    const fens = [START_FEN, fenAfter('e4'), fenAfter('e4 e5'), fenAfter('e4 e5 Nf3')];
    const jobs = fens.map((f) => sf.analyse(f, 18, 3000, { signal: ac.signal }).then(() => 'done', (e: Error) => e.name));
    ac.abort();
    expect(await Promise.all(jobs)).toEqual(['AbortError', 'AbortError', 'AbortError', 'AbortError']);
    await expect(sf.analyse(START_FEN, 8, 1000, { signal: ac.signal })).rejects.toThrow(abortError().message);
    const after = await sf.analyse(fenAfter('e4 e5'), 10);
    expect(after.source).toBe('stockfish');
    expect(sf.usingFallback).toBe(false);
  });

  it("reviews Légal's mate: brilliant sacrifice, Black's blunder, mate is Best", async () => {
    const g = game(LEGAL_MATE);
    const r = await analyseGame(g, sf, { depth: 12 });
    const label = (san: string) => r.moves[g.plies.findIndex((p) => p.san === san)].label;
    expect(label('Nxe5')).toBe('brilliant');
    expect(label('Bxd1')).toBe('blunder');
    expect(label('Ke7')).toBe('forced');
    expect(label('Nd5#')).toBe('best');
    expect(r.accuracy.w!).toBeGreaterThan(r.accuracy.b!);
    expect(r.whiteWins).toHaveLength(14);
    // Every engine move is legal in its position.
    r.lines.forEach((l, i) => {
      const fen = i === 0 ? g.startFen : g.plies[i - 1].fenAfter;
      if (l.best) expect(new Chess(fen).moves({ verbose: true }).map((m) => m.lan)).toContain(l.best);
      else expect(new Chess(fen).isGameOver()).toBe(true);
    });
    // Black's walkthrough leads with the blunder and names the mate it allowed.
    const moments = pickKeyMoments(g, r, 'b', namesFor('b', 'Pip'));
    const bx = moments.find((m) => g.plies[m.index].san === 'Bxd1')!;
    expect(bx.theme).toBe('allowed-mate');
    expect(bx.text).toMatch(/^Bxd1 is a blunder: your position went from \w[\w ]* to losing\. This lets Pip force checkmate in \d moves?, starting with Bxf7\+\.$/);
    // White's walkthrough of a clean game shows the good moves.
    const good = pickKeyMoments(g, r, 'w', pip);
    expect(good.every((m) => m.kind === 'good')).toBe(true);
    expect(good.map((m) => g.plies[m.index].san)).toContain('Nxe5');
    expect(lessonFromGame(g, r, 'w', { otherName: 'Pip', stalemate: false }).text).toMatch(/^A clean game/);
  });

  it('walks through a lost game: 3-5 moments in order, and the lesson behind them', async () => {
    const g = game(FRIED_LIVER);
    const r = await analyseGame(g, sf, { depth: 12 });
    const names = namesFor('b', 'Pip');
    const moments = pickKeyMoments(g, r, 'b', names);
    expect(moments.length).toBeGreaterThanOrEqual(1);
    expect(moments.length).toBeLessThanOrEqual(5);
    expect(moments.map((m) => m.index)).toEqual([...moments.map((m) => m.index)].sort((a, b) => a - b));
    for (const m of moments) {
      expect(g.plies[m.index].color).toBe('b');
      if (m.kind === 'error') expect(m.text.startsWith(g.plies[m.index].san)).toBe(true);
    }
    expect(moments.filter((m) => m.kind === 'good').length).toBeLessThanOrEqual(1);
    // White's 9.a3 walks into the knight fork.
    const w = pickKeyMoments(g, r, 'w', pip);
    const a3 = w.find((m) => g.plies[m.index].san === 'a3');
    expect(a3?.theme).toBe('fork');
    expect(lessonFromGame(g, r, 'w', { otherName: 'Pip', stalemate: false }).lessonId).toBe('knight');
  });

  it('a lost game without one clear theme points to the biggest slip, to retry it', async () => {
    // Blackburne Shilling: 5.Nxf7? grabs a rook and loses. Once lost, 7.Be2 walking into mate costs nothing more.
    const g = game(`${BLACKBURNE} 6. Rf1 Qxe4+ 7. Be2 Nf3#`);
    const r = await analyseGame(g, sf, { depth: 12 });
    const nxf7 = g.plies.findIndex((p) => p.san === 'Nxf7');
    expect(r.moves[nxf7].label).toBe('blunder');
    const lesson = lessonFromGame(g, r, 'w', { otherName: 'Pip', stalemate: false });
    expect(lesson.retryIndex).toBe(nxf7);
    expect(lesson.text).toMatch(/^Your biggest slip was Nxf7\./);
    expect(r.moves[r.moves.length - 1].label).toBe('best');
  });
});
