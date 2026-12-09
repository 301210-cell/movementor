// The game screen used for bot games and pass-and-play. Board in the middle, players above and
// below, chat + move list + controls on the right (Chess.com layout).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { Board } from './Board';
import { Avatar, MoveList, MoveStrip, Modal, PlayerBar, PromotionPicker } from './GameParts';
import { Icon } from './Icons';
import {
  START_FEN, buildPgn, colorName, legalDests, materialInfo, needsPromotion, positionResult, resultString, toPly,
  REASON_TEXT, type Color, type GameResult, type PlyRecord,
} from '../chess/game';
import { sounds } from '../chess/sounds';
import { nextBot, pickLine, type Bot } from '../bots/roster';
import type { BotReply, BotRequest } from '../bots/botWorker';
import { positionScore } from '../engine/engine';
import { isUnlocked, getProgress, recordGame, useProgress } from '../store/progress';
import { pauseWeakWork, runWeakPass } from '../weak/queue';
import { HELP_LEVELS, levelForRating, type HelpLevel } from '../coach/judge';
import { useCoach } from '../coach/useCoach';
import { CoachBubble, Remy } from '../coach/Remy';
import { isProvisional } from '../store/glicko2';
import { go } from '../router';

interface ChatLine {
  who: 'bot' | 'system';
  text: string;
}

export interface GameScreenProps {
  mode: 'bot' | 'friend';
  bot?: Bot;
  userColor: Color;
  onRematch: () => void;
  /** Start from this position instead of the normal one (the starter game). */
  startFen?: string;
  /** Not rated, and does not count toward unlocking bots. */
  practice?: boolean;
}

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

export function GameScreen({ mode, bot, userColor, onRematch, startFen = START_FEN, practice = false }: GameScreenProps) {
  const progress = useProgress();
  const settings = progress.settings;
  const chessRef = useRef<Chess | null>(null);
  if (!chessRef.current) chessRef.current = new Chess(startFen);
  const chess = chessRef.current;
  // Coach help for this game: fixed at the start (App Map section 7).
  const [help] = useState<HelpLevel>(() => {
    if (mode !== 'bot') return HELP_LEVELS[4];
    if (practice) return HELP_LEVELS[0];
    const chosen = getProgress().settings.helpLevel;
    return chosen === 'auto' ? levelForRating(getProgress().rating.r) : HELP_LEVELS[chosen];
  });

  const [plies, setPlies] = useState<PlyRecord[]>([]);
  const [view, setView] = useState<number | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);
  const [showEnd, setShowEnd] = useState(false);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [redraw, setRedraw] = useState(0);
  const [chat, setChat] = useState<ChatLine[]>(() =>
    mode === 'bot' && bot ? [{ who: 'bot', text: pickLine(bot.lines.hello) }] : [],
  );
  const [orientation, setOrientation] = useState<'white' | 'black'>(colorName(userColor));
  const [confirm, setConfirm] = useState<null | 'resign' | 'draw'>(null);
  // Phone: the "more" sheet (flip, draw, resign, leave).
  const [sheet, setSheet] = useState(false);
  const [ending, setEnding] = useState<{ before?: number; after?: number; unlocked?: Bot; gameId?: string }>({});
  const finished = useRef(false);
  // Blunder Guard "Try again" uses: the PGN only keeps the final moves, so the review notes them.
  const takebacks = useRef(0);
  // Keeps the latest plies for callbacks that outlive a render.
  const plyLog = useRef<PlyRecord[]>([]);
  // Time taken over each of your moves (by ply), for the weak-spot engine's "too fast" check.
  const times = useRef<(number | null)[]>([]);
  const turnStart = useRef(performance.now());

  const say = useCallback((text: string, who: ChatLine['who'] = 'bot') => {
    setChat((c) => [...c.slice(-5), { who, text }]);
  }, []);

  // ----- Coach Remy -----
  const undoLast = useCallback(() => {
    chess.undo();
    plyLog.current = plyLog.current.slice(0, -1);
    setPlies(plyLog.current);
    setView(null);
  }, [chess]);
  const coach = useCoach({
    enabled: mode === 'bot' && help.id < 4,
    help,
    botName: bot?.name ?? '',
    botId: bot?.id,
    userColor,
    fen: chess.fen(),
    plyCount: plies.length,
    over: !!result,
    undoLast,
  });
  const coachRef = useRef(coach);
  coachRef.current = coach;

  useEffect(() => sounds.start(), []);

  // Background weak-spot work waits while you play, so the coach gets the engine first.
  useEffect(() => {
    if (mode !== 'bot') return;
    pauseWeakWork(true);
    return () => pauseWeakWork(false);
  }, [mode]);
  // Your clock for the move starts when it becomes your turn.
  useEffect(() => {
    if (!result && chess.turn() === userColor) turnStart.current = performance.now();
  }, [plies.length, result, chess, userColor]);

  // ----- finishing -----
  const finish = useCallback(
    (r: GameResult) => {
      if (finished.current) return;
      finished.current = true;
      setResult(r);
      setThinking(false);
      sounds.end();
      pauseWeakWork(false);
      if (mode === 'bot' && bot) {
        const botColor = other(userColor);
        say(r.winner === null ? pickLine(bot.lines.draw) : r.winner === botColor ? pickLine(bot.lines.win) : pickLine(bot.lines.lose));
        const nb = nextBot(bot);
        const wasUnlocked = nb ? isUnlocked(getProgress(), nb) : true;
        const whiteName = userColor === 'w' ? 'You' : bot.name;
        const blackName = userColor === 'b' ? 'You' : bot.name;
        const pgn = buildPgn(plyLog.current, { white: whiteName, black: blackName, result: resultString(r), date: new Date(), fen: startFen });
        const { id, ratingBefore, ratingAfter } = recordGame(
          { mode: practice ? 'practice' : 'bot', botId: bot.id, userColor, result: r, pgn, takebacks: takebacks.current, times: times.current.slice(0, plyLog.current.length) },
          bot,
        );
        // Review it in the background for the weak-spot engine.
        void runWeakPass(1);
        const unlockedNow = !practice && nb && nb.brain && !wasUnlocked && isUnlocked(getProgress(), nb) ? nb : undefined;
        setEnding({ before: ratingBefore, after: ratingAfter, unlocked: unlockedNow, gameId: id });
      } else {
        const pgn = buildPgn(plyLog.current, { white: 'White', black: 'Black', result: resultString(r), date: new Date() });
        const { id } = recordGame({ mode: 'friend', userColor, result: r, pgn });
        setEnding({ gameId: id });
      }
      setTimeout(() => setShowEnd(true), 700);
    },
    [mode, bot, userColor, say, practice, startFen],
  );

  // ----- making moves -----
  const applyMove = useCallback(
    (m: { from: string; to: string; promotion?: string }) => {
      let move;
      try {
        move = chess.move(m);
      } catch {
        setRedraw((n) => n + 1); // illegal: redraw the board from the real position
        return;
      }
      const ply = toPly(move, chess);
      times.current = [
        ...times.current.slice(0, plyLog.current.length),
        mode === 'bot' && move.color === userColor ? Math.round(performance.now() - turnStart.current) : null,
      ];
      plyLog.current = [...plyLog.current, ply];
      setPlies(plyLog.current);
      setView(null);
      if (ply.isCheck) sounds.check();
      else if (ply.captured) sounds.capture();
      else if (ply.isCastle) sounds.castle();
      else sounds.move();

      if (mode === 'bot' && bot) {
        const botColor = other(userColor);
        if (move.color === botColor) {
          if (ply.isCheck && Math.random() < 0.6) say(pickLine(bot.lines.check));
          else if (ply.captured && Math.random() < 0.5) say(pickLine(bot.lines.takes));
        } else if (ply.captured && Math.random() < 0.45) say(pickLine(bot.lines.lost));
      }
      if (mode === 'friend' && settings.autoFlip) setOrientation(colorName(chess.turn()));

      const r = positionResult(chess);
      if (r) finish(r);
      else if (mode === 'bot' && move.color === userColor) void coachRef.current.afterUserMove(move.before, move.after, move.lan, move.san);
    },
    [chess, mode, bot, userColor, say, finish, settings.autoFlip],
  );

  const onBoardMove = useCallback(
    (from: string, to: string) => {
      if (needsPromotion(chess, from as Square, to as Square)) setPromo({ from: from as Square, to: to as Square });
      else applyMove({ from, to });
    },
    [chess, applyMove],
  );

  // ----- bot thinking (in a Web Worker) -----
  const worker = useRef<Worker | null>(null);
  const reqId = useRef(0);
  useEffect(() => {
    if (mode !== 'bot') return;
    const w = new Worker(new URL('../bots/botWorker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    return () => {
      w.terminate();
      worker.current = null;
    };
  }, [mode]);

  useEffect(() => {
    if (mode !== 'bot' || !bot || result || !worker.current) return;
    if (chess.turn() === userColor || coach.judging || coach.guard) return;
    const id = ++reqId.current;
    const started = performance.now();
    const target = 450 + Math.random() * 900 + (plies.length < 2 ? 400 : 0);
    setThinking(true);
    const w = worker.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    w.onmessage = (e: MessageEvent<BotReply>) => {
      if (e.data.id !== reqId.current) return;
      const wait = Math.max(0, target - (performance.now() - started));
      timer = setTimeout(() => {
        if (id !== reqId.current || finished.current) return;
        setThinking(false);
        const lan = e.data.lan;
        applyMove({ from: lan.slice(0, 2), to: lan.slice(2, 4), promotion: lan[4] });
      }, wait);
    };
    w.postMessage({ id, fen: chess.fen(), botId: bot.id } satisfies BotRequest);
    return () => {
      if (timer) clearTimeout(timer);
      reqId.current++;
    };
  }, [plies.length, result, mode, bot, chess, userColor, applyMove, coach.judging, coach.guard]);

  // ----- what the board shows -----
  const live = plies.length;
  const shown = view ?? live;
  const viewing = shown !== live;
  const fen = shown === 0 ? startFen : plies[shown - 1].fen;
  const lastPly = shown > 0 ? plies[shown - 1] : undefined;
  const turn = (fen.split(' ')[1] as Color) ?? 'w';
  const dests = useMemo(() => legalDests(chess), [chess, plies.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const canMove =
    !result && !viewing && !thinking && !promo && !coach.judging && !coach.guard && (mode === 'friend' || chess.turn() === userColor);
  const movableColor = canMove ? colorName(chess.turn()) : undefined;
  const lastMove = useMemo<[string, string] | undefined>(() => (lastPly ? [lastPly.from, lastPly.to] : undefined), [lastPly]);
  const material = materialInfo(plies, shown);

  // ----- navigation keys -----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') setView((v) => Math.max(0, (v ?? plyLog.current.length) - 1));
      else if (e.key === 'ArrowRight') setView((v) => {
        const n = Math.min(plyLog.current.length, (v ?? plyLog.current.length) + 1);
        return n === plyLog.current.length ? null : n;
      });
      else if (e.key === 'ArrowUp') setView(0);
      else if (e.key === 'ArrowDown') setView(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const step = (to: number) => setView(to >= live ? null : Math.max(0, to));

  // ----- buttons -----
  const resign = () => {
    setConfirm(null);
    const loser = mode === 'bot' ? userColor : chess.turn();
    finish({ winner: other(loser), reason: 'resign' });
  };
  const offerDraw = () => {
    setConfirm(null);
    if (mode === 'friend') return finish({ winner: null, reason: 'agreed' });
    if (!bot) return;
    // The bot accepts only when it is clearly worse.
    const userScore = chess.turn() === userColor ? positionScore(chess.fen(), 1) : -positionScore(chess.fen(), 1);
    if (userScore >= 150) {
      say('Okay, a draw it is.');
      finish({ winner: null, reason: 'agreed' });
    } else say(pickLine(bot.lines.drawDecline));
  };
  const undo = () => {
    if (mode !== 'friend' || result || plies.length === 0) return;
    chess.undo();
    plyLog.current = plyLog.current.slice(0, -1);
    setPlies(plyLog.current);
    setView(null);
    if (settings.autoFlip) setOrientation(colorName(chess.turn()));
  };

  // ----- players -----
  const topColor: Color = orientation === 'white' ? 'b' : 'w';
  const bottomColor = other(topColor);
  const playerFor = (c: Color) => {
    if (mode === 'bot' && bot && c !== userColor)
      return { name: bot.name, rating: String(bot.rating), avatar: <Avatar bot={bot} />, thinking };
    if (mode === 'bot') {
      const r = progress.rating;
      return { name: 'You', rating: `${Math.round(r.r)}${isProvisional(r) ? '?' : ''}`, avatar: <Avatar />, thinking: false };
    }
    return { name: c === 'w' ? 'White' : 'Black', rating: undefined, avatar: <Avatar label={c === 'w' ? 'W' : 'B'} />, thinking: false };
  };
  const lastChat = chat[chat.length - 1];
  const botSay = lastChat?.who === 'bot' ? lastChat.text : undefined;
  const bar = (c: Color) => {
    const pl = playerFor(c);
    const adv = c === 'w' ? material.balance : -material.balance;
    return (
      <PlayerBar
        name={pl.name}
        rating={pl.rating}
        avatar={pl.avatar}
        captured={material.capturedBy[c]}
        capturedColor={other(c)}
        advantage={adv}
        toMove={!result && chess.turn() === c && !viewing}
        thinking={pl.thinking}
        say={mode === 'bot' && c !== userColor ? botSay : undefined}
      />
    );
  };

  const canHint = !result && !viewing && !thinking && !coach.guard && !coach.judging && chess.turn() === userColor && coach.hintsLeft > 0;
  const status = result
    ? `${result.winner === null ? 'Draw' : result.winner === 'w' ? 'White wins' : 'Black wins'} ${REASON_TEXT[result.reason]}`
    : coach.guard
      ? 'Remy paused the game'
      : viewing
      ? 'Looking back: press ▶▶ to return to the game'
      : mode === 'bot'
        ? chess.turn() === userColor
          ? chess.inCheck() ? 'You are in check! Get your king to safety.' : 'Your move'
          : `${bot?.name} is thinking…`
        : `${chess.turn() === 'w' ? 'White' : 'Black'} to move${chess.inCheck() ? ' (in check!)' : ''}`;

  const endTitle = !result
    ? ''
    : result.winner === null
      ? 'Draw'
      : mode === 'bot'
        ? result.winner === userColor ? 'You won!' : `${bot?.name} won`
        : result.winner === 'w' ? 'White won' : 'Black won';
  const nb = bot ? nextBot(bot) : undefined;

  return (
    <div className="game play-screen">
      <div className="board-col">
        {bar(topColor)}
        <div className="board-wrap">
          <Board
            fen={fen}
            orientation={orientation}
            turnColor={colorName(turn)}
            movableColor={movableColor}
            dests={dests}
            lastMove={lastMove}
            check={!!lastPly?.isCheck}
            showDests={settings.showDests}
            coordinates={settings.coordinates}
            animation={settings.animation}
            onMove={onBoardMove}
            redraw={redraw}
            shapes={viewing ? undefined : coach.shapes}
            marks={viewing ? undefined : coach.marks}
          />
          {promo && (
            <PromotionPicker
              color={chess.turn()}
              onPick={(p: PieceSymbol) => {
                const m = promo;
                setPromo(null);
                applyMove({ ...m, promotion: p });
              }}
              onCancel={() => {
                setPromo(null);
                setRedraw((n) => n + 1);
              }}
            />
          )}
        </div>
        {bar(bottomColor)}

        {/* Phones: moves in one line and Remy right under the board, so nothing needs scrolling. */}
        <div className="play-under only-phone">
          <MoveStrip plies={plies} shown={shown} onSelect={step} />
          <div className={`coach-strip ${result ? 'over' : ''} ${coach.guard && !result ? 'guard' : ''}`}>
            {coach.enabled && <Remy mood={coach.line?.mood ?? 'happy'} size={34} />}
            <div className="cs-body" aria-live="polite">
              <div className="cs-status">{status}</div>
              {coach.enabled && coach.line?.text && <div className="cs-text">{coach.line.text}</div>}
            </div>
          </div>
        </div>
      </div>

      <nav className="play-toolbar only-phone" aria-label="Game controls">
        {coach.guard && !result ? (
          <>
            <button className="tb tb-wide tb-primary" onClick={() => { takebacks.current++; coach.tryAgain(); }}>
              <Icon.retry /><span>Try again{Number.isFinite(coach.retriesLeft) ? ` (${coach.retriesLeft})` : ''}</span>
            </button>
            <button className="tb tb-wide" onClick={coach.keepMove}><Icon.check /><span>Keep my move</span></button>
          </>
        ) : (
          <>
            {result && ending.gameId && plies.length > 0 && (
              <button className="tb tb-gold" onClick={() => go(`/review/${ending.gameId}`)}><Icon.review /><span>Review</span></button>
            )}
            {result && <button className="tb" onClick={onRematch}><Icon.retry /><span>{mode === 'bot' ? 'Rematch' : 'New game'}</span></button>}
            {!result && coach.enabled && coach.help.hints > 0 && (
              <button className="tb" onClick={() => void coach.hint()} disabled={!canHint}>
                <Icon.bulb /><span>Hint{Number.isFinite(coach.hintsLeft) ? ` ${coach.hintsLeft}` : ''}</span>
              </button>
            )}
            {!result && coach.enabled && coach.help.threats === 'request' && (
              <button className={`tb ${coach.threatsOn ? 'tb-on' : ''}`} onClick={coach.toggleThreats} aria-pressed={coach.threatsOn}>
                <Icon.eye /><span>Threats</span>
              </button>
            )}
            {!result && mode === 'friend' && (
              <button className="tb" onClick={undo} disabled={plies.length === 0}><Icon.undo /><span>Undo</span></button>
            )}
            <button className="tb" onClick={() => step(shown - 1)} disabled={shown === 0} aria-label="Previous move"><Icon.prev /><span>Back</span></button>
            <button className="tb" onClick={() => step(viewing ? live : shown + 1)} disabled={!viewing} aria-label="Next move"><Icon.next /><span>{viewing ? 'Forward' : 'Live'}</span></button>
            <button className="tb" onClick={() => setSheet(true)} aria-label="More"><Icon.more /><span>More</span></button>
          </>
        )}
      </nav>

      <aside className={`side-panel ${coach.enabled ? 'has-coach' : ''}`}>
        {mode === 'bot' && bot ? (
          <div className="chat">
            <div className="chat-head">
              <Avatar bot={bot} size={56} />
              <div>
                <div className="chat-name">{bot.name} <span className="muted">({bot.rating})</span></div>
                <div className="muted small">{bot.character} · {bot.style}</div>
              </div>
            </div>
            <div className="chat-lines">
              {chat.map((l, i) => (
                <div key={i} className={`bubble ${l.who} ${i === chat.length - 1 ? 'latest' : ''}`}>{l.text}</div>
              ))}
            </div>
          </div>
        ) : (
          <div className="chat">
            <div className="chat-head">
              <Avatar label="⇄" size={56} />
              <div>
                <div className="chat-name">Play a Friend</div>
                <div className="muted small">Pass the device after each move.</div>
              </div>
            </div>
          </div>
        )}

        {coach.enabled && (
          <CoachBubble text={coach.line?.text ?? "I'm here if you need me."} mood={coach.line?.mood ?? 'happy'} size={48}>
            {coach.guard && !result && (
              <div className="guard-actions">
                <button className="btn btn-primary btn-sm" onClick={() => { takebacks.current++; coach.tryAgain(); }}>
                  <Icon.retry /> Try again{Number.isFinite(coach.retriesLeft) ? ` (${coach.retriesLeft} left)` : ''}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={coach.keepMove}>Keep my move</button>
              </div>
            )}
          </CoachBubble>
        )}

        <div className={`status ${result ? 'over' : ''}`}>{status}</div>
        <MoveList plies={plies} shown={shown} onSelect={step} />

        <div className="nav-buttons">
          <button className="icon-btn" onClick={() => step(0)} aria-label="First move"><Icon.first /></button>
          <button className="icon-btn" onClick={() => step(shown - 1)} aria-label="Previous move"><Icon.prev /></button>
          <button className="icon-btn" onClick={() => step(shown + 1)} aria-label="Next move"><Icon.next /></button>
          <button className="icon-btn" onClick={() => step(live)} aria-label="Latest move"><Icon.last /></button>
          <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))} aria-label="Flip board"><Icon.flip /></button>
        </div>

        {coach.enabled && !result && (coach.help.hints > 0 || coach.help.threats === 'request') && (
          <div className="coach-tools">
            {coach.help.hints > 0 && (
              <button className="btn btn-ghost" onClick={() => void coach.hint()} disabled={!canHint}>
                <Icon.bulb /> Hint{Number.isFinite(coach.hintsLeft) ? ` (${coach.hintsLeft})` : ''}
              </button>
            )}
            {coach.help.threats === 'request' && (
              <button className={`btn btn-ghost ${coach.threatsOn ? 'on' : ''}`} onClick={coach.toggleThreats} aria-pressed={coach.threatsOn}>
                <Icon.eye /> Threats {coach.threatsOn ? 'on' : 'off'}
              </button>
            )}
          </div>
        )}

        <div className="game-actions">
          {!result ? (
            <>
              {mode === 'friend' && (
                <button className="btn btn-ghost" onClick={undo} disabled={plies.length === 0}><Icon.undo /> Undo</button>
              )}
              <button className="btn btn-ghost" onClick={() => setConfirm('draw')} disabled={mode === 'bot' && chess.turn() !== userColor}>
                <Icon.handshake /> Draw
              </button>
              <button className="btn btn-ghost" onClick={() => setConfirm('resign')}><Icon.flag /> Resign</button>
            </>
          ) : (
            <>
              {ending.gameId && plies.length > 0 && (
                <button className="btn btn-gold" onClick={() => go(`/review/${ending.gameId}`)}><Icon.review /> Game Review</button>
              )}
              <button className="btn btn-primary" onClick={onRematch}>{mode === 'bot' ? 'Rematch' : 'New game'}</button>
              {mode === 'bot' && !practice && <button className="btn btn-ghost" onClick={() => go('/play')}>All bots</button>}
              {practice && <button className="btn btn-ghost" onClick={() => go('/learn')}>Back to Learn</button>}
            </>
          )}
        </div>
      </aside>

      {sheet && (
        <Modal className="sheet" onClose={() => setSheet(false)}>
          <div className="sheet-list">
            <button onClick={() => { setSheet(false); setOrientation((o) => (o === 'white' ? 'black' : 'white')); }}><Icon.flip /> Flip board</button>
            {!result && (
              <button onClick={() => { setSheet(false); setConfirm('draw'); }} disabled={mode === 'bot' && chess.turn() !== userColor}>
                <Icon.handshake /> Offer a draw
              </button>
            )}
            {!result && <button onClick={() => { setSheet(false); setConfirm('resign'); }}><Icon.flag /> Resign</button>}
            {result && <button onClick={() => { setSheet(false); setShowEnd(true); }}><Icon.check /> Game result</button>}
            <button onClick={() => go(practice ? '/learn' : mode === 'bot' ? '/play' : '/')}>
              <Icon.close /> {result ? 'Leave' : 'Leave (this game is not saved)'}
            </button>
          </div>
          <button className="btn btn-ghost sheet-cancel" onClick={() => setSheet(false)}>Cancel</button>
        </Modal>
      )}

      {confirm && (
        <Modal onClose={() => setConfirm(null)}>
          <h2>{confirm === 'resign' ? 'Resign this game?' : mode === 'bot' ? `Offer ${bot?.name} a draw?` : 'Agree to a draw?'}</h2>
          <p className="muted">
            {confirm === 'resign'
              ? 'Tip: beginners often resign positions that can still be saved. Keep fighting if you can!'
              : mode === 'bot'
                ? 'Bots only accept when they are worse.'
                : 'The game ends as a draw for both players.'}
          </p>
          <div className="modal-actions">
            <button className="btn btn-ghost" onClick={() => setConfirm(null)}>Keep playing</button>
            <button className="btn btn-primary" onClick={confirm === 'resign' ? resign : offerDraw}>
              {confirm === 'resign' ? 'Resign' : mode === 'bot' ? 'Offer draw' : 'Agree draw'}
            </button>
          </div>
        </Modal>
      )}

      {showEnd && result && (
        <Modal onClose={() => setShowEnd(false)}>
          <div className={`end-banner ${result.winner === null ? 'draw' : mode === 'bot' && result.winner !== userColor ? 'loss' : 'win'}`}>
            <h2>{endTitle}</h2>
            <div>{REASON_TEXT[result.reason]}</div>
          </div>
          {mode === 'bot' && ending.before !== undefined && ending.after !== undefined && (
            <div className="rating-change">
              Rating {Math.round(ending.before)} → <b>{Math.round(ending.after)}</b>
              <span className={ending.after >= ending.before ? 'up' : 'down'}>
                {' '}({ending.after >= ending.before ? '+' : ''}{Math.round(ending.after - ending.before)})
              </span>
            </div>
          )}
          {ending.unlocked && (
            <div className="unlock">
              <Avatar bot={ending.unlocked} size={44} />
              <div><b>New bot unlocked:</b> {ending.unlocked.name} ({ending.unlocked.rating})</div>
            </div>
          )}
          {practice && <p className="muted small">Practice game: your rating did not change. Finish the lessons, then take on the bots.</p>}
          {mode === 'bot' && !practice && nb && !nb.brain && result.winner === userColor && (
            <p className="muted small">{nb.name} ({nb.rating}) arrives in a later phase. Keep practising!</p>
          )}
          {ending.gameId && plies.length > 0 && (
            <button className="btn btn-gold btn-lg review-cta" onClick={() => go(`/review/${ending.gameId}`)}>
              <Icon.review /> Game Review
            </button>
          )}
          <div className="modal-actions">
            <button className="btn btn-ghost" onClick={() => setShowEnd(false)}>See the moves</button>
            <button className="btn btn-primary" onClick={onRematch}>{mode === 'bot' ? 'Rematch' : 'New game'}</button>
            {ending.unlocked && (
              <button className="btn btn-gold" onClick={() => go(`/play/bot/${ending.unlocked!.id}`)}>Play {ending.unlocked.name}</button>
            )}
            {practice && <button className="btn btn-ghost" onClick={() => go('/learn')}>Back to Learn</button>}
          </div>
        </Modal>
      )}
    </div>
  );
}
