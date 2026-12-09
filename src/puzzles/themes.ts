// Friendly names for the Lichess puzzle themes (keys from lila's puzzleTheme.xml), the groups the
// Custom screen shows, and Remy's one-line explanation after a puzzle.

export interface ThemeInfo {
  name: string;
  /** Remy's line once the puzzle is over. */
  say: string;
}

export const THEMES: Record<string, ThemeInfo> = {
  mateIn1: { name: 'Mate in 1', say: 'Checkmate in one move. Always look at every check first!' },
  mateIn2: { name: 'Mate in 2', say: 'Mate in two: a forcing first move, then the finish.' },
  mateIn3: { name: 'Mate in 3', say: 'Mate in three: checks kept the king from escaping.' },
  mateIn4: { name: 'Mate in 4', say: 'A long forced mate: every move left the king no choice.' },
  mate: { name: 'Checkmate', say: 'It ended in checkmate.' },
  backRankMate: { name: 'Back-rank mate', say: 'A back-rank mate: the king was trapped behind its own pawns.' },
  smotheredMate: { name: 'Smothered mate', say: 'A smothered mate: a knight mates a king boxed in by its own pieces.' },
  anastasiaMate: { name: "Anastasia's mate", say: "Anastasia's mate: a knight and a rook trap the king on the edge." },
  arabianMate: { name: 'Arabian mate', say: 'The Arabian mate: rook and knight in the corner.' },
  bodenMate: { name: "Boden's mate", say: "Boden's mate: two bishops on crossing diagonals." },
  hookMate: { name: 'Hook mate', say: 'A hook mate: rook, knight and pawn work together.' },
  dovetailMate: { name: 'Dovetail mate', say: 'A dovetail mate: the queen right next to the king, with backup.' },
  doubleBishopMate: { name: 'Double bishop mate', say: 'Two bishops side by side deliver mate.' },
  hangingPiece: { name: 'Hanging piece', say: 'A piece was left unprotected, so you just took it. Always ask: what can I take?' },
  fork: { name: 'Fork', say: 'A fork: one piece attacked two things at once.' },
  pin: { name: 'Pin', say: 'A pin: the piece in front could not move without exposing something bigger.' },
  skewer: { name: 'Skewer', say: 'A skewer: the big piece had to move and the one behind it fell.' },
  discoveredAttack: { name: 'Discovered attack', say: 'A discovered attack: moving one piece unleashed another.' },
  doubleCheck: { name: 'Double check', say: 'Double check: two pieces gave check at once, so the king had to move.' },
  trappedPiece: { name: 'Trapped piece', say: 'A trapped piece: it had no safe square left.' },
  deflection: { name: 'Deflection', say: 'Deflection: a defender was pulled away from its job.' },
  attraction: { name: 'Attraction', say: 'Attraction: a piece was lured onto a bad square.' },
  capturingDefender: { name: 'Remove the defender', say: 'The defender was taken first, then the piece it guarded.' },
  interference: { name: 'Interference', say: 'Interference: a piece cut the line between two enemy pieces.' },
  clearance: { name: 'Clearance', say: 'Clearance: a piece moved out of the way to open a line.' },
  intermezzo: { name: 'In-between move', say: 'An in-between move: a stronger move came before the expected one.' },
  xRayAttack: { name: 'X-ray', say: 'An X-ray: a piece worked through another along the same line.' },
  quietMove: { name: 'Quiet move', say: 'A quiet move: no check or capture, but it set up an unstoppable threat.' },
  zugzwang: { name: 'Zugzwang', say: 'Zugzwang: every move made the opponent worse off.' },
  defensiveMove: { name: 'Defensive move', say: 'The right defence: sometimes the best move stops a threat.' },
  sacrifice: { name: 'Sacrifice', say: 'A sacrifice: you gave material to get more back.' },
  attackingF2F7: { name: 'Attacking f2/f7', say: 'f2 and f7 are weak early on: only the king guards them.' },
  exposedKing: { name: 'Exposed king', say: 'The king had little cover, so the attack broke through.' },
  kingsideAttack: { name: 'Kingside attack', say: 'An attack on the castled king.' },
  queensideAttack: { name: 'Queenside attack', say: 'An attack on the queenside.' },
  promotion: { name: 'Promotion', say: 'A pawn reached the end and became a queen.' },
  underPromotion: { name: 'Underpromotion', say: 'Promoting to something other than a queen was best here.' },
  advancedPawn: { name: 'Advanced pawn', say: 'An advanced pawn was the key.' },
  enPassant: { name: 'En passant', say: 'En passant: the special pawn capture.' },
  castling: { name: 'Castling', say: 'Castling was the right move.' },
  endgame: { name: 'Endgame', say: 'An endgame puzzle: few pieces, every move counts.' },
  rookEndgame: { name: 'Rook endgame', say: 'A rook endgame.' },
  pawnEndgame: { name: 'Pawn endgame', say: 'A pawn endgame: kings and pawns only.' },
  queenEndgame: { name: 'Queen endgame', say: 'A queen endgame.' },
  bishopEndgame: { name: 'Bishop endgame', say: 'A bishop endgame.' },
  knightEndgame: { name: 'Knight endgame', say: 'A knight endgame.' },
  queenRookEndgame: { name: 'Queen and rook endgame', say: 'A queen and rook endgame.' },
  opening: { name: 'Opening', say: 'A tactic straight out of the opening.' },
  middlegame: { name: 'Middlegame', say: 'A middlegame tactic.' },
  oneMove: { name: 'One move', say: 'Just one move to find.' },
  short: { name: 'Short', say: 'A short combination.' },
  long: { name: 'Long', say: 'A longer combination.' },
  crushing: { name: 'Crushing', say: 'That won decisive material.' },
  advantage: { name: 'Advantage', say: 'That won a clear advantage.' },
};

export const themeName = (t: string) => THEMES[t]?.name ?? t.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase());

/** The themes the Custom screen offers, grouped. */
export const THEME_GROUPS: { title: string; themes: string[] }[] = [
  { title: 'Checkmates', themes: ['mateIn1', 'mateIn2', 'mateIn3', 'backRankMate', 'smotheredMate', 'anastasiaMate', 'arabianMate', 'hookMate', 'bodenMate', 'dovetailMate'] },
  { title: 'Winning material', themes: ['hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'trappedPiece', 'capturingDefender'] },
  { title: 'Deeper ideas', themes: ['deflection', 'attraction', 'sacrifice', 'intermezzo', 'clearance', 'interference', 'xRayAttack', 'quietMove', 'zugzwang', 'defensiveMove', 'attackingF2F7', 'exposedKing'] },
  { title: 'Pawns and endgames', themes: ['promotion', 'advancedPawn', 'underPromotion', 'enPassant', 'endgame', 'pawnEndgame', 'rookEndgame', 'queenEndgame', 'bishopEndgame', 'knightEndgame'] },
  { title: 'Game phase', themes: ['opening', 'middlegame', 'oneMove', 'short', 'long'] },
];

/** Most specific first: the theme Remy explains after a puzzle. */
const SAY_ORDER = [
  'smotheredMate', 'backRankMate', 'anastasiaMate', 'arabianMate', 'bodenMate', 'hookMate', 'dovetailMate', 'doubleBishopMate',
  'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'deflection', 'attraction', 'capturingDefender', 'interference',
  'clearance', 'intermezzo', 'xRayAttack', 'trappedPiece', 'hangingPiece', 'quietMove', 'zugzwang', 'underPromotion', 'enPassant',
  'promotion', 'sacrifice', 'attackingF2F7', 'defensiveMove', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'advancedPawn',
  'exposedKing', 'endgame', 'crushing', 'advantage',
];

export function mainTheme(themes: readonly string[]): string | undefined {
  return SAY_ORDER.find((t) => themes.includes(t));
}

/** Themes worth showing under a solved puzzle (not "short", "middlegame" and so on). */
export function shownThemes(themes: readonly string[]): string[] {
  const skip = new Set(['short', 'long', 'veryLong', 'oneMove', 'opening', 'middlegame', 'endgame', 'master', 'masterVsMaster', 'superGM', 'crushing', 'advantage', 'mate']);
  return themes.filter((t) => !skip.has(t) && THEMES[t]);
}
