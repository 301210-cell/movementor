// Pieces of the game screen: player bars, move list, promotion picker, avatars, modal.
import { useEffect, useRef, type ReactNode } from 'react';
import type { PieceSymbol } from 'chess.js';
import type { Color, PlyRecord } from '../chess/game';
import type { Bot } from '../bots/roster';

const pieceUrl = (color: Color, type: PieceSymbol) => `./pieces/${color}${type.toUpperCase()}.svg`;

export function Avatar({ bot, size = 40, label }: { bot?: Bot; size?: number; label?: string }) {
  if (bot)
    return (
      <span className="avatar" style={{ width: size, height: size, background: bot.color, fontSize: size * 0.55 }} aria-hidden="true">
        {bot.avatar}
      </span>
    );
  return (
    <span className="avatar avatar-user" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {label ?? 'You'}
    </span>
  );
}

export function PlayerBar(props: {
  name: string;
  rating?: string;
  avatar: ReactNode;
  captured: PieceSymbol[];
  capturedColor: Color; // colour of the pieces shown (the opponent's)
  advantage: number;
  toMove: boolean;
  thinking?: boolean;
  /** The bot's latest chat line (shown beside the name on phones, where there is no chat panel). */
  say?: string;
}) {
  return (
    <div className={`player-bar ${props.toMove ? 'to-move' : ''}`}>
      {props.avatar}
      <div className="player-info">
        <div className="player-name">
          {props.name} {props.rating && <span className="player-rating">({props.rating})</span>}
          {props.thinking && <span className="thinking-dots" aria-label="thinking"><i /><i /><i /></span>}
          {props.say && <span key={props.say} className="bar-say only-phone">{props.say}</span>}
        </div>
        <div className="captured">
          {props.captured.map((p, i) => (
            <img key={i} src={pieceUrl(props.capturedColor, p)} alt={p} />
          ))}
          {props.advantage > 0 && <span className="advantage">+{props.advantage}</span>}
        </div>
      </div>
    </div>
  );
}

export function MoveList({ plies, shown, onSelect }: { plies: PlyRecord[]; shown: number; onSelect: (ply: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector('.move.current')?.scrollIntoView({ block: 'nearest' });
  }, [shown, plies.length]);
  const rows: [PlyRecord, PlyRecord | undefined, number][] = [];
  for (let i = 0; i < plies.length; i += 2) rows.push([plies[i], plies[i + 1], i]);
  return (
    <div className="move-list" ref={box}>
      {rows.length === 0 && <div className="move-empty">Moves will appear here.</div>}
      {rows.map(([w, b, i]) => (
        <div className="move-row" key={i}>
          <span className="move-no">{i / 2 + 1}.</span>
          <button className={`move ${shown === i + 1 ? 'current' : ''}`} onClick={() => onSelect(i + 1)}>{w.san}</button>
          {b ? (
            <button className={`move ${shown === i + 2 ? 'current' : ''}`} onClick={() => onSelect(i + 2)}>{b.san}</button>
          ) : (
            <span />
          )}
        </div>
      ))}
    </div>
  );
}

/** The moves in one scrolling line (phones): tap a move to look back at it. */
export function MoveStrip({ plies, shown, onSelect }: { plies: PlyRecord[]; shown: number; onSelect: (ply: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('.ms-move.current') ?? null;
    if (el && box.current) box.current.scrollTo({ left: el.offsetLeft - box.current.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
    else box.current?.scrollTo({ left: box.current.scrollWidth });
  }, [shown, plies.length]);
  return (
    <div className="move-strip" ref={box} aria-label="Moves">
      {plies.length === 0 && <span className="muted small">Moves appear here</span>}
      {plies.map((p, i) => (
        <span key={i} className="ms-item">
          {i % 2 === 0 && <span className="ms-no">{i / 2 + 1}.</span>}
          <button className={`ms-move ${shown === i + 1 ? 'current' : ''}`} onClick={() => onSelect(i + 1)}>{p.san}</button>
        </span>
      ))}
    </div>
  );
}

export function PromotionPicker({ color, onPick, onCancel }: { color: Color; onPick: (p: PieceSymbol) => void; onCancel: () => void }) {
  return (
    <div className="promo-overlay" onClick={onCancel}>
      <div className="promo-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Choose a piece for promotion">
        <div className="promo-title">Promote your pawn to:</div>
        <div className="promo-choices">
          {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) => (
            <button key={p} onClick={() => onPick(p)} aria-label={{ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[p as 'q']}>
              <img src={pieceUrl(color, p)} alt="" />
            </button>
          ))}
        </div>
        <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

export function Modal({ children, onClose, className = '' }: { children: ReactNode; onClose?: () => void; className?: string }) {
  return (
    <div className={`modal-overlay ${className}`} onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog">
        {children}
      </div>
    </div>
  );
}
