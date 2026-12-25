// Beantwortet die Anfragen der App: suchen, auswählen, Adresse zu Punkt, Städte. Der Kartendienst dahinter lässt sich wechseln, ohne
// dass jemand die App aktualisieren muss.
import { MapDown, type MapPlace, type MapService } from "./geoapify.ts";

/** Fehler der Datenbank. key ist unser Schlüssel (private.fail). */
export class RpcError extends Error {
  constructor(message: string, readonly code?: string, readonly key?: string) {
    super(message);
  }
}
// deno-lint-ignore no-explicit-any
export type Rpc = (name: string, args?: Record<string, unknown>) => Promise<any>;
type OwnPlace = MapPlace & { place_id: string; manual: boolean };

const problem = (status: number, error: string, data?: unknown) => Response.json({ error, data }, { status });
const invalid = (field: string) => problem(400, "invalid_value", { field });
const text = (x: unknown) => typeof x === "string" ? x.trim().slice(0, 200) : "";
const isPoint = (p: { lat?: unknown; lng?: unknown }): p is { lat: number; lng: number } => Number.isFinite(p.lat) && Number.isFinite(p.lng);

/** Entfernung in Metern, null ohne Punkt. */
function distance(a: { lat: number; lng: number } | null, b: { lat: number; lng: number }) {
  if (!a || !isPoint(b)) return null;
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.sqrt(h)));
}

/** user ruft die Datenbank mit der Anmeldung der Person auf, admin mit allen Rechten. Ohne map (noch kein Schlüssel) gilt die Karte als nicht erreichbar. */
export async function answer(body: unknown, user: Rpc, admin: Rpc, map: MapService | null): Promise<Response> {
  const input = (body ?? {}) as Record<string, unknown>;
  const [action, q, ref, address] = [input.action, text(input.q), text(input.ref), text(input.address)];
  const lang = /^[a-z]{2}$/.test(String(input.lang)) ? String(input.lang) : "de";
  if (!["search", "pick", "locate", "city"].includes(String(action))) return invalid("action");
  if (action === "search" && q.length < 3 || action === "city" && q.length < 2) return invalid("q");
  if (action === "pick" && !ref) return invalid("ref");
  if (action === "locate" && !address) return invalid("address");

  try {
    // Erst die Datenbank: Sie prüft die Anmeldung und bremst
    const access = await user("place_request", action === "search" ? { p_action: action, p_q: q } : { p_action: action });
    if (access.state !== "ok") return problem(429, access.state);

    if (action === "search") {
      const near = isPoint(input) ? { lat: input.lat, lng: input.lng } : isPoint(access) ? { lat: access.lat, lng: access.lng } : null;
      const own: OwnPlace[] = access.places;
      const found = await ifUp(() => need(map).search(q, near, lang));
      // Von der Karte kommen alle OSM-Orte ohnehin, dann fehlen nur die von Hand
      const places = [...found ?? [], ...own.filter((p) => !found || p.manual)].map((p) => ({ ...p, distance: distance(near, p) }));
      places.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity) || 0); // Infinity - Infinity ist NaN
      return Response.json({ source: found ? "map" : "own", places });
    }
    if (action === "pick") {
      const found = await need(map).details(ref, lang);
      if (!found) return problem(404, "place_not_found");
      // Immer frisch vom Kartendienst und immer dieselbe Antwort: Ob es den Ort bei uns schon gab, könnte ein Los verraten
      const id = await admin("save_map_place", { p_ref: found.osm, p_place: found.place });
      return Response.json({ place: { id, ...found.place, manual: false } });
    }
    if (action === "locate") return Response.json({ point: await need(map).locate([address, text(input.city)].filter(Boolean).join(", "), lang) });
    return Response.json({ cities: await need(map).cities(q, lang) });
  } catch (e) {
    if (e instanceof MapDown) {
      console.error(e.message);
      return problem(502, "map_unavailable");
    }
    if (e instanceof RpcError && (e.key === "not_signed_in" || e.code === "42501" || e.code?.startsWith("PGRST3"))) return problem(401, "not_signed_in");
    throw e;
  }
}

function need(map: MapService | null): MapService {
  if (!map) throw new MapDown("Schlüssel für den Kartendienst fehlt");
  return map;
}
async function ifUp<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof MapDown)) throw e;
    console.error(e.message);
    return null;
  }
}
