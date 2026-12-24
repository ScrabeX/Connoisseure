import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RoundButton } from '@/components/button';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { BigScore, CategoryBars } from '@/components/score-board';
import { useBack } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { colors } from '@/components/theme';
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

/** Ein Festmahl zum Nachlesen: dunkler Kopf mit Note und Kategorien, darunter Fotos und Kommentare. */
export function DetailScreen({ over, restaurant, line, scoreLabel, score, scores, weights, beside, onShare, children }: DetailScreenProps) {
  const router = useRouter();
  const back = useBack();
  const insets = useSafeAreaInsets();
  // Der Screen bleibt unter dem nächsten geladen. Dort wäre die weiße Uhr auf hellem Grund nicht zu lesen.
  const inFront = useIsFocused();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {inFront && <StatusBar style="light" />}
      <Row justify="space-between" style={{ paddingTop: insets.top, height: insets.top + 52, paddingHorizontal: 16, backgroundColor: colors.dark }}>
        <RoundButton icon="back" label="Zurück" look="dark" color="onDark" onPress={back} />
        {onShare && <RoundButton icon="share" label="Teilen" look="dark" color="onDark" onPress={onShare} />}
      </Row>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) }}>
        {/* Beim Ziehen über den Rand hinaus bleibt es oben dunkel. */}
        <View style={{ position: 'absolute', top: -600, left: 0, right: 0, height: 601, backgroundColor: colors.dark }} />
        <View style={{ gap: 20, paddingTop: 20, paddingHorizontal: 16, paddingBottom: 24, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, backgroundColor: colors.dark }}>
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
      </ScrollView>
    </View>
  );
}
