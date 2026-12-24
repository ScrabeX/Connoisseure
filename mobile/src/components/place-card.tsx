import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Col, Row } from './layout';
import { StreetMap } from './map';
import { Text } from './text';
import { colors, shadows } from './theme';
import { whereIs, type Restaurant } from '@/demo/data';

/** „Marienstraße · Hannover“. Der Punkt rutscht aus dem Bild, wenn der Ort in die nächste Zeile muss. */
export function Where({ restaurant }: { restaurant: Restaurant }) {
  return (
    <View accessible accessibilityLabel={whereIs(restaurant).join(', ')} style={{ overflow: 'hidden' }}>
      <Row style={{ flexWrap: 'wrap', marginLeft: -11 }}>
        {whereIs(restaurant).map((part) => (
          <Row key={part} align="flex-start">
            <Text v="bodyS" color="muted" center style={{ width: 11 }}>·</Text>
            <Text v="bodyS" color="muted">{part}</Text>
          </Row>
        ))}
      </Row>
    </View>
  );
}

type PlaceProps = { restaurant: Restaurant; onPress?: () => void; children?: ReactNode };

/** Restaurant als Karte, links ein Ausschnitt vom Stadtplan. */
export function PlaceCard({ restaurant, note, onPress, children }: PlaceProps & { note?: string }) {
  return (
    <Pressable
      accessibilityRole={onPress && 'button'}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', minHeight: 124, borderRadius: 20, backgroundColor: colors.surface, boxShadow: shadows.card, opacity: pressed ? 0.8 : 1 })}
    >
      <StreetMap turn={restaurant.turn} pin={26} style={{ width: 96, borderTopLeftRadius: 20, borderBottomLeftRadius: 20 }} />
      <Col flex={1} justify="center" gap={12} style={{ paddingVertical: 14, paddingLeft: 14, paddingRight: 16 }}>
        <Col gap={2}>
          <Text v="titleS">{restaurant.name}</Text>
          <Where restaurant={restaurant} />
          {!!note && <Text v="voiceS" style={{ marginTop: 4 }}>„{note}“</Text>}
        </Col>
        {children}
      </Col>
    </Pressable>
  );
}

/** Restaurant als Zeile einer Liste. */
export function PlaceRow({ restaurant, onPress, children }: PlaceProps) {
  return (
    <Pressable accessibilityRole={onPress && 'button'} disabled={!onPress} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingVertical: 12, paddingHorizontal: 16 }}>
      <StreetMap turn={restaurant.turn} pin={20} style={{ width: 48, height: 48, borderRadius: 12 }} />
      <Col flex={1} gap={2}>
        <Text v="labelL">{restaurant.name}</Text>
        <Where restaurant={restaurant} />
      </Col>
      {children}
    </Pressable>
  );
}

/** Weicher Übergang am unteren Rand, darüber schweben Knöpfe. */
export function BottomFade({ height = 72 }: { height?: number }) {
  return <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height, backgroundImage: `linear-gradient(rgba(245,242,238,0), ${colors.bg} 62%)` }} />;
}
