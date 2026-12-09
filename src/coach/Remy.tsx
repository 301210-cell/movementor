// Coach Remy: a pawn in a teal coach's cap, with a whistle. Pawns grow into queens, and so will you.
import type { ReactNode } from 'react';
import { speak } from './voice';
import { Icon } from '../components/Icons';

export type Mood = 'happy' | 'think' | 'alert' | 'cheer';

const INK = '#1a2233';

export function Remy({ mood = 'happy', size = 64 }: { mood?: Mood; size?: number }) {
  const eyes =
    mood === 'cheer' ? (
      <g fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round">
        <path d="M46 49 Q51 43 56 49" />
        <path d="M64 49 Q69 43 74 49" />
      </g>
    ) : mood === 'alert' ? (
      <g>
        <circle cx="51" cy="47" r="5" fill={INK} />
        <circle cx="69" cy="47" r="5" fill={INK} />
        <circle cx="52.5" cy="45.5" r="1.6" fill="#fff" />
        <circle cx="70.5" cy="45.5" r="1.6" fill="#fff" />
        <path d="M45 38 L56 40 M75 38 L64 40" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      </g>
    ) : (
      <g className="remy-eyes">
        <ellipse cx={mood === 'think' ? 52 : 51} cy={mood === 'think' ? 45 : 48} rx="3.4" ry="4.2" fill={INK} />
        <ellipse cx={mood === 'think' ? 70 : 69} cy={mood === 'think' ? 45 : 48} rx="3.4" ry="4.2" fill={INK} />
        <circle cx={mood === 'think' ? 53.2 : 52.2} cy={mood === 'think' ? 43.6 : 46.6} r="1.3" fill="#fff" />
        <circle cx={mood === 'think' ? 71.2 : 70.2} cy={mood === 'think' ? 43.6 : 46.6} r="1.3" fill="#fff" />
      </g>
    );
  const mouth =
    mood === 'cheer' ? (
      <path d="M50 55 Q60 69 70 55 Z" fill={INK} />
    ) : mood === 'alert' ? (
      <ellipse cx="60" cy="58.5" rx="3.6" ry="4.4" fill={INK} />
    ) : mood === 'think' ? (
      <path d="M54 58 Q60 56 67 57" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    ) : (
      <path d="M52 55.5 Q60 63 68 55.5" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    );
  return (
    <svg className={`remy remy-${mood}`} width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Coach Remy">
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <rect x="26" y="96" width="68" height="13" rx="6.5" fill="#f6f8fb" />
        <path d="M40 98 C42 85 46 77 50 71 L70 71 C74 77 78 85 80 98 Z" fill="#f6f8fb" />
        <ellipse cx="60" cy="69" rx="21" ry="6.5" fill="#f6f8fb" />
        {/* whistle on a cord */}
        <path d="M49 71 Q56 84 70 83" fill="none" strokeWidth="2" />
        <rect x="68" y="79" width="12" height="8" rx="3" fill="#f4b942" strokeWidth="2" />
        <circle cx="60" cy="45" r="24" fill="#f6f8fb" />
        {/* cap */}
        <path d="M36.5 41 C36 18 84 18 83.5 41 Z" fill="#2ec4b6" />
        <path d="M80 39 L101 41 C104 41.5 103 46 99.5 46 L78 44.5 Z" fill="#26a69a" />
        <circle cx="60" cy="20.5" r="3.4" fill="#f4b942" strokeWidth="2" />
      </g>
      <path d="M57 26 l1.6 3.6 3.9.4 -2.9 2.6 .9 3.8 -3.5-2 -3.5 2 .9-3.8 -2.9-2.6 3.9-.4z" fill="#f4b942" />
      <circle cx="45" cy="55" r="3.6" fill="#f2a1a1" opacity="0.65" />
      <circle cx="75" cy="55" r="3.6" fill="#f2a1a1" opacity="0.65" />
      {eyes}
      {mouth}
    </svg>
  );
}

/** Remy with a speech bubble. Children go under the text (buttons, choices). */
export function CoachBubble({
  text,
  mood = 'happy',
  size = 64,
  children,
  title = 'Coach Remy',
}: {
  text: string;
  mood?: Mood;
  size?: number;
  children?: ReactNode;
  title?: string;
}) {
  return (
    <div className={`coach coach-${mood}`}>
      <div className="coach-avatar">
        <Remy mood={mood} size={size} />
      </div>
      <div className="coach-body">
        <div className="coach-name">
          {title}
          <button className="coach-say" onClick={() => speak(text)} aria-label="Say it again" title="Say it again">
            <Icon.speaker />
          </button>
        </div>
        <div className="coach-text" aria-live="polite">{text}</div>
        {children}
      </div>
    </div>
  );
}
