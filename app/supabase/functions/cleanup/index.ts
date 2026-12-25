// Edge Function "cleanup": löscht Dateien, die niemand mehr braucht (cleanup.ts). private.cron_files() weckt sie, wenn etwas im
// Papierkorb liegt (private.file_trash). Verify JWT ist aus; geschützt über den Header x-push-secret wie die Function "push".
import { createClient } from "npm:@supabase/supabase-js@2";
import { emptyTrash } from "./cleanup.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default, { auth: { persistSession: false } });
const rpc = async (name: string, args = {}) => {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
};

Deno.serve(async (req) => {
  if (await rpc("check_push_secret", { p_secret: req.headers.get("x-push-secret") }) !== true) return new Response("nope", { status: 401 });
  return Response.json(await emptyTrash({ claim: () => rpc("claim_trash"), done: (ids) => rpc("trash_done", { p_ids: ids }) }, async (bucket, paths) => {
    const { error } = await db.storage.from(bucket).remove(paths);
    if (error) throw error;
  }));
});
