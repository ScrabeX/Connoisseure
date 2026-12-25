// Edge Function „sign-photos“, nur für den Umzug und nur im ALTEN Projekt: gibt für Fotos der Web-App Links, die eine Stunde gelten.
// Verify JWT ist aus, geschützt über den Header x-push-secret wie die Function „push“ dort. Nach dem Umzug wieder löschen.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

/** Nimmt [{ from, to }] und gibt [{ url, to }] */
Deno.serve(async (req) => {
  const secret = Deno.env.get("PUSH_WEBHOOK_SECRET");
  if (!secret || req.headers.get("x-push-secret") !== secret) return new Response("nope", { status: 401 });
  const files: { from: string; to: string }[] = await req.json();
  const { data, error } = await db.storage.from("rating-photos").createSignedUrls(files.map((file) => file.from), 3600);
  const missing = data?.find((link) => link.error || !link.signedUrl);
  if (error || missing) return Response.json({ error: error?.message ?? `${missing?.path}: ${missing?.error}` }, { status: 500 });
  return Response.json(files.map((file, i) => ({ url: data![i].signedUrl, to: file.to })));
});
