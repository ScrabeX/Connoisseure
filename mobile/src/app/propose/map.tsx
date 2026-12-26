import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, haptic, RoundButton } from '@/components/button';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { Where } from '@/components/place-card';
import { useBack } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { MAX_WIDTH, useTheme } from '@/components/theme';
import { restaurants } from '@/demo/data';
import { isSaved, useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';
import { fit, reveal } from '@/map/camera';
import { usePins } from '@/map/pins';
import { placeOf } from '@/map/still';
import { regions } from '@/map/tiles';
import { fly, MapCanvas, MapCredit, MapTouch, useCamera, viewOf } from '@/map/view';

const shown = ['broyhan', 'jante', 'clichy', 'hanoi', 'titus-bistro', 'gallo', 'titus'].flatMap((id) => restaurants.filter((restaurant) => restaurant.id === id)).map((restaurant) => ({ ...restaurant, ...placeOf(restaurant) }));
const region = regions.Hannover;
const CARD = 326;
const GAP = 12;

export default function ProposeMapScreen() {
  const { colors, shadows } = useTheme();
  const router = useRouter();
  const back = useBack();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ replace?: string }>();
  const demo = useDemo();
  const [active, setActive] = useState(shown[0].id);
  const cards = useRef<ComponentRef<typeof ScrollView>>(null);
  /** Zu dieser Karte fährt die Reihe nach einem Tipp. Die auf dem Weg dorthin zählen nicht. */
  const aim = useRef(-1);

  const window = useWindowDimensions();
  const width = Math.min(window.width, MAX_WIDTH);
  const frame = { width, height: window.height, ax: width / 2, ay: window.height / 2 };
  const edges = { top: insets.top + 120, bottom: insets.bottom + 240, side: 56 };
  const camera = useCamera(fit(shown, region, frame, edges));

  const choose = (index: number) => {
    const restaurant = shown[index];
    if (restaurant.id === active) return;
    setActive(restaurant.id);
    fly(camera, reveal(restaurant, viewOf(camera), region, frame, edges));
  };
  const { pins, tap } = usePins({
    pins: shown.map(({ id, name, x, y }) => ({ key: id, name, x, y, saved: isSaved(demo, id) })),
    active,
    camera,
    onSelect: (id) => {
      const index = shown.findIndex((restaurant) => restaurant.id === id);
      haptic('select');
      choose(index);
      aim.current = index;
      cards.current?.scrollTo({ x: index * (CARD + GAP) });
    },
  });
  const onScroll = (x: number) => {
    const index = Math.min(shown.length - 1, Math.max(0, Math.round(x / (CARD + GAP))));
    if (aim.current < 0) choose(index);
    else if (aim.current === index) aim.current = -1;
  };

  return (
    <View style={{ flex: 1 }}>
      <MapTouch region={region} camera={camera} frame={frame} onTap={(at, view) => tap(at, view, frame)} style={{ position: 'absolute', top: 0, left: 0 }}>
        <MapCanvas region={region} camera={camera} frame={frame}>{pins}</MapCanvas>
      </MapTouch>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 130, backgroundImage: `linear-gradient(${colors.bg} 24%, ${colors.bg}00)` }} />
      <Row gap={8} style={{ marginTop: insets.top, height: 56, paddingHorizontal: 16, paddingBottom: 4 }}>
        <RoundButton icon="close" label={t('Schließen')} onPress={back} />
        <Pressable
          accessibilityRole="search"
          onPress={() => router.replace({ pathname: '/propose/search', params })}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.glass, boxShadow: shadows.glass }}
        >
          <Icon name="search" color="muted" />
          <Text v="bodyL" color="muted">{t('Restaurant suchen')}</Text>
        </Pressable>
      </Row>
      <View style={{ flex: 1 }} pointerEvents="none" />
      <Row justify="space-between" align="flex-end" style={{ marginHorizontal: 16, marginBottom: 12, pointerEvents: 'box-none' }}>
        <MapCredit style={{ alignSelf: 'flex-end' }} />
        <Button size={48} variant="white" icon="list" label={t('Liste')} onPress={back} style={{ boxShadow: shadows.raised }} />
      </Row>
      <ScrollView
        ref={cards}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={CARD + GAP}
        decelerationRate="fast"
        scrollEventThrottle={32}
        onScrollBeginDrag={() => {
          aim.current = -1;
        }}
        onScroll={({ nativeEvent }) => onScroll(nativeEvent.contentOffset.x)}
        style={{ flexGrow: 0, marginBottom: insets.bottom + 12 }}
        contentContainerStyle={{ gap: GAP, paddingHorizontal: 16 }}
      >
        {shown.map((restaurant) => (
          <View key={restaurant.id} style={{ width: CARD, gap: 16, padding: 18, borderRadius: 24, backgroundColor: colors.surface, boxShadow: shadows.raised }}>
            <Col gap={2}>
              <Name v="titleM" room={() => CARD - 36}>{restaurant.name}</Name>
              <Where restaurant={restaurant} />
            </Col>
            <Button size={44} label={t('Vorschlagen')} onPress={() => router.push({ pathname: '/propose/plea', params: { ...params, restaurant: restaurant.id } })} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
