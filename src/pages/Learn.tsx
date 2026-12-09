// Learn: the lesson path. Stage 0 now; Stages 1-4 arrive in Phase 7 (App Map section 5).
import { Icon } from '../components/Icons';
import { Avatar } from '../components/GameParts';
import { CoachBubble } from '../coach/Remy';
import { STAGE0, STARTER_AFTER } from '../lessons/stage0';
import { botById } from '../bots/roster';
import { useProgress, type Progress } from '../store/progress';
import { go } from '../router';

const LATER = [
  ['Stage 1', "Don't lose pieces", 'The Safety Check, hanging pieces, mate in 1, basic mates, opening principles.'],
  ['Stage 2', 'Basic tactics', 'Forks, pins, skewers, discovered attacks, trading well, pawn endgames.'],
  ['Stage 3', 'Turning wins into wins', 'Converting, mate in 2-3, planning, rook endgames.'],
  ['Stage 4', 'Thinking deeper', 'Calculation, in-between moves, positional basics, time management.'],
] as const;

export function lessonOpen(p: Progress, index: number): boolean {
  return p.knowsRules || index === 0 || !!p.lessons[STAGE0[index - 1].id];
}

/** The first lesson not yet finished, if any. */
export function nextLesson(p: Progress) {
  return STAGE0.find((l) => !p.lessons[l.id]);
}

export function starterOpen(p: Progress) {
  return p.knowsRules || !!p.lessons[STARTER_AFTER];
}

export function Learn() {
  const p = useProgress();
  const done = STAGE0.filter((l) => p.lessons[l.id]).length;
  const next = nextLesson(p);
  const pip = botById('pip')!;
  const starterPlayed = p.games.some((g) => g.mode === 'practice');

  return (
    <div className="page">
      <h1>Learn</h1>
      <CoachBubble
        mood={done === STAGE0.length ? 'cheer' : 'happy'}
        text={
          done === 0
            ? "Let's start at the very beginning. Each lesson takes about 3 minutes: I explain, then you try it on the board."
            : done === STAGE0.length
              ? 'You finished Learn to Play! Stage 1 arrives in a later phase. Until then, climb the bot ladder.'
              : `Nice progress: ${done} of ${STAGE0.length} lessons done. Next up: ${next?.title}.`
        }
      />

      <section className="stage">
        <div className="stage-head">
          <div>
            <div className="phase">Stage 0</div>
            <h2>Learn to play</h2>
          </div>
          <div className="stage-count">{done} / {STAGE0.length}</div>
        </div>
        <div className="progress-bar"><div style={{ width: `${(done / STAGE0.length) * 100}%` }} /></div>

        <ol className="lesson-path">
          {STAGE0.map((l, i) => {
            const isDone = !!p.lessons[l.id];
            const open = lessonOpen(p, i);
            const current = next?.id === l.id && open;
            return (
              <li key={l.id}>
                <button
                  className={`lesson-node ${isDone ? 'done' : ''} ${current ? 'current' : ''} ${open ? '' : 'locked'}`}
                  disabled={!open}
                  onClick={() => go(`/learn/${l.id}`)}
                >
                  <span className="lesson-num">{isDone ? <Icon.check /> : open ? l.num : <Icon.lock />}</span>
                  <span className="lesson-info">
                    <b>{l.title}</b>
                    <span className="muted small">{l.summary} · {l.minutes} min</span>
                  </span>
                  {current && <span className="btn btn-primary btn-sm">{isDone ? 'Replay' : 'Start'}</span>}
                </button>
                {l.id === STARTER_AFTER && (
                  <button
                    className={`lesson-node starter ${starterOpen(p) ? '' : 'locked'} ${starterPlayed ? 'done' : ''}`}
                    disabled={!starterOpen(p)}
                    onClick={() => go('/play/starter')}
                  >
                    <span className="lesson-num"><Avatar bot={pip} size={34} /></span>
                    <span className="lesson-info">
                      <b>First game: Pip</b>
                      <span className="muted small">King, queen, rooks and bishops against Pip's king, queen and rook. Practice, not rated.</span>
                    </span>
                    {starterOpen(p) && <span className="btn btn-gold btn-sm">{starterPlayed ? 'Play again' : 'Play'}</span>}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <div className="later-stages">
        {LATER.map(([stage, title, text]) => (
          <section key={stage} className="card stage-later">
            <div className="phase">{stage} · Phase 7</div>
            <h3><Icon.lock /> {title}</h3>
            <p className="muted small">{text}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
