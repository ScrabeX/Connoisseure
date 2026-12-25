import { router } from 'expo-router';

import { reveal } from '@/feast/reveal';
import { listNames, ME, type Feast } from './data';
import { addDays } from './dates';
import { lastHours } from './stage';
import {
  bookTable, changeFeastDate, closePot, closeVeto, finishFeast, getGroup, isLastDay, nextDeadline, openVeto, othersRate, putBack, readyToDraw, replaceDrawn, resumeRound, setFeastDate, startFeast, startRound, updateGroup, waitingFor,
  type Group,
} from './store';

type Step = { label: string; run: () => void };

/** Was jemand nennt, wenn das Veto durch ist. Das hat sonst niemand vorgeschlagen. */
const planB = { restaurantId: 'titus', plea: 'Dann eben Plan B: kleine Karte, guter Wein, nette Leute.' };

const otherAdmin = ({ admins }: Group) => admins.find((name) => name !== ME);
/** „Cerell startet“, oder „Du startest“, wenn es sonst keinen Admin gibt. */
function admin(group: Group, does: string, youDo: string) {
  const other = otherAdmin(group);
  return other ? `${other} ${does}` : `Du ${youDo}`;
}

/** War das die letzte Bewertung oder der Abschluss, deckt Pott auf. */
const revealIfOver = (feast?: Feast) => feast && router.push(reveal(feast));

/** Was die anderen als Nächstes tun könnten. Damit läuft der Prototyp auch allein durch eine ganze Runde. */
export function nextSteps(group: Group): Step[] {
  const { phase, drawn, veto, rated, attending } = group;
  switch (phase) {
    case 'new': {
      const newcomers = ['Cerell', 'Bea', 'Lucas', 'Peer', 'Sophie', 'Daniel'].filter((name) => !group.members.includes(name));
      if (newcomers.length === 0) return [];
      return [{ label: `${listNames(newcomers.slice(0, 3))} treten bei`, run: () => updateGroup({ members: [...group.members, ...newcomers.slice(0, 3)] }) }];
    }
    case 'collecting': {
      const missing = waitingFor(group).filter((name) => name !== ME);
      return [
        ...(missing.length ? [{ label: `${listNames(missing)} ${missing.length === 1 ? 'wirft ein Los' : 'werfen Lose'} ein`, run: () => updateGroup({ lots: [...group.lots, ...missing] }) }] : []),
        ...(isLastDay(group) ? [] : [{ label: 'Der letzte Tag bricht an', run: () => updateGroup(lastHours(group)) }]),
        ...(group.lots.length ? [{ label: 'Die Frist läuft ab', run: closePot }] : []),
      ];
    }
    case 'closed':
      return [{ label: `${admin(group, 'legt', 'legst')} den Termin fest`, run: () => setFeastDate(group.date, group.answerBy) }];
    case 'voting':
      return [
        {
          label: 'Alle antworten',
          run: () => {
            const { members, no } = getGroup();
            updateGroup({ yes: members.filter((name) => !no.includes(name)) });
            readyToDraw();
          },
        },
        { label: `${admin(group, 'ändert', 'änderst')} den Termin`, run: () => changeFeastDate(addDays(group.date, 1), addDays(group.answerBy, 1), otherAdmin(group)) },
      ];
    case 'ready':
      return [{ label: `${admin(group, 'startet', 'startest')} die Auslosung`, run: () => router.push('/round/draw') }];
    case 'drawn': {
      const by = drawn?.by === ME ? 'Du' : (drawn?.by ?? '');
      if (veto?.state === 'open') return [{ label: 'Die Mehrheit unterstützt das Veto', run: () => closeVeto('accepted') }, { label: 'Das Veto wird abgelehnt', run: () => closeVeto('rejected') }];
      if (veto?.state === 'accepted') return [{ label: `${by === 'Du' ? 'Du nennst' : `${by} nennt`} einen Ersatz`, run: () => replaceDrawn(planB) }];
      return [
        { label: by === 'Du' ? 'Der Tisch ist reserviert' : `${by} reserviert den Tisch`, run: () => bookTable(group.date) },
        ...group.members.filter((name) => name !== ME && name !== drawn?.by).slice(-1).map((name) => ({ label: `${name} legt ein Veto ein`, run: () => openVeto(name) })),
      ];
    }
    case 'booked':
      return [
        { label: 'Der Tag ist da', run: () => updateGroup({ phase: 'today' }) },
        { label: drawn?.by === ME ? 'Du sagst ab' : `${drawn?.by} sagt ab`, run: () => putBack() },
      ];
    case 'today':
      return [{ label: drawn?.by === ME ? 'Du beginnst das Festmahl' : `${drawn?.by} beginnt das Festmahl`, run: () => startFeast(group.yes.length ? group.yes : group.members, []) }];
    case 'running': {
      const others = attending.filter((name) => name !== ME && !rated.includes(name));
      return [
        ...others.slice(0, 1).map((name) => ({ label: `${name} bewertet`, run: () => revealIfOver(othersRate([name])) })),
        ...(others.length > 1 ? [{ label: 'Alle anderen bewerten', run: () => revealIfOver(othersRate(others)) }] : []),
        ...group.guests.slice(0, 1).map((name) => ({ label: `${name} öffnet den Gast-Link`, run: () => router.push('/guest/hello') })),
        ...(rated.length > 0 ? [{ label: `${admin(group, 'schließt', 'schließt')} das Festmahl vorzeitig ab`, run: () => revealIfOver(finishFeast()) }] : []),
      ];
    }
    case 'finished':
      return [{ label: `${admin(group, 'startet', 'startest')} Runde ${group.round + 1}`, run: () => startRound(nextDeadline(group)) }];
    case 'paused':
      return [{ label: 'Die Runde geht weiter', run: resumeRound }];
  }
}
