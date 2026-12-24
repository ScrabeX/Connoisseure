import { useRouter } from 'expo-router';

import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useGroup } from '@/demo/store';
import { PlanningSheet } from '@/groups/planning-sheet';
import { inShort } from '@/groups/rules';

export default function RulesScreen() {
  const router = useRouter();
  const { planning, minimum, tickets, deadline, reminders, weights } = inShort(useGroup().rules);
  const toDeadlines = () => router.push('/group/deadlines');
  return (
    <Screen title="Regeln" gap={20}>
      <Text color="muted">Änderungen gelten sofort. Alle bekommen Bescheid.</Text>
      <List>
        <ListRow icon="calendar" title="Planung" value={planning} onPress={() => openOverlay(<PlanningSheet />)} />
        <ListRow icon="people" title="Start ab" value={minimum} onPress={toDeadlines} />
        <ListRow icon="ticket" title="Goldene Tickets" value={`${tickets} pro Runde`} onPress={toDeadlines} />
        <ListRow icon="clock" title="Frist" value={deadline} onPress={toDeadlines} />
        <ListRow icon="bell" title="Erinnerungen" value={reminders} onPress={toDeadlines} />
        <ListRow icon="star" title="Gewichtung" value={weights} onPress={() => router.push('/group/weights')} />
      </List>
    </Screen>
  );
}
