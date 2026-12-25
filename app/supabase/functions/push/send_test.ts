// Prüft das Verschicken gegen einen nachgebauten Expo-Server und eine nachgebaute Datenbank. Was die Datenbank mit den
// Ergebnissen macht (Wartezeiten, Aufgeben, Geräte löschen), prüft tests/inbox_push_test.sql.
// Aufruf: npx deno@2 test --allow-net=127.0.0.1 app/supabase/functions
import assert from "node:assert/strict";
import { checkReceipts, expoClient, type Note, sendDue } from "./send.ts";

type Request = { path: string; auth: string | null; body: any };
type Answer = { status?: number; body: unknown };

/** Startet den nachgebauten Expo-Server für einen Test. answer bekommt jede Anfrage und sagt, was zurückkommt. */
async function withExpo(answer: (r: Request) => Answer, run: (url: string, requests: Request[]) => Promise<void>) {
  const requests: Request[] = [];
  const server = Deno.serve({ port: 0, hostname: "127.0.0.1", onListen: () => {} }, async (req) => {
    const request = { path: new URL(req.url).pathname, auth: req.headers.get("authorization"), body: await req.json() };
    requests.push(request);
    const { status = 200, body } = answer(request);
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  });
  try {
    await run(`http://127.0.0.1:${server.addr.port}`, requests);
  } finally {
    await server.shutdown();
  }
}

/** Datenbank, die notes einmal herausgibt und sich merkt, was sie gesagt bekommt. */
function fakeDb(answers: Record<string, unknown[]>) {
  const calls: { name: string; args: any }[] = [];
  const rpc = (name: string, args: Record<string, unknown> = {}) => {
    calls.push({ name, args });
    return Promise.resolve(answers[name]?.shift() ?? (name.startsWith("claim_") ? [] : null));
  };
  return { rpc, results: (name: string) => calls.filter((c) => c.name === name).map((c) => c.args) };
}

const note = (id: string, tokens = [`ExponentPushToken[${id}]`]): Note => ({
  id, title: "⏰ Topf schließt morgen", body: "Runde Sache · Dein Vorschlag fehlt noch.", data: { target: "propose" }, tokens, badge: 3,
  expires_at: "2026-12-25T20:00:00.123+00:00",
});
const allOk = (r: Request): Answer => ({ body: { data: r.body.map((m: { to: string }) => ({ status: "ok", id: `karte-${m.to}` })) } });

Deno.test("eine Nachricht enthält Text, Zahl am Symbol und Ablauf", () =>
  withExpo(allOk, async (url, requests) => {
    const db = fakeDb({ claim_notifications: [[note("a")]] });
    assert.deepEqual(await sendDue(db.rpc, expoClient(url, "geheim")), { sent: 1, failed: 0 });
    assert.equal(requests[0].path, "/send");
    assert.equal(requests[0].auth, "Bearer geheim");
    assert.deepEqual(requests[0].body, [{
      to: "ExponentPushToken[a]", title: "⏰ Topf schließt morgen", body: "Runde Sache · Dein Vorschlag fehlt noch.", data: { target: "propose" },
      sound: "default", priority: "high", badge: 3, expiration: 1798228800,
    }]);
    assert.deepEqual(db.results("push_result"), [
      { p_ids: ["a"], p_ok: true, p_tickets: { "karte-ExponentPushToken[a]": "ExponentPushToken[a]" }, p_dead: [] },
    ]);
  }));

Deno.test("höchstens 100 Nachrichten je Aufruf, die Geräte einer Person bleiben zusammen", () =>
  withExpo(allOk, async (url, requests) => {
    const notes = Array.from({ length: 67 }, (_, i) => note(`${i}`, ["x", "y", "z"].map((d) => `ExponentPushToken[${i}${d}]`)));
    const db = fakeDb({ claim_notifications: [notes, [note("letzte")]] });
    assert.deepEqual(await sendDue(db.rpc, expoClient(url)), { sent: 68, failed: 0 });
    assert.deepEqual(requests.map((r) => r.body.length), [99, 99, 3, 1]);
    assert.equal(requests[0].auth, null);
    assert.equal(db.results("push_result").flatMap((r) => r.p_ids).length, 68);
  }));

Deno.test("abgemeldete Geräte werden gemeldet, die anderen bekommen ihre Quittung", () =>
  withExpo((r) => ({
    body: { data: r.body.map((m: { to: string }) => m.to.includes("weg")
      ? { status: "error", message: "…", details: { error: "DeviceNotRegistered" } } : { status: "ok", id: "karte" }) },
  }), async (url) => {
    const db = fakeDb({ claim_notifications: [[note("a", ["ExponentPushToken[weg]", "ExponentPushToken[da]"])]] });
    await sendDue(db.rpc, expoClient(url));
    assert.deepEqual(db.results("push_result"), [
      { p_ids: ["a"], p_ok: true, p_tickets: { karte: "ExponentPushToken[da]" }, p_dead: ["ExponentPushToken[weg]"] },
    ]);
  }));

for (const [name, answer] of [
  ["429", { status: 429, body: { errors: [{ code: "TOO_MANY_REQUESTS" }] } }],
  ["503 ohne JSON", { status: 503, body: "<html>" }],
  ["401", { status: 401, body: { errors: [{ code: "UNAUTHORIZED" }] } }],
  ["200 ohne Tickets", { body: {} }],
] as [string, Answer][]) {
  Deno.test(`${name}: später noch einmal, und zwar alle aus diesem Aufruf`, () =>
    withExpo(() => answer, async (url, requests) => {
      const db = fakeDb({ claim_notifications: [[note("a"), note("b")]] });
      assert.deepEqual(await sendDue(db.rpc, expoClient(url)), { sent: 0, failed: 2 });
      assert.equal(requests.length, 1);
      assert.deepEqual(db.results("push_result"), [{ p_ids: ["a", "b"], p_ok: false }]);
    }));
}

Deno.test("Expo nicht erreichbar: später noch einmal", async () => {
  const db = fakeDb({ claim_notifications: [[note("a")]] });
  assert.deepEqual(await sendDue(db.rpc, expoClient("http://127.0.0.1:1")), { sent: 0, failed: 1 });
  assert.deepEqual(db.results("push_result"), [{ p_ids: ["a"], p_ok: false }]);
});

Deno.test("eine kaputte Nachricht (400) hält die anderen nicht auf und wird nicht wiederholt", () =>
  withExpo((r) => r.body.some((m: { to: string }) => m.to.includes("kaputt")) ? { status: 400, body: { errors: [{ code: "VALIDATION_ERROR" }] } } : allOk(r),
    async (url) => {
      const db = fakeDb({ claim_notifications: [[note("a"), note("b"), note("kaputt"), note("d")]] });
      assert.deepEqual(await sendDue(db.rpc, expoClient(url)), { sent: 3, failed: 1 });
      const done = db.results("push_result");
      assert.deepEqual(done.flatMap((r) => r.p_ids).sort(), ["a", "b", "d", "kaputt"]);
      assert.ok(done.every((r) => r.p_ok), "erledigt, auch die kaputte");
    }));

Deno.test("Quittungen: abgemeldete Geräte melden, was noch keine Antwort hat, bleibt offen", () =>
  withExpo(() => ({
    body: { data: { gut: { status: "ok" }, weg: { status: "error", details: { error: "DeviceNotRegistered" } }, falsch: { status: "error", details: { error: "InvalidCredentials" } } } },
  }), async (url, requests) => {
    const db = fakeDb({ claim_receipts: [["gut", "weg", "falsch", "offen"]] });
    assert.deepEqual(await checkReceipts(db.rpc, expoClient(url)), { checked: 3, dead: 1 });
    assert.deepEqual(requests.map((r) => [r.path, r.body]), [["/getReceipts", { ids: ["gut", "weg", "falsch", "offen"] }]]);
    assert.deepEqual(db.results("receipts_result"), [{ p_tickets: ["gut", "weg", "falsch"], p_dead: ["weg"] }]);
  }));

Deno.test("Quittungen: antwortet Expo nicht, bleibt alles offen", () =>
  withExpo(() => ({ status: 500, body: "" }), async (url) => {
    const db = fakeDb({ claim_receipts: [["a"]] });
    assert.deepEqual(await checkReceipts(db.rpc, expoClient(url)), { checked: 0, dead: 0 });
    assert.deepEqual(db.results("receipts_result"), []);
  }));
