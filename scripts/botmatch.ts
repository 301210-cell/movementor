// Bot-vs-bot calibration: each bot should beat the one below it more often than not.
// Run: npx tsx scripts/botmatch.ts [games]
import { Chess } from 'chess.js';
import { chooseMove, seededRng } from '../src/bots/brain';
import { BOTS } from '../src/bots/roster';

const games = Number(process.argv[2] ?? 40);
const bots = BOTS.filter((b) => b.brain);
const rng = seededRng(2026);

function play(white: (typeof bots)[0], black: (typeof bots)[0]): number {
  const c = new Chess();
  let plies = 0;
  while (!c.isGameOver() && plies < 240) {
    const bot = c.turn() === 'w' ? white : black;
    c.move(chooseMove(c.fen(), bot.brain!, rng).move.lan);
    plies++;
  }
  if (c.isCheckmate()) return c.turn() === 'w' ? 0 : 1; // score for white
  return 0.5;
}

function match(a: (typeof bots)[0], b: (typeof bots)[0]) {
  let scoreA = 0, decisive = 0;
  for (let g = 0; g < games; g++) {
    const r = g % 2 === 0 ? play(a, b) : 1 - play(b, a);
    scoreA += r;
    if (r !== 0.5) decisive++;
  }
  console.log(`${a.name} (${a.rating}) vs ${b.name} (${b.rating}): ${scoreA}/${games} for ${a.name}, ${decisive} decisive`);
}

const t = performance.now();
for (let i = 1; i < bots.length; i++) match(bots[i], bots[i - 1]);
match(bots[5], bots[0]);
console.log('seconds', ((performance.now() - t) / 1000).toFixed(1));
