// Verschickt, was in der Datenbank wartet, über den Expo Push Service und fragt später die Quittungen ab.
// Wann wiederholt wird und wann Schluss ist, entscheidet die Datenbank (push_result, receipts_result).

/** Eine Zeile aus claim_notifications: fertig zum Verschicken, mit höchstens 10 Geräten. */
export type Note = {
  id: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  tokens: string[];
  badge: number;
  expires_at: string;
};
type Receipt = { status: "ok" | "error"; id?: string; details?: { error?: string } };

/** Ruft eine Funktion der Datenbank auf und wirft bei einem Fehler. */
// deno-lint-ignore no-explicit-any
export type Rpc = (name: string, args?: Record<string, unknown>) => Promise<any>;
/** Fragt Expo. status 0 heißt: nicht erreichbar. */
// deno-lint-ignore no-explicit-any
export type Expo = (path: "send" | "getReceipts", body: unknown) => Promise<{ status: number; data?: any; errors?: { code?: string }[] }>;

const MAX_MESSAGES = 100; // so viele nimmt Expo je Aufruf

export const expoClient = (url: string, accessToken?: string): Expo => async (path, body) => {
  try {
    const res = await fetch(`${url}/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    return { ...await res.json().catch(() => ({})), status: res.status };
  } catch {
    return { status: 0 };
  }
};

const logErrors = (what: string, errors: (string | undefined)[]) => {
  if (errors.length) console.error(`${what}: ${errors.length}x`, [...new Set(errors)].join(", "));
};

/** Holt ab und verschickt, bis nichts mehr fällig ist. Zählt Mitteilungen, nicht Geräte. */
export async function sendDue(rpc: Rpc, expo: Expo) {
  const total = { sent: 0, failed: 0 };

  async function send(batch: Note[]): Promise<void> {
    const messages = batch.flatMap((n) =>
      n.tokens.map((to) => ({
        to,
        title: n.title,
        body: n.body,
        data: n.data,
        sound: "default",
        priority: "high",
        badge: n.badge,
        expiration: Math.floor(Date.parse(n.expires_at) / 1000),
      }))
    );
    const res = await expo("send", messages);
    const p_ids = batch.map((n) => n.id);

    // 400: eine der Nachrichten ist kaputt oder ein Gerät gehört zu einer anderen App. Einzeln finden, damit die anderen ankommen.
    if (res.status === 400 && batch.length > 1) {
      const middle = Math.ceil(batch.length / 2);
      await send(batch.slice(0, middle));
      return send(batch.slice(middle));
    }
    if (res.status !== 200 || !Array.isArray(res.data)) {
      logErrors(`Expo antwortet mit ${res.status}`, (res.errors ?? [{}]).map((e) => e.code));
      total.failed += batch.length;
      return rpc("push_result", { p_ids, p_ok: res.status === 400 });
    }

    const tickets: Receipt[] = res.data;
    const dead = messages.filter((_, i) => tickets[i]?.details?.error === "DeviceNotRegistered").map((m) => m.to);
    logErrors("Expo lehnt ab", tickets.flatMap((t) => t.status === "error" && t.details?.error !== "DeviceNotRegistered" ? [t.details?.error] : []));
    total.sent += batch.length;
    return rpc("push_result", {
      p_ids,
      p_ok: true,
      p_tickets: Object.fromEntries(tickets.flatMap((t, i) => t.id ? [[t.id, messages[i].to]] : [])),
      p_dead: dead,
    });
  }

  for (;;) {
    const notes: Note[] = await rpc("claim_notifications", { p_limit: 500 });
    if (!notes.length) return total;
    let batch: Note[] = [];
    let size = 0;
    for (const n of notes) {
      if (size + n.tokens.length > MAX_MESSAGES) {
        await send(batch);
        batch = [];
        size = 0;
      }
      batch.push(n);
      size += n.tokens.length;
    }
    await send(batch);
  }
}

/** Fragt ab, was aus den Pushs von vor mindestens 15 Minuten geworden ist. */
export async function checkReceipts(rpc: Rpc, expo: Expo) {
  const ids: string[] = await rpc("claim_receipts");
  if (!ids.length) return { checked: 0, dead: 0 };
  const res = await expo("getReceipts", { ids });
  if (res.status !== 200 || !res.data) {
    logErrors(`Expo antwortet mit ${res.status}`, (res.errors ?? [{}]).map((e) => e.code));
    return { checked: 0, dead: 0 };
  }
  const receipts: [string, Receipt][] = Object.entries(res.data);
  const dead = receipts.filter(([, r]) => r.details?.error === "DeviceNotRegistered").map(([id]) => id);
  logErrors("Nicht zugestellt", receipts.flatMap(([, r]) => r.status === "error" && r.details?.error !== "DeviceNotRegistered" ? [r.details?.error] : []));
  await rpc("receipts_result", { p_tickets: receipts.map(([id]) => id), p_dead: dead });
  return { checked: receipts.length, dead: dead.length };
}
