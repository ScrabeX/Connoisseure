import { useRouter } from 'expo-router';

import { Avatar } from '@/components/avatar';
import { RoundButton } from '@/components/button';
import { List, ListRow } from '@/components/list';
import { Dialog, openOverlay, showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { called, listNames, ME, person, possessive } from '@/demo/data';
import { clock, shortDay } from '@/demo/dates';
import { phaseNames } from '@/demo/phases';
import { nextRound, removeLot, resumeRound, useGroup, waitingFor } from '@/demo/store';
import { ClosePotDialog } from '@/sheets/close-pot';
import { DeadlineSheet } from '@/sheets/deadline';
import { PauseSheet } from '@/sheets/pause';

function RemoveLotDialog({ name }: { name: string }) {
  const mine = name === ME;
  return (
    <Dialog
      icon="lot"
      tone="warning"
      title={`${mine ? 'Dein' : possessive(name)} Los aus dem Topf nehmen?`}
      text={mine ? 'Bis zur Frist kannst du neu vorschlagen.' : `${name} bekommt Bescheid und kann bis zur Frist neu vorschlagen. Das Restaurant bleibt für dich verdeckt.`}
      confirm={{
        label: 'Aus dem Topf nehmen',
        variant: 'primary',
        onPress: () => {
          removeLot(name);
          showToast(`${mine ? 'Dein' : possessive(name)} Los ist raus.`);
        },
      }}
    />
  );
}

export default function ManageRoundScreen() {
  const router = useRouter();
  const group = useGroup();
  const { round, phase, deadline, lots } = group;
  const missing = waitingFor(group);
  const idle = phase === 'new' || phase === 'finished';

  return (
    <Screen title="Runde verwalten" gap={20}>
      <List title={`Runde ${round} · ${phaseNames[phase]}`}>
        {phase === 'collecting' && <ListRow icon="clock" title="Frist" subtitle={`${shortDay(deadline)}, ${clock(deadline)}`} value="Ändern" onPress={() => openOverlay(<DeadlineSheet />)} />}
        {phase === 'collecting' && (
          <ListRow
            icon="lock"
            title="Topf jetzt schließen"
            subtitle={missing.length > 0 ? `${listNames(missing.map(called))} ${missing.length > 1 ? 'fehlen' : missing[0] === ME ? 'fehlst' : 'fehlt'} noch` : 'Alle Lose sind drin'}
            onPress={() => openOverlay(<ClosePotDialog />)}
          />
        )}
        {idle ? (
          <ListRow icon="play" title={`Runde ${nextRound(group)} starten`} onPress={() => router.push('/round/new')} />
        ) : phase === 'paused' ? (
          <ListRow icon="play" title="Runde fortsetzen" onPress={() => { resumeRound(); showToast('Es geht weiter.'); }} />
        ) : (
          <ListRow icon="pause" title="Runde pausieren" onPress={() => openOverlay(<PauseSheet />)} />
        )}
      </List>
      {lots.length > 0 && (
        <List title={`Lose im Topf · ${lots.length}`} inset={68} note="Die Restaurants bleiben auch für dich verdeckt.">
          {lots.map((name) => (
            <ListRow
              key={name}
              strong
              leading={<Avatar person={person(name)} />}
              title={called(name)}
              subtitle="Los ist drin"
              trailing={phase === 'collecting' && <RoundButton icon="more" look="plain" label={`Los von ${name}`} onPress={() => openOverlay(<RemoveLotDialog name={name} />)} />}
            />
          ))}
        </List>
      )}
    </Screen>
  );
}
