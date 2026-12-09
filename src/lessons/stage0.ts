// Stage 0: Learn to Play. 13 short lessons, from the board to how games end (App Map section 5).
import { START_FEN } from '../chess/game';
import { place } from './logic';
import type { Lesson } from './types';

const EMPTY = place('');
const file = (f: string) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${f}${r}`);
const rank = (r: number) => 'abcdefgh'.split('').map((f) => `${f}${r}`);

export const STAGE0: Lesson[] = [
  {
    id: 'board',
    num: 1,
    title: 'The board',
    minutes: 3,
    summary: 'Files, ranks, square names and setting up.',
    finish: 'Great job! You know your way around the board. Next, meet your first piece: the rook.',
    steps: [
      { kind: 'info', fen: EMPTY, say: "Hi, I'm Remy, your chess coach! This is a chessboard. It has 64 squares: 8 rows and 8 columns, light and dark." },
      { kind: 'info', fen: EMPTY, marks: ['h1'], say: 'Always turn the board so the bottom-right corner is a light square. An easy way to remember: light on the right.' },
      { kind: 'info', fen: EMPTY, marks: file('e'), say: 'The columns are called files. They are named with letters, a to h, from left to right. This is the e-file.' },
      { kind: 'info', fen: EMPTY, marks: rank(4), say: "The rows are called ranks. They are numbered 1 to 8, starting from White's side. This is the 4th rank." },
      { kind: 'info', fen: EMPTY, marks: ['e4'], say: 'Every square has a name: its file letter, then its rank number. This square is e4.' },
      { kind: 'square', fen: EMPTY, answer: 'd5', say: 'Your turn. Click the square d5.', hint: 'Find the d-file first, then go up to the 5th rank.', done: "That's d5!" },
      { kind: 'square', fen: EMPTY, answer: 'b2', say: 'Now click b2.', hint: 'b is the second file from the left. 2 is the second rank from the bottom.', done: 'Right, b2.' },
      { kind: 'square', fen: EMPTY, answer: 'g7', say: 'One more: click g7.', hint: 'g is the second file from the right. 7 is near the top.', done: 'Perfect. You can read the board!' },
      { kind: 'info', fen: START_FEN, say: 'This is how the pieces stand at the start of every game. White is at the bottom, and White always moves first.' },
      { kind: 'info', fen: START_FEN, marks: ['a1', 'h1', 'a8', 'h8', 'b1', 'g1', 'b8', 'g8', 'c1', 'f1', 'c8', 'f8'], say: 'Rooks go in the corners. Next to them come the knights, then the bishops.' },
      { kind: 'info', fen: START_FEN, marks: ['d1', 'd8'], say: 'The queen goes on her own colour: the white queen on a light square, the black queen on a dark one. The king stands next to her.' },
      { kind: 'square', fen: START_FEN, answer: 'e1', say: 'Click the square where the white king starts.', hint: 'The king stands next to the queen, on the e-file.', done: 'Yes, the white king starts on e1.' },
      {
        kind: 'quiz',
        fen: EMPTY,
        say: 'Quick question: which corner square is light?',
        options: [
          { text: 'h1, bottom right', correct: true, why: 'Correct. Light on the right!' },
          { text: 'a1, bottom left', why: 'a1 is dark. Remember: light on the right, so h1 is light.' },
        ],
      },
    ],
  },
  {
    id: 'rook',
    num: 2,
    title: 'The rook',
    minutes: 3,
    summary: 'Straight lines, blocking and capturing.',
    finish: 'You have mastered the rook! Next: the bishop.',
    steps: [
      { kind: 'info', fen: place('Rd4'), showMoves: 'd4', say: 'This is the rook. It moves in straight lines: up, down, left or right, as far as it likes. The dots show where it can go.' },
      { kind: 'stars', fen: place('Ra1'), stars: ['a6'], par: 1, say: 'Move the rook to the star. Drag it, or click it and then click the star.', hint: 'Go straight up the a-file.', done: 'Nice!' },
      { kind: 'stars', fen: place('Ra1'), stars: ['a8', 'h8'], par: 2, say: 'Now collect both stars.', hint: 'Go up to a8 first, then slide right along the top.', done: 'Two moves, two stars!' },
      { kind: 'stars', fen: place('Rb2'), stars: ['b7', 'f7', 'f3'], par: 3, say: 'Collect all three stars in as few moves as you can.', hint: 'Up to b7, across to f7, then down to f3.', done: 'Great rook moves!' },
      { kind: 'info', fen: place('Ra1 Pa4'), showMoves: 'a1', say: "A rook can't jump over pieces. Your own pawn blocks the way up the a-file." },
      { kind: 'stars', fen: place('Ra1 Pa4 Nd1'), stars: ['c6'], par: 2, say: 'Your own pieces are in the way. Find a path to the star.', hint: 'Slide right to c1 first, then go up.', done: 'You found the way around!' },
      { kind: 'info', fen: place('Rd2 qd6'), showMoves: 'd2', say: "The rook captures by moving onto an enemy piece's square. The captured piece leaves the board." },
      { kind: 'stars', fen: place('Ra1 pa5 pe5 pe7'), stars: [], par: 3, say: 'Capture all the black pawns. They will not move.', hint: 'Take a5 first, then go right along the 5th rank.', done: 'All captured. Well done!' },
    ],
  },
  {
    id: 'bishop',
    num: 3,
    title: 'The bishop',
    minutes: 3,
    summary: 'Diagonals, and why a bishop keeps its colour.',
    finish: 'Bishop done! Next comes the strongest piece: the queen.',
    steps: [
      { kind: 'info', fen: place('Bd4'), showMoves: 'd4', say: 'This is the bishop. It moves diagonally, as far as it likes.' },
      { kind: 'info', fen: place('Bc1'), showMoves: 'c1', say: 'A bishop always stays on squares of one colour. This bishop on c1 only ever visits dark squares.' },
      { kind: 'stars', fen: place('Bc1'), stars: ['h6'], par: 1, say: 'Move the bishop to the star.', hint: 'Follow the diagonal up and to the right.', done: 'Nice diagonal!' },
      { kind: 'stars', fen: place('Bc1'), stars: ['a3', 'f8'], par: 2, say: 'Collect both stars.', hint: 'Go to a3 first, then up the long diagonal to f8.', done: 'Two stars!' },
      { kind: 'stars', fen: place('Bf1'), stars: ['b5', 'e8', 'h5'], par: 3, say: 'This bishop lives on light squares. Collect all three stars.', hint: 'b5 first, then e8, then h5.', done: 'Excellent!' },
      { kind: 'info', fen: place('Bc1 Pd2'), showMoves: 'c1', say: "Bishops can't jump either. Your pawn on d2 blocks one diagonal." },
      { kind: 'stars', fen: place('Bc1 pg5 nd8 ph4'), stars: [], par: 3, say: 'Capture all the black pieces.', hint: 'Start with g5. From there, the other two are one diagonal away.', done: 'Every pawn captured!' },
    ],
  },
  {
    id: 'queen',
    num: 4,
    title: 'The queen',
    minutes: 3,
    summary: 'A rook and a bishop in one piece.',
    finish: 'The queen is yours! One more piece, the king, and you can play your first game.',
    steps: [
      { kind: 'info', fen: place('Qd4'), showMoves: 'd4', say: 'The queen is the strongest piece. She moves like a rook and a bishop together: straight lines and diagonals.' },
      { kind: 'stars', fen: place('Qd1'), stars: ['d7', 'h3'], par: 2, say: 'Collect both stars with the queen.', hint: 'Straight up to d7, then diagonally down to h3.', done: 'Lovely!' },
      { kind: 'stars', fen: place('Qa1'), stars: ['h8', 'h1', 'a8'], par: 3, say: 'Three stars in the corners. Can you do it in three moves?', hint: 'The long diagonal takes you from a1 to h8 in one move.', done: 'Corner to corner. Brilliant!' },
      { kind: 'stars', fen: place('Qd1 pd6 pb4 bf8'), stars: [], par: 3, say: 'Capture all three black pieces.', hint: 'Take d6 first, then b4, then f8.', done: 'The queen is powerful, right?' },
      {
        kind: 'quiz',
        fen: place('Qd4'),
        say: 'Can the queen jump over pieces, like a horse?',
        options: [
          { text: 'No', correct: true, why: 'Right. Only the knight can jump. You will meet it soon.' },
          { text: 'Yes', why: 'Not quite. The queen moves in lines and gets blocked. Only the knight jumps.' },
        ],
      },
    ],
  },
  {
    id: 'king',
    num: 5,
    title: 'The king',
    minutes: 3,
    summary: 'One step at a time, and never into danger.',
    finish: 'You know enough to play! Try your first game against Pip, using the pieces you have learned.',
    steps: [
      { kind: 'info', fen: place('Ke4'), showMoves: 'e4', say: 'The king is the most important piece. It moves one square in any direction.' },
      { kind: 'stars', fen: place('Ke1'), stars: ['e3'], par: 2, say: 'Walk the king to the star.', hint: 'One square at a time, straight up.', done: 'Step by step!' },
      { kind: 'stars', fen: place('Ka1'), stars: ['c3', 'e3'], par: 4, say: 'Collect both stars.', hint: 'Diagonal steps are fastest: a1, b2, c3.', done: 'Well walked!' },
      { kind: 'info', fen: place('Ke4 rh5'), showMoves: 'e4', say: "A king can never step onto a square the enemy attacks. The rook guards the whole 5th rank, so your king can't move up." },
      { kind: 'stars', fen: place('Ke1 bd5'), stars: ['e5'], onlyStars: true, par: 4, say: "Walk to the star. Careful: the bishop guards some squares, and the board won't let your king step on them.", hint: 'e4 is guarded. Go around it: e2, e3, then d4 or f4.', done: 'Safe and sound!' },
      { kind: 'info', fen: place('Ke4 ke6'), showMoves: 'e4', say: 'Two kings can never stand next to each other, so the squares between them are off limits.' },
      {
        kind: 'quiz',
        fen: place('Ke4'),
        say: 'Which piece is the most important?',
        options: [
          { text: 'The queen', why: 'The queen is the strongest piece, but the game is all about the king.' },
          { text: 'The king', correct: true, why: 'Yes! If your king gets trapped, you lose the game.' },
        ],
      },
    ],
  },
  {
    id: 'knight',
    num: 6,
    title: 'The knight',
    minutes: 3,
    summary: 'The L-shaped jump.',
    finish: 'Knights are tricky, and now you know their secret. Next: the pawn.',
    steps: [
      { kind: 'info', fen: place('Nd4'), showMoves: 'd4', say: 'The knight moves in an L shape: two squares in a straight line, then one square to the side.' },
      { kind: 'info', fen: place('Nd4 Pc3 Pd3 Pe3 Pc4 Pe4 Pc5 Pd5 Pe5'), showMoves: 'd4', say: 'The knight is the only piece that can jump over others. Even surrounded, it can still move!' },
      { kind: 'info', fen: place('Ng1'), showMoves: 'g1', say: 'Every jump lands on the other colour: from a dark square to a light one, then back again.' },
      { kind: 'stars', fen: place('Ng1'), stars: ['f3'], par: 1, say: 'Jump to the star.', hint: 'Two squares up, one to the left.', done: 'Hop!' },
      { kind: 'stars', fen: place('Ng1'), stars: ['d4'], par: 2, say: 'This star takes two jumps.', hint: 'Jump to f3 first.', done: 'Two jumps!' },
      { kind: 'stars', fen: place('Nb1'), stars: ['c3', 'e4', 'f6'], par: 3, say: 'Collect all three stars.', hint: 'Each star is one jump from the last.', done: 'Great jumping!' },
      { kind: 'stars', fen: place('Nb1 pc3 pd5 pf6'), stars: [], par: 3, say: 'Capture all three pawns.', hint: 'c3, then d5, then f6.', done: 'Knight attack!' },
      {
        kind: 'quiz',
        fen: place('Na1'),
        showMoves: 'a1',
        say: 'How many squares can a knight in the corner reach?',
        options: [
          { text: '2', correct: true, why: 'Just two. Knights are much stronger in the middle of the board.' },
          { text: '4', why: 'Count the dots: only b3 and c2. Corners are bad homes for knights.' },
          { text: '8', why: 'In the middle it would have 8, but in the corner only 2.' },
        ],
      },
    ],
  },
  {
    id: 'pawn',
    num: 7,
    title: 'The pawn',
    minutes: 3,
    summary: 'Forward to move, diagonal to capture.',
    finish: 'Now you know every piece! Next, we learn what each one is worth.',
    steps: [
      { kind: 'info', fen: place('Pe3'), showMoves: 'e3', say: 'Pawns move straight forward, one square at a time. They can never move backwards.' },
      { kind: 'info', fen: place('Pe2'), showMoves: 'e2', say: 'On its very first move, a pawn may move one or two squares.' },
      { kind: 'move', fen: place('Pe2'), goal: { type: 'move', uci: ['e2e4'] }, say: 'Push the pawn two squares.', hint: 'Move it from e2 to e4.', done: 'Good. That is the most popular first move in chess!', wrong: { e2e3: 'That is one square. This time, try two.' } },
      { kind: 'info', fen: place('Pe4 pd5 pe5 pf5'), showMoves: 'e4', say: 'Pawns capture differently: one square diagonally forward. A pawn cannot capture straight ahead, and a piece in front blocks it.' },
      { kind: 'move', fen: place('Pe4 nd5 pf5 pe5'), goal: { type: 'move', uci: ['e4d5'] }, say: 'Which capture wins the knight? Take it!', hint: 'The knight is on d5, diagonally up and to the left.', done: 'Yes! A pawn for a knight is a great deal.', wrong: { e4f5: 'That captures a pawn. The knight is worth more. Try again!' } },
      { kind: 'stars', fen: place('Pb2 pc4 pd5'), stars: [], par: 3, say: 'Use your pawn to capture both black pawns. Remember: forward to move, diagonal to capture.', hint: 'Step to b3 first, so that c4 is diagonally in front of you.', done: 'Clever pawn play!' },
      { kind: 'info', fen: place('Pe7'), marks: ['e8'], say: 'When a pawn reaches the far side of the board, it turns into a stronger piece, usually a queen. You will practise this in lesson 12.' },
    ],
  },
  {
    id: 'values',
    num: 8,
    title: 'Captures and piece values',
    minutes: 4,
    summary: 'Pawn 1, knight 3, bishop 3, rook 5, queen 9.',
    finish: 'Now you can count. Next: check, when the king is under attack.',
    steps: [
      { kind: 'info', fen: place('Pb4 Nc4 Bd4 Re4 Qf4 Kg4'), marks: ['b4', 'c4', 'd4', 'e4', 'f4'], say: 'Pieces have points so you can compare them. Pawn 1. Knight 3. Bishop 3. Rook 5. Queen 9. The king has no price, because it can never be captured.' },
      { kind: 'move', fen: place('Nd4 rc6 pf5'), goal: { type: 'move', uci: ['d4c6'] }, say: 'Your knight can take a rook or a pawn. Which is worth more? Take it!', hint: 'A rook is worth 5 points, a pawn only 1.', done: 'Right: 5 points beats 1.', wrong: { d4f5: 'That pawn is worth 1 point. The rook on c6 is worth 5!' } },
      { kind: 'info', fen: place('Ra1 na6 pb7'), shapes: [{ from: 'a1', to: 'a6', color: 'orange' }, { from: 'b7', to: 'a6', color: 'red' }], say: "A piece is protected when a friend could take back. If your rook takes this knight, the pawn takes your rook. You'd give 5 points for 3." },
      { kind: 'move', fen: place('Ra1 na6 pb7 bh1'), goal: { type: 'move', uci: ['a1h1'] }, say: 'One piece is protected, the other is free. Take the free one!', hint: 'Which black piece has no friend to take back?', done: 'Yes, a free bishop! Always check if a piece is protected.', wrong: { a1a6: 'The pawn on b7 would take your rook. You would lose 5 points for 3.' } },
      { kind: 'move', fen: place('Pd4 Qe1 ne5 pf6'), goal: { type: 'move', uci: ['d4e5'] }, say: 'The knight on e5 is protected by a pawn. Capture it with the piece worth less.', hint: 'Your pawn on d4 can capture it too.', done: 'Good trade: even if the pawn takes back, you gave 1 point for 3.', wrong: { e1e5: 'Your queen (9) for a knight (3)? The pawn on f6 would take back. Use the pawn!' } },
      {
        kind: 'quiz',
        fen: place('Ra4 Bc4 Pd4'),
        say: 'Which is worth more: a rook, or a bishop plus a pawn?',
        options: [
          { text: 'The rook', correct: true, why: 'Yes. Rook 5, bishop and pawn together 4.' },
          { text: 'Bishop and pawn', why: 'Bishop 3 plus pawn 1 makes 4. The rook is worth 5.' },
          { text: 'They are equal', why: 'Close, but rook 5 beats bishop and pawn 4.' },
        ],
      },
    ],
  },
  {
    id: 'check',
    num: 9,
    title: 'Check',
    minutes: 4,
    summary: 'Attacking the king, and three ways to escape.',
    finish: 'You can handle check now. Next: checkmate, the way to win.',
    steps: [
      { kind: 'info', fen: place('Ke1 ke8 ra1'), shapes: [{ from: 'a1', to: 'e1', color: 'red' }], say: 'When a king is attacked, it is in check. The player in check must get out of it at once. No other move is allowed.' },
      { kind: 'move', fen: place('Ke1 Ra2 ke8'), goal: { type: 'check' }, say: 'Your turn: put the black king in check with your rook.', hint: 'Get your rook onto the e-file or the 8th rank.', done: 'Check! Now Black must deal with it.' },
      { kind: 'info', fen: place('Ke1 ke8 ra1'), say: 'There are three ways to get out of check. One: move the king. Two: block the attack. Three: capture the attacker.' },
      { kind: 'move', fen: place('Ke1 ra1 ke8'), goal: { type: 'escape', by: 'king' }, say: 'Get out of check by moving your king.', hint: 'Step off the 1st rank, where the rook attacks.', done: 'Safe!' },
      { kind: 'move', fen: place('Ke1 Nc3 ra1 ke8'), goal: { type: 'escape', by: 'block' }, say: 'This time, block the check with your knight.', hint: 'Put the knight between the rook and your king: d1 or b1.', done: 'Blocked!', wrong: { other: 'That escapes too, but this time block with your knight.' } },
      { kind: 'move', fen: place('Ke1 Bc3 re5 ke8'), goal: { type: 'escape', by: 'capture' }, say: 'Now capture the piece that is giving check.', hint: 'Your bishop can reach e5.', done: 'Captured! The best way out, when it is safe.', wrong: { other: 'That works, but you can do better: capture the rook!' } },
      {
        kind: 'quiz',
        fen: place('Ke1 ke8 ra1'),
        say: 'Can you ever make a move that leaves your own king in check?',
        options: [
          { text: 'Never', correct: true, why: 'Right. That would be an illegal move, and the board will not allow it.' },
          { text: 'Yes, if I want to', why: 'No. You must always get out of check. The board will not allow anything else.' },
        ],
      },
    ],
  },
  {
    id: 'mate',
    num: 10,
    title: 'Checkmate and stalemate',
    minutes: 4,
    summary: 'How to win, and how not to throw it away.',
    finish: 'Checkmate is how you win. And now you know to avoid stalemate! Next: castling.',
    steps: [
      { kind: 'info', fen: 'R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1', shapes: [{ from: 'a8', to: 'g8', color: 'red' }], say: 'Checkmate means the king is in check and there is no way out. The game ends, and whoever gave checkmate wins.' },
      { kind: 'move', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', goal: { type: 'mate' }, say: 'Find the checkmate in one move.', hint: "Look at the back row. Black's own pawns trap the king.", done: 'Checkmate! This pattern is called a back-rank mate.' },
      { kind: 'move', fen: 'k7/8/1K6/8/8/7Q/8/8 w - - 0 1', goal: { type: 'mate' }, say: 'Checkmate with the queen.', hint: 'Your king already guards a7 and b7. Give check along the top row.', done: 'Checkmate!' },
      { kind: 'info', fen: 'k7/2Q5/1K6/8/8/8/8/8 b - - 0 1', say: 'Stalemate is different. It is Black to move, Black is not in check, but has no legal move. That makes the game a draw, not a win!' },
      { kind: 'move', fen: 'k7/8/1K6/8/8/8/8/2Q5 w - - 0 1', goal: { type: 'mate' }, say: 'Checkmate, but watch out for stalemate! Some queen moves leave Black with no moves and no check.', hint: 'You need a move that gives check. Try the top row.', done: 'Checkmate, and no stalemate. Well done!', wrong: { stalemate: "Oops, that's stalemate: a draw! Find a move that gives check." } },
      {
        kind: 'quiz',
        fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1',
        say: 'Black to move. What is this position?',
        options: [
          { text: 'Checkmate', why: "Black's king is not in check, so it can't be checkmate." },
          { text: 'Stalemate: a draw', correct: true, why: 'Yes. Not in check and no legal moves means stalemate.' },
          { text: 'Check', why: 'The black king is not attacked right now. Look at its squares: it has nowhere to go.' },
        ],
      },
    ],
  },
  {
    id: 'castling',
    num: 11,
    title: 'Castling',
    minutes: 4,
    summary: 'The special king-and-rook move, and all its rules.',
    finish: 'You can castle now. Next: two more special moves, en passant and promotion.',
    steps: [
      { kind: 'info', fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', shapes: [{ from: 'e1', to: 'g1', color: 'orange' }, { from: 'h1', to: 'f1', color: 'orange' }], say: 'Castling is a special move. The king moves two squares toward a rook, and the rook jumps over to the other side of the king.' },
      { kind: 'move', fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', goal: { type: 'castle', side: 'k' }, say: "Castle on the king's side: move the king two squares to the right.", hint: 'Move the king from e1 to g1. The rook follows by itself.', done: 'Castled! Your king is tucked away safely.', wrong: { 'wrong-side': "That's the queen's side. Try the other way." } },
      { kind: 'move', fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', goal: { type: 'castle', side: 'q' }, say: "Now castle on the queen's side: the king goes two squares to the left.", hint: 'Move the king from e1 to c1.', done: "Queen's side castling!", wrong: { 'wrong-side': "That's the king's side. Try the other way." } },
      { kind: 'info', fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', say: 'The rules: the king and that rook must not have moved yet. The squares between them must be empty. And the king may not be in check, pass through check, or land in check.' },
      { kind: 'move', fen: 'r3k2r/8/8/8/2b5/8/8/R3K2R w KQkq - 0 1', shapes: [{ from: 'c4', to: 'f1', color: 'red' }], goal: { type: 'castle' }, say: "Castle! But one side isn't allowed: the bishop guards a square the king would pass through.", hint: 'The bishop attacks f1, so the king cannot cross it. Castle the other way.', done: 'Right. You can never castle through an attacked square.' },
      { kind: 'info', fen: 'r3k2r/8/8/8/8/8/8/R3K2R w kq - 0 1', showMoves: 'e1', say: 'If the king has moved, even once and back again, castling is gone for good. Here the white king has moved, so no castling.' },
      {
        kind: 'quiz',
        fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
        say: 'Can you castle to escape a check?',
        options: [
          { text: 'No', correct: true, why: 'Right. You can never castle while in check.' },
          { text: 'Yes', why: 'No. Castling is not allowed while your king is in check.' },
        ],
      },
    ],
  },
  {
    id: 'special',
    num: 12,
    title: 'Promotion and en passant',
    minutes: 4,
    summary: 'Pawns that become queens, and the "in passing" capture.',
    finish: 'You know every special move in chess! One lesson left: how games end.',
    steps: [
      { kind: 'info', fen: place('Pe7'), marks: ['e8'], say: 'When your pawn reaches the last rank, it must become a queen, rook, bishop or knight. This is called promotion. Most of the time, pick a queen!' },
      { kind: 'move', fen: '4k3/1P6/8/8/8/8/8/4K3 w - - 0 1', goal: { type: 'promote', piece: 'q' }, say: 'Push the pawn to the end and choose a queen.', hint: 'Move the pawn from b7 to b8, then pick the queen.', done: 'A new queen, and it even gives check!', wrong: { underpromote: 'That works, but a queen is the strongest choice here. Try again!' } },
      { kind: 'info', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', marks: ['d5'], shapes: [{ from: 'e5', to: 'd6', color: 'orange' }], say: 'En passant means "in passing". If an enemy pawn jumps two squares and lands right next to your pawn, you may capture it as if it had moved only one square.' },
      { kind: 'move', fen: '4k3/2p5/8/1P6/8/8/8/4K3 b - - 0 1', play: ['c7c5'], goal: { type: 'enPassant' }, say: "Black's pawn just jumped two squares and landed next to yours. Capture it en passant!", hint: 'Move your pawn diagonally to c6. The black pawn on c5 disappears.', done: 'En passant! A rare but sneaky capture.' },
      { kind: 'info', fen: '4k3/8/8/1Pp5/8/8/8/4K3 w - - 0 1', say: 'You can only capture en passant on the very next move. If you wait, the chance is gone.' },
      {
        kind: 'quiz',
        fen: place('Qd1 Qd8 Ke1 ke6'),
        say: 'Can you have two queens at the same time?',
        options: [
          { text: 'Yes', correct: true, why: 'Yes! You can promote as many pawns as you like.' },
          { text: 'No', why: 'You can! Each pawn that reaches the end can become a new queen.' },
        ],
      },
    ],
  },
  {
    id: 'endings',
    num: 13,
    title: 'How games end',
    minutes: 4,
    summary: 'Winning, losing, and the five kinds of draw.',
    finish: 'You finished Learn to Play! You know every rule of chess. Now climb the bot ladder, and I will help you along the way.',
    steps: [
      { kind: 'info', fen: START_FEN, say: 'A game can end three ways: you win, you lose, or it is a draw.' },
      { kind: 'info', fen: 'R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1', say: 'You win by checkmate. Your opponent can also resign, which means giving up. And when you play with a clock, running out of time loses.' },
      { kind: 'info', fen: place('Ke1 ke8'), say: "Running out of time loses, unless your opponent has no way to checkmate you. Then it's a draw." },
      { kind: 'info', fen: place('Ke1 ke8'), say: 'There are five kinds of draw. One: stalemate. Two: not enough pieces left to checkmate. Three: the same position three times. Four: fifty moves each with no capture and no pawn move. Five: both players agree.' },
      {
        kind: 'quiz',
        fen: '8/8/4k3/8/8/3K4/8/8 w - - 0 1',
        say: 'Only the two kings are left. What happens?',
        options: [
          { text: 'It is a draw', correct: true, why: "Right. Kings alone can't checkmate, so the game is drawn at once." },
          { text: 'White wins', why: 'Nobody can checkmate with just a king, so it is a draw.' },
          { text: 'Keep playing', why: 'No need: nobody can ever checkmate, so the game ends as a draw.' },
        ],
      },
      {
        kind: 'quiz',
        fen: '8/8/4k3/8/8/3KN3/8/8 w - - 0 1',
        say: 'King and knight against a lone king. Can White checkmate?',
        options: [
          { text: 'No, it is a draw', correct: true, why: 'Right. One knight is not enough to checkmate.' },
          { text: 'Yes', why: 'A single knight can never force checkmate, so this is a draw.' },
        ],
      },
      {
        kind: 'quiz',
        fen: '8/8/4k3/8/8/R2K4/8/8 w - - 0 1',
        say: 'What about king and rook against a lone king?',
        options: [
          { text: 'White can win', correct: true, why: 'Yes! A rook is enough to checkmate. You will learn how in Stage 1.' },
          { text: 'It is a draw', why: 'Not this time. King and rook can force checkmate.' },
        ],
      },
      {
        kind: 'quiz',
        fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1',
        say: 'Black to move. How does this game end?',
        options: [
          { text: 'White wins by checkmate', why: 'Look again: the black king is not in check.' },
          { text: 'Draw by stalemate', correct: true, why: 'Yes. Black is not in check but has no legal move.' },
        ],
      },
    ],
  },
];

export const lessonById = (id: string) => STAGE0.find((l) => l.id === id);

/** The game against Pip unlocks after this lesson (the king: every game needs one). */
export const STARTER_AFTER = 'king';

/** First game: your king, queen, rooks and bishops against Pip's king, queen and rook. No pawns or knights yet. */
export const STARTER_FEN = 'r2qk3/8/8/8/8/8/8/R1BQKB1R w - - 0 1';
