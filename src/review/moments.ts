// What Remy says in Game Review. Every claim is built from checked facts only: legal chess.js
// moves, the exchange count on a square, and the engine's lines. Nothing is guessed.
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { Color } from '../chess/game';
import type { EngineLine } from '../engine/stockfish';
import { exchangeGain, passTurn } from '../coach/threats';
import { isError, LABEL_INFO, sanOf, type GameReview, type Label, type ParsedGame, type ReviewPly } from './analysis';

const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** What a mistake was about. Phase 5's weak-spot engine adds pins, skewers and more. */
export type Theme = 'allowed-mate' | 'missed-mate' | 'hung-piece' | 'missed-win' | 'fork' | 'other';

export interface Names {
  /** Who made the move ("you", "White"). */
  mover: (c: Color) => string;
  /** The other side ("Pip", "Black"). */
  other: (c: Color) => string;
  /** "your" / "White's". */
  moverPossessive: (c: Color) => string;
  /** The other side's: "Pip's" / "your" / "Black's". */
  otherPossessive: (c: Color) => string;
}

export function namesFor(perspective: Color | null, botName: string): Names {
  const side = (c: Color) => (c === 'w' ? 'White' : 'Black');
  if (!perspective) {
    return {
      mover: side,
      other: (c) => side(c === 'w' ? 'b' : 'w'),
      moverPossessive: (c) => `${side(c)}'s`,
      otherPossessive: (c) => `${side(c === 'w' ? 'b' : 'w')}'s`,
    };
  }
  return {
    mover: (c) => (c === perspective ? 'you' : botName),
    other: (c) => (c === perspective ? botName : 'you'),
    moverPossessive: (c) => (c === perspective ? 'your' : `${botName}'s`),
    otherPossessive: (c) => (c === perspective ? `${botName}'s` : 'your'),
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function play(fen: string, uci: string): Chess | null {
  try {
    const c = new Chess(fen);
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return c;
  } catch {
    return null;
  }
}

/** Pieces (and the king) the piece on `sq` attacks, counting only attacks that win material or give check. */
export function forkTargets(fen: string, sq: Square): PieceSymbol[] {
  const c = new Chess(fen);
  const mover = c.get(sq);
  if (!mover) return [];
  const targets: PieceSymbol[] = [];
  // Check: the side to move's king is attacked by the piece on sq (it just moved there).
  const king = c.findPiece({ type: 'k', color: c.turn() })[0];
  if (king && c.inCheck() && c.attackers(king, mover.color).includes(sq)) targets.push('k');
  const again = passTurn(fen);
  if (!again) return targets;
  const a = new Chess(again);
  for (const m of a.moves({ verbose: true })) {
    // Pawns do not count: a "fork" of a king and a pawn is not worth a lesson.
    if (m.from !== sq || !m.captured || m.captured === 'k' || m.captured === 'p') continue;
    if (exchangeGain(again, m.from, m.to) >= 100 && !targets.includes(m.captured)) targets.push(m.captured);
  }
  return targets;
}

const list = (ps: PieceSymbol[]) => {
  const names = ps.map((p) => NAME[p]);
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

export interface Explained {
  theme: Theme;
  text: string;
}

/** What the played move allowed: the opponent's best reply, explained. */
export function explainReply(ply: ReviewPly, after: EngineLine, names: Names): Explained | null {
  if (new Chess(ply.fenAfter).isStalemate()) return { theme: 'other', text: 'This is stalemate, so the game ends in a draw.' };
  const reply = after.best;
  if (!reply) return null;
  // Mid-sentence, so never capitalised: "This lets you checkmate", "This lets Pip checkmate".
  const opp = names.other(ply.color);
  const your = names.moverPossessive(ply.color);
  const replySan = sanOf(ply.fenAfter, reply);
  if (after.mate !== null && after.mate > 0) {
    return after.mate === 1
      ? { theme: 'allowed-mate', text: `This lets ${opp} checkmate with ${replySan}.` }
      : { theme: 'allowed-mate', text: `This lets ${opp} force checkmate in ${after.mate} moves, starting with ${replySan}.` };
  }
  const from = reply.slice(0, 2) as Square;
  const to = reply.slice(2, 4) as Square;
  const target = new Chess(ply.fenAfter).get(to);
  if (target && target.color === ply.color && target.type !== 'k') {
    const gain = exchangeGain(ply.fenAfter, from, to);
    if (gain >= 200) {
      const taken = play(ply.fenAfter, reply);
      const defended = !!taken?.moves({ verbose: true }).some((m) => m.to === to);
      return {
        theme: 'hung-piece',
        text: defended
          ? `This leaves ${your} ${NAME[target.type]} on ${to} without enough protection: ${opp} can win it with ${replySan}.`
          : `This leaves ${your} ${NAME[target.type]} on ${to} unprotected, so ${opp} can just take it with ${replySan}.`,
      };
    }
  }
  const afterReply = play(ply.fenAfter, reply);
  if (afterReply) {
    const forked = forkTargets(afterReply.fen(), to);
    if (forked.length >= 2) return { theme: 'fork', text: `This allows ${replySan}, a fork: it attacks ${your} ${list(forked)} at once.` };
    if (afterReply.inCheck()) return { theme: 'other', text: `This lets ${opp} answer with ${replySan}, with check, and take over.` };
  }
  return { theme: 'other', text: `${cap(names.otherPossessive(ply.color))} strongest answer is ${replySan}.` };
}

/** What the engine's best move would have done, explained. */
export function explainBest(ply: ReviewPly, before: EngineLine, names: Names): Explained | null {
  const best = before.best;
  if (!best || best === ply.lan) return null;
  const bestSan = sanOf(ply.fenBefore, best);
  const theirs = names.otherPossessive(ply.color);
  const afterBest = play(ply.fenBefore, best);
  if (!afterBest) return null;
  if (afterBest.isCheckmate()) return { theme: 'missed-mate', text: `${bestSan} was checkmate!` };
  if (before.mate !== null && before.mate > 0)
    return { theme: 'missed-mate', text: `${bestSan} starts a forced checkmate in ${before.mate} moves.` };
  const from = best.slice(0, 2) as Square;
  const to = best.slice(2, 4) as Square;
  const target = new Chess(ply.fenBefore).get(to);
  if (target && target.color !== ply.color) {
    const gain = exchangeGain(ply.fenBefore, from, to);
    if (gain >= 200) {
      const defended = afterBest.moves({ verbose: true }).some((m) => m.to === to);
      return {
        theme: 'missed-win',
        text: defended
          ? `${bestSan} wins ${theirs} ${NAME[target.type]} on ${to}.`
          : `${bestSan} takes ${theirs} ${NAME[target.type]} on ${to} for free.`,
      };
    }
  }
  // Rescues a piece that was under attack.
  const flipped = passTurn(ply.fenBefore);
  if (flipped) {
    const moved = new Chess(ply.fenBefore).get(from);
    const threatened = new Chess(flipped)
      .moves({ verbose: true })
      .some((m) => m.to === from && exchangeGain(flipped, m.from, m.to) >= 200);
    if (moved && threatened) return { theme: 'other', text: `${bestSan} moves ${names.moverPossessive(ply.color)} ${NAME[moved.type]} out of danger.` };
  }
  const forked = forkTargets(afterBest.fen(), to);
  if (forked.length >= 2) return { theme: 'missed-win', text: `${bestSan} was a fork: it attacks the ${list(forked)} at once.` };
  if (afterBest.inCheck()) return { theme: 'other', text: `${bestSan}, with check, was stronger.` };
  return { theme: 'other', text: `The best move was ${bestSan}.` };
}

const THEME_ORDER: Theme[] = ['allowed-mate', 'missed-mate', 'hung-piece', 'missed-win', 'fork', 'other'];

/** Remy's comment on one move (used by the move list and the key moments). */
export function commentOn(game: ParsedGame, review: GameReview, i: number, names: Names): { text: string; theme?: Theme; bestText?: string } {
  const ply = game.plies[i];
  const m = review.moves[i];
  const label = m.label;
  const who = cap(names.mover(ply.color));
  const youWord = who === 'You';
  if (new Chess(ply.fenAfter).isCheckmate()) return { text: `Checkmate! ${ply.san} ends the game.` };
  if (label === 'brilliant') {
    const piece = biggestOffer(ply);
    return {
      text: `Brilliant! ${who} offered ${youWord ? 'your' : 'a'} ${piece} with ${ply.san}, and the engine agrees: it was the best idea.`,
    };
  }
  if (label === 'great') return { text: `Great move! ${ply.san} was the only good move here: every other move was clearly worse.` };
  if (label === 'forced') return { text: `${ply.san} was the only legal move.` };
  if (!isError(label)) {
    if (label === 'best') return { text: `${ply.san} is the best move.` };
    return { text: `${ply.san} is ${label === 'excellent' ? 'an excellent' : 'a good'} move.${m.bestSan && m.best !== ply.lan ? ` The engine slightly preferred ${m.bestSan}.` : ''}` };
  }
  const reply = explainReply(ply, review.lines[i + 1], names);
  const best = explainBest(ply, review.lines[i], names);
  const themes = [reply?.theme, best?.theme].filter((t): t is Theme => !!t && t !== 'other');
  // A missed mate or missed win is the main point when the reply itself is harmless.
  const theme = themes.sort((a, b) => THEME_ORDER.indexOf(a) - THEME_ORDER.indexOf(b))[0] ?? 'other';
  const name = label === 'inaccuracy' ? 'an inaccuracy' : label === 'miss' ? 'a miss' : `a ${label}`;
  const swing = swingText(m.winBefore, m.winAfter, names.moverPossessive(ply.color));
  const lead = swing ? `${ply.san} is ${name}: ${swing}.` : `${ply.san} is ${name}.`;
  const missLead = label === 'miss' && !(theme === 'missed-mate' || theme === 'missed-win') ? ` ${who} had a chance to punish ${names.otherPossessive(ply.color)} mistake.` : '';
  // The clearest explanation: a concrete punishment (mate, a hung piece, a fork), else what was
  // better, else the opponent's best answer.
  const concrete = reply && reply.theme !== 'other' ? reply : null;
  const main = theme === 'missed-mate' || theme === 'missed-win' ? best?.text : (concrete ?? best ?? reply)?.text;
  return {
    text: [lead + missLead, main].filter(Boolean).join(' '),
    theme,
    bestText: best?.text,
  };
}

/** How a side's position is described at a given win chance. */
export function standing(win: number): string {
  if (win >= 85) return 'winning';
  if (win >= 65) return 'better';
  if (win > 35) return 'about equal';
  if (win > 15) return 'worse';
  return 'losing';
}

/** "your position went from winning to about equal", or '' when it stayed in the same band. */
function swingText(before: number, after: number, possessive: string): string {
  const a = standing(before);
  const b = standing(after);
  return a === b ? '' : `${possessive} position went from ${a} to ${b}`;
}

function biggestOffer(ply: ReviewPly): string {
  const c = new Chess(ply.fenAfter);
  let best: PieceSymbol = ply.piece;
  let gain = -1;
  for (const m of c.moves({ verbose: true })) {
    if (!m.captured || m.captured === 'k') continue;
    const g = exchangeGain(ply.fenAfter, m.from, m.to);
    if (g > gain) {
      gain = g;
      best = m.captured;
    }
  }
  return NAME[best];
}

// ------------------------------------------------------------------ key moments

export interface KeyMoment {
  /** Index into the game's plies. */
  index: number;
  kind: 'error' | 'good';
  label: Label;
  theme?: Theme;
  text: string;
  bestText?: string;
}

/** How much a moment matters: win chance lost, with a missed mate always counting. */
function severity(review: GameReview, i: number): number {
  const m = review.moves[i];
  const before = review.lines[i];
  const missedMate = m.label === 'miss' && before.mate !== null && before.mate > 0;
  return Math.max(m.loss, missedMate ? 0.15 : 0);
}

/**
 * The 3-5 moments worth a walkthrough: the side's biggest errors (mistakes, misses, blunders,
 * topped up with inaccuracies), plus its best brilliant or great move. `side` null = both sides.
 */
export function pickKeyMoments(game: ParsedGame, review: GameReview, side: Color | null, names: Names): KeyMoment[] {
  const mine = game.plies.map((_, i) => i).filter((i) => side === null || game.plies[i].color === side);
  const errors = mine
    .filter((i) => ['mistake', 'miss', 'blunder'].includes(review.moves[i].label))
    .sort((a, b) => severity(review, b) - severity(review, a))
    .slice(0, 4);
  if (errors.length < 3) {
    const extra = mine
      .filter((i) => review.moves[i].label === 'inaccuracy')
      .sort((a, b) => review.moves[b].loss - review.moves[a].loss)
      .slice(0, 3 - errors.length);
    errors.push(...extra);
  }
  const goods = mine
    .filter((i) => review.moves[i].label === 'brilliant' || review.moves[i].label === 'great')
    .sort((a, b) => (review.moves[a].label === 'brilliant' ? 0 : 1) - (review.moves[b].label === 'brilliant' ? 0 : 1))
    .slice(0, errors.length ? 1 : 3);
  return [...errors, ...goods]
    .slice(0, 5)
    .sort((a, b) => a - b)
    .map((i) => {
      const c = commentOn(game, review, i, names);
      const label = review.moves[i].label;
      return { index: i, kind: isError(label) ? 'error' : 'good', label, theme: c.theme, text: c.text, bestText: c.bestText };
    });
}

// ------------------------------------------------------------------ "your lesson from this game"

export interface GameLesson {
  text: string;
  /** A Stage 0 lesson to replay (Phase 5 adds mini-lessons and themed puzzles). */
  lessonId?: string;
  /** The ply of the biggest slip, to retry it, when no lesson fits. */
  retryIndex?: number;
}

/** One sentence for the side's biggest leak, plus the lesson that covers it. */
export function lessonFromGame(
  game: ParsedGame,
  review: GameReview,
  side: Color,
  opts: { otherName: string; stalemate: boolean },
): GameLesson {
  const mine = game.plies.map((_, i) => i).filter((i) => game.plies[i].color === side);
  const themes = new Map<Theme, number>();
  const names = namesFor(side, opts.otherName);
  for (const i of mine) {
    if (!isError(review.moves[i].label)) continue;
    const t = commentOn(game, review, i, names).theme ?? 'other';
    themes.set(t, (themes.get(t) ?? 0) + 1);
  }
  const count = (t: Theme) => themes.get(t) ?? 0;
  const last = review.whiteWins[review.whiteWins.length - 2] ?? 50;
  const myLast = side === 'w' ? last : 100 - last;
  if (opts.stalemate && myLast > 80)
    return { text: 'You were winning, but the game ended in stalemate. When you are far ahead, make sure the enemy king always has a legal move.', lessonId: 'mate' };
  if (count('allowed-mate'))
    return { text: 'You walked into checkmate. Before every move, ask: can a queen or rook reach my king?', lessonId: 'mate' };
  if (count('missed-mate'))
    return { text: 'You had checkmate and missed it. Every move, look at your checks first: one of them might be mate.', lessonId: 'mate' };
  if (count('hung-piece')) {
    const n = count('hung-piece');
    return {
      text: `${n === 1 ? 'Once' : n === 2 ? 'Twice' : `${n} times`} this game you left a piece where it could be taken. Before every move, ask: what can ${opts.otherName} take?`,
      lessonId: 'values',
    };
  }
  if (count('missed-win'))
    return { text: `${opts.otherName} left pieces you could win. Before every move, look at every capture you have.`, lessonId: 'values' };
  if (count('fork'))
    return { text: 'Watch out for forks: one piece attacking two of yours at once. Knights are the sneakiest forkers.', lessonId: 'knight' };
  const castled = mine.some((i) => /^O-O/.test(game.plies[i].san));
  if (!castled && mine.length >= 15)
    return { text: 'You never castled. Castle in the first 10 moves to tuck your king away and bring a rook into the game.', lessonId: 'castling' };
  const errors = mine.filter((i) => isError(review.moves[i].label));
  if (!errors.length) return { text: 'A clean game: no inaccuracies, mistakes or blunders. Time to take on a stronger bot!' };
  const worst = [...errors].sort((a, b) => review.moves[b].loss - review.moves[a].loss)[0];
  if (review.moves[worst].loss >= 0.1)
    return {
      text: `Your biggest slip was ${game.plies[worst].san}. Before every move, do a Safety Check: what are ${opts.otherName}'s checks, captures and threats after it?`,
      retryIndex: worst,
    };
  return { text: 'No big slips this game, just a few small inaccuracies. Keep doing a Safety Check before every move: checks, captures and threats.' };
}

export const labelPhrase = (l: Label) => LABEL_INFO[l].name;
