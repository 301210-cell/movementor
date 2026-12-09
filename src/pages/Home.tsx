import { Wordmark } from '../brand/Logo';
import { Avatar } from '../components/GameParts';
import { Icon } from '../components/Icons';
import { go } from '../router';
import { nextBotToBeat, useProgress } from '../store/progress';
import { isProvisional } from '../store/glicko2';
import { STAGE0 } from '../lessons/stage0';
import { nextLesson } from './Learn';
import { Remy } from '../coach/Remy';
import { BOTS } from '../bots/roster';
import { InstallCard } from '../components/InstallCard';
import { DAILY_HEARTS, today } from '../puzzles/logic';

const COMING = [
  ['Weak spots', 'Mistake Memory brings back your own mistakes until they stop, plus your stats.', 5],
  ['Streaks & sync', 'Google sign-in, streaks, XP, badges and phone reminders.', 6],
  ['Full bot ladder', 'Human-like bots up to 1500, the opening trainer and endgame practice.', 7],
] as const;

export function Home() {
  const p = useProgress();
  const next = nextBotToBeat(p);
  const games = p.games.filter((g) => g.mode === 'bot');
  const wins = games.filter((g) => g.result.winner === g.userColor).length;
  const lesson = nextLesson(p);
  const lessonsDone = STAGE0.filter((l) => p.lessons[l.id]).length;
  // The latest game with at least one move (its movetext starts with "1.").
  const last = p.games.find((g) => /\n\n\d+\. /.test(g.pgn));
  const lastBot = last?.botId ? BOTS.find((b) => b.id === last.botId) : undefined;
  const lastAcc = last?.review && last.mode !== 'friend' ? last.review.accuracy[last.userColor] : null;
  const daily = p.puzzles.daily[today()];
  return (
    <div className="page">
      <header className="home-hero">
        <div className="home-top">
          <Wordmark />
          <button className="icon-btn phone-only" onClick={() => go('/settings')} aria-label="Settings"><Icon.settings /></button>
        </div>
        <p className="muted">Your coach for every move. Learn chess from zero and keep climbing.</p>
      </header>
      <InstallCard dismissible />

      <div className="home-grid">
        {lesson && (
          <section className="card card-learn card-wide clickable" onClick={() => go(`/learn/${lesson.id}`)}>
            <Remy mood="happy" size={64} />
            <div className="grow">
              <h2>{lessonsDone === 0 ? 'Start learning' : 'Continue learning'}</h2>
              <div className="muted">Lesson {lesson.num} of {STAGE0.length}: <b>{lesson.title}</b> · {lesson.minutes} min</div>
              <div className="progress-bar"><div style={{ width: `${(lessonsDone / STAGE0.length) * 100}%` }} /></div>
            </div>
            <button className="btn btn-primary" onClick={(e) => { e.stopPropagation(); go(`/learn/${lesson.id}`); }}>
              {lessonsDone === 0 ? 'Start' : 'Continue'}
            </button>
          </section>
        )}
        <section className="card card-cta">
          <h2>Next challenge</h2>
          {next ? (
            <div className="next-bot">
              <Avatar bot={next} size={72} />
              <div>
                <div className="big">{next.name} <span className="muted">({next.rating})</span></div>
                <div className="muted">{next.character} · {next.style}</div>
              </div>
            </div>
          ) : (
            <p>You have beaten every bot available so far. New bots arrive in a later phase.</p>
          )}
          <div className="row">
            {next && <button className="btn btn-primary btn-lg" onClick={() => go(`/play/bot/${next.id}`)}>Play {next.name}</button>}
            <button className="btn btn-ghost" onClick={() => go('/play')}>All bots</button>
          </div>
        </section>

        <section className="card clickable daily-card" onClick={() => go('/puzzles/daily')}>
          <h2>📅 Daily Puzzle</h2>
          <div className="muted">
            {daily?.result === 'solved'
              ? 'Solved today. A new one comes tomorrow.'
              : daily?.result === 'failed'
                ? 'Missed today. Look at the solution, or try again for practice.'
                : `Today's puzzle is waiting. You have ${DAILY_HEARTS} hearts.`}
          </div>
          <div className="row">
            <button className="btn btn-primary" onClick={(e) => { e.stopPropagation(); go('/puzzles/daily'); }}>{daily?.result ? 'Open' : 'Solve it'}</button>
            <button className="btn btn-ghost" onClick={(e) => { e.stopPropagation(); go('/puzzles/rated'); }}>Rated puzzles</button>
          </div>
        </section>

        <section className="card">
          <h2>Your rating</h2>
          <div className="rating-big">
            {Math.round(p.rating.r)}
            {isProvisional(p.rating) && <span className="muted" title="Your rating settles after a few games">?</span>}
          </div>
          <div className="muted">
            {games.length === 0 ? 'Play a bot to start your rating.' : `${games.length} bot game${games.length === 1 ? '' : 's'} · ${wins} won`}
          </div>
          <div className="puzzle-rating-line">
            <Icon.puzzle /> Puzzles <b>{Math.round(p.puzzles.rating.r)}</b>
            <span className="muted small">{p.puzzles.solved + p.puzzles.failed ? `· ${p.puzzles.solved} of ${p.puzzles.solved + p.puzzles.failed} solved` : '· not started'}</span>
          </div>
        </section>

        {last && (
          <section className="card clickable" onClick={() => go(`/review/${last.id}`)}>
            <h2><Icon.review /> {last.review ? 'Your last game' : 'Review your last game'}</h2>
            <div className="last-game">
              {lastBot ? <Avatar bot={lastBot} size={40} /> : <Avatar label="⇄" size={40} />}
              <div className="grow">
                <div>{lastBot ? `vs ${lastBot.name}` : 'Friend game'} · {last.result.winner === null ? 'Draw' : last.mode === 'friend' ? (last.result.winner === 'w' ? 'White won' : 'Black won') : last.result.winner === last.userColor ? 'Won' : 'Lost'}</div>
                <div className="muted small">{lastAcc !== null && lastAcc !== undefined ? `Accuracy ${lastAcc.toFixed(1)}` : 'Remy walks you through the key moments.'}</div>
              </div>
            </div>
          </section>
        )}

        <section className="card clickable" onClick={() => go('/play/friend')}>
          <h2><Icon.friend /> Play a Friend</h2>
          <p className="muted">Two players, one device. Pass it after each move.</p>
        </section>

        <section className="card card-wide">
          <h2>Coming next</h2>
          <ul className="coming">
            {COMING.map(([title, text, phase]) => (
              <li key={title}>
                <span className="phase">Phase {phase}</span>
                <b>{title}</b>
                <span className="muted"> {text}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
