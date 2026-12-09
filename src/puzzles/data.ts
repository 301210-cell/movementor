// The puzzle set: about 50,000 Lichess puzzles (CC0), every solution confirmed by Stockfish when
// the set was built (scripts/build-puzzles.mjs). Stored as one file per 100 rating points in
// public/puzzles, loaded when needed and kept for offline use by the service worker.

export interface Puzzle {
  id: string;
  /** The position before the opponent's move. */
  fen: string;
  /** UCI moves. The first is the opponent's; the solver plays every second move after it. */
  moves: string[];
  rating: number;
  themes: string[];
}

export interface PuzzleIndex {
  source: string;
  built: string;
  band: number;
  /** Puzzles per band, keyed by the band's lowest rating. */
  bands: Record<string, number>;
  themes: string[];
  themeCounts: Record<string, number>;
}

type Row = [string, string, string, number, number[]];

/** Where the files come from: fetch in the app, the file system in tests. */
export type PuzzleSource = (name: string) => Promise<unknown>;

let source: PuzzleSource = (name) =>
  fetch(`./puzzles/${name}`).then((r) => {
    if (!r.ok) throw new Error(`puzzles/${name}: ${r.status}`);
    return r.json();
  });
let indexP: Promise<PuzzleIndex> | null = null;
const bands = new Map<number, Promise<Puzzle[]>>();

export function setPuzzleSource(s: PuzzleSource) {
  source = s;
  indexP = null;
  bands.clear();
}

export function loadIndex(): Promise<PuzzleIndex> {
  if (!indexP) {
    indexP = (source('index.json') as Promise<PuzzleIndex>).catch((e) => {
      indexP = null;
      throw e;
    });
  }
  return indexP;
}

export const bandName = (band: number) => `r${String(band).padStart(4, '0')}.json`;

export async function loadBand(band: number): Promise<Puzzle[]> {
  let p = bands.get(band);
  if (!p) {
    p = Promise.all([loadIndex(), source(bandName(band)) as Promise<Row[]>]).then(([idx, rows]) =>
      rows.map(([id, fen, moves, rating, themes]) => ({ id, fen, moves: moves.split(' '), rating, themes: themes.map((t) => idx.themes[t]) })),
    );
    p.catch(() => bands.delete(band));
    bands.set(band, p);
  }
  return p;
}

/** The bands that exist, lowest rating first. */
export async function bandList(): Promise<number[]> {
  const idx = await loadIndex();
  return Object.keys(idx.bands).map(Number).sort((a, b) => a - b);
}

export interface PickOptions {
  /** Aim for this puzzle rating. */
  target: number;
  /** Accept puzzles within this many points of the target (widened if nothing fits). */
  spread?: number;
  /** Puzzle ids to avoid if possible. */
  seen?: ReadonlySet<string>;
  /** Only puzzles with at least one of these themes. */
  themes?: readonly string[];
  min?: number;
  max?: number;
  /** 0 <= rng() < 1. Seeded for the Daily Puzzle. */
  rng?: () => number;
}

/** A puzzle near the target rating, unseen if possible. */
export async function pickPuzzle(o: PickOptions): Promise<Puzzle | null> {
  const list = await bandList();
  if (!list.length) return null;
  const idx = await loadIndex();
  const rng = o.rng ?? Math.random;
  const lo = o.min ?? -Infinity;
  const hi = o.max ?? Infinity;
  const target = Math.min(Math.max(o.target, Math.max(lo, list[0])), Math.min(hi, list[list.length - 1] + idx.band - 1));
  // Widen step by step until an unseen puzzle turns up; repeat a seen one only if none is left.
  let fallback: Puzzle[] | null = null;
  for (const spread of [o.spread ?? 100, 200, 400, 3000]) {
    const from = Math.max(lo, target - spread);
    const to = Math.min(hi, target + spread);
    const wanted = list.filter((b) => b + idx.band > from && b <= to);
    const pool = (await Promise.all(wanted.map(loadBand)))
      .flat()
      .filter((p) => p.rating >= from && p.rating <= to && (!o.themes?.length || p.themes.some((t) => o.themes!.includes(t))));
    if (!pool.length) continue;
    fallback ??= pool;
    const fresh = o.seen ? pool.filter((p) => !o.seen!.has(p.id)) : pool;
    if (fresh.length) return fresh[Math.floor(rng() * fresh.length)];
  }
  return fallback ? fallback[Math.floor(rng() * fallback.length)] : null;
}

/** Finds a puzzle by id (searching the band near its rating first, when known). */
export async function findPuzzle(id: string, ratingHint?: number): Promise<Puzzle | null> {
  const list = await bandList();
  const idx = await loadIndex();
  const order = ratingHint === undefined ? list : [...list].sort((a, b) => Math.abs(a + idx.band / 2 - ratingHint) - Math.abs(b + idx.band / 2 - ratingHint));
  for (const b of order) {
    const hit = (await loadBand(b)).find((p) => p.id === id);
    if (hit) return hit;
  }
  return null;
}

/** A small seeded random generator (mulberry32), for puzzles that must not change during a day. */
export function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
