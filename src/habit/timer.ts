// Active training time (App Map section 13: a day counts after 15+ minutes of training).
// Counts only while the app is on screen, on a training screen, and you touched it in the
// last 2 minutes, so a phone left on the table does not keep the streak alive.
import { addTrainingMs } from '../store/progress';

const TICK = 15_000;
const IDLE = 120_000;
const FLUSH = 60_000;
/** Games, puzzles, lessons, Game Review and Mistake Memory. */
export const TRAINING = /^#\/(play\/(bot|friend|starter)|puzzles\/.+|learn\/.+|review\/.+)/;

export function startActivityTimer(): () => void {
  let lastInput = Date.now();
  let lastTick = Date.now();
  let lastFlush = Date.now();
  let buffer = 0;
  const input = () => {
    lastInput = Date.now();
  };
  const flush = () => {
    if (buffer > 0) addTrainingMs(buffer);
    buffer = 0;
    lastFlush = Date.now();
  };
  const tick = () => {
    const now = Date.now();
    const dt = Math.min(now - lastTick, TICK * 2);
    lastTick = now;
    if (document.visibilityState === 'visible' && now - lastInput < IDLE && TRAINING.test(location.hash)) buffer += dt;
    if (now - lastFlush >= FLUSH) flush();
  };
  const visibility = () => {
    if (document.visibilityState === 'hidden') flush();
    lastTick = Date.now();
  };
  const timer = setInterval(tick, TICK);
  const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
  events.forEach((e) => window.addEventListener(e, input, { passive: true }));
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', flush);
  return () => {
    clearInterval(timer);
    events.forEach((e) => window.removeEventListener(e, input));
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', flush);
    flush();
  };
}
