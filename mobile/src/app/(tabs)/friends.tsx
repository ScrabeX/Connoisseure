import { useRouter } from 'expo-router';

import { EmptyList } from '@/components/empty-list';
import { FloatingButton } from '@/components/floating-button';
import { InboxButton } from '@/components/inbox-button';
import { Screen, TabHeader } from '@/components/screen';
import { useAboveTabBar } from '@/components/tab-bar';
import { friendPosts } from '@/demo/friends';
import { useDemo } from '@/demo/store';
import { FeedPost } from '@/friends/feed-post';
import { t } from '@/lib/i18n';

/** Nur der Feed. Freunde und Anfragen stehen im Profil. */
export default function FriendsScreen() {
  const router = useRouter();
  const above = useAboveTabBar();
  const { friends, shared } = useDemo();
  const posts = [...shared, ...friendPosts.filter((post) => friends.includes(post.by))];
  const addSpecial = () => router.push('/special/new');

  return (
    <Screen
      tabs
      gap={28}
      top={0}
      header={<TabHeader title={t('Freunde')} right={<InboxButton />} />}
      contentStyle={posts.length > 0 ? { paddingBottom: above + 72 } : undefined}
      floating={posts.length > 0 && <FloatingButton icon="plus" label={t('Sonderfestmahl')} bottom={above} onPress={addSpecial} />}
    >
      {posts.map((post) => <FeedPost key={post.id} post={post} />)}
      {posts.length === 0 &&
        (friends.length === 0 ? (
          <EmptyList
            shape="person"
            mood="curious"
            title={t('Noch keine Freunde')}
            text={t('Sobald ihr befreundet seid, seht ihr hier gegenseitig, wo ihr esst und wie es war.')}
            action={{ label: t('Freund hinzufügen'), onPress: () => router.push('/add-friend') }}
          />
        ) : (
          <EmptyList
            shape="person"
            mood="curious"
            title={t('Noch nichts geteilt')}
            text={t('Sobald jemand von euch ein Festmahl teilt, steht es hier.')}
            action={{ label: t('Sonderfestmahl'), onPress: addSpecial }}
          />
        ))}
    </Screen>
  );
}
