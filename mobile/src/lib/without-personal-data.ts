type Crumb = { category?: string; data?: Record<string, unknown> };

/** Was die App vor einem Absturz getan hat, ohne Persönliches: keine Konsole, und von Adressen nur der Teil vor dem Fragezeichen, denn dahinter stehen Namen, Suchwörter und Schlüssel. */
export function withoutPersonalData<T extends Crumb>(crumb: T): T | null {
  if (crumb.category === 'console') return null;
  const url = crumb.data?.url;
  return typeof url === 'string' ? { ...crumb, data: { ...crumb.data, url: url.split(/[?#]/)[0] } } : crumb;
}
