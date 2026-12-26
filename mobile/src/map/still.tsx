import { useRef, useState, type ComponentRef } from 'react';
import { Image, View, type ViewStyle } from 'react-native';

import { hold, type Frame, type View as MapView } from './camera';
import { Needle } from './pins';
import { regions, spots } from './tiles';
import { MapCanvas, MapCredit, MapTouch, OnMap, useCamera, viewOf } from './view';
import { RoundButton } from '@/components/button';
import { useTheme } from '@/components/theme';
import type { Restaurant } from '@/demo/data';
import { t } from '@/lib/i18n';

/** Auf welchem Stadtplan ein Restaurant wo liegt. Wo ein von Hand angelegtes steht, weiß niemand, es kommt in die Mitte. */
export function placeOf({ city, x, y }: Pick<Restaurant, 'city' | 'x' | 'y'>) {
  const region = regions[city] ?? regions.Hannover;
  return { region, x: x ?? region.width / 2, y: y ?? region.height / 2 };
}

/** Kleiner Ausschnitt für Listen. Von Hand angelegte Restaurants haben kein eigenes Bild und bekommen die Innenstadt. */
export function MapThumb({ restaurant, pin, style }: { restaurant: Restaurant; pin: number; style: ViewStyle }) {
  const { scheme, colors } = useTheme();
  return (
    <View accessibilityLabel={t('Karte')} style={[{ overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }, style]}>
      <Image source={(spots[restaurant.id] ?? spots.hiller)[scheme]} style={{ position: 'absolute', width: '100%', height: '100%' }} />
      <View style={{ paddingBottom: (pin * 55) / 48 }}><Needle size={pin} /></View>
    </View>
  );
}

type StillProps = {
  restaurant: Pick<Restaurant, 'city' | 'x' | 'y'>;
  pin: number;
  style: ViewStyle;
  /** Damit lässt sich der Ausschnitt wischen und zoomen, und ein Tipp öffnet das Vollbild. `middle` ist die Höhe auf dem Bildschirm, auf der die Stelle `view` liegt. */
  onOpen?: (view: MapView, middle: number) => void;
};

/** Größerer Ausschnitt mit Straßennamen, füllt den Platz, den er bekommt. */
export function MapStill({ restaurant, pin, style, onOpen }: StillProps) {
  const { colors } = useTheme();
  const [size, setSize] = useState<{ width: number; height: number }>();
  const place = placeOf(restaurant);
  return (
    <View accessibilityLabel={t('Karte')} onLayout={({ nativeEvent: { layout } }) => setSize({ width: Math.ceil(layout.width), height: Math.ceil(layout.height) })} style={[{ overflow: 'hidden', backgroundColor: colors.fill }, style]}>
      {size && <Filled key={`${place.x} ${place.y}`} place={place} pin={pin} frame={{ ...size, ax: size.width / 2, ay: size.height / 2 + pin / 3 }} onOpen={onOpen} />}
    </View>
  );
}

function Filled({ place: { region, x, y }, pin, frame, onOpen }: { place: ReturnType<typeof placeOf>; frame: Frame } & Pick<StillProps, 'pin' | 'onOpen'>) {
  const camera = useCamera(hold({ x, y, m: 1.8 }, region, frame));
  const box = useRef<ComponentRef<typeof View>>(null);
  const plan = (
    <MapCanvas region={region} camera={camera} frame={frame}>
      <OnMap at={{ x, y }} camera={camera}><Needle size={pin} /></OnMap>
    </MapCanvas>
  );
  const open = () => box.current?.measureInWindow((_left, top) => onOpen?.(viewOf(camera), top + frame.ay));
  return (
    <View ref={box} collapsable={false} style={{ position: 'absolute', top: 0, left: 0 }}>
      {onOpen ? <MapTouch region={region} camera={camera} frame={frame} onFree={open}>{plan}</MapTouch> : plan}
      {frame.height > 150 && <MapCredit style={{ position: 'absolute', left: 8, bottom: 8 }} />}
      {onOpen && <RoundButton icon="expand" look="surface" size={36} iconSize={18} label={t('Karte im Vollbild')} onPress={open} style={{ position: 'absolute', top: 8, right: 8 }} />}
    </View>
  );
}
