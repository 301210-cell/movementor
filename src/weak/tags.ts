// Names what a mistake was about (App Map section 9, "Name the cause"). Every tag comes from the
// rules (chess.js moves and attacks), the exchange count on a square, or the engine's own line.
// Nothing is guessed: a move that fits no pattern gets no tag.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { exchangeGain, passTurn } from '../coach/threats';
import { forkTargets } from '../review/moments';

/** Tactic themes. The keys match the Lichess puzzle themes, so a tag can pick themed puzzles. */
export type Tag =
  | 'backRankMate'
  | 'mate'
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'discoveredAttack'
  | 'doubleCheck'
  | 'hangingPiece'
  | 'promotion';

/** Most specific first: a back-rank mate is also a mate, and is named as such. */
export const TAG_ORDER: Tag[] = ['backRankMate', 'mate', 'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'hangingPiece', 'promotion'];

/** The engine line for the side to move: its best move, a mate count and the moves after. */
export interface LineInfo {
  best: string;
  mate: number | null;
  pv?: string[];
}

const VALUE: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIRS: Partial<Record<PieceSymbol, number[][]>> = { b: DIAG, r: ORTHO, q: [...DIAG, ...ORTHO] };

const sqOf = (f: number, r: number) => `${String.fromCharCode(97 + f)}${r + 1}` as Square;
const fileOf = (s: Square) => s.charCodeAt(0) - 97;
const rankOf = (s: Square) => Number(s[1]) - 1;
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

function play(fen: string, uci: string): Chess | null {
  try {
    const c = new Chess(fen);
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return c;
  } catch {
    return null;
  }
}

/** The first two pieces met along a ray from `from` (the start square itself is skipped). */
function ray(c: Chess, from: Square, [df, dr]: number[]) {
  const hits: { sq: Square; type: PieceSymbol; color: Color }[] = [];
  let f = fileOf(from) + df;
  let r = rankOf(from) + dr;
  while (f >= 0 && f < 8 && r >= 0 && r < 8 && hits.length < 2) {
    const sq = sqOf(f, r);
    const p = c.get(sq);
    if (p) hits.push({ sq, type: p.type, color: p.color });
    f += df;
    r += dr;
  }
  return hits;
}

function sliders(c: Chess, color: Color) {
  return c.board().flat().filter((p) => p && p.color === color && DIRS[p.type]).map((p) => ({ sq: p!.square, type: p!.type }));
}

const defended = (c: Chess, sq: Square, by: Color) => c.attackers(sq, by).length > 0;

/**
 * Pins and skewers that `by`'s bishops, rooks and queens make against the other side.
 * - Pin: the front piece shields a bigger one (the king, or a piece the slider would win).
 * - Skewer: the front piece is the bigger one and must move, so the piece behind it falls.
 * Pawns in front are left out: those lines are rarely the point of a mistake.
 */
export function linesOf(c: Chess, by: Color): { kind: 'pin' | 'skewer'; slider: Square; front: Square; back: Square }[] {
  const out: { kind: 'pin' | 'skewer'; slider: Square; front: Square; back: Square }[] = [];
  const victim = other(by);
  for (const s of sliders(c, by)) {
    for (const d of DIRS[s.type]!) {
      const [front, back] = ray(c, s.sq, d);
      if (!front || !back || front.color !== victim || back.color !== victim || front.type === 'p') continue;
      const backLoose = !defended(c, back.sq, victim);
      if (back.type === 'k' || (VALUE[back.type] > VALUE[front.type] && (VALUE[back.type] > VALUE[s.type] || backLoose))) {
        if (front.type !== 'k') out.push({ kind: 'pin', slider: s.sq, front: front.sq, back: back.sq });
      } else if (
        back.type !== 'p' &&
        VALUE[front.type] > VALUE[back.type] &&
        (front.type === 'k' || VALUE[front.type] > VALUE[s.type]) &&
        (VALUE[back.type] >= VALUE[s.type] || backLoose)
      ) {
        out.push({ kind: 'skewer', slider: s.sq, front: front.sq, back: back.sq });
      }
    }
  }
  return out;
}

/** Was the mate at the end of this line a back-rank mate? (Rook or queen on the king's home rank, king hemmed in by its own pieces.) */
export function isBackRankMate(c: Chess): boolean {
  if (!c.isCheckmate()) return false;
  const loser = c.turn();
  const king = c.findPiece({ type: 'k', color: loser })[0];
  if (!king) return false;
  const home = loser === 'w' ? 0 : 7;
  if (rankOf(king) !== home) return false;
  const checkers = c.attackers(king, other(loser));
  if (checkers.length !== 1) return false;
  const checker = c.get(checkers[0]);
  if (!checker || (checker.type !== 'r' && checker.type !== 'q') || rankOf(checkers[0]) !== home) return false;
  // At least one square in front of the king is blocked by its own piece.
  const fwd = loser === 'w' ? 1 : -1;
  const kf = fileOf(king);
  for (const f of [kf - 1, kf, kf + 1]) {
    if (f < 0 || f > 7) continue;
    const p = c.get(sqOf(f, home + fwd));
    if (p && p.color === loser) return true;
  }
  return false;
}

/** Plays the engine line out; returns the final position if it ends in checkmate. */
function mateAtEnd(fen: string, pv: string[] | undefined, maxPlies: number): Chess | null {
  if (!pv?.length) return null;
  const c = new Chess(fen);
  for (const uci of pv.slice(0, maxPlies)) {
    try {
      c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      return null;
    }
    if (c.isCheckmate()) return c;
  }
  return null;
}

/**
 * The themes of one move (`uci`, by the side to move in `fen`). `line` is the engine's line for
 * that side in `fen`; it is used for mates and for a promotion a move later.
 */
export function tagMove(fen: string, uci: string, line?: LineInfo): Tag[] {
  const before = new Chess(fen);
  const by = before.turn();
  const victim = other(by);
  const after = play(fen, uci);
  if (!after) return [];
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const tags = new Set<Tag>();

  // Mate: the move itself, or a forced mate the engine found starting with it.
  const forcedMate = line && line.best === uci && line.mate !== null && line.mate > 0;
  if (after.isCheckmate() || forcedMate) {
    tags.add('mate');
    const end = after.isCheckmate() ? after : mateAtEnd(fen, line?.pv, 2 * (line?.mate ?? 0) - 1);
    if (end && isBackRankMate(end)) tags.add('backRankMate');
  }

  // A piece left without enough protection: the capture wins most of what it takes.
  const target = before.get(to);
  if (target && target.color === victim && target.type !== 'p' && target.type !== 'k') {
    const gain = exchangeGain(fen, from, to);
    if (gain >= Math.max(200, VALUE[target.type] - 100)) tags.add('hangingPiece');
  }

  // Fork: the moved piece attacks two or more things it can really win (or the king plus one).
  if (forkTargets(after.fen(), to).length >= 2) tags.add('fork');

  // New pins and skewers (a line that was already there before the move does not count).
  const had = new Set(linesOf(before, by).map((l) => `${l.kind}-${l.front}-${l.back}`));
  for (const l of linesOf(after, by)) if (!had.has(`${l.kind}-${l.front}-${l.back}`)) tags.add(l.kind);

  // Discovered attack: moving this piece opens a line for another of `by`'s pieces.
  const king = after.findPiece({ type: 'k', color: victim })[0];
  const checkers = king ? after.attackers(king, by) : [];
  if (checkers.length >= 2) tags.add('doubleCheck');
  const flipped = passTurn(after.fen());
  const ownThreat = after.inCheck() || (target ? VALUE[target.type] >= 300 : false) || forkTargets(after.fen(), to).length >= 1;
  for (const s of sliders(after, by)) {
    if (s.sq === to) continue;
    for (const d of DIRS[s.type]!) {
      const [first] = ray(after, s.sq, d);
      if (!first || first.color !== victim) continue;
      // The line must have run through the square the piece left.
      const blocked = ray(before, s.sq, d)[0];
      if (!blocked || blocked.sq !== from) continue;
      if (first.type === 'k') tags.add('discoveredAttack');
      else if (VALUE[first.type] >= 300 && ownThreat && flipped && exchangeGain(flipped, s.sq, first.sq) >= 200) tags.add('discoveredAttack');
    }
  }

  // Promotion now, or right after the opponent's reply in the engine line.
  if (uci.length === 5 || (line && line.best === uci && line.pv && line.pv[2]?.length === 5)) tags.add('promotion');

  return TAG_ORDER.filter((t) => tags.has(t));
}

/**
 * The cause of a mistake: what it allowed (the opponent's best reply) and what it missed (the
 * mover's best move). `before` is the engine line for the mover before the move, `after` the
 * line for the opponent after it.
 */
export function tagMistake(fenBefore: string, played: string, before: LineInfo, after: LineInfo): { allowed: Tag[]; missed: Tag[] } {
  const fenAfter = play(fenBefore, played)?.fen();
  const allowed = fenAfter && after.best ? tagMove(fenAfter, after.best, after) : [];
  const missed = before.best && before.best !== played ? tagMove(fenBefore, before.best, before) : [];
  // Letting a forced mate go is a missed mate even when the first move of it is quiet.
  if (before.mate !== null && before.mate > 0 && !missed.includes('mate')) missed.unshift('mate');
  return { allowed, missed };
}

/** The tag a card is filed under: what the move allowed comes first, then what it missed. */
export function mainTag(t: { allowed: Tag[]; missed: Tag[] }): Tag | null {
  return t.allowed[0] ?? t.missed[0] ?? null;
}

export type Phase = 'opening' | 'middlegame' | 'endgame';

/** Bishops, knights, rooks and queens on the board (both sides). */
function pieceCount(c: Chess) {
  return c.board().flat().filter((p) => p && p.type !== 'p' && p.type !== 'k').length;
}

/** Game phase: the first 10 moves are the opening; 6 or fewer pieces (both sides, not pawns or kings) is an endgame. */
export function phaseOf(fen: string): Phase {
  const c = new Chess(fen);
  if (pieceCount(c) <= 6) return 'endgame';
  return Number(fen.split(' ')[5] ?? 1) <= 10 ? 'opening' : 'middlegame';
}

/** The endgame type, as a Lichess puzzle theme, or null outside the endgame. */
export function endgameKind(fen: string): string | null {
  const c = new Chess(fen);
  if (pieceCount(c) > 6) return null;
  const types = new Set(c.board().flat().filter((p) => p && p.type !== 'p' && p.type !== 'k').map((p) => p!.type));
  if (types.size === 0) return 'pawnEndgame';
  if (types.size === 1) {
    const [t] = types;
    return { r: 'rookEndgame', q: 'queenEndgame', b: 'bishopEndgame', n: 'knightEndgame' }[t as 'r' | 'q' | 'b' | 'n'];
  }
  return 'endgame';
}
