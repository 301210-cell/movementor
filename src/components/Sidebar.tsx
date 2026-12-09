import { Wordmark } from '../brand/Logo';
import { go } from '../router';
import { Icon } from './Icons';

const NAV = [
  { key: '', label: 'Home', icon: Icon.home },
  { key: 'play', label: 'Play', icon: Icon.play },
  { key: 'puzzles', label: 'Puzzles', icon: Icon.puzzle },
  { key: 'learn', label: 'Learn', icon: Icon.learn },
  { key: 'review', label: 'Review', icon: Icon.review },
  { key: 'stats', label: 'Stats', icon: Icon.stats, soon: false },
  { key: 'profile', label: 'Profile', icon: Icon.user },
  { key: 'settings', label: 'Settings', icon: Icon.settings },
];

// Phone bottom bar shows the five most used. Stats, Profile and Settings are icons on the phone's Home screen.
const MOBILE = ['', 'play', 'puzzles', 'learn', 'review'];

export function Sidebar({ active }: { active: string }) {
  return (
    <>
      <nav className="sidebar" aria-label="Main">
        <button className="sidebar-logo" onClick={() => go('/')} aria-label="MoveMentor home">
          <Wordmark />
        </button>
        {NAV.map((n) => (
          <button key={n.key} className={`nav-item ${active === n.key ? 'active' : ''}`} onClick={() => go('/' + n.key)}>
            <n.icon />
            <span>{n.label}</span>
            {n.soon && <span className="soon">Soon</span>}
          </button>
        ))}
        <div className="sidebar-foot">Phase 6 · v0.6</div>
      </nav>
      <nav className="bottom-nav" aria-label="Main">
        {NAV.filter((n) => MOBILE.includes(n.key)).map((n) => (
          <button key={n.key} className={`bottom-item ${active === n.key ? 'active' : ''}`} onClick={() => go('/' + n.key)}>
            <n.icon />
            <span>{n.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
