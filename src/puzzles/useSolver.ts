// Runs one puzzle on the board: the opponent's first move, the solver's moves, the replies,
// hints, wrong moves and "show solution". The screen decides what a wrong move costs.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import type { Mood } from '../coach/Remy';
import type { Color } from '../chess/game';
import { needsPromotion } from '../chess/game';
import { sounds } from '../chess/sounds';
import { engine } from '../engine/stockfish';
import { winPercent, type ReviewPly } from '../review/analysis';
import { explainReply, namesFor } from '../review/moments';
import type { Puzzle } from './data';
import { judgePuzzleMove, playUci, solverColor } from './logic';
import { THEMES, mainTheme } from './themes';

export type WrongPolicy =
  /** Rated: the puzzle is failed; Retry continues unrated. */
  | 'fail'
  /** Daily and Custom: the move is taken back and you try again. */
  | 'takeback'
  /** Rush: failed, the right move is shown, and the screen moves on. */
  | 'strike';

export type Phase = 'intro' | 'turn' | 'reply' | 'solved' | 'failed' | 'showing';

export interface SolverOptions {
  wrong: WrongPolicy;
  /** Called once per puzzle with its first result. `clean` is false after a wrong move or a hint. */
  onResult?: (solved: boolean, info: { clean: boolean; wrong: number; hints: number; ms: number }) => void;
  /** Called on every wrong move (Daily takes a heart). Return false to end the puzzle as failed. */
  onWrong?: () => boolean | void;
  /** Called on every hint. Return false to refuse it. */
  onHint?: () => boolean | void;
  /** Rated: the first hint ends the puzzle's result as a miss straight away. */
  hintIsMiss?: boolean;
}

const arrow = (uci: string, brush: string): DrawShape => ({ orig: uci.slice(0, 2) as Key, dest: uci.slice(2, 4) as Key, brush });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function soundFor(c: Chess, captured: boolean) {
  if (c.inCheck()) sounds.check();
  else if (captured) sounds.capture();
  else sounds.move();
}

export function useSolver(puzzle: Puzzle | null, opts: SolverOptions) {
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const [fen, setFen] = useState(puzzle?.fen ?? '8/8/8/8/8/8/8/8 w - - 0 1');
  const [ply, setPly] = useState(0);
  const [lastMove, setLastMove] = useState<[string, string] | undefined>();
  const [phase, setPhase] = useState<Phase>('intro');
  const [shapes, setShapes] = useState<DrawShape[]>([]);
  const [marks, setMarks] = useState<Map<string, string>>(new Map());
  const [text, setText] = useState('');
  const [mood, setMood] = useState<Mood>('happy');
  const [hints, setHints] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [redraw, setRedraw] = useState(0);
  const token = useRef(0);
  const sent = useRef(false);
  const started = useRef(0);
  const solver: Color = puzzle ? solverColor(puzzle) : 'w';
  const side = solver === 'w' ? 'White' : 'Black';

  const sendResult = useCallback((solved: boolean, w: number, h: number) => {
    if (sent.current || !puzzle) return;
    sent.current = true;
    optsRef.current.onResult?.(solved, { clean: solved && w === 0 && h === 0, wrong: w, hints: h, ms: Date.now() - started.current });
  }, [puzzle]);

  // A new puzzle: show the position, then the opponent's move.
  useEffect(() => {
    if (!puzzle) return;
    const t = ++token.current;
    sent.current = false;
    setFen(puzzle.fen);
    setPly(0);
    setLastMove(undefined);
    setShapes([]);
    setMarks(new Map());
    setHints(0);
    setWrong(0);
    setPromo(null);
    setPhase('intro');
    setMood('happy');
    setText(`Watch your opponent's move, then find the best reply for ${solverColor(puzzle) === 'w' ? 'White' : 'Black'}.`);
    void (async () => {
      await pause(550);
      if (t !== token.current) return;
      const c = new Chess(puzzle.fen);
      const mv = playUci(c, puzzle.moves[0]);
      soundFor(c, !!mv.captured);
      setFen(c.fen());
      setLastMove([mv.from, mv.to]);
      setPly(1);
      setPhase('turn');
      setText(`Your move. Find the best move for ${solverColor(puzzle) === 'w' ? 'White' : 'Black'}.`);
      started.current = Date.now();
    })();
  }, [puzzle]);

  const finishSolved = useCallback(
    (c: Chess, w: number, h: number) => {
      if (!puzzle) return;
      sounds.correct();
      setPhase('solved');
      setMood('cheer');
      setMarks(new Map());
      const theme = mainTheme(puzzle.themes);
      const why = c.isCheckmate() ? 'Checkmate! ' : '';
      setText(`${why}Solved! ${theme ? THEMES[theme].say : 'You found the winning line.'}`);
      sendResult(true, w, h);
    },
    [puzzle, sendResult],
  );

  /** Remy's reason a wrong move fails, from a quick engine look. Updates the text if still current. */
  const explainWrong = useCallback(
    async (t: number, before: string, uci: string, prefix: string) => {
      if (!puzzle) return;
      const c = new Chess(before);
      const legalCount = c.moves().length;
      const mv = playUci(c, uci);
      if (c.isStalemate()) {
        if (t === token.current) setText(`${prefix} That's stalemate, so the game would be a draw.`);
        return;
      }
      const line = await engine().analyse(c.fen(), 10, 700).catch(() => null);
      if (!line || t !== token.current) return;
      const solverWin = 100 - winPercent(line);
      if (solverWin >= 85) {
        setText(`${prefix} That still wins, but there's a stronger move.`);
        return;
      }
      const ply: ReviewPly = {
        san: mv.san, lan: mv.lan, from: mv.from, to: mv.to, color: mv.color, piece: mv.piece, captured: mv.captured, promotion: mv.promotion,
        fenBefore: before, fenAfter: c.fen(), legalCount,
      };
      const e = explainReply(ply, line, namesFor(solver, 'your opponent'));
      setText(`${prefix} ${e && e.theme !== 'other' ? e.text : "It lets your opponent off the hook."}`);
      if (line.best && optsRef.current.wrong !== 'strike') setShapes([arrow(line.best, 'red')]);
    },
    [puzzle, solver],
  );

  const tryMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (!puzzle || phase !== 'turn') return;
      const before = fen;
      const c = new Chess(before);
      if (!promotion && needsPromotion(c, from as Square, to as Square)) {
        setPromo({ from: from as Square, to: to as Square });
        return;
      }
      const uci = from + to + (promotion ?? '');
      const verdict = judgePuzzleMove(puzzle, ply, before, uci);
      if (verdict.kind === 'illegal') {
        setRedraw((k) => k + 1);
        return;
      }
      const t = ++token.current;
      const mv = playUci(c, uci);
      setFen(c.fen());
      setLastMove([mv.from, mv.to]);
      setShapes([]);
      setMarks(new Map());
      if (verdict.kind === 'mate' || (verdict.kind === 'correct' && verdict.solved)) {
        soundFor(c, !!mv.captured);
        setPly(puzzle.moves.length);
        finishSolved(c, wrong, hints);
        return;
      }
      if (verdict.kind === 'correct') {
        soundFor(c, !!mv.captured);
        setPhase('reply');
        setMood('happy');
        setText('Good move! Keep going.');
        void (async () => {
          await pause(450);
          if (t !== token.current) return;
          const r = playUci(c, puzzle.moves[ply + 1]);
          soundFor(c, !!r.captured);
          setFen(c.fen());
          setLastMove([r.from, r.to]);
          setPly(ply + 2);
          setPhase('turn');
          setText('Good move! Now the next one.');
        })();
        return;
      }
      // Wrong.
      sounds.wrong();
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(60);
      const w = wrong + 1;
      setWrong(w);
      setMood('think');
      setMarks(new Map([[mv.to, 'bad']]));
      const policy = optsRef.current.wrong;
      const keepGoing = optsRef.current.onWrong?.() !== false;
      if (policy === 'takeback' && keepGoing) {
        setPhase('reply');
        setText('Not that one. Try again!');
        void explainWrong(t, before, uci, 'Not that one.');
        void (async () => {
          await pause(1400);
          if (t !== token.current) return;
          setFen(before);
          setLastMove(undefined);
          setMarks(new Map());
          setPhase('turn');
        })();
        return;
      }
      setPhase('failed');
      sendResult(false, w, hints);
      if (policy === 'strike') {
        setText(`Not this time. The move was ${new Chess(before).move({ from: puzzle.moves[ply].slice(0, 2), to: puzzle.moves[ply].slice(2, 4), promotion: puzzle.moves[ply][4] }).san}.`);
        setShapes([arrow(puzzle.moves[ply], 'green')]);
        return;
      }
      setText(policy === 'fail' ? 'Not the right move, so this one counts as a miss.' : 'Out of hearts. Here is where it went wrong.');
      void explainWrong(t, before, uci, policy === 'fail' ? 'Not the right move, so this one counts as a miss.' : 'Out of hearts.');
    },
    [puzzle, phase, fen, ply, wrong, hints, finishSolved, sendResult, explainWrong],
  );

  /** First hint: the piece to move. Second: the move itself. */
  const hint = useCallback(() => {
    if (!puzzle || phase !== 'turn') return;
    if (optsRef.current.onHint?.() === false) return;
    const h = hints + 1;
    setHints(h);
    if (optsRef.current.hintIsMiss) sendResult(false, wrong, h);
    const uci = puzzle.moves[ply];
    if (h === 1) {
      setMarks(new Map([[uci.slice(0, 2), 'mark']]));
      setText('Hint: move the highlighted piece.');
    } else {
      setShapes([arrow(uci, 'green')]);
      setText('Here is the move. Play it on the board.');
    }
    setMood('think');
  }, [puzzle, phase, hints, ply, wrong, sendResult]);

  /** Plays the rest of the solution with arrows. Counts as a miss if the puzzle is not finished. */
  const showSolution = useCallback(() => {
    if (!puzzle || phase === 'intro' || phase === 'showing') return;
    const t = ++token.current;
    const from = phase === 'failed' || phase === 'reply' ? Math.max(1, ply - (ply % 2 === 0 ? 1 : 0)) : ply;
    // Start from the last position the solver had to play.
    const c = new Chess(puzzle.fen);
    playUci(c, puzzle.moves[0]);
    for (let i = 1; i < from; i++) playUci(c, puzzle.moves[i]);
    sendResult(false, wrong, hints);
    setPhase('showing');
    setMood('think');
    setMarks(new Map());
    setFen(c.fen());
    setText('Here is the solution.');
    void (async () => {
      for (let i = from; i < puzzle.moves.length; i++) {
        await pause(i === from ? 300 : 800);
        if (t !== token.current) return;
        const mv = playUci(c, puzzle.moves[i]);
        soundFor(c, !!mv.captured);
        setFen(c.fen());
        setLastMove([mv.from, mv.to]);
        setShapes(i % 2 === 1 ? [arrow(puzzle.moves[i], 'green')] : []);
      }
      if (t !== token.current) return;
      setPly(puzzle.moves.length);
      setPhase('failed');
      const theme = mainTheme(puzzle.themes);
      setText(`That was the solution. ${theme ? THEMES[theme].say : ''}`.trim());
    })();
  }, [puzzle, phase, ply, wrong, hints, sendResult]);

  /** After a wrong move in rated mode: go back and try again (no rating change). */
  const retry = useCallback(() => {
    if (!puzzle || phase !== 'failed') return;
    ++token.current;
    const c = new Chess(puzzle.fen);
    playUci(c, puzzle.moves[0]);
    let p = 1;
    // Back to the solver's move that went wrong (or the start if the solution was shown).
    const target = ply >= puzzle.moves.length ? 1 : ply;
    for (; p < target; p++) playUci(c, puzzle.moves[p]);
    setFen(c.fen());
    setPly(target);
    setLastMove(undefined);
    setShapes([]);
    setMarks(new Map());
    setPhase('turn');
    setMood('happy');
    setText(`Try again: find the best move for ${side}.`);
  }, [puzzle, phase, ply, side]);

  return {
    fen, ply, lastMove, phase, shapes, marks, text, mood, hints, wrong, solver, promo, redraw,
    tryMove, hint, showSolution, retry,
    cancelPromo: () => {
      setPromo(null);
      setRedraw((k) => k + 1);
    },
    pickPromo: (piece: string) => {
      const p = promo;
      setPromo(null);
      if (p) tryMove(p.from, p.to, piece);
    },
  };
}
