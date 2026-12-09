// Phone reminders (App Map section 14): a daily nudge at your time, and an 8 pm warning when the
// streak is about to end. They come from the server as Web Push (supabase/functions/remind), so
// they arrive even when the app is closed. iPhone: only after "Add to Home Screen" (iOS 16.4+).
// Android: works from Chrome.
import { getProgress } from '../store/progress';
import { getSync, reminderInfo, supabase, syncConfigured } from './cloud';

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
export const pushConfigured = syncConfigured && !!VAPID;

export type PushSupport = 'ok' | 'ios-install' | 'unsupported';

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (ios && !standalone) return 'ios-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Turns reminders on for this device. Returns an error message, or null when it worked. */
export async function enablePush(): Promise<string | null> {
  if (!pushConfigured) return 'Reminders need the online setup first.';
  const user = getSync().user;
  if (!user) return 'Sign in with Google first: the reminders come from your account.';
  if (pushSupport() === 'ios-install') return 'On iPhone, add MoveMentor to your Home Screen first (Share, then Add to Home Screen), then open it from there.';
  if (pushSupport() !== 'ok') return 'This browser cannot show notifications.';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'Notifications are blocked. Allow them for this site in your browser settings.';
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID!) }));
    const sb = await supabase();
    const { error } = await sb.from('push_subs').upsert({ endpoint: sub.endpoint, user_id: user.id, sub: sub.toJSON(), ...reminderInfo(getProgress()) });
    return error ? error.message : null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** Turns reminders off for this device. */
export async function disablePush(): Promise<void> {
  if (!pushConfigured || !('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  const sb = await supabase();
  await sb.from('push_subs').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}
