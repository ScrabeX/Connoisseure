// Edge Function "delete-account": löscht das eigene Konto (account.ts). Die App ruft sie mit der Anmeldung der Person auf:
// supabase.functions.invoke("delete-account", { body: { apple_code } }), apple_code nur bei Apple-Konten, frisch geholt.
// Verify JWT ist aus: Die Anmeldung prüft Supabase Auth in providers(), gelöscht wird mit den Rechten der Person.
// Secrets für Apple: APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (Inhalt der .p8-Datei), APPLE_CLIENT_ID. Ohne sie geht alles andere trotzdem.
import { createClient } from "npm:@supabase/supabase-js@2";
import { deleteAccount } from "./account.ts";
import { appleRevoke } from "./apple.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const publishable = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")!).default;
const [teamId, keyId, privateKey, clientId] = ["TEAM_ID", "KEY_ID", "PRIVATE_KEY", "CLIENT_ID"].map((name) => Deno.env.get(`APPLE_${name}`));
const revoke = teamId && keyId && privateKey && clientId ? appleRevoke("https://appleid.apple.com", { teamId, keyId, privateKey, clientId }) : null;

Deno.serve(async (req) => {
  const Authorization = req.headers.get("authorization") ?? "";
  const db = createClient(url, publishable, { auth: { persistSession: false }, global: { headers: { Authorization } } });
  return deleteAccount(await req.json().catch(() => null), {
    async providers() {
      const { data, error } = await db.auth.getUser(Authorization.replace(/^Bearer /i, ""));
      if (data.user) return data.user.app_metadata.providers ?? [];
      if (error && error.status !== 401 && error.status !== 403 && error.name !== "AuthSessionMissingError") throw error; // Auth antwortet nicht
      return null;
    },
    async remove() {
      const { error } = await db.rpc("delete_my_account");
      if (error) throw new Error(`delete_my_account: ${error.message}`);
    },
  }, revoke);
});
