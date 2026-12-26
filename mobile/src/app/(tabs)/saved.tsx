import { useRouter } from 'expo-router';

import { EmptyList } from '@/components/empty-list';
import { FloatingButton } from '@/components/floating-button';
import { InboxButton } from '@/components/inbox-button';
import { Screen, TabHeader } from '@/components/screen';
import { Slot } from '@/components/swap';
import { useAboveTabBar } from '@/components/tab-bar';
import { findRestaurant, useDemo } from '@/demo/store';
import { plural } from '@/lib/format';
import { t } from '@/lib/i18n';
import { SavedCard } from '@/places/saved-card';

export default function SavedScreen() {
  const router = useRouter();
  const above = useAboveTabBar();
  const saved = useDemo((state) => state.saved);
  const add = () => router.push('/save-restaurant');

  return (
    <Screen
      tabs
      gap={12}
      top={0}
      header={<TabHeader title={t('Merkliste')} subtitle={saved.length > 0 ? t('{count}, nur für dich', { count: plural(saved.length, 'Restaurant', 'Restaurants') }) : undefined} right={<InboxButton />} />}
      contentStyle={saved.length > 0 ? { paddingBottom: above + 72 } : undefined}
      floating={saved.length > 0 && <FloatingButton icon="plus" label={t('Merken')} bottom={above} onPress={add} />}
    >
      {saved.length === 0 && (
        <EmptyList
          shape="place"
          mood="hungry"
          title={t('Noch nichts gemerkt')}
          text={t('Merk dir Restaurants, von denen du hörst. Beim Vorschlagen stehen sie dann schon bereit.')}
          action={{ label: t('Restaurant merken'), onPress: add }}
        />
      )}
      {saved.map(({ restaurantId, note }) => (
        <Slot key={restaurantId}>
          <SavedCard restaurant={findRestaurant(restaurantId)} note={note} onPress={() => router.push(`/restaurant/${restaurantId}`)} />
        </Slot>
      ))}
    </Screen>
  );
}
