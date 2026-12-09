import { useState } from 'react';
import { BOTS, type Bot } from '../bots/roster';
import { Avatar } from '../components/GameParts';
import { Icon } from '../components/Icons';
import { go } from '../router';
import { botRecord, isBeaten, isUnlocked, nextBotToBeat, setSetting, useProgress } from '../store/progress';
import { HELP_LEVELS, levelForRating } from '../coach/judge';

type ColorChoice = 'w' | 'r' | 'b';

export function Bots() {
  const p = useProgress();
  const [selected, setSelected] = useState<Bot>(() => nextBotToBeat(p) ?? BOTS[0]);
  const [color, setColor] = useState<ColorChoice>('w');
  const tiers = [...new Set(BOTS.map((b) => b.tier))];
  const sel = selected;
  const selPlayable = !!sel.brain && isUnlocked(p, sel);
  const rec = botRecord(p, sel.id);
  const prev = BOTS[BOTS.indexOf(sel) - 1];

  return (
    <div className="page bots-page">
      <div className="bots-list">
        <h1>Play Bots</h1>
        <p className="muted">Beat a bot to unlock the next one. Each bot has its own style.</p>
        {tiers.map((tier) => (
          <section key={tier}>
            <h3 className="tier">{tier}</h3>
            <div className="bot-grid">
              {BOTS.filter((b) => b.tier === tier).map((b) => {
                const unlocked = isUnlocked(p, b) && !!b.brain;
                const beaten = isBeaten(p, b);
                return (
                  <button
                    key={b.id}
                    className={`bot-card ${sel.id === b.id ? 'selected' : ''} ${unlocked ? '' : 'locked'}`}
                    onClick={() => setSelected(b)}
                  >
                    <Avatar bot={b} size={48} />
                    <span className="bot-card-name">{b.name}</span>
                    <span className="bot-card-rating">{b.rating}</span>
                    {beaten && <span className="badge-beaten" title="Beaten"><Icon.check /></span>}
                    {!unlocked && <span className="badge-lock"><Icon.lock /></span>}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <aside className="bot-detail card">
        <Avatar bot={sel} size={96} />
        <h2>{sel.name} <span className="muted">({sel.rating})</span></h2>
        <div className="muted">{sel.character}</div>
        <div className="bubble bot latest">“{sel.lines.hello[0]}”</div>
        <p>{sel.style}</p>
        {(rec.w > 0 || rec.l > 0 || rec.d > 0) && (
          <div className="muted small">Your record: {rec.w} won · {rec.l} lost · {rec.d} drawn</div>
        )}
        {selPlayable ? (
          <>
            <div className="color-pick" role="radiogroup" aria-label="Play as">
              {(['w', 'r', 'b'] as ColorChoice[]).map((c) => (
                <button key={c} role="radio" aria-checked={color === c} className={color === c ? 'on' : ''} onClick={() => setColor(c)}>
                  <span className={`swatch swatch-${c}`} />
                  {c === 'w' ? 'White' : c === 'b' ? 'Black' : 'Random'}
                </button>
              ))}
            </div>
            <label className="help-pick">
              <span className="muted small">Coach help</span>
              <select
                value={String(p.settings.helpLevel)}
                onChange={(e) => setSetting('helpLevel', e.target.value === 'auto' ? 'auto' : (Number(e.target.value) as 0 | 1 | 2 | 3 | 4))}
              >
                <option value="auto">Auto: {levelForRating(p.rating.r).name}</option>
                {HELP_LEVELS.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </label>
            <button className="btn btn-primary btn-lg btn-block" onClick={() => go(`/play/bot/${sel.id}?color=${color}`)}>Play</button>
          </>
        ) : !sel.brain ? (
          <p className="locked-note"><Icon.lock /> {sel.name} joins the ladder in Phase 7.</p>
        ) : (
          <p className="locked-note"><Icon.lock /> Beat {prev?.name} to unlock (or draw twice).</p>
        )}
      </aside>
    </div>
  );
}
