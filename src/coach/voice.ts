// Remy's voice: the device's built-in speech (Web Speech API). Free, and offline on most devices.
// Settings > Coach Remy lets you pick any English voice the device has, plus a tone (pitch).
import { useEffect, useState } from 'react';
import { getProgress } from '../store/progress';

const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Tones offered in Settings. The pitch is passed straight to the speech engine. */
export const VOICE_TONES: { pitch: number; name: string }[] = [
  { pitch: 0.7, name: 'Deep' },
  { pitch: 1.05, name: 'Normal' },
  { pitch: 1.35, name: 'High' },
];

export const VOICE_SAMPLE = "Hi, I'm Remy. Let's play some chess!";

const ACCENTS: Record<string, string> = {
  us: 'American', gb: 'British', uk: 'British', au: 'Australian', in: 'Indian', ie: 'Irish', za: 'South African',
  nz: 'New Zealand', ca: 'Canadian', ng: 'Nigerian', ke: 'Kenyan', sg: 'Singaporean', ph: 'Filipino', hk: 'Hong Kong',
  tz: 'Tanzanian', gh: 'Ghanaian', jm: 'Jamaican', pk: 'Pakistani', sc: 'Scottish',
};

export interface VoiceOption {
  /** voiceURI: what Settings stores. */
  id: string;
  /** Short name, e.g. "Aria". */
  name: string;
  /** Accent from the language tag, e.g. "British". */
  accent: string;
  /** Natural / neural voices sound far better than the old robotic ones. */
  natural: boolean;
  voice: SpeechSynthesisVoice;
}

const rank = (v: SpeechSynthesisVoice) =>
  (/natural|neural|online|enhanced|premium/i.test(v.name) ? 4 : 0) +
  (/google|samantha|daniel|aria|guy|jenny|ryan|libby|sonia|ava|evan|zoe/i.test(v.name) ? 2 : 0) +
  (/en[-_](gb|us)/i.test(v.lang) ? 1 : 0);

/** "Microsoft Aria Online (Natural) - English (United States)" becomes "Aria". */
function shortName(v: SpeechSynthesisVoice): string {
  let n = v.name
    .replace(/^(Microsoft|Google|Apple)\s+/i, '')
    .replace(/\s*-\s*English.*$/i, '')
    .replace(/\s*\((Natural|Enhanced|Premium|Compact)\)/gi, '')
    .replace(/\s+Online\b/i, '')
    .trim();
  // Android names voices after the language ("English United Kingdom"): use the accent instead.
  if (!n || /^(english|en[-_])/i.test(n)) n = 'Voice';
  return n;
}

function accentOf(lang: string): string {
  const region = lang.toLowerCase().split(/[-_]/)[1];
  return (region && ACCENTS[region]) || (region ? region.toUpperCase() : 'English');
}

/** Every English voice on this device (any language if it has none), best first. */
export function listVoices(): VoiceOption[] {
  if (!supported()) return [];
  const all = window.speechSynthesis.getVoices();
  const english = all.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = english.length ? english : all;
  const seen = new Set<string>();
  const out: VoiceOption[] = [];
  for (const v of [...pool].sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name))) {
    const key = v.voiceURI || v.name + v.lang;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: key, name: shortName(v), accent: accentOf(v.lang), natural: rank(v) >= 4, voice: v });
  }
  // Android gives several voices the same name: number them so each row is different.
  const count: Record<string, number> = {};
  for (const o of out) count[o.name + o.accent] = (count[o.name + o.accent] ?? 0) + 1;
  const n: Record<string, number> = {};
  for (const o of out) {
    const k = o.name + o.accent;
    if (count[k] > 1) o.name = `${o.name} ${(n[k] = (n[k] ?? 0) + 1)}`;
  }
  return out;
}

/** The voices, refreshed when the device finishes loading them (Chrome loads them late). */
export function useVoices(): VoiceOption[] {
  const [voices, setVoices] = useState(listVoices);
  useEffect(() => {
    if (!supported()) return;
    const update = () => setVoices(listVoices());
    window.speechSynthesis.addEventListener('voiceschanged', update);
    const t = setTimeout(update, 400); // some browsers never fire the event
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', update);
      clearTimeout(t);
    };
  }, []);
  return voices;
}

/** The voice you chose, or the best one when you chose Automatic (or it is not on this device). */
function pickVoice(id: string): SpeechSynthesisVoice | null {
  const list = listVoices();
  if (list.length === 0) return null; // not loaded yet; the device default speaks
  return (id && list.find((o) => o.id === id)?.voice) || list[0].voice;
}

interface SpeakOptions {
  voiceName?: string;
  pitch?: number;
  rate?: number;
  /** Speak even when the coach voice is switched off (the Settings preview). */
  force?: boolean;
}

/** Says the text (cancelling anything still being said). Silent when the voice is turned off. */
export function speak(text: string, opts: SpeakOptions = {}) {
  if (!supported()) return;
  const s = getProgress().settings;
  window.speechSynthesis.cancel();
  if ((!s.coachVoice && !opts.force) || !text) return;
  const u = new SpeechSynthesisUtterance(text.replace(/\bvs\b/g, 'versus'));
  const v = pickVoice(opts.voiceName ?? s.voiceName);
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  }
  u.rate = opts.rate ?? s.voiceRate;
  u.pitch = opts.pitch ?? s.voicePitch;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (supported()) window.speechSynthesis.cancel();
}

export const voiceAvailable = supported;
