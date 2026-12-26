import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View, type LayoutChangeEvent, type TextInputInstance } from 'react-native';
import Animated, { useAnimatedRef, useReducedMotion } from 'react-native-reanimated';

import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { PlaceRow } from '@/components/place-card';
import { Screen, useBack } from '@/components/screen';
import { findPost } from '@/demo/friends';
import { addComment } from '@/demo/store';
import { CommentInput, Comments } from '@/friends/comments';
import { FeedPost } from '@/friends/feed-post';

/** Ein Beitrag mit allen Kommentaren. Mit `at=comments` steht die Seite gleich bei ihnen. */
export default function PostScreen() {
  const router = useRouter();
  const back = useBack();
  const still = useReducedMotion();
  const { id, at } = useLocalSearchParams<{ id: string; at?: 'comments' }>();
  // Nur beim Öffnen gelesen: Fliegt er aus dem Feed, steht er noch da, bis die Seite hinausgeglitten ist.
  const [post] = useState(() => findPost(id));

  const scroll = useAnimatedRef<Animated.ScrollView>();
  const field = useRef<TextInputInstance>(null);
  const commentsAt = useRef(0);
  /** Wohin die Seite rollt, sobald die Kommentare ihren Platz haben. */
  const goal = useRef<'comments' | 'end' | undefined>(at);
  const toComments = (animated: boolean) => scroll.current?.scrollTo({ y: commentsAt.current, animated });
  const placed = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    commentsAt.current = layout.y;
    if (goal.current === 'comments') toComments(false);
    if (goal.current === 'end') scroll.current?.scrollToEnd({ animated: !still });
    goal.current = undefined;
  };

  if (!post) return null;
  const { restaurant } = post.story;
  const comment = () => {
    toComments(!still);
    field.current?.focus();
  };
  const send = (text: string) => {
    goal.current = 'end';
    addComment(id, text);
  };

  return (
    <Screen ref={scroll} header={null} gap={12} footer={<CommentInput ref={field} post={post} onSend={send} />}>
      <FeedPost post={post} page={{ back, comment }} />
      <Card pad={0} label={`${restaurant.name}, zum Restaurant`} onPress={() => router.push(`/restaurant/${restaurant.id}`)}>
        <PlaceRow restaurant={restaurant}><Icon name="chevron" color="muted" /></PlaceRow>
      </Card>
      <View onLayout={placed} style={{ paddingTop: 16 }}><Comments post={post} /></View>
    </Screen>
  );
}
