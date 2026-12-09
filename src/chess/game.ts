// Chess rules layer. All legality comes from chess.js; this file only reads its state.
// Draw handling follows Chess.com: threefold repetition and the 50-move rule end the game automatically.
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';

export type Color = 'w' | 'b';
export type EndReason =
  | 'checkmate'
  | 'stalemate'
  | 'insufficient'
  | 'threefold'
  | 'fifty-move'
  | 'resign'
  | 'agreed';

export interface GameResult {
  winner: Color | null; // null = draw
  reason: EndReason;
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const PIECE_VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const REASON_TEXT: Record<EndReason, string> = {
  checkmate: 'by checkmate',
  stalemate: 'by stalemate',
  insufficient: 'by insufficient material',
  threefold: 'by threefold repetition',
  'fifty-move': 'by the 50-move rule',
  resign: 'by resignation',
  agreed: 'by agreement',
};

/** Result of the current position, or null if the game goes on. */
export function positionResult(chess: Chess): GameResult | null {
  if (chess.isCheckmate()) return { winner: chess.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' };
  if (chess.isStalemate()) return { winner: null, reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { winner: null, reason: 'insufficient' };
  if (chess.isThreefoldRepetition()) return { winner: null, reason: 'threefold' };
  if (chess.isDrawByFiftyMoves()) return { winner: null, reason: 'fifty-move' };
  return null;
}

/** Legal destinations per square, in the shape chessground wants. */
export function legalDests(chess: Chess): Map<Square, Square[]> {
  const dests = new Map<Square, Square[]>();
  for (const m of chess.moves({ verbose: true })) {
    const list = dests.get(m.from);
    if (list) {
      if (!list.includes(m.to)) list.push(m.to);
    } else dests.set(m.from, [m.to]);
  }
  return dests;
}

export function needsPromotion(chess: Chess, from: Square, to: Square): boolean {
  return chess.moves({ verbose: true }).some((m) => m.from === from && m.to === to && m.promotion);
}

export function colorName(c: Color): 'white' | 'black' {
  return c === 'w' ? 'white' : 'black';
}

export interface PlyRecord {
  san: string;
  from: Square;
  to: Square;
  color: Color;
  fen: string; // position after the move
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  isCheck: boolean;
  isCastle: boolean;
}

export function toPly(move: Move, chess: Chess): PlyRecord {
  return {
    san: move.san,
    from: move.from,
    to: move.to,
    color: move.color,
    fen: chess.fen(),
    captured: move.captured,
    promotion: move.promotion,
    isCheck: chess.inCheck(),
    isCastle: move.isKingsideCastle() || move.isQueensideCastle(),
  };
}

/** Pieces each side has captured, in display order, plus the material balance (white minus black). */
export function materialInfo(plies: PlyRecord[], upto: number) {
  const capturedBy: Record<Color, PieceSymbol[]> = { w: [], b: [] };
  let balance = 0;
  for (let i = 0; i < upto; i++) {
    const p = plies[i];
    if (p.captured) {
      capturedBy[p.color].push(p.captured);
      balance += (p.color === 'w' ? 1 : -1) * PIECE_VALUE[p.captured];
    }
    if (p.promotion) balance += (p.color === 'w' ? 1 : -1) * (PIECE_VALUE[p.promotion] - 1);
  }
  const order: PieceSymbol[] = ['p', 'n', 'b', 'r', 'q'];
  for (const c of ['w', 'b'] as Color[]) capturedBy[c].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return { capturedBy, balance };
}

/** PGN text with the Seven Tag Roster. */
export function buildPgn(plies: PlyRecord[], tags: { white: string; black: string; result: string; date: Date; fen?: string }): string {
  const d = tags.date;
  const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  const head = [
    `[Event "MoveMentor game"]`,
    `[Site "MoveMentor"]`,
    `[Date "${date}"]`,
    `[Round "-"]`,
    `[White "${tags.white}"]`,
    `[Black "${tags.black}"]`,
    `[Result "${tags.result}"]`,
    ...(tags.fen && tags.fen !== START_FEN ? ['[SetUp "1"]', `[FEN "${tags.fen}"]`] : []),
  ].join('\n');
  const parts: string[] = [];
  plies.forEach((p, i) => {
    if (i % 2 === 0) parts.push(`${i / 2 + 1}.`);
    parts.push(p.san);
  });
  parts.push(tags.result);
  return `${head}\n\n${parts.join(' ')}\n`;
}

export function resultString(r: GameResult | null): string {
  if (!r) return '*';
  if (r.winner === null) return '1/2-1/2';
  return r.winner === 'w' ? '1-0' : '0-1';
}
