import { useRouter, type Href } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { Avatar, AvatarStack } from '@/components/avatar';
import { haptic, RoundButton } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { Press } from '@/components/press';
import { Pop, Slot } from '@/components/swap';
import { Text } from '@/components/text';
import { MAX_WIDTH, useTheme } from '@/components/theme';
import { called, likedBy, ME, people, person, totalScore } from '@/demo/data';
import { myScore } from '@/demo/history';
import { isSaved, reactionsTo, save, toggleLike, useDemo, type Post } from '@/demo/store';
import { ScaledStory } from '@/feast/story-card';
import { formatScore, plural } from '@/lib/format';
import { forget } from '@/places/saved-card';
import { LikesSheet, MoreSheet } from './sheets';

/** Genau die geteilte Karte. Ein Tipp öffnet den Beitrag. */
export function PostCard({ post: { id, story }, href }: { post: Post; href?: Href }) {
  const router = useRouter();
  const width = Math.min(useWindowDimensions().width, MAX_WIDTH) - 32;
  // Eigene Sonderfestmahle kann man noch ändern, deshalb führen sie zu ihren Details.
  const special = useDemo((state) => state.specials.some((other) => other.id === id));
  return (
    <Press accessibilityRole="button" accessibilityLabel={`${story.restaurant.name}, öffnen`} onPress={() => router.push(href ?? (special ? `/special/${id}` : `/post/${id}`))}>
      <ScaledStory width={width} format="feed" {...story} />
    </Press>
  );
}

/** Herz oder Sprechblase mit ihrer Zahl. */
function Action({ icon, count, label, on = false, onPress }: { icon: IconName; count: number; label: string; on?: boolean; onPress: () => void }) {
  return (
    <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 10 }}>
      <Pop on={on}><Icon name={icon} size={24} color={on ? 'accent' : 'text'} filled={on} /></Pop>
      {count > 0 && <Text v="label">{count}</Text>}
    </Press>
  );
}

type FeedPostProps = {
  post: Post;
  /** Auf seiner eigenen Seite. Dort stehen darunter alle Kommentare, im Feed nur der neueste. */
  page?: { back: () => void; comment: () => void };
};

/** Beitrag im Feed, so breit wie der Bildschirm: wer und wann, die Karte, darunter Herz und Kommentare. */
export function FeedPost({ post, page }: FeedPostProps) {
  const router = useRouter();
  const { colors, shadows } = useTheme();
  const state = useDemo();
  const { id, by, occasion, story, hidden } = post;
  const { restaurant } = story;
  const { likes, comments } = reactionsTo(state, id);
  const liked = likes.includes(ME);
  const latest = comments.at(-1);
  const saved = isSaved(state, restaurant.id);
  // Auf einem Plädoyer steht keine Note, dann gibt es auch nichts zu vergleichen.
  const mine = by === ME || story.content === 'plea' ? undefined : myScore(state, restaurant.id);
  const toComments = () => router.push(`/post/${id}?at=comments`);

  const bookmark = () => {
    if (saved) return forget(restaurant);
    haptic('light');
    save(restaurant.id);
  };

  return (
    <Slot style={{ marginHorizontal: -16, paddingTop: 14, paddingBottom: hidden ? 16 : 10, borderRadius: 28, backgroundColor: colors.surface, boxShadow: shadows.card }}>
      <Row gap={8} style={{ marginBottom: 12, paddingHorizontal: 16 }}>
        {page && <RoundButton icon="back" label="Zurück" onPress={page.back} />}
        <Avatar person={person(by)} />
        <Col gap={2} flex={1}>
          <Text v="labelL" accessibilityRole="header">{called(by)}</Text>
          <Row gap={4}>
            {hidden && <Icon name="lock" size={12} color="muted" />}
            <Text v="caption" color="muted" style={{ flexShrink: 1 }}>{occasion}{hidden && ' · nur für dich'}</Text>
          </Row>
        </Col>
        {!hidden && (
          <Row>
            <RoundButton look="plain" icon="more" color="muted" label="Mehr zum Beitrag" onPress={() => openOverlay(<MoreSheet post={post} />)} />
            {by !== ME && <RoundButton look="plain" icon="bookmark" color="primary" filled={saved} label={saved ? `${restaurant.name} von der Merkliste entfernen` : `${restaurant.name} merken`} onPress={bookmark} />}
          </Row>
        )}
      </Row>
      <View style={{ marginHorizontal: 16 }}><PostCard post={post} href={page && `/restaurant/${restaurant.id}`} /></View>
      {!hidden && (
        <>
          <Row style={{ paddingTop: 6, paddingLeft: 10, paddingRight: 20 }}>
            <Action
              icon="heart"
              count={likes.length}
              on={liked}
              label={liked ? 'Gefällt mir nicht mehr' : 'Gefällt mir'}
              onPress={() => {
                haptic('light');
                toggleLike(id);
              }}
            />
            <Action icon="comment" count={comments.length} label={page || comments.length === 0 ? 'Kommentieren' : `${plural(comments.length, 'Kommentar', 'Kommentare')} lesen`} onPress={page?.comment ?? toComments} />
            {likes.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={likedBy(likes)}
                accessibilityHint="Zeigt alle"
                onPress={() => openOverlay(<LikesSheet post={post} />)}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, minHeight: 44 }}
              >
                <AvatarStack size={20} people={people(likes.slice(0, 2))} />
                <Text v="caption" numberOfLines={1} style={{ flexShrink: 1 }}>{likedBy(likes)}</Text>
              </Pressable>
            )}
          </Row>
          {mine !== undefined && (
            <Row gap={8} align="baseline" justify="space-between" style={{ marginTop: 6, marginHorizontal: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.sunken }}>
              <Text v="labelS">Du warst auch hier</Text>
              <Text v="bodyS" color="muted">Du <Text v="numberM">{formatScore(mine)}</Text> · {by} <Text v="numberM">{formatScore(totalScore(story.scores, story.weights))}</Text></Text>
            </Row>
          )}
          {!page && latest && (
            <Pressable accessibilityRole="button" accessibilityLabel={`${called(latest.by)}: ${latest.text}`} accessibilityHint="Öffnet die Kommentare" onPress={toComments} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 4, paddingLeft: 20, paddingRight: 16, opacity: pressed ? 0.6 : 1 })}>
              <Avatar person={person(latest.by)} size={24} />
              <Row gap={6} flex={1} align="baseline">
                <Text v="labelS">{called(latest.by)}</Text>
                <Text v="voiceS" numberOfLines={1} style={{ flex: 1 }}>{latest.text}</Text>
              </Row>
            </Pressable>
          )}
        </>
      )}
    </Slot>
  );
}
