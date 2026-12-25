// Edge Function "places": Restaurants und Städte suchen (places.ts). Die App ruft sie mit der Anmeldung der Person auf, z. B.
// supabase.functions.invoke("places", { body: { action: "search", q: "Osteria", lang: "de" } }).
// Verify JWT ist aus: Ob jemand angemeldet ist, prüft die Datenbank beim ersten Aufruf (place_request).
import { createClient } from "npm:@supabase/supabase-js@2";
import { geoapify } from "./geoapify.ts";
import { answer, type Rpc, RpcError } from "./places.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const key = (kind: string) => JSON.parse(Deno.env.get(`SUPABASE_${kind}_KEYS`)!).default;
const geoapifyKey = Deno.env.get("GEOAPIFY_KEY");
const map = geoapifyKey ? geoapify("https://api.geoapify.com", geoapifyKey) : null;

const rpc = (apiKey: string, headers = {}): Rpc => {
  const db = createClient(url, apiKey, { auth: { persistSession: false }, global: { headers } });
  return async (name, args) => {
    const { data, error } = await db.rpc(name, args);
    if (error) throw new RpcError(`${name}: ${error.message}`, error.code, error.hint);
    return data;
  };
};
const admin = rpc(key("SECRET"));

Deno.serve(async (req) => {
  const Authorization = req.headers.get("authorization");
  if (!Authorization) return Response.json({ error: "not_signed_in" }, { status: 401 });
  return answer(await req.json().catch(() => null), rpc(key("PUBLISHABLE"), { Authorization }), admin, map);
});
