import { useRouter } from 'expo-router';
import { useLayoutEffect, useRef, type ComponentRef } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { Button, haptic, RoundButton } from '@/components/button';
import { Card, Tile } from '@/components/card';
import { Col, Row } from '@/components/layout';
import { Pott } from '@/components/pott';
import { Score } from '@/components/stars';
import { Swap } from '@/components/swap';
import { useAboveTabBar } from '@/components/tab-bar';
import { Text } from '@/components/text';
import { MAX_WIDTH, useTheme } from '@/components/theme';
import type { Feast } from '@/demo/data';
import { visits } from '@/demo/history';
import { plural } from '@/lib/format';
import { t } from '@/lib/i18n';
import { fit, reveal, type Edges, type Frame } from '@/map/camera';
import { usePins } from '@/map/pins';
import { placeOf } from '@/map/still';
import { regions } from '@/map/tiles';
import { createCamera, fly, MapCanvas, MapCredit, MapTouch, show, useCamera, viewOf } from '@/map/view';

const region = regions.Hannover;
const middle = { x: 5600, y: 7600, m: 8 };

/** Der Ausschnitt auf der Seite und das Vollbild teilen sich Kamera und Auswahl. So geht das eine ohne Sprung ins andere über. */
export const roundsCamera = createCamera(middle);
const useChosen = create<{ id?: string }>(() => ({}));

/** Ein Eintrag pro Restaurant in Hannover, beste zuerst. */
const placesOf = (feasts: Feast[]) =>
  visits(feasts).map((visit) => ({ ...visit, ...placeOf(visit.restaurant) })).filter((place) => place.region === region).sort((a, b) => b.score - a.score);

/** Zeigt alle Restaurants dieser Festmahle auf einmal und wählt das beste. */
export function showAll(feasts: Feast[], frame: Frame, edges: Edges) {
  const places = placesOf(feasts);
  useChosen.setState({ id: undefined });
  show(roundsCamera, places.length ? fit(places, region, frame, edges) : middle);
}

type PlacesMapProps = {
  feasts: Feast[];
  frame: Frame;
  edges: Edges;
  /** Abstand der Karte des gewählten Restaurants vom Rand. */
  inset: { side: number; bottom: number };
  /** Ein Tipp dorthin, wo kein Restaurant ist. */
  onFree?: () => void;
};

/** Stadtplan mit allen Restaurants und ihren Noten. Unten steht das gewählte. */
export function PlacesMap({ feasts, frame, edges, inset, onFree }: PlacesMapProps) {
  const { shadows } = useTheme();
  const router = useRouter();
  const places = placesOf(feasts);
  const id = useChosen((state) => state.id);
  const chosen = places.find(({ restaurant }) => restaurant.id === id) ?? places[0];
  const select = (key: string) => {
    // Schon gewählt. Bei einem Doppeltipp hielte der zweite Tipp sonst das Zoomen an.
    if (useChosen.getState().id === key) return;
    haptic('select');
    useChosen.setState({ id: key });
    const place = places.find(({ restaurant }) => restaurant.id === key);
    // Oben liegt in einer Ecke ein Knopf, unter ihm soll das gewählte nicht stehen.
    if (place) fly(roundsCamera, reveal(place, viewOf(roundsCamera), region, frame, { ...edges, top: edges.top + 36 }));
  };
  const { pins, tap } = usePins({
    pins: places.map(({ restaurant, score, x, y }) => ({ key: restaurant.id, name: restaurant.name, x, y, score })),
    active: chosen?.restaurant.id,
    camera: roundsCamera,
    onSelect: select,
  });
  return (
    <>
      <MapTouch region={region} camera={roundsCamera} frame={frame} onTap={(at, view) => tap(at, view, frame)} onFree={onFree}>
        <MapCanvas region={region} camera={roundsCamera} frame={frame}>{pins}</MapCanvas>
      </MapTouch>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: inset.side, right: inset.side, bottom: inset.bottom, gap: 8 }}>
        <MapCredit />
        {chosen && (
          <Swap id={chosen.restaurant.id}>
            <Card onPress={() => router.push(`/restaurant/${chosen.restaurant.id}`)} style={{ boxShadow: shadows.raised }}>
              <Row gap={12}>
                <Tile icon="restaurant" tone="primary" size={40} />
                <Col gap={2} flex={1}>
                  <Text v="labelL">{chosen.restaurant.name}</Text>
                  <Text v="bodyS" color="muted">{chosen.restaurant.area} · {plural(chosen.feasts.length, t('Besuch'), t('Besuche'))}</Text>
                </Col>
                <Score value={chosen.score} />
              </Row>
            </Card>
          </Swap>
        )}
      </View>
    </>
  );
}

/** So hoch ist alles, was auf der Runden-Seite über der Karte steht. */
const ABOVE = 232;

function useFrame(): Frame {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const below = useAboveTabBar();
  const width = Math.min(window.width, MAX_WIDTH) - 32;
  const height = Math.max(300, window.height - insets.top - ABOVE - below);
  return { width, height, ax: width / 2, ay: height / 2 };
}

/** Bevor die Gruppe irgendwo gegessen hat: der Stadtplan blass und ohne Bedienung, davor, was hier bald steht. */
export function EmptyMap({ onCurrent }: { onCurrent: () => void }) {
  const { colors, shadows } = useTheme();
  const frame = useFrame();
  const camera = useCamera(middle);
  return (
    <View style={{ height: frame.height, borderRadius: 20, overflow: 'hidden', justifyContent: 'center', padding: 24 }}>
      <View aria-hidden pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, opacity: 0.45 }}><MapCanvas region={region} camera={camera} frame={frame} /></View>
      <Card big gap={8} style={{ alignItems: 'center', boxShadow: shadows.raised }}>
        <Pott mood="hungry" size={96} />
        <Text v="titleS" center accessibilityRole="header">{t('Hier wächst eure Karte')}</Text>
        <Text color="muted" center>{t('Noch habt ihr nirgends gegessen. Nach jedem Festmahl steht hier ein Restaurant mehr, mit eurer Note.')}</Text>
        <Button size={48} label={t('Zur aktuellen Runde')} onPress={onCurrent} style={{ marginTop: 8 }} />
      </Card>
      <MapCredit style={{ position: 'absolute', left: 10, bottom: 10 }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 20, borderWidth: 1, borderColor: colors.line }} />
    </View>
  );
}

/** Karte aller Festmahle auf der Runden-Seite. Sie füllt den Platz bis zur Tab-Leiste, ein Tipp neben die Restaurants öffnet sie im Vollbild. */
export function RoundsMap({ feasts, round }: { feasts: Feast[]; /** Nur diese Runde ist zu sehen. */ round?: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const box = useRef<ComponentRef<typeof View>>(null);
  const frame = useFrame();
  const { height } = frame;
  const edges = { top: 62, bottom: 104, side: 44 };
  const ids = feasts.map((feast) => feast.id).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Nur andere Festmahle rücken die Karte zurecht, nicht jede neue Größe.
  useLayoutEffect(() => showAll(feasts, frame, edges), [ids]);

  const open = () => box.current?.measureInWindow((_left, top) => router.push({ pathname: '/round/map', params: { ...(round && { round }), middle: String(Math.round(top + height / 2)) } }));
  return (
    <View ref={box} collapsable={false} style={{ height, borderRadius: 20, overflow: 'hidden' }}>
      <PlacesMap feasts={feasts} frame={frame} edges={edges} inset={{ side: 10, bottom: 10 }} onFree={open} />
      <RoundButton icon="expand" look="surface" size={40} iconSize={20} label={t('Karte im Vollbild')} onPress={open} style={{ position: 'absolute', top: 10, right: 10 }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 20, borderWidth: 1, borderColor: colors.line }} />
    </View>
  );
}
