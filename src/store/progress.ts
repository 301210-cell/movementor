// Saved progress: rating, bot results, games and settings. Stored on this device first (it works
// offline); after GitHub sign-in, src/sync copies it to the online database and merges devices.
import { useSyncExternalStore } from 'react';
import type { Color, GameResult } from '../chess/game';
import { BOTS, type Bot } from '../bots/roster';
import { updateRating, type Rating } from './glicko2';
import { clearReviews } from '../review/store';
import { PUZZLE_START, ratePuzzle, type RushMode } from '../puzzles/logic';
import { answer, madeAgain, makeCard, sameMistake, trimCards, type MistakeCard, type NewCard } from '../weak/memory';
import { LEAK_INFO, fixedThemes, isTag, tagsOfPuzzle, type LeakKey, type SkillEvent } from '../weak/skills';
import type { GameHabits } from '../weak/habits';
import { XP, dayKey, emptyDay, levelOf, planDone, settleFreezes, totalXp, type DayLog, type DayPlan } from '../habit/habit';
import { newBadges } from '../habit/badges';

export interface Settings {
  sound: boolean;
  showDests: boolean;
  coordinates: boolean;
  animation: boolean;
  autoFlip: boolean;
  /** Remy reads his lines aloud (device speech). */
  coachVoice: boolean;
  /** Speech speed, 0.7-1.4. */
  voiceRate: number;
  /** Chosen device voice (its voiceURI); '' picks the best one automatically. */
  voiceName: string;
  /** Voice tone (speech pitch), see VOICE_TONES. */
  voicePitch: number;
  /** Coach help in bot games: 'auto' follows your rating (App Map section 7), or a fixed level 0-4. */
  helpLevel: 'auto' | 0 | 1 | 2 | 3 | 4;
  /** Game Review arrows: Remy's threat arrows, the engine's best move, both, or none. */
  reviewArrows: 'coach' | 'best' | 'both' | 'off';
  /** Daily reminder (App Map section 14). */
  remindOn: boolean;
  /** Reminder time, HH:MM local. */
  remindAt: string;
  /** Evening warning when the streak is about to end. */
  streakWarn: boolean;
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
  /** Milliseconds taken over each move, by ply (null for moves not timed). */
  times?: (number | null)[];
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

/** The weak-spot engine (App Map section 9). */
export interface WeakState {
  cards: MistakeCard[];
  /** Skill Map results, oldest first. */
  events: SkillEvent[];
  /** Habit checks, one per reviewed game, newest first. */
  habits: GameHabits[];
  /** Games already fed to the weak-spot engine. */
  processed: string[];
  /** Blunder Guard takebacks already turned into cards (mistake record ids). */
  guardDone: string[];
  /** Mini-lessons: when Remy last suggested each one, and how often the leak happened since. */
  lessons: Record<string, { shown: number; since: number }>;
  /** The leak whose mini-lesson Remy suggests next (null: none). */
  pendingLesson: LeakKey | null;
  /** Themes beaten in Mistake Memory, with the date. */
  badges: Record<string, number>;
}

/** Something to show once: a badge, a new level, the finished plan. Kept on this device only. */
export type Notice = { kind: 'badge'; id: string } | { kind: 'level'; level: number } | { kind: 'plan' };

/** Streak, XP, badges and the daily plan (App Map sections 6 and 13). */
export interface HabitState {
  /** One record per local date. Kept in full: XP is their sum. */
  days: Record<string, DayLog>;
  /** Badges earned, with the time. */
  badges: Record<string, number>;
  /** Puzzles solved outside rated mode (for Puzzle Hunter). */
  solvedPractice: number;
  notices: Notice[];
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
  weak: WeakState;
  habit: HabitState;
  /** When settings last changed (sync keeps the newest settings). */
  settingsT?: number;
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
    voiceName: '',
    voicePitch: 1.05,
    helpLevel: 'auto',
    reviewArrows: 'both',
    remindOn: false,
    remindAt: '18:00',
    streakWarn: false,
  },
  lessons: {},
  onboarded: false,
  knowsRules: false,
  mistakes: [],
  puzzles: freshPuzzles(),
  weak: freshWeak(),
  habit: freshHabit(),
});

const freshHabit = (): HabitState => ({ days: {}, badges: {}, solvedPractice: 0, notices: [] });

const freshWeak = (): WeakState => ({ cards: [], events: [], habits: [], processed: [], guardDone: [], lessons: {}, pendingLesson: null, badges: {} });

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

/** Fills in anything an older saved copy does not have yet (also used for the online copy). */
export function withDefaults(p: Progress): Progress {
  const f = fresh();
  return {
    ...f,
    ...p,
    settings: { ...f.settings, ...p.settings },
    puzzles: { ...f.puzzles, ...p.puzzles },
    weak: { ...f.weak, ...p.weak },
    habit: { ...f.habit, ...p.habit },
  };
}

function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    return withDefaults(JSON.parse(raw) as Progress);
  } catch {
    return fresh();
  }
}

let state: Progress = typeof localStorage === 'undefined' ? fresh() : load();
const listeners = new Set<() => void>();
const changeHooks = new Set<(p: Progress) => void>();

/** Runs after every saved change (the sync layer uses it to upload). Returns an unsubscribe. */
export function onProgressChange(fn: (p: Progress) => void) {
  changeHooks.add(fn);
  return () => void changeHooks.delete(fn);
}

function commit(next: Progress, quiet = false) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: keep in memory */
  }
  listeners.forEach((l) => l());
  if (!quiet) changeHooks.forEach((h) => h(state));
}

/** Replaces the saved progress with a merged copy from the sync layer (no upload echo). */
export function replaceProgress(next: Progress) {
  commit(next, true);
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
  commit({ ...state, settings: { ...state.settings, [key]: value }, settingsT: Date.now() });
}

export function resetProgress() {
  clearReviews();
  commit(fresh());
}

export function finishOnboarding(knowsRules: boolean, coachVoice: boolean) {
  commit({ ...state, onboarded: true, knowsRules, settings: { ...state.settings, coachVoice } });
}

/** A lesson was finished (first time or a replay): it counts for today's plan and gives XP. */
export function completeLesson(id: string, mini = false) {
  const first = !state.lessons[id];
  const lessons = first ? { ...state.lessons, [id]: { date: new Date().toISOString() } } : state.lessons;
  commit(act({ ...state, lessons }, { lessons: 1 }, mini ? XP.mini : first ? XP.lesson : XP.lessonAgain));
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
  const won = game.result.winner === game.userColor;
  commit(game.mode === 'friend' ? act(next, {}, XP.friendGame) : act(next, { games: 1 }, XP.game + (won ? XP.gameWin : 0)));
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

/** Puzzle results count on the Skill Map too. */
function withPuzzleEvents(weak: WeakState, themes: readonly string[], ok: boolean): WeakState {
  const tags = tagsOfPuzzle(themes);
  if (!tags.length) return weak;
  const t = Date.now();
  return { ...weak, events: [...weak.events, ...tags.map((theme) => ({ t, theme, ok, src: 'puzzle' as const }))].slice(-EVENTS_KEEP) };
}

/** A rated puzzle's first result. Returns the puzzle rating before and after. */
export function recordRatedPuzzle(puzzle: { id: string; rating: number; themes: readonly string[] }, solved: boolean) {
  const pz = state.puzzles;
  const before = pz.rating.r;
  const rating = ratePuzzle(pz.rating, puzzle.rating, solved);
  const next = puzzleSeen(pz, puzzle.id, solved, puzzle.themes);
  commit(act({
    ...state,
    weak: withPuzzleEvents(state.weak, puzzle.themes, solved),
    puzzles: {
      ...next,
      rating,
      history: [...pz.history, { t: new Date().toISOString(), r: Math.round(rating.r) }].slice(-1000),
      solved: pz.solved + (solved ? 1 : 0),
      failed: pz.failed + (solved ? 0 : 1),
    },
  }, { puzzles: 1 }, solved ? XP.puzzleSolved : XP.puzzleFailed));
  return { before, after: rating.r };
}

/** A puzzle finished outside rated mode (Daily, Rush, Custom): no rating change. */
export function recordPracticePuzzle(puzzle: { id: string; themes: readonly string[] }, solved: boolean) {
  const next = { ...state, weak: withPuzzleEvents(state.weak, puzzle.themes, solved), puzzles: puzzleSeen(state.puzzles, puzzle.id, solved, puzzle.themes) };
  commit(act(next, { puzzles: 1 }, solved ? XP.puzzleSolved : XP.puzzleFailed, solved ? 1 : 0));
}

/** Fixes today's Daily Puzzle so it stays the same all day. */
export function setDailyPuzzle(date: string, id: string, rating: number, hearts: number) {
  const daily = Object.fromEntries(Object.entries(state.puzzles.daily).sort(([a], [b]) => b.localeCompare(a)).slice(0, 59));
  commit({ ...state, puzzles: { ...state.puzzles, daily: { ...daily, [date]: { id, rating, hearts } } } });
}

export function updateDaily(date: string, patch: { result?: 'solved' | 'failed'; hearts?: number }) {
  const d = state.puzzles.daily[date];
  if (!d) return;
  const next = { ...state, puzzles: { ...state.puzzles, daily: { ...state.puzzles.daily, [date]: { ...d, ...patch } } } };
  // The Daily Puzzle's bonus XP, once (the puzzle itself counts through recordPracticePuzzle).
  commit(patch.result === 'solved' && !d.result ? act(next, {}, XP.dailySolved) : next);
}

/** Records a Puzzle Rush score; returns true for a new best. */
export function recordRush(mode: RushMode, score: number): boolean {
  const rush = state.puzzles.rush;
  const best = score > (rush.best[mode] ?? 0);
  commit({ ...state, puzzles: { ...state.puzzles, rush: { runs: rush.runs + 1, best: { ...rush.best, [mode]: best ? score : rush.best[mode] } } } });
  return best;
}

// ---------------------------------------------------------------- weak spots (Phase 5)

const EVENTS_KEEP = 3000;
const CARDS_KEEP = 300;
const HABITS_KEEP = 60;
const PROCESSED_KEEP = 400;
/** Remy suggests a mini-lesson again after the leak happens this many more times. */
export const LESSON_AGAIN = 3;

/** The leaks in this batch, for mini-lesson suggestions. */
function leakHits(cards: NewCard[], habits: GameHabits[]): LeakKey[] {
  const out: LeakKey[] = [];
  for (const c of cards) if (c.theme) out.push(c.theme);
  for (const h of habits) {
    if (h.queenEarly) out.push('queenEarly');
    if (h.pieceTwice > 0) out.push('pieceTwice');
    if (h.lateCastle) out.push('lateCastle');
    if (h.tooManyPawns) out.push('tooManyPawns');
    if (h.fastErrors > 0) out.push('fastErrors');
    if (h.conversionLost) out.push('conversionLost');
    if (h.stalemateWhileWinning) out.push('stalemateWhileWinning');
  }
  return out;
}

/**
 * Adds a reviewed game's results (or a Blunder Guard card with `gameId` null). A repeat of a
 * mistake already on a card starts that card over instead of making a second one.
 */
export function addWeakResults(r: { gameId: string | null; guardIds?: string[]; cards: NewCard[]; events: SkillEvent[]; habits?: GameHabits }) {
  const w = state.weak;
  if (r.gameId && w.processed.includes(r.gameId)) return;
  let cards = [...w.cards];
  for (const nc of r.cards) {
    const i = cards.findIndex((c) => sameMistake(c, nc));
    if (i >= 0) cards[i] = madeAgain(cards[i], nc.created);
    else cards.push(makeCard(nc, newId()));
  }
  cards = trimCards(cards, CARDS_KEEP);
  const habits = r.habits ? [r.habits, ...w.habits.filter((h) => h.gameId !== r.habits!.gameId)].slice(0, HABITS_KEEP) : w.habits;
  // Mini-lessons: the first time a leak shows up, and again once it keeps happening.
  const lessons = { ...w.lessons };
  let pendingLesson = w.pendingLesson;
  for (const key of leakHits(r.cards, r.habits ? [r.habits] : [])) {
    if (!LEAK_INFO[key].lesson) continue;
    const l = lessons[key];
    if (!l) {
      lessons[key] = { shown: 0, since: 1 };
      pendingLesson ??= key;
    } else {
      lessons[key] = { ...l, since: l.since + 1 };
      if (l.since + 1 >= LESSON_AGAIN) pendingLesson ??= key;
    }
  }
  commit({
    ...state,
    weak: {
      ...w,
      cards,
      habits,
      lessons,
      pendingLesson,
      events: [...w.events, ...r.events].sort((a, b) => a.t - b.t).slice(-EVENTS_KEEP),
      processed: r.gameId ? [r.gameId, ...w.processed].slice(0, PROCESSED_KEEP) : w.processed,
      guardDone: r.guardIds ? [...r.guardIds, ...w.guardDone].slice(0, 500) : w.guardDone,
    },
  });
}

/** Marks a game as done without results (too short, or no review possible). */
export function skipWeakGame(gameId: string) {
  if (state.weak.processed.includes(gameId)) return;
  commit({ ...state, weak: { ...state.weak, processed: [gameId, ...state.weak.processed].slice(0, PROCESSED_KEEP) } });
}

export function skipGuardRecords(ids: string[]) {
  commit({ ...state, weak: { ...state.weak, guardDone: [...ids, ...state.weak.guardDone].slice(0, 500) } });
}

/**
 * A Mistake Memory answer. Only an answer to a due card moves its schedule; any answer counts on
 * the Skill Map. Returns the themes newly beaten (for a badge).
 */
export function answerCard(id: string, ok: boolean, due: boolean): string[] {
  const w = state.weak;
  const card = w.cards.find((c) => c.id === id);
  if (!card) return [];
  const now = Date.now();
  const cards = due ? w.cards.map((c) => (c.id === id ? answer(c, ok, now) : c)) : w.cards;
  const events = card.theme ? [...w.events, { t: now, theme: card.theme, ok, src: 'drill' as const }].slice(-EVENTS_KEEP) : w.events;
  const badges = { ...w.badges };
  const fresh: string[] = [];
  for (const t of fixedThemes(cards, events, now)) {
    if (!badges[t]) {
      badges[t] = now;
      fresh.push(t);
    }
  }
  commit(act({ ...state, weak: { ...w, cards, events, badges } }, due ? { cards: 1 } : {}, ok ? XP.cardRight : XP.cardWrong));
  return fresh;
}

/** Remy showed (or you finished) a leak's mini-lesson: the count starts again. */
export function lessonShown(key: string) {
  const w = state.weak;
  commit({ ...state, weak: { ...w, lessons: { ...w.lessons, [key]: { shown: Date.now(), since: 0 } }, pendingLesson: w.pendingLesson === key ? null : w.pendingLesson } });
}

export function removeCard(id: string) {
  commit({ ...state, weak: { ...state.weak, cards: state.weak.cards.filter((c) => c.id !== id) } });
}

export const isLeakKey = (k: string): k is LeakKey => k in LEAK_INFO;
export { isTag };

// ---------------------------------------------------------------- habits (Phase 6)

type Counts = Partial<Record<'ms' | 'puzzles' | 'cards' | 'lessons' | 'games' | 'reviews', number>>;

/**
 * Adds today's activity and XP, gives the plan-done bonus once, settles streak freezes, and saves
 * new levels and badges as notices. Every habit change goes through here.
 */
function act(next: Progress, counts: Counts, xp: number, solvedPractice = 0): Progress {
  const key = dayKey();
  const h = next.habit;
  let days = settleFreezes(h.days, key);
  const day: DayLog = { ...(days[key] ?? emptyDay()) };
  for (const [k, v] of Object.entries(counts) as [keyof Counts, number][]) day[k] += v;
  day.xp += xp;
  const notices = [...h.notices];
  if (day.plan && !day.planBonus && planDone(day)) {
    day.planBonus = true;
    day.xp += XP.planDone;
    notices.push({ kind: 'plan' });
  }
  const before = levelOf(totalXp(h.days)).level;
  days = { ...days, [key]: day };
  const after = levelOf(totalXp(days)).level;
  if (after > before) notices.push({ kind: 'level', level: after });
  let out: Progress = { ...next, habit: { ...h, days, notices, solvedPractice: h.solvedPractice + solvedPractice } };
  const earned = newBadges(out);
  if (earned.length) {
    const t = Date.now();
    out = {
      ...out,
      habit: {
        ...out.habit,
        badges: { ...out.habit.badges, ...Object.fromEntries(earned.map((id) => [id, t])) },
        notices: [...out.habit.notices, ...earned.map((id) => ({ kind: 'badge' as const, id }))].slice(-10),
      },
    };
  }
  return out;
}

/** Today's record (empty if nothing happened yet). */
export const todayLog = (p: Progress): DayLog => p.habit.days[dayKey()] ?? emptyDay();

/** Fixes today's plan the first time it is shown. */
export function setTodayPlan(plan: DayPlan) {
  const key = dayKey();
  if (state.habit.days[key]?.plan) return;
  const days = settleFreezes(state.habit.days, key);
  commit({ ...state, habit: { ...state.habit, days: { ...days, [key]: { ...(days[key] ?? emptyDay()), plan } } } });
}

/** Active training time from the activity timer. */
export function addTrainingMs(ms: number) {
  if (ms > 0) commit(act(state, { ms: Math.round(ms) }, 0));
}

const reviewedToday = new Set<string>();
/** A Game Review was looked at (counted once per game per day). */
export function noteReview(gameId: string) {
  const k = `${dayKey()}|${gameId}`;
  if (reviewedToday.has(k)) return;
  reviewedToday.add(k);
  commit(act(state, { reviews: 1 }, XP.review));
}

/** Streak freezes and new badges that depend only on the date (run at start-up). */
export function settleHabits() {
  const days = settleFreezes(state.habit.days, dayKey());
  const earned = newBadges(state);
  if (days === state.habit.days && !earned.length) return;
  commit(act({ ...state, habit: { ...state.habit, days } }, {}, 0));
}

/** Removes the oldest notice once it has been shown. */
export function takeNotice() {
  if (!state.habit.notices.length) return;
  commit({ ...state, habit: { ...state.habit, notices: state.habit.notices.slice(1) } }, true);
}
