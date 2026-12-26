import { language, locale } from '@/lib/i18n';

export const longDay = (date: Date) => date.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
export const wheelDay = (date: Date) => date.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'long' });
export const shortDay = (date: Date) => date.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
/** „Mi., 16. Dez. 2026“ */
export const fullDay = (date: Date) => date.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
/** „Mi., 16. Dez. 2026“ ohne den Wochentag */
export const withoutWeekday = (day: string) => day.replace(/^\S+ /, '');
/** „6. Jan.“ */
export const dayMonth = (date: Date, where = locale()) => date.toLocaleDateString(where, { day: 'numeric', month: 'short' });
/** „Sonntag“ */
export const weekday = (date: Date) => date.toLocaleDateString(locale(), { weekday: 'long' });
export const clock = (date: Date) => date.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
/** „So., 20:00“ */
export const dayAndClock = (date: Date) => `${date.toLocaleDateString(locale(), { weekday: 'short' })}${language() === 'de' ? '.' : ''}, ${clock(date)}`;

export const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes());
export const withTime = (date: Date, hour: string, minute: string) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), Number(hour), Number(minute));

/** Auswahl für das Datumsrad: zwei Tage davor bis vier Wochen danach. */
export const daysAround = (date: Date) => Array.from({ length: 30 }, (_, i) => addDays(date, i - 2));
/** Auswahl für etwas, das schon war: die letzten sechzig Tage bis heute. */
export const daysUntil = (today: Date) => Array.from({ length: 60 }, (_, i) => addDays(today, i - 59));
export const hours = Array.from({ length: 13 }, (_, i) => String(11 + i));
export const minutes = ['00', '15', '30', '45'];
