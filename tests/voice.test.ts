import { afterEach, describe, expect, it, vi } from 'vitest';

const v = (name: string, lang: string, voiceURI = name) => ({ name, lang, voiceURI, default: false, localService: true }) as SpeechSynthesisVoice;

function fakeSpeech(voices: SpeechSynthesisVoice[]) {
  const spoken: SpeechSynthesisUtterance[] = [];
  vi.stubGlobal('window', { speechSynthesis: { getVoices: () => voices, cancel: () => {}, speak: (u: SpeechSynthesisUtterance) => spoken.push(u), addEventListener: () => {}, removeEventListener: () => {} } });
  vi.stubGlobal('SpeechSynthesisUtterance', class { text: string; voice: unknown = null; lang = ''; rate = 1; pitch = 1; constructor(t: string) { this.text = t; } });
  return spoken;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Remy voice picker', () => {
  it('lists English voices only, natural ones first, with short names and accents', async () => {
    fakeSpeech([
      v('Microsoft David - English (United States)', 'en-US'),
      v('Microsoft Sonia Online (Natural) - English (United Kingdom)', 'en-GB'),
      v('Google français', 'fr-FR'),
      v('Karen', 'en-AU'),
    ]);
    const { listVoices } = await import('../src/coach/voice');
    const list = listVoices();
    expect(list.map((o) => [o.name, o.accent, o.natural])).toEqual([
      ['Sonia', 'British', true],
      ['David', 'American', false],
      ['Karen', 'Australian', false],
    ]);
  });

  it('numbers Android voices that share a name', async () => {
    fakeSpeech([v('English United States', 'en-US', 'a'), v('English United States', 'en-US', 'b'), v('English India', 'en-IN', 'c')]);
    const { listVoices } = await import('../src/coach/voice');
    expect(listVoices().map((o) => `${o.name} ${o.accent}`).sort()).toEqual(['Voice 1 American', 'Voice 2 American', 'Voice Indian']);
  });

  it('speaks with the chosen voice and tone, and falls back when the voice is missing', async () => {
    const spoken = fakeSpeech([v('Daniel', 'en-GB'), v('Samantha', 'en-US')]);
    const { speak } = await import('../src/coach/voice');
    const { setSetting } = await import('../src/store/progress');
    setSetting('voiceName', 'Samantha');
    setSetting('voicePitch', 0.7);
    speak('Hello');
    expect(spoken[0].voice?.name).toBe('Samantha');
    expect(spoken[0].pitch).toBe(0.7);
    setSetting('voiceName', 'Not on this phone');
    speak('Hello');
    expect(spoken[1].voice).not.toBeNull();
  });
});
