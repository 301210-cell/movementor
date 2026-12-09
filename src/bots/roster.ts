// The MoveMentor bot ladder: 29 original characters, 100-1500 in steps of 50.
// Phase 1 ships the first six (100-350) with brains; the rest are listed and locked until Phase 7.

export interface BotBrain {
  /** Chance of playing a completely random legal move. */
  randomRate: number;
  /** Chance of looking only at its own move and ignoring every reply (misses threats and recaptures). */
  blindRate: number;
  /** Search depth used when it is not blind (1 = sees your best reply). */
  depth: number;
  /** Random noise added to each move's score, in centipawns. Bigger = sloppier. */
  noise: number;
  style: {
    pawnPush?: number;
    passive?: number;
    trade?: number;
    earlyQueen?: number;
    f7Attack?: number;
  };
}

export interface BotLines {
  hello: string[];
  takes: string[]; // the bot just captured something
  lost: string[]; // the bot just lost a piece
  check: string[]; // the bot gives check
  win: string[];
  lose: string[];
  draw: string[];
  drawDecline: string[];
}

export interface Bot {
  id: string;
  name: string;
  rating: number;
  character: string;
  style: string;
  avatar: string; // emoji for now; custom art arrives in the polish phase
  color: string; // avatar background
  tier: string;
  brain?: BotBrain; // undefined = not playable yet
  lines: BotLines;
}

const generic = (name: string): BotLines => ({
  hello: [`Hi, I'm ${name}. Good luck!`],
  takes: ['Got one!'],
  lost: ['Oh no!'],
  check: ['Check!'],
  win: ['Good game!'],
  lose: ['Well played!'],
  draw: ['A draw. Not bad!'],
  drawDecline: ["Let's keep playing!"],
});

export const BOTS: Bot[] = [
  {
    id: 'pip', name: 'Pip', rating: 100, character: 'Baby penguin', style: 'Moves almost at random and often leaves pieces hanging.',
    avatar: '🐧', color: '#5aa9e6', tier: 'New to Chess',
    brain: { randomRate: 0.6, blindRate: 1, depth: 1, noise: 140, style: {} },
    lines: {
      hello: ['Is the horse one allowed to jump? Wheee!', 'Hi! I just learned how the pieces move!'],
      takes: ['Yum! I took one!', 'Ooh, shiny piece!'],
      lost: ['Hey, where did my piece go?', 'Oops! I didn\'t see that.'],
      check: ['Check? Is that how you say it?'],
      win: ['I won?! Wheee!'],
      lose: ['You got me! Want to play again?'],
      draw: ['Nobody wins? That\'s okay!'],
      drawDecline: ['No way, this is too fun!'],
    },
  },
  {
    id: 'bumble', name: 'Bumble', rating: 150, character: 'Bee', style: 'Pushes pawns all game long.',
    avatar: '🐝', color: '#f4b942', tier: 'New to Chess',
    brain: { randomRate: 0.42, blindRate: 0.95, depth: 1, noise: 120, style: { pawnPush: 70 } },
    lines: {
      hello: ['Buzz! Pawns forward!', 'Bzzz! Ready to swarm the board?'],
      takes: ['Buzz! Stung one!'],
      lost: ['Bzz... that hurt.'],
      check: ['Buzz buzz, check!'],
      win: ['The hive wins! Bzzz!'],
      lose: ['Bzz... you were too sweet for me.'],
      draw: ['A draw? Bzz, fine.'],
      drawDecline: ['No! More pawns to push!'],
    },
  },
  {
    id: 'tilly', name: 'Tilly', rating: 200, character: 'Tortoise', style: 'Slow and careful. Keeps pieces at home.',
    avatar: '🐢', color: '#6bbf7a', tier: 'New to Chess',
    brain: { randomRate: 0.32, blindRate: 0.8, depth: 1, noise: 100, style: { passive: 55 } },
    lines: {
      hello: ['No rush. No rush at all.', 'Slow and steady, friend.'],
      takes: ['Slowly... got it.'],
      lost: ['Hmm. I should hide that piece better.'],
      check: ['Check. Take your time.'],
      win: ['Slow and steady wins the game.'],
      lose: ['You were quicker than me. Well done.'],
      draw: ['A peaceful draw. Lovely.'],
      drawDecline: ['Let\'s keep going. Slowly.'],
    },
  },
  {
    id: 'rusty', name: 'Rusty', rating: 250, character: 'Old robot', style: 'Trades pieces every chance it gets.',
    avatar: '🤖', color: '#c47a4a', tier: 'New to Chess',
    brain: { randomRate: 0.24, blindRate: 0.65, depth: 1, noise: 90, style: { trade: 110 } },
    lines: {
      hello: ['TRADE. TRADE. BEEP.', 'BOOTING CHESS.EXE... READY.'],
      takes: ['TRADE COMPLETE. BEEP.'],
      lost: ['ERROR. PIECE MISSING.'],
      check: ['CHECK. BEEP BOOP.'],
      win: ['VICTORY.EXE. GOOD GAME, HUMAN.'],
      lose: ['SYSTEM DEFEATED. RESPECT, HUMAN.'],
      draw: ['RESULT: DRAW. ACCEPTABLE.'],
      drawDecline: ['DRAW REJECTED. MORE TRADES REQUIRED.'],
    },
  },
  {
    id: 'juniper', name: 'Juniper', rating: 300, character: 'Kid scout', style: 'Brings the queen out early.',
    avatar: '🧒', color: '#e07a5f', tier: 'Beginner',
    brain: { randomRate: 0.17, blindRate: 0.52, depth: 1, noise: 80, style: { earlyQueen: 90 } },
    lines: {
      hello: ['My queen is the best piece, so she goes first!', 'Scout\'s honour, I\'ll play fair!'],
      takes: ['Gotcha! My queen is unstoppable!', 'Another badge for me!'],
      lost: ['Hey! That was my favourite piece!'],
      check: ['Check! Run, king, run!'],
      win: ['I earned my chess badge!'],
      lose: ['Okay, maybe the queen shouldn\'t go out so early...'],
      draw: ['A draw! That\'s a tie badge!'],
      drawDecline: ['No way, I can still win!'],
    },
  },
  {
    id: 'barnaby', name: 'Captain Barnaby', rating: 350, character: 'Pirate', style: 'Goes after f7 and tries quick mates.',
    avatar: '🏴‍☠️', color: '#3d4f6e', tier: 'Beginner',
    brain: { randomRate: 0.12, blindRate: 0.42, depth: 1, noise: 70, style: { f7Attack: 80 } },
    lines: {
      hello: ['Arr, your f7 pawn looks lonely.', 'Ahoy! Prepare to be boarded!'],
      takes: ['Plunder! Into the treasure chest!'],
      lost: ['Blast! Man overboard!'],
      check: ['Check, matey!'],
      win: ['The seas are mine! Arr!'],
      lose: ['Ye sank me ship. Well sailed!'],
      draw: ['A draw at sea. We\'ll meet again.'],
      drawDecline: ['Surrender? Never, ye landlubber!'],
    },
  },
  ...(
    [
      [400, 'Sasha', 'Skateboarder', 'Wild pawn storms.', '🛹', 'Beginner'],
      [450, 'Professor Hoot', 'Owl', 'Hunts knight forks.', '🦉', 'Beginner'],
      [500, 'Coco', 'Cat', 'Sneaky checks.', '🐱', 'Beginner'],
      [550, 'Chef Diego', 'Chef', 'Cooks up opening traps.', '👨‍🍳', 'Intermediate'],
      [600, 'Mabel', 'Grandma who knits', 'Solid, castles early, waits for your mistakes.', '🧶', 'Intermediate'],
      [650, 'Ziggy', 'DJ', 'Fast and tactical, a bit reckless.', '🎧', 'Intermediate'],
      [700, 'Ranger Rae', 'Park ranger', 'Rooks on open files.', '🌲', 'Intermediate'],
      [750, 'Bjorn', 'Viking', 'All-in king attacks.', '🪓', 'Intermediate'],
      [800, 'Priya', 'Science student', 'Principled, punishes early queen moves.', '🔬', 'Intermediate'],
      [850, 'Marco', 'Magician', 'Loves pins.', '🎩', 'Intermediate'],
      [900, 'Luna', 'Astronaut', 'Long-range bishops.', '🚀', 'Advanced'],
      [950, 'Tank', 'Bulldog', 'Grinds out endgames.', '🐶', 'Advanced'],
      [1000, 'Iris', 'Detective', 'Spots and punishes every hanging piece.', '🔍', 'Advanced'],
      [1050, 'Felix', 'Fox', 'Tricky sacrifices.', '🦊', 'Advanced'],
      [1100, 'Greta', 'Mountaineer', 'Slow pawn-structure squeeze.', '⛰️', 'Advanced'],
      [1150, 'Kai', 'Surfer', 'Counterattacks when pushed.', '🏄', 'Advanced'],
      [1200, 'Dr. Vale', 'Doctor', 'Precise, few blunders.', '🩺', 'Advanced'],
      [1250, 'Shade', 'Ninja', 'Discovered attacks.', '🥷', 'Expert'],
      [1300, 'Ottilie', 'Opera singer', 'Dramatic sacrifices on the king.', '🎭', 'Expert'],
      [1350, 'Atlas', 'Strongman', 'Positional squeeze, space.', '🏋️', 'Expert'],
      [1400, 'Sage', 'Monk', 'Patient prophylaxis: stops your plans.', '🧘', 'Expert'],
      [1450, 'Vex', 'Hustler', 'Gambits and tricky openings.', '🃏', 'Expert'],
      [1500, 'Queen Odessa', "The ladder's boss", 'Strong all-round.', '👑', 'Boss'],
    ] as const
  ).map(([rating, name, character, style, avatar, tier]) => ({
    id: name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''),
    name, rating, character, style, avatar, tier,
    color: '#34445f',
    lines: generic(name),
  })),
];

export function botById(id: string): Bot | undefined {
  return BOTS.find((b) => b.id === id);
}

export function nextBot(bot: Bot): Bot | undefined {
  const i = BOTS.indexOf(bot);
  return i >= 0 ? BOTS[i + 1] : undefined;
}

export function pickLine(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)];
}
