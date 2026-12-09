// Game Review pieces: label badges (in lists and on the board), the evaluation graph and the
// labelled move list.
import { useEffect, useRef, type MouseEvent } from 'react';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { LABEL_INFO, type Label, type MoveReview, type ReviewPly } from './analysis';

export function LabelBadge({ label, size = 18 }: { label: Label; size?: number }) {
  const info = LABEL_INFO[label];
  return (
    <span
      className="label-badge"
      style={{ width: size, height: size, background: info.color, color: info.ink, fontSize: size * (info.glyph.length > 1 ? 0.5 : 0.62) }}
      title={info.name}
      aria-label={info.name}
    >
      {info.glyph}
    </span>
  );
}

/** The label drawn in the top-right corner of a square, above the piece (chessground custom SVG). */
export function labelShape(square: string, label: Label): DrawShape {
  const info = LABEL_INFO[label];
  // The custom SVG is a 100x100 box covering the square (0,0 = its top-left corner).
  const fontSize = info.glyph.length > 1 ? 15 : 19;
  return {
    orig: square as Key,
    customSvg: {
      html:
        `<g class="cg-label"><circle cx="81" cy="19" r="16" fill="${info.color}" stroke="#0f1a2b" stroke-width="3"/>` +
        `<text x="81" y="19" dy="0.36em" text-anchor="middle" font-size="${fontSize}" font-weight="800" ` +
        `font-family="system-ui, -apple-system, Segoe UI, sans-serif" fill="${info.ink}">${info.glyph}</text></g>`,
    },
  };
}

/** White's winning chances over the game. Click anywhere to jump to that move. */
export function EvalGraph({
  whiteWins,
  current,
  onPick,
  marks,
}: {
  whiteWins: number[];
  current: number;
  onPick: (ply: number) => void;
  /** Moves to mark with a dot (by ply number, 1-based) and their label. */
  marks: { ply: number; label: Label }[];
}) {
  const W = 300;
  const H = 72;
  const n = whiteWins.length - 1;
  const x = (i: number) => (n === 0 ? 0 : (i / n) * W);
  const y = (w: number) => H - (w / 100) * H;
  const top = whiteWins.map((w, i) => `${x(i).toFixed(1)},${y(w).toFixed(1)}`).join(' L');
  const area = `M0,${H} L${top} L${W},${H} Z`;
  const pick = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const ply = Math.round(((e.clientX - r.left) / r.width) * n);
    onPick(Math.max(0, Math.min(n, ply)));
  };
  return (
    <svg className="eval-graph" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onClick={pick} role="img" aria-label="Evaluation graph: click to jump to a move">
      <rect width={W} height={H} fill="#2a3954" />
      <path d={area} fill="#e3e9f0" />
      <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="#8fa3bf" strokeWidth="0.6" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      {n > 0 && <line x1={x(current)} y1="0" x2={x(current)} y2={H} stroke="#2ec4b6" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
      {marks.map((m) => (
        <circle
          key={m.ply}
          cx={x(m.ply)}
          cy={y(whiteWins[m.ply])}
          r="3.4"
          fill={LABEL_INFO[m.label].color}
          stroke="#0f1a2b"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

export function ReviewMoveList({
  plies,
  moves,
  shown,
  onSelect,
}: {
  plies: ReviewPly[];
  moves: MoveReview[];
  shown: number;
  onSelect: (ply: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector('.move.current')?.scrollIntoView({ block: 'nearest' });
  }, [shown]);
  // A game from a set-up position may start with Black to move.
  const blackFirst = plies[0]?.color === 'b';
  const cells = blackFirst ? [null, ...plies.map((_, i) => i)] : plies.map((_, i) => i);
  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 2) rows.push([cells[i], cells[i + 1] ?? null]);
  const firstNo = Number(plies[0]?.fenBefore.split(' ')[5] ?? 1);
  const cell = (i: number | null) =>
    i === null ? (
      <span />
    ) : (
      <button className={`move ${shown === i + 1 ? 'current' : ''}`} onClick={() => onSelect(i + 1)}>
        <LabelBadge label={moves[i].label} size={16} />
        {plies[i].san}
      </button>
    );
  return (
    <div className="move-list review-moves" ref={box}>
      {rows.map(([a, b], r) => (
        <div className="move-row" key={r}>
          <span className="move-no">{firstNo + r}.</span>
          {cell(a)}
          {cell(b)}
        </div>
      ))}
    </div>
  );
}
