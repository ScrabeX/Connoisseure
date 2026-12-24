export const longDay = (date: Date) => date.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
export const wheelDay = (date: Date) => date.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });
export const shortDay = (date: Date) => date.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
/** „6. Jan.“ */
export const dayMonth = (date: Date) => date.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
/** „Sonntag“ */
export const weekday = (date: Date) => date.toLocaleDateString('de-DE', { weekday: 'long' });
export const clock = (date: Date) => date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
/** „So., 20:00“ */
export const dayAndClock = (date: Date) => `${date.toLocaleDateString('de-DE', { weekday: 'short' })}., ${clock(date)}`;

export const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes());
export const withTime = (date: Date, hour: string, minute: string) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), Number(hour), Number(minute));

/** Auswahl für das Datumsrad: zwei Tage davor bis vier Wochen danach. */
export const daysAround = (date: Date) => Array.from({ length: 30 }, (_, i) => addDays(date, i - 2));
export const hours = Array.from({ length: 13 }, (_, i) => String(11 + i));
export const minutes = ['00', '15', '30', '45'];
