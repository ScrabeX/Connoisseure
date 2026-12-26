import { en } from './en.ts';

export type Language = 'de' | 'en';
/** Ein deutscher Text, zu dem es die englische Fassung in en.ts gibt. */
export type Key = keyof typeof en;

let current: Language = 'de';
export const language = () => current;
/** Nur settings/language.ts ruft das auf, damit sich dabei auch alles neu zeichnet. */
export const setLanguage = (next: Language) => (current = next);

/** Für Datum und Zahlen */
export const locale = () => (current === 'en' ? 'en-GB' : 'de-DE');

/**
 * Text in der gewählten Sprache: `t('Noch {count} im Topf', { count: 3 })`. Der deutsche Text ist der Schlüssel.
 * Heißt ein Wort auf Englisch je nach Stelle anders, steht nach „|“, welche gemeint ist: `t('Widerrufen|Zustand')`.
 * Erst beim Zeichnen aufrufen, nie in einer Konstante außerhalb einer Funktion: Die bliebe in der alten Sprache.
 */
export function t(text: Key, values: Record<string, string | number> = {}) {
  const sentence: string = current === 'en' ? en[text] : text.split('|')[0];
  return sentence.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]));
}
