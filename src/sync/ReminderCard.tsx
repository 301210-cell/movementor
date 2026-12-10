// Settings: daily reminder and evening streak warning (App Map section 14).
import { useState } from 'react';
import { setSetting, useProgress } from '../store/progress';
import { useSync, syncNow } from './cloud';
import { disablePush, enablePush, pushConfigured, pushSupport } from './push';

export function ReminderCard() {
  const p = useProgress();
  const sync = useSync();
  const [msg, setMsg] = useState('');
  const support = pushSupport();
  const on = p.settings.remindOn || p.settings.streakWarn;

  const toggle = async (key: 'remindOn' | 'streakWarn', value: boolean) => {
    setSetting(key, value);
    setMsg('');
    const any = key === 'remindOn' ? value || p.settings.streakWarn : value || p.settings.remindOn;
    if (!pushConfigured || !sync.user) return;
    if (any) {
      const err = await enablePush();
      setMsg(err ?? 'Reminders are on for this device.');
    } else await disablePush();
    void syncNow();
  };

  const note = !pushConfigured
    ? 'Reminders come from the online server, so they switch on together with GitHub sign-in.'
    : !sync.user
      ? 'Sign in with GitHub (Profile) to get reminders: they come from your account.'
      : support === 'ios-install'
        ? 'iPhone: add MoveMentor to your Home Screen first (Share, then Add to Home Screen) and open it from there. Needs iOS 16.4 or newer.'
        : support === 'unsupported'
          ? 'This browser cannot show notifications.'
          : on
            ? 'Reminders arrive even when the app is closed.'
            : 'On Android they work straight from Chrome. On iPhone, add the app to your Home Screen first.';

  return (
    <div className="card">
      <h2>Reminders</h2>
      <label className="toggle-row">
        <span>
          <b>Daily reminder</b>
          <span className="muted small"> A nudge for today's plan, unless you already trained.</span>
        </span>
        <input type="checkbox" checked={p.settings.remindOn} onChange={(e) => void toggle('remindOn', e.target.checked)} />
        <span className="switch" aria-hidden="true" />
      </label>
      <div className="setting-row">
        <span><b>Reminder time</b></span>
        <input
          type="time"
          value={p.settings.remindAt}
          disabled={!p.settings.remindOn}
          onChange={(e) => e.target.value && setSetting('remindAt', e.target.value)}
          onBlur={() => void syncNow()}
          aria-label="Reminder time"
        />
      </div>
      <label className="toggle-row">
        <span>
          <b>Streak warning</b>
          <span className="muted small"> At 8 pm, if your streak ends at midnight.</span>
        </span>
        <input type="checkbox" checked={p.settings.streakWarn} onChange={(e) => void toggle('streakWarn', e.target.checked)} />
        <span className="switch" aria-hidden="true" />
      </label>
      <p className="muted small">{msg || note}</p>
    </div>
  );
}
