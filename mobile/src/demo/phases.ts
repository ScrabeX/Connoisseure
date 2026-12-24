import type { Color } from '@/components/theme';
import { ME } from './data';
import type { Group, Phase } from './store';

export const phaseNames: Record<Phase, string> = {
  new: 'Neue Gruppe', collecting: 'Sammeln', closed: 'Topf zu', voting: 'Termin', ready: 'Bereit', drawn: 'Ausgelost', booked: 'Tisch steht', today: 'Heute', running: 'Bewerten', finished: 'Durch', paused: 'Pause',
};

/** Kurzer Stand einer Gruppe für Listen, mit dem Punkt in der Farbe der Hauptkarte. */
export function phaseLine(group: Group): { text: string; dot: Color } {
  const by = group.drawn?.by;
  switch (group.phase) {
    case 'new': return { text: 'Noch keine Runde', dot: 'surface' };
    case 'collecting': return { text: `Sammeln · dein Los ${group.lots.includes(ME) ? 'ist drin' : 'fehlt noch'}`, dot: 'surface' };
    case 'closed': return { text: 'Topf zu · Termin fehlt', dot: 'surface' };
    case 'voting': return { text: 'Termin steht zur Wahl', dot: 'surface' };
    case 'ready': return { text: 'Bereit zur Auslosung', dot: 'surface' };
    case 'drawn': return { text: by === ME ? 'Du bist dran' : `${by} ist dran`, dot: 'primary' };
    case 'booked': return { text: 'Der Tisch steht', dot: 'primary' };
    case 'today': return { text: 'Heute ist Festmahl', dot: 'primary' };
    case 'running': return { text: 'Bewerten läuft', dot: 'dark' };
    case 'finished': return { text: `Runde ${group.round} ist durch`, dot: 'accent' };
    case 'paused': return { text: 'Pausiert', dot: 'fill' };
  }
}
