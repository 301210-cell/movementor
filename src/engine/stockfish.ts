// Stockfish 19 (lite, single-threaded WASM) driven over UCI. Used by the coach for Blunder Guard
// and hints, and later by Game Review. In the app it runs in its own Web Worker, so the board
// never freezes. If the engine cannot start, MoveMentor's own small engine answers instead.
import { Chess } from 'chess.js';
import { MATE, scoreMoves } from './engine';

export interface EngineLine {
  /** Best move in UCI form (e2e4, e7e8q). Empty when the side to move has no legal move. */
  best: string;
  /** Score for the side to move in centipawns, or null when a forced mate was found. */
  cp: number | null;
  /** Moves until mate for the side to move: positive = it mates, negative = it gets mated. */
  mate: number | null;
  depth: number;
  pv: string[];
  /** 'stockfish', or 'local' when the fallback engine answered. */
  source: 'stockfish' | 'local';
  /** The second-best move (only when asked for with multipv 2). Used by Game Review for "Great" moves. */
  second?: { best: string; cp: number | null; mate: number | null };
}

export interface AnalyseOptions {
  /** 2 = also find the second-best move. */
  multipv?: number;
  /** Abort to drop the job (Game Review cancels its queue when you leave the page). */
  signal?: AbortSignal;
}

/** How UCI text goes to and from an engine (a browser Worker, or Node in tests). */
export interface Transport {
  send(cmd: string): void;
  listen(onLine: (line: string) => void, onError: (err: Error) => void): void;
  terminate(): void;
}

interface Job {
  fen: string;
  depth: number;
  movetime: number;
  multipv: number;
  signal?: AbortSignal;
  resolve: (line: EngineLine) => void;
  reject: (err: Error) => void;
}

interface Info {
  cp: number | null;
  mate: number | null;
  depth: number;
  pv: string[];
}

const emptyInfo = (): Info => ({ cp: 0, mate: null, depth: 0, pv: [] });

export const abortError = () => Object.assign(new Error('analysis cancelled'), { name: 'AbortError' });

export class Stockfish {
  private queue: Job[] = [];
  private current: Job | null = null;
  private info: Info = emptyInfo();
  private info2: Info | null = null;
  private multipv = 1;
  private broken = false;
  private watchdog: ReturnType<typeof setTimeout> | undefined;
  private readonly ready: Promise<void>;

  constructor(private readonly transport: Transport) {
    let markReady!: () => void;
    this.ready = new Promise((r) => (markReady = r));
    transport.listen(
      (line) => {
        if (line === 'readyok') markReady();
        else this.onLine(line);
      },
      () => this.fail(),
    );
    transport.send('uci');
    transport.send('setoption name Hash value 16');
    transport.send('isready');
    // A healthy engine answers in well under a second; give slow phones plenty of time.
    const startTimer = setTimeout(() => this.fail(), 15000);
    void this.ready.then(() => clearTimeout(startTimer));
  }

  /** True once the engine has failed and the local fallback is answering. */
  get usingFallback() {
    return this.broken;
  }

  /** Best line for the side to move. Searches to `depth` or for `movetime` ms, whichever ends first. */
  analyse(fen: string, depth = 12, movetime = 1500, opts: AnalyseOptions = {}): Promise<EngineLine> {
    const { multipv = 1, signal } = opts;
    if (signal?.aborted) return Promise.reject(abortError());
    const terminal = terminalLine(fen);
    if (terminal) return Promise.resolve(terminal);
    if (this.broken) return Promise.resolve(localLine(fen, multipv));
    return new Promise((resolve, reject) => {
      const job: Job = { fen, depth, movetime, multipv, signal, resolve, reject };
      this.queue.push(job);
      signal?.addEventListener(
        'abort',
        () => {
          const i = this.queue.indexOf(job);
          if (i >= 0) {
            this.queue.splice(i, 1);
            reject(abortError());
          } else if (this.current === job) this.transport.send('stop'); // ends early; the result is dropped
        },
        { once: true },
      );
      void this.ready.then(() => this.next());
    });
  }

  terminate() {
    this.transport.terminate();
  }

  private next() {
    if (this.current || this.broken) return;
    const job = this.queue.shift();
    if (!job) return;
    this.current = job;
    this.info = emptyInfo();
    this.info2 = null;
    if (job.multipv !== this.multipv) {
      this.multipv = job.multipv;
      this.transport.send(`setoption name MultiPV value ${job.multipv}`);
    }
    // Start the watchdog before "go": some builds answer synchronously, and a timer set after the
    // answer would never be cleared and would later kill a healthy engine.
    this.watchdog = setTimeout(() => this.fail(), job.movetime + 8000);
    this.transport.send(`position fen ${job.fen}`);
    this.transport.send(`go depth ${job.depth} movetime ${job.movetime}`);
  }

  private onLine(line: string) {
    if (!this.current) return;
    if (line.startsWith('info ') && line.includes(' pv ')) {
      const multipv = Number(/\bmultipv (\d+)/.exec(line)?.[1] ?? 1);
      if (multipv > 2) return;
      if (/\b(lowerbound|upperbound)\b/.test(line)) return;
      const depth = Number(/\bdepth (\d+)/.exec(line)?.[1] ?? 0);
      const cp = /\bscore cp (-?\d+)/.exec(line);
      const mate = /\bscore mate (-?\d+)/.exec(line);
      const pv = line.slice(line.indexOf(' pv ') + 4).trim().split(/\s+/);
      const info: Info = { depth, cp: cp ? Number(cp[1]) : null, mate: mate ? Number(mate[1]) : null, pv };
      if (!cp && !mate) info.cp = 0;
      if (multipv === 1) this.info = info;
      else this.info2 = info;
    } else if (line.startsWith('bestmove')) {
      clearTimeout(this.watchdog);
      const best = line.split(/\s+/)[1] ?? '';
      const job = this.current;
      this.current = null;
      if (job.signal?.aborted) job.reject(abortError());
      else {
        const result: EngineLine = { best: best === '(none)' ? '' : best, ...this.info, source: 'stockfish' };
        const two = this.info2;
        if (job.multipv > 1 && two?.pv[0] && two.pv[0] !== result.best) result.second = { best: two.pv[0], cp: two.cp, mate: two.mate };
        job.resolve(result);
      }
      this.next();
    }
  }

  private fail() {
    if (this.broken) return;
    this.broken = true;
    clearTimeout(this.watchdog);
    try {
      this.transport.terminate();
    } catch {
      /* already gone */
    }
    const pending = [...(this.current ? [this.current] : []), ...this.queue];
    this.current = null;
    this.queue = [];
    for (const job of pending) {
      if (job.signal?.aborted) job.reject(abortError());
      else job.resolve(localLine(job.fen, job.multipv));
    }
  }
}

/** Checkmate or stalemate needs no search. */
function terminalLine(fen: string): EngineLine | null {
  const chess = new Chess(fen);
  if (chess.moves().length > 0) return null;
  return chess.inCheck()
    ? { best: '', cp: null, mate: 0, depth: 0, pv: [], source: 'local' }
    : { best: '', cp: 0, mate: null, depth: 0, pv: [], source: 'local' };
}

/** Answer from MoveMentor's own engine (weaker, but always available). */
export function localLine(fen: string, multipv = 1): EngineLine {
  const terminal = terminalLine(fen);
  if (terminal) return terminal;
  const scored = scoreMoves(fen, 2).sort((a, b) => b.score - a.score);
  const score = (s: number) => {
    const mateFound = Math.abs(s) >= MATE - 100;
    return { cp: mateFound ? null : s, mate: mateFound ? (s > 0 ? 1 : -1) : null };
  };
  const top = scored[0];
  const line: EngineLine = { best: top.move.lan, ...score(top.score), depth: 2, pv: [top.move.lan], source: 'local' };
  if (multipv > 1 && scored[1]) line.second = { best: scored[1].move.lan, ...score(scored[1].score) };
  return line;
}

/** Browser transport: the engine file runs as a classic Web Worker. */
export function workerTransport(url: string): Transport {
  const worker = new Worker(url);
  return {
    send: (cmd) => worker.postMessage(cmd),
    listen: (onLine, onError) => {
      worker.onmessage = (e: MessageEvent) => onLine(String(e.data));
      worker.onerror = () => onError(new Error('engine worker failed'));
    },
    terminate: () => worker.terminate(),
  };
}

let shared: Stockfish | null = null;

/** The app's single engine, started on first use. */
export function engine(): Stockfish {
  if (!shared) {
    let transport: Transport;
    try {
      transport = workerTransport(new URL('engine/stockfish-19-lite-single.js', document.baseURI).href);
    } catch {
      transport = { send: () => {}, listen: (_l, onError) => setTimeout(() => onError(new Error('no workers')), 0), terminate: () => {} };
    }
    shared = new Stockfish(transport);
  }
  return shared;
}
