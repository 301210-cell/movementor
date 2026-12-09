// The lesson player: Remy explains, then you make the moves (App Map: interactive board plus voice).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PieceSymbol, Square } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import { Board } from '../components/Board';
import { PromotionPicker } from '../components/GameParts';
import { Icon } from '../components/Icons';
import { CoachBubble, Remy, type Mood } from '../coach/Remy';
import { speak, stopSpeaking } from '../coach/voice';
import { sounds } from '../chess/sounds';
import { needsPromotion } from '../chess/game';
import { checkGoal, destsFor, lessonChess, starMove, starPiece, starTargets } from '../lessons/logic';
import { STAGE0, STARTER_AFTER, lessonById } from '../lessons/stage0';
import { miniById } from '../lessons/mini';
import { LEAK_INFO, type LeakKey } from '../weak/skills';
import type { Lesson, LessonShape, Step } from '../lessons/types';
import { completeLesson, lessonShown, useProgress } from '../store/progress';
import { go } from '../router';

const BRUSH: Record<LessonShape['color'], string> = { green: 'green', red: 'red', orange: 'yellow', blue: 'blue' };

export function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function toShapes(list: LessonShape[] = []): DrawShape[] {
  return list.map((s) => ({ orig: s.from as Square, dest: s.to as Square | undefined, brush: BRUSH[s.color] }));
}

export function LessonPage({ id }: { id: string }) {
  const lesson = lessonById(id) ?? miniById(id);
  if (!lesson) {
    return (
      <div className="page">
        <h1>Lesson not found</h1>
        <button className="btn btn-primary" onClick={() => go('/learn')}>Back to Learn</button>
      </div>
    );
  }
  return <LessonPlayer key={lesson.id} lesson={lesson} />;
}

function LessonPlayer({ lesson }: { lesson: Lesson }) {
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  useEffect(() => () => stopSpeaking(), []);

  const next = () => {
    if (index + 1 < lesson.steps.length) setIndex(index + 1);
    else {
      completeLesson(lesson.id, isMini(lesson));
      // A finished mini-lesson counts as Remy's advice for every leak it covers.
      for (const [key, info] of Object.entries(LEAK_INFO)) if (info.lesson === lesson.id) lessonShown(key as LeakKey);
      setFinished(true);
      sounds.fanfare();
      speak(lesson.finish);
    }
  };

  if (finished) return <LessonDone lesson={lesson} onReplay={() => { setFinished(false); setIndex(0); }} />;
  return (
    <StepView
      key={index}
      lesson={lesson}
      index={index}
      step={lesson.steps[index]}
      onNext={next}
      onBack={index > 0 ? () => setIndex(index - 1) : undefined}
    />
  );
}

interface Feedback {
  text: string;
  good: boolean;
}

function StepView({ lesson, index, step, onNext, onBack }: { lesson: Lesson; index: number; step: Step; onNext: () => void; onBack?: () => void }) {
  const settings = useProgress().settings;
  const [fen, setFen] = useState(step.fen);
  const [lastMove, setLastMove] = useState<[string, string] | undefined>();
  const [ready, setReady] = useState(!step.play?.length);
  const [busy, setBusy] = useState(false);
  const [solved, setSolved] = useState(step.kind === 'info');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [wrongSquare, setWrongSquare] = useState<string | null>(null);
  const [tried, setTried] = useState<number[]>([]);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const [pieceSq, setPieceSq] = useState(() => (step.kind === 'stars' ? starPiece(step.fen) : ''));
  const [left, setLeft] = useState<string[]>(() => (step.kind === 'stars' ? starTargets(step.fen, step.stars, step.onlyStars) : []));
  const [count, setCount] = useState(0);
  const [redraw, setRedraw] = useState(0);
  // Quiz answers in a fresh order each time, so the right one is not always in the same place.
  const [order] = useState(() => shuffled(step.kind === 'quiz' ? step.options.map((_, i) => i) : []));
  const taskFen = useRef(step.fen);

  // Speak the step, then play any scripted opponent moves.
  useEffect(() => {
    speak(step.say);
    if (!step.play?.length) return;
    let f = step.fen;
    const timers = step.play.map((uci, i) =>
      setTimeout(() => {
        const c = lessonChess(f);
        const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        f = c.fen();
        setFen(f);
        setLastMove([m.from, m.to]);
        sounds.move();
        if (i === step.play!.length - 1) {
          taskFen.current = f;
          setReady(true);
        }
      }, 900 + i * 700),
    );
    return () => timers.forEach(clearTimeout);
  }, [step]);

  const tell = (text: string, good: boolean) => {
    setFeedback({ text, good });
    speak(text);
  };

  const chess = useMemo(() => lessonChess(fen), [fen]);
  const interactive = ready && !solved && !busy && (step.kind === 'move' || step.kind === 'stars');

  const dests = useMemo(() => {
    if (!interactive) return new Map<string, string[]>();
    return step.kind === 'stars' ? destsFor(chess, pieceSq) : destsFor(chess);
  }, [chess, interactive, pieceSq, step.kind]);

  const marks = useMemo(() => {
    const m = new Map<string, string>();
    for (const sq of step.marks ?? []) m.set(sq, 'mark');
    if (step.showMoves) {
      for (const d of destsFor(lessonChess(step.fen), step.showMoves).get(step.showMoves) ?? []) m.set(d, 'dot');
    }
    if (step.kind === 'stars') for (const t of left) m.set(t, chess.get(t as Square) ? 'target' : 'star');
    if (step.kind === 'square' && solved) m.set(step.answer, 'good');
    if (wrongSquare) m.set(wrongSquare, 'bad');
    return m;
  }, [step, left, chess, solved, wrongSquare]);

  const shapes = useMemo(() => toShapes(step.shapes), [step.shapes]);

  const finishTask = (text: string) => {
    setSolved(true);
    sounds.correct();
    tell(text, true);
  };

  const play = (from: string, to: string, promotion?: PieceSymbol) => {
    if (step.kind === 'stars') {
      const { fen: f, move } = starMove(fen, from, to, promotion ?? 'q');
      setFen(f);
      setLastMove([from, to]);
      setPieceSq(to);
      const n = count + 1;
      setCount(n);
      const hit = left.includes(to);
      const rest = left.filter((t) => t !== to);
      setLeft(rest);
      if (rest.length === 0) {
        finishTask(n <= step.par ? step.done : `${step.done} You used ${n} moves. It can be done in ${step.par}.`);
      } else if (hit) sounds.star();
      else if (move.captured) sounds.capture();
      else sounds.move();
      return;
    }
    if (step.kind !== 'move') return;
    const before = lessonChess(fen);
    const after = lessonChess(fen);
    let move;
    try {
      move = after.move({ from, to, promotion });
    } catch {
      setRedraw((n) => n + 1);
      return;
    }
    setFen(after.fen());
    setLastMove([move.from, move.to]);
    const res = checkGoal(step.goal, before, move, after);
    if (res.ok) {
      finishTask(step.done);
      return;
    }
    sounds.wrong();
    const msg = step.wrong?.[move.lan] ?? step.wrong?.[res.reason] ?? step.wrong?.other ?? `Not quite. ${step.hint}`;
    tell(msg, false);
    setBusy(true);
    setTimeout(() => {
      setFen(taskFen.current);
      setLastMove(undefined);
      setBusy(false);
    }, 1500);
  };

  const onMove = (from: string, to: string) => {
    if (needsPromotion(chess, from as Square, to as Square)) setPromo({ from, to });
    else play(from, to);
  };

  const onSelect = (sq: string) => {
    if (step.kind !== 'square' || solved) return;
    if (sq === step.answer) {
      setWrongSquare(null);
      finishTask(step.done);
    } else {
      setWrongSquare(sq);
      sounds.wrong();
      tell(`That's ${sq}. ${step.hint}`, false);
    }
  };

  const choose = (i: number) => {
    if (step.kind !== 'quiz' || solved) return;
    const opt = step.options[i];
    if (opt.correct) finishTask(opt.why);
    else {
      setTried((t) => [...t, i]);
      sounds.wrong();
      tell(opt.why, false);
    }
  };

  const hint = () => {
    if (step.kind === 'move' || step.kind === 'stars' || step.kind === 'square') tell(step.hint, true);
  };

  const retryStars = () => {
    if (step.kind !== 'stars') return;
    setFen(step.fen);
    setLastMove(undefined);
    setPieceSq(starPiece(step.fen));
    setLeft(starTargets(step.fen, step.stars, step.onlyStars));
    setCount(0);
    setSolved(false);
    setFeedback(null);
  };

  // Enter or the right arrow goes on once the step is done.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'Enter' || e.key === 'ArrowRight') && solved) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [solved, onNext]);

  const mood: Mood = feedback ? (feedback.good ? (solved ? 'cheer' : 'happy') : 'think') : step.kind === 'info' ? 'happy' : 'happy';
  const progress = ((index + (solved ? 1 : 0)) / lesson.steps.length) * 100;

  return (
    <div className="game lesson">
      <div className="board-col">
        <div className="lesson-top">
          <span className="lesson-label">{isMini(lesson) ? 'Mini-lesson' : `Lesson ${lesson.num}`} · {lesson.title}</span>
          <span className="muted small">{index + 1} / {lesson.steps.length}</span>
        </div>
        <div className="board-wrap">
          <Board
            fen={fen}
            orientation="white"
            turnColor={chess.turn() === 'w' ? 'white' : 'black'}
            movableColor={interactive ? 'white' : undefined}
            dests={dests}
            lastMove={lastMove}
            check={chess.inCheck()}
            showDests={settings.showDests}
            coordinates
            animation={settings.animation}
            shapes={shapes}
            marks={marks}
            onMove={onMove}
            onSelect={onSelect}
            redraw={redraw}
          />
          {promo && (
            <PromotionPicker
              color="w"
              onPick={(p: PieceSymbol) => {
                const m = promo;
                setPromo(null);
                play(m.from, m.to, p);
              }}
              onCancel={() => {
                setPromo(null);
                setRedraw((n) => n + 1);
              }}
            />
          )}
        </div>
      </div>

      <aside className="side-panel lesson-panel">
        <div className="lesson-head">
          <button className="icon-btn" onClick={() => go(isMini(lesson) ? '/stats' : '/learn')} aria-label="Leave lesson" title="Leave lesson"><Icon.close /></button>
          <div className="progress-bar" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
            <div style={{ width: `${progress}%` }} />
          </div>
        </div>

        <CoachBubble text={step.say} mood={mood}>
          {feedback && <div className={`coach-feedback ${feedback.good ? 'good' : 'bad'}`}>{feedback.text}</div>}
          {step.kind === 'stars' && (
            <div className="muted small">Moves: {count} · Can be done in {step.par}</div>
          )}
        </CoachBubble>

        {step.kind === 'quiz' && (
          <div className="quiz">
            {order.map((i) => step.options[i]).map((o, k) => (
              <button
                key={o.text}
                className={`btn quiz-option ${solved && o.correct ? 'right' : ''} ${tried.includes(order[k]) ? 'wrong' : ''}`}
                disabled={solved || tried.includes(order[k])}
                onClick={() => choose(order[k])}
              >
                {o.text}
              </button>
            ))}
          </div>
        )}

        <div className="lesson-actions">
          {onBack && <button className="btn btn-ghost" onClick={onBack}><Icon.prev /> Back</button>}
          {!solved && step.kind !== 'info' && step.kind !== 'quiz' && (
            <button className="btn btn-ghost" onClick={hint}><Icon.bulb /> Hint</button>
          )}
          {solved && step.kind === 'stars' && count > step.par && (
            <button className="btn btn-ghost" onClick={retryStars}><Icon.retry /> Try again</button>
          )}
          {solved && (
            <button className="btn btn-primary" onClick={onNext}>
              {index + 1 === lesson.steps.length ? 'Finish' : step.kind === 'info' ? 'Next' : 'Continue'} <Icon.next />
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}

const isMini = (l: Lesson) => l.id.startsWith('mini-');

function LessonDone({ lesson, onReplay }: { lesson: Lesson; onReplay: () => void }) {
  if (isMini(lesson)) return <MiniDone lesson={lesson} onReplay={onReplay} />;
  const next = STAGE0[lesson.num];
  return (
    <div className="page lesson-done">
      <Remy mood="cheer" size={150} />
      <h1>Lesson {lesson.num} complete!</h1>
      <p className="lead">{lesson.finish}</p>
      <div className="lesson-done-actions">
        {lesson.id === STARTER_AFTER && (
          <button className="btn btn-gold" onClick={() => go('/play/starter')}>Play your first game</button>
        )}
        {next && (
          <button className={`btn ${lesson.id === STARTER_AFTER ? 'btn-ghost' : 'btn-primary'}`} onClick={() => go(`/learn/${next.id}`)}>
            Next: {next.title}
          </button>
        )}
        {!next && <button className="btn btn-primary" onClick={() => go('/play')}>Play the bots</button>}
        <button className="btn btn-ghost" onClick={onReplay}><Icon.retry /> Replay</button>
        <button className="btn btn-ghost" onClick={() => go('/learn')}>All lessons</button>
      </div>
    </div>
  );
}

/** End of a coach mini-lesson: practise the idea with puzzles, or go back to your weak spots. */
function MiniDone({ lesson, onReplay }: { lesson: Lesson; onReplay: () => void }) {
  const leak = Object.entries(LEAK_INFO).find(([, info]) => info.lesson === lesson.id && info.puzzles);
  return (
    <div className="page lesson-done">
      <Remy mood="cheer" size={120} />
      <h1>{lesson.title}: done!</h1>
      <p className="lead">{lesson.finish}</p>
      <div className="lesson-done-actions">
        {leak && (
          <button className="btn btn-primary" onClick={() => go(`/puzzles/theme/${leak[0]}?back=${encodeURIComponent('/stats')}`)}>
            Practise it: 3 puzzles
          </button>
        )}
        <button className={`btn ${leak ? 'btn-ghost' : 'btn-primary'}`} onClick={() => go('/stats')}>My weak spots</button>
        <button className="btn btn-ghost" onClick={onReplay}><Icon.retry /> Replay</button>
      </div>
    </div>
  );
}
