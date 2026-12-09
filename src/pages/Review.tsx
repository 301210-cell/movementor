// Game Review (App Map section 11). Summary (accuracy, graph, label counts, the lesson from the
// game), a walkthrough of the key moments with Retry and the best line, and the labelled moves.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { Board } from '../components/Board';
import { Avatar, PlayerBar } from '../components/GameParts';
import { Icon } from '../components/Icons';
import { CoachBubble, type Mood } from '../coach/Remy';
import { speak, stopSpeaking } from '../coach/voice';
import { engine } from '../engine/stockfish';
import { BOTS, type Bot } from '../bots/roster';
import { colorName, legalDests, materialInfo, REASON_TEXT, type Color, type PlyRecord } from '../chess/game';
import { sounds } from '../chess/sounds';
import { go } from '../router';
import { noteReview, setSetting, useProgress, type SavedGame, type Settings } from '../store/progress';
import { reviewFor } from '../weak/queue';
import {
  isError, LABELS, LABEL_INFO, parseGame, sanOf, winPercent,
  type GameReview, type ParsedGame, type ReviewPly,
} from '../review/analysis';
import { commentOn, explainReply, lessonFromGame, namesFor, pickKeyMoments, type KeyMoment } from '../review/moments';
import { loadReview } from '../review/store';
import { EvalGraph, LabelBadge, ReviewMoveList, labelShape } from '../review/parts';
import { lessonById } from '../lessons/stage0';

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const fmtAcc = (a: number | null) => (a === null ? '–' : a.toFixed(1));
const accClass = (a: number | null) => (a === null ? '' : a >= 80 ? 'acc-great' : a >= 60 ? 'acc-good' : a >= 40 ? 'acc-ok' : 'acc-low');

const arrow = (from: string, to: string, brush: string): DrawShape => ({ orig: from as Key, dest: to as Key, brush });
const uciArrow = (uci: string, brush: string) => arrow(uci.slice(0, 2), uci.slice(2, 4), brush);

function opponentName(game: SavedGame, bot?: Bot) {
  return game.mode === 'friend' ? 'Friend game' : bot ? `${bot.name} (${bot.rating})` : 'Bot';
}

function resultFor(game: SavedGame): { word: string; cls: 'win' | 'loss' | 'draw' } {
  const r = game.result;
  if (r.winner === null) return { word: 'Draw', cls: 'draw' };
  if (game.mode === 'friend') return { word: r.winner === 'w' ? 'White won' : 'Black won', cls: 'draw' };
  return r.winner === game.userColor ? { word: 'Won', cls: 'win' } : { word: 'Lost', cls: 'loss' };
}

// ------------------------------------------------------------------ list of games

export function ReviewList() {
  const p = useProgress();
  return (
    <div className="page">
      <h1>Game Review</h1>
      <p className="lead muted">Open any game and Remy will walk you through it: accuracy, the key moments, and what to practise next.</p>
      {p.games.length === 0 ? (
        <div className="card">
          <p>No games yet. Play a game and it will appear here, ready to review.</p>
          <button className="btn btn-primary" onClick={() => go('/play')}>Play a bot</button>
        </div>
      ) : (
        <div className="game-list">
          {p.games.map((g) => {
            const bot = g.botId ? BOTS.find((b) => b.id === g.botId) : undefined;
            const res = resultFor(g);
            const moves = Math.ceil((g.pgn.split('\n\n')[1] ?? '').split(/\s+/).filter((t) => t && !/^\d+\.$/.test(t) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)).length / 2);
            const acc = g.review ? (g.mode === 'friend' ? null : g.review.accuracy[g.userColor]) : undefined;
            return (
              <button key={g.id} className="game-row" onClick={() => go(`/review/${g.id}`)}>
                {bot ? <Avatar bot={bot} size={44} /> : <Avatar label="⇄" size={44} />}
                <div className="grow">
                  <div className="game-row-title">
                    {opponentName(g, bot)}
                    {g.mode === 'practice' && <span className="tag">Practice</span>}
                  </div>
                  <div className="muted small">
                    {new Date(g.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · {moves} move{moves === 1 ? '' : 's'} · {REASON_TEXT[g.result.reason]}
                  </div>
                </div>
                <span className={`result-chip ${res.cls}`}>{res.word}</span>
                <span className={`acc-chip ${accClass(acc ?? null)}`}>
                  {acc === undefined ? <span className="muted small">Review</span> : <><b>{fmtAcc(acc)}</b><span className="muted small">accuracy</span></>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ one game

export function ReviewPage({ id }: { id: string }) {
  const p = useProgress();
  const game = p.games.find((g) => g.id === id);
  if (!game) {
    return (
      <div className="page narrow">
        <h1>Game not found</h1>
        <p className="muted">This game is no longer saved on this device.</p>
        <button className="btn btn-primary" onClick={() => go('/review')}>All games</button>
      </div>
    );
  }
  return <ReviewScreen game={game} settings={p.settings} />;
}

type Tab = 'summary' | 'moments' | 'moves';
type Stage = 'show' | 'retry' | 'best' | 'line';

interface RetryState {
  fen: string;
  lastMove?: [string, string];
  shapes: DrawShape[];
  text: string;
  ok?: boolean;
  busy?: boolean;
  tries: number;
}

function toPlyRecords(plies: ReviewPly[]): PlyRecord[] {
  return plies.map((p) => ({
    san: p.san, from: p.from, to: p.to, color: p.color, fen: p.fenAfter, captured: p.captured, promotion: p.promotion,
    isCheck: /[+#]/.test(p.san), isCastle: p.san.startsWith('O-O'),
  }));
}

function summaryText(game: SavedGame, review: GameReview, side: Color | null, botName: string, moments: number): { text: string; mood: Mood } {
  const more = moments
    ? `Let's look at the ${moments === 1 ? 'moment' : `${moments} moments`} that mattered most.`
    : 'No big mistakes to go over. Nice, clean chess!';
  if (!side) return { text: `White played with ${fmtAcc(review.accuracy.w)}% accuracy and Black with ${fmtAcc(review.accuracy.b)}%. ${more}`, mood: 'happy' };
  const acc = review.accuracy[side];
  const accText = acc === null ? '' : ` Your accuracy was ${Math.round(acc)}%.`;
  if (game.result.winner === null) return { text: `A draw!${accText} ${more}`, mood: 'happy' };
  if (game.result.winner === side) return { text: `Well played, you won!${accText} ${more}`, mood: 'cheer' };
  return { text: `${botName} won this one, but every loss teaches something.${accText} ${more}`, mood: 'think' };
}

function ReviewScreen({ game, settings }: { game: SavedGame; settings: Settings }) {
  const parsed: ParsedGame = useMemo(() => parseGame(game.pgn), [game.pgn]);
  const plies = parsed.plies;
  const n = plies.length;
  const bot = game.botId ? BOTS.find((b) => b.id === game.botId) : undefined;
  const side: Color | null = game.mode === 'friend' ? null : game.userColor;
  const botName = bot?.name ?? 'Your opponent';
  const names = useMemo(() => namesFor(side, botName), [side, botName]);

  // ----- analysis -----
  const [review, setReview] = useState<GameReview | null>(() => loadReview(game.id));
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (review || n === 0) return;
    // Shared with the background weak-spot work: leaving this screen does not throw the work away.
    let live = true;
    const job = reviewFor(game, (d) => live && setDone(d));
    job.promise
      .then((r) => live && setReview(r))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      job.stop();
    };
  }, [review, n, game]);
  useEffect(() => () => stopSpeaking(), []);
  // Looking through a finished review counts for today's plan (and XP).
  useEffect(() => {
    if (review && n > 0) noteReview(game.id);
  }, [review, n, game.id]);

  const moments: KeyMoment[] = useMemo(() => (review ? pickKeyMoments(parsed, review, side, names) : []), [review, parsed, side, names]);
  const lesson = useMemo(
    () => (review && side ? lessonFromGame(parsed, review, side, { otherName: botName, stalemate: game.result.reason === 'stalemate' }) : null),
    [review, parsed, side, botName, game.result.reason],
  );
  const usedFallback = !!review?.lines.some((l) => l.source === 'local' && l.depth > 0);

  // ----- view state -----
  const [tab, setTab] = useState<Tab>('summary');
  const [shown, setShown] = useState(n);
  const [peek, setPeek] = useState(false);
  const [mi, setMi] = useState(0);
  const [stage, setStage] = useState<Stage>('show');
  const [retry, setRetry] = useState<RetryState | null>(null);
  const [linePly, setLinePly] = useState(0);
  const [redraw, setRedraw] = useState(0);
  const [orientation, setOrientation] = useState<'white' | 'black'>(colorName(side ?? 'w'));
  const retryToken = useRef(0);

  const coachArrows = settings.reviewArrows === 'coach' || settings.reviewArrows === 'both';
  const bestArrows = settings.reviewArrows === 'best' || settings.reviewArrows === 'both';

  const moment = moments[mi];
  const mPly = moment ? plies[moment.index] : undefined;

  // The engine's best line from the position before the key moment, as legal moves.
  const bestLine = useMemo(() => {
    if (!review || !moment || !mPly) return [];
    const c = new Chess(mPly.fenBefore);
    const out: { san: string; from: string; to: string; fen: string; color: Color }[] = [];
    for (const uci of review.lines[moment.index].pv.slice(0, 8)) {
      try {
        const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        out.push({ san: mv.san, from: mv.from, to: mv.to, fen: c.fen(), color: mv.color });
      } catch {
        break;
      }
    }
    return out;
  }, [review, moment, mPly]);

  const openMoment = useCallback((k: number) => {
    retryToken.current++;
    setMi(k);
    setStage('show');
    setRetry(null);
    setLinePly(0);
  }, []);

  const goTab = (t: Tab) => {
    retryToken.current++;
    setTab(t);
    setPeek(false);
    if (t === 'moments') openMoment(Math.min(mi, Math.max(0, moments.length - 1)));
  };

  const jump = (ply: number) => {
    setPeek(false);
    setShown(Math.max(0, Math.min(n, ply)));
  };

  // Best line plays itself out.
  useEffect(() => {
    if (tab !== 'moments' || stage !== 'line' || linePly >= bestLine.length) return;
    const t = setTimeout(() => {
      const next = bestLine[linePly];
      if (/[x]/.test(next.san)) sounds.capture();
      else sounds.move();
      setLinePly((k) => k + 1);
    }, linePly === 0 ? 500 : 950);
    return () => clearTimeout(t);
  }, [tab, stage, linePly, bestLine]);

  // Arrow keys step through the moves.
  useEffect(() => {
    if (tab !== 'moves') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'SELECT') return;
      if (e.key === 'ArrowLeft') { setPeek(false); setShown((s) => Math.max(0, s - 1)); }
      else if (e.key === 'ArrowRight') { setPeek(false); setShown((s) => Math.min(n, s + 1)); }
      else if (e.key === 'ArrowUp') { setPeek(false); setShown(0); }
      else if (e.key === 'ArrowDown') { setPeek(false); setShown(n); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, n]);

  // ----- Retry: find a better move yourself -----
  const startRetry = (k = mi) => {
    const target = moments[k];
    if (!target) return;
    const p = plies[target.index];
    retryToken.current++;
    setMi(k);
    setStage('retry');
    setLinePly(0);
    const prev = target.index > 0 ? plies[target.index - 1] : undefined;
    setRetry({
      fen: p.fenBefore,
      lastMove: prev ? [prev.from, prev.to] : undefined,
      shapes: [],
      text: `Your turn: find a better move than ${p.san}.`,
      tries: 0,
    });
  };

  const onRetryMove = async (from: string, to: string) => {
    if (!review || !moment || !mPly || !retry) return;
    const c = new Chess(mPly.fenBefore);
    let mv;
    try {
      mv = c.move({ from, to, promotion: 'q' });
    } catch {
      setRedraw((k) => k + 1);
      return;
    }
    if (mv.captured) sounds.capture();
    else sounds.move();
    const token = ++retryToken.current;
    const tries = retry.tries + 1;
    const tryFen = c.fen();
    const base = { fen: tryFen, lastMove: [from, to] as [string, string], tries };
    const best = review.moves[moment.index].best;
    const bestSan = sanOf(mPly.fenBefore, best);
    const succeed = (text: string) => {
      sounds.correct();
      setRetry({ ...base, shapes: [], text, ok: true });
    };
    if (mv.lan === mPly.lan) {
      sounds.wrong();
      setRetry({ ...base, shapes: [], text: `That's the move from the game. Try something else!` });
      setTimeout(() => token === retryToken.current && setRetry((r) => r && { ...r, fen: mPly.fenBefore, lastMove: undefined, shapes: [] }), 1500);
      return;
    }
    if (mv.lan === best || c.isCheckmate()) return succeed(`Yes! ${mv.san} is the best move.`);
    setRetry({ ...base, shapes: [], text: 'Let me check that…', busy: true });
    const line = await engine().analyse(tryFen, 12, 1500);
    if (token !== retryToken.current) return;
    const winAfter = 100 - winPercent(line);
    if (review.moves[moment.index].winBefore - winAfter <= 5) {
      return succeed(`Good find! ${mv.san} works. The engine's top choice was ${bestSan}.`);
    }
    sounds.wrong();
    const tryPly: ReviewPly = { ...mPly, san: mv.san, lan: mv.lan, from: mv.from, to: mv.to, piece: mv.piece, captured: mv.captured, promotion: mv.promotion, fenAfter: tryFen };
    const why = explainReply(tryPly, line, names)?.text ?? '';
    setRetry({
      ...base,
      shapes: line.best ? [uciArrow(line.best, 'red')] : [],
      text: `Not quite. ${why}${tries >= 2 ? ' Tap "Show best move" if you want to see it.' : ' Try again!'}`,
    });
    setTimeout(() => {
      if (token !== retryToken.current) return;
      setRetry((r) => r && { ...r, fen: mPly.fenBefore, lastMove: undefined, shapes: [] });
    }, 2200);
  };

  // ----- what the board shows -----
  let fen = parsed.startFen;
  let lastMove: [string, string] | undefined;
  let shapes: DrawShape[] = [];
  let movable: Color | undefined;
  let matUpto = n;
  if (tab === 'moves' || !review) {
    const at = review ? shown : n;
    matUpto = at;
    if (peek && review && at > 0 && isError(review.moves[at - 1].label)) {
      const p = plies[at - 1];
      fen = p.fenBefore;
      matUpto = at - 1;
      lastMove = at > 1 ? [plies[at - 2].from, plies[at - 2].to] : undefined;
      shapes = review.moves[at - 1].best ? [uciArrow(review.moves[at - 1].best, 'green')] : [];
    } else {
      fen = at === 0 ? parsed.startFen : plies[at - 1].fenAfter;
      if (at > 0) {
        const p = plies[at - 1];
        lastMove = [p.from, p.to];
        if (review) shapes.push(labelShape(p.to, review.moves[at - 1].label));
      }
      const cur = review?.lines[at];
      if (review && cur?.best && !peek) {
        const punish = at > 0 && isError(review.moves[at - 1].label);
        if (punish && coachArrows) shapes.push(uciArrow(cur.best, 'red'));
        else if (bestArrows) shapes.push(uciArrow(cur.best, 'green'));
      }
    }
  } else if (tab === 'summary') {
    if (n > 0) {
      const p = plies[n - 1];
      fen = p.fenAfter;
      lastMove = [p.from, p.to];
      shapes = [labelShape(p.to, review.moves[n - 1].label)];
    }
  } else if (moment && mPly) {
    const i = moment.index;
    const prev = i > 0 ? plies[i - 1] : undefined;
    if (stage === 'show') {
      fen = mPly.fenAfter;
      matUpto = i + 1;
      lastMove = [mPly.from, mPly.to];
      shapes = [labelShape(mPly.to, moment.label)];
      const reply = review.moves[i].reply;
      if (moment.kind === 'error' && reply && coachArrows) shapes.push(uciArrow(reply, 'red'));
    } else if (stage === 'retry' && retry) {
      fen = retry.fen;
      matUpto = i;
      lastMove = retry.lastMove;
      shapes = retry.shapes;
      if (!retry.busy && !retry.ok && retry.fen === mPly.fenBefore) movable = mPly.color;
    } else if (stage === 'best') {
      fen = mPly.fenBefore;
      matUpto = i;
      lastMove = prev ? [prev.from, prev.to] : undefined;
      const best = review.moves[i].best;
      shapes = best ? [uciArrow(best, 'green')] : [];
    } else if (stage === 'line') {
      matUpto = i;
      if (linePly === 0) {
        fen = mPly.fenBefore;
        lastMove = prev ? [prev.from, prev.to] : undefined;
      } else {
        const step = bestLine[linePly - 1];
        fen = step.fen;
        lastMove = [step.from, step.to];
      }
    }
  }

  const fenChess = useMemo(() => new Chess(fen), [fen]);
  const dests = useMemo(() => (movable ? legalDests(fenChess) : new Map()), [movable, fenChess]);
  const turn = fen.split(' ')[1] as Color;

  // Captured pieces up to the position shown (for a line or retry, the game position before it).
  const records = useMemo(() => toPlyRecords(plies), [plies]);
  const material = materialInfo(records, Math.min(matUpto, n));

  // ----- Remy's words -----
  const summary = review ? summaryText(game, review, side, botName, moments.length) : null;
  let coachText = '';
  let coachMood: Mood = 'happy';
  if (!review) {
    coachText = n === 0
      ? 'This game ended before any moves were played, so there is nothing to review.'
      : failed
        ? 'Something went wrong while I looked at this game. Please try opening it again.'
        : 'Let me go through your game move by move…';
    coachMood = 'think';
  } else if (tab === 'summary' && summary) {
    coachText = summary.text;
    coachMood = summary.mood;
  } else if (tab === 'moments' && moment && mPly) {
    if (stage === 'show') {
      coachText = moment.text;
      coachMood = moment.kind === 'good' ? 'cheer' : moment.label === 'inaccuracy' ? 'think' : 'alert';
    } else if (stage === 'retry' && retry) {
      coachText = retry.text;
      coachMood = retry.ok ? 'cheer' : retry.busy ? 'think' : retry.fen === mPly.fenBefore ? 'think' : 'alert';
    } else if (stage === 'best') {
      coachText = moment.bestText ?? `The best move was ${review.moves[moment.index].bestSan}.`;
      coachMood = 'happy';
    } else if (stage === 'line') {
      coachText = `The best line: ${lineText(bestLine, mPly.fenBefore)}`;
      coachMood = 'happy';
    }
  } else if (tab === 'moments') {
    coachText = 'No key moments in this game.';
  } else if (tab === 'moves') {
    if (peek && shown > 0) {
      const c = commentOn(parsed, review, shown - 1, names);
      coachText = c.bestText ?? `The best move was ${review.moves[shown - 1].bestSan}.`;
    } else if (shown === 0) coachText = 'The start of the game. Step through the moves with the arrows, or tap any move.';
    else coachText = commentOn(parsed, review, shown - 1, names).text;
    coachMood = shown > 0 && isError(review.moves[shown - 1].label) && !peek ? 'think' : 'happy';
  }

  // Remy reads the summary and the key moments aloud (not every move in the list).
  useEffect(() => {
    if (!coachText || tab === 'moves') return;
    if (tab === 'moments' && stage === 'line') return;
    speak(coachText);
  }, [coachText, tab, stage]);

  // ----- players -----
  const topColor: Color = orientation === 'white' ? 'b' : 'w';
  const bar = (c: Color) => {
    const isBot = game.mode !== 'friend' && c !== game.userColor;
    const nameOf = game.mode === 'friend' ? (c === 'w' ? 'White' : 'Black') : isBot ? botName : 'You';
    const rating = isBot && bot ? String(bot.rating) : !isBot && game.ratingBefore !== undefined ? String(Math.round(game.ratingBefore)) : undefined;
    const avatar = isBot && bot ? <Avatar bot={bot} /> : game.mode === 'friend' ? <Avatar label={c === 'w' ? 'W' : 'B'} /> : <Avatar />;
    const adv = c === 'w' ? material.balance : -material.balance;
    return (
      <PlayerBar name={nameOf} rating={rating} avatar={avatar} captured={material.capturedBy[c]} capturedColor={other(c)} advantage={adv} toMove={false} />
    );
  };

  const res = resultFor(game);
  const marks = review
    ? review.moves.map((m, i) => ({ ply: i + 1, label: m.label })).filter((m) => ['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(m.label))
    : [];
  const lessonInfo = lesson?.lessonId ? lessonById(lesson.lessonId) : undefined;
  const retryMoment = lesson?.retryIndex !== undefined ? moments.findIndex((m) => m.index === lesson.retryIndex) : -1;
  const arrowsControl = (
    <div className="seg" role="group" aria-label="Arrows">
      <span className="seg-label">Arrows</span>
      {(['coach', 'best', 'both', 'off'] as const).map((v) => (
        <button key={v} className={settings.reviewArrows === v ? 'on' : ''} aria-pressed={settings.reviewArrows === v} onClick={() => setSetting('reviewArrows', v)}>
          {{ coach: 'Coach', best: 'Best move', both: 'Both', off: 'Off' }[v]}
        </button>
      ))}
    </div>
  );

  return (
    <div className="game review">
      <div className="board-col">
        {bar(topColor)}
        <div className="board-wrap">
          <Board
            fen={fen}
            orientation={orientation}
            turnColor={colorName(turn)}
            movableColor={movable ? colorName(movable) : undefined}
            dests={dests}
            lastMove={lastMove}
            check={fenChess.inCheck()}
            showDests={settings.showDests}
            coordinates={settings.coordinates}
            animation={settings.animation}
            onMove={(f, t) => void onRetryMove(f, t)}
            redraw={redraw}
            shapes={shapes}
          />
        </div>
        {bar(other(topColor))}
      </div>

      <aside className="side-panel has-coach review-panel">
        <div className="review-head">
          <button className="icon-btn" onClick={() => go('/review')} aria-label="All games"><Icon.prev /></button>
          <div className="grow">
            <div className="chat-name">Game Review</div>
            <div className="muted small">
              {opponentName(game, bot)} · <span className={`result-text ${res.cls}`}>{res.word}</span> {REASON_TEXT[game.result.reason]}
            </div>
          </div>
          <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))} aria-label="Flip board"><Icon.flip /></button>
        </div>

        {review && (
          <div className="tabs" role="tablist">
            {(['summary', 'moments', 'moves'] as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => goTab(t)}>
                {{ summary: 'Summary', moments: `Key moments${moments.length ? ` (${moments.length})` : ''}`, moves: 'Moves' }[t]}
              </button>
            ))}
          </div>
        )}

        <CoachBubble text={coachText} mood={coachMood} size={48}>
          {!review && n > 0 && !failed && (
            <div className="analyse-progress">
              <div className="progress-bar"><div style={{ width: `${(done / (n + 1)) * 100}%` }} /></div>
              <div className="muted small">Checked {done} of {n + 1} positions with Stockfish</div>
            </div>
          )}
          {tab === 'moments' && moment && mPly && review && (
            <div className="moment-actions">
              {moment.kind === 'error' && stage !== 'retry' && (
                <button className="btn btn-primary btn-sm" onClick={() => startRetry()}><Icon.retry /> Retry</button>
              )}
              {moment.kind === 'error' && stage === 'retry' && retry?.ok && bestLine.length > 0 && (
                <button className="btn btn-primary btn-sm" onClick={() => { retryToken.current++; setStage('line'); setLinePly(0); }}>Show best line</button>
              )}
              {moment.kind === 'error' && stage !== 'best' && stage !== 'line' && !retry?.ok && (
                <button className="btn btn-ghost btn-sm" onClick={() => { retryToken.current++; setStage('best'); }}><Icon.bulb /> Show best move</button>
              )}
              {(stage === 'best' || (stage === 'line' && linePly >= bestLine.length)) && bestLine.length > 0 && (
                <button className="btn btn-ghost btn-sm" onClick={() => { setStage('line'); setLinePly(0); }}>
                  {stage === 'line' ? 'Replay best line' : 'Play best line'}
                </button>
              )}
              {stage !== 'show' && (
                <button className="btn btn-ghost btn-sm" onClick={() => openMoment(mi)}>Back to the game move</button>
              )}
            </div>
          )}
        </CoachBubble>

        {review && tab === 'summary' && (
          <div className="review-summary">
            <div className="acc-row">
              {(side ? [side, other(side)] : (['w', 'b'] as Color[])).map((c) => (
                <div key={c} className="acc-card">
                  <div className="muted small">{game.mode === 'friend' ? (c === 'w' ? 'White' : 'Black') : c === side ? 'You' : botName}</div>
                  <div className={`acc-big ${accClass(review.accuracy[c])}`}>{fmtAcc(review.accuracy[c])}</div>
                  <div className="muted small">accuracy</div>
                </div>
              ))}
            </div>
            <EvalGraph whiteWins={review.whiteWins} current={n} marks={marks} onPick={(ply) => { setTab('moves'); jump(ply); }} />
            <table className="label-table">
              <thead>
                <tr><th /><th>{side ? 'You' : 'White'}</th><th>{side ? botName : 'Black'}</th></tr>
              </thead>
              <tbody>
                {LABELS.filter((l) => l !== 'forced' || review.counts.w.forced || review.counts.b.forced).map((l) => {
                  const a = review.counts[side ?? 'w'][l] ?? 0;
                  const b = review.counts[side ? other(side) : 'b'][l] ?? 0;
                  return (
                    <tr key={l} className={a || b ? '' : 'zero'}>
                      <td><LabelBadge label={l} /> {LABEL_INFO[l].name}</td>
                      <td>{a}</td>
                      <td>{b}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {lesson && (
              <div className="lesson-card">
                <div className="lesson-card-title"><Icon.learn /> Your lesson from this game</div>
                <p>{lesson.text}</p>
                {lessonInfo && (
                  <button className="btn btn-ghost btn-sm" onClick={() => go(`/learn/${lessonInfo.id}`)}>Replay lesson: {lessonInfo.title}</button>
                )}
                {retryMoment >= 0 && (
                  <button className="btn btn-ghost btn-sm" onClick={() => { setTab('moments'); startRetry(retryMoment); }}>
                    <Icon.retry /> Retry {plies[moments[retryMoment].index].san}
                  </button>
                )}
                <p className="muted small">Themed puzzles for this arrive in Phase 4, and your weak-spot training in Phase 5.</p>
              </div>
            )}
            {!!game.takebacks && (
              <p className="muted small">
                Blunder Guard stopped {game.takebacks === 1 ? 'one move' : `${game.takebacks} moves`} this game. You took {game.takebacks === 1 ? 'it' : 'them'} back, so {game.takebacks === 1 ? 'it is' : 'they are'} not in this review, but {game.takebacks === 1 ? 'it is' : 'they are'} saved for your weak-spot training.
              </p>
            )}
            {usedFallback && <p className="muted small">Stockfish could not start, so MoveMentor's smaller engine did this review. It may miss some ideas.</p>}
            <div className="row">
              {moments.length > 0 && <button className="btn btn-primary" onClick={() => goTab('moments')}><Icon.next /> Start key moments</button>}
              <button className="btn btn-ghost" onClick={() => { goTab('moves'); jump(0); }}>Go through the moves</button>
            </div>
          </div>
        )}

        {review && tab === 'moments' && moments.length > 0 && (
          <>
            <div className="moment-nav">
              <button className="btn btn-ghost btn-sm" onClick={() => openMoment(mi - 1)} disabled={mi === 0}><Icon.prev /> Back</button>
              <div className="moment-dots">
                {moments.map((m, k) => (
                  <button key={k} className={`moment-dot ${k === mi ? 'on' : ''}`} onClick={() => openMoment(k)} aria-label={`Key moment ${k + 1}`}>
                    <LabelBadge label={m.label} size={20} />
                  </button>
                ))}
              </div>
              {mi < moments.length - 1 ? (
                <button className="btn btn-primary btn-sm" onClick={() => openMoment(mi + 1)}>Next <Icon.next /></button>
              ) : (
                <button className="btn btn-primary btn-sm" onClick={() => goTab('summary')}>Finish</button>
              )}
            </div>
            <div className="muted small moment-where">
              Moment {mi + 1} of {moments.length} · move {Math.floor(moment.index / 2) + Number(parsed.startFen.split(' ')[5] ?? 1)}
              {mPly?.color === 'w' ? '' : '…'} {mPly?.san}
            </div>
            {arrowsControl}
          </>
        )}
        {review && tab === 'moments' && moments.length === 0 && (
          <p className="muted">Nothing went wrong enough to need a walkthrough. Look through the moves to see each label.</p>
        )}

        {review && tab === 'moves' && (
          <>
            {shown > 0 && isError(review.moves[shown - 1].label) && (
              <button className="btn btn-ghost btn-sm peek-btn" onClick={() => setPeek((v) => !v)}>
                {peek ? 'Back to the game move' : <><Icon.bulb /> Show the better move</>}
              </button>
            )}
            <EvalGraph whiteWins={review.whiteWins} current={shown} marks={marks} onPick={jump} />
            <ReviewMoveList plies={plies} moves={review.moves} shown={shown} onSelect={jump} />
            <div className="nav-buttons">
              <button className="icon-btn" onClick={() => jump(0)} aria-label="First move"><Icon.first /></button>
              <button className="icon-btn" onClick={() => jump(shown - 1)} aria-label="Previous move"><Icon.prev /></button>
              <button className="icon-btn" onClick={() => jump(shown + 1)} aria-label="Next move"><Icon.next /></button>
              <button className="icon-btn" onClick={() => jump(n)} aria-label="Last move"><Icon.last /></button>
            </div>
            {arrowsControl}
          </>
        )}

        <div className="game-actions">
          {bot && game.mode !== 'friend' && (
            <button className="btn btn-primary" onClick={() => go(game.mode === 'practice' ? '/play/starter' : `/play/bot/${bot.id}`)}>
              Play {bot.name} again
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => go('/review')}>All games</button>
        </div>
      </aside>
    </div>
  );
}

function lineText(line: { san: string; color: Color }[], fenBefore: string): string {
  let no = Number(fenBefore.split(' ')[5] ?? 1);
  const parts: string[] = [];
  line.forEach((m, k) => {
    if (m.color === 'w') parts.push(`${no}.`);
    else if (k === 0) parts.push(`${no}…`);
    parts.push(m.san);
    if (m.color === 'b') no++;
  });
  return parts.join(' ');
}
