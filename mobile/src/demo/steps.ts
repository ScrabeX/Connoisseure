import { router } from 'expo-router';

import { reveal } from '@/feast/reveal';
import { t, type Key } from '@/lib/i18n';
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
/** „Cerell startet …“, oder „Du startest …“, wenn es sonst keinen Admin gibt. */
function admin(group: Group, does: Key, youDo: Key, values = {}) {
  const other = otherAdmin(group);
  return other ? t(does, { ...values, by: other }) : t(youDo, values);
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
      return [{ label: t('{names} treten bei', { names: listNames(newcomers.slice(0, 3)) }), run: () => updateGroup({ members: [...group.members, ...newcomers.slice(0, 3)] }) }];
    }
    case 'collecting': {
      const missing = waitingFor(group).filter((name) => name !== ME);
      return [
        ...(missing.length ? [{ label: t(missing.length === 1 ? '{names} wirft ein Los ein' : '{names} werfen Lose ein', { names: listNames(missing) }), run: () => updateGroup({ lots: [...group.lots, ...missing] }) }] : []),
        ...(isLastDay(group) ? [] : [{ label: t('Der letzte Tag bricht an'), run: () => updateGroup(lastHours(group)) }]),
        ...(group.lots.length ? [{ label: t('Die Frist läuft ab'), run: closePot }] : []),
      ];
    }
    case 'closed':
      return [{ label: admin(group, '{by} legt den Termin fest', 'Du legst den Termin fest'), run: () => setFeastDate(group.date, group.answerBy) }];
    case 'voting':
      return [
        {
          label: t('Alle antworten'),
          run: () => {
            const { members, no } = getGroup();
            updateGroup({ yes: members.filter((name) => !no.includes(name)) });
            readyToDraw();
          },
        },
        { label: admin(group, '{by} ändert den Termin', 'Du änderst den Termin'), run: () => changeFeastDate(addDays(group.date, 1), addDays(group.answerBy, 1), otherAdmin(group)) },
      ];
    case 'ready':
      return [{ label: admin(group, '{by} startet die Auslosung', 'Du startest die Auslosung'), run: () => router.push('/round/draw') }];
    case 'drawn': {
      const by = drawn?.by ?? '';
      if (veto?.state === 'open') return [{ label: t('Die Mehrheit unterstützt das Veto'), run: () => closeVeto('accepted') }, { label: t('Das Veto wird abgelehnt'), run: () => closeVeto('rejected') }];
      if (veto?.state === 'accepted') return [{ label: by === ME ? t('Du nennst einen Ersatz') : t('{by} nennt einen Ersatz', { by }), run: () => replaceDrawn(planB) }];
      return [
        { label: by === ME ? t('Der Tisch ist reserviert') : t('{by} reserviert den Tisch', { by }), run: () => bookTable(group.date) },
        ...group.members.filter((name) => name !== ME && name !== drawn?.by).slice(-1).map((name) => ({ label: t('{name} legt ein Veto ein', { name }), run: () => openVeto(name) })),
      ];
    }
    case 'booked':
      return [
        { label: t('Der Tag ist da'), run: () => updateGroup({ phase: 'today' }) },
        { label: drawn?.by === ME ? t('Du sagst ab') : t('{by} sagt ab', { by: drawn?.by ?? '' }), run: () => putBack() },
      ];
    case 'today':
      return [{ label: drawn?.by === ME ? t('Du beginnst das Festmahl') : t('{by} beginnt das Festmahl', { by: drawn?.by ?? '' }), run: () => startFeast(group.yes.length ? group.yes : group.members, []) }];
    case 'running': {
      const others = attending.filter((name) => name !== ME && !rated.includes(name));
      return [
        ...others.slice(0, 1).map((name) => ({ label: t('{name} bewertet', { name }), run: () => revealIfOver(othersRate([name])) })),
        ...(others.length > 1 ? [{ label: t('Alle anderen bewerten'), run: () => revealIfOver(othersRate(others)) }] : []),
        ...group.guests.slice(0, 1).map((name) => ({ label: t('{name} öffnet den Gast-Link', { name }), run: () => router.push('/guest/hello') })),
        ...(rated.length > 0 ? [{ label: admin(group, '{by} schließt das Festmahl vorzeitig ab', 'Du schließt das Festmahl vorzeitig ab'), run: () => revealIfOver(finishFeast()) }] : []),
      ];
    }
    case 'finished':
      return [{ label: admin(group, '{by} startet Runde {round}', 'Du startest Runde {round}', { round: group.round + 1 }), run: () => startRound(nextDeadline(group)) }];
    case 'paused':
      return [{ label: t('Die Runde geht weiter'), run: resumeRound }];
  }
}
