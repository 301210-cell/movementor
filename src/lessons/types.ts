// Lesson format. Every position and move in a lesson is checked by chess.js in tests/lessons.test.ts.

export type ArrowColor = 'green' | 'red' | 'orange' | 'blue';

export interface LessonShape {
  from: string;
  to?: string;
  color: ArrowColor;
}

export type Goal =
  /** One of these exact moves (UCI, e.g. e2e4). */
  | { type: 'move'; uci: string[] }
  /** Any move that gives check. */
  | { type: 'check' }
  /** Any move that gives checkmate (stalemate is a wrong answer with its own message). */
  | { type: 'mate' }
  /** Get out of check in a set way. */
  | { type: 'escape'; by: 'king' | 'block' | 'capture' }
  | { type: 'castle'; side?: 'k' | 'q' }
  | { type: 'promote'; piece?: 'q' | 'r' | 'b' | 'n' }
  | { type: 'enPassant' };

interface Base {
  /** What Remy says (shown in the bubble and spoken). */
  say: string;
  fen: string;
  shapes?: LessonShape[];
  /** Squares to highlight in gold. */
  marks?: string[];
  /** Show the legal moves of the piece on this square as dots. */
  showMoves?: string;
  /** Opponent moves played automatically (animated) before the user acts. UCI. */
  play?: string[];
}

export type Step =
  | (Base & { kind: 'info' })
  | (Base & { kind: 'square'; answer: string; hint: string; done: string })
  | (Base & {
      kind: 'move';
      goal: Goal;
      hint: string;
      done: string;
      /** Messages for wrong answers, keyed by UCI move or by reason ('stalemate', 'underpromote', 'other'). */
      wrong?: Record<string, string>;
    })
  | (Base & {
      kind: 'stars';
      /** Empty squares to visit. Black pieces in the position are targets too (they never move). */
      stars: string[];
      /** Black pieces are only obstacles, not targets. */
      onlyStars?: boolean;
      /** The fewest moves that collect everything (checked in tests). */
      par: number;
      hint: string;
      done: string;
    })
  | (Base & { kind: 'quiz'; options: { text: string; correct?: boolean; why: string }[] });

export interface Lesson {
  id: string;
  num: number;
  title: string;
  minutes: number;
  summary: string;
  steps: Step[];
  /** Remy's closing line. */
  finish: string;
}
