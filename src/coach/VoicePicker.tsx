// Settings > Coach Remy: choose Remy's voice and tone. Tapping a voice picks it and plays a sample.
import { setSetting, useProgress } from '../store/progress';
import { speak, useVoices, VOICE_SAMPLE, VOICE_TONES } from './voice';

export function VoicePicker() {
  const p = useProgress();
  const voices = useVoices();
  const { voiceName, voicePitch, coachVoice } = p.settings;
  const chosen = voices.some((v) => v.id === voiceName) ? voiceName : '';

  const choose = (id: string) => {
    setSetting('voiceName', id);
    speak(VOICE_SAMPLE, { voiceName: id, force: true });
  };
  const tone = (pitch: number) => {
    setSetting('voicePitch', pitch);
    speak(VOICE_SAMPLE, { pitch, force: true });
  };

  if (voices.length === 0) return null;
  return (
    <div className={'voice-picker' + (coachVoice ? '' : ' is-off')}>
      <div className="setting-row">
        <span>
          <b>Tone</b>
          <span className="muted small"> Deeper or higher.</span>
        </span>
        <div className="seg" role="radiogroup" aria-label="Voice tone">
          {VOICE_TONES.map((t) => (
            <button
              key={t.name}
              role="radio"
              aria-checked={Math.abs(voicePitch - t.pitch) < 0.01}
              className={'seg-btn' + (Math.abs(voicePitch - t.pitch) < 0.01 ? ' on' : '')}
              onClick={() => tone(t.pitch)}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>
      <div className="voice-head">
        <b>Voice</b>
        <span className="muted small"> {voices.length} on this device. Tap one to hear it.</span>
      </div>
      <div className="voice-list" role="radiogroup" aria-label="Remy's voice">
        <VoiceRow id="" name="Automatic" detail="The best voice on this device" on={chosen === ''} onPick={choose} />
        {voices.map((v) => (
          <VoiceRow key={v.id} id={v.id} name={v.name} detail={v.accent + (v.natural ? ' · natural' : '')} on={chosen === v.id} onPick={choose} />
        ))}
      </div>
      {!coachVoice && <p className="muted small">The coach voice is off, so Remy only speaks these samples.</p>}
    </div>
  );
}

function VoiceRow({ id, name, detail, on, onPick }: { id: string; name: string; detail: string; on: boolean; onPick: (id: string) => void }) {
  return (
    <button role="radio" aria-checked={on} aria-label={`${name}, ${detail}`} className={'voice-row' + (on ? ' on' : '')} onClick={() => onPick(id)}>
      <span className="voice-dot" aria-hidden="true" />
      <span className="grow">
        <b>{name}</b>
        <span className="muted small"> {detail}</span>
      </span>
      <span className="voice-play" aria-hidden="true">▶</span>
    </button>
  );
}
