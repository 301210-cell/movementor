// Habits (App Map sections 6 and 13): XP and levels, the daily streak with one freeze a week,
// and the 30-minute daily plan. Everything here is pure, so it can be tested and merged
// between devices: each day is one record, and two copies of a day merge field by field.

/** What happened on one day (local date). */
export interface DayLog {
  xp: number;
  /** Active training time in milliseconds. */
  ms: number;
  puzzles: number;
  cards: number;
  lessons: number;
  /** Bot games finished (rated or practice). */
  games: number;
  /** Game Reviews looked at. */
  reviews: number;
  /** Today's plan, fixed the first time it is shown so it does not shift during the day. */
  plan?: DayPlan;
  /** The plan-done bonus was given. */
  planBonus?: boolean;
  /** A streak freeze covered this day. */
  frozen?: boolean;
}

export interface DayPlan {
  /** Mistake Memory positions to review (0: none due, the step is left out). */
  cards: number;
  /** The lesson to do: the next one, or a mini-lesson for an urgent weak spot (null: left out). */
  lesson: string | null;
  lessonTitle?: string;
  mini?: boolean;
  puzzles: number;
}

export const emptyDay = (): DayLog => ({ xp: 0, ms: 0, puzzles: 0, cards: 0, lessons: 0, games: 0, reviews: 0 });

// ---------------------------------------------------------------- dates

const z = (n: number) => String(n).padStart(2, '0');
/** Local date as YYYY-MM-DD. */
export function dayKey(d: Date | number = new Date()): string {
  const t = typeof d === 'number' ? new Date(d) : d;
  return `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`;
}
const parse = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon: no daylight-saving edge
};
export const addDays = (key: string, n: number) => {
  const d = parse(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
};
/** The Monday that starts the week of this day (streak freezes are one per week). */
export const weekOf = (key: string) => {
  const d = parse(key);
  return addDays(key, -((d.getDay() + 6) % 7));
};

// ---------------------------------------------------------------- XP and levels

export const XP = {
  lesson: 30,
  lessonAgain: 10,
  mini: 15,
  puzzleSolved: 8,
  puzzleFailed: 2,
  dailySolved: 10,
  game: 20,
  gameWin: 10,
  friendGame: 5,
  review: 10,
  cardRight: 6,
  cardWrong: 3,
  planDone: 50,
} as const;

/** XP needed to go from level n to n+1: 100, 150, 200, ... */
export const levelStep = (level: number) => 100 + 50 * (level - 1);
/** Total XP needed to reach a level. */
export const xpForLevel = (level: number) => 100 * (level - 1) + 25 * (level - 1) * (level - 2);

export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  return { level, into: xp - xpForLevel(level), need: levelStep(level) };
}

export const totalXp = (days: Record<string, DayLog>) => Object.values(days).reduce((s, d) => s + d.xp, 0);

// ---------------------------------------------------------------- the plan

export const PLAN_PUZZLES = 10;
export const STREAK_MINUTES = 15;

export type PlanStep = 'cards' | 'lesson' | 'puzzles' | 'game';

export function makePlan(dueCards: number, lesson: { id: string; title: string; mini: boolean } | null): DayPlan {
  return {
    cards: Math.min(6, dueCards),
    lesson: lesson?.id ?? null,
    lessonTitle: lesson?.title,
    mini: lesson?.mini || undefined,
    puzzles: PLAN_PUZZLES,
  };
}

/** The plan's steps in order, with progress. Steps with nothing to do are left out. */
export function planSteps(day: DayLog): { step: PlanStep; done: boolean; have: number; need: number }[] {
  const p = day.plan;
  if (!p) return [];
  const out: { step: PlanStep; done: boolean; have: number; need: number }[] = [];
  if (p.cards > 0) out.push({ step: 'cards', have: Math.min(day.cards, p.cards), need: p.cards, done: day.cards >= p.cards });
  if (p.lesson) out.push({ step: 'lesson', have: Math.min(day.lessons, 1), need: 1, done: day.lessons >= 1 });
  out.push({ step: 'puzzles', have: Math.min(day.puzzles, p.puzzles), need: p.puzzles, done: day.puzzles >= p.puzzles });
  const g = Math.min(day.games, 1) + Math.min(day.reviews, 1);
  out.push({ step: 'game', have: g, need: 2, done: g >= 2 });
  return out;
}

export const planDone = (day: DayLog) => !!day.plan && planSteps(day).every((s) => s.done);

/** A day keeps the streak going when today's plan is done or you trained 15+ minutes. */
export const dayCounts = (day: DayLog | undefined) => !!day && (planDone(day) || day.ms >= STREAK_MINUTES * 60000);

// ---------------------------------------------------------------- streak

/**
 * Covers missed days with streak freezes (one per week), but only when every missed day since the
 * last active day can be covered: a freeze is never spent on a streak that is already lost.
 * Returns the same object when nothing changes.
 */
export function settleFreezes(days: Record<string, DayLog>, today: string): Record<string, DayLog> {
  const active = Object.keys(days)
    .filter((k) => k < today && (dayCounts(days[k]) || days[k].frozen))
    .sort();
  const last = active[active.length - 1];
  if (!last) return days;
  const missed: string[] = [];
  for (let d = addDays(last, 1); d < today; d = addDays(d, 1)) missed.push(d);
  if (!missed.length) return days;
  const used = new Set(Object.keys(days).filter((k) => days[k].frozen).map(weekOf));
  for (const m of missed) {
    const w = weekOf(m);
    if (used.has(w)) return days;
    used.add(w);
  }
  const next = { ...days };
  for (const m of missed) next[m] = { ...(next[m] ?? emptyDay()), frozen: true };
  return next;
}

/** Days in a row that counted, ending today (or yesterday, while today is still open). Frozen days keep it alive. */
export function streakOf(days: Record<string, DayLog>, today: string): number {
  let d = dayCounts(days[today]) ? today : addDays(today, -1);
  let n = 0;
  for (let guard = 0; guard < 4000; guard++) {
    const day = days[d];
    if (dayCounts(day)) n++;
    else if (!day?.frozen) break;
    d = addDays(d, -1);
  }
  return n;
}

export function bestStreak(days: Record<string, DayLog>): number {
  const keys = Object.keys(days).sort();
  if (!keys.length) return 0;
  let best = 0;
  let run = 0;
  for (let d = keys[0]; d <= keys[keys.length - 1]; d = addDays(d, 1)) {
    const day = days[d];
    if (dayCounts(day)) best = Math.max(best, ++run);
    else if (!day?.frozen) run = 0;
  }
  return best;
}

/** Is this week's freeze still unused? */
export const freezeLeft = (days: Record<string, DayLog>, today: string) =>
  !Object.keys(days).some((k) => days[k].frozen && weekOf(k) === weekOf(today));

/** Merges two copies of the same day (two devices): counts take the larger value. */
export function mergeDay(a: DayLog | undefined, b: DayLog | undefined): DayLog {
  if (!a) return b!;
  if (!b) return a;
  const m: DayLog = {
    xp: Math.max(a.xp, b.xp),
    ms: Math.max(a.ms, b.ms),
    puzzles: Math.max(a.puzzles, b.puzzles),
    cards: Math.max(a.cards, b.cards),
    lessons: Math.max(a.lessons, b.lessons),
    games: Math.max(a.games, b.games),
    reviews: Math.max(a.reviews, b.reviews),
  };
  const plan = a.plan ?? b.plan;
  if (plan) m.plan = plan;
  if (a.planBonus || b.planBonus) m.planBonus = true;
  if (a.frozen || b.frozen) m.frozen = true;
  return m;
}
