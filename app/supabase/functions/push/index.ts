// Edge Function "push": verschickt wartende Mitteilungen über den Expo Push Service (send.ts).
// Aufruf durch private.push_now() (pg_net): sofort, wenn eine Mitteilung entsteht, und jede Minute, falls noch etwas wartet.
// Mit {"receipts": true} fragt sie stattdessen die Quittungen ab, das macht private.cron_receipts() alle 15 Minuten.
// Verify JWT ist aus; geschützt über den Header x-push-secret (Geheimnis liegt im Vault).
import { createClient } from "npm:@supabase/supabase-js@2";
import { checkReceipts, expoClient, type Rpc, sendDue } from "./send.ts";

// SUPABASE_SECRET_KEYS setzt Supabase selbst: ein JSON-Objekt mit den Schlüsseln nach Namen.
const db = createClient(Deno.env.get("SUPABASE_URL")!, JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default, {
  auth: { persistSession: false },
});
const rpc: Rpc = async (name, args) => {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
};
// Den Zugriffsschlüssel braucht es erst, wenn im Expo-Projekt „Enhanced Security for Push Notifications“ an ist.
const expo = expoClient("https://exp.host/--/api/v2/push", Deno.env.get("EXPO_ACCESS_TOKEN"));

Deno.serve(async (req) => {
  if (await rpc("check_push_secret", { p_secret: req.headers.get("x-push-secret") }) !== true) return new Response("nope", { status: 401 });
  const { receipts } = await req.json().catch(() => ({}));
  return Response.json(receipts === true ? await checkReceipts(rpc, expo) : await sendDue(rpc, expo));
});
