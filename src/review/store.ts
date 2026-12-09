// Finished reviews, kept on this device so a game opens instantly the second time. Kept apart from
// the main progress record (which is rewritten on every change), and only for the latest games.
import type { GameReview } from './analysis';

const KEY = 'movementor.reviews.v1';
/** Full reviews kept; older games keep their accuracy summary and are re-analysed if opened. */
export const KEEP_REVIEWS = 30;

interface Entry {
  id: string;
  /** When it was saved or last opened (newest kept). */
  t: number;
  review: GameReview;
}

function readAll(): Entry[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Entry[]) : [];
  } catch {
    return [];
  }
}

function writeAll(entries: Entry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    // Storage full: keep only the newest few.
    try {
      localStorage.setItem(KEY, JSON.stringify(entries.slice(0, 5)));
    } catch {
      /* blocked: reviews are simply recomputed */
    }
  }
}

export function loadReview(id: string): GameReview | null {
  if (typeof localStorage === 'undefined') return null;
  return readAll().find((e) => e.id === id)?.review ?? null;
}

export function saveReview(id: string, review: GameReview) {
  if (typeof localStorage === 'undefined') return;
  // Long engine lines are not needed later: keep the first moves of each.
  const slim: GameReview = { ...review, lines: review.lines.map((l) => ({ ...l, pv: l.pv.slice(0, 8) })) };
  const rest = readAll().filter((e) => e.id !== id);
  writeAll([{ id, t: Date.now(), review: slim }, ...rest].sort((a, b) => b.t - a.t).slice(0, KEEP_REVIEWS));
}

export function clearReviews() {
  if (typeof localStorage !== 'undefined') localStorage.removeItem(KEY);
}
