// Profile (App Map section 13): level and XP, the streak with its weekly freeze, the last
// two weeks, badges, and the account card for GitHub sign-in and sync.
import { useProgress } from '../store/progress';
import { addDays, bestStreak, dayCounts, dayKey, freezeLeft, levelOf, streakOf, totalXp, XP } from '../habit/habit';
import { BADGES } from '../habit/badges';
import { AccountCard } from '../sync/AccountCard';
import { go } from '../router';
import { Icon } from '../components/Icons';

const XP_ROWS: [string, string][] = [
  ['Lesson', `${XP.lesson} (replay ${XP.lessonAgain}, mini-lesson ${XP.mini})`],
  ['Puzzle', `${XP.puzzleSolved} solved, ${XP.puzzleFailed} tried (Daily Puzzle +${XP.dailySolved})`],
  ['Bot game', `${XP.game}, +${XP.gameWin} for a win`],
  ['Game Review', `${XP.review}`],
  ['Mistake Memory', `${XP.cardRight} right, ${XP.cardWrong} wrong`],
  ["Today's plan done", `+${XP.planDone}`],
];

export function Profile() {
  const p = useProgress();
  const days = p.habit.days;
  const today = dayKey();
  const xp = totalXp(days);
  const lvl = levelOf(xp);
  const streak = streakOf(days, today);
  const best = bestStreak(days);
  const freeze = freezeLeft(days, today);
  const fortnight = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const earned = BADGES.filter((b) => p.habit.badges[b.id]).length;
  const trainedDays = Object.values(days).filter(dayCounts).length;

  return (
    <div className="page narrow">
      <div className="page-head">
        <h1>Profile</h1>
        <button className="icon-btn phone-only" onClick={() => go('/settings')} aria-label="Settings"><Icon.settings /></button>
      </div>

      <section className="card profile-top">
        <div className="level-ring" aria-label={`Level ${lvl.level}`}>
          <span className="lr-num">{lvl.level}</span>
          <span className="lr-word">Level</span>
        </div>
        <div className="grow">
          <div className="big">{xp.toLocaleString()} XP</div>
          <div className="progress-bar"><div style={{ width: `${(lvl.into / lvl.need) * 100}%` }} /></div>
          <div className="muted small">{lvl.need - lvl.into} XP to level {lvl.level + 1}</div>
        </div>
      </section>

      <section className="card">
        <div className="streak-row">
          <div className="streak-big"><span aria-hidden="true">🔥</span> {streak}<span className="muted small"> day streak</span></div>
          <div className="muted small">Best {best} · {trainedDays} day{trainedDays === 1 ? '' : 's'} trained</div>
        </div>
        <div className="fortnight" role="img" aria-label="The last 14 days">
          {fortnight.map((d) => {
            const day = days[d];
            const cls = dayCounts(day) ? 'on' : day?.frozen ? 'frozen' : d === today ? 'open' : 'off';
            const label = cls === 'on' ? 'trained' : cls === 'frozen' ? 'covered by a freeze' : cls === 'open' ? 'today, not done yet' : 'missed';
            return (
              <span key={d} className={`fn-day ${cls}`} title={`${d}: ${label}`}>
                <i />
                <span className="fn-dow">{'SMTWTFS'[new Date(d + 'T12:00').getDay()]}</span>
              </span>
            );
          })}
        </div>
        <p className="muted small">
          A day counts when you finish today's plan or train for 15 minutes. {freeze ? '🧊 Your streak freeze for this week is ready: miss one day and it keeps the streak.' : '🧊 This week\'s streak freeze is used. A new one comes on Monday.'}
        </p>
      </section>

      <section className="card">
        <h2>Badges <span className="muted small">{earned} of {BADGES.length}</span></h2>
        <div className="badge-grid">
          {BADGES.map((b) => {
            const [have, need] = b.measure(p);
            const got = !!p.habit.badges[b.id];
            return (
              <div key={b.id} className={`badge-tile ${got ? 'got' : ''}`} title={b.how}>
                <span className="bt-icon" aria-hidden="true">{b.icon}</span>
                <b>{b.name}</b>
                <span className="muted small">{got ? `Earned ${new Date(p.habit.badges[b.id]).toLocaleDateString()}` : b.how}</span>
                {!got && need > 1 && <span className="bt-bar"><span style={{ width: `${(have / need) * 100}%` }} /></span>}
              </div>
            );
          })}
        </div>
      </section>

      <AccountCard />

      <section className="card">
        <h2>How XP works</h2>
        <table className="xp-table">
          <tbody>
            {XP_ROWS.map(([a, b]) => (
              <tr key={a}><td>{a}</td><td className="muted">{b}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
