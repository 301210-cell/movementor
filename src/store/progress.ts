// Saved progress: rating, bot results, games and settings. Stored on this device for now;
// Phase 6 syncs the same data to the online database after Google sign-in.
import { useSyncExternalStore } from 'react';
import type { Color, GameResult } from '../chess/game';
import { BOTS, type Bot } from '../bots/roster';
import { updateRating, type Rating } from './glicko2';
import { clearReviews } from '../review/store';
import { PUZZLE_START, ratePuzzle, type RushMode } from '../puzzles/logic';

export interface Settings {
  sound: boolean;
  showDests: boolean;
  coordinates: boolean;
  animation: boolean;
  autoFlip: boolean;
  /** Remy reads his lines aloud (device speech). */
  coachVoice: boolean;
  /** Speech speed, 0.7-1.3. */
  voiceRate: number;
  /** Coach help in bot games: 'auto' follows your rating (App Map section 7), or a fixed level 0-4. */
  helpLevel: 'auto' | 0 | 1 | 2 | 3 | 4;
  /** Game Review arrows: Remy's threat arrows, the engine's best move, both, or none. */
  reviewArrows: 'coach' | 'best' | 'both' | 'off';
}

/** A mistake the coach saw. Kept for the weak-spot engine (Phase 5). */
export interface MistakeRecord {
  id: string;
  date: string;
  /** Position before the move, mover to play. */
  fen: string;
  played: string;
  best: string;
  cls: 'mistake' | 'blunder';
  loss: number;
  botId?: string;
  /** Blunder Guard stopped it and offered a retry (it still counts). */
  guarded: boolean;
}

export interface SavedGame {
  id: string;
  date: string;
  /** practice = a game against a bot that does not change your rating (like the starter game). */
  mode: 'bot' | 'friend' | 'practice';
  botId?: string;
  userColor: Color;
  result: GameResult;
  pgn: string;
  ratingBefore?: number;
  ratingAfter?: number;
  /** Times Blunder Guard's "Try again" was used (those moves are not in the PGN). */
  takebacks?: number;
  /** Set once Game Review has run (the full review is kept in the review store). */
  review?: ReviewSummary;
}

export interface ReviewSummary {
  accuracy: { w: number | null; b: number | null };
  /** Number of each move label per side. */
  counts: { w: Partial<Record<string, number>>; b: Partial<Record<string, number>> };
}

/** Puzzle progress (App Map section 10). The puzzle rating is separate from the game rating. */
export interface PuzzleProgress {
  rating: Rating;
  history: { t: string; r: number }[];
  /** Rated puzzles solved and failed. */
  solved: number;
  failed: number;
  /** Recently seen puzzle ids (any mode), so puzzles do not repeat soon. */
  seen: string[];
  /** Puzzles failed in any mode, newest first ("only puzzles I failed" in Custom). */
  failedIds: string[];
  /** Daily Puzzle results by date (YYYY-MM-DD). */
  daily: Record<string, { id: string; rating: number; result?: 'solved' | 'failed'; hearts: number }>;
  rush: { best: Record<RushMode, number>; runs: number };
  /** Right and wrong per theme, for the weak-spot engine (Phase 5). */
  themes: Record<string, { ok: number; fail: number }>;
}

export interface BotRecord {
  w: number;
  l: number;
  d: number;
}

export interface Progress {
  version: 1;
  rating: Rating;
  ratingHistory: { t: string; r: number }[];
  bots: Record<string, BotRecord>;
  games: SavedGame[];
  settings: Settings;
  /** Finished lessons, by lesson id. */
  lessons: Record<string, { date: string }>;
  /** The first-launch welcome has been shown. */
  onboarded: boolean;
  /** Said "yes" to knowing how the pieces move: every lesson is open. */
  knowsRules: boolean;
  mistakes: MistakeRecord[];
  puzzles: PuzzleProgress;
}

const KEY = 'movementor.progress.v1';
// RD 200 (not Glicko's usual 350): a first loss to Pip costs about 110 points, not 230.
export const START_RATING: Rating = { r: 200, rd: 200, vol: 0.06 };
export const BOT_RD = 60;
/** No rating goes below this, as on Chess.com. */
export const RATING_FLOOR = 100;

const fresh = (): Progress => ({
  version: 1,
  rating: { ...START_RATING },
  ratingHistory: [],
  bots: {},
  games: [],
  settings: {
    sound: true,
    showDests: true,
    coordinates: true,
    animation: true,
    autoFlip: false,
    coachVoice: true,
    voiceRate: 1,
    helpLevel: 'auto',
    reviewArrows: 'both',
  },
  lessons: {},
  onboarded: false,
  knowsRules: false,
  mistakes: [],
  puzzles: freshPuzzles(),
});

const freshPuzzles = (): PuzzleProgress => ({
  rating: { ...PUZZLE_START },
  history: [],
  solved: 0,
  failed: 0,
  seen: [],
  failedIds: [],
  daily: {},
  rush: { best: { '3': 0, '5': 0, survival: 0 }, runs: 0 },
  themes: {},
});

function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const p = JSON.parse(raw) as Progress;
    const f = fresh();
    return { ...f, ...p, settings: { ...f.settings, ...p.settings }, puzzles: { ...f.puzzles, ...p.puzzles } };
  } catch {
    return fresh();
  }
}

let state: Progress = typeof localStorage === 'undefined' ? fresh() : load();
const listeners = new Set<() => void>();

function commit(next: Progress) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: keep in memory */
  }
  listeners.forEach((l) => l());
}

export function useProgress(): Progress {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export const getProgress = () => state;

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  commit({ ...state, settings: { ...state.settings, [key]: value } });
}

export function resetProgress() {
  clearReviews();
  commit(fresh());
}

export function finishOnboarding(knowsRules: boolean, coachVoice: boolean) {
  commit({ ...state, onboarded: true, knowsRules, settings: { ...state.settings, coachVoice } });
}

export function completeLesson(id: string) {
  if (state.lessons[id]) return;
  commit({ ...state, lessons: { ...state.lessons, [id]: { date: new Date().toISOString() } } });
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function logMistake(m: Omit<MistakeRecord, 'id' | 'date'>) {
  const rec: MistakeRecord = { ...m, id: newId(), date: new Date().toISOString() };
  commit({ ...state, mistakes: [rec, ...state.mistakes].slice(0, 500) });
}

export function botRecord(p: Progress, id: string): BotRecord {
  return p.bots[id] ?? { w: 0, l: 0, d: 0 };
}

/** A bot is unlocked when it is first, or the bot before it was beaten once or drawn twice. */
export function isUnlocked(p: Progress, bot: Bot): boolean {
  const i = BOTS.indexOf(bot);
  if (i <= 0) return true;
  const prev = botRecord(p, BOTS[i - 1].id);
  return prev.w >= 1 || prev.d >= 2;
}

export function isBeaten(p: Progress, bot: Bot): boolean {
  return botRecord(p, bot.id).w >= 1;
}

/** Records a finished game; returns its id, and the rating before and after (bot games only). */
export function recordGame(game: Omit<SavedGame, 'id' | 'date' | 'ratingBefore' | 'ratingAfter'>, bot?: Bot) {
  const next: Progress = { ...state, bots: { ...state.bots } };
  let ratingBefore: number | undefined;
  let ratingAfter: number | undefined;
  // Practice games (mode 'practice') only go into the game list.
  if (game.mode === 'bot' && bot) {
    const rec = { ...botRecord(state, bot.id) };
    const userWon = game.result.winner === game.userColor;
    const draw = game.result.winner === null;
    if (draw) rec.d++;
    else if (userWon) rec.w++;
    else rec.l++;
    next.bots[bot.id] = rec;
    ratingBefore = state.rating.r;
    const updated = updateRating(state.rating, [{ r: bot.rating, rd: BOT_RD, score: draw ? 0.5 : userWon ? 1 : 0 }]);
    next.rating = { ...updated, r: Math.max(RATING_FLOOR, updated.r) };
    ratingAfter = next.rating.r;
    next.ratingHistory = [...state.ratingHistory, { t: new Date().toISOString(), r: Math.round(ratingAfter) }];
  }
  const saved: SavedGame = {
    ...game,
    id: newId(),
    date: new Date().toISOString(),
    ratingBefore,
    ratingAfter,
  };
  next.games = [saved, ...state.games].slice(0, 200);
  commit(next);
  return { id: saved.id, ratingBefore, ratingAfter };
}

/** Stores a game's review summary (accuracy and label counts) for the Review list. */
export function setGameReview(id: string, review: ReviewSummary) {
  if (!state.games.some((g) => g.id === id)) return;
  commit({ ...state, games: state.games.map((g) => (g.id === id ? { ...g, review } : g)) });
}

/** The first unlocked bot the player has not beaten yet. */
export function nextBotToBeat(p: Progress): Bot | undefined {
  return BOTS.find((b) => b.brain && isUnlocked(p, b) && !isBeaten(p, b));
}

// ---------------------------------------------------------------- puzzles

const SEEN_KEEP = 4000;

function puzzleSeen(pz: PuzzleProgress, id: string, ok: boolean, themes: readonly string[]): PuzzleProgress {
  const stats = { ...pz.themes };
  for (const t of themes) {
    const s = stats[t] ?? { ok: 0, fail: 0 };
    stats[t] = ok ? { ...s, ok: s.ok + 1 } : { ...s, fail: s.fail + 1 };
  }
  return {
    ...pz,
    seen: [id, ...pz.seen.filter((x) => x !== id)].slice(0, SEEN_KEEP),
    failedIds: ok ? pz.failedIds.filter((x) => x !== id) : [id, ...pz.failedIds.filter((x) => x !== id)].slice(0, 500),
    themes: stats,
  };
}

/** A rated puzzle's first result. Returns the puzzle rating before and after. */
export function recordRatedPuzzle(puzzle: { id: string; rating: number; themes: readonly string[] }, solved: boolean) {
  const pz = state.puzzles;
  const before = pz.rating.r;
  const rating = ratePuzzle(pz.rating, puzzle.rating, solved);
  const next = puzzleSeen(pz, puzzle.id, solved, puzzle.themes);
  commit({
    ...state,
    puzzles: {
      ...next,
      rating,
      history: [...pz.history, { t: new Date().toISOString(), r: Math.round(rating.r) }].slice(-1000),
      solved: pz.solved + (solved ? 1 : 0),
      failed: pz.failed + (solved ? 0 : 1),
    },
  });
  return { before, after: rating.r };
}

/** A puzzle finished outside rated mode (Daily, Rush, Custom): no rating change. */
export function recordPracticePuzzle(puzzle: { id: string; themes: readonly string[] }, solved: boolean) {
  commit({ ...state, puzzles: puzzleSeen(state.puzzles, puzzle.id, solved, puzzle.themes) });
}

/** Fixes today's Daily Puzzle so it stays the same all day. */
export function setDailyPuzzle(date: string, id: string, rating: number, hearts: number) {
  const daily = Object.fromEntries(Object.entries(state.puzzles.daily).sort(([a], [b]) => b.localeCompare(a)).slice(0, 59));
  commit({ ...state, puzzles: { ...state.puzzles, daily: { ...daily, [date]: { id, rating, hearts } } } });
}

export function updateDaily(date: string, patch: { result?: 'solved' | 'failed'; hearts?: number }) {
  const d = state.puzzles.daily[date];
  if (!d) return;
  commit({ ...state, puzzles: { ...state.puzzles, daily: { ...state.puzzles.daily, [date]: { ...d, ...patch } } } });
}

/** Records a Puzzle Rush score; returns true for a new best. */
export function recordRush(mode: RushMode, score: number): boolean {
  const rush = state.puzzles.rush;
  const best = score > (rush.best[mode] ?? 0);
  commit({ ...state, puzzles: { ...state.puzzles, rush: { runs: rush.runs + 1, best: { ...rush.best, [mode]: best ? score : rush.best[mode] } } } });
  return best;
}
