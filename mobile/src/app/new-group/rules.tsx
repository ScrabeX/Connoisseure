import { useRouter } from 'expo-router';

import { Button } from '@/components/button';
import { List, ListRow } from '@/components/list';
import { PottTitle } from '@/components/pott-title';
import { Screen } from '@/components/screen';
import { defaultRules, useDemo } from '@/demo/store';
import { found } from '@/groups/found';
import { inShort } from '@/groups/rules';
import { StepBar } from '@/groups/step-bar';

export default function NewGroupRulesScreen() {
  const router = useRouter();
  const { rules } = useDemo((state) => state.newGroup);
  const short = inShort(rules);
  return (
    <Screen
      left="close"
      onLeft={() => router.dismissTo('/')}
      title="Neue Gruppe"
      top={16}
      footer={
        <>
          <Button label="Übernehmen" onPress={found} />
          <Button variant="text" label="Anpassen" onPress={() => router.push('/new-group/adjust')} />
        </>
      }
    >
      <StepBar step={2} />
      <PottTitle title="Eure Regeln" text="Bewährte Werte zum Loslegen. Ändern könnt ihr sie jederzeit." mood="content" />
      <List title={rules === defaultRules ? 'Von Pott empfohlen' : 'Von dir angepasst'}>
        <ListRow icon="calendar" title="Planung" subtitle={rules.planned ? 'Erst zusagen, dann auslosen' : 'Erst auslosen, dann Abend suchen'} value={short.planning} />
        <ListRow icon="people" title="Start ab" subtitle="So viele müssen dabei sein" value={short.minimum} />
        <ListRow icon="ticket" title="Goldene Tickets" subtitle="Pro Person und Runde" value={short.tickets} />
        <ListRow icon="clock" title="Frist" subtitle="Dann schließt der Topf" value={short.deadline} />
        <ListRow icon="star" title="Gewichtung" subtitle="Der Rest zählt einfach" value={short.weights} />
      </List>
    </Screen>
  );
}
