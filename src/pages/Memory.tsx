// Mistake Memory, shown as Puzzles → My Mistakes (App Map section 9): the exact positions from your
// games where you went wrong, back at growing gaps until you get them right.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import { Board } from '../components/Board';
import { PromotionPicker } from '../components/GameParts';
import { Icon } from '../components/Icons';
import { CoachBubble, type Mood } from '../coach/Remy';
import { speak, stopSpeaking } from '../coach/voice';
import { colorName, legalDests, needsPromotion, type Color } from '../chess/game';
import { sounds } from '../chess/sounds';
import { engine } from '../engine/stockfish';
import { botById } from '../bots/roster';
import { go } from '../router';
import { answerCard, useProgress } from '../store/progress';
import { winPercent, type ReviewPly } from '../review/analysis';
import { explainReply, namesFor } from '../review/moments';
import { dueFirst, dueText, isDue, GAPS, type MistakeCard } from '../weak/memory';
import { LEAK_INFO } from '../weak/skills';
import { ALLOWED_TEXT, LABEL_WORD, MISSED_TEXT, TAG_NAME } from '../weak/words';

/** A move only counts as good if it gives away at most this much win chance (same as Game Review retries). */
const GOOD_LOSS = 5;

const arrow = (uci: string, brush: string): DrawShape => ({ orig: uci.slice(0, 2) as Square, dest: uci.slice(2, 4) as Square, brush });
const botName = (card: MistakeCard) => (card.botId ? botById(card.botId)?.name : undefined) ?? 'your opponent';
const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** What the game move did wrong, in one sentence. */
function causeText(card: MistakeCard): string {
  if (card.allowed[0]) return ALLOWED_TEXT[card.allowed[0]];
  if (card.missed[0]) return MISSED_TEXT[card.missed[0]];
  return '';
}

// ---------------------------------------------------------------- list

export function MistakeMemory() {
  const p = useProgress();
  const now = Date.now();
  const cards = useMemo(() => dueFirst(p.weak.cards, now), [p.weak.cards, now]);
  const due = cards.filter((c) => isDue(c, now));
  const learned = cards.filter((c) => c.graduated).length;
  const waiting = p.games.filter((g) => g.mode !== 'friend' && !p.weak.processed.includes(g.id)).length;

  return (
    <div className="page memory-page">
      <button className="btn btn-ghost btn-sm back-link" onClick={() => go('/puzzles')}><Icon.prev /> Puzzles</button>
      <h1>My Mistakes</h1>
      <p className="muted">
        Positions from your own games where you went wrong. Each one comes back after {GAPS.join(', ')} days. Get it right three times
        in a row and it is learned, but it still returns for a check-up every 60 days.
      </p>

      <div className="memory-summary">
        <div className="card mem-stat"><span className="pc-big">{due.length}</span><span className="muted small">due now</span></div>
        <div className="card mem-stat"><span className="pc-big">{cards.length - learned}</span><span className="muted small">learning</span></div>
        <div className="card mem-stat"><span className="pc-big">{learned}</span><span className="muted small">learned</span></div>
      </div>

      {due.length > 0 && (
        <button className="btn btn-primary btn-lg start-btn" onClick={() => go('/puzzles/mistakes/review')}>
          Review {due.length} due {due.length === 1 ? 'mistake' : 'mistakes'}
        </button>
      )}
      {!due.length && cards.length > 0 && (
        <div className="card">
          <p>Nothing is due right now. The next one comes back {dueText(cards[0], now)}.</p>
          <p className="muted small">You can practise any of them early. That won't change when it comes back.</p>
        </div>
      )}
      {!cards.length && (
        <div className="card">
          <p>No mistakes saved yet. After each bot game Remy reviews it and saves your mistakes, misses and blunders here.</p>
          {waiting > 0 && <p className="muted small">Reviewing {waiting === 1 ? 'your last game' : `${waiting} games`} now…</p>}
          <button className="btn btn-primary" onClick={() => go('/play')}>Play a bot</button>
        </div>
      )}

      {cards.length > 0 && (
        <div className="memory-list">
          {cards.map((c) => (
            <button key={c.id} className="card memory-row" onClick={() => go(`/puzzles/mistakes/${c.id}`)}>
              <div className="grow">
                <div className="memory-row-title">
                  <span className={`chip ${c.label === 'blunder' ? 'bad' : ''}`}>{c.theme ? TAG_NAME[c.theme] : c.label === 'blunder' ? 'Blunder' : c.label === 'miss' ? 'Miss' : 'Mistake'}</span>
                  <span>You played <b>{c.playedSan}</b></span>
                </div>
                <div className="muted small">
                  vs {botName(c)} · {fmtDate(c.created)}{c.source === 'guard' ? ' · Blunder Guard' : ''}
                </div>
              </div>
              <span className={`small ${isDue(c, now) ? 'due-now' : 'muted'}`}>{c.graduated && !isDue(c, now) ? '✓ learned' : dueText(c, now)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- drill

/** `/puzzles/mistakes/review` goes through the due cards; `/puzzles/mistakes/<id>` opens one card. */
export function MemoryReview({ id }: { id: string }) {
  const p = useProgress();
  // Fixed when the screen opens, so answering a card does not reshuffle the queue.
  const [queue] = useState(() => {
    const now = Date.now();
    return id === 'review' ? dueFirst(p.weak.cards, now).filter((c) => isDue(c, now)).map((c) => c.id) : [id];
  });
  const [index, setIndex] = useState(0);
  const card = p.weak.cards.find((c) => c.id === queue[index]);
  const [dueAtStart] = useState(() => new Set(p.weak.cards.filter((c) => isDue(c, Date.now())).map((c) => c.id)));

  if (!card) {
    return (
      <div className="page">
        <h1>{queue.length ? 'All done!' : 'Nothing to review'}</h1>
        <p className="muted">{queue.length ? 'Those mistakes come back later, at longer gaps.' : 'That mistake is no longer saved.'}</p>
        <button className="btn btn-primary" onClick={() => go('/puzzles/mistakes')}>Back to My Mistakes</button>
      </div>
    );
  }
  const last = index + 1 >= queue.length;
  return (
    <Drill
      key={card.id}
      card={card}
      due={dueAtStart.has(card.id)}
      position={queue.length > 1 ? `${index + 1} of ${queue.length}` : undefined}
      nextLabel={last ? 'Done' : 'Next mistake'}
      onNext={() => (last ? go('/puzzles/mistakes') : setIndex(index + 1))}
    />
  );
}

type Phase = 'turn' | 'judging' | 'right' | 'wrong';

function Drill({ card, due, position, nextLabel, onNext }: { card: MistakeCard; due: boolean; position?: string; nextLabel: string; onNext: () => void }) {
  const settings = useProgress().settings;
  const me = card.fen.split(' ')[1] as Color;
  const intro = `From your game against ${botName(card)}: you played ${card.playedSan} here, ${LABEL_WORD[card.label]}. Find a better move.`;
  const [fen, setFen] = useState(card.fen);
  const [phase, setPhase] = useState<Phase>('turn');
  const [shapes, setShapes] = useState<DrawShape[]>([arrow(card.played, 'red')]);
  const [marks, setMarks] = useState<Map<string, string>>(new Map());
  const [lastMove, setLastMove] = useState<[string, string] | undefined>();
  const [text, setText] = useState(intro);
  const [mood, setMood] = useState<Mood>('think');
  const [hinted, setHinted] = useState(false);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [redraw, setRedraw] = useState(0);
  const [badges, setBadges] = useState<string[]>([]);
  const recorded = useRef(false);
  const alive = useRef(true);
  useEffect(() => () => {
    alive.current = false;
    stopSpeaking();
  }, []);
  useEffect(() => {
    speak(text);
  }, [text]);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const dests = useMemo(() => legalDests(chess), [chess]);

  const record = (ok: boolean) => {
    if (recorded.current) return;
    recorded.current = true;
    setBadges(answerCard(card.id, ok, due));
  };

  const right = (exact: boolean) => {
    setPhase('right');
    setMood('cheer');
    sounds.correct();
    setShapes([arrow(card.best, 'green')]);
    const cause = causeText(card);
    setText(
      `${exact ? `Right! ${card.bestSan} is the move.` : `Good move, that works too. The engine's top choice was ${card.bestSan}.`}` +
        (cause ? ` In the game, ${card.playedSan} went wrong: ${cause.charAt(0).toLowerCase()}${cause.slice(1)}` : ''),
    );
    record(!hinted);
  };

  const wrong = (why: string, tried?: string) => {
    setPhase('wrong');
    setMood('alert');
    sounds.wrong();
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(60);
    // Back to the position, with your try in red and the best move in green.
    setFen(card.fen);
    setLastMove(undefined);
    setMarks(new Map());
    setShapes([...(tried ? [arrow(tried, 'red')] : []), arrow(card.best, 'green')]);
    const cause = causeText(card);
    setText(`${why} The best move was ${card.bestSan}.${cause && !why ? ` ${cause}` : ''}`.trim());
    record(false);
  };

  const judge = async (from: Square, to: Square, promotion?: PieceSymbol) => {
    const c = new Chess(card.fen);
    let m;
    try {
      m = c.move({ from, to, promotion });
    } catch {
      setRedraw((n) => n + 1);
      return;
    }
    setFen(c.fen());
    setLastMove([m.from, m.to]);
    setShapes([]);
    setMarks(new Map());
    if (m.lan === card.best || c.isCheckmate()) return right(m.lan === card.best);
    if (m.lan === card.played) return wrong(`That's the move from your game. ${causeText(card)}`, m.lan);
    setPhase('judging');
    setText('Let me check that move…');
    setMood('think');
    const line = await engine().analyse(c.fen(), 12, 1500);
    if (!alive.current) return;
    const winAfter = 100 - winPercent(line);
    if (line.source === 'stockfish' && card.winBefore - winAfter <= GOOD_LOSS) return right(false);
    const ply: ReviewPly = {
      san: m.san, lan: m.lan, from: m.from, to: m.to, color: me, piece: m.piece, captured: m.captured, promotion: m.promotion,
      fenBefore: card.fen, fenAfter: c.fen(), legalCount: 2,
    };
    const ex = line.source === 'stockfish' ? explainReply(ply, line, namesFor(me, botName(card))) : null;
    wrong(ex ? `Not quite. ${ex.text}` : 'Not quite.', m.lan);
  };

  const onMove = (from: string, to: string) => {
    if (phase !== 'turn') return;
    if (needsPromotion(chess, from as Square, to as Square)) setPromo({ from: from as Square, to: to as Square });
    else void judge(from as Square, to as Square);
  };

  const hint = () => {
    setHinted(true);
    setMarks(new Map([[card.best.slice(0, 2), 'mark']]));
    setText(due ? 'Hint: move the highlighted piece. With a hint it counts as a miss, so it comes back tomorrow.' : 'Hint: move the highlighted piece.');
  };

  const retry = () => {
    setFen(card.fen);
    setPhase('turn');
    setShapes([]);
    setMarks(new Map());
    setLastMove(undefined);
    setMood('think');
    setText('Try it again. (This try is practice only.)');
  };

  const puzzles = card.theme ? LEAK_INFO[card.theme].puzzles : undefined;
  const over = phase === 'right' || phase === 'wrong';
  const orientation = colorName(me);

  return (
    <div className="game puzzle-screen">
      <div className="board-col">
        <div className="puzzle-strip">
          <span className={`turn-dot ${me}`} />
          <span className="grow">{phase === 'right' ? 'Correct!' : phase === 'wrong' ? 'Not this time' : `${me === 'w' ? 'White' : 'Black'} to move`}</span>
          {card.theme && over && <span className="chip">{TAG_NAME[card.theme]}</span>}
        </div>
        <div className="board-wrap">
          <Board
            fen={fen}
            orientation={orientation}
            turnColor={colorName(chess.turn())}
            movableColor={phase === 'turn' ? orientation : undefined}
            dests={dests}
            lastMove={lastMove}
            check={chess.inCheck()}
            showDests={settings.showDests}
            coordinates={settings.coordinates}
            animation={settings.animation}
            shapes={shapes}
            marks={marks}
            onMove={onMove}
            redraw={redraw}
          />
          {promo && (
            <PromotionPicker
              color={me}
              onPick={(pc) => {
                const pr = promo;
                setPromo(null);
                void judge(pr.from, pr.to, pc);
              }}
              onCancel={() => {
                setPromo(null);
                setRedraw((n) => n + 1);
              }}
            />
          )}
        </div>
      </div>
      <aside className="side-panel has-coach puzzle-panel">
        <div className="review-head">
          <button className="icon-btn" onClick={() => go('/puzzles/mistakes')} aria-label="Back to My Mistakes"><Icon.prev /></button>
          <div className="grow"><div className="chat-name">My Mistakes</div></div>
          {position && <span className="muted small">{position}</span>}
          {!due && <span className="chip">Practice</span>}
        </div>
        <CoachBubble text={text} mood={mood} size={44}>
          {badges.length > 0 && <p className="badge-line">🏅 New badge: {badges.map((b) => LEAK_INFO[b as keyof typeof LEAK_INFO]?.name ?? b).join(', ')} fixed!</p>}
          <div className="moment-actions">
            {phase === 'turn' && !hinted && <button className="btn btn-ghost btn-sm" onClick={hint}><Icon.bulb /> Hint</button>}
            {phase === 'turn' && <button className="btn btn-ghost btn-sm" onClick={() => wrong("Here's the answer.")}><Icon.eye /> Answer</button>}
            {over && <button className="btn btn-ghost btn-sm" onClick={retry}><Icon.retry /> Try again</button>}
            {over && puzzles && (
              <button className="btn btn-ghost btn-sm" onClick={() => go(`/puzzles/theme/${card.theme}?back=${encodeURIComponent('/puzzles/mistakes')}`)}>
                <Icon.puzzle /> 3 {TAG_NAME[card.theme!].toLowerCase()} puzzles
              </button>
            )}
            {over && <button className="btn btn-primary btn-sm" onClick={onNext}>{nextLabel} <Icon.next /></button>}
          </div>
        </CoachBubble>
      </aside>
    </div>
  );
}
