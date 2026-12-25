import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Button, haptic } from '@/components/button';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { curve, once } from '@/components/motion';
import { hideToast, openOverlay, showToast } from '@/components/overlay';
import { Press } from '@/components/press';
import { Screen, useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { colors, MAX_WIDTH } from '@/components/theme';
import { web } from '@/components/wheel';
import { ME, totalScore } from '@/demo/data';
import { feastDetails } from '@/demo/history';
import { findRestaurant, saveSpecial, sharePost, unsharePost, useDemo, useGroup } from '@/demo/store';
import { ScaledStory, type StoryContent, type StoryLook } from '@/feast/story-card';
import { formatScore } from '@/lib/format';
import { ShareSheet } from '@/sheets/share';

const CARD = 243;
const GAP = 12;

const contentNames: Record<StoryContent, string> = { rating: 'Bewertung', detail: 'Im Detail', plea: 'Plädoyer' };
const looks: [StoryLook, string, string][] = [
  ['green', 'Grün', '#2E6650'], ['dark', 'Dunkel', colors.dark], ['copper', 'Kupfer', colors.accent], ['gingham', 'Karo', colors.accentFaint], ['photo', 'Nur Foto', colors.fill],
];
const firstLooks: Record<StoryContent, StoryLook> = { rating: 'green', detail: 'dark', plea: 'copper' };

const flyAway = once({
  from: { opacity: 1, transform: [{ translateY: 0 }], animationTimingFunction: curve(0.5, 0, 0.75, 0) },
  to: { opacity: 0, transform: [{ translateY: -18 }] },
}, '0.22s');
const arrive = once({
  from: { opacity: 0, transform: [{ translateY: 14 }], animationTimingFunction: curve(0.2, 0.8, 0.3, 1) },
  to: { opacity: 1, transform: [{ translateY: 0 }] },
}, '0.45s');

/** Ein Tipp teilt sofort: Der alte Text fliegt weg, der neue kommt nach. */
function FeedButton({ shared, onPress }: { shared: boolean; onPress: () => void }) {
  const [shown, setShown] = useState(shared);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (shown === shared) return;
    const timer = setTimeout(() => setShown(shared), shared ? 220 : 0);
    return () => clearTimeout(timer);
  }, [shown, shared]);
  return (
    <Press
      accessibilityRole="button"
      onPress={() => {
        setTouched(true);
        onPress();
      }}
      style={{ minHeight: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 28, overflow: 'hidden', backgroundColor: colors.primarySoft }}
    >
      <Animated.View key={String(shown)} style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, touched && (shared && !shown ? flyAway : shown && arrive)]}>
        <Icon name={shown ? 'success' : 'feed'} color="onPrimarySoft" />
        <Text v="labelL" color="onPrimarySoft">{shown ? 'Im Feed geteilt' : 'Im Feed teilen'}</Text>
      </Animated.View>
    </Press>
  );
}

function LookButton({ look, name, color, selected, onPress }: { look: StoryLook; name: string; color: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected }} onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(35,26,29,0.16)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: color }]}>
        {look === 'gingham' && <Svg width={28} height={28} style={{ position: 'absolute' }}><Path d="M0 0h7v28H0zM14 0h7v28h-7z" fill="rgba(184,80,47,0.45)" /><Path d="M0 0h28v7H0zM0 14h28v7H0z" fill="rgba(184,80,47,0.45)" /></Svg>}
        {look === 'photo' && <Icon name="image" size={16} color="muted" />}
      </View>
      {selected && <View pointerEvents="none" style={{ position: 'absolute', width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.primary }} />}
    </Pressable>
  );
}

/** Eigene Bewertung als Bild. Wischen wechselt, was darauf steht, die Kreise wechseln das Design. */
export default function ShareScreen() {
  const back = useBack();
  const { feast: id } = useLocalSearchParams<{ feast?: string }>();
  const group = useGroup();
  const special = useDemo((state) => state.specials.find((other) => other.id === id));
  const feast = special ? undefined : feastDetails(group, id);
  const width = Math.min(useWindowDimensions().width, MAX_WIDTH);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState(firstLooks);
  const mine = special?.rating ?? feast?.reviews.find((review) => review.by === ME);
  const postId = special?.id ?? `own-${feast?.id}`;
  const shared = useDemo((state) => state.shared.some((post) => post.id === postId && !post.hidden));
  if (!mine) return null;

  const restaurant = findRestaurant((special ?? feast)?.restaurantId ?? '');
  const photo = special ? special.rating.photos[0] : feast?.photos.find((item) => item.by.name === ME)?.photo;
  // Das Plädoyer teilt man nur, wenn es das eigene ist.
  const plea = feast?.by === ME ? feast.plea : undefined;
  const contents: StoryContent[] = ['rating', 'detail', ...(plea ? ['plea' as const] : [])];
  const content = contents[index];
  const storyOf = (which: StoryContent) => ({ content: which, look: chosen[which], restaurant, scores: mine.scores, weights: feast?.weights, text: which === 'plea' ? (plea ?? '') : mine.comment, photo });
  // Beim laufenden Festmahl haben noch nicht alle bewertet, am Tisch sitzen sie trotzdem.
  const atTable = id && id !== 'current' ? feast?.reviews.filter((review) => !review.guest).length : group.attending.length;
  const go = (next: number) => pager.current?.scrollTo({ x: next * (CARD + GAP), animated: true });

  const takeBack = () => (special ? saveSpecial({ ...special, forFriends: false }) : unsharePost(postId));
  const toFeed = () => {
    if (shared) {
      hideToast();
      takeBack();
      return;
    }
    haptic('success');
    const story = storyOf(content);
    if (special) saveSpecial({ ...special, forFriends: true }, story);
    else sharePost({ id: postId, by: ME, occasion: `Festmahl mit ${atTable} Leuten · gerade eben`, story });
    showToast('Für deine Freunde sichtbar.', { bottom: 200, action: { label: 'Zurücknehmen', onPress: takeBack } });
  };

  return (
    <Screen
      left="close"
      title="Teilen"
      gap={10}
      contentStyle={{ paddingHorizontal: 0 }}
      footer={
        <>
          <Button icon="share" label="Als Story teilen" onPress={() => openOverlay(<ShareSheet title={`${restaurant.name} · ${formatScore(totalScore(mine.scores, feast?.weights))}`} subtitle="Bild für deine Story" picture={<View style={{ borderRadius: 8, overflow: 'hidden' }}><ScaledStory width={36} {...storyOf(content)} /></View>} />)} />
          <FeedButton shared={shared} onPress={toFeed} />
          <Button size={48} variant="text" label={shared ? 'Fertig' : 'Jetzt nicht'} onPress={back} />
        </>
      }
    >
      <ScrollView
        ref={pager}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={CARD + GAP}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => setIndex(Math.min(contents.length - 1, Math.max(0, Math.round(nativeEvent.contentOffset.x / (CARD + GAP)))))}
        style={[{ flexGrow: 0, marginBottom: -24 }, web({ scrollSnapType: 'x mandatory' })]}
        contentContainerStyle={{ gap: GAP, paddingHorizontal: (width - CARD) / 2, paddingBottom: 24 }}
      >
        {contents.map((which, i) => (
          <Pressable key={which} accessibilityLabel={`${contentNames[which]}, Karte ${i + 1} von ${contents.length}`} onPress={() => go(i)} style={web({ scrollSnapAlign: 'center' })}>
            <ScaledStory width={CARD} {...storyOf(which)} />
          </Pressable>
        ))}
      </ScrollView>
      <Row gap={6} justify="center">
        {contents.map((which, i) => <View key={which} style={{ width: i === index ? 20 : 8, height: 8, borderRadius: 4, backgroundColor: i === index ? colors.primary : colors.lineStrong }} />)}
      </Row>
      <Col align="center" style={{ marginTop: -4 }}>
        <Row>
          {looks.filter(([look]) => look !== 'photo' || photo !== undefined).map(([look, name, color]) => (
            <LookButton key={look} look={look} name={name} color={color} selected={chosen[content] === look} onPress={() => setChosen({ ...chosen, [content]: look })} />
          ))}
        </Row>
      </Col>
    </Screen>
  );
}
