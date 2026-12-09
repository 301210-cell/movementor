import { describe, expect, it, beforeEach } from 'vitest';
import { updateRating, isProvisional } from '../src/store/glicko2';
import {
  getProgress,
  isUnlocked,
  nextBotToBeat,
  recordGame,
  resetProgress,
  RATING_FLOOR,
  START_RATING,
} from '../src/store/progress';
import { BOTS, botById } from '../src/bots/roster';
import type { GameResult } from '../src/chess/game';

describe('Glicko-2', () => {
  it("matches Glickman's worked example", () => {
    // Player 1500/200 beats 1400/30, loses to 1550/100, loses to 1700/300 (tau 0.5).
    const out = updateRating({ r: 1500, rd: 200, vol: 0.06 }, [
      { r: 1400, rd: 30, score: 1 },
      { r: 1550, rd: 100, score: 0 },
      { r: 1700, rd: 300, score: 0 },
    ]);
    expect(out.r).toBeCloseTo(1464.06, 1);
    expect(out.rd).toBeCloseTo(151.52, 1);
    expect(out.vol).toBeCloseTo(0.05999, 4);
  });

  it('keeps the first games sensible for a new player', () => {
    const loss = updateRating(START_RATING, [{ r: 100, rd: 60, score: 0 }]);
    const win = updateRating(START_RATING, [{ r: 100, rd: 60, score: 1 }]);
    expect(START_RATING.r - loss.r).toBeGreaterThan(80);
    expect(START_RATING.r - loss.r).toBeLessThan(140);
    expect(win.r - START_RATING.r).toBeGreaterThan(40);
    expect(win.r - START_RATING.r).toBeLessThan(90);
    expect(isProvisional(START_RATING)).toBe(true);
  });
});

describe('progress', () => {
  const pip = botById('pip')!;
  const bumble = botById('bumble')!;
  const loss: GameResult = { winner: 'b', reason: 'resign' };
  const win: GameResult = { winner: 'w', reason: 'checkmate' };
  const draw: GameResult = { winner: null, reason: 'agreed' };

  beforeEach(() => resetProgress());

  it('never drops below the rating floor', () => {
    for (let i = 0; i < 4; i++) recordGame({ mode: 'bot', botId: 'pip', userColor: 'w', result: loss, pgn: '' }, pip);
    expect(getProgress().rating.r).toBe(RATING_FLOOR);
  });

  it('unlocks the next bot after one win', () => {
    expect(isUnlocked(getProgress(), bumble)).toBe(false);
    const { ratingBefore, ratingAfter } = recordGame({ mode: 'bot', botId: 'pip', userColor: 'w', result: win, pgn: '' }, pip);
    expect(ratingAfter!).toBeGreaterThan(ratingBefore!);
    expect(isUnlocked(getProgress(), bumble)).toBe(true);
    expect(nextBotToBeat(getProgress())).toBe(bumble);
  });

  it('unlocks the next bot after two draws', () => {
    recordGame({ mode: 'bot', botId: 'pip', userColor: 'w', result: draw, pgn: '' }, pip);
    expect(isUnlocked(getProgress(), bumble)).toBe(false);
    recordGame({ mode: 'bot', botId: 'pip', userColor: 'w', result: draw, pgn: '' }, pip);
    expect(isUnlocked(getProgress(), bumble)).toBe(true);
  });

  it('friend games do not change the rating', () => {
    recordGame({ mode: 'friend', userColor: 'w', result: win, pgn: '' });
    expect(getProgress().rating.r).toBe(START_RATING.r);
    expect(getProgress().games).toHaveLength(1);
  });

  it('starts with only the first bot open', () => {
    const open = BOTS.filter((b) => isUnlocked(getProgress(), b));
    expect(open).toEqual([BOTS[0]]);
  });
});
