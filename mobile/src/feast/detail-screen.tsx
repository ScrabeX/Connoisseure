import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedRef, useDerivedValue, useScrollOffset, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Button, RoundButton } from '@/components/button';
import { Icon } from '@/components/icon';
import { Col } from '@/components/layout';
import { BigScore, CategoryBars } from '@/components/score-board';
import { Footer, useBack } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { ScrollUnderClock, TopEdge } from '@/components/top-edge';
import type { Restaurant, Scores } from '@/demo/data';
import { t } from '@/lib/i18n';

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

/** Ein Festmahl zum Nachlesen: dunkler Kopf mit Note und Kategorien, darunter Fotos und Kommentare. */
export function DetailScreen({ over, restaurant, line, scoreLabel, score, scores, weights, beside, onShare, children }: DetailScreenProps) {
  const { scheme, colors } = useTheme();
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
  const [clockOnDark, setClockOnDark] = useState(true);
  useAnimatedReaction(
    () => end.value > insets.top / 2,
    (now, was) => {
      if (was !== null && now !== was) scheduleOnRN(setClockOnDark, now);
    },
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.bg }}>
      {inFront && <StatusBar animated style={clockOnDark || scheme === 'dark' ? 'light' : 'dark'} />}
      <ScrollUnderClock ref={scroll} contentContainerStyle={{ paddingBottom: onShare ? 24 : Math.max(insets.bottom, 24) }}>
        {/* Beim Ziehen über den Rand hinaus bleibt es oben dunkel. */}
        <View style={{ position: 'absolute', top: -600, left: 0, right: 0, height: 601, backgroundColor: colors.dark }} />
        <View
          onLayout={({ nativeEvent }) => head.set(nativeEvent.layout.height)}
          style={{ gap: 20, paddingHorizontal: 16, paddingBottom: 24, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, backgroundColor: colors.dark }}
        >
          <RoundButton icon="back" label={t('Zurück')} look="dark" color="onDark" onPress={back} style={{ marginBottom: 8 }} />
          <Col gap={2}>
            <Text v="over" color="accentOnDark">{over}</Text>
            <Pressable accessibilityRole="link" accessibilityHint={t('Öffnet das Restaurant')} onPress={() => router.push(`/restaurant/${restaurant.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
              <Name v="display" room={(screen) => screen - 74} color="onDark" accessibilityRole="header" style={{ flexShrink: 1 }}>{restaurant.name}</Name>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' }}><Icon name="chevron" color="onDark" /></View>
            </Pressable>
            <Text color="onDark" style={{ opacity: 0.85 }}>{line}</Text>
          </Col>
          <BigScore label={scoreLabel} value={score}>{beside}</BigScore>
          <CategoryBars scores={scores} weights={weights} onDark />
        </View>
        <Col gap={24} style={{ paddingTop: 20, paddingHorizontal: 16 }}>{children}</Col>
      </ScrollUnderClock>
      <TopEdge over="dark" cut={end} />
      <TopEdge cut={end} />
      {onShare && <Footer><Button icon="share" label={t('Teilen')} onPress={onShare} /></Footer>}
    </View>
  );
}
