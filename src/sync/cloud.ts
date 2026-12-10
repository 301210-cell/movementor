// GitHub sign-in and sync through Supabase (App Map section 14). Offline first: the app always
// saves on this device; when you are signed in and online, it merges with the online copy
// (src/sync/merge.ts) and uploads. Switched off until VITE_SUPABASE_URL and a public key
// (VITE_SUPABASE_PUBLISHABLE_KEY, sb_publishable_..., or the legacy VITE_SUPABASE_ANON_KEY) are set
// at build time (see SETUP-SYNC.md). That key is public by design: row-level security lets each
// person read and write only their own row.
import { useSyncExternalStore } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { getProgress, onProgressChange, replaceProgress, withDefaults, type Progress } from '../store/progress';
import { forUpload, mergeProgress } from './merge';
import { dayCounts, dayKey, streakOf } from '../habit/habit';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY_ = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;
export const syncConfigured = !!(URL_ && KEY_);

/** Upload a few seconds after the last change, so a burst of moves is one upload. */
const UPLOAD_DELAY = 20_000;

export interface SyncUser {
  id: string;
  name: string;
  avatar?: string;
}
export interface SyncState {
  user: SyncUser | null;
  status: 'off' | 'idle' | 'syncing' | 'offline' | 'error';
  lastSync: number | null;
  error?: string;
}

let state: SyncState = { user: null, status: syncConfigured ? 'idle' : 'off', lastSync: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
export const getSync = () => state;
export function useSync(): SyncState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

let client: Promise<SupabaseClient> | null = null;
/** The Supabase library is loaded only when sync is switched on. */
export function supabase(): Promise<SupabaseClient> {
  if (!client) {
    client = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(URL_!, KEY_!, {
        // PKCE puts ?code= in the query string, which leaves the hash router's #/path alone.
        auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
      }),
    );
  }
  return client;
}

const userOf = (s: Session | null): SyncUser | null => {
  if (!s) return null;
  const meta = s.user.user_metadata ?? {};
  return { id: s.user.id, name: (meta.full_name as string) || (meta.name as string) || (meta.user_name as string) || 'Signed in', avatar: meta.avatar_url as string | undefined };
};

let started = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;
let again = false;

export async function initSync() {
  if (!syncConfigured || started) return;
  started = true;
  try {
    const sb = await supabase();
    const { data } = await sb.auth.getSession();
    // Back from GitHub: the code was swapped for a session, so tidy the address bar.
    if (/[?&]code=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
    set({ user: userOf(data.session) });
    sb.auth.onAuthStateChange((event, session) => {
      set({ user: userOf(session) });
      if (event === 'SIGNED_IN') void syncNow();
    });
    onProgressChange(() => {
      if (!state.user) return;
      clearTimeout(timer);
      timer = setTimeout(() => void syncNow(), UPLOAD_DELAY);
    });
    window.addEventListener('online', () => void syncNow());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && timer) void syncNow();
    });
    if (data.session) void syncNow();
  } catch (e) {
    set({ status: 'error', error: messageOf(e) });
  }
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e));

/** Pulls the online copy, merges it into this device, and uploads the result. */
export async function syncNow(): Promise<void> {
  if (!state.user) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return set({ status: 'offline' });
  if (running) {
    again = true;
    return;
  }
  running = true;
  clearTimeout(timer);
  timer = undefined;
  set({ status: 'syncing', error: undefined });
  try {
    const sb = await supabase();
    const uid = state.user.id;
    const { data, error } = await sb.from('progress').select('data').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    // Merge against this device's copy as it is right now (no await in between), so nothing
    // done during the download is lost.
    let merged: Progress = getProgress();
    if (data?.data) {
      merged = mergeProgress(getProgress(), withDefaults(data.data as Progress));
      replaceProgress(merged);
    }
    const up = await sb.from('progress').upsert({ user_id: uid, data: forUpload(merged), updated_at: new Date().toISOString() });
    if (up.error) throw up.error;
    await sb.from('push_subs').update(reminderInfo(merged)).eq('user_id', uid);
    set({ status: 'idle', lastSync: Date.now() });
  } catch (e) {
    set({ status: navigator.onLine ? 'error' : 'offline', error: messageOf(e) });
  } finally {
    running = false;
    if (again) {
      again = false;
      void syncNow();
    }
  }
}

/** What the reminder server needs: your reminder settings, streak and last day trained. */
export function reminderInfo(p: Progress) {
  const today = dayKey();
  const trained = Object.keys(p.habit.days).filter((k) => dayCounts(p.habit.days[k])).sort();
  return {
    daily: p.settings.remindOn,
    warn: p.settings.streakWarn,
    remind_at: p.settings.remindAt,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    streak: streakOf(p.habit.days, today),
    last_trained: trained[trained.length - 1] ?? null,
    updated_at: new Date().toISOString(),
  };
}

export async function signIn() {
  const sb = await supabase();
  const { error } = await sb.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: location.origin + location.pathname } });
  if (error) set({ status: 'error', error: error.message });
}

/** Uploads first, then signs out. Progress stays on this device. */
export async function signOut() {
  await syncNow();
  const sb = await supabase();
  await sb.auth.signOut();
  set({ user: null, status: 'idle', lastSync: null });
}
