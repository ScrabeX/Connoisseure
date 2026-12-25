// Löst die Verbindung zu „Mit Apple anmelden“. Apple verlangt das, wenn jemand das Konto in der App löscht.
// Doku: https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens
export type AppleKeys = { teamId: string; keyId: string; privateKey: string; clientId: string };
/** Löst die Verbindung mit einem frischen Code aus der App. Wirft, wenn Apple nicht mitmacht. */
export type Revoke = (code: string) => Promise<void>;

const b64url = (data: string | ArrayBuffer) =>
  btoa(typeof data === "string" ? data : String.fromCharCode(...new Uint8Array(data))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

/** Der Ausweis gegenüber Apple: ein kurz gültiges JWT, unterschrieben mit dem Schlüssel aus dem Entwicklerkonto (.p8). */
async function clientSecret({ teamId, keyId, privateKey, clientId }: AppleKeys, now = Math.floor(Date.now() / 1000)) {
  const der = Uint8Array.from(atob(privateKey.replace(/-----[^-]+-----|\s|\\n/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const text = `${b64url(JSON.stringify({ alg: "ES256", kid: keyId }))}.${
    b64url(JSON.stringify({ iss: teamId, iat: now, exp: now + 300, aud: "https://appleid.apple.com", sub: clientId }))
  }`;
  return `${text}.${b64url(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(text)))}`;
}

export function appleRevoke(base: string, keys: AppleKeys): Revoke {
  const post = async (path: string, fields: Record<string, string>) => {
    const res = await fetch(base + path, { method: "POST", body: new URLSearchParams(fields), signal: AbortSignal.timeout(8000) });
    const text = await res.text();
    if (!res.ok) throw new Error(`Apple ${path}: ${res.status} ${text.slice(0, 200)}`);
    return text;
  };
  return async (code) => {
    const who = { client_id: keys.clientId, client_secret: await clientSecret(keys) };
    const { refresh_token } = JSON.parse(await post("/auth/token", { ...who, code, grant_type: "authorization_code" }));
    if (!refresh_token) throw new Error("Apple /auth/token: kein refresh_token");
    await post("/auth/revoke", { ...who, token: refresh_token, token_type_hint: "refresh_token" });
  };
}
