import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { clamp, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Button, haptic, RoundButton } from '@/components/button';
import { Segments } from '@/components/field';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { curve, once } from '@/components/motion';
import { hideToast, showToast } from '@/components/overlay';
import { Press } from '@/components/press';
import { Screen, useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { MAX_WIDTH, useTheme } from '@/components/theme';
import { web } from '@/components/wheel';
import { FORMER, ME, totalScore } from '@/demo/data';
import { feastDetails } from '@/demo/history';
import { addPhoto, findRestaurant, nextPhoto, ownPhotos, saveSpecial, sharePost, unsharePost, useDemo, useGroup } from '@/demo/store';
import { DesignPicker, PhotoTile } from '@/feast/design-picker';
import { MissingPhoto } from '@/feast/missing-photo';
import { possibleStyle, type Story, type StoryColor, type StoryContent, type StoryDesign } from '@/feast/story';
import { ScaledStory, STORY_RATIO } from '@/feast/story-card';
import { formatScore } from '@/lib/format';
import { ShareRow } from '@/sheets/share';

const GAP = 12;
/** Kopf, Kacheln, Knopf und Ziele samt Abständen. Was darüber hinaus an Höhe da ist, bekommt die Karte. */
const AROUND = 315;
/** Kleiner wird sie nicht, dann scrollt der Bildschirm. */
const SMALLEST = 176;
/** So viel kleiner sind die Karten daneben. */
const SHRINK = 0.08;

const contentNames: Record<StoryContent, string> = { rating: 'Bewertung', detail: 'Im Detail', plea: 'Plädoyer' };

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
        <Text v="labelL" color={shown ? 'onPrimarySoft' : 'onPrimary'}>{shown ? 'Im Feed geteilt' : 'Im Feed teilen'}</Text>
      </Animated.View>
    </Press>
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

/** Eigene Bewertung als Bild. Die Reiter oben wechseln, was darauf steht, die Kacheln darunter Foto, Design und Farbe. */
export default function ShareScreen() {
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
  const width = Math.max(SMALLEST, Math.min(0.76 * screen, STORY_RATIO * (window.height - insets.top - bottom - AROUND)));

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

  const postId = special?.id ?? `own-${feast?.id}`;
  const post = useDemo((state) => state.shared.find((other) => other.id === postId && !other.hidden));
  const own = special ? special.rating.photos : ownPhotos(feast?.photos ?? []);
  // Was gerade auf der Karte ist. Ohne Foto und ohne Design ist sie noch leer.
  const [card, setCard] = useState<Pick<Story, 'photo' | 'photoBy' | 'design'> | undefined>(() => {
    if (post) return { photo: post.story.photo, photoBy: post.story.photoBy, design: post.story.design };
    return own.length ? { photo: own[0], design: 'lot' } : undefined;
  });
  const [colors, setColors] = useState<Partial<Record<StoryDesign, StoryColor>>>(post ? { [post.story.design]: post.story.color } : {});

  const mine = special?.rating ?? feast?.reviews.find((review) => review.by === ME);
  if (!mine) return null;

  const restaurant = findRestaurant((special ?? feast)?.restaurantId ?? '');
  const score = totalScore(mine.scores, feast?.weights);
  // Das Plädoyer teilt man nur, wenn es das eigene ist.
  const plea = feast?.by === ME ? feast.plea : undefined;
  const contents: StoryContent[] = card ? ['rating', 'detail', ...(plea ? ['plea' as const] : [])] : ['rating'];
  const content = contents[Math.min(index, contents.length - 1)];
  const storyOf = (which: StoryContent): Story => ({
    content: which, restaurant, scores: mine.scores, weights: feast?.weights, text: which === 'plea' ? (plea ?? '') : mine.comment,
    ...card, ...(card ? possibleStyle({ design: card.design, color: colors[card.design] }, card.photo !== undefined) : { design: 'band', color: 'green' }),
  });
  // Beim laufenden Festmahl haben noch nicht alle bewertet, am Tisch sitzen sie trotzdem.
  const atTable = id && id !== 'current' ? feast?.reviews.filter((review) => !review.guest).length : group.attending.length;
  const show = (which: StoryContent, animated = !still) => pager.current?.scrollTo({ x: contents.indexOf(which) * (width + GAP), animated });

  /** Von allen anderen am Tisch das neueste Foto. */
  const others = (feast?.photos ?? []).filter(({ by }, i, all) => by.name !== ME && by.name !== FORMER && all.findIndex((other) => other.by.name === by.name) === i).slice(0, 3);
  const take = (photo: number, photoBy?: string) => setCard({ photo, photoBy, design: card?.photo === undefined ? 'lot' : card.design });
  const shoot = () => {
    const photo = nextPhoto(own);
    if (special) saveSpecial({ ...special, rating: { ...special.rating, photos: [...own, photo] } });
    else addPhoto(photo, id);
    take(photo);
  };
  // Ein Tipp auf die Kachel blättert durch die eigenen Fotos, nach dem letzten kommen die Karten ohne Foto.
  const at = card?.photo === undefined || card.photoBy ? -1 : own.indexOf(card.photo);
  const next = own[at + 1];
  const turn = () => {
    if (next !== undefined) return take(next);
    if (at >= 0) return setCard({ design: 'words' });
    show('rating', false);
    setCard(undefined);
  };

  const takeBack = () => (special ? saveSpecial({ ...special, forFriends: false }) : unsharePost(postId));
  const toFeed = () => {
    if (post) {
      hideToast();
      takeBack();
      return;
    }
    haptic('success');
    const story = storyOf(content);
    if (special) saveSpecial({ ...special, forFriends: true }, story);
    else sharePost({ id: postId, by: ME, occasion: `Festmahl mit ${atTable} Leuten · gerade eben`, story });
    // Liegt über den Kacheln, damit Knopf und Ziele frei bleiben.
    showToast('Für Freunde sichtbar.', { bottom: 158 + bottom - insets.bottom, action: { label: 'Zurücknehmen', onPress: takeBack } });
  };

  return (
    <Screen
      header={
        <Row gap={12} style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <RoundButton icon="close" label="Schließen" onPress={back} />
          {card
            ? <View style={{ flex: 1 }}><Segments small options={contents.map((value) => ({ value, label: contentNames[value] }))} value={content} position={position} onChange={(value) => show(value)} /></View>
            : <Text v="labelL" center accessibilityRole="header" style={{ flex: 1, paddingRight: 56 }}>Deine Karte</Text>}
        </Row>
      }
      top={8}
      centered
      contentStyle={{ paddingHorizontal: 0, paddingBottom: 16 }}
      footer={
        <>
          <DesignPicker
            design={card?.design}
            photo={card?.photo}
            colors={colors}
            score={score}
            onPick={({ design, color }) => {
              haptic('select');
              setCard({ ...card, design });
              setColors({ ...colors, [design]: color });
            }}
          >
            <PhotoTile
              photo={card?.photo}
              caption={card?.photo === undefined ? 'Foto' : (card.photoBy ?? (own.length > 1 ? `${at + 1} von ${own.length}` : 'Dein Foto'))}
              label={next !== undefined ? 'Nächstes Foto' : at >= 0 ? 'Ohne Foto' : 'Foto hinzufügen'}
              urgent={!card}
              onPress={turn}
            />
          </DesignPicker>
          <Col gap={14} style={{ minHeight: 144 }}>
            {card ? (
              <>
                <FeedButton shared={!!post} onPress={toFeed} />
                <ShareRow title={`${restaurant.name} · ${formatScore(score)}`} subtitle="Bild für deine Story" picture={<View style={{ borderRadius: 8, overflow: 'hidden' }}><ScaledStory width={36} {...storyOf(content)} /></View>} />
              </>
            ) : (
              <>
                <Button icon="camera" label="Foto machen" onPress={shoot} />
                <Row gap={8}>
                  <Button variant="soft" size={48} label="Aus Fotos wählen" onPress={shoot} style={{ flex: 1, paddingHorizontal: 8 }} />
                  <Button variant="quiet" size={48} label="Ohne Foto teilen" onPress={() => setCard({ design: 'words' })} style={{ flex: 1, paddingHorizontal: 8 }} />
                </Row>
              </>
            )}
          </Col>
        </>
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
            <Pressable accessible={!!card} accessibilityLabel={card && `${contentNames[which]}, Karte ${i + 1} von ${contents.length}`} onPress={card && (() => show(which))}>
              <ScaledStory width={width} {...storyOf(which)}>{!card && <MissingPhoto others={others} onTake={({ photo, by }) => take(photo, by.name)} />}</ScaledStory>
            </Pressable>
          </Slide>
        ))}
      </Animated.ScrollView>
    </Screen>
  );
}
