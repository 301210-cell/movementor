// Move sounds, synthesized with Web Audio so no sound files are needed.
import { getProgress } from '../store/progress';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (!getProgress().settings.sound) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function knock(freq: number, duration: number, gain: number, when = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + when;
  const len = Math.floor(a.sampleRate * duration);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = a.createBufferSource();
  src.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 3;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(a.destination);
  src.start(t);
}

function tone(freq: number, duration: number, gain: number, when = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + when;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

export const sounds = {
  move: () => knock(900, 0.08, 1.6),
  capture: () => {
    knock(700, 0.1, 2.2);
    knock(1400, 0.06, 1.2, 0.03);
  },
  castle: () => {
    knock(900, 0.07, 1.5);
    knock(900, 0.07, 1.5, 0.11);
  },
  check: () => {
    knock(900, 0.08, 1.6);
    tone(880, 0.18, 0.12, 0.02);
  },
  start: () => {
    tone(523, 0.15, 0.1);
    tone(784, 0.25, 0.1, 0.12);
  },
  end: () => {
    tone(784, 0.2, 0.1);
    tone(659, 0.2, 0.1, 0.15);
    tone(523, 0.4, 0.1, 0.3);
  },
  /** Right answer in a lesson. */
  correct: () => {
    tone(659, 0.12, 0.1);
    tone(988, 0.25, 0.1, 0.09);
  },
  /** Wrong answer, or Blunder Guard stepping in. */
  wrong: () => {
    tone(330, 0.16, 0.09);
    tone(262, 0.24, 0.09, 0.12);
  },
  /** Star collected. */
  star: () => tone(1175, 0.14, 0.08),
  /** Lesson finished. */
  fanfare: () => {
    tone(523, 0.14, 0.1);
    tone(659, 0.14, 0.1, 0.12);
    tone(784, 0.14, 0.1, 0.24);
    tone(1047, 0.4, 0.1, 0.36);
  },
};
