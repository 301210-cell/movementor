// Fast 0x88 board for the bot engine's search. chess.js stays the referee for every move that is
// actually played; this board only scores positions quickly. Verified with perft in tests/engine.test.ts.

// Piece codes: type | color. Types P1 N2 B3 R4 Q5 K6. White = 0, black = 8.
export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
export const WHITE = 0, BLACK = 8;
const FLAG_DOUBLE = 1, FLAG_EP = 2, FLAG_CASTLE = 4;

const KNIGHT = [33, 31, 18, 14, -33, -31, -18, -14];
const KING = [1, -1, 16, -16, 17, 15, -17, -15];
const DIAG = [17, 15, -17, -15];
const ORTHO = [16, -16, 1, -1];

const CASTLE_MASK = new Uint8Array(128).fill(15);
CASTLE_MASK[4] = 15 & ~3; // e1: white loses both
CASTLE_MASK[7] = 15 & ~1; // h1
CASTLE_MASK[0] = 15 & ~2; // a1
CASTLE_MASK[116] = 15 & ~12; // e8
CASTLE_MASK[119] = 15 & ~4; // h8
CASTLE_MASK[112] = 15 & ~8; // a8

export const moveFrom = (m: number) => m & 127;
export const moveTo = (m: number) => (m >> 7) & 127;
export const movePromo = (m: number) => (m >> 14) & 7;
const moveFlag = (m: number) => (m >> 17) & 7;
const pack = (from: number, to: number, promo = 0, flag = 0) => from | (to << 7) | (promo << 14) | (flag << 17);

export function sqName(sq: number): string {
  return 'abcdefgh'[sq & 7] + String((sq >> 4) + 1);
}

export function toUci(m: number): string {
  const p = movePromo(m);
  return sqName(moveFrom(m)) + sqName(moveTo(m)) + (p ? ' nbrq'[p - 1] : '');
}

const MAX_PLY = 512;

export class FastBoard {
  b = new Int8Array(128);
  side = WHITE; // WHITE or BLACK
  castle = 0; // 1 K, 2 Q, 4 k, 8 q
  ep = -1;
  half = 0;
  kings = [0, 0]; // [white, black]
  private ply = 0;
  private uCap = new Int8Array(MAX_PLY);
  private uCastle = new Uint8Array(MAX_PLY);
  private uEp = new Int16Array(MAX_PLY);
  private uHalf = new Int16Array(MAX_PLY);
  private uMove = new Int32Array(MAX_PLY);

  constructor(fen: string) {
    const [placement, turn, castling, ep, half] = fen.split(' ');
    const rows = placement.split('/');
    const map: Record<string, number> = { p: P, n: N, b: B, r: R, q: Q, k: K };
    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (/\d/.test(ch)) f += Number(ch);
        else {
          const sq = (7 - r) * 16 + f;
          const lower = ch.toLowerCase();
          const color = ch === lower ? BLACK : WHITE;
          this.b[sq] = map[lower] | color;
          if (lower === 'k') this.kings[color ? 1 : 0] = sq;
          f++;
        }
      }
    }
    this.side = turn === 'b' ? BLACK : WHITE;
    this.castle =
      (castling.includes('K') ? 1 : 0) | (castling.includes('Q') ? 2 : 0) | (castling.includes('k') ? 4 : 0) | (castling.includes('q') ? 8 : 0);
    this.ep = ep && ep !== '-' ? (Number(ep[1]) - 1) * 16 + (ep.charCodeAt(0) - 97) : -1;
    this.half = Number(half ?? 0) || 0;
  }

  /** Is `sq` attacked by `by` (WHITE or BLACK)? */
  attacked(sq: number, by: number): boolean {
    const b = this.b;
    if (by === WHITE) {
      if (!((sq - 15) & 0x88) && b[sq - 15] === (P | WHITE)) return true;
      if (!((sq - 17) & 0x88) && b[sq - 17] === (P | WHITE)) return true;
    } else {
      if (!((sq + 15) & 0x88) && b[sq + 15] === (P | BLACK)) return true;
      if (!((sq + 17) & 0x88) && b[sq + 17] === (P | BLACK)) return true;
    }
    for (const o of KNIGHT) {
      const t = sq + o;
      if (!(t & 0x88) && b[t] === (N | by)) return true;
    }
    for (const o of KING) {
      const t = sq + o;
      if (!(t & 0x88) && b[t] === (K | by)) return true;
    }
    for (const o of DIAG) {
      for (let t = sq + o; !(t & 0x88); t += o) {
        const p = b[t];
        if (p) {
          if (p === (B | by) || p === (Q | by)) return true;
          break;
        }
      }
    }
    for (const o of ORTHO) {
      for (let t = sq + o; !(t & 0x88); t += o) {
        const p = b[t];
        if (p) {
          if (p === (R | by) || p === (Q | by)) return true;
          break;
        }
      }
    }
    return false;
  }

  inCheck(): boolean {
    return this.attacked(this.kings[this.side ? 1 : 0], this.side ^ BLACK);
  }

  /** Pseudo-legal moves (castling already checked for attacked squares). */
  private pseudo(capturesOnly: boolean, out: number[]): void {
    const b = this.b, us = this.side, them = us ^ BLACK;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = b[sq];
      if (!p || (p & 8) !== us) continue;
      const type = p & 7;
      if (type === P) {
        const fwd = us === WHITE ? 16 : -16;
        const startRank = us === WHITE ? 1 : 6;
        const promoRank = us === WHITE ? 7 : 0;
        const one = sq + fwd;
        if (!capturesOnly || (one >> 4) === promoRank) {
          if (!(one & 0x88) && !b[one]) {
            if ((one >> 4) === promoRank) for (const pr of [Q, R, B, N]) out.push(pack(sq, one, pr));
            else {
              out.push(pack(sq, one));
              const two = one + fwd;
              if (!capturesOnly && (sq >> 4) === startRank && !b[two]) out.push(pack(sq, two, 0, FLAG_DOUBLE));
            }
          }
        }
        for (const d of [fwd + 1, fwd - 1]) {
          const t = sq + d;
          if (t & 0x88) continue;
          if (b[t] && (b[t] & 8) === them) {
            if ((t >> 4) === promoRank) for (const pr of [Q, R, B, N]) out.push(pack(sq, t, pr));
            else out.push(pack(sq, t));
          } else if (t === this.ep) out.push(pack(sq, t, 0, FLAG_EP));
        }
      } else if (type === N || type === K) {
        for (const o of type === N ? KNIGHT : KING) {
          const t = sq + o;
          if (t & 0x88) continue;
          const q = b[t];
          if (q ? (q & 8) === them : !capturesOnly) out.push(pack(sq, t));
        }
        if (type === K && !capturesOnly) this.castling(sq, out);
      } else {
        const dirs = type === B ? DIAG : type === R ? ORTHO : KING;
        for (const o of dirs) {
          for (let t = sq + o; !(t & 0x88); t += o) {
            const q = b[t];
            if (!q) {
              if (!capturesOnly) out.push(pack(sq, t));
            } else {
              if ((q & 8) === them) out.push(pack(sq, t));
              break;
            }
          }
        }
      }
    }
  }

  private castling(ksq: number, out: number[]): void {
    const b = this.b, us = this.side, them = us ^ BLACK;
    const home = us === WHITE ? 4 : 116;
    if (ksq !== home) return;
    const kRight = us === WHITE ? 1 : 4, qRight = us === WHITE ? 2 : 8;
    if (this.castle & kRight && !b[home + 1] && !b[home + 2] && b[home + 3] === (R | us) &&
      !this.attacked(home, them) && !this.attacked(home + 1, them) && !this.attacked(home + 2, them))
      out.push(pack(home, home + 2, 0, FLAG_CASTLE));
    if (this.castle & qRight && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === (R | us) &&
      !this.attacked(home, them) && !this.attacked(home - 1, them) && !this.attacked(home - 2, them))
      out.push(pack(home, home - 2, 0, FLAG_CASTLE));
  }

  make(m: number): void {
    const b = this.b;
    const from = moveFrom(m), to = moveTo(m), promo = movePromo(m), flag = moveFlag(m);
    const piece = b[from], us = this.side;
    const i = this.ply++;
    this.uMove[i] = m;
    this.uCastle[i] = this.castle;
    this.uEp[i] = this.ep;
    this.uHalf[i] = this.half;
    let captured = b[to];
    if (flag & FLAG_EP) {
      const capSq = to + (us === WHITE ? -16 : 16);
      captured = b[capSq];
      b[capSq] = 0;
    }
    this.uCap[i] = captured;
    b[to] = promo ? promo | us : piece;
    b[from] = 0;
    if (flag & FLAG_CASTLE) {
      if (to > from) { b[from + 1] = b[from + 3]; b[from + 3] = 0; }
      else { b[from - 1] = b[from - 4]; b[from - 4] = 0; }
    }
    if ((piece & 7) === K) this.kings[us ? 1 : 0] = to;
    this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
    this.ep = flag & FLAG_DOUBLE ? (from + to) >> 1 : -1;
    this.half = (piece & 7) === P || captured ? 0 : this.half + 1;
    this.side ^= BLACK;
  }

  unmake(): void {
    const b = this.b;
    const i = --this.ply;
    const m = this.uMove[i];
    const from = moveFrom(m), to = moveTo(m), promo = movePromo(m), flag = moveFlag(m);
    this.side ^= BLACK;
    const us = this.side;
    const moved = b[to];
    b[from] = promo ? P | us : moved;
    if (flag & FLAG_EP) {
      b[to] = 0;
      b[to + (us === WHITE ? -16 : 16)] = this.uCap[i];
    } else b[to] = this.uCap[i];
    if (flag & FLAG_CASTLE) {
      if (to > from) { b[from + 3] = b[from + 1]; b[from + 1] = 0; }
      else { b[from - 4] = b[from - 1]; b[from - 1] = 0; }
    }
    if ((b[from] & 7) === K) this.kings[us ? 1 : 0] = from;
    this.castle = this.uCastle[i];
    this.ep = this.uEp[i];
    this.half = this.uHalf[i];
  }

  /** Legal moves. */
  moves(capturesOnly = false): number[] {
    const pseudo: number[] = [];
    this.pseudo(capturesOnly, pseudo);
    const legal: number[] = [];
    const us = this.side;
    for (const m of pseudo) {
      this.make(m);
      if (!this.attacked(this.kings[us ? 1 : 0], us ^ BLACK)) legal.push(m);
      this.unmake();
    }
    return legal;
  }

  captured(m: number): number {
    return moveFlag(m) & FLAG_EP ? P : this.b[moveTo(m)] & 7;
  }

  insufficient(): boolean {
    let minors = 0, bishopsLight = 0, bishopsDark = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const t = this.b[sq] & 7;
      if (!t || t === K) continue;
      if (t === P || t === R || t === Q) return false;
      minors++;
      if (t === B) { if (((sq >> 4) + (sq & 7)) % 2) bishopsLight++; else bishopsDark++; }
    }
    if (minors <= 1) return true;
    return minors === bishopsLight + bishopsDark && (bishopsLight === 0 || bishopsDark === 0);
  }
}

export function perft(board: FastBoard, depth: number): number {
  if (depth === 0) return 1;
  const ms = board.moves();
  if (depth === 1) return ms.length;
  let n = 0;
  for (const m of ms) {
    board.make(m);
    n += perft(board, depth - 1);
    board.unmake();
  }
  return n;
}
