import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, RoundButton } from '@/components/button';
import { Card } from '@/components/card';
import { Col, Row } from '@/components/layout';
import { useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { MAX_WIDTH, useTheme } from '@/components/theme';
import { leavesApp } from '@/demo/only';
import { findRestaurant } from '@/demo/store';
import { t } from '@/lib/i18n';
import { hold } from '@/map/camera';
import { Needle } from '@/map/pins';
import { placeOf } from '@/map/still';
import { fly, MapCanvas, MapCredit, MapTouch, OnMap, useCamera } from '@/map/view';

/** Ein Restaurant auf der Karte im Vollbild. Sie fängt genau mit dem an, was im Ausschnitt zu sehen war, und zeigt drumherum mehr. */
export default function PlaceMapScreen() {
  const { shadows } = useTheme();
  const back = useBack();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { id, middle, ...seen } = useLocalSearchParams<{ id: string; x: string; y: string; m: string; /** Auf dieser Höhe lag die Stelle `x`, `y`. */ middle: string }>();
  const { name, street, area, city, ...place } = findRestaurant(id);
  const { region, x, y } = placeOf({ city, ...place });
  const width = Math.min(window.width, MAX_WIDTH);
  const frame = { width, height: window.height, ax: width / 2, ay: Number(middle) };
  const view = { x: Number(seen.x), y: Number(seen.y), m: Number(seen.m) };
  const camera = useCamera(view);

  // Am Rand des Plans zeigt der Ausschnitt mehr, als das Vollbild kann.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Nur beim Öffnen.
  useEffect(() => fly(camera, hold(view, region, frame)), []);

  return (
    <View style={{ flex: 1 }}>
      <MapTouch region={region} camera={camera} frame={frame}>
        <MapCanvas region={region} camera={camera} frame={frame}>
          <OnMap at={{ x, y }} camera={camera}><Needle size={48} /></OnMap>
        </MapCanvas>
      </MapTouch>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: Math.max(insets.bottom, 16), gap: 8 }}>
        <MapCredit />
        <Card style={{ boxShadow: shadows.raised }}>
          <Row gap={12}>
            <Col gap={2} flex={1}>
              <Text v="labelL">{name}</Text>
              <Text v="bodyS" color="muted">{[street, area || city].filter(Boolean).join(' · ')}</Text>
            </Col>
            <Button size={44} variant="soft" icon="pin" label={t('Route')} onPress={() => leavesApp(t('die Karten-App'))} />
          </Row>
        </Card>
      </View>
      <RoundButton icon="close" look="surface" label={t('Karte schließen')} onPress={back} style={{ position: 'absolute', left: 16, top: insets.top + 4 }} />
    </View>
  );
}
