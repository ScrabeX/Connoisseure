import { useRouter } from 'expo-router';

import { Avatar } from '@/components/avatar';
import { RoundButton } from '@/components/button';
import { List, ListRow } from '@/components/list';
import { openOverlay, showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { called, person, whoIsMissing } from '@/demo/data';
import { clock, shortDay } from '@/demo/dates';
import { phaseNames } from '@/demo/phases';
import { nextRound, resumeRound, useGroup, waitingFor } from '@/demo/store';
import { t } from '@/lib/i18n';
import { ClosePotDialog } from '@/sheets/close-pot';
import { DeadlineSheet } from '@/sheets/deadline';
import { PauseSheet } from '@/sheets/pause';
import { RemoveLotDialog } from '@/sheets/remove-lot';

export default function ManageRoundScreen() {
  const router = useRouter();
  const group = useGroup();
  const { round, phase, deadline, lots } = group;
  const missing = waitingFor(group);
  const idle = phase === 'new' || phase === 'finished';

  return (
    <Screen title={t('Runde verwalten')} gap={20}>
      <List title={t('Runde {round} · {v}', { round, v: t(phaseNames[phase]) })}>
        {phase === 'collecting' && <ListRow icon="clock" title={t('Frist')} subtitle={`${shortDay(deadline)}, ${clock(deadline)}`} value={t('Ändern')} onPress={() => openOverlay(<DeadlineSheet />)} />}
        {phase === 'collecting' && (
          <ListRow
            icon="lock"
            title={t('Topf jetzt schließen')}
            disabled={lots.length === 0}
            subtitle={lots.length === 0 ? t('Noch ist kein Los drin') : missing.length > 0 ? t('{who} noch', { who: whoIsMissing(missing) }) : t('Alle Lose sind drin')}
            onPress={() => openOverlay(<ClosePotDialog />)}
          />
        )}
        {idle ? (
          <ListRow icon="play" title={t('Runde {nextRound} starten', { nextRound: nextRound(group) })} onPress={() => router.push('/round/new')} />
        ) : phase === 'paused' ? (
          <ListRow icon="play" title={t('Runde fortsetzen')} onPress={() => { resumeRound(); showToast(t('Es geht weiter.')); }} />
        ) : (
          <ListRow icon="pause" title={t('Runde pausieren')} onPress={() => openOverlay(<PauseSheet />)} />
        )}
      </List>
      {lots.length > 0 && (
        <List title={t('Lose im Topf · {count}', { count: lots.length })} inset={68} note={t('Die Restaurants bleiben auch für dich verdeckt.')}>
          {lots.map((name) => (
            <ListRow
              key={name}
              strong
              leading={<Avatar person={person(name)} />}
              title={called(name)}
              subtitle={t('Los ist drin')}
              trailing={phase === 'collecting' && <RoundButton icon="more" look="plain" label={t('Los von {name}', { name })} onPress={() => openOverlay(<RemoveLotDialog name={name} />)} />}
            />
          ))}
        </List>
      )}
    </Screen>
  );
}
