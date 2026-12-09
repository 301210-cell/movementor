// Tiny hash router: works on any static host and inside the installed app.
import { useSyncExternalStore } from 'react';

function current(): string {
  return location.hash.replace(/^#/, '') || '/';
}

export function useRoute(): { path: string[]; query: URLSearchParams } {
  const raw = useSyncExternalStore(
    (l) => {
      window.addEventListener('hashchange', l);
      return () => window.removeEventListener('hashchange', l);
    },
    current,
  );
  const [p, q] = raw.split('?');
  return { path: p.split('/').filter(Boolean), query: new URLSearchParams(q ?? '') };
}

export function go(path: string) {
  location.hash = '#' + path;
}
