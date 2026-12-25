// Edge Function „copy-photos“, nur für den Umzug und nur im NEUEN Projekt: holt Fotos über die Links von „sign-photos“ und legt sie ab.
// Verify JWT ist aus, geschützt über den Header x-push-secret wie die Function „push“. Nach dem Umzug wieder löschen.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default, { auth: { persistSession: false } });

/** Nimmt [{ url, to }]. Nochmal aufrufen schadet nicht. */
Deno.serve(async (req) => {
  const { data: ok } = await db.rpc("check_push_secret", { p_secret: req.headers.get("x-push-secret") });
  if (ok !== true) return new Response("nope", { status: 401 });
  const failed: string[] = [];
  const files: { url: string; to: string }[] = await req.json();
  for (const { url, to } of files) {
    const file = await fetch(url);
    const { error } = file.ok ? await db.storage.from("photos").upload(to, await file.blob(), { contentType: "image/jpeg", upsert: true }) : { error: new Error(`${file.status}`) };
    if (error) failed.push(`${to}: ${error.message}`);
  }
  return Response.json({ copied: files.length - failed.length, failed }, { status: failed.length ? 500 : 200 });
});
