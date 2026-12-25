import type { Revoke } from "./apple.ts";

export type Account = {
  /** Womit die Person angemeldet ist (apple, google, email). null: Die Anmeldung gilt nicht. */
  providers(): Promise<string[] | null>;
  remove(): Promise<void>;
};

/**
 * Löscht das Konto, bei Apple-Konten löst es vorher die Verbindung. Klappt das nicht, wird trotzdem gelöscht:
 * apple „manual“ heißt, die App zeigt, wie man die Verbindung in den iPhone-Einstellungen selbst löst.
 */
export async function deleteAccount(body: unknown, account: Account, revoke: Revoke | null): Promise<Response> {
  const providers = await account.providers();
  if (!providers) return Response.json({ error: "not_signed_in" }, { status: 401 });
  const code = (body as { apple_code?: unknown } | null)?.apple_code;
  let apple = "none";
  if (providers.includes("apple")) {
    apple = "manual";
    if (revoke && typeof code === "string" && code) {
      try {
        await revoke(code);
        apple = "revoked";
      } catch (e) {
        console.error(e instanceof Error ? e.message : e);
      }
    }
  }
  await account.remove();
  return Response.json({ state: "deleted", apple });
}
