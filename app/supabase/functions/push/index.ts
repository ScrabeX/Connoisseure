// Edge Function "push": holt neue Mitteilungen ab und schickt sie über den Expo Push Service.
// Aufruf jede Minute durch private.cron_tick() (pg_net), nur wenn etwas wartet.
// Verify JWT ist aus; geschützt über den Header x-push-secret (Geheimnis liegt im Vault).
import { createClient } from "npm:@supabase/supabase-js@2";

// SUPABASE_SECRET_KEYS setzt Supabase selbst: ein JSON-Objekt mit den Schlüsseln nach Namen.
const db = createClient(Deno.env.get("SUPABASE_URL")!, JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default, {
  auth: { persistSession: false },
});

type Note = { id: string; user_id: string; title: string; body: string; data: Record<string, unknown> };

Deno.serve(async (req) => {
  const { data: ok } = await db.rpc("check_push_secret", { p_secret: req.headers.get("x-push-secret") });
  if (ok !== true) return new Response("nope", { status: 401 });

  const { data: notes, error } = await db.rpc("claim_notifications", { p_limit: 500 });
  if (error) return new Response(error.message, { status: 500 });
  if (!notes?.length) return Response.json({ sent: 0 });

  const users = [...new Set((notes as Note[]).map((n) => n.user_id))];
  const { data: devices, error: devErr } = await db.from("push_devices").select("user_id, expo_token").in("user_id", users);
  if (devErr) return new Response(devErr.message, { status: 500 });

  const messages = (notes as Note[]).flatMap((n) =>
    (devices ?? []).filter((d) => d.user_id === n.user_id).map((d) => ({
      to: d.expo_token,
      title: n.title,
      body: n.body,
      data: { ...n.data, notification_id: n.id },
      sound: "default",
    }))
  );

  const dead: string[] = [];
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(chunk),
    });
    const json = await res.json().catch(() => ({}));
    (json.data ?? []).forEach((t: { status: string; details?: { error?: string } }, j: number) => {
      if (t.status === "error" && t.details?.error === "DeviceNotRegistered") dead.push(chunk[j].to);
    });
  }
  if (dead.length) await db.from("push_devices").delete().in("expo_token", dead);

  return Response.json({ notes: notes.length, sent: messages.length, removed: dead.length });
});
