// Der Prototyp spielt im Dezember 2026, passend zum Design.

const day = (month: number, date: number) => new Date(2026, month - 1, date);

export const wheelDay = (date: Date) => date.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });
export const longDay = (date: Date) => date.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDay = (date: Date) => date.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
export const clock = (date: Date) => date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

/** Vier Wochen ab dem 14. Dezember. */
export const days = Array.from({ length: 28 }, (_, i) => day(12, 14 + i));
export const hours = Array.from({ length: 13 }, (_, i) => String(11 + i));
export const minutes = ['00', '15', '30', '45'];

export const withTime = (date: Date, hour: string, minute: string) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), Number(hour), Number(minute));
export const dayBefore = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
