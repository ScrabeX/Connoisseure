import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, RoundButton } from '@/components/button';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { CityMap } from '@/components/map';
import { Where } from '@/components/place-card';
import { useBack } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { colors, shadows } from '@/components/theme';
import { restaurants } from '@/demo/data';
import { isSaved, useDemo } from '@/demo/store';

const shown = ['broyhan', 'jante', 'clichy', 'hanoi', 'titus-bistro', 'gallo', 'titus'].flatMap((id) => restaurants.filter((restaurant) => restaurant.id === id));
const CARD = 326;
const GAP = 12;

export default function ProposeMapScreen() {
  const router = useRouter();
  const back = useBack();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ replace?: string }>();
  const demo = useDemo();
  const [active, setActive] = useState(shown[0].id);
  const cards = useRef<ComponentRef<typeof ScrollView>>(null);

  const select = (id: string) => {
    setActive(id);
    cards.current?.scrollTo({ x: shown.findIndex((restaurant) => restaurant.id === id) * (CARD + GAP) });
  };

  return (
    <View style={{ flex: 1 }}>
      <CityMap
        active={active}
        onSelect={select}
        pins={shown.map(({ id, name, x, y }) => ({ key: id, name, x, y, saved: isSaved(demo, id) }))}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 130, backgroundImage: `linear-gradient(${colors.bg} 24%, rgba(245,242,238,0))` }} />
      <Row gap={8} style={{ marginTop: insets.top, height: 56, paddingHorizontal: 16, paddingBottom: 4 }}>
        <RoundButton icon="close" label="Schließen" onPress={back} />
        <Pressable
          accessibilityRole="search"
          onPress={() => router.replace({ pathname: '/propose/search', params })}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.glass, boxShadow: shadows.glass }}
        >
          <Icon name="search" color="muted" />
          <Text v="bodyL" color="muted">Restaurant suchen</Text>
        </Pressable>
      </Row>
      <View style={{ flex: 1 }} pointerEvents="none" />
      <Button size={48} variant="white" icon="list" label="Liste" onPress={back} style={{ alignSelf: 'flex-end', marginRight: 16, marginBottom: 12, boxShadow: shadows.raised }} />
      <ScrollView
        ref={cards}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={CARD + GAP}
        decelerationRate="fast"
        scrollEventThrottle={32}
        onScroll={(event) => setActive(shown[Math.min(shown.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / (CARD + GAP))))].id)}
        style={{ flexGrow: 0, marginBottom: insets.bottom + 12 }}
        contentContainerStyle={{ gap: GAP, paddingHorizontal: 16 }}
      >
        {shown.map((restaurant) => (
          <View key={restaurant.id} style={{ width: CARD, gap: 16, padding: 18, borderRadius: 24, backgroundColor: colors.surface, boxShadow: shadows.raised }}>
            <Col gap={2}>
              <Name v="titleM" room={() => CARD - 36}>{restaurant.name}</Name>
              <Where restaurant={restaurant} />
            </Col>
            <Button size={44} label="Vorschlagen" onPress={() => router.push({ pathname: '/propose/plea', params: { ...params, restaurant: restaurant.id } })} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
