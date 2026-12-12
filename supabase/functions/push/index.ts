// Edge Function "push": verschickt Web-Push-Benachrichtigungen an die Gruppe.
//
// Wird von Datenbank-Triggern (pg_net) mit {type, id} aufgerufen, siehe
// supabase/migrations/20261210130000_push_notifications.sql.
// GET liefert den öffentlichen VAPID-Schlüssel, den die App zum Abonnieren braucht.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   VAPID_PRIVATE_KEY    privater Schlüssel als JWK (JSON), erzeugt mit tools/vapid-keys.html
//   PUSH_WEBHOOK_SECRET  zufälliger Text, identisch mit dem Vault-Secret push_webhook_secret
//   VAPID_SUBJECT        optional, Kontakt-URL oder mailto:, Standard ist die App-URL
// SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase automatisch bereit.
//
// Beim Deployen "Verify JWT" ausschalten: Die Trigger schicken kein JWT, sondern das Secret.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildPushHTTPRequest } from 'npm:@pushforge/builder@2';

type EventType = 'meal_created' | 'rotation' | 'rating_needed' | 'meal_completed';
type Subscription = { endpoint: string; member_id: string; p256dh: string; auth: string; events: string[] };
type Message = { title: string; body: string; url: string; tag: string };

const APP_URL = 'https://scrabex.github.io/Connoisseure/';
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
};

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

function privateJwk() {
  const raw = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!raw) throw new Error('VAPID_PRIVATE_KEY is missing');
  const { kty, crv, x, y, d } = JSON.parse(raw);
  return { kty, crv, x, y, d };
}

function base64UrlToBytes(value: string) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

function bytesToBase64Url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Öffentlicher Schlüssel im Format, das pushManager.subscribe erwartet (0x04 || x || y).
function publicKey() {
  const { x, y } = privateJwk();
  return bytesToBase64Url(new Uint8Array([4, ...base64UrlToBytes(x), ...base64UrlToBytes(y)]));
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

async function memberName(id: string | null) {
  if (!id) return null;
  const { data } = await supabase.from('members').select('display_name').eq('id', id ?? '').maybeSingle();
  return data?.display_name ?? null;
}

async function subscriptionsFor(event: EventType, { only, except }: { only?: string[]; except?: string | null } = {}) {
  if (only && only.length === 0) return [];
  let query = supabase.from('push_subscriptions').select('endpoint,member_id,p256dh,auth,events').contains('events', [event]);
  if (only) query = query.in('member_id', only);
  if (except) query = query.neq('member_id', except);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Subscription[];
}

async function send(subscriptions: Subscription[], messageFor: (sub: Subscription) => Message) {
  const jwk = privateJwk();
  const subject = Deno.env.get('VAPID_SUBJECT') || APP_URL;
  const results = await Promise.allSettled(subscriptions.map(async (sub) => {
    const { endpoint, headers, body } = await buildPushHTTPRequest({
      privateJWK: jwk,
      subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      message: { payload: messageFor(sub), adminContact: subject, options: { ttl: 60 * 60 * 12, urgency: 'normal' } },
    });
    const response = await fetch(endpoint, { method: 'POST', headers, body });
    // Abgelaufene oder abgemeldete Geräte aufräumen.
    if (response.status === 404 || response.status === 410) {
      await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    } else if (!response.ok) {
      throw new Error(`${response.status} ${await response.text()}`);
    }
    return response.status;
  }));
  const failed = results.filter((result) => result.status === 'rejected') as PromiseRejectedResult[];
  failed.forEach((result) => console.error('push failed', result.reason));
  return { sent: results.length - failed.length, failed: failed.length };
}

async function handle(type: string, id: string | null) {
  switch (type) {
    case 'test': {
      const { data } = await supabase.from('push_subscriptions').select('endpoint,member_id,p256dh,auth,events').eq('endpoint', id ?? '');
      return send((data ?? []) as Subscription[], () => ({
        title: 'Connoisseure',
        body: 'Benachrichtigungen funktionieren auf diesem Gerät.',
        url: './#dashboard',
        tag: 'test',
      }));
    }
    case 'meal_created': {
      const { data: meal } = await supabase.from('meals').select('id,restaurant_name,creator_member_id,is_neutral').eq('id', id ?? '').maybeSingle();
      if (!meal) return { sent: 0 };
      const { data: fromRotation } = await supabase.from('rotation_entries').select('id').eq('meal_id', meal.id).limit(1);
      if (fromRotation?.length) return { sent: 0 };
      const creator = await memberName(meal.creator_member_id);
      return send(await subscriptionsFor('meal_created', { except: meal.creator_member_id }), () => ({
        title: '🍕 Bonusrunde!',
        body: `${creator ?? 'Jemand'} hat eine Extra-Fressung im ${meal.restaurant_name} angelegt.`,
        url: `./#details/${meal.id}`,
        tag: `meal-${meal.id}`,
      }));
    }
    // Rotation: neue Bewerbungsphase, Rotation startet, Live-Ziehung offen, Ergebnis, Meldung zum Bestätigen.
    // Die Rotations-Tabellen sind für die App gesperrt; die Function liest sie mit dem Service-Key.
    case 'rotation_collecting': {
      const { data: rotation } = await supabase.from('rotations').select('id,number').eq('id', id ?? '').maybeSingle();
      if (!rotation) return { sent: 0 };
      return send(await subscriptionsFor('rotation'), () => ({
        title: `🍽 Rotation ${rotation.number} ist eröffnet!`,
        body: 'Her mit deinem Geheimtipp. Keiner sieht ihn, bis alle abgegeben haben.',
        url: './#dashboard',
        tag: `rotation-${rotation.id}`,
      }));
    }
    case 'rotation_deadline': {
      // id = "<rotation>:<2d|1d|2h|1h|30m>"; erinnert nur, wer noch keinen Vorschlag abgegeben hat.
      const [rotationId, stage] = (id ?? '').split(':');
      const { data: rotation } = await supabase.from('rotations').select('id,number,status,submit_until').eq('id', rotationId).maybeSingle();
      if (!rotation || rotation.status !== 'collecting' || !rotation.submit_until) return { sent: 0 };
      const [{ data: active }, { data: entries }] = await Promise.all([
        supabase.from('members').select('id').eq('is_active', true),
        supabase.from('rotation_entries').select('member_id').eq('rotation_id', rotation.id),
      ]);
      const submitted = new Set((entries ?? []).map((entry) => entry.member_id));
      const missing = (active ?? []).map((member) => member.id).filter((memberId) => !submitted.has(memberId));
      if (!missing.length) return { sent: 0 };
      const deadline = new Date(rotation.submit_until);
      const until = `${deadline.toLocaleDateString('de-DE', { weekday: 'short', timeZone: 'Europe/Berlin' })}, ${deadline.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })} Uhr`;
      const texts: Record<string, [string, string]> = {
        '2d': ['⏳ Noch 2 Tage, Feinschmecker', `Dein Vorschlag fehlt noch. Bis ${until}.`],
        '1d': ['🕰 Morgen ist Schluss', `Ohne Vorschlag kein Losglück. Bis ${until}.`],
        '2h': ['🔥 Noch 2 Stunden!', 'Der Topf wartet auf dich.'],
        '1h': ['🚨 Noch 1 Stunde!', 'Jetzt aber hopp, Restaurant rein.'],
        '30m': ['😱 30 Minuten!', 'Letzte Chance, sonst entscheiden die anderen.'],
      };
      const [title, body] = texts[stage] ?? texts['2d'];
      return send(await subscriptionsFor('rotation', { only: missing }), () => ({
        title,
        body,
        url: './#dashboard',
        tag: `rotation-deadline-${rotation.id}`,
      }));
    }
    case 'rotation_started': {
      const { data: rotation } = await supabase.from('rotations').select('id,number').eq('id', id ?? '').maybeSingle();
      if (!rotation) return { sent: 0 };
      return send(await subscriptionsFor('rotation'), () => ({
        title: '🎲 Der Topf ist voll!',
        body: 'Alle Vorschläge sind drin und jetzt sichtbar. Bald wird gezogen.',
        url: './#dashboard',
        tag: `rotation-${rotation.id}`,
      }));
    }
    case 'rotation_draw_open': {
      const { data: draw } = await supabase.from('rotation_draws').select('id,opened_by_member_id').eq('id', id ?? '').maybeSingle();
      if (!draw) return { sent: 0 };
      const opener = await memberName(draw.opened_by_member_id);
      return send(await subscriptionsFor('rotation', { except: draw.opened_by_member_id }), () => ({
        title: 'Live-Ziehung',
        body: `${opener ?? 'Jemand'} hat die Ziehung geöffnet. Seid ihr zusammen? Tipp auf „Bin dabei“.`,
        url: './#dashboard',
        tag: `draw-${draw.id}`,
      }));
    }
    case 'rotation_drawn': {
      const { data: draw } = await supabase.from('rotation_draws').select('id,drawn_entry_id,drawn_by_member_id').eq('id', id ?? '').maybeSingle();
      if (!draw?.drawn_entry_id) return { sent: 0 };
      const { data: entry } = await supabase.from('rotation_entries').select('member_id,restaurant_name,meal_id').eq('id', draw.drawn_entry_id).maybeSingle();
      if (!entry) return { sent: 0 };
      const name = await memberName(entry.member_id);
      // Wer gezogen hat, sieht das Ergebnis schon in der App; es sei denn, die Person hat sich selbst gezogen.
      const except = draw.drawn_by_member_id !== entry.member_id ? draw.drawn_by_member_id : null;
      return send(await subscriptionsFor('rotation', { except }), (sub) => ({
        title: sub.member_id === entry.member_id ? '🎉 Du bist dran!' : `🎯 ${name ?? 'Jemand'} hat’s getroffen!`,
        body: sub.member_id === entry.member_id
          ? `${entry.restaurant_name} wurde gezogen. Ab ans Telefon und reservieren!`
          : `Es geht ins ${entry.restaurant_name}. ${name ?? 'Die Person'} kümmert sich um den Tisch.`,
        url: entry.meal_id ? `./#details/${entry.meal_id}` : './#dashboard',
        tag: `draw-${draw.id}`,
      }));
    }
    case 'rotation_report': {
      const { data: report } = await supabase.from('rotation_reports').select('id,kind,entry_id,reported_by_member_id').eq('id', id ?? '').maybeSingle();
      if (!report) return { sent: 0 };
      const { data: entry } = await supabase.from('rotation_entries').select('restaurant_name').eq('id', report.entry_id).maybeSingle();
      const reporter = await memberName(report.reported_by_member_id);
      const what = report.kind === 'no_table' ? 'hat Ruhetag oder keinen Tisch frei' : report.kind === 'closed' ? 'gibt es nicht mehr' : 'passt nicht';
      return send(await subscriptionsFor('rotation', { except: report.reported_by_member_id }), () => ({
        title: '🤔 Kurz abstimmen, bitte',
        body: `${reporter ?? 'Jemand'} sagt: ${entry?.restaurant_name ?? 'Das Restaurant'} ${what}. Stimmst du zu?`,
        url: './#dashboard',
        tag: `report-${report.id}`,
      }));
    }
    case 'meal_confirmed': {
      const { data: meal } = await supabase.from('meals').select('id,restaurant_name,creator_member_id').eq('id', id ?? '').maybeSingle();
      if (!meal) return { sent: 0 };
      const organizer = await memberName(meal.creator_member_id);
      return send(await subscriptionsFor('rotation', { except: meal.creator_member_id }), () => ({
        title: '📞 Der Tisch steht!',
        body: `${organizer ?? 'Jemand'} hat bei ${meal.restaurant_name} reserviert. Haltet euch bereit.`,
        url: './#dashboard',
        tag: `confirmed-${meal.id}`,
      }));
    }
    case 'rating_needed': {
      const { data: meal } = await supabase.from('meals').select('id,restaurant_name').eq('id', id ?? '').maybeSingle();
      if (!meal) return { sent: 0 };
      const { data: participants } = await supabase.from('meal_participants').select('member_id').eq('meal_id', meal.id);
      return send(await subscriptionsFor('rating_needed', { only: (participants ?? []).map((p) => p.member_id) }), () => ({
        title: '🍴 Messer gewetzt?',
        body: `${meal.restaurant_name} läuft. Zeig, was für ein Kritiker du bist.`,
        url: `./#details/${meal.id}`,
        tag: `rate-${meal.id}`,
      }));
    }
    case 'meal_completed': {
      const { data: meal } = await supabase.from('meals').select('id,restaurant_name').eq('id', id ?? '').maybeSingle();
      if (!meal) return { sent: 0 };
      return send(await subscriptionsFor('meal_completed'), () => ({
        title: '🏆 Das Urteil ist gefallen!',
        body: `Alle haben ${meal.restaurant_name} bewertet. Wie hat es abgeschnitten?`,
        url: `./#details/${meal.id}`,
        tag: `meal-${meal.id}`,
      }));
    }
    case 'rating_reminder': {
      const cutoff = new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString();
      const { data: running } = await supabase.from('meals').select('id,restaurant_name').eq('status', 'running').lt('started_at', cutoff);
      if (!running?.length) return { sent: 0 };
      const mealIds = running.map((meal) => meal.id);
      const [{ data: participants }, { data: rated }] = await Promise.all([
        supabase.from('meal_participants').select('meal_id,member_id').in('meal_id', mealIds),
        supabase.from('ratings').select('meal_id,member_id').in('meal_id', mealIds),
      ]);
      const done = new Set((rated ?? []).map((r) => `${r.meal_id}:${r.member_id}`));
      const openByMember = new Map<string, typeof running>();
      for (const p of participants ?? []) {
        if (done.has(`${p.meal_id}:${p.member_id}`)) continue;
        const meal = running.find((m) => m.id === p.meal_id)!;
        openByMember.set(p.member_id, [...(openByMember.get(p.member_id) ?? []), meal]);
      }
      const subs = await subscriptionsFor('rating_needed', { only: [...openByMember.keys()] });
      return send(subs, (sub) => {
        const open = openByMember.get(sub.member_id)!;
        return {
          title: '👀 Da fehlt noch was …',
          body: open.length === 1
            ? `${open[0].restaurant_name} wartet auf dein Urteil.`
            : `${open.length} Fressungen warten auf dein Urteil.`,
          url: open.length === 1 ? `./#details/${open[0].id}` : './#dashboard',
          tag: 'rating-reminder',
        };
      });
    }
    default:
      throw new Error(`Unknown event type: ${type}`);
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    if (request.method === 'GET') return json({ publicKey: publicKey() });
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const secret = Deno.env.get('PUSH_WEBHOOK_SECRET');
    if (!secret || request.headers.get('x-push-secret') !== secret) return json({ error: 'Unauthorized' }, 401);

    const { type, id } = await request.json();
    const result = await handle(String(type), id == null ? null : String(id));
    console.log(type, id, result);
    return json(result);
  } catch (error) {
    console.error(error);
    return json({ error: String((error as Error)?.message ?? error) }, 500);
  }
});
