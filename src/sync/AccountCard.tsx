// Account card (Profile and Settings): GitHub sign-in and sync status.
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
          Your progress is saved on this device and works offline. GitHub sign-in (to keep it safe and use it on more than one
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
        <button className="btn btn-github" onClick={() => void signIn()}>
          <svg className="gh-mark" viewBox="0 0 16 16" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg> Sign in with GitHub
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
