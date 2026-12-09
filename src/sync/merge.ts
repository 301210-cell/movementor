// Merges two copies of saved progress (this device and the online copy). Nothing is lost:
// lists are joined by id, counts take the larger value, and where only one value can win
// (ratings, settings) the most recent one does. Merging the same copies twice gives the same result.
import type { Progress, PuzzleProgress, SavedGame, WeakState, HabitState, BotRecord } from '../store/progress';
import type { MistakeCard } from '../weak/memory';
import { mergeDay } from '../habit/habit';

function unionBy<T>(a: T[], b: T[], key: (x: T) => string, pick: (x: T, y: T) => T = (x) => x): T[] {
  const map = new Map<string, T>();
  for (const x of a) map.set(key(x), x);
  for (const y of b) {
    const k = key(y);
    const x = map.get(k);
    map.set(k, x === undefined ? y : pick(x, y));
  }
  return [...map.values()];
}

const unionIds = (a: string[], b: string[], keep: number) => [...new Set([...a, ...b])].slice(0, keep);
const lastT = (h: { t: string }[]) => (h.length ? h[h.length - 1].t : '');

function maxRecord<T extends Record<string, number>>(a: T, b: T): T {
  const out = { ...a } as Record<string, number>;
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, v);
  return out as T;
}

function mergeBots(a: Record<string, BotRecord>, b: Record<string, BotRecord>) {
  const out: Record<string, BotRecord> = { ...a };
  for (const [id, r] of Object.entries(b)) {
    const x = out[id];
    out[id] = x ? { w: Math.max(x.w, r.w), l: Math.max(x.l, r.l), d: Math.max(x.d, r.d) } : r;
  }
  return out;
}

/** The card with more answers is the more recent one. */
const newerCard = (x: MistakeCard, y: MistakeCard) => (y.reviews.length > x.reviews.length || (y.reviews.length === x.reviews.length && y.last > x.last) ? y : x);

function mergePuzzles(a: PuzzleProgress, b: PuzzleProgress): PuzzleProgress {
  const newer = lastT(b.history) > lastT(a.history) ? b : a;
  const daily = { ...a.daily };
  for (const [d, v] of Object.entries(b.daily)) daily[d] = !daily[d] || (!daily[d].result && v.result) ? v : daily[d];
  const themes = { ...a.themes };
  for (const [t, v] of Object.entries(b.themes)) themes[t] = themes[t] ? { ok: Math.max(themes[t].ok, v.ok), fail: Math.max(themes[t].fail, v.fail) } : v;
  return {
    rating: newer.rating,
    history: unionBy(a.history, b.history, (h) => `${h.t}|${h.r}`).sort((x, y) => x.t.localeCompare(y.t)).slice(-1000),
    solved: Math.max(a.solved, b.solved),
    failed: Math.max(a.failed, b.failed),
    seen: unionIds(a.seen, b.seen, 4000),
    failedIds: unionIds(a.failedIds, b.failedIds, 500),
    daily,
    rush: { best: maxRecord(a.rush.best, b.rush.best), runs: Math.max(a.rush.runs, b.rush.runs) },
    themes,
  };
}

function mergeWeak(a: WeakState, b: WeakState): WeakState {
  const lessons = { ...a.lessons };
  for (const [k, v] of Object.entries(b.lessons)) lessons[k] = !lessons[k] || v.shown > lessons[k].shown ? v : lessons[k];
  const badges = { ...a.badges };
  for (const [k, v] of Object.entries(b.badges)) badges[k] = badges[k] ? Math.min(badges[k], v) : v;
  return {
    cards: unionBy(a.cards, b.cards, (c) => c.id, newerCard).sort((x, y) => y.created - x.created).slice(0, 300),
    events: unionBy(a.events, b.events, (e) => `${e.t}|${e.theme}|${e.src}|${e.ok ? 1 : 0}`).sort((x, y) => x.t - y.t).slice(-3000),
    habits: unionBy(a.habits, b.habits, (h) => h.gameId).sort((x, y) => y.t - x.t).slice(0, 60),
    processed: unionIds(a.processed, b.processed, 400),
    guardDone: unionIds(a.guardDone, b.guardDone, 500),
    lessons,
    pendingLesson: a.pendingLesson ?? b.pendingLesson,
    badges,
  };
}

function mergeHabit(a: HabitState, b: HabitState): HabitState {
  const days = { ...a.days };
  for (const [k, v] of Object.entries(b.days)) days[k] = mergeDay(days[k], v);
  const badges = { ...a.badges };
  for (const [k, v] of Object.entries(b.badges)) badges[k] = badges[k] ? Math.min(badges[k], v) : v;
  // Notices belong to this device: badges earned elsewhere are not announced again here.
  return { days, badges, solvedPractice: Math.max(a.solvedPractice, b.solvedPractice), notices: a.notices };
}

/** Merges `remote` into `local`. Device-only things (notices) stay as they are on this device. */
export function mergeProgress(local: Progress, remote: Progress): Progress {
  const newerRating = lastT(remote.ratingHistory) > lastT(local.ratingHistory) ? remote : local;
  const newerSettings = (remote.settingsT ?? 0) > (local.settingsT ?? 0) ? remote : local;
  const lessons = { ...remote.lessons, ...local.lessons };
  return {
    ...local,
    rating: newerRating.rating,
    ratingHistory: unionBy(local.ratingHistory, remote.ratingHistory, (h) => `${h.t}|${h.r}`).sort((x, y) => x.t.localeCompare(y.t)),
    bots: mergeBots(local.bots, remote.bots),
    games: unionBy<SavedGame>(local.games, remote.games, (g) => g.id, (x, y) => (y.review && !x.review ? y : x))
      .sort((x, y) => y.date.localeCompare(x.date))
      .slice(0, 200),
    settings: { ...local.settings, ...newerSettings.settings },
    settingsT: newerSettings.settingsT,
    lessons,
    onboarded: local.onboarded || remote.onboarded,
    knowsRules: local.knowsRules || remote.knowsRules,
    mistakes: unionBy(local.mistakes, remote.mistakes, (m) => m.id).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 500),
    puzzles: mergePuzzles(local.puzzles, remote.puzzles),
    weak: mergeWeak(local.weak, remote.weak),
    habit: mergeHabit(local.habit, remote.habit),
  };
}

/** The copy that goes online: device-only notices are left out. */
export const forUpload = (p: Progress): Progress => ({ ...p, habit: { ...p.habit, notices: [] } });
