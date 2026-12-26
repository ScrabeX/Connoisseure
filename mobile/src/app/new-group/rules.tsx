import { useRouter } from 'expo-router';

import { Button } from '@/components/button';
import { List, ListRow } from '@/components/list';
import { PottTitle } from '@/components/pott-title';
import { Screen } from '@/components/screen';
import { defaultRules, useDemo } from '@/demo/store';
import { found } from '@/groups/found';
import { inShort } from '@/groups/rules';
import { StepBar } from '@/groups/step-bar';
import { t } from '@/lib/i18n';

export default function NewGroupRulesScreen() {
  const router = useRouter();
  const { rules } = useDemo((state) => state.newGroup);
  const short = inShort(rules);
  return (
    <Screen
      left="close"
      onLeft={() => router.dismissTo('/')}
      title={t('Neue Gruppe')}
      top={16}
      footer={
        <>
          <Button label={t('Fertig')} onPress={found} />
          <Button variant="text" label={t('Anpassen')} onPress={() => router.push('/new-group/adjust')} />
        </>
      }
    >
      <StepBar step={2} />
      <PottTitle title={t('Eure Regeln')} text={t('Bewährte Werte zum Loslegen. Ändern könnt ihr sie jederzeit.')} mood="content" />
      <List title={rules === defaultRules ? t('Von Pott empfohlen') : t('Von dir angepasst')}>
        <ListRow icon="calendar" title={t('Planung')} subtitle={rules.planned ? t('Erst zusagen, dann auslosen') : t('Erst auslosen, dann Abend suchen')} value={short.planning} />
        <ListRow icon="people" title={t('Start ab')} subtitle={t('So viele müssen dabei sein')} value={short.minimum} />
        <ListRow icon="ticket" title={t('Goldene Tickets')} subtitle={t('Pro Person und Runde')} value={short.tickets} />
        <ListRow icon="clock" title={t('Frist')} subtitle={t('Dann schließt der Topf')} value={short.deadline} />
        <ListRow icon="star" title={t('Gewichtung')} subtitle={t('Der Rest zählt einfach')} value={short.weights} />
      </List>
    </Screen>
  );
}
