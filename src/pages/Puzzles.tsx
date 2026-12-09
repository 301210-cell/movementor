// Puzzles (App Map section 10): Rated, Daily Puzzle with hearts, Puzzle Rush and Custom.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import { Board } from '../components/Board';
import { PromotionPicker } from '../components/GameParts';
import { Icon } from '../components/Icons';
import { CoachBubble } from '../coach/Remy';
import { speak, stopSpeaking } from '../coach/voice';
import { colorName, legalDests } from '../chess/game';
import { sounds } from '../chess/sounds';
import { go } from '../router';
import {
  getProgress, recordPracticePuzzle, recordRatedPuzzle, recordRush, setDailyPuzzle, todayLog, updateDaily, useProgress,
} from '../store/progress';
import { findPuzzle, loadIndex, pickPuzzle, seeded, type Puzzle, type PuzzleIndex } from '../puzzles/data';
import {
  DAILY_HEARTS, RUSH_MODES, RUSH_STRIKES, dailyTarget, rushTarget, targetSeconds, today, type RushMode,
} from '../puzzles/logic';
import { THEME_GROUPS, shownThemes, themeName } from '../puzzles/themes';
import { useSolver, type SolverOptions } from '../puzzles/useSolver';
import { LEAK_INFO, isTag, leaks, weakPuzzleThemes } from '../weak/skills';
import { TAG_NAME } from '../weak/words';
import { isDue } from '../weak/memory';
import { PLAN_PUZZLES } from '../habit/habit';

const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;
const LOAD_ERROR = 'The puzzles could not be loaded. Connect to the internet once so the app can save them for offline use.';

// ---------------------------------------------------------------- hub

export function PuzzlesHub() {
  const p = useProgress();
  const pz = p.puzzles;
  const daily = pz.daily[today()];
  const last = pz.history.length >= 2 ? pz.history[pz.history.length - 1].r - pz.history[pz.history.length - 2].r : null;
  const memDue = p.weak.cards.filter((c) => isDue(c, Date.now())).length;
  return (
    <div className="page puzzles-hub">
      <h1>Puzzles</h1>
      <p className="muted">Short tactics where one move wins. Doing a few every day is the fastest way to stop missing them in games.</p>
      <div className="puzzle-cards">
        <button className="card puzzle-card pc-rated" onClick={() => go('/puzzles/rated')}>
          <span className="pc-icon"><Icon.puzzle /></span>
          <span className="pc-body">
            <span className="pc-title">Rated puzzles</span>
            <span className="pc-text">Puzzles at your level. Solve them to raise your puzzle rating.</span>
          </span>
          <span className="pc-stat">
            <span className="pc-big">{Math.round(pz.rating.r)}</span>
            {last !== null && <span className={last >= 0 ? 'up' : 'down'}>{last >= 0 ? '+' : ''}{last}</span>}
          </span>
        </button>
        <button className="card puzzle-card pc-daily" onClick={() => go('/puzzles/daily')}>
          <span className="pc-icon">📅</span>
          <span className="pc-body">
            <span className="pc-title">Daily Puzzle</span>
            <span className="pc-text">One special puzzle a day, with {DAILY_HEARTS} hearts.</span>
          </span>
          <span className="pc-stat">
            {daily?.result === 'solved' ? <span className="chip good">Solved</span> : daily?.result === 'failed' ? <span className="chip bad">Missed</span> : <span className="chip">New</span>}
          </span>
        </button>
        <button className="card puzzle-card pc-rush" onClick={() => go('/puzzles/rush')}>
          <span className="pc-icon">⚡</span>
          <span className="pc-body">
            <span className="pc-title">Puzzle Rush</span>
            <span className="pc-text">Solve as many as you can. They get harder; {RUSH_STRIKES} misses and you're out.</span>
          </span>
          <span className="pc-stat"><span className="pc-big">{Math.max(pz.rush.best['3'], pz.rush.best['5'], pz.rush.best.survival)}</span><span className="muted small">best</span></span>
        </button>
        <button className="card puzzle-card pc-custom" onClick={() => go('/puzzles/custom')}>
          <span className="pc-icon">🎯</span>
          <span className="pc-body">
            <span className="pc-title">Custom</span>
            <span className="pc-text">Pick themes like forks or mate in 2, and a difficulty. Free hints, no rating.</span>
          </span>
        </button>
        <button className="card puzzle-card pc-mistakes" onClick={() => go('/puzzles/mistakes')}>
          <span className="pc-icon">🧠</span>
          <span className="pc-body">
            <span className="pc-title">My Mistakes</span>
            <span className="pc-text">The positions from your own games where you went wrong. They come back until you get them right.</span>
          </span>
          <span className="pc-stat">
            {memDue > 0 ? <><span className="pc-big">{memDue}</span><span className="muted small">due</span></> : <span className="chip">{p.weak.cards.length ? 'Up to date' : 'Empty'}</span>}
          </span>
        </button>
      </div>
      <p className="muted small credit">Puzzles from the free Lichess puzzle database (public domain). Every solution was checked by Stockfish.</p>
    </div>
  );
}

// ---------------------------------------------------------------- shared screen

function PuzzleScreen(props: {
  title: string;
  puzzle: Puzzle | null;
  solver: ReturnType<typeof useSolver>;
  head?: ReactNode;
  children?: ReactNode;
  back?: string;
  error?: string;
  /** Show the puzzle's rating and themes (after it is over). */
  reveal: boolean;
}) {
  const { puzzle, solver: s } = props;
  const settings = useProgress().settings;
  // While a puzzle loads the board is empty, which chess.js will not load: use a start board for
  // the move helpers then (nothing can move until the puzzle is there).
  const chess = useMemo(() => {
    try {
      return new Chess(s.fen);
    } catch {
      return new Chess();
    }
  }, [s.fen]);
  const dests = useMemo(() => legalDests(chess), [chess]);
  const orientation = colorName(s.solver);
  const myTurn = s.phase === 'turn';

  // Remy reads his lines aloud when the voice is on.
  useEffect(() => {
    if (s.text && s.phase !== 'intro') speak(s.text);
  }, [s.text, s.phase]);
  useEffect(() => () => stopSpeaking(), []);

  const themes = puzzle ? shownThemes(puzzle.themes) : [];
  return (
    <div className="game puzzle-screen">
      <div className="board-col">
        <div className="puzzle-strip">
          <span className={`turn-dot ${s.solver}`} />
          <span className="grow">
            {s.phase === 'solved' ? 'Solved!' : s.phase === 'failed' || s.phase === 'showing' ? 'Puzzle over' : `${s.solver === 'w' ? 'White' : 'Black'} to move`}
          </span>
          {props.reveal && puzzle && <span className="chip">Rated {puzzle.rating}</span>}
        </div>
        <div className="board-wrap">
          <Board
            fen={s.fen}
            orientation={orientation}
            turnColor={colorName(chess.turn())}
            movableColor={myTurn ? orientation : undefined}
            dests={dests}
            lastMove={s.lastMove}
            check={chess.inCheck()}
            showDests={settings.showDests}
            coordinates={settings.coordinates}
            animation={settings.animation}
            shapes={s.shapes}
            marks={s.marks}
            onMove={(f, t) => s.tryMove(f, t)}
            redraw={s.redraw}
          />
          {s.promo && <PromotionPicker color={s.solver} onPick={(p) => s.pickPromo(p)} onCancel={s.cancelPromo} />}
        </div>
      </div>
      <aside className="side-panel has-coach puzzle-panel">
        <div className="review-head">
          <button className="icon-btn" onClick={() => go(props.back ?? '/puzzles')} aria-label="Back to puzzles"><Icon.prev /></button>
          <div className="grow"><div className="chat-name">{props.title}</div></div>
          {props.head}
        </div>
        {props.error ? (
          <CoachBubble text={props.error} mood="think" size={44} />
        ) : (
          <CoachBubble text={s.text || 'Loading a puzzle…'} mood={s.mood} size={44}>
            {props.children}
          </CoachBubble>
        )}
        {props.reveal && themes.length > 0 && (
          <div className="theme-chips">
            {themes.map((t) => <span key={t} className="chip">{themeName(t)}</span>)}
          </div>
        )}
      </aside>
    </div>
  );
}

function SolveButtons({ s, hintLabel, onNext, nextLabel = 'Next puzzle', allowRetry = true, allowSolution = true }: {
  s: ReturnType<typeof useSolver>;
  hintLabel?: string;
  onNext?: () => void;
  nextLabel?: string;
  allowRetry?: boolean;
  allowSolution?: boolean;
}) {
  const over = s.phase === 'solved' || s.phase === 'failed';
  return (
    <div className="moment-actions">
      {s.phase === 'turn' && hintLabel && (
        <button className="btn btn-ghost btn-sm" onClick={s.hint}><Icon.bulb /> {hintLabel}</button>
      )}
      {s.phase === 'turn' && allowSolution && (
        <button className="btn btn-ghost btn-sm" onClick={s.showSolution}><Icon.eye /> Solution</button>
      )}
      {s.phase === 'failed' && allowRetry && (
        <button className="btn btn-ghost btn-sm" onClick={s.retry}><Icon.retry /> Retry</button>
      )}
      {s.phase === 'failed' && allowSolution && (
        <button className="btn btn-ghost btn-sm" onClick={s.showSolution}><Icon.eye /> Solution</button>
      )}
      {over && onNext && (
        <button className="btn btn-primary btn-sm" onClick={onNext}>{nextLabel} <Icon.next /></button>
      )}
    </div>
  );
}

/** A clock that counts up while `running`. */
function useElapsed(running: boolean, resetKey: unknown) {
  const [secs, setSecs] = useState(0);
  useEffect(() => setSecs(0), [resetKey]);
  useEffect(() => {
    if (!running) return;
    const start = Date.now() - secs * 1000;
    const id = setInterval(() => setSecs(Math.floor((Date.now() - start) / 1000)), 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, resetKey]);
  return secs;
}

// ---------------------------------------------------------------- rated

/** Rated puzzles. In today's plan (plan=true) half the puzzles train weak spots and a counter shows the goal. */
export function PuzzleRated({ plan = false }: { plan?: boolean }) {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [error, setError] = useState('');
  const [change, setChange] = useState<{ before: number; after: number } | null>(null);
  const [n, setN] = useState(0);

  useEffect(() => {
    let live = true;
    const p = getProgress();
    const pz = p.puzzles;
    setChange(null);
    // About 1 in 3 rated puzzles trains one of your weak spots (App Map section 9: "the puzzle mix").
    const weak = Math.random() < (plan ? 0.5 : 0.33) ? weakPuzzleThemes(leaks(p.weak.events, p.weak.habits, Date.now())) : [];
    pickPuzzle({ target: pz.rating.r, spread: 75, seen: new Set(pz.seen), themes: weak })
      .then((p) => live && (p ? setPuzzle(p) : setError(LOAD_ERROR)))
      .catch(() => live && setError(LOAD_ERROR));
    return () => {
      live = false;
    };
  }, [n]);

  const opts: SolverOptions = {
    wrong: 'fail',
    hintIsMiss: true,
    onResult: (solved, info) => {
      if (!puzzle) return;
      setChange(recordRatedPuzzle(puzzle, solved && info.clean));
    },
  };
  const s = useSolver(puzzle, opts);
  const secs = useElapsed(s.phase === 'turn' || s.phase === 'reply', puzzle);
  const target = puzzle ? targetSeconds(puzzle) : 30;
  const prog = useProgress();
  const rating = prog.puzzles.rating.r;
  const diff = change ? Math.round(change.after) - Math.round(change.before) : 0;
  const day = todayLog(prog);
  const goal = day.plan?.puzzles ?? PLAN_PUZZLES;

  return (
    <PuzzleScreen
      title="Rated puzzles"
      puzzle={puzzle}
      solver={s}
      error={error}
      reveal={!!change}
      head={
        <div className="puzzle-rating">
          <span className="pc-big">{Math.round(rating)}</span>
          {change && <span className={diff >= 0 ? 'up' : 'down'}>{diff >= 0 ? '+' : ''}{diff}</span>}
          {plan && <span className={`plan-count ${day.puzzles >= goal ? 'done' : ''}`}>{day.puzzles >= goal ? '✓ plan done' : `${day.puzzles} of ${goal} today`}</span>}
        </div>
      }
    >
      {(s.phase === 'turn' || s.phase === 'reply') && (
        <div className={`puzzle-clock ${secs > target ? 'late' : ''}`}>{fmtClock(secs)} <span className="muted">· goal {fmtClock(target)}</span></div>
      )}
      <SolveButtons s={s} hintLabel="Hint (a miss)" onNext={() => setN((k) => k + 1)} />
    </PuzzleScreen>
  );
}

// ---------------------------------------------------------------- daily

export function PuzzleDaily() {
  const date = today();
  const p = useProgress();
  const entry = p.puzzles.daily[date];
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [error, setError] = useState('');
  const [hearts, setHearts] = useState(entry?.result ? entry.hearts : DAILY_HEARTS);
  const heartsRef = useRef(hearts);
  heartsRef.current = hearts;
  const [replay, setReplay] = useState(0);

  useEffect(() => {
    let live = true;
    const pz = getProgress().puzzles;
    const saved = pz.daily[date];
    const load = saved
      ? findPuzzle(saved.id, saved.rating)
      : pickPuzzle({ target: dailyTarget(pz.rating.r), spread: 100, seen: new Set(pz.seen), rng: seeded(date) }).then((pick) => {
          if (pick) setDailyPuzzle(date, pick.id, pick.rating, DAILY_HEARTS);
          return pick;
        });
    load.then((x) => live && (x ? setPuzzle(x) : setError(LOAD_ERROR))).catch(() => live && setError(LOAD_ERROR));
    return () => {
      live = false;
    };
  }, [date]);

  const done = entry?.result;
  const loseHeart = () => {
    const h = Math.max(0, heartsRef.current - 1);
    setHearts(h);
    if (!done) updateDaily(date, { hearts: h });
    return h > 0;
  };
  const s = useSolver(replay >= 0 ? puzzle : null, {
    wrong: 'takeback',
    onWrong: loseHeart,
    onHint: () => {
      if (heartsRef.current <= 1) return false;
      loseHeart();
    },
    onResult: (solved) => {
      if (!puzzle || done) return;
      updateDaily(date, { result: solved ? 'solved' : 'failed', hearts: heartsRef.current });
      recordPracticePuzzle(puzzle, solved);
    },
  });

  return (
    <PuzzleScreen
      title="Daily Puzzle"
      puzzle={puzzle}
      solver={s}
      error={error}
      reveal={s.phase === 'solved' || s.phase === 'failed'}
      head={<div className="hearts" aria-label={`${hearts} hearts`}>{Array.from({ length: DAILY_HEARTS }, (_, i) => <span key={i} className={i < hearts ? 'on' : ''}>♥</span>)}</div>}
    >
      {done && s.phase === 'turn' && (
        <div className="muted small">You already {done === 'solved' ? 'solved' : 'tried'} today's puzzle. This is just for practice. A new one comes tomorrow.</div>
      )}
      <SolveButtons
        s={s}
        hintLabel={hearts > 1 ? 'Hint (−1 heart)' : undefined}
        allowRetry={false}
        onNext={() => {
          setHearts(DAILY_HEARTS);
          setPuzzle((x) => (x ? { ...x } : x));
          setReplay((k) => k + 1);
        }}
        nextLabel="Play it again"
      />
    </PuzzleScreen>
  );
}

// ---------------------------------------------------------------- rush

export function PuzzleRush({ mode }: { mode?: string }) {
  const p = useProgress();
  const m = (mode && mode in RUSH_MODES ? mode : null) as RushMode | null;
  if (!m) {
    return (
      <div className="page narrow">
        <button className="btn btn-ghost btn-sm back-link" onClick={() => go('/puzzles')}><Icon.prev /> Puzzles</button>
        <h1>Puzzle Rush</h1>
        <p className="muted">Puzzles start easy and get harder with each one. {RUSH_STRIKES} wrong moves end the run. Rush does not change your puzzle rating.</p>
        <div className="rush-modes">
          {(Object.keys(RUSH_MODES) as RushMode[]).map((k) => (
            <button key={k} className="card rush-mode" onClick={() => go(`/puzzles/rush/${k}`)}>
              <span className="pc-title">{RUSH_MODES[k].label}</span>
              <span className="muted small">{k === 'survival' ? 'No clock' : 'Beat the clock'}</span>
              <span className="pc-big">{p.puzzles.rush.best[k]}</span>
              <span className="muted small">your best</span>
            </button>
          ))}
        </div>
      </div>
    );
  }
  return <RushRun key={m} mode={m} />;
}

function RushRun({ mode }: { mode: RushMode }) {
  const limit = RUSH_MODES[mode].seconds;
  const [index, setIndex] = useState(0);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [error, setError] = useState('');
  const [score, setScore] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [over, setOver] = useState<null | { best: boolean; why: string }>(null);
  const seen = useRef(new Set<string>());
  const startedAt = useRef(Date.now());
  const ended = useRef(false);
  const [left, setLeft] = useState(limit ?? 0);

  useEffect(() => {
    if (over) return;
    let live = true;
    pickPuzzle({ target: rushTarget(index), spread: 60, seen: seen.current })
      .then((x) => {
        if (!live) return;
        if (!x) return setError(LOAD_ERROR);
        seen.current.add(x.id);
        setPuzzle(x);
      })
      .catch(() => live && setError(LOAD_ERROR));
    return () => {
      live = false;
    };
  }, [index, over]);

  const finish = (why: string, finalScore: number) => {
    if (ended.current) return;
    ended.current = true;
    setOver({ best: recordRush(mode, finalScore), why });
    sounds.end();
  };

  useEffect(() => {
    if (!limit || over) return;
    const id = setInterval(() => {
      const l = limit - (Date.now() - startedAt.current) / 1000;
      setLeft(l);
      if (l <= 0) finish("Time's up!", score);
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limit, over, score]);

  const s = useSolver(over ? null : puzzle, {
    wrong: 'strike',
    onResult: (solved) => {
      if (!puzzle) return;
      recordPracticePuzzle(puzzle, solved);
      setResults((r) => [...r, solved]);
      const sc = score + (solved ? 1 : 0);
      const st = strikes + (solved ? 0 : 1);
      setScore(sc);
      setStrikes(st);
      setTimeout(() => {
        if (ended.current) return;
        if (st >= RUSH_STRIKES) finish(`${RUSH_STRIKES} misses: the run is over.`, sc);
        else setIndex((i) => i + 1);
      }, solved ? 500 : 1500);
    },
  });

  if (over) {
    return (
      <div className="page narrow rush-over">
        <h1>Puzzle Rush: {RUSH_MODES[mode].label}</h1>
        <div className="card">
          <CoachBubble text={`${over.why} You solved ${score}.${over.best ? ' That is a new personal best!' : ''}`} mood={over.best ? 'cheer' : 'happy'} size={52} />
          <div className="rush-dots">{results.map((ok, i) => <span key={i} className={ok ? 'ok' : 'miss'}>{ok ? '✓' : '✗'}</span>)}</div>
          <div className="modal-actions">
            <button className="btn btn-primary" onClick={() => go(`/puzzles/rush/${mode}?again=${Date.now()}`)}>Play again</button>
            <button className="btn btn-ghost" onClick={() => go('/puzzles/rush')}>Other modes</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <PuzzleScreen
      title={`Puzzle Rush · ${RUSH_MODES[mode].label}`}
      puzzle={puzzle}
      solver={s}
      error={error}
      reveal={false}
      back="/puzzles/rush"
      head={
        <div className="rush-head">
          {limit && <span className={`puzzle-clock ${left < 20 ? 'late' : ''}`}>{fmtClock(left)}</span>}
          <span className="pc-big">{score}</span>
        </div>
      }
    >
      <div className="rush-strikes" aria-label={`${strikes} of ${RUSH_STRIKES} misses`}>
        {Array.from({ length: RUSH_STRIKES }, (_, i) => <span key={i} className={i < strikes ? 'on' : ''}>✗</span>)}
        <span className="muted small">Puzzle {index + 1}</span>
      </div>
      <div className="moment-actions">
        <button className="btn btn-ghost btn-sm" onClick={() => finish('You ended the run.', score)}>End run</button>
      </div>
    </PuzzleScreen>
  );
}

// ---------------------------------------------------------------- custom

const RATINGS = Array.from({ length: 18 }, (_, i) => 400 + i * 100);

export function PuzzleCustom({ query }: { query: URLSearchParams }) {
  const picked = (query.get('themes') ?? '').split(',').filter(Boolean);
  const min = Number(query.get('min') ?? 0);
  const max = Number(query.get('max') ?? 0);
  const failedOnly = query.get('failed') === '1';
  const run = query.get('go') === '1';
  if (run) return <CustomRun key={query.toString()} themes={picked} min={min || 400} max={max || 2100} failedOnly={failedOnly} />;
  return <CustomSetup initial={picked} min={min || 400} max={max || 1200} failedOnly={failedOnly} />;
}

function CustomSetup(props: { initial: string[]; min: number; max: number; failedOnly: boolean }) {
  const [themes, setThemes] = useState<string[]>(props.initial);
  const [min, setMin] = useState(props.min);
  const [max, setMax] = useState(props.max);
  const [failedOnly, setFailedOnly] = useState(props.failedOnly);
  const [index, setIndex] = useState<PuzzleIndex | null>(null);
  const failedCount = useProgress().puzzles.failedIds.length;
  useEffect(() => {
    loadIndex().then(setIndex).catch(() => setIndex(null));
  }, []);
  const toggle = (t: string) => setThemes((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t]));
  const start = () => {
    const q = new URLSearchParams({ go: '1', min: String(min), max: String(max) });
    if (themes.length) q.set('themes', themes.join(','));
    if (failedOnly) q.set('failed', '1');
    go(`/puzzles/custom?${q}`);
  };
  return (
    <div className="page narrow custom-setup">
      <button className="btn btn-ghost btn-sm back-link" onClick={() => go('/puzzles')}><Icon.prev /> Puzzles</button>
      <h1>Custom puzzles</h1>
      <p className="muted">Pick the themes you want to practise (none means all) and a difficulty. Hints are free and nothing changes your rating.</p>
      {THEME_GROUPS.map((g) => (
        <div key={g.title} className="theme-group">
          <h3>{g.title}</h3>
          <div className="theme-chips">
            {g.themes.filter((t) => !index || (index.themeCounts[t] ?? 0) > 0).map((t) => (
              <button key={t} className={`chip chip-btn ${themes.includes(t) ? 'on' : ''}`} aria-pressed={themes.includes(t)} onClick={() => toggle(t)}>
                {themeName(t)}
                {index && <span className="chip-count">{index.themeCounts[t]}</span>}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="theme-group">
        <h3>Difficulty</h3>
        <div className="row">
          <label className="select-label">From
            <select value={min} onChange={(e) => { const v = +e.target.value; setMin(v); if (v >= max) setMax(v + 100); }}>
              {RATINGS.slice(0, -1).map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <label className="select-label">to
            <select value={max} onChange={(e) => { const v = +e.target.value; setMax(v); if (v <= min) setMin(v - 100); }}>
              {RATINGS.slice(1).map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
        </div>
      </div>
      <label className="toggle-row">
        <span>Only puzzles I got wrong before <span className="muted small">({failedCount})</span></span>
        <input type="checkbox" checked={failedOnly} onChange={(e) => setFailedOnly(e.target.checked)} disabled={!failedCount} />
        <span className="switch" />
      </label>
      <button className="btn btn-primary btn-lg start-btn" onClick={start}>Start</button>
    </div>
  );
}

function CustomRun(props: { themes: string[]; min: number; max: number; failedOnly: boolean }) {
  // A string, so a re-render with an equal list does not load a new puzzle.
  const themeKey = props.themes.join(',');
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [error, setError] = useState('');
  const [n, setN] = useState(0);
  const [count, setCount] = useState({ ok: 0, total: 0 });

  useEffect(() => {
    let live = true;
    const pz = getProgress().puzzles;
    const load = async () => {
      if (props.failedOnly) {
        const ids = pz.failedIds;
        if (!ids.length) return null;
        return findPuzzle(ids[Math.floor(Math.random() * ids.length)]);
      }
      const mid = (props.min + props.max) / 2;
      return pickPuzzle({ target: mid, spread: (props.max - props.min) / 2, min: props.min, max: props.max, themes: themeKey ? themeKey.split(',') : [], seen: new Set(pz.seen) });
    };
    load()
      .then((x) => live && (x ? setPuzzle(x) : setError(props.failedOnly ? 'No missed puzzles left. Nice work!' : 'No puzzles match those choices. Try more themes or a wider range.')))
      .catch(() => live && setError(LOAD_ERROR));
    return () => {
      live = false;
    };
  }, [n, props.failedOnly, props.min, props.max, themeKey]);

  const s = useSolver(puzzle, {
    wrong: 'takeback',
    onResult: (solved, info) => {
      if (!puzzle) return;
      recordPracticePuzzle(puzzle, solved && info.wrong === 0);
      setCount((c) => ({ ok: c.ok + (solved && info.wrong === 0 && info.hints === 0 ? 1 : 0), total: c.total + 1 }));
    },
  });

  return (
    <PuzzleScreen
      title="Custom puzzles"
      puzzle={puzzle}
      solver={s}
      error={error}
      reveal={s.phase === 'solved' || s.phase === 'failed'}
      back={`/puzzles/custom?${new URLSearchParams({ themes: props.themes.join(','), min: String(props.min), max: String(props.max), ...(props.failedOnly ? { failed: '1' } : {}) })}`}
      head={<span className="muted small">{count.ok}/{count.total} first try</span>}
    >
      <SolveButtons s={s} hintLabel="Hint" allowRetry={false} onNext={() => setN((k) => k + 1)} />
    </PuzzleScreen>
  );
}

// ---------------------------------------------------------------- weak-spot practice (Phase 5)

/** A few puzzles on one weak-spot theme, near your puzzle rating, then back where you came from. */
export function PuzzleTheme({ tag, query }: { tag: string; query: URLSearchParams }) {
  const total = Math.max(1, Math.min(10, Number(query.get('n') ?? 3)));
  const back = query.get('back') ?? '/puzzles';
  const info = isTag(tag) ? LEAK_INFO[tag] : undefined;
  const themes = info?.puzzles ?? [];
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [error, setError] = useState('');
  const [n, setN] = useState(0);
  const [score, setScore] = useState({ ok: 0, done: 0 });

  useEffect(() => {
    if (!themes.length) return setError('There are no puzzles for that theme.');
    if (n >= total) return;
    let live = true;
    const pz = getProgress().puzzles;
    pickPuzzle({ target: pz.rating.r, spread: 150, themes, seen: new Set(pz.seen) })
      .then((x) => live && (x ? setPuzzle(x) : setError(LOAD_ERROR)))
      .catch(() => live && setError(LOAD_ERROR));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, tag]);

  const s = useSolver(n < total ? puzzle : null, {
    wrong: 'takeback',
    onResult: (solved, info2) => {
      if (!puzzle) return;
      const clean = solved && info2.wrong === 0 && info2.hints === 0;
      recordPracticePuzzle(puzzle, clean);
      setScore((x) => ({ ok: x.ok + (clean ? 1 : 0), done: x.done + 1 }));
    },
  });
  const name = isTag(tag) ? TAG_NAME[tag] : tag;

  if (n >= total) {
    return (
      <div className="page">
        <h1>{name} practice done</h1>
        <CoachBubble text={`You solved ${score.ok} of ${total} on the first try. ${score.ok === total ? 'Great work!' : 'These ideas come up again and again, so keep at it.'}`} mood={score.ok === total ? 'cheer' : 'happy'} />
        <div className="row">
          <button className="btn btn-primary" onClick={() => go(back)}>Back</button>
          <button className="btn btn-ghost" onClick={() => { setScore({ ok: 0, done: 0 }); setN(0); }}>{total} more</button>
        </div>
      </div>
    );
  }
  return (
    <PuzzleScreen
      title={`${name} practice`}
      puzzle={puzzle}
      solver={s}
      error={error}
      reveal={s.phase === 'solved' || s.phase === 'failed'}
      back={back}
      head={<span className="muted small">{Math.min(score.done + 1, total)} of {total}</span>}
    >
      <SolveButtons s={s} hintLabel="Hint" allowRetry={false} nextLabel={n + 1 >= total ? 'Finish' : 'Next puzzle'} onNext={() => setN((k) => k + 1)} />
    </PuzzleScreen>
  );
}
