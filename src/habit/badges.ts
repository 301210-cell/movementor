// Profile badges (App Map section 13). Each badge measures its own progress from saved data,
// so a badge can be checked any time and never needs its own counters.
import type { Progress } from '../store/progress';
import { STAGE0 } from '../lessons/stage0';
import { bestStreak, levelOf, planDone, totalXp } from './habit';

export interface BadgeDef {
  id: string;
  name: string;
  icon: string;
  how: string;
  /** Progress towards the badge: [have, need]. Earned when have >= need. */
  measure: (p: Progress) => [number, number];
}

const botWins = (p: Progress, id: string) => p.bots[id]?.w ?? 0;
const userGames = (p: Progress) => p.games.filter((g) => g.mode !== 'friend');

/** Reviewed games (10+ of your moves) where no Mistake Card says you left a piece hanging. */
export function safeGames(p: Progress): number {
  const hung = new Set(p.weak.cards.filter((c) => c.gameId && c.allowed.includes('hangingPiece')).map((c) => c.gameId));
  return p.weak.habits.filter((h) => h.userMoves >= 10 && !hung.has(h.gameId)).length;
}

export const BADGES: BadgeDef[] = [
  {
    id: 'first-win', name: 'First Win', icon: '🏆', how: 'Win a game against a bot.',
    measure: (p) => [Math.min(1, userGames(p).filter((g) => g.result.winner === g.userColor).length), 1],
  },
  {
    id: 'first-checkmate', name: 'First Checkmate', icon: '♚', how: 'Win a game by checkmate.',
    measure: (p) => [Math.min(1, userGames(p).filter((g) => g.result.winner === g.userColor && g.result.reason === 'checkmate').length), 1],
  },
  {
    id: 'plan-done', name: 'Full Plan', icon: '✅', how: "Finish all of today's plan.",
    measure: (p) => [Math.min(1, Object.values(p.habit.days).filter(planDone).length), 1],
  },
  {
    id: 'streak-3', name: '3-Day Streak', icon: '🔥', how: 'Train 3 days in a row.',
    measure: (p) => [Math.min(3, bestStreak(p.habit.days)), 3],
  },
  {
    id: 'streak-7', name: '7-Day Streak', icon: '🔥', how: 'Train 7 days in a row.',
    measure: (p) => [Math.min(7, bestStreak(p.habit.days)), 7],
  },
  {
    id: 'safety-pro', name: 'Safety Check Pro', icon: '🛡️', how: 'Play 10 reviewed games without leaving a piece hanging.',
    measure: (p) => [Math.min(10, safeGames(p)), 10],
  },
  {
    id: 'fork-finder', name: 'Fork Finder', icon: '🍴', how: 'Find 10 forks, in games or puzzles.',
    measure: (p) => [Math.min(10, p.weak.events.filter((e) => e.theme === 'fork' && e.ok).length), 10],
  },
  {
    id: 'weakness-fixed', name: 'Weakness Fixed', icon: '🔧', how: 'Beat one of your weak spots in Mistake Memory.',
    measure: (p) => [Math.min(1, Object.keys(p.weak.badges).length), 1],
  },
  {
    id: 'reviewer', name: 'Student of the Game', icon: '🔍', how: 'Look through 10 Game Reviews.',
    measure: (p) => [Math.min(10, Object.values(p.habit.days).reduce((s, d) => s + d.reviews, 0)), 10],
  },
  {
    id: 'puzzles-100', name: 'Puzzle Hunter', icon: '🧩', how: 'Solve 100 puzzles.',
    measure: (p) => [Math.min(100, p.puzzles.solved + (p.habit.solvedPractice ?? 0)), 100],
  },
  {
    id: 'stage0', name: 'Stage 0 Graduate', icon: '🎓', how: 'Finish every Stage 0 lesson.',
    measure: (p) => [STAGE0.filter((l) => p.lessons[l.id]).length, STAGE0.length],
  },
  {
    id: 'beat-barnaby', name: 'Pirate Sunk', icon: '🏴‍☠️', how: 'Beat Captain Barnaby (350).',
    measure: (p) => [Math.min(1, botWins(p, 'barnaby')), 1],
  },
  {
    id: 'level-5', name: 'Level 5', icon: '⭐', how: 'Reach level 5.',
    measure: (p) => [Math.min(5, levelOf(totalXp(p.habit.days)).level), 5],
  },
  {
    id: 'streak-30', name: '30-Day Streak', icon: '🌟', how: 'Train 30 days in a row.',
    measure: (p) => [Math.min(30, bestStreak(p.habit.days)), 30],
  },
  {
    id: 'beat-iris', name: 'Beat Iris', icon: '🕵️', how: 'Beat Iris (1000). She joins the ladder in Phase 7.',
    measure: (p) => [Math.min(1, botWins(p, 'iris')), 1],
  },
];

export const badgeById = (id: string) => BADGES.find((b) => b.id === id);

/** Badges earned now that are not saved yet. */
export function newBadges(p: Progress): string[] {
  return BADGES.filter((b) => !p.habit.badges[b.id]).filter((b) => {
    const [have, need] = b.measure(p);
    return have >= need;
  }).map((b) => b.id);
}
