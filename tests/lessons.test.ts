// Every lesson position, answer and scripted move is checked against the rules here.
import { describe, expect, it } from 'vitest';
import { Chess, SQUARES } from 'chess.js';
import { STAGE0, STARTER_AFTER, STARTER_FEN } from '../src/lessons/stage0';
import { checkGoal, lessonChess, place, solveStars, starPiece, starTargets } from '../src/lessons/logic';
import type { Step } from '../src/lessons/types';

const isSquare = (s: string) => (SQUARES as string[]).includes(s);

/** Lesson positions may leave kings out; when both kings are there, the position must be fully legal. */
function checkPosition(fen: string, where: string) {
  const chess = lessonChess(fen);
  const kings = chess.board().flat().filter((p) => p?.type === 'k');
  const w = kings.filter((k) => k!.color === 'w').length;
  const b = kings.filter((k) => k!.color === 'b').length;
  expect(w, `${where}: white kings`).toBeLessThanOrEqual(1);
  expect(b, `${where}: black kings`).toBeLessThanOrEqual(1);
  if (w === 1 && b === 1) {
    expect(() => new Chess(fen), `${where}: illegal position ${fen}`).not.toThrow();
    // The side NOT to move may never be in check.
    const flipped = fen.split(' ');
    flipped[1] = flipped[1] === 'w' ? 'b' : 'w';
    flipped[3] = '-';
    expect(new Chess(flipped.join(' ')).inCheck(), `${where}: side not to move is in check`).toBe(false);
  }
  // No pawns on the first or last rank.
  for (const p of chess.board().flat()) {
    if (p?.type === 'p') expect(['1', '8'], `${where}: pawn on ${p.square}`).not.toContain(p.square[1]);
  }
}

/** The position the user acts on, after any scripted moves. */
function taskPosition(step: Step) {
  const chess = lessonChess(step.fen);
  for (const uci of step.play ?? []) {
    expect(() => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }), `scripted ${uci}`).not.toThrow();
  }
  return chess;
}

describe('Stage 0 lessons', () => {
  it('has 13 lessons in order with unique ids', () => {
    expect(STAGE0).toHaveLength(13);
    expect(new Set(STAGE0.map((l) => l.id)).size).toBe(13);
    STAGE0.forEach((l, i) => expect(l.num).toBe(i + 1));
    expect(STAGE0.some((l) => l.id === STARTER_AFTER)).toBe(true);
  });

  for (const lesson of STAGE0) {
    describe(`${lesson.num}. ${lesson.title}`, () => {
      lesson.steps.forEach((step, i) => {
        const where = `${lesson.id} step ${i + 1}`;
        it(`step ${i + 1} (${step.kind}) is correct`, () => {
          checkPosition(step.fen, where);
          expect(step.say.length, `${where}: empty text`).toBeGreaterThan(5);
          for (const sq of step.marks ?? []) expect(isSquare(sq), `${where}: mark ${sq}`).toBe(true);
          for (const sh of step.shapes ?? []) {
            expect(isSquare(sh.from)).toBe(true);
            if (sh.to) expect(isSquare(sh.to)).toBe(true);
          }
          if (step.showMoves) {
            const c = lessonChess(step.fen);
            expect(c.get(step.showMoves as never), `${where}: no piece on ${step.showMoves}`).toBeTruthy();
          }
          const chess = taskPosition(step);

          switch (step.kind) {
            case 'square':
              expect(isSquare(step.answer)).toBe(true);
              break;
            case 'quiz':
              expect(step.options.filter((o) => o.correct), `${where}: one correct answer`).toHaveLength(1);
              break;
            case 'stars': {
              expect(chess.turn()).toBe('w');
              for (const s of step.stars) {
                expect(isSquare(s)).toBe(true);
                expect(chess.get(s as never), `${where}: star on an occupied square`).toBeFalsy();
              }
              expect(starTargets(step.fen, step.stars, step.onlyStars).length).toBeGreaterThan(0);
              expect(starPiece(step.fen)).toBeTruthy();
              expect(solveStars(step.fen, step.stars, step.onlyStars), `${where}: par`).toBe(step.par);
              break;
            }
            case 'move': {
              const legal = chess.moves({ verbose: true });
              expect(legal.length, `${where}: no legal moves`).toBeGreaterThan(0);
              const fenNow = chess.fen();
              const results = legal.flatMap((m) => {
                const promos = m.promotion ? ['q', 'r', 'b', 'n'] : [undefined];
                return promos.map((pr) => {
                  const before = lessonChess(fenNow);
                  const after = lessonChess(fenNow);
                  const played = after.move({ from: m.from, to: m.to, promotion: pr });
                  return { uci: played.lan, res: checkGoal(step.goal, before, played, after) };
                });
              });
              expect(results.some((r) => r.res.ok), `${where}: no move meets the goal`).toBe(true);
              if (step.goal.type === 'move') {
                for (const uci of step.goal.uci) expect(results.map((r) => r.uci), `${where}: ${uci} illegal`).toContain(uci);
              }
              // Every move-keyed wrong message must be a legal move that really fails the goal.
              for (const key of Object.keys(step.wrong ?? {})) {
                if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(key)) continue;
                const r = results.find((x) => x.uci === key);
                expect(r, `${where}: wrong-answer move ${key} is illegal`).toBeTruthy();
                expect(r!.res.ok, `${where}: wrong-answer move ${key} actually meets the goal`).toBe(false);
              }
              // Reason-keyed messages must be reachable.
              for (const key of Object.keys(step.wrong ?? {})) {
                if (/^[a-h][1-8]/.test(key) || key === 'other') continue;
                expect(results.some((x) => !x.res.ok && x.res.reason === key), `${where}: reason ${key} never happens`).toBe(true);
              }
              break;
            }
          }
        });
      });
    });
  }

  it('the stalemate trap in lesson 10 really is stalemate', () => {
    const after = lessonChess('k7/8/1K6/8/8/8/8/2Q5 w - - 0 1');
    const before = lessonChess('k7/8/1K6/8/8/8/8/2Q5 w - - 0 1');
    const m = after.move('Qc7');
    expect(checkGoal({ type: 'mate' }, before, m, after)).toEqual({ ok: false, reason: 'stalemate' });
  });

  it('the starter game against Pip is a legal position', () => {
    const c = new Chess(STARTER_FEN);
    expect(c.isGameOver()).toBe(false);
    expect(c.findPiece({ type: 'p', color: 'w' })).toHaveLength(0);
  });

  it('place() builds the FEN it is given', () => {
    expect(place('Ke1 ke8 Pe2')).toBe('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
    expect(() => place('Ke1 Ke1')).toThrow();
  });
});
