// Remy's voice: the device's built-in speech (Web Speech API). Free, and offline on most devices.
import { getProgress } from '../store/progress';

const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

let chosen: SpeechSynthesisVoice | null | undefined;

/** A clear English voice, preferring the natural-sounding ones. */
function pickVoice(): SpeechSynthesisVoice | null {
  if (chosen !== undefined) return chosen;
  const all = window.speechSynthesis.getVoices();
  if (all.length === 0) return null; // not loaded yet; try again next time
  const english = all.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const rank = (v: SpeechSynthesisVoice) =>
    (/natural|neural|online/i.test(v.name) ? 4 : 0) +
    (/google|samantha|daniel|aria|guy|jenny|ryan|libby/i.test(v.name) ? 2 : 0) +
    (/en[-_](gb|us)/i.test(v.lang) ? 1 : 0);
  chosen = [...english].sort((a, b) => rank(b) - rank(a))[0] ?? all[0] ?? null;
  return chosen;
}

if (supported()) window.speechSynthesis.onvoiceschanged = () => (chosen = undefined);

/** Says the text (cancelling anything still being said). Silent when the voice is turned off. */
export function speak(text: string) {
  if (!supported()) return;
  const { coachVoice, voiceRate } = getProgress().settings;
  window.speechSynthesis.cancel();
  if (!coachVoice || !text) return;
  const u = new SpeechSynthesisUtterance(text.replace(/\bvs\b/g, 'versus'));
  const v = pickVoice();
  if (v) u.voice = v;
  u.rate = voiceRate;
  u.pitch = 1.05;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (supported()) window.speechSynthesis.cancel();
}

export const voiceAvailable = supported;
