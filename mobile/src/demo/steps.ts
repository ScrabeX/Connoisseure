import { router } from 'expo-router';

import { listNames, ME, othersLots } from './data';
import { lastHours } from './stage';
import {
  bookTable, closePot, closeVeto, finishFeast, getGroup, isAdmin, isLastDay, openVeto, putBack, readyToDraw, replaceDrawn, resumeRound, setFeastDate, startFeast, startRound, updateGroup, waitingFor, FEAST_DATE, type Group,
} from './store';

type Step = { label: string; run: () => void };

const boss = (group: Group) => group.admins.find((name) => name !== ME) ?? 'Cerell';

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
        { label: 'Die Frist läuft ab', run: closePot },
      ];
    }
    case 'closed':
      return [{ label: `${boss(group)} legt den Termin fest`, run: () => setFeastDate(FEAST_DATE, group.answerBy) }];
    case 'voting':
      return [{
        label: 'Alle antworten',
        run: () => {
          const { members, no } = getGroup();
          updateGroup({ yes: members.filter((name) => !no.includes(name)) });
          readyToDraw();
        },
      }];
    case 'ready':
      return [{ label: `${boss(group)} startet die Auslosung`, run: () => router.push('/round/draw') }];
    case 'drawn': {
      const by = drawn?.by === ME ? 'Du' : (drawn?.by ?? '');
      if (veto?.state === 'open') return [{ label: 'Die Mehrheit unterstützt das Veto', run: () => closeVeto('accepted') }, { label: 'Das Veto wird abgelehnt', run: () => closeVeto('rejected') }];
      if (veto?.state === 'accepted') return [{ label: `${by === 'Du' ? 'Du nennst' : `${by} nennt`} einen Ersatz`, run: () => replaceDrawn(othersLots.Peer) }];
      return [
        { label: by === 'Du' ? 'Der Tisch ist reserviert' : `${by} reserviert den Tisch`, run: () => bookTable(FEAST_DATE) },
        { label: `${by === 'Bea' ? 'Peer' : 'Bea'} legt ein Veto ein`, run: () => openVeto(by === 'Bea' ? 'Peer' : 'Bea') },
      ];
    }
    case 'booked':
      return [
        { label: 'Der Tag ist da', run: () => updateGroup({ phase: 'today' }) },
        { label: drawn?.by === ME ? 'Du sagst ab' : `${drawn?.by} sagt ab`, run: putBack },
      ];
    case 'today':
      return [{ label: `${drawn?.by === ME ? 'Cerell' : drawn?.by} beginnt das Festmahl`, run: () => startFeast(group.yes.length ? group.yes : group.members, []) }];
    case 'running': {
      const others = attending.filter((name) => name !== ME && !rated.includes(name));
      const guest = group.guests.slice(0, 1).map((name) => ({ label: `${name} öffnet den Gast-Link`, run: () => router.push('/guest/hello') }));
      if (others.length) {
        return [
          { label: `${others[0]} bewertet`, run: () => updateGroup({ rated: [...rated, others[0]] }) },
          ...(others.length > 1 ? [{ label: 'Alle anderen bewerten', run: () => updateGroup({ rated: [...rated, ...others] }) }] : []),
          ...guest,
        ];
      }
      if (attending.includes(ME) && !rated.includes(ME)) return guest;
      return [{ label: `${isAdmin(group) ? 'Das Festmahl wird' : `${boss(group)} hat das Festmahl`} abgeschlossen`, run: () => finishFeast() }];
    }
    case 'finished':
      return [{ label: `${boss(group)} startet Runde ${group.round + 1}`, run: () => startRound(new Date(2027, 0, 3, 20, 0)) }];
    case 'paused':
      return [{ label: 'Die Runde geht weiter', run: resumeRound }];
  }
}
