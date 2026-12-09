// What the weak-spot engine suggests next: a bot that trains your top leak (App Map section 9:
// "walking into forks → Professor Hoot"). Only bots you can play now are suggested.
import { BOTS, botById, type Bot } from '../bots/roster';
import { isUnlocked, nextBotToBeat, type Progress } from '../store/progress';
import { LEAK_INFO, type LeakStat } from './skills';

export interface BotAdvice {
  bot: Bot;
  /** The leak it trains, or null when it is simply your next bot to beat. */
  leak: LeakStat['key'] | null;
  /** The best bot for the leak when it is not playable yet (shown as "coming later"). */
  ideal?: Bot;
}

export function recommendBot(p: Progress, top: LeakStat[]): BotAdvice | null {
  for (const s of top.slice(0, 3)) {
    const ids = LEAK_INFO[s.key].bots;
    const ideal = botById(ids[0]);
    const ready = ids.map((id) => botById(id)).find((b): b is Bot => !!b && !!b.brain && isUnlocked(p, b));
    if (ready) return { bot: ready, leak: s.key, ideal: ideal && ideal !== ready ? ideal : undefined };
  }
  const next = nextBotToBeat(p) ?? BOTS.find((b) => b.brain);
  if (!next) return null;
  const s = top[0];
  return { bot: next, leak: null, ideal: s ? botById(LEAK_INFO[s.key].bots[0]) : undefined };
}
