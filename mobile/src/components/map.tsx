import { Image, Pressable, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import { Icon } from './icon';
import { Row } from './layout';
import { Pop } from './swap';
import { Text } from './text';
import { colors, MAX_WIDTH, shadows, type Color } from './theme';
import { formatScore } from '@/lib/format';

const street = require('@/assets/demo/map-street.png');
const city = require('@/assets/demo/map-city.png');

const PIN = 'M24 55C16 44 5 35 5 22a19 19 0 0 1 38 0c0 13-11 22-19 33z';
const middle: ViewStyle = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' };

/** Gezeichneter Kartenausschnitt mit einer Nadel in der Mitte. `turn` dreht die Straßen, damit nicht jeder Ort gleich aussieht. Reicht in jeder Drehung über einen ganzen Screen. */
export function StreetMap({ turn = 0, pin = 48, street: name, style }: { turn?: number; pin?: number; /** Steht rechts auf der Straße. */ street?: string; style?: ViewStyle }) {
  const small = pin < 32;
  const size = small ? 709 : 1280;
  return (
    <View accessibilityLabel="Karte" style={[{ overflow: 'hidden', backgroundColor: colors.fill }, style]}>
      <View style={middle}>
        <View style={{ width: size, height: size, transform: [{ rotate: `${turn}deg` }] }}>
          <Image source={street} style={{ width: size, height: size }} />
          {name && <Text v="tab" color="muted" maxFontSizeMultiplier={1} numberOfLines={1} style={{ position: 'absolute', left: 767, top: 629, fontFamily: 'Inter-Medium', fontSize: 10 }}>{name}</Text>}
        </View>
      </View>
      <View style={[middle, { paddingBottom: pin }]}>
        <Svg width={pin} height={(pin * 60) / 48} viewBox="0 0 48 60">
          {!small && <Ellipse cx={24} cy={56} rx={10} ry={3} fill="rgba(35,26,29,0.22)" />}
          <Path d={PIN} fill={colors.accent} stroke={colors.surface} strokeWidth={3.5} />
          <Circle cx={24} cy={22} r={7} fill={colors.surface} />
        </Svg>
      </View>
    </View>
  );
}

type MapPin = {
  key: string;
  /** Punkt auf dem 390 × 844 großen Stadtplan. */
  x: number;
  y: number;
  name: string;
  /** Mit Note steht eine Pille auf der Karte, sonst ein Kreis mit Besteck oder Lesezeichen. */
  score?: number;
  saved?: boolean;
};

function Pin({ pin, zoom, active, onPress }: { pin: MapPin; zoom: number; active: boolean; onPress: () => void }) {
  const weak = pin.score !== undefined && pin.score < 3.5;
  const strong = pin.saved || (pin.score ?? 0) >= 4.5;
  const [bg, text]: [Color, Color] = active ? ['accent', 'onAccent'] : strong ? ['primary', 'onPrimary'] : weak ? ['fill', 'muted'] : ['surface', 'text'];
  const size = active ? 52 : 36;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={pin.score ? `${pin.name}, Note ${formatScore(pin.score)}` : pin.name}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{ position: 'absolute', left: pin.x * zoom - 60, bottom: (844 - pin.y) * zoom - 20, width: 120, alignItems: 'center', zIndex: active ? 2 : 1 }}
    >
      <Pop on={active}>
        {pin.score ? (
          <Row gap={4} style={{ height: active ? 38 : 30, paddingHorizontal: active ? 13 : 10, borderRadius: 999, backgroundColor: colors[bg], boxShadow: shadows.pin }}>
            <Icon name="star" size={active ? 15 : 12} color={text} filled />
            <Text v="numberM" color={text} style={{ fontSize: active ? 17 : 14 }}>{formatScore(pin.score)}</Text>
          </Row>
        ) : (
          <View style={{ width: size, height: size, borderRadius: size, alignItems: 'center', justifyContent: 'center', backgroundColor: colors[bg], boxShadow: shadows.pin }}>
            <Icon name={pin.saved && !active ? 'bookmark' : 'restaurant'} size={active ? 24 : 18} color={text} filled={pin.saved && !active} />
          </View>
        )}
        <Svg width={14} height={8} viewBox="0 0 12 7" style={{ alignSelf: 'center', marginTop: -2 }}>
          <Path d="M0 0h12L6 7z" fill={colors[bg]} />
        </Svg>
      </Pop>
      <Text v="labelS" numberOfLines={1} style={{ height: 20, textShadowColor: colors.surface, textShadowRadius: 4 }}>{pin.score || (!pin.saved && !active) ? '' : pin.name}</Text>
    </Pressable>
  );
}

/** Gezeichneter Stadtplan. Zeigt den Ausschnitt ab `top`. */
export function CityMap({ pins, active, onSelect, top = 0, style }: { pins: MapPin[]; active?: string; onSelect: (key: string) => void; top?: number; style?: ViewStyle }) {
  // Der Plan ist 390 × 844 gezeichnet und wächst mit, damit er auch auf großen Handys bis an den Rand reicht.
  const { width, height } = useWindowDimensions();
  const zoom = Math.max(1, Math.min(width, MAX_WIDTH) / 390, height / 844);
  return (
    <View style={[{ overflow: 'hidden', alignItems: 'center', backgroundColor: colors.fill }, style]}>
      <View style={{ width: 390 * zoom, height: 844 * zoom, marginTop: -top }}>
        <Image source={city} accessibilityLabel="Karte von Hannover" style={{ position: 'absolute', width: '100%', height: '100%' }} />
        {pins.map((pin) => <Pin key={pin.key} pin={pin} zoom={zoom} active={pin.key === active} onPress={() => onSelect(pin.key)} />)}
      </View>
    </View>
  );
}
