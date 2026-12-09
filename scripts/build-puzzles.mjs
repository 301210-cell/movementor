// Builds MoveMentor's puzzle set from the Lichess puzzle database (CC0, database.lichess.org).
// Not part of the app: run once on a computer, in three steps.
//
//   node scripts/build-puzzles.mjs select <lichess_db_puzzle.csv.zst> <candidates.json>
//   node scripts/build-puzzles.mjs verify <candidates.json> <verified.json>
//   node scripts/build-puzzles.mjs shard  <verified.json>
//
// select: reads the compressed CSV as plain text (nothing in it is ever run), keeps only rows that
//         pass strict format checks, are well rated (low RD), well liked and widely played, and
//         picks a spread across rating bands and themes.
// verify: replays every puzzle with chess.js (all moves legal) and has Stockfish 19 confirm each of
//         the solver's moves: it must be the engine's choice, as good as it, or checkmate.
// shard:  writes public/puzzles/r0400.json ... (one file per 100 rating points) and index.json.
import { createReadStream, readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createZstdDecompress } from 'node:zlib';
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Chess, validateFen } from 'chess.js';

const [, , mode, input, output] = process.argv;

// ---------------------------------------------------------------- selection settings

export const MIN_RATING = 400;
export const MAX_RATING = 2100;
const BAND = 100;
const PER_BAND = 2950; // 17 bands: about 50,000 puzzles
const OVERPICK = 1.12; // extra candidates, as some fail the engine check
const MAX_PLIES = 10; // the opponent's move plus up to 4.5 moves: long lines are not beginner puzzles
const MIN_PLAYS = 300;
const MAX_RD = 80;
const MIN_POPULARITY = 85;
// Easy puzzles are rarer and played less, so below 700 the bar is lower (still well rated and liked).
const EASY_BELOW = 700;
const EASY = { plays: 100, rd: 110, popularity: 70 };
// "Defend to equalise" puzzles confuse beginners; the rest are kept.
const SKIP_THEMES = new Set(['equality']);

// The theme a puzzle is filed under for spreading the picks: the most specific one wins.
const MOTIFS = [
  'smotheredMate', 'backRankMate', 'anastasiaMate', 'arabianMate', 'bodenMate', 'hookMate', 'dovetailMate', 'doubleBishopMate',
  'enPassant', 'castling', 'underPromotion', 'promotion',
  'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'hangingPiece', 'trappedPiece', 'deflection', 'attraction',
  'capturingDefender', 'interference', 'clearance', 'intermezzo', 'xRayAttack', 'quietMove', 'zugzwang', 'defensiveMove',
  'attackingF2F7', 'sacrifice', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'advancedPawn', 'exposedKing', 'kingsideAttack',
  'queensideAttack', 'rookEndgame', 'pawnEndgame', 'queenEndgame', 'bishopEndgame', 'knightEndgame', 'endgame', 'crushing', 'advantage',
];

const ID_RE = /^[A-Za-z0-9]{5}$/;
const MOVES_RE = /^[a-h][1-8][a-h][1-8][qrbn]?( [a-h][1-8][a-h][1-8][qrbn]?)*$/;
const THEMES_RE = /^[A-Za-z0-9]+( [A-Za-z0-9]+)*$/;
const INT_RE = /^-?\d{1,7}$/;

const bandOf = (r) => Math.min(MAX_RATING - BAND, Math.max(MIN_RATING, Math.floor(r / BAND) * BAND));
const quality = (p) => p.pop + 10 * Math.log10(p.plays) - p.rd / 4;

async function select(src, dest) {
  const cells = new Map(); // band|motif -> best rows (kept short)
  const KEEP = Math.ceil((PER_BAND * OVERPICK) / 6); // generous per cell; the round-robin picks below
  let rows = 0;
  let passed = 0;
  let bad = 0;
  const rl = createInterface({ input: createReadStream(src).pipe(createZstdDecompress()), crlfDelay: Infinity });
  for await (const line of rl) {
    rows++;
    if (rows === 1) {
      if (!line.startsWith('PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes')) throw new Error(`unexpected header: ${line.slice(0, 120)}`);
      continue;
    }
    const f = line.split(',');
    // 10 columns, or 11 since Lichess added DailyDate (not used here).
    if ((f.length !== 10 && f.length !== 11) || !ID_RE.test(f[0]) || !MOVES_RE.test(f[2]) || !INT_RE.test(f[3]) || !INT_RE.test(f[4]) || !INT_RE.test(f[5]) || !INT_RE.test(f[6]) || !THEMES_RE.test(f[7])) {
      bad++;
      continue;
    }
    const rating = +f[3];
    const rd = +f[4];
    const pop = +f[5];
    const plays = +f[6];
    const moves = f[2].split(' ');
    const easy = rating < EASY_BELOW;
    if (rating < MIN_RATING - 20 || rating >= MAX_RATING + 50) continue;
    if (rd > (easy ? EASY.rd : MAX_RD) || pop < (easy ? EASY.popularity : MIN_POPULARITY) || plays < (easy ? EASY.plays : MIN_PLAYS)) continue;
    if (moves.length < 2 || moves.length > MAX_PLIES) continue;
    const themes = f[7].split(' ');
    if (themes.some((t) => SKIP_THEMES.has(t))) continue;
    passed++;
    const p = { id: f[0], fen: f[1], moves: f[2], rating, rd, pop, plays, themes: f[7] };
    const motif = MOTIFS.find((m) => themes.includes(m)) ?? 'other';
    const key = `${bandOf(rating)}|${motif}`;
    let cell = cells.get(key);
    if (!cell) cells.set(key, (cell = []));
    cell.push(p);
    if (cell.length > KEEP * 2) {
      cell.sort((a, b) => quality(b) - quality(a));
      cell.length = KEEP;
    }
    if (rows % 500000 === 0) console.log(`${rows.toLocaleString()} rows read, ${passed.toLocaleString()} pass the filters`);
  }
  // Round-robin over each band's motifs, best first, until the band has its share.
  const picked = [];
  for (let band = MIN_RATING; band < MAX_RATING; band += BAND) {
    const lists = [...cells.entries()]
      .filter(([k]) => +k.split('|')[0] === band)
      .map(([, v]) => v.sort((a, b) => quality(b) - quality(a)));
    const want = Math.round(PER_BAND * OVERPICK);
    const got = [];
    for (let i = 0; got.length < want && lists.some((l) => l.length > i); i++) {
      for (const l of lists) if (l[i] && got.length < want) got.push(l[i]);
    }
    // Full format check on the picks: a FEN chess.js accepts.
    for (const p of got) if (validateFen(p.fen).ok) picked.push(p);
    console.log(`band ${band}: ${got.length} picked from ${lists.reduce((s, l) => s + l.length, 0)} kept`);
  }
  writeFileSync(dest, JSON.stringify(picked));
  console.log(`rows ${rows.toLocaleString()}, malformed ${bad}, passed filters ${passed.toLocaleString()}, picked ${picked.length}`);
}

// ---------------------------------------------------------------- engine check

const DEPTH = 13;
const MOVETIME = 1500;
/** The solver's move may trail the engine's choice by this much (centipawns) and still count. */
const TOLERANCE = 60;

/** One Stockfish process for this worker. */
async function makeEngine() {
  const { default: createEngine } = await import('stockfish');
  let resolveLine = null;
  let info = null;
  const eng = createEngine('lite-single', (raw) => {
    const line = String(raw);
    if (line.startsWith('info') && line.includes(' score ') && !line.includes(' multipv 2')) {
      const cp = line.match(/ score cp (-?\d+)/);
      const mate = line.match(/ score mate (-?\d+)/);
      const depth = +(line.match(/ depth (\d+)/)?.[1] ?? 0);
      if (!line.includes('lowerbound') && !line.includes('upperbound')) info = { cp: cp ? +cp[1] : null, mate: mate ? +mate[1] : null, depth };
    } else if (line.startsWith('bestmove')) {
      const r = resolveLine;
      resolveLine = null;
      r?.({ best: line.split(' ')[1], ...(info ?? { cp: 0, mate: null, depth: 0 }) });
    } else if (line === 'readyok') {
      const r = resolveLine;
      resolveLine = null;
      r?.(null);
    }
  });
  const ask = (cmds) =>
    new Promise((res) => {
      resolveLine = res;
      info = null;
      for (const c of cmds) eng.processCommand(c);
    });
  await ask(['uci', 'isready']);
  return {
    analyse: (fen) => ask([`position fen ${fen}`, `go depth ${DEPTH} movetime ${MOVETIME}`]),
    quit: () => eng.terminate?.(),
  };
}

/** Score from the side to move's view, mate as ±(100000 - distance). */
const value = (l) => (l.mate !== null ? (l.mate > 0 ? 100000 - l.mate : l.mate === 0 ? -100000 : -100000 - l.mate) : l.cp);

async function checkPuzzle(eng, p) {
  const chess = new Chess(p.fen);
  const moves = p.moves.split(' ');
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const fenBefore = chess.fen();
    let mv;
    try {
      mv = chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    } catch {
      return `illegal move ${m} at ply ${i}`;
    }
    if (i % 2 === 0) continue; // the opponent's moves only need to be legal
    if (chess.isCheckmate()) continue;
    const best = await eng.analyse(fenBefore);
    if (best.best === mv.lan) continue;
    const after = await eng.analyse(chess.fen());
    const bestV = value(best);
    const solV = -value(after);
    // Both mates. After the engine's own move the mate is one move shorter (N-1), so allowing N
    // lets the solution take at most one move longer than the engine's mate.
    if (bestV > 90000 && solV > 90000 && 100000 - solV <= 100000 - bestV) continue;
    if (bestV < 90000 && solV >= bestV - TOLERANCE) continue;
    return `ply ${i}: ${mv.lan} scores ${solV}, engine's ${best.best} scores ${bestV}`;
  }
  // The finished line must leave the solver clearly better (or have mated).
  if (!chess.isCheckmate()) {
    const end = await eng.analyse(chess.fen());
    const v = -value(end);
    if (v < 150) return `final position only ${v}`;
  }
  return null;
}

async function worker() {
  const eng = await makeEngine();
  process.on('message', async (msg) => {
    if (msg === 'done') {
      eng.quit();
      process.exit(0);
    }
    const why = await checkPuzzle(eng, msg).catch((e) => `error ${e.message}`);
    process.send({ id: msg.id, why });
  });
  process.send('ready');
}

async function verify(src, dest) {
  const all = JSON.parse(readFileSync(src, 'utf8'));
  const n = Math.max(1, cpus().length - 1);
  const queue = [...all];
  const ok = new Set();
  const rejected = [];
  let done = 0;
  const started = Date.now();
  await Promise.all(
    Array.from({ length: n }, () =>
      new Promise((resolve) => {
        const child = fork(fileURLToPath(import.meta.url), ['worker']);
        const next = () => {
          const p = queue.shift();
          if (p) child.send(p);
          else {
            child.send('done');
            resolve();
          }
        };
        child.on('message', (m) => {
          if (m !== 'ready') {
            done++;
            if (m.why) rejected.push(`${m.id}: ${m.why}`);
            else ok.add(m.id);
            if (done % 1000 === 0) {
              const rate = done / ((Date.now() - started) / 1000);
              console.log(`${done}/${all.length} checked, ${rejected.length} rejected, ~${Math.round((all.length - done) / rate / 60)} min left`);
            }
          }
          next();
        });
      }),
    ),
  );
  const kept = all.filter((p) => ok.has(p.id));
  writeFileSync(dest, JSON.stringify(kept));
  writeFileSync(dest.replace(/\.json$/, '-rejected.txt'), rejected.join('\n'));
  console.log(`verified ${kept.length} of ${all.length}; ${rejected.length} rejected`);
}

// ---------------------------------------------------------------- shards for the app

function shard(src) {
  const all = JSON.parse(readFileSync(src, 'utf8'));
  const dir = fileURLToPath(new URL('../public/puzzles/', import.meta.url));
  mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(dir)) if (f.endsWith('.json')) unlinkSync(dir + f);
  const themeList = [...new Set(all.flatMap((p) => p.themes.split(' ')))].sort();
  const themeIndex = new Map(themeList.map((t, i) => [t, i]));
  const bands = {};
  const themeCounts = {};
  for (let band = MIN_RATING; band < MAX_RATING; band += BAND) {
    const inBand = all
      .filter((p) => bandOf(p.rating) === band)
      .sort((a, b) => quality(b) - quality(a))
      .slice(0, PER_BAND)
      .sort((a, b) => a.rating - b.rating);
    // [id, fen, moves, rating, theme indexes]
    const rows = inBand.map((p) => [p.id, p.fen, p.moves, p.rating, p.themes.split(' ').map((t) => themeIndex.get(t))]);
    const name = `r${String(band).padStart(4, '0')}.json`;
    writeFileSync(dir + name, JSON.stringify(rows));
    bands[band] = rows.length;
    for (const p of inBand) for (const t of p.themes.split(' ')) themeCounts[t] = (themeCounts[t] ?? 0) + 1;
  }
  const index = { source: 'Lichess puzzle database (CC0), database.lichess.org', built: new Date().toISOString().slice(0, 10), band: BAND, bands, themes: themeList, themeCounts };
  writeFileSync(dir + 'index.json', JSON.stringify(index));
  console.log(`wrote ${Object.values(bands).reduce((a, b) => a + b, 0)} puzzles in ${Object.keys(bands).length} files`);
}

if (mode === 'worker') worker();
else if (mode === 'select') await select(input, output);
else if (mode === 'verify') await verify(input, output);
else if (mode === 'shard') shard(input);
else console.log('usage: build-puzzles.mjs select|verify|shard ...');
