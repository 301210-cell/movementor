// Turns a reviewed game into weak-spot data: Mistake Cards, Skill Map results and habits.
// Pure (no engine calls), so tests can feed it made-up reviews.
import { Chess } from 'chess.js';
import type { GameReview, ParsedGame } from '../review/analysis';
import { sanOf, winPercent } from '../review/analysis';
import type { EngineLine } from '../engine/stockfish';
import { habitsOf, type GameHabits, type HabitGame } from './habits';
import type { NewCard } from './memory';
import type { SkillEvent } from './skills';
import { mainTag, phaseOf, tagMistake, tagMove, type Tag } from './tags';

export interface Extracted {
  cards: NewCard[];
  events: SkillEvent[];
  habits: GameHabits;
}

/** Tactics that count as "found" when you play them (promotion is left out: it is rarely a find). */
const FINDS: Tag[] = ['backRankMate', 'mate', 'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'hangingPiece'];

const reliable = (l: EngineLine | undefined) => !!l && l.source === 'stockfish';

export function extractGame(game: HabitGame, parsed: ParsedGame, review: GameReview): Extracted {
  const t = Date.parse(game.date);
  const cards: Extracted['cards'] = [];
  const events: SkillEvent[] = [];
  parsed.plies.forEach((ply, i) => {
    if (ply.color !== game.userColor) return;
    const mv = review.moves[i];
    const before = review.lines[i];
    const after = review.lines[i + 1];
    if (!mv || mv.label === 'forced' || !reliable(before) || !reliable(after)) return;

    if (mv.label === 'inaccuracy' || mv.label === 'mistake' || mv.label === 'miss' || mv.label === 'blunder') {
      const tags = tagMistake(ply.fenBefore, ply.lan, before, after);
      const w = mv.label === 'inaccuracy' ? 0.5 : 1;
      for (const theme of new Set([...tags.allowed, ...tags.missed])) events.push({ t, theme, ok: false, src: 'game', w });
      // Inaccuracies count on the Skill Map but do not become cards: too many moves are about as good.
      if (mv.label !== 'inaccuracy') {
        const ms = game.times?.[i];
        cards.push({
          gameId: game.id,
          source: 'game',
          botId: game.botId,
          created: t,
          fen: ply.fenBefore,
          played: ply.lan,
          playedSan: ply.san,
          best: mv.best,
          bestSan: mv.bestSan,
          label: mv.label,
          loss: mv.loss,
          phase: phaseOf(ply.fenBefore),
          allowed: tags.allowed,
          missed: tags.missed,
          theme: mainTag(tags),
          seconds: typeof ms === 'number' ? Math.round(ms / 1000) : undefined,
          winBefore: mv.winBefore,
        });
      }
      return;
    }

    // A tactic you found: you played the engine's move and it was a fork, a mate, a free piece...
    if (ply.lan !== before.best) return;
    const prev = parsed.plies[i - 1];
    const recapture = !!prev?.captured && prev.to === ply.to;
    for (const theme of tagMove(ply.fenBefore, ply.lan, before)) {
      if (!FINDS.includes(theme) || (theme === 'hangingPiece' && recapture)) continue;
      events.push({ t, theme, ok: true, src: 'game' });
    }
  });
  return { cards, events, habits: habitsOf(game, parsed, review) };
}

/** A Blunder Guard takeback (not in the game record): the card, from the two engine lines. */
export function guardCard(
  rec: { fen: string; played: string; cls: 'mistake' | 'blunder'; loss: number; botId?: string; date: string },
  before: EngineLine,
  after: EngineLine,
): NewCard | null {
  let lan: string;
  try {
    lan = new Chess(rec.fen).move(rec.played).lan;
  } catch {
    return null;
  }
  if (!before.best || before.best === lan) return null;
  const tags = tagMistake(rec.fen, lan, before, after);
  return {
    source: 'guard',
    botId: rec.botId,
    created: Date.parse(rec.date),
    fen: rec.fen,
    played: lan,
    playedSan: rec.played,
    best: before.best,
    bestSan: sanOf(rec.fen, before.best),
    label: rec.cls,
    loss: rec.loss,
    phase: phaseOf(rec.fen),
    allowed: tags.allowed,
    missed: tags.missed,
    theme: mainTag(tags),
    winBefore: winPercent(before),
  };
}
