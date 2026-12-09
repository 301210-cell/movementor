// Phase 5, the weak-spot engine: cause tags on verified positions, the Mistake Memory schedule,
// habits, the Skill Map and leaks, turning a review into cards, the store, and the mini-lessons
// (rules checked by chess.js, "find the move" answers by Stockfish).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import createEngine from 'stockfish';
import { Chess, SQUARES } from 'chess.js';
import { Stockfish, type EngineLine, type Transport } from '../src/engine/stockfish';
import { place, checkGoal, lessonChess } from '../src/lessons/logic';
import { MINI, miniById } from '../src/lessons/mini';
import { lessonById } from '../src/lessons/stage0';
import { buildReview, parseGame, type ParsedGame } from '../src/review/analysis';
import { endgameKind, mainTag, phaseOf, tagMistake, tagMove } from '../src/weak/tags';
import { answer, dueFirst, GAPS, isDue, madeAgain, makeCard, sameMistake, trimCards, type NewCard } from '../src/weak/memory';
import { habitsOf, type HabitGame } from '../src/weak/habits';
import { areaScores, fixedThemes, LEAK_INFO, leaks, tagsOfPuzzle, themeScore, weakPuzzleThemes, weeklyReport, type SkillEvent } from '../src/weak/skills';
import { extractGame, guardCard } from '../src/weak/extract';
import { addWeakResults, answerCard, getProgress, lessonShown, resetProgress } from '../src/store/progress';
import { BOTS, botById } from '../src/bots/roster';
import { recommendBot } from '../src/weak/advice';

const DAY = 86_400_000;

// ---------------------------------------------------------------- helpers

/** A game from SAN moves, as a PGN the app would save. */
function pgnOf(moves: string, result = '*'): string {
  const c = new Chess();
  for (const m of moves.split(' ').filter(Boolean)) c.move(m);
  c.setHeader('Result', result);
  return c.pgn();
}

/** Made-up Stockfish lines: `cp[i]` is the score for the side to move in position i (default 20). */
function fakeLines(parsed: ParsedGame, cp: Record<number, number> = {}, best: Record<number, string> = {}, mate: Record<number, number> = {}): EngineLine[] {
  const fens = [parsed.startFen, ...parsed.plies.map((p) => p.fenAfter)];
  return fens.map((fen, i) => {
    const c = new Chess(fen);
    const first = c.moves({ verbose: true })[0];
    const b = best[i] ?? (first ? first.lan : '');
    return { best: b, cp: mate[i] !== undefined ? null : (cp[i] ?? 20), mate: mate[i] ?? null, depth: 13, pv: b ? [b] : [], source: 'stockfish' as const };
  });
}

function game(over: Partial<HabitGame> = {}): HabitGame {
  return { id: 'g1', date: new Date(Date.UTC(2026, 10, 1)).toISOString(), botId: 'pip', userColor: 'w', result: { winner: null, reason: 'agreed' }, ...over };
}

const newCard = (over: Partial<NewCard> = {}): NewCard => ({
  source: 'game', created: 0, fen: place('Kg1 Nd5 ke8 ra8'), played: 'd5f6', playedSan: 'Nf6+', best: 'd5c7', bestSan: 'Nc7+',
  label: 'mistake', loss: 0.2, winBefore: 80, phase: 'endgame', allowed: [], missed: ['fork'], theme: 'fork', ...over,
});

// ---------------------------------------------------------------- tags

describe('cause tags', () => {
  it('finds forks, pins, skewers, loose pieces, mates and promotions', () => {
    expect(tagMove(place('Kg1 Nd5 ke8 ra6'), 'd5c7')).toContain('fork');
    expect(tagMove(place('Kg1 Ra1 Pd4 Pe4 Pa2 Pg2 Ph2 kg8 nd6 bf6 pa7 pg7 ph7'), 'e4e5')).toContain('fork');
    expect(tagMove(place('Kg1 Bf1 ke8 nc6 pa7'), 'f1b5')).toContain('pin');
    expect(tagMove(place('Kg1 Ra1 ke5 qe8'), 'a1e1')).toContain('skewer');
    expect(tagMove(place('Kg1 Nc3 kg8 be4'), 'c3e4')).toContain('hangingPiece');
    expect(tagMove(place('Kg1 Rd1 Pf2 Pg2 Ph2 kg8 pf7 pg7 ph7'), 'd1d8')).toEqual(expect.arrayContaining(['mate', 'backRankMate']));
    const scholar = new Chess();
    for (const m of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']) scholar.move(m);
    const qxf7 = tagMove(scholar.fen(), 'h5f7');
    expect(qxf7).toContain('mate');
    expect(qxf7).not.toContain('backRankMate');
    expect(tagMove(place('Kg1 Pa7 kd7'), 'a7a8q')).toContain('promotion');
  });

  it('finds discovered attacks and double checks', () => {
    const fen = place('Kg1 Re1 Ne4 Pf2 Pg2 Ph2 ke8 qb7 pd7 pf7 pg7 ph7');
    expect(tagMove(fen, 'e4c5')).toContain('discoveredAttack');
    expect(tagMove(fen, 'e4d6')).toEqual(expect.arrayContaining(['doubleCheck', 'discoveredAttack', 'fork']));
  });

  it('does not tag a quiet move or a fair trade', () => {
    expect(tagMove(new Chess().fen(), 'e2e4')).toEqual([]);
    // Queen takes a queen that a pawn protects: a trade, not a loose piece.
    expect(tagMove(place('Kg1 Qd4 kg8 qd5 pe6'), 'd4d5')).not.toContain('hangingPiece');
    // A pin that was already there before the move is not new.
    expect(tagMove(place('Kg1 Bb5 Ph2 ke8 nc6'), 'h2h3')).not.toContain('pin');
  });

  it('names what a mistake allowed and what it missed', () => {
    const fen = place('Kg1 Na4 Pf2 Pg2 Ph2 kg8 re8 pf7 pg7 ph7 pa7 pb7');
    const t = tagMistake(fen, 'a4c3', { best: 'h2h3', mate: null }, { best: 'e8e1', mate: 1, pv: ['e8e1'] });
    expect(t.allowed).toEqual(expect.arrayContaining(['mate', 'backRankMate']));
    expect(t.missed).toEqual([]);
    expect(mainTag(t)).toBe('backRankMate');
    // Letting a forced mate slip counts as a missed mate even when its first move is quiet.
    const m = tagMistake(new Chess().fen(), 'a2a3', { best: 'e2e4', mate: 3 }, { best: 'e7e5', mate: null });
    expect(m.missed[0]).toBe('mate');
  });

  it('tells the phase and the endgame type', () => {
    expect(phaseOf(new Chess().fen())).toBe('opening');
    expect(phaseOf(place('Kg1 Ra1 kg8 ra8'))).toBe('endgame');
    expect(endgameKind(place('Kg1 Ra1 Pa2 kg8 ra8'))).toBe('rookEndgame');
    expect(endgameKind(place('Kg1 Pa2 kg8 pa7'))).toBe('pawnEndgame');
    expect(endgameKind(new Chess().fen())).toBeNull();
  });
});

// ---------------------------------------------------------------- Mistake Memory

describe('Mistake Memory schedule', () => {
  it('comes back after 1, 3 and 7 days and graduates on the third right answer 7+ days later', () => {
    let c = makeCard(newCard(), 'a');
    expect(c.due).toBe(1 * DAY);
    c = answer(c, true, 1 * DAY);
    expect(c.due).toBe(4 * DAY);
    c = answer(c, true, 4 * DAY);
    expect(c.due).toBe(11 * DAY);
    expect(c.graduated).toBe(false);
    c = answer(c, true, 11 * DAY);
    expect(c.graduated).toBe(true);
    expect(c.due).toBe(71 * DAY);
    // Graduated cards keep coming back every 60 days.
    c = answer(c, true, 71 * DAY);
    expect(c.due).toBe(131 * DAY);
  });

  it('uses the full ladder of gaps when right answers come too close together', () => {
    let c = makeCard(newCard(), 'a');
    const seen: number[] = [];
    let now = 1 * DAY;
    for (let i = 0; i < 5; i++) {
      // Answer half a day after it was due... but a streak of three needs a 7-day gap, so force a miss pattern.
      c = answer(c, true, now);
      seen.push(Math.round((c.due - now) / DAY));
      now = c.due;
      if (c.graduated) break;
    }
    expect(seen.slice(0, 2)).toEqual([GAPS[1], GAPS[2]]);
  });

  it('a miss goes back to 1 day, and so does making the same mistake again', () => {
    let c = makeCard(newCard(), 'a');
    c = answer(c, true, 1 * DAY);
    c = answer(c, false, 4 * DAY);
    expect(c.due).toBe(5 * DAY);
    expect(c.streak).toBe(0);
    c = answer(c, true, 5 * DAY);
    c = answer(c, true, 8 * DAY);
    c = answer(c, true, 15 * DAY);
    expect(c.graduated).toBe(true);
    c = madeAgain(c, 20 * DAY);
    expect(c.graduated).toBe(false);
    expect(c.due).toBe(21 * DAY);
  });

  it('matches repeats, sorts due cards first and trims graduated ones first', () => {
    const a = makeCard(newCard(), 'a');
    expect(sameMistake(a, { fen: a.fen.replace(/ \d+ \d+$/, ' 7 30'), played: a.played })).toBe(true);
    expect(sameMistake(a, { fen: a.fen, played: 'd5b6' })).toBe(false);
    const b = { ...makeCard(newCard({ created: 10 * DAY }), 'b') };
    const g = { ...makeCard(newCard({ created: 5 * DAY }), 'g'), graduated: true, due: 100 * DAY };
    expect(dueFirst([g, b, a], 2 * DAY).map((c) => c.id)).toEqual(['a', 'b', 'g']);
    expect(isDue(a, 2 * DAY)).toBe(true);
    expect(trimCards([a, b, g], 2).map((c) => c.id).sort()).toEqual(['a', 'b']);
  });
});

// ---------------------------------------------------------------- habits

describe('habits', () => {
  it('spots an early queen, a late castle and too many pawn moves', () => {
    const pgn = pgnOf('e4 e5 Qh5 Nc6 a3 Nf6 Qf3 d6 h3 Be7 g3 O-O b3 a6 c3 b5 d3 Bb7 Qe2 Re8 Kd1 Bf8 Ke1 Nd4');
    const parsed = parseGame(pgn);
    const review = buildReview(parsed, fakeLines(parsed), 13);
    const h = habitsOf(game(), parsed, review);
    expect(h.queenEarly).toBe(true);
    expect(h.pawnMoves).toBeGreaterThanOrEqual(6);
    expect(h.tooManyPawns).toBe(true);
    expect(h.lateCastle).toBe(true);
    expect(h.pieceTwice).toBeGreaterThanOrEqual(1);
  });

  it('a normal opening has none of them', () => {
    const pgn = pgnOf('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3 O-O Nbd2 a6 a4 Ba7 h3 h6 Re1 Re8 Nf1 Be6 Ng3 Bxc4');
    const parsed = parseGame(pgn);
    const h = habitsOf(game(), parsed, buildReview(parsed, fakeLines(parsed), 13));
    expect(h.queenEarly).toBe(false);
    expect(h.lateCastle).toBe(false);
    expect(h.tooManyPawns).toBe(false);
    expect(h.pieceTwice).toBe(0);
  });

  it('counts fast blunders, lost wins and saved games', () => {
    const pgn = pgnOf('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 h6 Nxf7 Qe7');
    const parsed = parseGame(pgn);
    // Black's 4...h6 is a blunder made in 2 seconds; White was winning and then drew.
    const lines = fakeLines(parsed, { 7: -30, 8: 600, 9: -600, 10: 600 }, { 7: 'd7d5', 8: 'g5f7' });
    const review = buildReview(parsed, lines, 13);
    const times = parsed.plies.map((_, i) => (i === 7 ? 2000 : 9000));
    const black = habitsOf(game({ userColor: 'b', times }), parsed, review);
    expect(black.errors).toBe(1);
    expect(black.fastErrors).toBe(1);
    expect(black.timedMoves).toBeGreaterThan(0);
    const white = habitsOf(game({ userColor: 'w', times, result: { winner: null, reason: 'agreed' } }), parsed, review);
    expect(white.reachedWinning).toBe(true);
    expect(white.conversionLost).toBe(true);
    expect(black.wasLosing).toBe(true);
    expect(black.saved).toBe(true);
  });

  it('spots a resigned position that was still fine', () => {
    const pgn = pgnOf('e4 e5 Nf3 Nc6');
    const parsed = parseGame(pgn);
    const review = buildReview(parsed, fakeLines(parsed), 13);
    const h = habitsOf(game({ userColor: 'w', result: { winner: 'b', reason: 'resign' } }), parsed, review);
    expect(h.resignedSavable).toBe(true);
  });
});

// ---------------------------------------------------------------- review → cards

describe('turning a review into weak-spot data', () => {
  const pgn = pgnOf('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 h6 Nxf7 Qe7');
  const parsed = parseGame(pgn);
  const lines = fakeLines(parsed, { 7: -30, 8: 600, 9: -600, 10: 600 }, { 7: 'd7d5', 8: 'g5f7' });
  const review = buildReview(parsed, lines, 13);

  it('makes a card for a blunder, tagged with the fork it allowed', () => {
    const x = extractGame(game({ userColor: 'b', times: parsed.plies.map(() => 3000) }), parsed, review);
    expect(x.cards).toHaveLength(1);
    const c = x.cards[0];
    expect(c.playedSan).toBe('h6');
    expect(c.bestSan).toBe('d5');
    expect(c.allowed).toContain('fork');
    expect(c.theme).toBe('fork');
    expect(c.seconds).toBe(3);
    expect(['mistake', 'miss', 'blunder']).toContain(c.label);
    expect(x.events).toContainEqual(expect.objectContaining({ theme: 'fork', ok: false, src: 'game' }));
  });

  it('counts a tactic you found as a good result', () => {
    const x = extractGame(game({ userColor: 'w' }), parsed, review);
    expect(x.cards).toHaveLength(0);
    expect(x.events).toContainEqual(expect.objectContaining({ theme: 'fork', ok: true }));
  });

  it('ignores moves the engine fallback judged', () => {
    const local = lines.map((l) => ({ ...l, source: 'local' as const }));
    const x = extractGame(game({ userColor: 'b' }), parsed, buildReview(parsed, local, 13));
    expect(x.cards).toHaveLength(0);
  });

  it('turns a Blunder Guard takeback into a card', () => {
    const fen = place('Kg1 Na4 Pf2 Pg2 Ph2 kg8 re8 pf7 pg7 ph7 pa7 pb7');
    const before: EngineLine = { best: 'h2h3', cp: -500, mate: null, depth: 13, pv: ['h2h3'], source: 'stockfish' };
    const after: EngineLine = { best: 'e8e1', cp: null, mate: 1, depth: 13, pv: ['e8e1'], source: 'stockfish' };
    const c = guardCard({ fen, played: 'Nc3', cls: 'blunder', loss: 0.4, date: new Date().toISOString() }, before, after);
    expect(c?.source).toBe('guard');
    expect(c?.played).toBe('a4c3');
    expect(c?.theme).toBe('backRankMate');
    expect(guardCard({ fen, played: 'h3', cls: 'blunder', loss: 0.4, date: new Date().toISOString() }, before, after)).toBeNull();
  });
});

// ---------------------------------------------------------------- Skill Map and leaks

describe('Skill Map and weekly report', () => {
  const now = 100 * DAY;
  const ev = (theme: SkillEvent['theme'], ok: boolean, daysAgo: number, src: SkillEvent['src'] = 'game'): SkillEvent => ({ t: now - daysAgo * DAY, theme, ok, src });

  it('scores a theme from recent results, starting at 50', () => {
    expect(themeScore([ev('fork', false, 1), ev('fork', false, 1)], 'fork', now)).toBeNull();
    const bad = themeScore([ev('fork', false, 1), ev('fork', false, 2), ev('fork', false, 3)], 'fork', now)!;
    const good = themeScore([ev('fork', true, 1), ev('fork', true, 2), ev('fork', true, 3)], 'fork', now)!;
    expect(bad).toBeLessThan(50);
    expect(good).toBeGreaterThan(50);
    // Old misses count less than new ones.
    const old = themeScore([ev('fork', false, 200), ev('fork', true, 1), ev('fork', true, 2)], 'fork', now)!;
    const fresh = themeScore([ev('fork', false, 1), ev('fork', true, 1), ev('fork', true, 2)], 'fork', now)!;
    expect(old).toBeGreaterThan(fresh);
  });

  it('maps puzzle themes to Skill Map tags', () => {
    expect(tagsOfPuzzle(['mateIn2', 'backRankMate', 'short'])).toEqual(['mate', 'backRankMate']);
    expect(tagsOfPuzzle(['fork', 'middlegame'])).toEqual(['fork']);
    expect(tagsOfPuzzle(['advancedPawn', 'promotion'])).toEqual(['promotion']);
    expect(tagsOfPuzzle(['endgame'])).toEqual([]);
  });

  it('ranks leaks by the last 4 weeks, with weekly counts', () => {
    const events = [ev('fork', false, 1), ev('fork', false, 2), ev('fork', false, 9), ev('pin', false, 3), ev('pin', false, 40), ev('fork', true, 1, 'puzzle')];
    const habits = [{ ...habitsStub(now - 2 * DAY), queenEarly: true }];
    const list = leaks(events, habits, now);
    expect(list[0].key).toBe('fork');
    expect(list[0].weight).toBe(3);
    expect(list[0].weeks.slice(-2)).toEqual([1, 2]);
    expect(list.map((l) => l.key)).toEqual(expect.arrayContaining(['pin', 'queenEarly']));
    // The pin 40 days ago is outside the 4-week weight.
    expect(list.find((l) => l.key === 'pin')!.weight).toBe(1);
    const report = weeklyReport(events, habits, [], now);
    expect(report.top).toHaveLength(3);
    expect(report.games).toBe(1);
    expect(weakPuzzleThemes(list)).toEqual(expect.arrayContaining(['fork', 'pin']));
  });

  it('reports a leak that went down this week as improved', () => {
    const events = [ev('fork', false, 8), ev('fork', false, 9), ev('fork', false, 10)];
    const r = weeklyReport(events, [], [], now);
    expect(r.improved[0]).toEqual({ key: 'fork', before: 3, now: 0 });
  });

  it('gives a badge once every card of a theme is learned and it stops happening', () => {
    const g = (id: string) => ({ ...makeCard(newCard(), id), graduated: true });
    expect(fixedThemes([g('a'), g('b')], [ev('fork', false, 30)], now)).toEqual(['fork']);
    expect(fixedThemes([g('a'), g('b')], [ev('fork', false, 3)], now)).toEqual([]);
    expect(fixedThemes([g('a'), makeCard(newCard(), 'b')], [], now)).toEqual([]);
  });

  it('works out the six areas only when there is enough to go on', () => {
    const empty = areaScores([], [], now);
    expect(Object.values(empty).every((v) => v === null)).toBe(true);
    const habits = [habitsStub(now - DAY, { openingAcc: 80, endgameAcc: 60, worseAcc: 50, reachedWinning: true, timedMoves: 20, errors: 2, fastErrors: 1 }), habitsStub(now - 2 * DAY, { openingAcc: 70, reachedWinning: true, conversionLost: true, timedMoves: 20, errors: 2, fastErrors: 1 })];
    const a = areaScores(habits, [ev('fork', true, 1), ev('pin', true, 1), ev('mate', false, 1), ev('fork', true, 2), ev('fork', true, 3), ev('pin', false, 1)], now);
    expect(a.opening).toBe(75);
    expect(a.endgames).toBe(60);
    expect(a.defending).toBe(50);
    expect(a.converting).toBe(50);
    expect(a.time).toBe(67);
    expect(a.tactics).toBeGreaterThan(50);
  });

  it('every leak has advice, and lessons and bots that exist', () => {
    for (const [key, info] of Object.entries(LEAK_INFO)) {
      expect(info.tip.length, key).toBeGreaterThan(20);
      if (info.lesson) expect(miniById(info.lesson) ?? lessonById(info.lesson), `${key}: lesson ${info.lesson}`).toBeTruthy();
      for (const b of info.bots) expect(botById(b), `${key}: bot ${b}`).toBeTruthy();
    }
  });
});

function habitsStub(t: number, over: Record<string, unknown> = {}) {
  return {
    gameId: `h${t}`, t, userMoves: 20, queenEarly: false, pieceTwice: 0, lateCastle: false, pawnMoves: 3, tooManyPawns: false,
    errors: 0, fastErrors: 0, timedMoves: 0, reachedWinning: false, conversionLost: false, wasLosing: false, saved: false,
    stalemateWhileWinning: false, resignedSavable: false, endgame: null, openingAcc: null, endgameAcc: null, worseAcc: null, accuracy: 80,
    ...over,
  } as ReturnType<typeof habitsOf>;
}

// ---------------------------------------------------------------- store

describe('weak-spot store', () => {
  beforeEach(() => resetProgress());

  it('adds cards once per game, and a repeat mistake restarts its card', () => {
    const t = Date.now() - 30 * DAY;
    addWeakResults({ gameId: 'g1', cards: [newCard({ created: t })], events: [{ t, theme: 'fork', ok: false, src: 'game' }] });
    addWeakResults({ gameId: 'g1', cards: [newCard({ created: t })], events: [] });
    expect(getProgress().weak.cards).toHaveLength(1);
    expect(getProgress().weak.processed).toEqual(['g1']);
    addWeakResults({ gameId: 'g2', cards: [newCard({ created: t + DAY })], events: [] });
    const cards = getProgress().weak.cards;
    expect(cards).toHaveLength(1);
    expect(cards[0].reviews.at(-1)?.ok).toBe(false);
  });

  it('suggests a mini-lesson the first time a leak appears, then after 3 more', () => {
    const t = Date.now();
    addWeakResults({ gameId: 'g1', cards: [newCard({ created: t })], events: [] });
    expect(getProgress().weak.pendingLesson).toBe('fork');
    lessonShown('fork');
    expect(getProgress().weak.pendingLesson).toBeNull();
    for (let i = 0; i < 3; i++) addWeakResults({ gameId: `x${i}`, cards: [newCard({ created: t, fen: place(`Kg1 Nd5 ke8 ra8 p${'abc'[i]}7`) })], events: [] });
    expect(getProgress().weak.pendingLesson).toBe('fork');
  });

  it('only a due answer moves the schedule, and fixing a theme earns a badge', () => {
    const t = Date.now() - 40 * DAY;
    addWeakResults({ gameId: 'g1', cards: [newCard({ created: t }), newCard({ created: t, fen: place('Kg1 Nd5 ke8 ra8 pb7') })], events: [] });
    const [a, b] = getProgress().weak.cards;
    answerCard(a.id, true, false);
    expect(getProgress().weak.cards[0].reviews).toHaveLength(0);
    expect(getProgress().weak.events.at(-1)).toEqual(expect.objectContaining({ src: 'drill', ok: true }));
    // Graduate both cards: answered right as due, already a streak of 2 with a long gap.
    for (const id of [a.id, b.id]) {
      const card = getProgress().weak.cards.find((c) => c.id === id)!;
      Object.assign(card, { streak: 2, last: Date.now() - 8 * DAY });
    }
    answerCard(a.id, true, true);
    const fresh = answerCard(b.id, true, true);
    expect(fresh).toEqual(['fork']);
    expect(getProgress().weak.badges.fork).toBeGreaterThan(0);
  });

  it('recommends an unlocked bot that trains the top leak', () => {
    const p = getProgress();
    const bot = recommendBot(p, [{ key: 'fork', weight: 3, weeks: [], last: 0 }]);
    expect(bot && BOTS.includes(bot.bot)).toBe(true);
    expect(bot!.bot.brain).toBeTruthy();
  });
});

// ---------------------------------------------------------------- mini-lessons

const isSquare = (s: string) => (SQUARES as string[]).includes(s);

function checkPosition(fen: string, where: string) {
  const chess = lessonChess(fen);
  const kings = chess.board().flat().filter((p) => p?.type === 'k');
  if (kings.length === 2) {
    expect(() => new Chess(fen), `${where}: illegal position`).not.toThrow();
    const flipped = fen.split(' ');
    flipped[1] = flipped[1] === 'w' ? 'b' : 'w';
    flipped[3] = '-';
    expect(new Chess(flipped.join(' ')).inCheck(), `${where}: side not to move is in check`).toBe(false);
  }
  for (const p of chess.board().flat()) if (p?.type === 'p') expect(['1', '8'], `${where}: pawn on ${p.square}`).not.toContain(p.square[1]);
}

describe('mini-lessons', () => {
  it('has a unique id for each, short and with at least one task', () => {
    expect(new Set(MINI.map((l) => l.id)).size).toBe(MINI.length);
    for (const l of MINI) {
      expect(l.id.startsWith('mini-')).toBe(true);
      expect(l.steps.length).toBeLessThanOrEqual(4);
      expect(l.steps.some((s) => s.kind === 'move' || s.kind === 'quiz'), l.id).toBe(true);
    }
  });

  for (const lesson of MINI) {
    it(`${lesson.title}: every step is legal and solvable`, () => {
      lesson.steps.forEach((step, i) => {
        const where = `${lesson.id} step ${i + 1}`;
        checkPosition(step.fen, where);
        for (const sq of step.marks ?? []) expect(isSquare(sq), where).toBe(true);
        for (const sh of step.shapes ?? []) expect(isSquare(sh.from) && (!sh.to || isSquare(sh.to)), where).toBe(true);
        if (step.kind === 'quiz') expect(step.options.filter((o) => o.correct), where).toHaveLength(1);
        if (step.kind !== 'move') return;
        // Lessons are shown from White's side: White always makes the moves.
        const chess = lessonChess(step.fen);
        expect(chess.turn(), where).toBe('w');
        const results = chess.moves({ verbose: true }).flatMap((m) => (m.promotion ? ['q', 'r', 'b', 'n'] : [undefined]).map((pr) => {
          const before = lessonChess(step.fen);
          const after = lessonChess(step.fen);
          const played = after.move({ from: m.from, to: m.to, promotion: pr });
          return { uci: played.lan, ok: checkGoal(step.goal, before, played, after).ok };
        }));
        expect(results.some((r) => r.ok), `${where}: no move meets the goal`).toBe(true);
        if (step.goal.type === 'move') for (const u of step.goal.uci) expect(results.find((r) => r.uci === u), `${where}: ${u} illegal`).toBeTruthy();
        for (const key of Object.keys(step.wrong ?? {})) {
          if (key === 'other') continue;
          const r = results.find((x) => x.uci === key);
          expect(r, `${where}: wrong-answer ${key} is illegal`).toBeTruthy();
          expect(r!.ok, `${where}: wrong-answer ${key} meets the goal`).toBe(false);
        }
      });
    });
  }

  it('the back-rank step accepts exactly the moves that stop mate in one', () => {
    const step = miniById('mini-backrank')!.steps[2];
    if (step.kind !== 'move' || step.goal.type !== 'move') throw new Error('expected a move step');
    const c = new Chess(step.fen);
    const stops = c.moves({ verbose: true }).filter((m) => {
      const a = new Chess(step.fen);
      a.move(m.lan);
      return !a.moves({ verbose: true }).some((r) => {
        const b = new Chess(a.fen());
        b.move(r.lan);
        return b.isCheckmate();
      });
    }).map((m) => m.lan);
    expect([...stops].sort()).toEqual([...step.goal.uci].sort());
  });

  it('the safe knight squares really are safe', () => {
    const step = miniById('mini-safety')!.steps[1];
    if (step.kind !== 'move' || step.goal.type !== 'move') throw new Error('expected a move step');
    for (const u of step.goal.uci) {
      const c = new Chess(step.fen);
      c.move({ from: u.slice(0, 2), to: u.slice(2, 4) });
      expect(c.attackers(u.slice(2, 4) as never, 'b'), u).toHaveLength(0);
    }
  });
});

// ---------------------------------------------------------------- Stockfish

function nodeTransport(): Transport {
  let eng: ReturnType<typeof createEngine> | null = null;
  const pending: string[] = [];
  return {
    send: (cmd) => (eng ? eng.processCommand(cmd) : pending.push(cmd)),
    listen: (onLine) => {
      eng = createEngine('lite-single', (line) => onLine(String(line)));
      for (const c of pending.splice(0)) eng.processCommand(c);
    },
    terminate: () => eng?.terminate(),
  };
}

describe('mini-lessons, checked by Stockfish', () => {
  let sf: Stockfish;
  beforeAll(() => {
    sf = new Stockfish(nodeTransport());
  });
  afterAll(() => sf.terminate());
  const look = async (fen: string) => {
    const line = await sf.analyse(fen, 14, 3000);
    expect(line.source, 'Stockfish itself must answer').toBe('stockfish');
    return line;
  };
  /** Centipawns for White, capped at ±1000 (a mate counts as 1000: both are simply winning). */
  const white = (l: EngineLine, whiteToMove: boolean) => {
    const v = l.mate !== null ? Math.sign(l.mate) * 1000 : Math.max(-1000, Math.min(1000, l.cp ?? 0));
    return whiteToMove ? v : -v;
  };

  // Tactics: every accepted move is the engine's choice or about as good. Openings: no accepted move is a
  // mistake. Steps that accept many moves (stop the mate, any safe square) are proved by the rules above.
  const TACTICS = ['mini-fork', 'mini-pin', 'mini-skewer', 'mini-hanging', 'mini-discovered', 'mini-promotion', 'mini-convert'];
  for (const lesson of MINI) {
    it(`${lesson.title}: accepted moves hold up`, async () => {
      for (const [i, step] of lesson.steps.entries()) {
        if (step.kind !== 'move' || step.goal.type !== 'move' || step.goal.uci.length > 4) continue;
        const best = await look(step.fen);
        const top = white(best, true);
        for (const u of step.goal.uci) {
          const c = new Chess(step.fen);
          c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
          const v = white(await look(c.fen()), false);
          const slack = TACTICS.includes(lesson.id) ? 60 : 90;
          expect(top - v, `${lesson.id} step ${i + 1}: ${u} gives up ${top - v} (best ${best.best})`).toBeLessThanOrEqual(slack);
        }
      }
    }, 120_000);
  }
});
