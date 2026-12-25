import { useState } from 'react';
import { Image, View, type ViewStyle } from 'react-native';

import type { Frame } from './camera';
import { Needle } from './pins';
import { regions, spots } from './tiles';
import { MapCanvas, MapCredit, OnMap, useCamera } from './view';
import { useTheme } from '@/components/theme';
import type { Restaurant } from '@/demo/data';

/** Auf welchem Stadtplan ein Restaurant wo liegt. Wo ein von Hand angelegtes steht, weiß niemand, es kommt in die Mitte. */
export function placeOf({ city, x, y }: Pick<Restaurant, 'city' | 'x' | 'y'>) {
  const region = regions[city] ?? regions.Hannover;
  return { region, x: x ?? region.width / 2, y: y ?? region.height / 2 };
}

/** Kleiner Ausschnitt für Listen. Von Hand angelegte Restaurants haben kein eigenes Bild und bekommen die Innenstadt. */
export function MapThumb({ restaurant, pin, style }: { restaurant: Restaurant; pin: number; style: ViewStyle }) {
  const { scheme, colors } = useTheme();
  return (
    <View accessibilityLabel="Karte" style={[{ overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }, style]}>
      <Image source={(spots[restaurant.id] ?? spots.hiller)[scheme]} style={{ position: 'absolute', width: '100%', height: '100%' }} />
      <View style={{ paddingBottom: (pin * 55) / 48 }}><Needle size={pin} /></View>
    </View>
  );
}

/** Größerer Ausschnitt mit Straßennamen, füllt den Platz, den er bekommt. */
export function MapStill({ restaurant, pin, style }: { restaurant: Pick<Restaurant, 'city' | 'x' | 'y'>; pin: number; style: ViewStyle }) {
  const { colors } = useTheme();
  const [size, setSize] = useState<{ width: number; height: number }>();
  const place = placeOf(restaurant);
  return (
    <View accessibilityLabel="Karte" onLayout={({ nativeEvent: { layout } }) => setSize({ width: Math.ceil(layout.width), height: Math.ceil(layout.height) })} style={[{ overflow: 'hidden', backgroundColor: colors.fill }, style]}>
      {size && <Filled key={`${place.x} ${place.y}`} place={place} pin={pin} frame={{ ...size, ax: size.width / 2, ay: size.height / 2 + pin / 3 }} />}
    </View>
  );
}

function Filled({ place: { region, x, y }, pin, frame }: { place: ReturnType<typeof placeOf>; pin: number; frame: Frame }) {
  const camera = useCamera({ x, y, m: 1.8 });
  return (
    <View style={{ position: 'absolute', top: 0, left: 0 }}>
      <MapCanvas region={region} camera={camera} frame={frame}>
        <OnMap at={{ x, y }} camera={camera}><Needle size={pin} /></OnMap>
      </MapCanvas>
      {frame.height > 150 && <MapCredit style={{ position: 'absolute', left: 8, bottom: 8 }} />}
    </View>
  );
}
