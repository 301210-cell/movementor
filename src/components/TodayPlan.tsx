// Home's "Today's plan" card (App Map section 6): about 30 minutes, in four steps.
import { useEffect } from 'react';
import { go } from '../router';
import { nextBotToBeat, setTodayPlan, todayLog, useProgress } from '../store/progress';
import { dayCounts, dayKey, levelOf, makePlan, planSteps, streakOf, totalXp, STREAK_MINUTES, type PlanStep } from '../habit/habit';
import { isDue } from '../weak/memory';
import { LEAK_INFO } from '../weak/skills';
import { miniById } from '../lessons/mini';
import { nextLesson } from '../pages/Learn';

export function TodayPlan() {
  const p = useProgress();
  const day = todayLog(p);

  useEffect(() => {
    if (day.plan) return;
    const now = Date.now();
    const due = p.weak.cards.filter((c) => isDue(c, now)).length;
    // An urgent weak spot gets its 1-minute lesson first; otherwise the next lesson.
    const miniId = p.weak.pendingLesson ? LEAK_INFO[p.weak.pendingLesson].lesson : undefined;
    const mini = miniId ? miniById(miniId) : undefined;
    const next = nextLesson(p);
    const lesson = mini ? { id: mini.id, title: mini.title, mini: true } : next ? { id: next.id, title: next.title, mini: false } : null;
    setTodayPlan(makePlan(due, lesson));
  }, [day.plan, p]);

  const steps = planSteps(day);
  const today = dayKey();
  const streak = streakOf(p.habit.days, today);
  const counted = dayCounts(day);
  const lvl = levelOf(totalXp(p.habit.days));
  const mins = Math.floor(day.ms / 60000);
  const doneCount = steps.filter((s) => s.done).length;
  const bot = nextBotToBeat(p);
  // Today's latest bot game (games are newest first).
  const lastBotGame = p.games.find((g) => g.mode !== 'friend' && dayKey(new Date(g.date)) === today);

  const info = (step: PlanStep, have: number, need: number): { title: string; detail: string; go: () => void } => {
    const plan = day.plan!;
    if (step === 'cards') return { title: 'Mistake Memory', detail: `${have} of ${need} positions from your games`, go: () => go('/puzzles/mistakes/review') };
    if (step === 'lesson')
      return {
        title: plan.mini ? `1-min lesson: ${plan.lessonTitle}` : `Lesson: ${plan.lessonTitle}`,
        detail: plan.mini ? 'Remy picked it for your top weak spot' : 'The next lesson in Learn',
        go: () => go(`/learn/${plan.lesson}`),
      };
    if (step === 'puzzles') return { title: `${need} puzzles`, detail: `${have} of ${need} · about half on your weak spots`, go: () => go('/puzzles/rated?plan=1') };
    const played = day.games > 0;
    return {
      title: 'Bot game + Game Review',
      detail: !played ? (bot ? `Play ${bot.name} (${bot.rating})` : 'Play any bot') : day.reviews > 0 ? 'Played and reviewed' : 'Now look through its Game Review',
      go: () => (played && lastBotGame ? go(`/review/${lastBotGame.id}`) : go(bot ? `/play/bot/${bot.id}` : '/play')),
    };
  };

  return (
    <section className="card card-wide plan-card">
      <div className="plan-head">
        <button className={`streak-chip ${counted ? 'lit' : ''}`} onClick={() => go('/profile')} aria-label={`${streak} day streak`}>
          <span className="flame" aria-hidden="true">🔥</span> <b>{streak}</b> <span className="muted small">day{streak === 1 ? '' : 's'}</span>
        </button>
        <button className="level-chip" onClick={() => go('/profile')} aria-label={`Level ${lvl.level}`}>
          <b>Lv {lvl.level}</b>
          <span className="xp-bar"><span style={{ width: `${(lvl.into / lvl.need) * 100}%` }} /></span>
          <span className="muted small">{lvl.into}/{lvl.need} XP</span>
        </button>
      </div>
      <h2>Today's plan <span className="muted small">· about 30 min · {doneCount} of {steps.length} done</span></h2>
      <ol className="plan-steps">
        {steps.map((s, i) => {
          const it = info(s.step, s.have, s.need);
          return (
            <li key={s.step} className={s.done ? 'done' : ''}>
              <button className="ps-row" onClick={it.go}>
                <span className="ps-check" aria-hidden="true">{s.done ? '✓' : i + 1}</span>
                <span className="grow">
                  <b>{it.title}</b>
                  <span className="muted small">{it.detail}</span>
                </span>
                <span className="ps-go" aria-hidden="true">{s.done ? '' : '›'}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className={`plan-foot small ${counted ? 'safe' : 'muted'}`}>
        {counted
          ? '🔥 Streak safe for today.'
          : `Finish the plan or train ${STREAK_MINUTES} minutes to keep your streak · ${mins} of ${STREAK_MINUTES} min so far`}
      </div>
    </section>
  );
}
