// Account card (Profile and Settings): Google sign-in and sync status.
import { useEffect, useState } from 'react';
import { signIn, signOut, syncConfigured, syncNow, useSync } from './cloud';

function ago(t: number, now: number) {
  const s = Math.round((now - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  return `${Math.floor(s / 3600)} h ago`;
}

export function AccountCard() {
  const sync = useSync();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  if (!syncConfigured) {
    return (
      <section className="card account-card">
        <h2>Account and sync</h2>
        <p className="muted">
          Your progress is saved on this device and works offline. Google sign-in (to keep it safe and use it on more than one
          device) switches on once the free online database is set up.
        </p>
      </section>
    );
  }
  if (!sync.user) {
    return (
      <section className="card account-card">
        <h2>Account and sync</h2>
        <p className="muted">Sign in to back up your games, ratings, Mistake Cards, streak and settings, and use them on any device.</p>
        <button className="btn btn-google" onClick={() => void signIn()}>
          <span className="g-mark" aria-hidden="true">G</span> Sign in with Google
        </button>
        {sync.error && <p className="bad small">{sync.error}</p>}
      </section>
    );
  }
  const status =
    sync.status === 'syncing' ? 'Syncing…'
      : sync.status === 'offline' ? 'Offline: saved on this device, syncs when you are back online.'
        : sync.status === 'error' ? `Sync problem: ${sync.error ?? 'unknown'}`
          : sync.lastSync ? `Synced ${ago(sync.lastSync, now)}` : 'Signed in';
  return (
    <section className="card account-card">
      <h2>Account and sync</h2>
      <div className="account-row">
        {sync.user.avatar ? <img className="account-pic" src={sync.user.avatar} alt="" referrerPolicy="no-referrer" /> : <span className="account-pic">{sync.user.name[0]}</span>}
        <div className="grow">
          <b>{sync.user.name}</b>
          <div className={`small ${sync.status === 'error' ? 'bad' : 'muted'}`}>{status}</div>
        </div>
      </div>
      <div className="row">
        <button className="btn btn-ghost btn-sm" onClick={() => void syncNow()} disabled={sync.status === 'syncing'}>Sync now</button>
        <button className="btn btn-ghost btn-sm" onClick={() => void signOut()}>Sign out</button>
      </div>
    </section>
  );
}
