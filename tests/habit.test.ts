// Phase 6: streak, freezes, XP and levels, the daily plan, badges, and the sync merge.
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addDays, bestStreak, dayCounts, dayKey, emptyDay, freezeLeft, levelOf, makePlan, mergeDay, planDone, planSteps,
  settleFreezes, streakOf, totalXp, weekOf, xpForLevel, XP, type DayLog,
} from '../src/habit/habit';
import { BADGES, newBadges } from '../src/habit/badges';
import {
  addTrainingMs, addWeakResults, answerCard, completeLesson, getProgress, noteReview, recordGame, recordPracticePuzzle, recordRatedPuzzle,
  resetProgress, setTodayPlan, todayLog, withDefaults, type Progress,
} from '../src/store/progress';
import { mergeProgress, forUpload } from '../src/sync/merge';
import { BOTS } from '../src/bots/roster';
import type { NewCard } from '../src/weak/memory';
import { TRAINING } from '../src/habit/timer';

const counted = (extra: Partial<DayLog> = {}): DayLog => ({ ...emptyDay(), ms: 20 * 60000, ...extra });
const quick = (extra: Partial<DayLog> = {}): DayLog => ({ ...emptyDay(), ms: 5 * 60000, ...extra });

describe('dates', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });
  it('weeks start on Monday', () => {
    // 2026-12-09 is a Wednesday.
    expect(weekOf('2026-12-09')).toBe('2026-12-07');
    expect(weekOf('2026-12-07')).toBe('2026-12-07');
    expect(weekOf('2026-12-13')).toBe('2026-12-07'); // Sunday
    expect(weekOf('2026-12-14')).toBe('2026-12-14');
  });
  it('dayKey is the local date', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('XP and levels', () => {
  it('level steps grow by 50', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(3)).toBe(250);
    expect(xpForLevel(4)).toBe(450);
    expect(levelOf(0)).toEqual({ level: 1, into: 0, need: 100 });
    expect(levelOf(99).level).toBe(1);
    expect(levelOf(100)).toEqual({ level: 2, into: 0, need: 150 });
    expect(levelOf(260)).toEqual({ level: 3, into: 10, need: 200 });
  });
  it('total XP sums every day', () => {
    expect(totalXp({ a: { ...emptyDay(), xp: 40 }, b: { ...emptyDay(), xp: 15 } })).toBe(55);
  });
});

describe('daily plan', () => {
  const plan = makePlan(9, { id: 'mini-fork', title: 'Forks', mini: true });
  it('caps Mistake Memory at 6 and leaves out empty steps', () => {
    expect(plan.cards).toBe(6);
    expect(makePlan(0, null).cards).toBe(0);
    expect(planSteps({ ...emptyDay(), plan: makePlan(0, null) }).map((s) => s.step)).toEqual(['puzzles', 'game']);
    expect(planSteps({ ...emptyDay(), plan }).map((s) => s.step)).toEqual(['cards', 'lesson', 'puzzles', 'game']);
  });
  it('is done only when every step is', () => {
    const day: DayLog = { ...emptyDay(), plan, cards: 6, lessons: 1, puzzles: 10, games: 1, reviews: 0 };
    expect(planDone(day)).toBe(false);
    expect(planDone({ ...day, reviews: 1 })).toBe(true);
    expect(planDone({ ...day, reviews: 1, puzzles: 9 })).toBe(false);
  });
  it('a day counts for the plan or 15 minutes', () => {
    expect(dayCounts(undefined)).toBe(false);
    expect(dayCounts(quick())).toBe(false);
    expect(dayCounts(counted())).toBe(true);
    expect(dayCounts({ ...emptyDay(), ms: 15 * 60000 })).toBe(true);
    expect(dayCounts({ ...emptyDay(), plan: makePlan(0, null), puzzles: 10, games: 1, reviews: 1 })).toBe(true);
  });
});

describe('streak', () => {
  const T = '2026-12-09'; // Wednesday
  it('counts back from today, or from yesterday while today is open', () => {
    const days = { '2026-12-07': counted(), '2026-12-08': counted() };
    expect(streakOf(days, T)).toBe(2);
    expect(streakOf({ ...days, [T]: counted() }, T)).toBe(3);
    expect(streakOf({ ...days, [T]: quick() }, T)).toBe(2);
    expect(streakOf({ '2026-12-07': counted() }, T)).toBe(0);
  });
  it('a freeze covers one missed day a week', () => {
    const days = { '2026-12-06': counted(), '2026-12-07': counted() }; // Sun, Mon; Tue missed
    const settled = settleFreezes(days, T);
    expect(settled['2026-12-08'].frozen).toBe(true);
    expect(streakOf(settled, T)).toBe(2); // frozen days keep it, but do not add
    expect(freezeLeft(settled, T)).toBe(false);
    expect(settleFreezes(settled, T)).toBe(settled); // nothing more to do
  });
  it('no freeze is spent on a streak that is already lost', () => {
    const days = { '2026-12-01': counted(), '2026-12-02': counted() }; // Tue, Wed; Thu..Tue missed
    expect(settleFreezes(days, T)).toBe(days);
  });
  it('a gap over a weekend can use two weeks of freezes', () => {
    const days = { '2026-12-05': counted() }; // Sat; Sun (week of 30 Nov) and Mon (week of 7 Dec) missed
    const s = settleFreezes(days, '2026-12-08');
    expect(s['2026-12-06'].frozen && s['2026-12-07'].frozen).toBe(true);
    expect(streakOf(s, '2026-12-08')).toBe(1);
  });
  it('a used freeze blocks a second one that week', () => {
    const days = { '2026-12-07': counted(), '2026-12-08': { ...emptyDay(), frozen: true }, '2026-12-09': counted() };
    expect(settleFreezes(days, '2026-12-11')).toBe(days); // Thu missed, the week's freeze is gone
  });
  it('best streak finds the longest run', () => {
    const days = {
      '2026-11-01': counted(), '2026-11-02': counted(), '2026-11-03': counted(),
      '2026-11-05': counted(),
      '2026-11-10': counted(), '2026-11-11': { ...emptyDay(), frozen: true }, '2026-11-12': counted(), '2026-11-13': counted(), '2026-11-14': counted(),
    };
    expect(bestStreak(days)).toBe(4);
    expect(bestStreak({})).toBe(0);
  });
});

describe('merging days', () => {
  it('takes the larger counts and keeps the plan and freeze', () => {
    const a: DayLog = { ...emptyDay(), xp: 30, puzzles: 4, plan: makePlan(2, null) };
    const b: DayLog = { ...emptyDay(), xp: 10, puzzles: 7, ms: 60000, frozen: true };
    const m = mergeDay(a, b);
    expect(m).toMatchObject({ xp: 30, puzzles: 7, ms: 60000, frozen: true });
    expect(m.plan).toEqual(a.plan);
    expect(mergeDay(m, m)).toEqual(m);
  });
});

describe('store: XP, plan and badges', () => {
  beforeEach(() => resetProgress());
  const pip = BOTS[0];
  const puzzle = { id: 'p1', rating: 800, themes: ['fork'] };

  it('gives XP for lessons, puzzles, games, reviews and Mistake Memory', () => {
    completeLesson('board');
    expect(todayLog(getProgress())).toMatchObject({ lessons: 1, xp: XP.lesson });
    completeLesson('board');
    expect(todayLog(getProgress()).xp).toBe(XP.lesson + XP.lessonAgain);
    recordRatedPuzzle(puzzle, true);
    recordPracticePuzzle({ id: 'p2', themes: [] }, false);
    expect(todayLog(getProgress()).puzzles).toBe(2);
    const g = recordGame({ mode: 'bot', botId: pip.id, userColor: 'w', result: { winner: 'w', reason: 'checkmate' }, pgn: '' }, pip);
    expect(todayLog(getProgress()).games).toBe(1);
    noteReview(g.id);
    noteReview(g.id); // once per game per day
    expect(todayLog(getProgress()).reviews).toBe(1);
    const xp = XP.lesson + XP.lessonAgain + XP.puzzleSolved + XP.puzzleFailed + XP.game + XP.gameWin + XP.review;
    expect(todayLog(getProgress()).xp).toBe(xp);
  });

  it('friend games give a little XP but do not count as the plan game', () => {
    recordGame({ mode: 'friend', userColor: 'w', result: { winner: 'b', reason: 'resign' }, pgn: '' });
    expect(todayLog(getProgress())).toMatchObject({ games: 0, xp: XP.friendGame });
  });

  it('only due Mistake Cards count for the plan', () => {
    const fresh = {
      source: 'game', fen: '8/8/8/8/8/8/8/K6k w - - 0 1', played: 'a1a2', playedSan: 'Ka2', best: 'a1b1', bestSan: 'Kb1',
      label: 'mistake', loss: 20, winBefore: 50, phase: 'endgame', allowed: [], missed: [], created: Date.now(),
    } as unknown as NewCard;
    addWeakResults({ gameId: null, cards: [fresh], events: [] });
    const card = getProgress().weak.cards[0];
    answerCard(card.id, true, false);
    expect(todayLog(getProgress())).toMatchObject({ cards: 0, xp: XP.cardRight });
    answerCard(card.id, false, true);
    expect(todayLog(getProgress()).cards).toBe(1);
  });

  it('finishing the plan gives the bonus once and saves a notice', () => {
    setTodayPlan(makePlan(0, null));
    setTodayPlan(makePlan(5, null)); // already set: unchanged
    expect(todayLog(getProgress()).plan?.cards).toBe(0);
    for (let i = 0; i < 10; i++) recordPracticePuzzle({ id: `x${i}`, themes: [] }, true);
    const g = recordGame({ mode: 'practice', botId: pip.id, userColor: 'w', result: { winner: 'b', reason: 'resign' }, pgn: '' });
    expect(planDone(todayLog(getProgress()))).toBe(false);
    noteReview(g.id);
    const day = todayLog(getProgress());
    expect(planDone(day)).toBe(true);
    expect(day.planBonus).toBe(true);
    expect(day.xp).toBe(10 * XP.puzzleSolved + XP.game + XP.review + XP.planDone);
    expect(getProgress().habit.notices.some((n) => n.kind === 'plan')).toBe(true);
    expect(getProgress().habit.badges['plan-done']).toBeGreaterThan(0);
    noteReview('another');
    expect(todayLog(getProgress()).xp).toBe(day.xp + XP.review); // no second bonus
  });

  it('training time counts toward the streak', () => {
    addTrainingMs(14 * 60000);
    expect(dayCounts(todayLog(getProgress()))).toBe(false);
    addTrainingMs(60000);
    expect(dayCounts(todayLog(getProgress()))).toBe(true);
  });

  it('a level-up saves a notice', () => {
    for (let i = 0; i < 4; i++) completeLesson(`l${i}`); // 4 x 30 = 120 XP
    expect(getProgress().habit.notices).toContainEqual({ kind: 'level', level: 2 });
  });

  it('First Win and First Checkmate', () => {
    recordGame({ mode: 'bot', botId: pip.id, userColor: 'w', result: { winner: 'w', reason: 'resign' }, pgn: '' }, pip);
    expect(getProgress().habit.badges['first-win']).toBeGreaterThan(0);
    expect(getProgress().habit.badges['first-checkmate']).toBeUndefined();
    recordGame({ mode: 'bot', botId: pip.id, userColor: 'b', result: { winner: 'b', reason: 'checkmate' }, pgn: '' }, pip);
    expect(getProgress().habit.badges['first-checkmate']).toBeGreaterThan(0);
    expect(newBadges(getProgress())).toEqual([]);
  });

  it('every badge measures without errors on fresh progress', () => {
    const p = getProgress();
    for (const b of BADGES) {
      const [have, need] = b.measure(p);
      expect(have).toBeGreaterThanOrEqual(0);
      expect(need).toBeGreaterThan(0);
      expect(have).toBeLessThan(need);
    }
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
  });
});

describe('sync merge', () => {
  beforeEach(() => resetProgress());
  const pip = BOTS[0];
  const snapshot = (): Progress => JSON.parse(JSON.stringify(getProgress()));

  it('joins games, keeps the newer rating and the larger bot record', () => {
    recordGame({ mode: 'bot', botId: pip.id, userColor: 'w', result: { winner: 'w', reason: 'resign' }, pgn: '' }, pip);
    const phone = snapshot();
    phone.ratingHistory[0].t = '2026-01-01T10:00:00.000Z'; // played earlier than the laptop games
    resetProgress();
    recordGame({ mode: 'bot', botId: pip.id, userColor: 'w', result: { winner: 'b', reason: 'resign' }, pgn: '' }, pip);
    recordGame({ mode: 'bot', botId: pip.id, userColor: 'w', result: { winner: 'b', reason: 'resign' }, pgn: '' }, pip);
    const laptop = snapshot();
    laptop.ratingHistory[0].t = '2026-01-02T10:00:00.000Z';
    laptop.ratingHistory[1].t = '2026-01-02T10:05:00.000Z';
    const m = mergeProgress(phone, laptop);
    expect(m.games).toHaveLength(3);
    expect(m.bots[pip.id]).toEqual({ w: 1, l: 2, d: 0 });
    expect(m.rating).toEqual(laptop.rating); // played last
    expect(m.ratingHistory).toHaveLength(3);
  });

  it('is idempotent and symmetric for lists', () => {
    recordRatedPuzzle({ id: 'a', rating: 900, themes: ['fork'] }, true);
    completeLesson('board');
    const one = snapshot();
    resetProgress();
    recordRatedPuzzle({ id: 'b', rating: 900, themes: ['pin'] }, false);
    addTrainingMs(16 * 60000);
    const two = snapshot();
    const m = mergeProgress(one, two);
    expect(mergeProgress(m, two)).toEqual(m);
    expect(mergeProgress(m, m)).toEqual(m);
    expect(new Set(m.puzzles.seen)).toEqual(new Set(['a', 'b']));
    expect(m.weak.events).toHaveLength(2);
    expect(m.lessons.board).toBeTruthy();
    const day = m.habit.days[dayKey()];
    expect(day.ms).toBe(16 * 60000);
    expect(day.puzzles).toBe(1); // the larger count, not the sum
  });

  it('keeps the newest settings and this device’s notices', () => {
    const a = snapshot();
    const b = { ...snapshot(), settings: { ...a.settings, sound: false }, settingsT: 10 };
    b.habit = { ...b.habit, notices: [{ kind: 'plan' }] };
    const m = mergeProgress({ ...a, settingsT: 5 }, b);
    expect(m.settings.sound).toBe(false);
    expect(m.habit.notices).toEqual(a.habit.notices);
    expect(forUpload(b).habit.notices).toEqual([]);
  });

  it('fills in an older online copy that has no habit data', () => {
    const old = snapshot() as Partial<Progress>;
    delete old.habit;
    const filled = withDefaults(old as Progress);
    expect(filled.habit.days).toEqual({});
    expect(() => mergeProgress(getProgress(), filled)).not.toThrow();
  });
});

describe('activity timer screens', () => {
  it('counts games, puzzles, lessons and reviews but not menus', () => {
    for (const h of ['#/play/bot/pip', '#/play/friend', '#/puzzles/rated', '#/puzzles/mistakes/review', '#/learn/board', '#/review/abc'])
      expect(TRAINING.test(h)).toBe(true);
    for (const h of ['#/', '#/play', '#/puzzles', '#/learn', '#/review', '#/settings', '#/profile', '#/stats'])
      expect(TRAINING.test(h)).toBe(false);
  });
});
