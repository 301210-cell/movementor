// Coach Remy during a bot game (App Map section 7): Blunder Guard, hints, threat arrows and
// comments. How much he does comes from the help level, which fades as your rating climbs.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import { engine, type EngineLine } from '../engine/stockfish';
import { judgeMove, shouldGuard, type HelpLevel, type Judgement } from './judge';
import { findChance, findThreats, type Threat } from './threats';
import { speak } from './voice';
import type { Mood } from './Remy';
import { logMistake } from '../store/progress';
import { sounds } from '../chess/sounds';
import type { Color } from '../chess/game';

const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const PRAISE = ['Great move!', 'Nice one!', "That's the move I'd play!", 'Good thinking!', 'Strong move!'];
const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];

export interface Guard {
  judgement: Judgement;
  fenBefore: string;
  san: string;
}

export interface CoachLine {
  text: string;
  mood: Mood;
}

export interface CoachOptions {
  enabled: boolean;
  help: HelpLevel;
  botName: string;
  botId?: string;
  userColor: Color;
  /** The live position (not the one being looked back at). */
  fen: string;
  plyCount: number;
  over: boolean;
  /** Takes back the user's last move (for "Try again"). */
  undoLast: () => void;
}

function sanOf(fen: string, uci: string): string {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return uci;
  }
}

function introLine(help: HelpLevel): CoachLine | null {
  const hints = Number.isFinite(help.hints) ? `${help.hints} hint${help.hints === 1 ? '' : 's'}` : 'unlimited hints';
  const retries = Number.isFinite(help.retries) ? `${help.retries} retr${help.retries === 1 ? 'y' : 'ies'}` : 'unlimited retries';
  switch (help.talk) {
    case 'lots':
      return { text: "I'm watching every move. If you play something risky, I'll stop you so you can try again. Tap Hint whenever you're stuck.", mood: 'happy' };
    case 'key':
      return { text: `I'll step in for blunders. You have ${retries} and ${hints} this game.`, mood: 'happy' };
    case 'little':
      return { text: `Light help this game: I'll only stop a really big blunder. ${retries}, ${hints}.`, mood: 'happy' };
    default:
      return null;
  }
}

function threatText(t: Threat, fen: string, botName: string, arrows: boolean): string {
  const see = arrows ? ' See the red arrow?' : '';
  if (t.mate) return `Watch out! ${botName} is threatening checkmate.${see}`;
  const piece = new Chess(fen).get(t.to);
  return piece ? `Watch out! Your ${NAME[piece.type]} on ${t.to} is under attack.${see}` : `Watch out for ${botName}'s threat.${see}`;
}

function guardText(j: Judgement, fenAfter: string, botName: string): string {
  if (j.allowsMate) return `Hold on! After that move, ${botName} can checkmate you. See the red arrow?`;
  if (j.threat) {
    const target = new Chess(fenAfter).get(j.threat.slice(2, 4) as Square);
    if (target) return `Hold on! That lets ${botName} take your ${NAME[target.type]}. See the red arrow?`;
  }
  return `Hold on! What does ${botName} want to do now? Look at the red arrow.`;
}

export function useCoach(o: CoachOptions) {
  const { enabled, help } = o;
  const [line, setLine] = useState<CoachLine | null>(() => (enabled ? introLine(help) : null));
  const [judging, setJudging] = useState(false);
  const [guard, setGuard] = useState<Guard | null>(null);
  const [retriesLeft, setRetriesLeft] = useState(help.retries);
  const [hintsLeft, setHintsLeft] = useState(help.hints);
  const [threatsOn, setThreatsOn] = useState(help.threats === 'on');
  const [threatShapes, setThreatShapes] = useState<DrawShape[]>([]);
  const [guardShapes, setGuardShapes] = useState<DrawShape[]>([]);
  const [marks, setMarks] = useState<Map<string, string>>(() => new Map());
  const cache = useRef(new Map<string, Promise<EngineLine>>());
  const retries = useRef(help.retries);
  const talkedAt = useRef(-1);
  const userMoves = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const analyse = useCallback((fen: string) => {
    let p = cache.current.get(fen);
    if (!p) {
      p = engine().analyse(fen, 12, 1200);
      cache.current.set(fen, p);
    }
    return p;
  }, []);

  const say = useCallback((text: string, mood: Mood = 'happy') => {
    setLine({ text, mood });
    speak(text);
  }, []);

  // Start of the user's turn: warm up the engine, draw threat arrows, maybe say something.
  const myTurn = enabled && !o.over && new Chess(o.fen).turn() === o.userColor;
  useEffect(() => {
    if (!myTurn || guard) {
      setThreatShapes([]);
      return;
    }
    void analyse(o.fen);
    const threats = findThreats(o.fen);
    setThreatShapes(threatsOn ? threats.map((t) => ({ orig: t.from, dest: t.to, brush: 'red' })) : []);
    if (talkedAt.current === o.plyCount) return; // speak once per position
    talkedAt.current = o.plyCount;
    if (help.talk !== 'lots' && help.talk !== 'key') return;
    const lots = help.talk === 'lots';
    const chance = findChance(o.fen);
    const top = threats[0];
    if (new Chess(o.fen).inCheck()) say("You're in check! Move your king, block the check, or capture the attacker.", 'alert');
    else if (chance?.mate) say('You have a checkmate in one move! Can you find it?', 'cheer');
    else if (top && (lots || top.mate || top.gain >= 300)) say(threatText(top, o.fen, o.botName, threatsOn), 'alert');
    else if (chance && (lots ? Math.random() < 0.7 : chance.gain >= 300)) say(`${o.botName} left something unprotected. Can you find a free piece?`, 'happy');
    else if (lots && userMoves.current > 0 && userMoves.current % 4 === 0) say('Safety Check before you move: any checks, captures or threats?', 'think');
  }, [myTurn, o.fen, o.plyCount, threatsOn, guard, help.talk, o.botName, analyse, say]);

  /** Called right after the user moves (and before the bot replies). */
  const afterUserMove = useCallback(
    async (fenBefore: string, fenAfter: string, lan: string, san: string) => {
      if (!enabled) return;
      userMoves.current++;
      setThreatShapes([]);
      setGuardShapes([]);
      setMarks(new Map());
      setJudging(true);
      try {
        const [before, after] = await Promise.all([analyse(fenBefore), analyse(fenAfter)]);
        if (!alive.current) return;
        const j = judgeMove(before, after, lan);
        const stop = retries.current > 0 && shouldGuard(help, j);
        const cls = j.cls === 'mistake' || j.cls === 'blunder' ? j.cls : stop ? 'blunder' : null;
        if (cls) logMistake({ fen: fenBefore, played: san, best: sanOf(fenBefore, j.best), cls, loss: j.loss, botId: o.botId, guarded: stop });
        if (stop) {
          setGuard({ judgement: j, fenBefore, san });
          if (j.threat) setGuardShapes([{ orig: j.threat.slice(0, 2) as Square, dest: j.threat.slice(2, 4) as Square, brush: 'red' }]);
          sounds.wrong();
          say(guardText(j, fenAfter, o.botName), 'alert');
        } else if (help.talk === 'lots') {
          if ((j.cls === 'best' || j.cls === 'excellent') && Math.random() < 0.35) say(pick(PRAISE), 'cheer');
          else if (j.cls === 'inaccuracy' && Math.random() < 0.5) say('Okay. There was something a little better there.', 'think');
          else if (cls) say('Hmm, that one could cost you. Watch what happens next.', 'think');
        } else if (cls && help.talk === 'key') say('Hmm, that move may cost you. Keep your eyes open.', 'think');
      } finally {
        if (alive.current) setJudging(false);
      }
    },
    [enabled, help, analyse, say, o.botId, o.botName],
  );

  const tryAgain = useCallback(() => {
    if (!guard) return;
    o.undoLast();
    if (Number.isFinite(retries.current)) {
      retries.current -= 1;
      setRetriesLeft(retries.current);
    }
    setGuard(null);
    setGuardShapes([]); // the arrow was for the position after the move, which is gone now
    say(`Okay! Find a safer move. Before you move, ask: what can ${o.botName} take?`, 'think');
  }, [guard, o, say]);

  const keepMove = useCallback(() => {
    setGuard(null);
    setGuardShapes([]);
    say("Okay, let's play on and see.", 'think');
  }, [say]);

  const hint = useCallback(async () => {
    if (!myTurn || guard || hintsLeft <= 0) return;
    const fen = o.fen;
    const best = (await analyse(fen)).best;
    if (!alive.current || !best) return;
    const c = new Chess(fen);
    const from = best.slice(0, 2) as Square;
    const piece = c.get(from);
    const move = c.move({ from, to: best.slice(2, 4), promotion: best[4] });
    if (!piece) return;
    setMarks(new Map([[from, 'hint']]));
    if (Number.isFinite(hintsLeft)) setHintsLeft((n) => n - 1);
    const extra = move.san.includes('#')
      ? ' It can finish the game!'
      : move.san.includes('+')
        ? ' Can it give check?'
        : move.isCapture()
          ? ' Is there something it can take?'
          : ' Where would it be better placed?';
    say(`Look at your ${NAME[piece.type]} on ${from}.${extra}`, 'think');
  }, [myTurn, guard, hintsLeft, o.fen, analyse, say]);

  const toggleThreats = useCallback(() => setThreatsOn((v) => !v), []);
  // A stable array, so the board is not re-set on every render.
  const shapes = useMemo(() => [...threatShapes, ...guardShapes], [threatShapes, guardShapes]);

  return {
    enabled,
    help,
    line,
    judging,
    guard,
    retriesLeft,
    hintsLeft,
    threatsOn,
    shapes,
    marks,
    afterUserMove,
    tryAgain,
    keepMove,
    hint,
    toggleThreats,
  };
}
