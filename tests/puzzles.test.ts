// Phase 4: Puzzles. The rules (Lichess convention: the first move is the opponent's), the picker,
// the puzzle rating, and the shipped puzzle set itself: every puzzle replayed by chess.js, and a
// random sample re-checked by Stockfish 19.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import createEngine from 'stockfish';
import { Chess } from 'chess.js';
import { Stockfish, type Transport } from '../src/engine/stockfish';
import { bandName, findPuzzle, loadBand, loadIndex, pickPuzzle, seeded, setPuzzleSource, type Puzzle, type PuzzleIndex } from '../src/puzzles/data';
import {
  PUZZLE_FLOOR, PUZZLE_START, dailyTarget, judgePuzzleMove, playUci, ratePuzzle, rushTarget, solverColor, solverMoves, startPosition, targetSeconds, today,
} from '../src/puzzles/logic';
import { THEMES, mainTheme, shownThemes, themeName } from '../src/puzzles/themes';
import {
  getProgress, recordPracticePuzzle, recordRatedPuzzle, recordRush, resetProgress, setDailyPuzzle, updateDaily,
} from '../src/store/progress';

// Scholar's mate set-up: Black's waiting move ...a6 lets White play Qxf7#, the only mate.
const SCHOLAR: Puzzle = {
  id: 'test1',
  fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 4 4',
  moves: ['a7a6', 'h5f7'],
  rating: 600,
  themes: ['mate', 'mateIn1', 'oneMove', 'opening'],
};

// Légal's mate with three solver moves: Black's ...h6? allows Nxe5! Bxd1 Bxf7+ Ke7 Nd5#.
// Replayed below, so every move is legal and the last one is mate.
const TWO_STEP: Puzzle = {
  id: 'test2',
  fen: 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R b KQkq - 0 5',
  moves: ['h7h6', 'f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5'],
  rating: 1100,
  themes: ['mate', 'mateIn3', 'sacrifice', 'opening'],
};

describe('puzzle rules', () => {
  it('starts after the opponent move, with the other side to solve', () => {
    expect(solverColor(SCHOLAR)).toBe('w');
    expect(new Chess(startPosition(SCHOLAR)).turn()).toBe('w');
    expect(solverMoves(SCHOLAR)).toBe(1);
    expect(solverMoves(TWO_STEP)).toBe(3);
    expect(targetSeconds(TWO_STEP)).toBe(70);
  });

  it('accepts the solution, and any other checkmate', () => {
    const start = startPosition(SCHOLAR);
    expect(judgePuzzleMove(SCHOLAR, 1, start, 'h5f7')).toEqual({ kind: 'correct', solved: true });
    expect(judgePuzzleMove(SCHOLAR, 1, start, 'c4f7')).toEqual({ kind: 'wrong' });
    expect(judgePuzzleMove(SCHOLAR, 1, start, 'h5h8')).toEqual({ kind: 'illegal' });
    // A position with two mates in one: either is accepted.
    // Back rank: after ...b6 both Rd8# and Ra8# mate.
    const two: Puzzle = { id: 't', fen: '6k1/1p3ppp/8/8/8/8/5PPP/R2R2K1 b - - 0 1', moves: ['b7b6', 'd1d8'], rating: 500, themes: ['mateIn1'] };
    const s = startPosition(two);
    expect(judgePuzzleMove(two, 1, s, 'd1d8')).toEqual({ kind: 'correct', solved: true });
    expect(judgePuzzleMove(two, 1, s, 'a1a8')).toEqual({ kind: 'mate' });
  });

  it('walks a longer solution move by move', () => {
    const c = new Chess(TWO_STEP.fen);
    playUci(c, TWO_STEP.moves[0]);
    for (let ply = 1; ply < TWO_STEP.moves.length; ply += 2) {
      const v = judgePuzzleMove(TWO_STEP, ply, c.fen(), TWO_STEP.moves[ply]);
      expect(v).toEqual({ kind: 'correct', solved: ply === TWO_STEP.moves.length - 1 });
      playUci(c, TWO_STEP.moves[ply]);
      if (ply + 1 < TWO_STEP.moves.length) playUci(c, TWO_STEP.moves[ply + 1]);
    }
    expect(c.isCheckmate()).toBe(true);
  });

  it('rates puzzles with Glicko-2: a win against a harder puzzle gains more', () => {
    const easyWin = ratePuzzle(PUZZLE_START, 300, true).r - PUZZLE_START.r;
    const hardWin = ratePuzzle(PUZZLE_START, 700, true).r - PUZZLE_START.r;
    expect(easyWin).toBeGreaterThan(0);
    expect(hardWin).toBeGreaterThan(easyWin);
    expect(ratePuzzle(PUZZLE_START, 400, false).r).toBeLessThan(400);
    expect(ratePuzzle({ r: 110, rd: 200, vol: 0.06 }, 110, false).r).toBe(PUZZLE_FLOOR);
  });

  it('makes Rush harder with every puzzle and keeps the Daily Puzzle above your rating', () => {
    expect(rushTarget(0)).toBe(420);
    for (let i = 1; i < 60; i++) expect(rushTarget(i)).toBeGreaterThanOrEqual(rushTarget(i - 1));
    expect(rushTarget(1000)).toBe(2050);
    expect(dailyTarget(400)).toBe(550);
    expect(dailyTarget(100)).toBe(450);
    expect(dailyTarget(3000)).toBe(2000);
    expect(today(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('names themes and picks the one Remy explains', () => {
    expect(mainTheme(['short', 'fork', 'mateIn2'])).toBe('fork');
    expect(mainTheme(['short', 'mateIn2', 'backRankMate'])).toBe('backRankMate');
    expect(shownThemes(['short', 'fork', 'middlegame', 'crushing'])).toEqual(['fork']);
    expect(themeName('discoveredAttack')).toBe('Discovered attack');
    expect(themeName('someNewTheme')).toBe('Some New Theme');
    for (const t of Object.values(THEMES)) expect(t.say.length).toBeGreaterThan(5);
  });
});

describe('picking puzzles', () => {
  const mk = (id: string, rating: number, themes: number[]) => [id, SCHOLAR.fen, SCHOLAR.moves.join(' '), rating, themes];
  const index: PuzzleIndex = { source: 'test', built: '2026-12-09', band: 100, bands: { 400: 3, 500: 2 }, themes: ['fork', 'mateIn1'], themeCounts: { fork: 2, mateIn1: 3 } };
  const files: Record<string, unknown> = {
    'index.json': index,
    [bandName(400)]: [mk('a1', 410, [1]), mk('a2', 450, [0]), mk('a3', 490, [1])],
    [bandName(500)]: [mk('b1', 520, [0, 1]), mk('b2', 580, [1])],
  };
  beforeEach(() => setPuzzleSource(async (name) => files[name]));

  it('stays near the target and skips puzzles already seen', async () => {
    for (let i = 0; i < 20; i++) {
      const p = (await pickPuzzle({ target: 450, spread: 45 }))!;
      expect(Math.abs(p.rating - 450)).toBeLessThanOrEqual(45);
    }
    const p = await pickPuzzle({ target: 450, spread: 100, seen: new Set(['a1', 'a2', 'a3', 'b1']) });
    expect(p!.id).toBe('b2');
  });

  it('widens the search when nothing is close, and filters by theme and range', async () => {
    expect((await pickPuzzle({ target: 1500 }))!.rating).toBeGreaterThanOrEqual(410);
    for (let i = 0; i < 10; i++) expect((await pickPuzzle({ target: 500, themes: ['fork'] }))!.themes).toContain('fork');
    for (let i = 0; i < 10; i++) {
      const p = (await pickPuzzle({ target: 500, min: 500, max: 600 }))!;
      expect(p.rating).toBeGreaterThanOrEqual(500);
    }
    expect(await pickPuzzle({ target: 500, min: 700, max: 800 })).toBeNull();
  });

  it('gives the same Daily Puzzle all day (seeded), and finds puzzles by id', async () => {
    const a = await pickPuzzle({ target: 450, rng: seeded('2026-12-09') });
    const b = await pickPuzzle({ target: 450, rng: seeded('2026-12-09') });
    expect(a!.id).toBe(b!.id);
    expect((await findPuzzle('b2', 580))!.rating).toBe(580);
    expect(await findPuzzle('zzz')).toBeNull();
    expect((await loadBand(500))[0].themes).toEqual(['fork', 'mateIn1']);
  });
});

describe('puzzle progress', () => {
  beforeEach(() => resetProgress());

  it('updates the puzzle rating, counts and theme stats, separate from the game rating', () => {
    const game = getProgress().rating.r;
    const r = recordRatedPuzzle(SCHOLAR, true);
    expect(r.before).toBe(400);
    expect(r.after).toBeGreaterThan(400);
    const pz = getProgress().puzzles;
    expect(pz.solved).toBe(1);
    expect(pz.seen[0]).toBe('test1');
    expect(pz.themes.mateIn1).toEqual({ ok: 1, fail: 0 });
    expect(pz.history).toHaveLength(1);
    expect(getProgress().rating.r).toBe(game);
    recordRatedPuzzle(TWO_STEP, false);
    expect(getProgress().puzzles.failed).toBe(1);
    expect(getProgress().puzzles.failedIds).toEqual(['test2']);
    // Solved later in practice: off the "got wrong" list.
    recordPracticePuzzle(TWO_STEP, true);
    expect(getProgress().puzzles.failedIds).toEqual([]);
    expect(getProgress().puzzles.solved).toBe(1);
  });

  it('keeps the Daily Puzzle and Rush bests', () => {
    setDailyPuzzle('2026-12-09', 'test1', 600, 5);
    updateDaily('2026-12-09', { hearts: 3 });
    updateDaily('2026-12-09', { result: 'solved' });
    expect(getProgress().puzzles.daily['2026-12-09']).toEqual({ id: 'test1', rating: 600, hearts: 3, result: 'solved' });
    expect(recordRush('3', 12)).toBe(true);
    expect(recordRush('3', 9)).toBe(false);
    expect(getProgress().puzzles.rush).toEqual({ runs: 2, best: { '3': 12, '5': 0, survival: 0 } });
  });
});

// ---------------------------------------------------------------- the shipped set

const DIR = new URL('../public/puzzles/', import.meta.url);
const hasSet = existsSync(new URL('index.json', DIR));
const read = (name: string) => JSON.parse(readFileSync(new URL(name, DIR), 'utf8'));

describe.runIf(hasSet)('the shipped puzzle set', () => {
  beforeEach(() => setPuzzleSource(async (name) => read(name)));

  it('has about 50,000 puzzles from 400 to 2100, every move legal, ids unique', async () => {
    const idx = await loadIndex();
    const total = Object.values(idx.bands).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(45000);
    expect(total).toBeLessThanOrEqual(52000);
    const ids = new Set<string>();
    for (const band of Object.keys(idx.bands).map(Number)) {
      const list = await loadBand(band);
      expect(list.length).toBe(idx.bands[band]);
      for (const p of list) {
        expect(p.rating).toBeGreaterThanOrEqual(band - 20);
        expect(p.rating).toBeLessThan(band + idx.band + 50);
        expect(ids.has(p.id)).toBe(false);
        ids.add(p.id);
        expect(p.moves.length % 2).toBe(0);
        expect(p.themes.every(Boolean)).toBe(true);
        const c = new Chess(p.fen);
        for (const m of p.moves) playUci(c, m); // throws on an illegal move
      }
    }
    expect(ids.size).toBe(total);
  });

  it('every band offers the beginner themes', async () => {
    const idx = await loadIndex();
    for (const t of ['mateIn1', 'mateIn2', 'hangingPiece', 'fork', 'pin']) expect(idx.themeCounts[t]).toBeGreaterThan(500);
  });
});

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

describe.runIf(hasSet)('Stockfish re-check of a random sample', () => {
  // Started here, not when the file loads: the replay test above keeps the thread busy for a while,
  // and the engine's 15-second start-up timer would fire first and switch to the depth-2 fallback.
  let sf: Stockfish;
  beforeAll(() => {
    sf = new Stockfish(nodeTransport());
  });
  afterAll(() => sf.terminate());
  const check = async (fen: string) => {
    const line = await sf.analyse(fen, 12, 1500);
    expect(line.source, 'Stockfish itself must answer, not the fallback').toBe('stockfish');
    return line;
  };

  it('the solver moves of 40 random puzzles are the engine choice, as good, or mate', async () => {
    setPuzzleSource(async (name) => read(name));
    const idx = await loadIndex();
    const rng = seeded('stockfish-sample');
    const bands = Object.keys(idx.bands).map(Number);
    for (let k = 0; k < 40; k++) {
      const list = await loadBand(bands[Math.floor(rng() * bands.length)]);
      const p = list[Math.floor(rng() * list.length)];
      const c = new Chess(p.fen);
      playUci(c, p.moves[0]);
      for (let ply = 1; ply < p.moves.length; ply += 2) {
        const before = c.fen();
        playUci(c, p.moves[ply]);
        if (!c.isCheckmate()) {
          const best = await check(before);
          if (best.best !== p.moves[ply]) {
            const after = await check(c.fen());
            const mateNow = best.mate !== null && best.mate > 0;
            if (mateNow) expect(after.mate, `${p.id} ply ${ply}`).not.toBeNull();
            else expect(-(after.cp ?? 0), `${p.id} ply ${ply}`).toBeGreaterThanOrEqual((best.cp ?? 0) - 120);
          }
        }
        if (ply + 1 < p.moves.length) playUci(c, p.moves[ply + 1]);
      }
    }
  });
});
