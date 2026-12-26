import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { EmptyList } from '@/components/empty-list';
import { Icon } from '@/components/icon';
import { InboxButton } from '@/components/inbox-button';
import { Press } from '@/components/press';
import { Screen, TabHeader } from '@/components/screen';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { ME, person } from '@/demo/data';
import { friendPosts } from '@/demo/friends';
import { useDemo } from '@/demo/store';
import { FeedPost } from '@/friends/feed-post';

/** Nur der Feed. Freunde und Anfragen stehen im Profil. */
export default function FeedScreen() {
  const router = useRouter();
  const { colors, shadows } = useTheme();
  const { friends, shared } = useDemo();
  const posts = [...shared, ...friendPosts.filter((post) => friends.includes(post.by))];

  return (
    <Screen tabs gap={12} top={0} header={<TabHeader title="Feed" right={<InboxButton />} />}>
      <Press
        accessibilityRole="button"
        accessibilityLabel="Sonderfestmahl anlegen"
        onPress={() => router.push('/special/new')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, marginBottom: 4, paddingLeft: 8, paddingRight: 6, borderRadius: 28, backgroundColor: colors.surface, boxShadow: shadows.card }}
      >
        <Avatar person={person(ME)} />
        <Text color="muted" style={{ flex: 1 }}>Wo warst du lecker essen?</Text>
        <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}><Icon name="plus" size={22} color="onPrimary" /></View>
      </Press>
      {posts.map((post) => <FeedPost key={post.id} post={post} />)}
      {posts.length === 0 &&
        (friends.length === 0 ? (
          <EmptyList
            shape="person"
            mood="curious"
            title="Noch keine Freunde"
            text="Sobald ihr befreundet seid, seht ihr hier gegenseitig, wo ihr esst und wie es war."
            action={{ label: 'Freund hinzufügen', onPress: () => router.push('/add-friend') }}
          />
        ) : (
          <EmptyList shape="person" mood="curious" title="Noch nichts geteilt" text="Sobald jemand von euch ein Festmahl teilt, steht es hier." />
        ))}
    </Screen>
  );
}
