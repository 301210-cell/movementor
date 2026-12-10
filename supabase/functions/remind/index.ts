// MoveMentor reminders (App Map section 14), run every 15 minutes by pg_cron (supabase/cron.sql).
// Sends each device at most one daily nudge and one streak warning per local day, and never
// when you already trained that day. Deploy with: supabase functions deploy remind --no-verify-jwt
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

interface Sub {
  endpoint: string;
  sub: webpush.PushSubscription;
  daily: boolean;
  warn: boolean;
  remind_at: string;
  tz: string;
  streak: number;
  last_trained: string | null;
  last_sent: { daily?: string; warn?: string };
}

const WINDOW = 30; // minutes: two cron runs fall inside it, last_sent stops a second send
const WARN_AT = 20 * 60; // 8 pm

function localNow(now: Date, tz: string): { date: string; yesterday: string; minutes: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  } catch {
    return localNow(now, 'UTC');
  }
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const date = `${get('year')}-${get('month')}-${get('day')}`;
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return { date, yesterday: d.toISOString().slice(0, 10), minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** The server key Supabase gives every function: the new secret key, else the legacy service_role key. */
function serverKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>;
    if (keys.default) return keys.default;
  } catch {
    /* not set on older projects */
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return new Response('forbidden', { status: 403 });
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, serverKey());
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

  const { data, error } = await sb.from('push_subs').select('*').or('daily.eq.true,warn.eq.true');
  if (error) return new Response(error.message, { status: 500 });
  const now = new Date();
  let sent = 0;
  for (const s of (data ?? []) as Sub[]) {
    const t = localNow(now, s.tz);
    if (s.last_trained === t.date) continue; // already trained today
    const at = toMinutes(s.remind_at);
    let kind: 'daily' | 'warn' | null = null;
    let msg = { title: '', body: '' };
    if (s.daily && s.last_sent.daily !== t.date && t.minutes >= at && t.minutes < at + WINDOW) {
      kind = 'daily';
      msg = { title: 'MoveMentor', body: "Remy has today's plan ready: about 30 minutes of chess." };
    } else if (s.warn && s.streak > 0 && s.last_trained === t.yesterday && s.last_sent.warn !== t.date && t.minutes >= WARN_AT && t.minutes < WARN_AT + WINDOW) {
      kind = 'warn';
      msg = { title: `🔥 Your ${s.streak}-day streak`, body: 'Train for 15 minutes before midnight to keep it going.' };
    }
    if (!kind) continue;
    try {
      await webpush.sendNotification(s.sub, JSON.stringify({ ...msg, tag: `movementor-${kind}`, url: './#/' }));
      await sb.from('push_subs').update({ last_sent: { ...s.last_sent, [kind]: t.date } }).eq('endpoint', s.endpoint);
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      // The browser dropped this subscription (app removed, permission taken back).
      if (code === 404 || code === 410) await sb.from('push_subs').delete().eq('endpoint', s.endpoint);
    }
  }
  return new Response(JSON.stringify({ sent }), { headers: { 'Content-Type': 'application/json' } });
});
