import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import type Animated from 'react-native-reanimated';
import { useAnimatedRef } from 'react-native-reanimated';

import { Screen } from '@/components/screen';
import { Swap } from '@/components/swap';
import { SwipeTabs } from '@/components/swipe-tabs';
import { Text } from '@/components/text';
import { useDemo, useGroup } from '@/demo/store';
import { Current } from '@/home/current';
import { GroupHeader, groupSubtitle } from '@/home/group-header';
import { NoGroup } from '@/home/no-group';
import { Rounds } from '@/home/rounds';
import { Stats } from '@/home/stats';
import { t } from '@/lib/i18n';

type GroupView = 'current' | 'rounds' | 'stats';

export default function GroupScreen() {
  const router = useRouter();
  const { view = 'current' } = useLocalSearchParams<{ view?: GroupView }>();
  const hasGroup = useDemo((state) => state.groupId !== null);
  const group = useGroup();
  const scroll = useAnimatedRef<Animated.ScrollView>();
  const go = (next: GroupView) => router.setParams({ view: next });

  // Jede neue Phase beginnt wieder oben, bei der Hauptkarte.
  useEffect(() => scroll.current?.scrollTo({ y: 0, animated: false }), [scroll, group.id, group.phase]);

  if (!hasGroup) return <NoGroup />;
  const now = `${group.id}-${group.phase}`;
  return (
    <Screen ref={scroll} tabs top={0} gap={14} header={<GroupHeader />} contentStyle={{ paddingBottom: 0 }}>
      <Text v="bodyS" color="muted">{groupSubtitle(group)}</Text>
      <SwipeTabs
        scroll={scroll}
        value={view}
        onChange={go}
        options={[
          { value: 'current', label: t('Aktuell'), page: <Swap id={now} style={{ gap: 20, paddingTop: 6 }}><Current onStats={() => go('stats')} /></Swap> },
          { value: 'rounds', label: t('Runden'), page: <Swap id={now} style={{ gap: 16, paddingTop: 2 }}><Rounds onCurrent={() => go('current')} /></Swap> },
          { value: 'stats', label: t('Statistik'), page: <Swap id={now} style={{ gap: 16, paddingTop: 2 }}><Stats /></Swap> },
        ]}
      />
    </Screen>
  );
}
