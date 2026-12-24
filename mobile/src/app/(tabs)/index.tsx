import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Segments } from '@/components/field';
import { Text } from '@/components/text';
import { TAB_BAR_SPACE } from '@/components/theme';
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
  const insets = useSafeAreaInsets();
  const { view = 'current' } = useLocalSearchParams<{ view?: GroupView }>();
  const hasGroup = useDemo((state) => state.groupId !== null);
  const group = useGroup();
  const go = (next: GroupView) => router.setParams({ view: next });

  if (!hasGroup) return <NoGroup />;
  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <GroupHeader />
      {/* Jede neue Phase beginnt wieder oben, bei der Hauptkarte. */}
      <ScrollView key={`${group.id}-${group.phase}-${view}`} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: view === 'current' ? 20 : 16, paddingHorizontal: 16, paddingBottom: TAB_BAR_SPACE + insets.bottom / 2 }}>
        <View style={{ gap: 14 }}>
          <Text v="bodyS" color="muted">{groupSubtitle(group)}</Text>
          <Segments value={view} onChange={go} options={[...views]} />
        </View>
        {view === 'current' ? <Current onStats={() => go('stats')} /> : view === 'rounds' ? <Rounds onCurrent={() => go('current')} /> : <Stats />}
      </ScrollView>
    </View>
  );
}
