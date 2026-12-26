import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  clamp, FadeIn, FadeOut, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { haptic, RoundButton } from '@/components/button';
import { Segments } from '@/components/field';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { curve, once, useGlide } from '@/components/motion';
import { hideToast, showToast } from '@/components/overlay';
import { Press } from '@/components/press';
import { Screen, useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { light, MAX_WIDTH, ThemeContext, useTheme } from '@/components/theme';
import { web } from '@/components/wheel';
import { ME, totalScore } from '@/demo/data';
import { feastDetails } from '@/demo/history';
import { findRestaurant, saveSpecial, sharePost, unsharePost, useDemo, useGroup } from '@/demo/store';
import { ScaledStory, STORY_RATIO, type StoryContent, type StoryLook } from '@/feast/story-card';
import { formatScore } from '@/lib/format';
import { t, type Key } from '@/lib/i18n';
import { ShareRow } from '@/sheets/share';

const GAP = 12;
/** Kopf, Kreise, Knopf und Ziele samt Abständen. Was darüber hinaus an Höhe da ist, bekommt die Karte. */
const AROUND = 286;
/** So viel kleiner sind die Karten daneben. */
const SHRINK = 0.08;
const SPOT = 44;

const contentNames: Record<StoryContent, Key> = { rating: 'Bewertung', detail: 'Im Detail', plea: 'Plädoyer' };
const looks: [StoryLook, Key, string][] = [
  ['green', 'Grün', '#2E6650'], ['dark', 'Dunkel', light.colors.dark], ['copper', 'Kupfer', light.colors.accent], ['gingham', 'Karo', light.colors.accentFaint], ['photo', 'Nur Foto', light.colors.fill],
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
  const { colors } = useTheme();
  const still = useReducedMotion();
  const [shown, setShown] = useState(shared);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (shown === shared) return;
    const timer = setTimeout(() => setShown(shared), shared && !still ? 220 : 0);
    return () => clearTimeout(timer);
  }, [shown, shared, still]);
  return (
    <Press
      accessibilityRole="button"
      onPress={() => {
        setTouched(true);
        onPress();
      }}
      style={{ minHeight: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 28, overflow: 'hidden', backgroundColor: shared ? colors.primarySoft : colors.primary }}
    >
      <Animated.View key={String(shown)} style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, touched && !still && (shared && !shown ? flyAway : shown && arrive)]}>
        <Icon name={shown ? 'success' : 'feed'} color={shown ? 'onPrimarySoft' : 'onPrimary'} />
        <Text v="labelL" color={shown ? 'onPrimarySoft' : 'onPrimary'}>{shown ? t('Im Feed geteilt') : t('Im Feed teilen')}</Text>
      </Animated.View>
    </Press>
  );
}

function LookButton({ look, name, color, selected, onPress }: { look: StoryLook; name: string; color: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected }} onPress={onPress} style={{ width: SPOT, height: SPOT, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: color }}>
        {look === 'gingham' && <Svg width={28} height={28} style={{ position: 'absolute' }}><Path d="M0 0h7v28H0zM14 0h7v28h-7z" fill="rgba(184,80,47,0.45)" /><Path d="M0 0h28v7H0zM0 14h28v7H0z" fill="rgba(184,80,47,0.45)" /></Svg>}
        {look === 'photo' && <ThemeContext value={light}><Icon name="image" size={16} color="muted" /></ThemeContext>}
      </View>
    </Pressable>
  );
}

/** Die Karten daneben liegen etwas kleiner und wachsen auf dem Weg in die Mitte. */
function Slide({ index, position, width, children }: { index: number; position: SharedValue<number>; width: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    const away = clamp(index - position.value, -1, 1);
    return { transform: [{ translateX: (-away * SHRINK * width) / 2 }, { scale: 1 - SHRINK * Math.abs(away) }] };
  });
  return <Animated.View style={[style, web({ scrollSnapAlign: 'center' })]}>{children}</Animated.View>;
}

/** Eigene Bewertung als Bild. Die Reiter oben wechseln, was darauf steht, die Kreise das Design. */
export default function ShareScreen() {
  const { colors, shadows } = useTheme();
  const back = useBack();
  const still = useReducedMotion();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { feast: id } = useLocalSearchParams<{ feast?: string }>();
  const group = useGroup();
  const special = useDemo((state) => state.specials.find((other) => other.id === id));
  const feast = special ? undefined : feastDetails(group, id);
  const screen = Math.min(window.width, MAX_WIDTH);
  const bottom = Math.max(insets.bottom, 16);
  const width = Math.min(0.76 * screen, STORY_RATIO * (window.height - insets.top - bottom - AROUND));

  const pager = useAnimatedRef<Animated.ScrollView>();
  const position = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(({ contentOffset }) => {
    position.value = Math.max(0, contentOffset.x / (width + GAP));
  });
  const [index, setIndex] = useState(0);
  useAnimatedReaction(
    () => Math.round(position.value),
    (now, was) => {
      if (was !== null && now !== was) scheduleOnRN(setIndex, now);
    },
  );
  const [chosen, setChosen] = useState(firstLooks);
  const glide = useGlide('transform');

  const mine = special?.rating ?? feast?.reviews.find((review) => review.by === ME);
  const postId = special?.id ?? `own-${feast?.id}`;
  const shared = useDemo((state) => state.shared.some((post) => post.id === postId && !post.hidden));
  if (!mine) return null;

  const restaurant = findRestaurant((special ?? feast)?.restaurantId ?? '');
  const photo = special ? special.rating.photos[0] : feast?.photos.find((item) => item.by.name === ME)?.photo;
  // Das Plädoyer teilt man nur, wenn es das eigene ist.
  const plea = feast?.by === ME ? feast.plea : undefined;
  const contents: StoryContent[] = ['rating', 'detail', ...(plea ? ['plea' as const] : [])];
  const content = contents[Math.min(index, contents.length - 1)];
  const storyOf = (which: StoryContent) => ({ content: which, look: chosen[which], restaurant, scores: mine.scores, weights: feast?.weights, text: which === 'plea' ? (plea ?? '') : mine.comment, photo });
  const spots = looks.filter(([look]) => look !== 'photo' || photo !== undefined);
  // Beim laufenden Festmahl haben noch nicht alle bewertet, am Tisch sitzen sie trotzdem.
  const atTable = id && id !== 'current' ? feast?.reviews.filter((review) => !review.guest).length : group.attending.length;
  const show = (which: StoryContent) => pager.current?.scrollTo({ x: contents.indexOf(which) * (width + GAP), animated: !still });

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
    // Liegt über den Kreisen, damit Knopf und Ziele frei bleiben.
    showToast(t('Für Freunde sichtbar.'), { bottom: 158 + bottom - insets.bottom, action: { label: t('Zurücknehmen'), onPress: takeBack } });
  };

  return (
    <Screen
      header={
        <Row gap={12} style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <RoundButton icon="close" label={t('Schließen')} onPress={back} />
          <View style={{ flex: 1 }}><Segments small options={contents.map((value) => ({ value, label: t(contentNames[value]) }))} value={content} position={position} onChange={show} /></View>
        </Row>
      }
      gap={12}
      top={12}
      centered
      contentStyle={{ paddingHorizontal: 0, paddingBottom: 4 }}
      footer={
        <Col gap={16}>
          <FeedButton shared={shared} onPress={toFeed} />
          <ShareRow title={`${restaurant.name} · ${formatScore(totalScore(mine.scores, feast?.weights))}`} subtitle={t('Bild für deine Story')} picture={<View style={{ borderRadius: 8, overflow: 'hidden' }}><ScaledStory width={36} {...storyOf(content)} /></View>} />
        </Col>
      }
    >
      <Animated.ScrollView
        ref={pager}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={width + GAP}
        decelerationRate="fast"
        onScroll={onScroll}
        style={[{ flexGrow: 0, marginBottom: -24 }, web({ scrollSnapType: 'x mandatory' })]}
        contentContainerStyle={{ gap: GAP, paddingHorizontal: (screen - width) / 2, paddingBottom: 24 }}
      >
        {contents.map((which, i) => (
          <Slide key={which} index={i} position={position} width={width}>
            <Pressable accessibilityLabel={t('{v}, Karte {n} von {count}', { v: t(contentNames[which]), n: i + 1, count: contents.length })} onPress={() => show(which)}>
              <Animated.View key={chosen[which]} entering={FadeIn.duration(220)} exiting={FadeOut.duration(220)}><ScaledStory width={width} {...storyOf(which)} /></Animated.View>
            </Pressable>
          </Slide>
        ))}
      </Animated.ScrollView>
      <Row style={{ alignSelf: 'center', paddingHorizontal: 4, borderRadius: 999, backgroundColor: colors.surface, boxShadow: shadows.card }}>
        <Animated.View style={[{ position: 'absolute', left: 4 + (SPOT - 36) / 2, width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.primary, transform: [{ translateX: spots.findIndex(([look]) => look === chosen[content]) * SPOT }] }, glide]} />
        {spots.map(([look, name, color]) => (
          <LookButton key={look} look={look} name={t(name)} color={color} selected={chosen[content] === look} onPress={() => setChosen({ ...chosen, [content]: look })} />
        ))}
      </Row>
    </Screen>
  );
}
