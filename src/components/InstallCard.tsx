// Tells you how to put MoveMentor on your phone's home screen, so it opens like an app.
import { useState } from 'react';
import { promptInstall, useInstall } from '../pwa/install';
import { Icon } from './Icons';

const DISMISS_KEY = 'movementor.installDismissed';

export function InstallCard({ dismissible = false }: { dismissible?: boolean }) {
  const s = useInstall();
  const [hidden, setHidden] = useState(() => dismissible && typeof localStorage !== 'undefined' && localStorage.getItem(DISMISS_KEY) === '1');
  if (s.standalone || hidden) return null;
  const close = () => {
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* private mode */
    }
    setHidden(true);
  };
  return (
    <section className="card install-card">
      <div className="install-head">
        <img src="./icons/icon-192.png" alt="" width={44} height={44} />
        <div className="grow">
          <h2>{s.justInstalled ? 'Installed!' : 'Put MoveMentor on your phone'}</h2>
          <div className="muted small">It opens full screen like an app and works offline.</div>
        </div>
        {dismissible && (
          <button className="icon-btn" onClick={close} aria-label="Hide this"><Icon.close /></button>
        )}
      </div>
      {s.justInstalled ? (
        <p className="muted">Open it from your home screen.</p>
      ) : s.canPrompt ? (
        <button className="btn btn-primary" onClick={() => void promptInstall()}>Install the app</button>
      ) : s.ios ? (
        <ol className="install-steps">
          <li>Open this page in <b>Safari</b>.</li>
          <li>Tap the <b>Share</b> button <span className="share-glyph" aria-hidden="true">⬆︎</span> at the bottom of the screen.</li>
          <li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
        </ol>
      ) : (
        <ol className="install-steps">
          <li>Open this page in <b>Chrome</b> on your phone.</li>
          <li>Tap the <b>⋮</b> menu at the top right.</li>
          <li>Tap <b>Install app</b> (or <b>Add to Home screen</b>).</li>
        </ol>
      )}
    </section>
  );
}
