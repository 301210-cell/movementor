import { Chess } from 'chess.js';
import { scoreMoves } from '../src/engine/engine';
const fens = [new Chess().fen(), 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 2 7'];
let t = performance.now(); let n = 0;
for (let i = 0; i < 1000; i++) { new Chess(fens[2]).moves({ verbose: true }); n++; }
console.log('moves() verbose avg ms', ((performance.now() - t) / n).toFixed(3));
for (const f of fens) { t = performance.now(); scoreMoves(f, 0); const a = performance.now() - t; t = performance.now(); scoreMoves(f, 1); console.log('blind', a.toFixed(0), 'ms; depth1', (performance.now() - t).toFixed(0), 'ms'); }
