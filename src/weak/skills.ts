// The Skill Map, your leaks and the weekly Weak-Spot Report (App Map section 9). Everything here
// is worked out from saved results: game mistakes, puzzles, Mistake Memory answers and habits.
import type { GameHabits } from './habits';
import type { MistakeCard } from './memory';
import type { Tag } from './tags';
import { TAG_ORDER } from './tags';

const DAY = 86_400_000;
const WEEK = 7 * DAY;

/** One result for a theme: a mistake in a game (ok false), a tactic found in a game, a puzzle or a Mistake Memory answer. */
export interface SkillEvent {
  t: number;
  theme: Tag;
  ok: boolean;
  src: 'game' | 'puzzle' | 'drill';
  /** Weight: an inaccuracy counts half. */
  w?: number;
}

export type HabitKey =
  | 'queenEarly'
  | 'pieceTwice'
  | 'lateCastle'
  | 'tooManyPawns'
  | 'fastErrors'
  | 'conversionLost'
  | 'stalemateWhileWinning'
  | 'resignedSavable';
export type LeakKey = Tag | HabitKey;

export type Area = 'opening' | 'tactics' | 'endgames' | 'converting' | 'defending' | 'time';
export const AREAS: { key: Area; name: string; what: string }[] = [
  { key: 'opening', name: 'Opening', what: 'Accuracy in the first 10 moves, minus opening habits' },
  { key: 'tactics', name: 'Tactics', what: 'Forks, pins, mates and loose pieces: found or missed, in games and puzzles' },
  { key: 'endgames', name: 'Endgames', what: 'Accuracy once few pieces are left' },
  { key: 'converting', name: 'Converting wins', what: 'Winning positions that you went on to win' },
  { key: 'defending', name: 'Defending', what: 'Accuracy when you were worse' },
  { key: 'time', name: 'Time use', what: 'Mistakes not made in a rush (under 5 seconds)' },
];

export interface LeakInfo {
  name: string;
  /** Remy's one-line advice. */
  tip: string;
  /** Mini-lesson id. */
  lesson?: string;
  /** Lichess puzzle themes that train it. */
  puzzles?: string[];
  /** Bots that train it, most suitable first (only playable, unlocked ones are suggested). */
  bots: string[];
  area: Area;
}

export const LEAK_INFO: Record<LeakKey, LeakInfo> = {
  backRankMate: {
    name: 'Back-rank mates', area: 'tactics', lesson: 'mini-backrank', puzzles: ['backRankMate'], bots: ['barnaby', 'bjorn'],
    tip: 'A king behind its own unmoved pawns can be mated by one rook. Give it an escape square.',
  },
  mate: {
    name: 'Checkmates', area: 'tactics', lesson: 'mini-mate', puzzles: ['mateIn1', 'mateIn2'], bots: ['barnaby', 'bjorn'],
    tip: 'Before every move, look at every check, for you and for your opponent.',
  },
  fork: {
    name: 'Forks', area: 'tactics', lesson: 'mini-fork', puzzles: ['fork'], bots: ['professor-hoot', 'ziggy'],
    tip: 'Look for squares where one enemy piece could attack two of yours, especially knight jumps.',
  },
  pin: {
    name: 'Pins', area: 'tactics', lesson: 'mini-pin', puzzles: ['pin'], bots: ['marco'],
    tip: 'A piece in front of your king or queen on a line is stuck. Watch the bishops and rooks aimed at it.',
  },
  skewer: {
    name: 'Skewers', area: 'tactics', lesson: 'mini-skewer', puzzles: ['skewer'], bots: ['luna', 'marco'],
    tip: 'Keep your king and queen off the same line as an enemy rook, bishop or queen.',
  },
  discoveredAttack: {
    name: 'Discovered attacks', area: 'tactics', lesson: 'mini-discovered', puzzles: ['discoveredAttack'], bots: ['shade'],
    tip: 'When a piece moves, the line behind it opens. Check what that line now hits.',
  },
  doubleCheck: {
    name: 'Double checks', area: 'tactics', lesson: 'mini-discovered', puzzles: ['doubleCheck'], bots: ['shade'],
    tip: 'Two checks at once can only be met by moving the king. Watch pieces lined up with your king.',
  },
  hangingPiece: {
    name: 'Loose pieces', area: 'tactics', lesson: 'mini-hanging', puzzles: ['hangingPiece'], bots: ['iris', 'rusty', 'pip'],
    tip: 'Before you move, check that every piece is protected, and count attackers and defenders.',
  },
  promotion: {
    name: 'Pawn promotion', area: 'endgames', lesson: 'mini-promotion', puzzles: ['promotion', 'advancedPawn'], bots: ['bumble', 'sasha'],
    tip: 'A pawn close to promoting is worth a lot. Stop it early, or push yours.',
  },
  queenEarly: {
    name: 'Queen out early', area: 'opening', lesson: 'mini-queen', bots: ['juniper', 'priya'],
    tip: 'Bring out knights and bishops first. An early queen gets chased and you lose time.',
  },
  pieceTwice: {
    name: 'Moving a piece twice', area: 'opening', lesson: 'mini-develop', bots: ['tilly', 'mabel'],
    tip: 'In the opening, move each piece once, and get them all out before attacking.',
  },
  lateCastle: {
    name: 'Castling late', area: 'opening', lesson: 'mini-castle', bots: ['barnaby', 'bjorn'],
    tip: 'Castle in the first 10 moves. A king in the middle gets attacked.',
  },
  tooManyPawns: {
    name: 'Too many pawn moves', area: 'opening', lesson: 'mini-develop', bots: ['bumble', 'sasha'],
    tip: 'Two or three pawn moves are enough in the opening. Then develop your pieces.',
  },
  fastErrors: {
    name: 'Rushed moves', area: 'time', lesson: 'mini-safety', bots: ['tilly', 'mabel'],
    tip: 'Take a few seconds before every move: what does my opponent want, and is my piece safe there?',
  },
  conversionLost: {
    name: 'Letting wins slip', area: 'converting', lesson: 'mini-convert', puzzles: ['crushing'], bots: ['rusty', 'tank'],
    tip: 'When you are winning, trade pieces, keep everything protected and look for checkmate.',
  },
  stalemateWhileWinning: {
    name: 'Stalemating a won game', area: 'converting', lesson: 'mate', bots: ['rusty', 'tank'],
    tip: 'When the enemy king has few squares, check that it still has a legal move before you play.',
  },
  resignedSavable: {
    name: 'Resigning too soon', area: 'defending', bots: ['kai'],
    tip: 'Beginners often resign positions that can still be saved. Keep looking for tricks and stalemates.',
  },
};

export const HABIT_KEYS: HabitKey[] = ['queenEarly', 'pieceTwice', 'lateCastle', 'tooManyPawns', 'fastErrors', 'conversionLost', 'stalemateWhileWinning', 'resignedSavable'];
export const isTag = (k: string): k is Tag => (TAG_ORDER as string[]).includes(k);

/** Lichess puzzle themes that count toward a tag on the Skill Map. */
const PUZZLE_TAG: Record<string, Tag> = {
  mateIn1: 'mate', mateIn2: 'mate', mateIn3: 'mate', mateIn4: 'mate', mateIn5: 'mate', mate: 'mate',
  smotheredMate: 'mate', anastasiaMate: 'mate', arabianMate: 'mate', hookMate: 'mate', bodenMate: 'mate', dovetailMate: 'mate',
  doubleBishopMate: 'mate', killBoxMate: 'mate', vukovicMate: 'mate', triangleMate: 'mate', balestraMate: 'mate', blindSwineMate: 'mate',
  cornerMate: 'mate', operaMate: 'mate', pillsburysMate: 'mate', morphysMate: 'mate', swallowstailMate: 'mate', epauletteMate: 'mate',
  backRankMate: 'backRankMate', fork: 'fork', pin: 'pin', skewer: 'skewer', discoveredAttack: 'discoveredAttack',
  doubleCheck: 'doubleCheck', hangingPiece: 'hangingPiece', promotion: 'promotion', advancedPawn: 'promotion',
};

/** The Skill Map tags a puzzle's themes count toward (each at most once). */
export function tagsOfPuzzle(themes: readonly string[]): Tag[] {
  return [...new Set(themes.map((t) => PUZZLE_TAG[t]).filter(Boolean))];
}

/** Half-life of a result: older results count less. */
const HALF_LIFE = 45 * DAY;
const decay = (t: number, now: number) => Math.pow(0.5, Math.max(0, now - t) / HALF_LIFE);

/** A theme's score, 0-100: share of good results, recent ones counting more, starting from 50 (2 good, 2 bad). Null under 3 results. */
export function themeScore(events: SkillEvent[], theme: Tag, now: number, until = now): number | null {
  const list = events.filter((e) => e.theme === theme && e.t <= until);
  if (list.length < 3) return null;
  let ok = 2;
  let all = 4;
  for (const e of list) {
    const w = (e.w ?? 1) * decay(e.t, until);
    all += w;
    if (e.ok) ok += w;
  }
  return Math.round((100 * ok) / all);
}

const clamp = (x: number) => Math.max(0, Math.min(100, Math.round(x)));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const habitCount = (h: GameHabits) => Number(h.queenEarly) + Number(h.pieceTwice > 0) + Number(h.lateCastle) + Number(h.tooManyPawns);

/** The six big areas, 0-100 each, or null while there is not enough to go on. */
export function areaScores(habits: GameHabits[], events: SkillEvent[], now: number): Record<Area, number | null> {
  const recent = [...habits].sort((a, b) => b.t - a.t).slice(0, 10);
  const opening = recent.filter((h) => h.openingAcc !== null);
  const endgames = recent.filter((h) => h.endgameAcc !== null);
  const worse = recent.filter((h) => h.worseAcc !== null);
  const winning = [...habits].sort((a, b) => b.t - a.t).slice(0, 20).filter((h) => h.reachedWinning);
  const timed = recent.filter((h) => h.timedMoves > 0);
  const timedMoves = timed.reduce((a, h) => a + h.timedMoves, 0);

  let tactics: number | null = null;
  const tacticEvents = events.filter((e) => e.theme !== 'promotion');
  if (tacticEvents.length >= 6) {
    let ok = 2;
    let all = 4;
    for (const e of tacticEvents) {
      const w = (e.w ?? 1) * decay(e.t, now);
      all += w;
      if (e.ok) ok += w;
    }
    tactics = clamp((100 * ok) / all);
  }

  return {
    opening: opening.length >= 2 ? clamp(mean(opening.map((h) => h.openingAcc!)) - 6 * mean(opening.map(habitCount))) : null,
    tactics,
    endgames: endgames.length ? clamp(mean(endgames.map((h) => h.endgameAcc!))) : null,
    converting: winning.length ? clamp((100 * (winning.filter((h) => !h.conversionLost).length + 1)) / (winning.length + 2)) : null,
    defending: worse.length ? clamp(mean(worse.map((h) => h.worseAcc!))) : null,
    time:
      timedMoves >= 30
        ? clamp(100 * (1 - timed.reduce((a, h) => a + h.fastErrors, 0) / (timed.reduce((a, h) => a + h.errors, 0) + 2)))
        : null,
  };
}

export interface LeakStat {
  key: LeakKey;
  /** How often it happened in the last 4 weeks (an inaccuracy counts half). */
  weight: number;
  /** Count per week, oldest first; the last entry is the past 7 days. */
  weeks: number[];
  last: number;
}

function habitHits(h: GameHabits): Partial<Record<HabitKey, number>> {
  return {
    queenEarly: Number(h.queenEarly),
    pieceTwice: h.pieceTwice > 0 ? 1 : 0,
    lateCastle: Number(h.lateCastle),
    tooManyPawns: Number(h.tooManyPawns),
    fastErrors: h.fastErrors,
    conversionLost: Number(h.conversionLost),
    stalemateWhileWinning: Number(h.stalemateWhileWinning),
    resignedSavable: Number(h.resignedSavable),
  };
}

/** Everything that went wrong, biggest leak first. Only game mistakes and habits count (puzzles do not). */
export function leaks(events: SkillEvent[], habits: GameHabits[], now: number, weeks = 6): LeakStat[] {
  const stats = new Map<LeakKey, LeakStat>();
  const add = (key: LeakKey, t: number, w: number) => {
    if (w <= 0 || t > now) return;
    const age = Math.floor((now - t) / WEEK);
    if (age >= weeks) return;
    const s = stats.get(key) ?? { key, weight: 0, weeks: Array(weeks).fill(0), last: 0 };
    s.weeks[weeks - 1 - age] += w;
    if (age < 4) s.weight += w;
    s.last = Math.max(s.last, t);
    stats.set(key, s);
  };
  for (const e of events) if (e.src === 'game' && !e.ok) add(e.theme, e.t, e.w ?? 1);
  for (const h of habits) for (const [k, n] of Object.entries(habitHits(h))) add(k as HabitKey, h.t, n ?? 0);
  return [...stats.values()].filter((s) => s.weight > 0).sort((a, b) => b.weight - a.weight || b.last - a.last);
}

export interface WeeklyReport {
  top: LeakStat[];
  /** Leaks that happened less this week than the week before. */
  improved: { key: LeakKey; before: number; now: number }[];
  /** Mistake Memory cards that graduated in the past 7 days. */
  graduated: number;
  games: number;
}

export function weeklyReport(events: SkillEvent[], habits: GameHabits[], cards: MistakeCard[], now: number): WeeklyReport {
  const all = leaks(events, habits, now);
  const improved = all
    .map((s) => ({ key: s.key, before: s.weeks[s.weeks.length - 2], now: s.weeks[s.weeks.length - 1] }))
    .filter((x) => x.before >= 1 && x.now < x.before)
    .sort((a, b) => b.before - b.now - (a.before - a.now));
  const graduated = cards.filter((c) => c.graduated && c.reviews.some((r) => r.ok && now - r.t < WEEK) && now - c.last < WEEK).length;
  return { top: all.slice(0, 3), improved, graduated, games: habits.filter((h) => now - h.t < WEEK).length };
}

/** Themes you have beaten: 2+ cards, every one graduated, and no mistake with it in the last 14 days. */
export function fixedThemes(cards: MistakeCard[], events: SkillEvent[], now: number): Tag[] {
  const out: Tag[] = [];
  for (const tag of TAG_ORDER) {
    const mine = cards.filter((c) => c.theme === tag);
    if (mine.length < 2 || !mine.every((c) => c.graduated)) continue;
    if (events.some((e) => e.theme === tag && e.src === 'game' && !e.ok && now - e.t < 14 * DAY)) continue;
    out.push(tag);
  }
  return out;
}

/** Lichess puzzle themes for your top tactic leaks (used to mix weak-spot puzzles into Rated). */
export function weakPuzzleThemes(list: LeakStat[], max = 3): string[] {
  return [...new Set(list.filter((s) => LEAK_INFO[s.key].puzzles).slice(0, max).flatMap((s) => LEAK_INFO[s.key].puzzles!))];
}

/** Change in a theme's score over the last two weeks (null when either end has too few results). */
export function themeTrend(events: SkillEvent[], theme: Tag, now: number): number | null {
  const a = themeScore(events, theme, now, now - 14 * DAY);
  const b = themeScore(events, theme, now);
  return a === null || b === null ? null : b - a;
}
