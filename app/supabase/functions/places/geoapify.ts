// Der Kartendienst hinter der Suche: Geoapify, Daten von OpenStreetMap. Ein anderer Dienst braucht nur diese vier Funktionen.
// Doku: https://apidocs.geoapify.com/docs/geocoding/address-autocomplete/ und https://apidocs.geoapify.com/docs/place-details/

export type Point = { district: string | null; city: string | null; country: string | null; lat: number; lng: number };
export type MapPlace = Point & { name: string; address: string | null };
export type Details = MapPlace & { phone: string | null; website: string | null; opening_hours: string | null };
export type City = { name: string; region: string | null; country: string | null; lat: number; lng: number };
export type MapService = {
  search(q: string, near: { lat: number; lng: number } | null, lang: string): Promise<(MapPlace & { ref: string })[]>;
  /** osm ist die Nummer bei OSM, z. B. node/123. null: gibt es nicht. */
  details(ref: string, lang: string): Promise<{ osm: string; place: Details } | null>;
  locate(address: string, lang: string): Promise<Point | null>;
  cities(q: string, lang: string): Promise<City[]>;
};
/** Der Kartendienst antwortet nicht, nicht rechtzeitig oder mit etwas, das wir nicht verstehen. */
export class MapDown extends Error {}

// deno-lint-ignore no-explicit-any
type Raw = any;

// Wo man essen kann. Ohne Angabe bleibt es drin, sonst fehlt vielleicht genau das gesuchte.
const FOOD = /^(catering|accommodation|commercial\.food_and_drink)/;

const point = (r: Raw): Point => ({
  district: r.suburb ?? r.district ?? null,
  city: r.city ?? null,
  country: r.country_code?.toUpperCase() ?? null,
  lat: r.lat,
  lng: r.lon,
});
const place = (r: Raw): MapPlace => ({ name: r.name, address: r.street ? [r.street, r.housenumber].filter(Boolean).join(" ") : null, ...point(r) });

export function geoapify(url: string, apiKey: string): MapService {
  /** null: Der Dienst sagt, dass es das nicht gibt. */
  async function get(path: string, params: Record<string, string>): Promise<Raw> {
    let res: Response;
    try {
      res = await fetch(`${url}${path}?${new URLSearchParams({ ...params, apiKey })}`, { signal: AbortSignal.timeout(5_000) });
      if (res.ok) return await res.json();
      await res.body?.cancel();
    } catch (e) {
      // Ohne Adresse, denn darin steht der Schlüssel
      throw new MapDown(`Geoapify ${path}: ${(e as Error).name}`);
    }
    if (res.status === 400 || res.status === 404) return null;
    throw new MapDown(`Geoapify ${path}: ${res.status}`);
  }
  const geocode = async (path: string, params: Record<string, string>): Promise<Raw[]> => (await get(`/v1/geocode/${path}`, { ...params, format: "json" }))?.results ?? [];

  return {
    async search(text, near, lang) {
      const found = await geocode("autocomplete", { text, type: "amenity", ...(near && { bias: `proximity:${near.lng},${near.lat}` }), limit: "20", lang });
      return found.filter((r) => r.name && (!r.category || FOOD.test(r.category))).map((r) => ({ ref: r.place_id, ...place(r) }));
    },
    async details(id, lang) {
      const p = (await get("/v2/place-details", { id, features: "details", lang }))?.features?.[0]?.properties;
      const raw = p?.datasource?.raw;
      const kind = { n: "node", w: "way", r: "relation" }[raw?.osm_type as string];
      if (!p?.name || !kind || !raw.osm_id) return null;
      return {
        osm: `${kind}/${Math.abs(raw.osm_id)}`,
        place: { ...place(p), phone: p.contact?.phone ?? null, website: p.website ?? null, opening_hours: p.opening_hours ?? null },
      };
    },
    async locate(text, lang) {
      const [found] = await geocode("search", { text, limit: "1", lang });
      return found ? point(found) : null;
    },
    async cities(text, lang) {
      const found = await geocode("autocomplete", { text, type: "city", limit: "10", lang });
      return found.filter((r) => r.city).map((r) => ({ name: r.city, region: r.state ?? null, country: r.country ?? null, lat: r.lat, lng: r.lon }));
    },
  };
}
