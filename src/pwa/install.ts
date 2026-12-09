// "Install the app" support. Android and desktop Chrome/Edge fire `beforeinstallprompt`, which we
// keep so a button can open the install dialog. iPhone and iPad have no such event: Safari's
// Share menu has "Add to Home Screen", so we show those steps instead.
import { useSyncExternalStore } from 'react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    emit();
  });
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  // iPadOS reports itself as a Mac, but with touch.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export interface InstallState {
  /** Already running as an installed app. */
  standalone: boolean;
  /** The browser offered an install dialog we can open. */
  canPrompt: boolean;
  ios: boolean;
  justInstalled: boolean;
}

let snapshot: InstallState | null = null;
function read(): InstallState {
  const next = { standalone: isStandalone(), canPrompt: !!deferred, ios: isIOS(), justInstalled: installed };
  if (!snapshot || Object.keys(next).some((k) => next[k as keyof InstallState] !== snapshot![k as keyof InstallState])) snapshot = next;
  return snapshot;
}

export function useInstall(): InstallState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    read,
  );
}

/** Opens the browser's install dialog. Returns true if the app was installed. */
export async function promptInstall(): Promise<boolean> {
  const e = deferred;
  if (!e) return false;
  deferred = null;
  emit();
  await e.prompt();
  const { outcome } = await e.userChoice;
  return outcome === 'accepted';
}
