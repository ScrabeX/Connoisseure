// Prüft die Suche gegen einen nachgebauten Kartendienst und eine nachgebaute Datenbank. Wer welche eigenen Orte findet und die
// Bremse prüft tests/places_test.sql.
// Aufruf: npx deno@2 test --allow-net=127.0.0.1 app/supabase/functions
import assert from "node:assert/strict";
import { geoapify } from "./geoapify.ts";
import { answer, type Rpc, RpcError } from "./places.ts";

const osteria = { place_id: "abc", name: "Osteria", street: "Lange Laube", housenumber: "18", suburb: "Mitte", city: "Hannover", country_code: "de", lat: 52.376, lon: 9.728, category: "catering.restaurant" };
const own = { place_id: "11", name: "Osteria Nonna", address: "Hof 3", district: null, city: "Hannover", lat: 52.4, lng: 9.73, manual: true };
const known = { place_id: "22", name: "Osteria Uno", address: null, district: null, city: "Berlin", lat: 52.52, lng: 13.4, manual: false };

/** Startet den nachgebauten Kartendienst, stellt eine Anfrage und gibt Antwort, Aufrufe der Datenbank und Anfragen an die Karte zurück. */
async function ask(body: unknown, { map = {} as unknown, status = 200, access = {} as Record<string, unknown>, key = "schluessel", rpcError = undefined as RpcError | undefined } = {}) {
  const asked: URL[] = [];
  const calls: [string, Record<string, unknown>][] = [];
  const server = Deno.serve({ port: 0, hostname: "127.0.0.1", onListen: () => {} }, (req) => {
    asked.push(new URL(req.url));
    return new Response(typeof map === "string" ? map : JSON.stringify(map), { status });
  });
  const user: Rpc = (name, args = {}) => {
    calls.push([name, args]);
    return rpcError ? Promise.reject(rpcError) : Promise.resolve({ state: "ok", lat: 52.37, lng: 9.73, places: [], ...access });
  };
  const admin: Rpc = (name, args = {}) => {
    calls.push([name, args]);
    return Promise.resolve("neu-oder-alt");
  };
  try {
    const res = await answer(body, user, admin, key ? geoapify(`http://127.0.0.1:${server.addr.port}`, key) : null);
    return { status: res.status, body: await res.json(), asked, calls };
  } finally {
    await server.shutdown();
  }
}

Deno.test("Suche: Karte und eigene Orte in einer Liste, nach Entfernung sortiert", async () => {
  const far = { ...osteria, place_id: "def", name: "Osteria Berlin", city: "Berlin", lat: 52.52, lon: 13.4 };
  const { status, body, asked, calls } = await ask({ action: "search", q: " Osteria ", lang: "en" }, { map: { results: [far, osteria] }, access: { places: [own, known] } });
  assert.equal(status, 200);
  assert.equal(body.source, "map");
  assert.deepEqual(body.places.map((p: { name: string }) => p.name), ["Osteria", "Osteria Nonna", "Osteria Berlin"]);
  assert.deepEqual(body.places[0], { ref: "abc", name: "Osteria", address: "Lange Laube 18", district: "Mitte", city: "Hannover", country: "DE", lat: 52.376, lng: 9.728, distance: 681 });
  assert.equal(body.places[1].place_id, "11");
  assert.deepEqual(calls, [["place_request", { p_action: "search", p_q: "Osteria" }]]);
  assert.equal(asked[0].pathname, "/v1/geocode/autocomplete");
  assert.deepEqual(Object.fromEntries(asked[0].searchParams), { text: "Osteria", type: "amenity", bias: "proximity:9.73,52.37", limit: "20", lang: "en", format: "json", apiKey: "schluessel" });
});

Deno.test("Suche: ein Standort geht vor der Heimatstadt, ohne beides bleibt die Reihenfolge der Karte", async () => {
  const there = await ask({ action: "search", q: "Osteria", lat: 52.52, lng: 13.4 }, { map: { results: [osteria] } });
  assert.equal(there.asked[0].searchParams.get("bias"), "proximity:13.4,52.52");
  const nowhere = await ask({ action: "search", q: "Osteria" }, { map: { results: [{ ...osteria, name: "Z" }, osteria] }, access: { lat: null, lng: null } });
  assert.equal(nowhere.asked[0].searchParams.has("bias"), false);
  assert.deepEqual(nowhere.body.places.map((p: { name: string }) => p.name), ["Z", "Osteria"]);
});

Deno.test("Suche: nur, wo man essen kann", async () => {
  const results = ["catering.pub", "religion.place_of_worship", "commercial.food_and_drink.bakery", "accommodation.hotel", "education.school", undefined].map((category, i) => ({ ...osteria, name: `Ort ${i}`, category }));
  const { body } = await ask({ action: "search", q: "Ort" }, { map: { results } });
  assert.deepEqual(body.places.map((p: { name: string }) => p.name), ["Ort 0", "Ort 2", "Ort 3", "Ort 5"]);
});

for (const [why, options] of Object.entries({ "antwortet mit 503": { status: 503 }, "lehnt den Schlüssel ab": { status: 401 }, "antwortet mit Unsinn": { map: "<html>" }, "hat noch keinen Schlüssel": { key: "" } })) {
  Deno.test(`Der Kartendienst ${why}: Die Suche geht in den eigenen Restaurants weiter und sagt das dazu`, async () => {
    const { status, body } = await ask({ action: "search", q: "Osteria" }, { ...options, access: { places: [known, own] } });
    assert.equal(status, 200);
    assert.equal(body.source, "own");
    assert.deepEqual(body.places.map((p: { name: string }) => p.name), ["Osteria Nonna", "Osteria Uno"]);
    const pick = await ask({ action: "pick", ref: "abc" }, options);
    assert.deepEqual([pick.status, pick.body], [502, { error: "map_unavailable" }]);
    assert.equal(pick.calls.some(([name]) => name === "save_map_place"), false);
  });
}

Deno.test("Auswählen: holt Telefon, Webseite und Zeiten und sagt nicht, ob es den Ort schon gab", async () => {
  const properties = { ...osteria, contact: { phone: "0511 123" }, website: "https://osteria.de", opening_hours: "Mo-Fr 12:00-22:00", datasource: { raw: { osm_id: 77, osm_type: "w" } } };
  const { status, body, asked, calls } = await ask({ action: "pick", ref: "abc" }, { map: { features: [{ properties }] } });
  const place = { name: "Osteria", address: "Lange Laube 18", district: "Mitte", city: "Hannover", country: "DE", lat: 52.376, lng: 9.728, phone: "0511 123", website: "https://osteria.de", opening_hours: "Mo-Fr 12:00-22:00" };
  assert.deepEqual([status, body], [200, { place: { id: "neu-oder-alt", ...place, manual: false } }]);
  assert.deepEqual(calls, [["place_request", { p_action: "pick" }], ["save_map_place", { p_ref: "way/77", p_place: place }]]);
  assert.equal(asked[0].pathname, "/v2/place-details");
  assert.equal(asked[0].searchParams.get("id"), "abc");
});

Deno.test("Auswählen: Was es nicht gibt oder nicht aus OSM kommt, wird nicht angelegt", async () => {
  for (const options of [{ map: { features: [] } }, { map: { features: [{ properties: osteria }] } }, { status: 400, map: { message: "bad id" } }]) {
    const { status, body, calls } = await ask({ action: "pick", ref: "weg" }, options);
    assert.deepEqual([status, body, calls.length], [404, { error: "place_not_found" }, 1]);
  }
});

Deno.test("Adresse zu Punkt und Stadtteil, für Orte von Hand", async () => {
  const { body, asked } = await ask({ action: "locate", address: "Lange Laube 18", city: "Hannover" }, { map: { results: [{ ...osteria, name: undefined }] } });
  assert.deepEqual(body, { point: { district: "Mitte", city: "Hannover", country: "DE", lat: 52.376, lng: 9.728 } });
  assert.equal(asked[0].searchParams.get("text"), "Lange Laube 18, Hannover");
  assert.deepEqual((await ask({ action: "locate", address: "Nirgendwo 1", city: "" }, { map: { results: [] } })).body, { point: null });
});

Deno.test("Städte für die Heimatstadt", async () => {
  const { body, asked } = await ask({ action: "city", q: "Han" }, { map: { results: [{ city: "Hannover", state: "Niedersachsen", country: "Deutschland", lat: 52.37, lon: 9.73 }] } });
  assert.deepEqual(body, { cities: [{ name: "Hannover", region: "Niedersachsen", country: "Deutschland", lat: 52.37, lng: 9.73 }] });
  assert.equal(asked[0].searchParams.get("type"), "city");
});

Deno.test("Zu oft, nicht angemeldet und falsche Angaben", async () => {
  const slow = await ask({ action: "search", q: "Osteria" }, { access: { state: "slow_down" } });
  assert.deepEqual([slow.status, slow.body, slow.asked.length], [429, { error: "slow_down" }, 0]);
  for (const rpcError of [new RpcError("JWT expired", "PGRST303"), new RpcError("permission denied", "42501"), new RpcError("Bitte melde dich zuerst an.", "P0001", "not_signed_in")]) {
    const out = await ask({ action: "search", q: "Osteria" }, { rpcError });
    assert.deepEqual([out.status, out.body, out.asked.length], [401, { error: "not_signed_in" }, 0]);
  }
  for (const [body, field] of [[{ action: "search", q: "Os" }, "q"], [{ action: "search" }, "q"], [{ action: "city", q: "H" }, "q"], [{ action: "pick" }, "ref"], [{ action: "locate", city: "Hannover" }, "address"], [{ action: "kaufen" }, "action"], [null, "action"]] as const) {
    const out = await ask(body);
    assert.deepEqual([out.status, out.body, out.calls.length], [400, { error: "invalid_value", data: { field } }, 0]);
  }
  await assert.rejects(ask({ action: "search", q: "Osteria" }, { rpcError: new RpcError("Datenbank weg", "57P01") }), /Datenbank weg/);
});
