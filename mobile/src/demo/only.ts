import { showToast } from '@/components/overlay';

/** Für alles, was den Prototyp verlassen würde: Telefon, Karten, Kalender, Teilen. */
export const leavesApp = (what: string) => showToast(`In der echten App öffnet sich hier ${what}.`, { icon: 'info' });
