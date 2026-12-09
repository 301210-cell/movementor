// Phase 2 store and game helpers: lessons, the mistake log, practice games, custom-start PGN.
import { beforeEach, describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import {
  completeLesson,
  finishOnboarding,
  getProgress,
  logMistake,
  recordGame,
  resetProgress,
  START_RATING,
} from '../src/store/progress';
import { botById } from '../src/bots/roster';
import { buildPgn, toPly, type GameResult } from '../src/chess/game';
import { STARTER_FEN, STAGE0 } from '../src/lessons/stage0';
import { lessonOpen, nextLesson, starterOpen } from '../src/pages/Learn';

beforeEach(() => resetProgress());

describe('lessons and onboarding', () => {
  it('starts not onboarded with no lessons', () => {
    const p = getProgress();
    expect(p.onboarded).toBe(false);
    expect(p.lessons).toEqual({});
    expect(nextLesson(p)?.id).toBe('board');
  });

  it('opens lessons one at a time for a beginner', () => {
    finishOnboarding(false, true);
    expect(lessonOpen(getProgress(), 0)).toBe(true);
    expect(lessonOpen(getProgress(), 1)).toBe(false);
    completeLesson('board');
    expect(lessonOpen(getProgress(), 1)).toBe(true);
    expect(nextLesson(getProgress())?.id).toBe('rook');
  });

  it('opens everything for someone who knows the rules', () => {
    finishOnboarding(true, false);
    const p = getProgress();
    expect(STAGE0.every((_, i) => lessonOpen(p, i))).toBe(true);
    expect(starterOpen(p)).toBe(true);
    expect(p.settings.coachVoice).toBe(false);
  });

  it('opens the starter game after the king lesson', () => {
    finishOnboarding(false, true);
    expect(starterOpen(getProgress())).toBe(false);
    for (const l of STAGE0.slice(0, 5)) completeLesson(l.id);
    expect(starterOpen(getProgress())).toBe(true);
  });

  it('keeps the first completion date', () => {
    completeLesson('board');
    const first = getProgress().lessons.board.date;
    completeLesson('board');
    expect(getProgress().lessons.board.date).toBe(first);
  });
});

describe('mistake log', () => {
  it('logs newest first and keeps at most 500', () => {
    for (let i = 0; i < 505; i++) {
      logMistake({ fen: STARTER_FEN, played: `m${i}`, best: 'Qd8', cls: 'blunder', loss: 0.3, guarded: true });
    }
    const m = getProgress().mistakes;
    expect(m).toHaveLength(500);
    expect(m[0].played).toBe('m504');
    expect(new Set(m.map((x) => x.id)).size).toBe(500);
  });
});

describe('starter game', () => {
  const result: GameResult = { winner: 'w', reason: 'checkmate' };

  it('is a practice game: no rating change, no bot record', () => {
    const pip = botById('pip')!;
    recordGame({ mode: 'practice', botId: pip.id, userColor: 'w', result, pgn: '' }, pip);
    const p = getProgress();
    expect(p.rating).toEqual(START_RATING);
    expect(p.bots[pip.id]).toBeUndefined();
    expect(p.games).toHaveLength(1);
  });

  it('writes SetUp and FEN tags so the PGN replays from the custom start', () => {
    const c = new Chess(STARTER_FEN);
    const plies = ['d1d7', 'e8d7'].map((uci) => toPly(c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) }), c));
    const pgn = buildPgn(plies, { white: 'You', black: 'Pip', result: '*', date: new Date(2026, 0, 2), fen: STARTER_FEN });
    expect(pgn).toContain('[SetUp "1"]');
    expect(pgn).toContain(`[FEN "${STARTER_FEN}"]`);
    const replay = new Chess();
    replay.loadPgn(pgn);
    expect(replay.fen()).toBe(c.fen());
  });

  it('leaves normal games without FEN tags', () => {
    const pgn = buildPgn([], { white: 'A', black: 'B', result: '*', date: new Date(), fen: new Chess().fen() });
    expect(pgn).not.toContain('SetUp');
  });
});
