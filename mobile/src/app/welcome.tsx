import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Col, Row } from '@/components/layout';
import { Footer } from '@/components/screen';
import { Text } from '@/components/text';
import { MAX_WIDTH, useTheme } from '@/components/theme';
import { useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';
import { makeSlides, STAGE } from '@/start/slides';

/** Platz für Text und Knopf unter der Bühne. */
const BELOW = 340;

export default function WelcomeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { slide = '0' } = useLocalSearchParams<{ slide?: string }>();
  const signedIn = useDemo((state) => state.signedIn);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [index, setIndex] = useState(Number(slide));
  const width = Math.min(window.width, MAX_WIDTH);
  // Auf kleinen Handys schrumpft die Bühne, damit der Text ganz zu sehen bleibt.
  const scale = Math.min(1, Math.max(0.5, (window.height - insets.top - insets.bottom - BELOW) / STAGE.height));
  const slides = makeSlides();
  const last = index === slides.length - 1;
  const go = (next: number, animated = true) => pager.current?.scrollTo({ x: next * width, animated });
  // Aus der Hilfe heraus schaut man die Einführung nur noch mal an.
  const finish = () => (signedIn ? router.back() : router.push('/login'));

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.bg }}>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onLayout={() => go(index, false)}
        onScroll={({ nativeEvent }) => setIndex(Math.min(slides.length - 1, Math.max(0, Math.round(nativeEvent.contentOffset.x / width))))}
      >
        {slides.map(({ title, text, picture }) => (
          <View key={title} style={{ width }}>
            <View style={{ height: STAGE.height * scale, alignItems: 'center' }}>
              <View style={{ transform: [{ scale }], transformOrigin: 'top' }}>{picture}</View>
            </View>
            <Col gap={12} style={{ paddingTop: 32, paddingHorizontal: 24 }}>
              <Text v="display" center accessibilityRole="header">{title}</Text>
              <Text v="bodyL" color="muted" center>{text}</Text>
            </Col>
          </View>
        ))}
      </ScrollView>
      <Button size={36} variant="text" label={signedIn ? t('Schließen') : t('Überspringen')} onPress={finish} style={{ position: 'absolute', top: insets.top, right: 8, minHeight: 44 }} />
      <Footer>
        <Row gap={6} justify="center" accessibilityLabel={t('Schritt {n} von {count}', { n: index + 1, count: slides.length })} style={{ paddingBottom: 8 }}>
          {slides.map(({ title }, i) => (
            <Animated.View
              key={title}
              style={{
                width: i === index ? 24 : 8, height: 8, borderRadius: 4, backgroundColor: i === index ? colors.primary : colors.lineStrong,
                transitionProperty: ['width', 'backgroundColor'], transitionDuration: '0.2s',
              }}
            />
          ))}
        </Row>
        <Button label={last ? (signedIn ? t('Fertig') : t('Los geht’s')) : t('Weiter')} onPress={() => (last ? finish() : go(index + 1))} />
      </Footer>
    </View>
  );
}
