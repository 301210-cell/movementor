// Game Review (App Map section 11): every position is scored by Stockfish, then each move gets a
// label (Chess.com-style cut-offs on win chance lost) and each side an accuracy (the published
// Lichess formula). The pure parts here are tested with made-up engine lines in tests/review.test.ts.
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { AnalyseOptions, EngineLine } from '../engine/stockfish';
import type { Color } from '../chess/game';
import { START_FEN } from '../chess/game';
import { exchangeGain, passTurn } from '../coach/threats';

export type Label =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'forced'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

/** Display order, best first. */
export const LABELS: Label[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'forced', 'inaccuracy', 'mistake', 'miss', 'blunder'];

export const LABEL_INFO: Record<Label, { name: string; glyph: string; color: string; ink: string }> = {
  brilliant: { name: 'Brilliant', glyph: '!!', color: '#f4b942', ink: '#1a2233' },
  great: { name: 'Great', glyph: '!', color: '#2ec4b6', ink: '#0f1a2b' },
  best: { name: 'Best', glyph: '★', color: '#3fb97f', ink: '#0f1a2b' },
  excellent: { name: 'Excellent', glyph: '✓✓', color: '#74c69d', ink: '#0f1a2b' },
  good: { name: 'Good', glyph: '✓', color: '#8fb9a0', ink: '#0f1a2b' },
  forced: { name: 'Forced', glyph: '→', color: '#8fa3bf', ink: '#0f1a2b' },
  inaccuracy: { name: 'Inaccuracy', glyph: '?!', color: '#e9d985', ink: '#1a2233' },
  mistake: { name: 'Mistake', glyph: '?', color: '#f08a3c', ink: '#1a2233' },
  miss: { name: 'Miss', glyph: '✗', color: '#d9467a', ink: '#ffffff' },
  blunder: { name: 'Blunder', glyph: '??', color: '#e5534b', ink: '#ffffff' },
};

/** Labels that count as an error (shown in red/orange, can be a key moment). */
export const isError = (l: Label) => l === 'inaccuracy' || l === 'mistake' || l === 'miss' || l === 'blunder';

// ------------------------------------------------------------------ the game, move by move

export interface ReviewPly {
  san: string;
  lan: string;
  from: Square;
  to: Square;
  color: Color;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  fenBefore: string;
  fenAfter: string;
  /** Legal moves the mover had (1 = forced). */
  legalCount: number;
}

export interface ParsedGame {
  startFen: string;
  plies: ReviewPly[];
}

/** Reads a saved game's PGN (custom start positions come from its FEN tag). */
export function parseGame(pgn: string): ParsedGame {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const history = chess.history({ verbose: true });
  const startFen = history[0]?.before ?? /\[FEN "([^"]+)"\]/.exec(pgn)?.[1] ?? START_FEN;
  const counter = new Chess(startFen);
  const plies: ReviewPly[] = history.map((m) => {
    const legalCount = counter.moves().length;
    counter.move(m.lan);
    return {
      san: m.san,
      lan: m.lan,
      from: m.from,
      to: m.to,
      color: m.color,
      piece: m.piece,
      captured: m.captured,
      promotion: m.promotion,
      fenBefore: m.before,
      fenAfter: m.after,
      legalCount,
    };
  });
  return { startFen, plies };
}

// ------------------------------------------------------------------ win chance and accuracy

export type Score = Pick<EngineLine, 'cp' | 'mate'>;

const CEILING = 1000;

/** Centipawns for the side to move, capped at ±1000 the Lichess way (a mate counts as ±1000). */
export function cappedCp(s: Score): number {
  if (s.mate !== null) return s.mate > 0 ? CEILING : -CEILING; // mate 0 = the side to move is mated
  return Math.max(-CEILING, Math.min(CEILING, s.cp ?? 0));
}

/** Win chance 0-100 for the side to move (Lichess formula, capped centipawns). */
export function winPercent(s: Score): number {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cappedCp(s))) - 1);
}

/** Accuracy of one move from the mover's win% before and after (Lichess, with its +1 bonus). */
export function moveAccuracy(winBefore: number, winAfter: number): number {
  if (winAfter >= winBefore) return 100;
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * (winBefore - winAfter)) - 3.166924740191411;
  return Math.max(0, Math.min(100, raw + 1));
}

function stdDev(xs: number[]): number {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / xs.length);
}

/**
 * Game accuracy per side, as Lichess computes it: the average of a volatility-weighted mean and a
 * harmonic mean of the move accuracies. `whiteWins` holds White's win% for every position,
 * starting position first (one more entry than moves).
 */
export function gameAccuracy(whiteWins: number[], startColor: Color): Record<Color, number | null> {
  const n = whiteWins.length - 1;
  const out: Record<Color, number | null> = { w: null, b: null };
  if (n < 1) return out;
  const size = Math.max(2, Math.min(8, Math.floor(n / 10)));
  const windows: number[][] = [];
  for (let i = 0; i < Math.min(size, whiteWins.length) - 2; i++) windows.push(whiteWins.slice(0, size));
  for (let i = 0; i + size <= whiteWins.length; i++) windows.push(whiteWins.slice(i, i + size));
  const weights = windows.map((w) => Math.max(0.5, Math.min(12, stdDev(w))));
  const per: Record<Color, { acc: number; w: number }[]> = { w: [], b: [] };
  for (let i = 0; i < n; i++) {
    const color: Color = (i % 2 === 0) === (startColor === 'w') ? 'w' : 'b';
    const [prev, next] = [whiteWins[i], whiteWins[i + 1]];
    const acc = color === 'w' ? moveAccuracy(prev, next) : moveAccuracy(100 - prev, 100 - next);
    per[color].push({ acc, w: weights[i] });
  }
  for (const c of ['w', 'b'] as Color[]) {
    const list = per[c];
    if (!list.length) continue;
    const weighted = list.reduce((a, x) => a + x.acc * x.w, 0) / list.reduce((a, x) => a + x.w, 0);
    const harmonic = list.length / list.reduce((a, x) => a + 1 / Math.max(1, x.acc), 0);
    out[c] = (weighted + harmonic) / 2;
  }
  return out;
}

// ------------------------------------------------------------------ labels

const VALUE: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

/** The most material the side to move can win with one capture sequence (centipawns). */
function bestCapture(fen: string, ignore?: Square): number {
  let worst = 0;
  for (const m of new Chess(fen).moves({ verbose: true })) {
    if (!m.captured || m.captured === 'k' || m.to === ignore) continue;
    worst = Math.max(worst, exchangeGain(fen, m.from, m.to));
  }
  return worst;
}

/**
 * Material the mover newly gives away with this move (centipawns, positive = a sacrifice): the
 * best exchange the opponent then has, minus what the move itself took, minus what the opponent
 * could already take before it (so stepping out of a fork is not called a sacrifice). A threat to
 * the piece that moves does not count as "already": moving it into a new capture is still a sacrifice.
 */
export function sacrificeSize(p: ReviewPly): number {
  const gained = (p.captured ? VALUE[p.captured] : 0) + (p.promotion ? VALUE[p.promotion] - VALUE.p : 0);
  const flipped = passTurn(p.fenBefore);
  const already = flipped ? bestCapture(flipped, p.from) : 0;
  return bestCapture(p.fenAfter) - gained - already;
}

export interface LabelInput {
  ply: ReviewPly;
  /** Engine line for the mover in the position before the move. */
  before: EngineLine;
  /** Engine line for the opponent in the position after the move. */
  after: EngineLine;
  /** The previous move (by the opponent), if any. */
  prev?: { ply: ReviewPly; loss: number };
  /** The mover's win% before the opponent's previous move (two positions back). */
  winTwoBack?: number;
}

export interface LabelResult {
  label: Label;
  /** Win chance lost, 0-1 (0 for the engine's move). */
  loss: number;
  /** Mover's win% before and after. */
  winBefore: number;
  winAfter: number;
}

/**
 * The label for one move.
 * - Best / Excellent / Good / Inaccuracy / Mistake / Blunder: win chance lost (0, ≤2, ≤5, ≤10, ≤20, more).
 * - Miss: had mate in 1-2 and let it go, or did not punish the opponent's mistake.
 * - Brilliant: a sound piece sacrifice (best or nearly), not losing after it, not already crushing.
 * - Great: the only good move (the second-best is 20%+ worse); not a check escape, recapture or free capture.
 * - Forced: the only legal move.
 */
export function labelMove({ ply, before, after, prev, winTwoBack }: LabelInput): LabelResult {
  const winBefore = winPercent(before);
  const winAfter = 100 - winPercent(after);
  const isBest = ply.lan === before.best;
  const loss = isBest ? 0 : Math.max(0, (winBefore - winAfter) / 100);
  const res = (label: Label): LabelResult => ({ label, loss, winBefore, winAfter });

  if (ply.legalCount === 1) return res('forced');
  // Checkmate is simply the best move.
  if (new Chess(ply.fenAfter).isCheckmate()) return res('best');

  // Missed a short mate (and did not keep a mate going).
  const hadMate = before.mate !== null && before.mate > 0 && before.mate <= 2;
  const keepsMate = after.mate !== null && after.mate <= 0;
  if (hadMate && !keepsMate && !isBest) return res(winAfter < 50 ? 'blunder' : 'miss');

  // Did not punish the opponent's mistake: gave back the gift, but not more than that.
  if (prev && prev.loss >= 0.1 && loss >= 0.1 && winTwoBack !== undefined && winAfter >= winTwoBack - 2) return res('miss');

  if (loss > 0.05) return res(loss <= 0.1 ? 'inaccuracy' : loss <= 0.2 ? 'mistake' : 'blunder');

  if (loss <= 0.02 && winAfter >= 50 && winBefore <= 90 && sacrificeSize(ply) >= 150) return res('brilliant');

  if (isBest && before.second) {
    // The second line is scored for the mover, like `before`.
    const secondMover = winPercent(before.second);
    // Obvious moves are never "Great": getting out of check, taking back, or grabbing a free piece.
    const inCheck = new Chess(ply.fenBefore).inCheck();
    const recapture = prev?.ply.captured !== undefined && prev.ply.to === ply.to;
    const freeCapture = ply.captured !== undefined && exchangeGain(ply.fenBefore, ply.from, ply.to) >= 200;
    if (winBefore - secondMover >= 20 && winAfter >= 40 && !inCheck && !recapture && !freeCapture) return res('great');
  }

  if (isBest || loss <= 0) return res('best');
  return res(loss <= 0.02 ? 'excellent' : 'good');
}

// ------------------------------------------------------------------ whole-game review

export interface MoveReview extends LabelResult {
  /** Accuracy of this move, 0-100. */
  accuracy: number;
  /** The engine's best move in the position before (UCI), and as SAN. */
  best: string;
  bestSan: string;
  /** The opponent's best reply after the move (UCI). */
  reply?: string;
}

export interface GameReview {
  depth: number;
  moves: MoveReview[];
  /** White's win% at every position (starting position first). */
  whiteWins: number[];
  accuracy: Record<Color, number | null>;
  counts: Record<Color, Partial<Record<Label, number>>>;
  /** Engine lines, one per position (side to move's point of view). */
  lines: EngineLine[];
}

export function sanOf(fen: string, uci: string): string {
  if (!uci) return '';
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return uci;
  }
}

/** Builds the review from one engine line per position (positions = plies + 1). */
export function buildReview(game: ParsedGame, lines: EngineLine[], depth: number): GameReview {
  const moves: MoveReview[] = [];
  const counts: GameReview['counts'] = { w: {}, b: {} };
  game.plies.forEach((ply, i) => {
    const before = lines[i];
    const after = lines[i + 1];
    const prevMove = i > 0 ? { ply: game.plies[i - 1], loss: moves[i - 1].loss } : undefined;
    const winTwoBack = i > 1 ? winPercent(lines[i - 2]) : undefined;
    const lr = labelMove({ ply, before, after, prev: prevMove, winTwoBack });
    moves.push({
      ...lr,
      accuracy: moveAccuracy(lr.winBefore, lr.winAfter),
      best: before.best,
      bestSan: sanOf(ply.fenBefore, before.best),
      reply: after.best || undefined,
    });
    counts[ply.color][lr.label] = (counts[ply.color][lr.label] ?? 0) + 1;
  });
  const whiteWins = lines.map((l, i) => {
    const fen = i === 0 ? game.startFen : game.plies[i - 1].fenAfter;
    const w = winPercent(l);
    return fen.split(' ')[1] === 'w' ? w : 100 - w;
  });
  const startColor = (game.startFen.split(' ')[1] as Color) ?? 'w';
  return { depth, moves, whiteWins, accuracy: gameAccuracy(whiteWins, startColor), counts, lines };
}

export interface Analyser {
  analyse(fen: string, depth: number, movetime: number, opts?: AnalyseOptions): Promise<EngineLine>;
}

export const REVIEW_DEPTH = 13;

/** Scores every position with the engine (one at a time), then builds the review. */
export async function analyseGame(
  game: ParsedGame,
  eng: Analyser,
  opts: { depth?: number; movetime?: number; signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<GameReview> {
  const depth = opts.depth ?? REVIEW_DEPTH;
  const fens = [game.startFen, ...game.plies.map((p) => p.fenAfter)];
  const lines: EngineLine[] = [];
  for (let i = 0; i < fens.length; i++) {
    lines.push(await eng.analyse(fens[i], depth, opts.movetime ?? 1500, { multipv: 2, signal: opts.signal }));
    opts.onProgress?.(i + 1, fens.length);
  }
  return buildReview(game, lines, depth);
}
