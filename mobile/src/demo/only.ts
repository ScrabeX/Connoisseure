import { showToast } from '@/components/overlay';
import { t } from '@/lib/i18n';

/** Für alles, was den Prototyp verlassen würde: Telefon, Karten, Kalender, Teilen. */
export const leavesApp = (what: string) => showToast(t('In der echten App öffnet sich hier {what}.', { what }), { icon: 'info' });

/** Im Prototyp gilt jeder Code. Nur wenn er auf Z endet, gibt es ihn nicht, damit man auch den Fehler sehen kann. */
export const isUnknownCode = (code: string) => code.endsWith('Z');

/** Beim Anmelden geht auch jeder Code, außer er endet auf 0. */
export const isWrongLoginCode = (code: string) => code.endsWith('0');
