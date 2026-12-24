import { useRouter } from 'expo-router';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { EmptyList } from '@/components/empty-list';
import { FloatingButton } from '@/components/floating-button';
import { InboxButton } from '@/components/inbox-button';
import { Screen, TabHeader } from '@/components/screen';
import { useAboveTabBar } from '@/components/tab-bar';
import { findRestaurant, useDemo } from '@/demo/store';
import { SavedCard } from '@/places/saved-card';

export default function SavedScreen() {
  const router = useRouter();
  const above = useAboveTabBar();
  const saved = useDemo((state) => state.saved);
  const add = () => router.push('/save-restaurant');
  const count = saved.length === 1 ? '1 Restaurant' : `${saved.length} Restaurants`;

  return (
    <Screen
      tabs
      gap={12}
      top={0}
      header={<TabHeader title="Merkliste" subtitle={saved.length > 0 ? `${count}, nur für dich` : undefined} right={<InboxButton />} />}
      contentStyle={saved.length > 0 ? { paddingBottom: above + 72 } : undefined}
      floating={saved.length > 0 && <FloatingButton icon="plus" label="Merken" bottom={above} onPress={add} />}
    >
      {saved.length === 0 && (
        <EmptyList
          shape="place"
          mood="hungry"
          title="Noch nichts gemerkt"
          text="Merk dir Restaurants, von denen du hörst. Beim Vorschlagen stehen sie dann schon bereit."
          action={{ label: 'Restaurant merken', onPress: add }}
        />
      )}
      {saved.map(({ restaurantId, note }) => (
        <Animated.View key={restaurantId} layout={LinearTransition.duration(280)} exiting={FadeOut.duration(180)}>
          <SavedCard restaurant={findRestaurant(restaurantId)} note={note} onPress={() => router.push(`/restaurant/${restaurantId}`)} />
        </Animated.View>
      ))}
    </Screen>
  );
}
