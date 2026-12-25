import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedRef, useDerivedValue, useScrollOffset, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Button, RoundButton } from '@/components/button';
import { Icon } from '@/components/icon';
import { Col } from '@/components/layout';
import { BigScore, CategoryBars } from '@/components/score-board';
import { Footer, useBack } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { colors } from '@/components/theme';
import { goesUnder, TopEdge } from '@/components/top-edge';
import type { Restaurant, Scores } from '@/demo/data';

type DetailScreenProps = {
  over: string;
  restaurant: Restaurant;
  /** Datum und Ort. */
  line: string;
  scoreLabel: string;
  score: number;
  scores: Scores;
  weights?: Scores;
  /** Rechts neben der großen Note. */
  beside?: ReactNode;
  onShare?: () => void;
  children: ReactNode;
};

const BUTTON = 44;

/** Ob `value` noch über `limit` liegt. */
function useAbove(value: SharedValue<number>, limit: number) {
  const [above, setAbove] = useState(true);
  useAnimatedReaction(
    () => value.value > limit,
    (now, was) => {
      if (was !== null && now !== was) scheduleOnRN(setAbove, now);
    },
    [limit],
  );
  return above;
}

/** Ein Festmahl zum Nachlesen: dunkler Kopf mit Note und Kategorien, darunter Fotos und Kommentare. */
export function DetailScreen({ over, restaurant, line, scoreLabel, score, scores, weights, beside, onShare, children }: DetailScreenProps) {
  const router = useRouter();
  const back = useBack();
  const insets = useSafeAreaInsets();
  // Der Screen bleibt unter dem nächsten geladen. Dort wäre die weiße Uhr auf hellem Grund nicht zu lesen.
  const inFront = useIsFocused();

  const scroll = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollOffset(scroll);
  const head = useSharedValue(Infinity);
  /** So weit unten hört der dunkle Kopf auf, vom oberen Bildschirmrand gemessen. */
  const end = useDerivedValue(() => insets.top + head.value - offset.value);
  const clockOnDark = useAbove(end, insets.top / 2);
  const buttonOnDark = useAbove(end, insets.top + BUTTON / 2);

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.bg }}>
      {inFront && <StatusBar animated style={clockOnDark ? 'light' : 'dark'} />}
      <Animated.ScrollView ref={scroll} showsVerticalScrollIndicator={false} style={goesUnder} contentContainerStyle={{ paddingBottom: onShare ? 24 : Math.max(insets.bottom, 24) }}>
        {/* Beim Ziehen über den Rand hinaus bleibt es oben dunkel. */}
        <View style={{ position: 'absolute', top: -600, left: 0, right: 0, height: 601, backgroundColor: colors.dark }} />
        <View
          onLayout={({ nativeEvent }) => head.set(nativeEvent.layout.height)}
          style={{ gap: 20, paddingTop: BUTTON + 28, paddingHorizontal: 16, paddingBottom: 24, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, backgroundColor: colors.dark }}
        >
          <Col gap={2}>
            <Text v="over" color="accentOnDark">{over}</Text>
            <Pressable accessibilityRole="link" accessibilityHint="Öffnet das Restaurant" onPress={() => router.push(`/restaurant/${restaurant.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
              <Name v="display" room={(screen) => screen - 74} color="onDark" accessibilityRole="header" style={{ flexShrink: 1 }}>{restaurant.name}</Name>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' }}><Icon name="chevron" color="onDark" /></View>
            </Pressable>
            <Text color="onDark" style={{ opacity: 0.85 }}>{line}</Text>
          </Col>
          <BigScore label={scoreLabel} value={score}>{beside}</BigScore>
          <CategoryBars scores={scores} weights={weights} onDark />
        </View>
        <Col gap={24} style={{ paddingTop: 20, paddingHorizontal: 16 }}>{children}</Col>
      </Animated.ScrollView>
      <TopEdge tint="dark" cut={end} />
      <TopEdge cut={end} />
      <View style={{ position: 'absolute', left: 16, top: insets.top }}>
        <RoundButton icon="back" label="Zurück" look={buttonOnDark ? 'darkGlass' : 'glass'} color={buttonOnDark ? 'onDark' : 'text'} onPress={back} />
      </View>
      {onShare && <Footer><Button icon="share" label="Teilen" onPress={onShare} /></Footer>}
    </View>
  );
}
