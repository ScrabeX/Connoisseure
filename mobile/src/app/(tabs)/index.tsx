import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, type ComponentRef } from 'react';
import { View, type ScrollView } from 'react-native';

import { Segments } from '@/components/field';
import { Screen } from '@/components/screen';
import { Swap } from '@/components/swap';
import { Text } from '@/components/text';
import { useDemo, useGroup } from '@/demo/store';
import { Current } from '@/home/current';
import { GroupHeader, groupSubtitle } from '@/home/group-header';
import { NoGroup } from '@/home/no-group';
import { Rounds } from '@/home/rounds';
import { Stats } from '@/home/stats';

const views = [{ value: 'current', label: 'Aktuell' }, { value: 'rounds', label: 'Runden' }, { value: 'stats', label: 'Statistik' }] as const;
type GroupView = (typeof views)[number]['value'];

export default function GroupScreen() {
  const router = useRouter();
  const { view = 'current' } = useLocalSearchParams<{ view?: GroupView }>();
  const hasGroup = useDemo((state) => state.groupId !== null);
  const group = useGroup();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: false });
  const go = (next: GroupView) => router.setParams({ view: next });
  /** Von weiter unten auf der Seite: Der andere Reiter beginnt oben. */
  const jump = (next: GroupView) => {
    go(next);
    toTop();
  };

  // Jede neue Phase beginnt wieder oben, bei der Hauptkarte.
  useEffect(() => toTop(), [group.id, group.phase]);

  if (!hasGroup) return <NoGroup />;
  return (
    <Screen ref={scroll} tabs top={0} gap={view === 'current' ? 20 : 16} header={<GroupHeader />}>
      <View style={{ gap: 14 }}>
        <Text v="bodyS" color="muted">{groupSubtitle(group)}</Text>
        <Segments value={view} onChange={go} options={[...views]} />
      </View>
      <Swap id={`${group.id}-${group.phase}-${view}`} at={views.findIndex(({ value }) => value === view)} style={{ gap: view === 'current' ? 20 : 16 }}>
        {view === 'current' ? <Current onStats={() => jump('stats')} /> : view === 'rounds' ? <Rounds onCurrent={() => jump('current')} /> : <Stats />}
      </Swap>
    </Screen>
  );
}
