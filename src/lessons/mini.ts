// Coach mini-lessons (App Map section 9): 60-90 seconds on one weak spot. Remy suggests one the
// first time a leak shows up in your games, and again if it keeps happening. Every position and
// answer is checked by chess.js in tests/weak.test.ts, and every "find the move" answer by Stockfish.
import { Chess } from 'chess.js';
import { place } from './logic';
import type { Lesson } from './types';

/** The position after these moves from the start (SAN, space separated). */
function after(moves: string): string {
  const c = new Chess();
  for (const m of moves.split(' ').filter(Boolean)) c.move(m);
  return c.fen();
}

const mini = (l: Omit<Lesson, 'num' | 'minutes'>): Lesson => ({ ...l, num: 0, minutes: 1 });

export const MINI: Lesson[] = [
  mini({
    id: 'mini-fork',
    title: 'Forks',
    summary: 'One piece attacks two at once.',
    finish: 'Before every move, look for squares where one piece hits two targets. And check whether your opponent has one!',
    steps: [
      { kind: 'info', fen: place('Kg1 Nc7 ke8 ra6', 'b'), shapes: [{ from: 'c7', to: 'e8', color: 'red' }, { from: 'c7', to: 'a6', color: 'red' }], say: 'A fork is one piece attacking two things at once. This knight checks the king and attacks the rook. The king must move, and the rook is lost.' },
      { kind: 'move', fen: place('Kg1 Nd5 Pf2 Pg2 Ph2 ke8 ra6 pf7 pg7 ph7'), goal: { type: 'move', uci: ['d5c7'] }, say: 'Your turn. Find the knight fork.', hint: 'Look for a knight jump that checks the king and hits the rook too.', done: 'Fork! Check, and the rook falls next move.', wrong: { d5f6: 'That is check, but the g7 pawn just takes your knight. Find a check that also hits the rook.' } },
      { kind: 'move', fen: place('Kg1 Ra1 Pd4 Pe4 Pa2 Pg2 Ph2 kg8 nd6 bf6 pa7 pg7 ph7'), goal: { type: 'move', uci: ['e4e5'] }, say: 'Pawns can fork too. Find a pawn move that attacks two black pieces.', hint: 'Push the pawn between the knight and the bishop. Your d-pawn protects it.', done: 'A pawn fork! Black loses a knight or a bishop for a pawn.' },
    ],
  }),
  mini({
    id: 'mini-pin',
    title: 'Pins',
    summary: 'A piece that cannot move without exposing something bigger.',
    finish: 'A pinned piece is a weak piece. Attack it again, often with a pawn!',
    steps: [
      { kind: 'info', fen: place('Kg1 Bb5 ke8 nc6'), shapes: [{ from: 'b5', to: 'e8', color: 'red' }], say: 'This bishop pins the knight. The knight cannot move, because that would put its own king in check.' },
      { kind: 'move', fen: place('Kg1 Bb5 Pd4 Pf2 Pg2 Ph2 ke8 nc6 pa7 pb7 pf7 pg7 ph7'), goal: { type: 'move', uci: ['d4d5'] }, say: 'The knight is pinned. Attack it with something small. It cannot run away!', hint: 'One pawn move attacks the knight.', done: 'The pinned knight is lost. That is the power of a pin.', wrong: { b5c6: 'That trades your bishop for the knight. Attack the pinned knight with a pawn instead and win it.' } },
      {
        kind: 'quiz',
        fen: place('Kg1 Bb5 ke8 nc6'),
        say: 'How do you stop a pin like this before it happens?',
        options: [
          { text: 'Keep a piece or pawn between, or move the king away from the line', correct: true, why: 'Yes. Here a pawn on d7 would block the bishop, and castling takes the king off the diagonal.' },
          { text: 'Move the pinned knight anyway', why: 'That is not allowed: a move that leaves your own king in check is illegal.' },
        ],
      },
    ],
  }),
  mini({
    id: 'mini-skewer',
    title: 'Skewers',
    summary: 'Attack a big piece so the one behind it falls.',
    finish: 'Keep your king and queen off the same line as an enemy rook, bishop or queen.',
    steps: [
      { kind: 'info', fen: place('Kg1 Re1 ke5 qe8', 'b'), shapes: [{ from: 'e1', to: 'e8', color: 'red' }], say: 'A skewer is a pin turned around. The rook checks the king. When the king steps aside, the queen behind it is lost.' },
      { kind: 'move', fen: place('Kg1 Ra1 Pg2 Ph2 ke5 qe8 pg7 ph7'), goal: { type: 'move', uci: ['a1e1'] }, say: 'Find the skewer that wins the black queen.', hint: 'The black king and queen are on the same file.', done: 'Skewer! The king has to move, and then the rook takes the queen.', wrong: { a1a5: 'That is check, but nothing stands behind the king on that rank. Find the line with the queen behind the king.' } },
    ],
  }),
  mini({
    id: 'mini-hanging',
    title: 'Loose pieces',
    summary: 'Free pieces, and how to stop giving them away.',
    finish: 'Every move, ask two questions: what can I take, and what of mine is under attack?',
    steps: [
      { kind: 'move', fen: place('Kg1 Nc3 Pf2 Pg2 Ph2 kg8 be4 pf7 pg7 ph7'), goal: { type: 'move', uci: ['c3e4'] }, say: 'A loose piece is one nobody protects. Black has left one. Take it!', hint: 'Which black piece can your knight reach, and does anything protect it?', done: 'Free piece! Nothing protected the bishop.' },
      {
        kind: 'quiz',
        fen: place('Kg1 Qd1 Pf2 Pg2 Ph2 kg8 nd5 pe6 pf7 pg7 ph7'),
        say: 'Your queen attacks the knight on d5. Should you take it?',
        options: [
          { text: 'No: the pawn on e6 protects it', correct: true, why: 'Right. Queen takes knight, pawn takes queen: you would lose 9 points for 3. Count attackers and defenders first.' },
          { text: 'Yes: a free knight', why: 'Look again: the e6 pawn protects d5. You would win a knight but lose your queen.' },
        ],
      },
    ],
  }),
  mini({
    id: 'mini-backrank',
    title: 'Back-rank mates',
    summary: 'A king trapped behind its own pawns.',
    finish: 'When your back rank is weak, make an escape square with a pawn move like h3, or keep a rook at home.',
    steps: [
      { kind: 'move', fen: place('Kg1 Rd1 Pf2 Pg2 Ph2 kg8 pf7 pg7 ph7 pa7 pb7'), goal: { type: 'mate' }, say: "Black's king is boxed in by its own pawns. Find the checkmate.", hint: 'Your rook can reach the back row.', done: 'Back-rank mate! The pawns that should protect the king trapped it.' },
      { kind: 'info', fen: place('Kg1 Na4 Pf2 Pg2 Ph2 kg8 re8 pf7 pg7 ph7 pa7 pb7'), shapes: [{ from: 'e8', to: 'e1', color: 'red' }], say: 'Now it is your king in danger: Black threatens to play the rook to e1, checkmate.' },
      {
        kind: 'move',
        fen: place('Kg1 Na4 Pf2 Pg2 Ph2 kg8 re8 pf7 pg7 ph7 pa7 pb7'),
        goal: { type: 'move', uci: ['h2h3', 'h2h4', 'g2g3', 'g2g4', 'f2f3', 'f2f4', 'g1f1'] },
        say: 'Stop the back-rank mate.',
        hint: 'Give your king a square to escape to, by moving one of the pawns in front of it.',
        done: 'Safe! Your king now has a way out.',
        wrong: { other: 'Black still plays Re1 and it is checkmate. Give your king an escape square.' },
      },
    ],
  }),
  mini({
    id: 'mini-mate',
    title: 'Look for checkmate',
    summary: 'Checks first, for you and for your opponent.',
    finish: 'Look at every check before every move, yours and your opponent’s. That alone saves many games.',
    steps: [
      { kind: 'move', fen: after('e4 e5 Bc4 Nc6 Qh5 Nf6'), goal: { type: 'mate' }, say: 'Black just attacked your queen. But first look at every check. One of them is checkmate!', hint: 'The f7 pawn is protected only by the king. Your bishop backs up your queen.', done: 'Checkmate! Always look at checks before you do anything else.' },
      { kind: 'move', fen: place('Kg1 Qd4 Bb2 Pf2 Pg2 Ph2 kg8 ra8 pf7 pg6 ph7'), goal: { type: 'mate' }, say: 'Your queen and bishop line up on the long diagonal. Find the checkmate.', hint: 'The queen can go next to the king, protected by the bishop behind it.', done: 'Checkmate! A queen protected by a bishop is deadly.' },
    ],
  }),
  mini({
    id: 'mini-discovered',
    title: 'Discovered attacks',
    summary: 'Move one piece to unleash the one behind it.',
    finish: 'When a piece moves, the line behind it opens. Check what that line hits, for both sides.',
    steps: [
      { kind: 'info', fen: place('Kg1 Re1 Ne4 ke8 qb7 pd7'), shapes: [{ from: 'e1', to: 'e8', color: 'orange' }], say: 'Your knight stands between your rook and the black king. If the knight moves, the rook gives check: a discovered check.' },
      { kind: 'move', fen: place('Kg1 Re1 Ne4 Pf2 Pg2 Ph2 ke8 qb7 pd7 pf7 pg7 ph7'), goal: { type: 'move', uci: ['e4c5', 'e4d6'] }, say: 'Move the knight to give a discovered check and attack the black queen at the same time.', hint: 'Which knight jump attacks the queen on b7?', done: 'Black must answer the check, and then your knight takes the queen.', wrong: { e4f6: 'Check, but the knight on f6 does not attack the queen. Find a knight jump that hits b7.' } },
    ],
  }),
  mini({
    id: 'mini-promotion',
    title: 'Passed pawns',
    summary: 'Push them, and stop your opponent’s.',
    finish: 'A passed pawn close to the end is worth almost a queen. Push yours, and stop your opponent’s early.',
    steps: [
      { kind: 'info', fen: place('Kg1 Pa6 ke6'), marks: ['a8'], say: 'Your a-pawn has no enemy pawn in front of it: a passed pawn. The black king is too far away to catch it.' },
      { kind: 'move', fen: place('Kg1 Pa6 ke6'), goal: { type: 'move', uci: ['a6a7'] }, say: 'Push the passed pawn.', hint: 'Move the pawn one step forward.', done: 'Black cannot stop it now.' },
      { kind: 'move', fen: place('Kg1 Pa7 kd7'), goal: { type: 'promote', piece: 'q' }, say: 'Now make a queen!', hint: 'Move the pawn to a8 and pick the queen.', done: 'A new queen. That usually wins the game.' },
    ],
  }),
  mini({
    id: 'mini-queen',
    title: 'Queen out early',
    summary: 'Knights and bishops first.',
    finish: 'Bring the queen out after your knights and bishops. An early queen gets chased around and you lose time.',
    steps: [
      { kind: 'info', fen: after('e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6'), marks: ['f3', 'c6', 'f6'], say: "White's queen came out on move 2. Black chased it away with g6, and now has both knights out while White's queen has moved twice. Black is ahead in the race." },
      { kind: 'move', fen: after('e4 e5'), goal: { type: 'move', uci: ['g1f3', 'b1c3', 'f1c4', 'f1b5'] }, say: 'Your move. Bring out a knight or a bishop.', hint: 'The knight on g1 and the bishop on f1 have good squares.', done: 'Good: a new piece in the game.', wrong: { d1h5: 'The queen can wait. Knights and bishops first!', d1f3: 'The queen can wait. Knights and bishops first!', d1g4: 'The queen can wait. Knights and bishops first!', other: 'Bring out a knight or a bishop this time.' } },
    ],
  }),
  mini({
    id: 'mini-develop',
    title: 'Develop your pieces',
    summary: 'Every piece out once, before attacking.',
    finish: 'In the opening: a few pawn moves in the centre, every knight and bishop out once, then castle.',
    steps: [
      { kind: 'move', fen: after('e4 e5 Nf3 Nc6'), goal: { type: 'move', uci: ['f1c4', 'f1b5', 'b1c3', 'd2d4'] }, say: 'Bring a new piece into the game, or take the centre.', hint: 'Your knight on f3 is already out. What about the bishop on f1, or the other knight?', done: 'Good development.', wrong: { f3g5: 'That knight has moved already. Bring out a new piece first.', h2h3: 'Edge pawn moves don’t help. Bring out a piece.', a2a3: 'Edge pawn moves don’t help. Bring out a piece.', other: 'Bring out a piece that has not moved yet.' } },
      {
        kind: 'quiz',
        fen: after('e4 e5 Nf3 Nc6'),
        say: 'How many pawn moves do you usually need in the opening?',
        options: [
          { text: 'Two or three, mostly centre pawns', correct: true, why: 'Right. Then bring out your pieces and castle.' },
          { text: 'Six or more', why: 'That is too many: your pieces stay at home while your opponent develops.' },
        ],
      },
    ],
  }),
  mini({
    id: 'mini-castle',
    title: 'Castle early',
    summary: 'Get your king out of the centre.',
    finish: 'Castle in the first 10 moves. A king in the middle gets attacked when the centre opens.',
    steps: [
      { kind: 'info', fen: after('e4 e5 Nf3 Nc6 Bc4 Bc5'), marks: ['g1'], say: 'Both knights and a bishop are out. The squares between your king and rook are empty, so you can castle.' },
      { kind: 'move', fen: after('e4 e5 Nf3 Nc6 Bc4 Bc5'), goal: { type: 'castle', side: 'k' }, say: 'Castle now.', hint: 'Move your king two squares towards the rook on h1.', done: 'Castled! Your king is safe in the corner and your rook can join the game.' },
    ],
  }),
  mini({
    id: 'mini-safety',
    title: 'Slow down',
    summary: 'A three-question check before every move.',
    finish: 'Take a few seconds every move: what does their move attack, what checks and captures are there, and is my square safe?',
    steps: [
      { kind: 'info', fen: place('Kg1 Nd4 Pf2 Pg2 Ph2 kg8 pc5 pf7 pg7 ph7'), shapes: [{ from: 'c5', to: 'd4', color: 'red' }], say: 'Rushed moves are where most blunders come from. Black just played c5, attacking your knight.' },
      { kind: 'move', fen: place('Kg1 Nd4 Pf2 Pg2 Ph2 kg8 pc5 pf7 pg7 ph7'), goal: { type: 'move', uci: ['d4b3', 'd4b5', 'd4c6', 'd4f5', 'd4f3', 'd4e2', 'd4c2'] }, say: 'Ask: what did their move attack? Then move your knight to a safe square.', hint: 'The pawn attacks your knight. Pick a square no black pawn or piece can reach.', done: 'Safe. Ask "what does that attack?" after every move your opponent makes.', wrong: { d4e6: 'Careful: the pawn on f7 guards e6, so the knight is lost there. Check the square is safe first!', other: 'Your knight is still attacked. Move the knight to a safe square.' } },
      {
        kind: 'quiz',
        fen: place('Kg1 Nd4 Pf2 Pg2 Ph2 kg8 pc5 pf7 pg7 ph7'),
        say: 'Which question comes first, before you choose your move?',
        options: [
          { text: 'What does my opponent’s last move attack?', correct: true, why: 'Yes. Then look at checks, captures and threats, and make sure your square is safe.' },
          { text: 'Which piece looks fun to move?', why: 'Start with your opponent’s last move: what does it attack or threaten?' },
        ],
      },
    ],
  }),
  mini({
    id: 'mini-convert',
    title: 'Winning a won game',
    summary: 'Trade pieces, stay safe, finish it.',
    finish: 'When you are ahead: trade pieces (not pawns), keep everything protected, push passed pawns and look for mate.',
    steps: [
      { kind: 'move', fen: place('Kg1 Qd4 Re1 Pf2 Pg2 Ph2 kg8 qd5 pe6 pf7 pg7 ph7'), goal: { type: 'move', uci: ['d4d5'] }, say: 'You are a rook up. Black’s queen is the only piece that can make trouble. Offer the trade!', hint: 'Your queen can take the black queen. The pawn takes back, and you are still a rook up.', done: 'Queens are off. With fewer pieces, your extra rook wins easily.' },
      {
        kind: 'quiz',
        fen: place('Kg1 Re1 Pf2 Pg2 Ph2 kg8 pe6 pf7 pg7 ph7'),
        say: 'You are a rook up. What is the plan now?',
        options: [
          { text: 'Keep it simple: protect your pieces, use the rook, push pawns', correct: true, why: 'Yes. No risks: an extra rook wins on its own.' },
          { text: 'Attack wildly with everything', why: 'No need to take risks. When you are ahead, keep things simple and safe.' },
        ],
      },
    ],
  }),
];

export const miniById = (id: string) => MINI.find((l) => l.id === id);
