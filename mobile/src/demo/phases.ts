import type { Color } from '@/components/theme';
import { t, type Key } from '@/lib/i18n';
import { ME } from './data';
import type { Group, Phase } from './store';

export const phaseNames: Record<Phase, Key> = {
  new: 'Neue Gruppe', collecting: 'Sammeln', closed: 'Topf zu', voting: 'Termin', ready: 'Bereit', drawn: 'Ausgelost', booked: 'Tisch steht', today: 'Heute', running: 'Bewerten', finished: 'Durch', paused: 'Pause',
};

/** Kurzer Stand einer Gruppe für Listen, mit dem Punkt in der Farbe der Hauptkarte. */
export function phaseLine(group: Group): { text: string; dot: Color } {
  const by = group.drawn?.by ?? '';
  switch (group.phase) {
    case 'new': return { text: t('Noch keine Runde'), dot: 'surface' };
    case 'collecting': return { text: t('Sammeln · dein Los {x}', { x: group.lots.includes(ME) ? t('ist drin') : t('fehlt') }), dot: 'surface' };
    case 'closed': return { text: t('Topf zu · Termin fehlt'), dot: 'surface' };
    case 'voting': return { text: t('Termin steht zur Wahl'), dot: 'surface' };
    case 'ready': return { text: t('Bereit zur Auslosung'), dot: 'surface' };
    case 'drawn': return { text: by === ME ? t('Du bist dran') : t('{by} ist dran', { by }), dot: 'primary' };
    case 'booked': return { text: t('Der Tisch steht'), dot: 'primary' };
    case 'today': return { text: t('Heute ist Festmahl'), dot: 'primary' };
    case 'running': return { text: t('Bewerten läuft'), dot: 'text' };
    case 'finished': return { text: t('Runde {round} ist durch', { round: group.round }), dot: 'accent' };
    case 'paused': return { text: t('Pausiert'), dot: 'fill' };
  }
}
