import { useLocalSearchParams } from 'expo-router';

import { Avatar } from '@/components/avatar';
import { RoundButton } from '@/components/button';
import { Facts } from '@/components/fact';
import { Col } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { person, totalScore } from '@/demo/data';
import { cityOf, postsBy } from '@/demo/friends';
import { average, useDemo } from '@/demo/store';
import { EndFriendshipDialog } from '@/friends/end-dialog';
import { PostCard } from '@/friends/feed-post';
import { formatScore } from '@/lib/format';

export default function FriendScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const posts = postsBy(name);
  const common = useDemo((state) => state.groups.filter(({ members }) => members.includes(name)).length);
  const scores = posts.map(({ story }) => totalScore(story.scores));
  return (
    <Screen title={name} gap={20} right={<RoundButton icon="more" label={`Mehr zu ${name}`} onPress={() => openOverlay(<EndFriendshipDialog name={name} />)} />}>
      <Col gap={8} align="center">
        <Avatar person={person(name)} size={88} />
        <Text v="titleL" center accessibilityRole="header">{name}</Text>
        <Text v="bodyS" color="muted">{cityOf(name)}</Text>
      </Col>
      <Facts items={[[String(posts.length), 'Geteilt'], [posts.length ? formatScore(average(scores)) : '–', 'Ø Note'], [String(common), common === 1 ? 'Gemeinsame Gruppe' : 'Gemeinsame Gruppen']]} />
      {posts.length > 0 ? (
        <>
          <Text v="titleS" accessibilityRole="header">Geteilte Bewertungen</Text>
          {posts.map((post) => (
            <Col key={post.id} gap={12}>
              <Text v="bodyS" color="muted">{post.occasion}</Text>
              <PostCard post={post} />
            </Col>
          ))}
        </>
      ) : (
        <Text color="muted" center style={{ padding: 24 }}>{name} hat noch nichts geteilt.</Text>
      )}
    </Screen>
  );
}
