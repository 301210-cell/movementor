// Stats (App Map section 3 and 9): the weekly Weak-Spot Report, the Skill Map, Mistake Memory and
// your rating. Everything comes from games Remy reviewed in the background.
import { useEffect, useMemo } from 'react';
import { Avatar } from '../components/GameParts';
import { Icon } from '../components/Icons';
import { CoachBubble } from '../coach/Remy';
import { BOTS } from '../bots/roster';
import { go } from '../router';
import { useProgress } from '../store/progress';
import { isDue } from '../weak/memory';
import { runWeakPass } from '../weak/queue';
import { recommendBot } from '../weak/advice';
import { AREAS, LEAK_INFO, areaScores, fixedThemes, leaks, themeScore, themeTrend, weeklyReport, isTag, type LeakStat } from '../weak/skills';
import { TAG_ORDER } from '../weak/tags';
import { TAG_NAME } from '../weak/words';

const WEEKS_AGO = ['5 weeks ago', '4 weeks ago', '3 weeks ago', '2 weeks ago', 'Last week', 'This week'];

/** Six thin weekly bars, oldest on the left. One series, so no legend: the caption names it. */
function WeekBars({ weeks }: { weeks: number[] }) {
  const max = Math.max(1, ...weeks);
  const W = 9;
  const GAP = 3;
  const H = 26;
  return (
    <svg className="week-bars" width={weeks.length * (W + GAP) - GAP} height={H} role="img" aria-label={`Per week: ${weeks.map((n) => Math.round(n)).join(', ')}`}>
      {weeks.map((n, i) => {
        const h = n > 0 ? Math.max(3, (n / max) * H) : 1;
        return (
          <g key={i}>
            <title>{`${WEEKS_AGO[WEEKS_AGO.length - weeks.length + i]}: ${Math.round(n * 10) / 10}`}</title>
            <rect x={i * (W + GAP)} y={0} width={W} height={H} fill="transparent" />
            <rect x={i * (W + GAP)} y={H - h} width={W} height={h} rx={2} className={n > 0 ? (i === weeks.length - 1 ? 'wb-now' : 'wb') : 'wb-zero'} />
          </g>
        );
      })}
    </svg>
  );
}

function Meter({ value, label, what }: { value: number | null; label: string; what: string }) {
  return (
    <div className="meter" title={what}>
      <div className="meter-head">
        <span>{label}</span>
        <b className="meter-num">{value === null ? '–' : value}</b>
      </div>
      <div className="meter-track">{value !== null && <div className="meter-fill" style={{ width: `${Math.max(2, value)}%` }} />}</div>
    </div>
  );
}

/** Your rating after each rated game. One line, hover a point for its value. */
function RatingLine({ points }: { points: { t: string; r: number }[] }) {
  if (points.length < 2) return <p className="muted small">The graph starts after your second rated game.</p>;
  const list = points.slice(-40);
  const W = 320;
  const H = 90;
  const lo = Math.min(...list.map((p) => p.r));
  const hi = Math.max(...list.map((p) => p.r));
  const span = Math.max(20, hi - lo);
  const x = (i: number) => 6 + (i / (list.length - 1)) * (W - 12);
  const y = (r: number) => 8 + (1 - (r - lo) / span) * (H - 16);
  return (
    <svg className="rating-line" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Rating from ${list[0].r} to ${list[list.length - 1].r}`}>
      <line x1={0} x2={W} y1={y(lo)} y2={y(lo)} className="rl-grid" />
      <line x1={0} x2={W} y1={y(hi)} y2={y(hi)} className="rl-grid" />
      <polyline points={list.map((p, i) => `${x(i)},${y(p.r)}`).join(' ')} className="rl-line" />
      {list.map((p, i) => (
        <g key={i}>
          <title>{`${new Date(p.t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: ${p.r}`}</title>
          <circle cx={x(i)} cy={y(p.r)} r={9} fill="transparent" />
          {i === list.length - 1 && <circle cx={x(i)} cy={y(p.r)} r={4} className="rl-dot" />}
        </g>
      ))}
    </svg>
  );
}

function LeakRow({ s, rank }: { s: LeakStat; rank: number }) {
  const info = LEAK_INFO[s.key];
  const now = s.weeks[s.weeks.length - 1];
  return (
    <div className="leak-row">
      <span className="leak-rank">{rank}</span>
      <div className="grow">
        <div className="leak-title">
          <b>{info.name}</b>
          <span className="muted small">{Math.round(s.weight)}× in 4 weeks{now ? ` · ${Math.round(now)} this week` : ''}</span>
        </div>
        <p className="leak-tip">{info.tip}</p>
        <div className="row">
          {info.lesson && <button className="btn btn-ghost btn-sm" onClick={() => go(`/learn/${info.lesson}`)}><Icon.learn /> 1-min lesson</button>}
          {info.puzzles && <button className="btn btn-ghost btn-sm" onClick={() => go(`/puzzles/theme/${s.key}?back=${encodeURIComponent('/stats')}`)}><Icon.puzzle /> 3 puzzles</button>}
        </div>
      </div>
      <div className="leak-trend">
        <WeekBars weeks={s.weeks} />
        <span className="muted tiny">6 weeks</span>
      </div>
    </div>
  );
}

export function Stats() {
  const p = useProgress();
  const w = p.weak;
  // Fixed per visit, so the numbers do not shift while you read them.
  const now = useMemo(() => Date.now(), []);
  const waiting = p.games.filter((g) => g.mode !== 'friend' && !w.processed.includes(g.id)).length;
  useEffect(() => {
    if (waiting) void runWeakPass(3);
  }, [waiting]);

  const report = useMemo(() => weeklyReport(w.events, w.habits, w.cards, now), [w.events, w.habits, w.cards, now]);
  const allLeaks = useMemo(() => leaks(w.events, w.habits, now), [w.events, w.habits, now]);
  const areas = useMemo(() => areaScores(w.habits, w.events, now), [w.habits, w.events, now]);
  const themes = useMemo(
    () => TAG_ORDER.map((t) => ({ t, score: themeScore(w.events, t, now), trend: themeTrend(w.events, t, now) })).filter((x) => x.score !== null),
    [w.events, now],
  );
  const fixed = useMemo(() => fixedThemes(w.cards, w.events, now), [w.cards, w.events, now]);
  const advice = recommendBot(p, report.top);
  const due = w.cards.filter((c) => isDue(c, now)).length;
  const lesson = w.pendingLesson ? LEAK_INFO[w.pendingLesson] : null;
  const botGames = p.games.filter((g) => g.mode === 'bot');
  const recent = botGames.slice(0, 10).filter((g) => g.review);
  const avgAcc = recent.length ? recent.reduce((a, g) => a + (g.review!.accuracy[g.userColor] ?? 0), 0) / recent.length : null;
  const won = botGames.filter((g) => g.result.winner === g.userColor).length;
  const drawn = botGames.filter((g) => g.result.winner === null).length;
  const perBot = BOTS.filter((b) => p.bots[b.id] && p.bots[b.id].w + p.bots[b.id].d + p.bots[b.id].l > 0);

  return (
    <div className="page stats-page">
      <h1>Stats</h1>
      <p className="muted">Remy reviews every bot game in the background and keeps track of what keeps going wrong, so you can fix it.</p>

      <section className="card report-card">
        <h2>📋 Weak-Spot Report <span className="muted small">this week</span></h2>
        {!report.top.length ? (
          <CoachBubble
            mood="happy"
            size={48}
            text={
              waiting
                ? `I'm reviewing ${waiting === 1 ? 'your last game' : `${waiting} games`} now. Your weak spots show up here when I'm done.`
                : w.habits.length
                  ? 'No leaks in the last 4 weeks. Great work! Keep playing and I will keep watching.'
                  : 'Play a few bot games. After each one I review it and find your weak spots.'
            }
          >
            {!w.habits.length && !waiting && <button className="btn btn-primary btn-sm" onClick={() => go('/play')}>Play a bot</button>}
          </CoachBubble>
        ) : (
          <>
            <p className="muted small">
              {report.games ? `${report.games} game${report.games === 1 ? '' : 's'} reviewed this week. ` : ''}Your top leaks:
            </p>
            {report.top.map((s, i) => <LeakRow key={s.key} s={s} rank={i + 1} />)}
          </>
        )}
        {(report.improved.length > 0 || report.graduated > 0) && (
          <div className="improved">
            <h3 className="small-head">📈 Getting better</h3>
            <ul>
              {report.improved.slice(0, 3).map((x) => (
                <li key={x.key}><b>{LEAK_INFO[x.key].name}</b>: {Math.round(x.before)}× last week, {Math.round(x.now)}× this week</li>
              ))}
              {report.graduated > 0 && <li>{report.graduated} mistake{report.graduated === 1 ? '' : 's'} learned in My Mistakes this week</li>}
            </ul>
          </div>
        )}
        {(fixed.length > 0 || Object.keys(w.badges).length > 0) && (
          <div className="badges">
            {[...new Set([...Object.keys(w.badges), ...fixed])].filter(isTag).map((t) => (
              <span key={t} className="badge-chip" title="Every saved mistake with this theme is learned">🏅 Fixed: {TAG_NAME[t]}</span>
            ))}
          </div>
        )}
        {(advice || lesson) && (
          <div className="next-steps">
            {lesson?.lesson && (
              <button className="card next-step" onClick={() => go(`/learn/${lesson.lesson}`)}>
                <span className="pc-icon">🎓</span>
                <span className="grow"><b>Mini-lesson: {lesson.name}</b><span className="muted small block">One minute with Remy on your newest leak.</span></span>
                <Icon.next />
              </button>
            )}
            {advice && (
              <button className="card next-step" onClick={() => go(`/play/bot/${advice.bot.id}`)}>
                <Avatar bot={advice.bot} size={36} />
                <span className="grow">
                  <b>Play {advice.bot.name}</b>
                  <span className="muted small block">
                    {advice.leak ? `Trains ${LEAK_INFO[advice.leak].name.toLowerCase()}.` : 'Your next bot to beat.'}
                    {advice.ideal && allLeaks.length > 0 && !advice.ideal.brain ? ` ${advice.ideal.name} (coming later) is the specialist.` : ''}
                  </span>
                </span>
                <Icon.next />
              </button>
            )}
          </div>
        )}
      </section>

      <div className="stats-grid">
        <section className="card">
          <h2>🧭 Skill Map</h2>
          <div className="meters">
            {AREAS.map((a) => <Meter key={a.key} label={a.name} value={areas[a.key]} what={a.what} />)}
          </div>
          {Object.values(areas).some((v) => v === null) && <p className="muted small">A dash means not enough games yet.</p>}
          {themes.length > 0 && (
            <>
              <h3 className="small-head">Tactics, theme by theme</h3>
              <div className="meters">
                {themes.map((x) => (
                  <Meter key={x.t} label={`${TAG_NAME[x.t]}${x.trend ? (x.trend > 0 ? ` ▲${x.trend}` : ` ▼${-x.trend}`) : ''}`} value={x.score} what="Found or missed in games, puzzles and My Mistakes. Recent results count more." />
                ))}
              </div>
            </>
          )}
        </section>

        <section className="card clickable" onClick={() => go('/puzzles/mistakes')}>
          <h2>🧠 My Mistakes</h2>
          <div className="memory-summary">
            <div className="mem-stat"><span className="pc-big">{due}</span><span className="muted small">due now</span></div>
            <div className="mem-stat"><span className="pc-big">{w.cards.filter((c) => !c.graduated).length}</span><span className="muted small">learning</span></div>
            <div className="mem-stat"><span className="pc-big">{w.cards.filter((c) => c.graduated).length}</span><span className="muted small">learned</span></div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={(e) => { e.stopPropagation(); go(due ? '/puzzles/mistakes/review' : '/puzzles/mistakes'); }}>
            {due ? `Review ${due} now` : 'Open My Mistakes'}
          </button>
        </section>

        <section className="card">
          <h2>📈 Rating</h2>
          <div className="row rating-row">
            <div><div className="pc-big">{Math.round(p.rating.r)}</div><span className="muted small">Bots</span></div>
            <div><div className="pc-big">{Math.round(p.puzzles.rating.r)}</div><span className="muted small">Puzzles</span></div>
            {avgAcc !== null && <div><div className="pc-big">{avgAcc.toFixed(0)}</div><span className="muted small">Accuracy (last 10)</span></div>}
          </div>
          <RatingLine points={p.ratingHistory} />
          <p className="muted small">{botGames.length} bot game{botGames.length === 1 ? '' : 's'}: {won} won, {drawn} drawn, {botGames.length - won - drawn} lost.</p>
          {perBot.length > 0 && (
            <table className="bot-table">
              <thead><tr><th>Bot</th><th>Won</th><th>Drawn</th><th>Lost</th></tr></thead>
              <tbody>
                {perBot.map((b) => (
                  <tr key={b.id}><td><Avatar bot={b} size={22} /> {b.name}</td><td>{p.bots[b.id].w}</td><td>{p.bots[b.id].d}</td><td>{p.bots[b.id].l}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
