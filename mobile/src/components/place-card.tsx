import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Col, Row } from './layout';
import { Text } from './text';
import { useTheme } from './theme';
import { whereIs, type Restaurant } from '@/demo/data';
import { t } from '@/lib/i18n';
import { MapThumb } from '@/map/still';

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

type PlaceProps = { restaurant: Restaurant; /** Der Knopf dazu. */ children: ReactNode };

/** Restaurant als Karte, links ein Ausschnitt vom Stadtplan. */
export function PlaceCard({ restaurant, note, children }: PlaceProps & { note?: string }) {
  const { colors, shadows } = useTheme();
  return (
    <View style={{ flexDirection: 'row', minHeight: 124, borderRadius: 20, backgroundColor: colors.surface, boxShadow: shadows.card }}>
      <MapThumb restaurant={restaurant} pin={26} style={{ width: 96, borderTopLeftRadius: 20, borderBottomLeftRadius: 20 }} />
      <Col flex={1} justify="center" gap={12} style={{ paddingVertical: 14, paddingLeft: 14, paddingRight: 16 }}>
        <Col gap={2}>
          <Text v="titleS">{restaurant.name}</Text>
          <Where restaurant={restaurant} />
          {!!note && <Text v="voiceS" style={{ marginTop: 4 }}>{t('„{text}“', { text: note })}</Text>}
        </Col>
        {children}
      </Col>
    </View>
  );
}

/** Restaurant als Zeile einer Liste. */
export function PlaceRow({ restaurant, children }: PlaceProps) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingVertical: 12, paddingHorizontal: 16 }}>
      <MapThumb restaurant={restaurant} pin={20} style={{ width: 48, height: 48, borderRadius: 12 }} />
      <Col flex={1} gap={2}>
        <Text v="labelL">{restaurant.name}</Text>
        <Where restaurant={restaurant} />
      </Col>
      {children}
    </View>
  );
}

/** Weicher Übergang am unteren Rand, darüber schweben Knöpfe. */
export function BottomFade({ height = 72 }: { height?: number }) {
  const { colors } = useTheme();
  return <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height, backgroundImage: `linear-gradient(${colors.bg}00, ${colors.bg} 62%)` }} />;
}
