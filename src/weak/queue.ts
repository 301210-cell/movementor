// Reviews finished games in the background, one position at a time, and feeds the results to the
// weak-spot engine. The Review screen shares the same job, so a game is never analysed twice.
// Work pauses while you play a game, so the coach gets the engine first.
import { Chess } from 'chess.js';
import type { Analyser, GameReview } from '../review/analysis';
import { REVIEW_DEPTH, buildReview, parseGame } from '../review/analysis';
import { loadReview, saveReview } from '../review/store';
import type { EngineLine } from '../engine/stockfish';
import { engine } from '../engine/stockfish';
import {
  addWeakResults, getProgress, setGameReview, skipGuardRecords, skipWeakGame, type SavedGame,
} from '../store/progress';
import { extractGame, guardCard } from './extract';

type Listener = (done: number, total: number) => void;

interface Job {
  promise: Promise<GameReview>;
  listeners: Set<Listener>;
  done: number;
  total: number;
}

const jobs = new Map<string, Job>();
let paused = false;
const resumers: (() => void)[] = [];
let analyser: () => Analyser = engine;

/** Tests swap in a fake engine. */
export function setWeakAnalyser(a: () => Analyser) {
  analyser = a;
}

/** Holds background work while a game is being played (the coach needs the engine). */
export function pauseWeakWork(on: boolean) {
  paused = on;
  if (!on) resumers.splice(0).forEach((r) => r());
}

const whilePaused = () => (paused ? new Promise<void>((r) => resumers.push(r)) : Promise.resolve());

/** Games the weak-spot engine reads: your bot and practice games with at least 4 of your moves. */
export const weakGame = (g: SavedGame) => g.mode !== 'friend' && g.pgn.length > 0;

/**
 * The full review of a game: from the store if it was done before, otherwise one shared job.
 * `onProgress` gets (positions done, total) while it runs.
 */
export function reviewFor(game: SavedGame, onProgress?: Listener): { promise: Promise<GameReview>; stop: () => void } {
  const saved = loadReview(game.id);
  if (saved) return { promise: Promise.resolve(saved), stop: () => {} };
  let job = jobs.get(game.id);
  if (!job) {
    const j: Job = { promise: Promise.resolve(null as never), listeners: new Set(), done: 0, total: 0 };
    j.promise = run(game, j).finally(() => jobs.delete(game.id));
    jobs.set(game.id, j);
    job = j;
  }
  if (onProgress) {
    job.listeners.add(onProgress);
    if (job.total) onProgress(job.done, job.total);
  }
  const j = job;
  return { promise: j.promise, stop: () => onProgress && j.listeners.delete(onProgress) };
}

async function run(game: SavedGame, job: Job): Promise<GameReview> {
  const parsed = parseGame(game.pgn);
  const n = parsed.plies.length;
  const depth = n > 80 ? REVIEW_DEPTH - 1 : REVIEW_DEPTH;
  const fens = [parsed.startFen, ...parsed.plies.map((p) => p.fenAfter)];
  job.total = fens.length;
  const eng = analyser();
  const lines: EngineLine[] = [];
  for (let i = 0; i < fens.length; i++) {
    // The Review screen is waiting on this job: only background-only jobs pause.
    if (!job.listeners.size) await whilePaused();
    lines.push(await eng.analyse(fens[i], depth, 1500, { multipv: 2 }));
    job.done = i + 1;
    job.listeners.forEach((l) => l(job.done, job.total));
  }
  const review = buildReview(parsed, lines, depth);
  saveReview(game.id, review);
  setGameReview(game.id, { accuracy: review.accuracy, counts: review.counts });
  feed(game, review);
  return review;
}

/** Feeds a reviewed game to the weak-spot engine (once). */
export function feed(game: SavedGame, review: GameReview) {
  if (!weakGame(game) || getProgress().weak.processed.includes(game.id)) return;
  const parsed = parseGame(game.pgn);
  const x = extractGame(game, parsed, review);
  addWeakResults({ gameId: game.id, cards: x.cards, events: x.events, habits: x.habits });
}

let running: Promise<void> | null = null;

/**
 * Works through games the weak-spot engine has not seen (newest first, at most `max` per call),
 * then Blunder Guard takebacks. Safe to call often: only one pass runs at a time.
 */
export function runWeakPass(max = 3): Promise<void> {
  running ??= (async () => {
    try {
      const p = getProgress();
      const todo = p.games.filter((g) => weakGame(g) && !p.weak.processed.includes(g.id)).slice(0, max);
      for (const g of todo) {
        if (parseGame(g.pgn).plies.filter((x) => x.color === g.userColor).length < 4) {
          skipWeakGame(g.id);
          continue;
        }
        try {
          const review = await reviewFor(g).promise;
          feed(g, review);
        } catch {
          skipWeakGame(g.id);
        }
      }
      await guardPass();
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Blunder Guard takebacks are not in the game record, so each needs its own two engine lines. */
async function guardPass() {
  const p = getProgress();
  const todo = p.mistakes.filter((m) => m.guarded && !p.weak.guardDone.includes(m.id)).slice(0, 10);
  const eng = analyser();
  for (const m of todo) {
    await whilePaused();
    try {
      const before = await eng.analyse(m.fen, REVIEW_DEPTH, 1500);
      const after = await eng.analyse(afterFen(m.fen, m.played), REVIEW_DEPTH, 1500);
      const card = before.source === 'stockfish' && after.source === 'stockfish' ? guardCard(m, before, after) : null;
      if (card) {
        const themes = [...new Set([...card.allowed, ...card.missed])];
        addWeakResults({ gameId: null, guardIds: [m.id], cards: [card], events: themes.map((theme) => ({ t: card.created, theme, ok: false, src: 'game' as const })) });
      } else skipGuardRecords([m.id]);
    } catch {
      skipGuardRecords([m.id]);
    }
  }
}

function afterFen(fen: string, san: string): string {
  const c = new Chess(fen);
  c.move(san);
  return c.fen();
}
