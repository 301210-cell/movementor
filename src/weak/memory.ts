// Mistake Memory (App Map section 9): each mistake becomes a card that comes back at growing gaps.
// - Gaps: 1, 3, 7, 14, 30 days. A miss sends the card back to 1 day.
// - A card graduates after 3 right answers in a row, the last one 7 or more days after the one before.
// - Graduated cards still come back for a check-up every 60 days.
import type { Phase, Tag } from './tags';

export const GAPS = [1, 3, 7, 14, 30];
export const CHECKUP_DAYS = 60;
export const GRADUATE_STREAK = 3;
export const GRADUATE_GAP = 7;
const DAY = 86_400_000;

export interface MistakeCard {
  id: string;
  /** The saved game it came from (none for a Blunder Guard takeback, which is not in the game record). */
  gameId?: string;
  source: 'game' | 'guard';
  botId?: string;
  created: number;
  /** Position before the mistake, with you to move. */
  fen: string;
  played: string;
  playedSan: string;
  best: string;
  bestSan: string;
  label: 'mistake' | 'miss' | 'blunder';
  /** Win chance lost, 0-1. */
  loss: number;
  /** Your win chance before the move (0-100), so a different good move can be accepted later. */
  winBefore: number;
  phase: Phase;
  allowed: Tag[];
  missed: Tag[];
  /** What the card is filed under (null: no clear pattern). */
  theme: Tag | null;
  /** Seconds you took over the move, when known. */
  seconds?: number;
  // ----- schedule -----
  /** Index into GAPS of the current gap. */
  step: number;
  due: number;
  /** Right answers in a row. */
  streak: number;
  graduated: boolean;
  /** When it last came up (or was made). */
  last: number;
  reviews: { t: number; ok: boolean }[];
}

/** The same position and move as another card (move counters ignored). */
export const sameMistake = (a: Pick<MistakeCard, 'fen' | 'played'>, b: Pick<MistakeCard, 'fen' | 'played'>) =>
  a.played === b.played && a.fen.split(' ').slice(0, 4).join(' ') === b.fen.split(' ').slice(0, 4).join(' ');

export type NewCard = Omit<MistakeCard, 'id' | 'step' | 'due' | 'streak' | 'graduated' | 'last' | 'reviews'>;

export function makeCard(c: NewCard, id: string): MistakeCard {
  return { ...c, id, step: 0, due: c.created + GAPS[0] * DAY, streak: 0, graduated: false, last: c.created, reviews: [] };
}

/** The card after an answer that was due. Answers given early ("practise now") do not change the schedule. */
export function answer(card: MistakeCard, ok: boolean, now: number): MistakeCard {
  const reviews = [...card.reviews, { t: now, ok }].slice(-20);
  if (!ok) return { ...card, step: 0, due: now + GAPS[0] * DAY, streak: 0, graduated: false, last: now, reviews };
  const streak = card.streak + 1;
  const gapDays = (now - card.last) / DAY;
  if (card.graduated || (streak >= GRADUATE_STREAK && gapDays >= GRADUATE_GAP - 0.5)) {
    return { ...card, streak, graduated: true, due: now + CHECKUP_DAYS * DAY, last: now, reviews };
  }
  const step = Math.min(card.step + 1, GAPS.length - 1);
  return { ...card, step, streak, due: now + GAPS[step] * DAY, last: now, reviews };
}

/** The same mistake made again: the card starts over (and is no longer graduated). */
export function madeAgain(card: MistakeCard, now: number): MistakeCard {
  return { ...card, step: 0, streak: 0, graduated: false, due: now + GAPS[0] * DAY, last: now, reviews: [...card.reviews, { t: now, ok: false }].slice(-20) };
}

export const isDue = (card: MistakeCard, now: number) => card.due <= now;

/** Due cards first (oldest due first), then the rest by due date. */
export function dueFirst(cards: MistakeCard[], now: number): MistakeCard[] {
  return [...cards].sort((a, b) => Number(isDue(b, now)) - Number(isDue(a, now)) || a.due - b.due);
}

/** Keeps at most `max` cards, dropping graduated ones first, then the oldest. */
export function trimCards(cards: MistakeCard[], max: number): MistakeCard[] {
  if (cards.length <= max) return cards;
  const keep = [...cards].sort((a, b) => Number(a.graduated) - Number(b.graduated) || b.created - a.created).slice(0, max);
  const ids = new Set(keep.map((c) => c.id));
  return cards.filter((c) => ids.has(c.id));
}

/** "in 3 days", "tomorrow", "today". */
export function dueText(card: MistakeCard, now: number): string {
  const days = Math.ceil((card.due - now) / DAY);
  if (days <= 0) return 'due now';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}
