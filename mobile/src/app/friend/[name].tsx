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
import { FeedPost } from '@/friends/feed-post';
import { formatScore } from '@/lib/format';
import { t } from '@/lib/i18n';

export default function FriendScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const posts = postsBy(name);
  const common = useDemo((state) => state.groups.filter(({ members }) => members.includes(name)).length);
  const scores = posts.map(({ story }) => totalScore(story.scores));
  return (
    <Screen title={name} gap={20} right={<RoundButton icon="more" label={t('Mehr zu {name}', { name })} onPress={() => openOverlay(<EndFriendshipDialog name={name} />)} />}>
      <Col gap={8} align="center">
        <Avatar person={person(name)} size={88} />
        <Text v="titleL" center accessibilityRole="header">{name}</Text>
        <Text v="bodyS" color="muted">{cityOf(name)}</Text>
      </Col>
      <Facts items={[[String(posts.length), t('Geteilt')], [posts.length ? formatScore(average(scores)) : '–', t('Ø Note')], [String(common), common === 1 ? t('Gemeinsame Gruppe') : t('Gemeinsame Gruppen')]]} />
      {posts.length > 0 ? (
        <>
          <Text v="titleS" accessibilityRole="header">{t('Geteilte Bewertungen')}</Text>
          {posts.map((post) => <FeedPost key={post.id} plain post={post} />)}
        </>
      ) : (
        <Text color="muted" center style={{ padding: 24 }}>{t('{name} hat noch nichts geteilt.', { name })}</Text>
      )}
    </Screen>
  );
}
