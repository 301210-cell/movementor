// Copies the Stockfish engine (lite, single-threaded WASM, about 1.9 MB) into public/engine so the
// app can start it as a Web Worker. Runs after every `npm install`.
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = new URL('../node_modules/stockfish/bin/', import.meta.url);
const to = new URL('../public/engine/', import.meta.url);
mkdirSync(fileURLToPath(to), { recursive: true });
for (const name of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  copyFileSync(fileURLToPath(new URL(name, from)), fileURLToPath(new URL(name, to)));
  console.log(`copied ${name}`);
}
