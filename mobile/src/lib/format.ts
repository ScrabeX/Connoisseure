import { language, locale } from './i18n.ts';

export function formatScore(score: number) {
  return score.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** „1 Los“, „3 Lose“. Auf Englisch klein, nur das Golden Ticket ist ein Name. */
export function plural(count: number, one: string, many: string) {
  const word = count === 1 ? one : many;
  return `${count} ${language() === 'en' && !word.startsWith('Golden') ? word.toLowerCase() : word}`;
}

const words = {
  de: ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben'],
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'],
};
/** „drei“, ab acht in Ziffern */
export const inWords = (count: number) => words[language()][count] ?? String(count);

/** „nel321qx“ wird zu „NEL3 21QX“. */
export function formatCode(text: string) {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8).replace(/^(.{4})(?=.)/, '$1 ');
}

export function formatDate(value: string | null, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) {
  const date = new Date(value ?? '');
  return Number.isNaN(date.getTime()) ? 'Datum unbekannt' : date.toLocaleDateString('de-DE', options);
}

export function relativeTime(value: string, now = new Date()) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const startOfDay = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days <= 0) return 'heute';
  if (days === 1) return 'gestern';
  if (days < 7) return `vor ${days} Tagen`;
  if (days < 14) return 'letzte Woche';
  return formatDate(value, { day: 'numeric', month: 'short', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
