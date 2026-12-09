// React wrapper around chessground (the Lichess board). Legal moves always come from chess.js via `dests`.
import { useEffect, useRef } from 'react';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Key } from 'chessground/types';
import type { DrawShape } from 'chessground/draw';

export interface BoardProps {
  fen: string;
  orientation: 'white' | 'black';
  turnColor: 'white' | 'black';
  /** Which side the user may move; undefined = nobody (bot thinking, game over, viewing history). */
  movableColor?: 'white' | 'black' | 'both';
  dests: Map<string, string[]>;
  lastMove?: [string, string];
  check: boolean;
  showDests: boolean;
  coordinates: boolean;
  animation: boolean;
  shapes?: DrawShape[];
  /** Extra square classes: 'mark' (gold), 'dot' (legal-move dot), 'star', 'good', 'bad'. */
  marks?: Map<string, string>;
  onMove: (from: string, to: string) => void;
  /** Called for every square click (used by "click the square" lesson steps). */
  onSelect?: (square: string) => void;
  /** Bump to force the board back to `fen` (e.g. after a cancelled promotion left a pawn on the last rank). */
  redraw?: number;
}

export function Board(props: BoardProps) {
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const onMoveRef = useRef(props.onMove);
  onMoveRef.current = props.onMove;
  const onSelectRef = useRef(props.onSelect);
  onSelectRef.current = props.onSelect;

  useEffect(() => {
    if (!el.current) return;
    api.current = Chessground(el.current, {
      fen: props.fen,
      orientation: props.orientation,
      premovable: { enabled: false },
      draggable: { showGhost: true },
      highlight: { lastMove: true, check: true },
      drawable: { enabled: true, visible: true },
      movable: { free: false, showDests: props.showDests, events: { after: (o, d) => onMoveRef.current(o, d) } },
      events: { select: (key) => onSelectRef.current?.(key) },
    });
    const ro = new ResizeObserver(() => api.current?.redrawAll());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      api.current?.destroy();
      api.current = null;
    };
    // created once; updates go through the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const cg = api.current;
    if (!cg) return;
    cg.set({
      fen: props.fen,
      orientation: props.orientation,
      turnColor: props.turnColor,
      check: props.check ? props.turnColor : false,
      lastMove: props.lastMove as Key[] | undefined,
      highlight: { lastMove: true, check: true, custom: (props.marks ?? new Map()) as Map<Key, string> },
      coordinates: props.coordinates,
      animation: { enabled: props.animation, duration: 200 },
      movable: {
        color: props.movableColor,
        dests: props.movableColor ? (props.dests as Map<Key, Key[]>) : new Map(),
        showDests: props.showDests,
      },
    });
    if (!props.lastMove) cg.set({ lastMove: undefined });
    cg.setAutoShapes(props.shapes ?? []);
  }, [props.fen, props.orientation, props.turnColor, props.check, props.lastMove, props.coordinates, props.animation, props.movableColor, props.dests, props.showDests, props.shapes, props.marks, props.redraw]);

  return <div ref={el} className="mm-board" />;
}
