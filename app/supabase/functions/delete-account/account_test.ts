// Prüft das Löschen gegen einen nachgebauten Apple-Server. Was dabei in der Datenbank verschwindet, prüft tests/accounts_test.sql.
// Aufruf: npx deno@2 test --allow-net=127.0.0.1 app/supabase/functions
import assert from "node:assert/strict";
import { deleteAccount } from "./account.ts";
import { appleRevoke } from "./apple.ts";

const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
const privateKey = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der)).replace(/(.{64})/g, "$1\n")}\n-----END PRIVATE KEY-----\n`;
const bytes = (part: string) => Uint8Array.from(atob(part.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

/** Löscht ein Konto und gibt Antwort, Anfragen an Apple und die Reihenfolge zurück. */
async function run(providers: string[] | null, body: unknown, { tokenStatus = 200, revokeStatus = 200, keys = true, key = privateKey } = {}) {
  const steps: string[] = [];
  const asked: Record<string, string>[] = [];
  const server = Deno.serve({ port: 0, hostname: "127.0.0.1", onListen: () => {} }, async (req) => {
    const path = new URL(req.url).pathname;
    steps.push(path);
    asked.push(Object.fromEntries(new URLSearchParams(await req.text())));
    if (path === "/auth/token") return Response.json(tokenStatus === 200 ? { refresh_token: "r-1", access_token: "a-1" } : { error: "invalid_grant" }, { status: tokenStatus });
    return new Response(null, { status: revokeStatus });
  });
  const log = console.error;
  console.error = () => {};
  try {
    const revoke = keys ? appleRevoke(`http://127.0.0.1:${server.addr.port}`, { teamId: "TEAM", keyId: "KEY", privateKey: key, clientId: "app.test" }) : null;
    const res = await deleteAccount(body, { providers: () => Promise.resolve(providers), remove: () => Promise.resolve(void steps.push("gelöscht")) }, revoke);
    return { status: res.status, body: await res.json(), steps, asked };
  } finally {
    console.error = log;
    await server.shutdown();
  }
}

Deno.test("Google oder Mail: einfach löschen", async () => {
  const { body, steps } = await run(["google", "email"], null);
  assert.deepEqual(body, { state: "deleted", apple: "none" });
  assert.deepEqual(steps, ["gelöscht"]);
});

Deno.test("Apple: erst die Verbindung lösen, dann löschen", async () => {
  const { body, steps, asked } = await run(["apple"], { apple_code: "c-1" });
  assert.deepEqual(body, { state: "deleted", apple: "revoked" });
  assert.deepEqual(steps, ["/auth/token", "/auth/revoke", "gelöscht"]);
  const { client_secret, ...token } = asked[0];
  assert.deepEqual(token, { client_id: "app.test", code: "c-1", grant_type: "authorization_code" });
  assert.deepEqual({ ...asked[1], client_secret: "" }, { client_id: "app.test", client_secret: "", token: "r-1", token_type_hint: "refresh_token" });
  const [head, claims, signature] = client_secret.split(".");
  assert.deepEqual(JSON.parse(atob(head)), { alg: "ES256", kid: "KEY" });
  const { iat, exp, ...rest } = JSON.parse(new TextDecoder().decode(bytes(claims)));
  assert.deepEqual(rest, { iss: "TEAM", aud: "https://appleid.apple.com", sub: "app.test" });
  assert.ok(exp > iat && Math.abs(iat - Date.now() / 1000) < 10);
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, bytes(signature), new TextEncoder().encode(`${head}.${claims}`)));
});

Deno.test("Apple macht nicht mit, der Code fehlt oder die Schlüssel fehlen: trotzdem löschen, und die App sagt, wie es von Hand geht", async () => {
  for (const [body, options] of [
    [{ apple_code: "alt" }, { tokenStatus: 400 }], [{ apple_code: "c" }, { revokeStatus: 500 }], [{ apple_code: "c" }, { key: "kaputt" }],
    [{ apple_code: "c" }, { keys: false }], [null, {}], [{ apple_code: 7 }, {}],
  ] as const) {
    const answer = await run(["apple", "email"], body, options);
    assert.deepEqual(answer.body, { state: "deleted", apple: "manual" });
    assert.equal(answer.steps.at(-1), "gelöscht");
  }
});

Deno.test("Ohne gültige Anmeldung passiert nichts", async () => {
  const { status, steps } = await run(null, { apple_code: "c" });
  assert.equal(status, 401);
  assert.deepEqual(steps, []);
});
