import { useState } from 'react';
import { InstallCard } from '../components/InstallCard';
import { Modal } from '../components/GameParts';
import { resetProgress, setSetting, useProgress, type Settings as S } from '../store/progress';
import { HELP_LEVELS, levelForRating } from '../coach/judge';
import { speak, voiceAvailable } from '../coach/voice';
import { VoicePicker } from '../coach/VoicePicker';
import { AccountCard } from '../sync/AccountCard';
import { ReminderCard } from '../sync/ReminderCard';

type BoolKey = { [K in keyof S]: S[K] extends boolean ? K : never }[keyof S];

const TOGGLES: [BoolKey, string, string][] = [
  ['sound', 'Sounds', 'Move, capture and check sounds.'],
  ['showDests', 'Show legal moves', 'Dots on the squares a piece can move to.'],
  ['coordinates', 'Board coordinates', 'Letters and numbers on the board edge (a-h, 1-8).'],
  ['animation', 'Piece animation', 'Pieces slide instead of jumping.'],
  ['autoFlip', 'Auto-flip in friend games', 'Turn the board to face whoever moves next.'],
];

export function Settings() {
  const p = useProgress();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="page narrow">
      <h1>Settings</h1>
      <InstallCard />
      <div className="card">
        {TOGGLES.map(([key, label, help]) => (
          <label key={key} className="toggle-row">
            <span>
              <b>{label}</b>
              <span className="muted small"> {help}</span>
            </span>
            <input type="checkbox" checked={p.settings[key]} onChange={(e) => setSetting(key, e.target.checked)} />
            <span className="switch" aria-hidden="true" />
          </label>
        ))}
      </div>
      <div className="card">
        <h2>Coach Remy</h2>
        <label className="toggle-row">
          <span>
            <b>Coach voice</b>
            <span className="muted small"> {voiceAvailable() ? 'Remy reads his tips out loud.' : 'This browser cannot speak, so Remy shows text only.'}</span>
          </span>
          <input type="checkbox" checked={p.settings.coachVoice} disabled={!voiceAvailable()} onChange={(e) => setSetting('coachVoice', e.target.checked)} />
          <span className="switch" aria-hidden="true" />
        </label>
        <div className="setting-row">
          <span>
            <b>Voice speed</b>
            <span className="muted small"> {p.settings.voiceRate.toFixed(1)}x</span>
          </span>
          <input
            type="range"
            min={0.7}
            max={1.4}
            step={0.1}
            value={p.settings.voiceRate}
            disabled={!p.settings.coachVoice}
            onChange={(e) => setSetting('voiceRate', Number(e.target.value))}
            onMouseUp={() => speak('This is how fast I talk.')}
            onTouchEnd={() => speak('This is how fast I talk.')}
            aria-label="Voice speed"
          />
        </div>
        {voiceAvailable() && <VoicePicker />}
        <div className="setting-row">
          <span>
            <b>Help in bot games</b>
            <span className="muted small"> Auto lowers the help as your rating climbs.</span>
          </span>
          <select
            value={String(p.settings.helpLevel)}
            onChange={(e) => setSetting('helpLevel', e.target.value === 'auto' ? 'auto' : (Number(e.target.value) as 0 | 1 | 2 | 3 | 4))}
            aria-label="Help in bot games"
          >
            <option value="auto">Auto (now: {levelForRating(p.rating.r).name})</option>
            {HELP_LEVELS.map((l) => (
              <option key={l.id} value={l.id}>{l.name} ({l.band})</option>
            ))}
          </select>
        </div>
      </div>
      <ReminderCard />
      <AccountCard />
      <div className="card">
        <h2>Progress</h2>
        <p className="muted">Always saved on this device first, so the app works offline. Signed in, it also syncs online.</p>
        <button className="btn btn-danger" onClick={() => setConfirm(true)}>Reset all progress</button>
      </div>
      {confirm && (
        <Modal onClose={() => setConfirm(false)}>
          <h2>Reset all progress?</h2>
          <p className="muted">This deletes your rating, bot results, lessons and saved games on this device. It cannot be undone.</p>
          <div className="modal-actions">
            <button className="btn btn-ghost" onClick={() => setConfirm(false)}>Cancel</button>
            <button className="btn btn-danger" onClick={() => { resetProgress(); setConfirm(false); }}>Reset</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
