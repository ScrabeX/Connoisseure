import { useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedReaction } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { crowded, DOT, hit, type Frame, type Point, type Spot, type View as MapView } from './camera';
import { OnMap, type Camera } from './view';
import { Icon } from '@/components/icon';
import { Row } from '@/components/layout';
import { useGlide } from '@/components/motion';
import { Pop } from '@/components/swap';
import { Text } from '@/components/text';
import { type Color, useTheme } from '@/components/theme';
import { formatScore } from '@/lib/format';
import { t } from '@/lib/i18n';

export type MapPin = Point & {
  key: string;
  name: string;
  /** Mit Note steht eine Pille auf der Karte, sonst ein Kreis mit Besteck oder Lesezeichen. */
  score?: number;
  saved?: boolean;
};

/** Die kleine Spitze unter Pille und Kreis. */
const TAIL = 6;
function sizeOf({ score }: MapPin, active: boolean) {
  if (score === undefined) return active ? { width: 52, height: 52 + TAIL } : { width: 36, height: 36 + TAIL };
  return active ? { width: 74, height: 38 + TAIL } : { width: 60, height: 30 + TAIL };
}

/** Restaurants auf der Karte. Wichtigere stehen in `pins` weiter vorn: Wird es eng, bleiben ihre Pillen stehen und die anderen werden zu Punkten. */
export function usePins({ pins, active, camera, onSelect }: { pins: MapPin[]; active?: string; camera: Camera; onSelect: (key: string) => void }) {
  const [zoom, setZoom] = useState<number>();
  useAnimatedReaction(
    () => Math.round(Math.log2(camera.m.get()) * 6) / 6,
    (now, before) => {
      if (now !== before) scheduleOnRN(setZoom, now);
    },
  );
  const spots: Spot[] = [...pins].sort((a, b) => Number(b.key === active) - Number(a.key === active)).map((pin) => ({ key: pin.key, x: pin.x, y: pin.y, ...sizeOf(pin, pin.key === active) }));
  const small = zoom === undefined ? new Set<string>() : crowded(spots, 2 ** zoom);
  return {
    pins: zoom !== undefined && pins.map((pin) => <Pin key={pin.key} pin={pin} active={pin.key === active} small={small.has(pin.key)} camera={camera} onPress={() => onSelect(pin.key)} />),
    /** Wählt das Restaurant unter dem Finger. `false`, wenn dort nur Karte ist. */
    tap: (finger: Point, view: MapView, frame: Frame) => {
      const key = hit(finger, spots, small, view, frame);
      if (key) onSelect(key);
      return key !== undefined;
    },
  };
}

function Pin({ pin, active, small, camera, onPress }: { pin: MapPin; active: boolean; small: boolean; camera: Camera; onPress: () => void }) {
  const { colors, shadows } = useTheme();
  const weak = pin.score !== undefined && pin.score < 3.5;
  const strong = pin.saved || (pin.score ?? 0) >= 4.5;
  const [bg, text]: [Color, Color] = active ? ['accent', 'onAccent'] : strong ? ['primary', 'onPrimary'] : weak ? ['fill', 'muted'] : ['surface', 'text'];
  const size = sizeOf(pin, active);
  const shrinking = useGlide(['opacity', 'transform'], 220);
  return (
    <OnMap at={pin} camera={camera} order={active ? 3 : small ? 1 : 2}>
      {/* Getippt wird auf die Karte, sie sucht das nächste Restaurant. Hier drückt nur, wer die Karte vorgelesen bekommt. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={pin.score === undefined ? pin.name : `${pin.name}, ${t('Note {score}', { score: formatScore(pin.score) })}`}
        accessibilityState={{ selected: active }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={onPress}
        style={{ alignItems: 'center' }}
      >
        <Animated.View style={[{ transformOrigin: '50% 100%', opacity: small ? 0 : 1, transform: [{ scale: small ? 0.3 : 1 }] }, shrinking]}>
          <Pop on={active}>
            {pin.score === undefined ? (
              <View style={{ width: size.width, height: size.width, borderRadius: size.width, alignItems: 'center', justifyContent: 'center', backgroundColor: colors[bg], boxShadow: shadows.pin }}>
                <Icon name={pin.saved && !active ? 'bookmark' : 'restaurant'} size={active ? 24 : 18} color={text} filled={pin.saved && !active} />
              </View>
            ) : (
              <Row gap={4} justify="center" style={{ minWidth: size.width, height: size.height - TAIL, paddingHorizontal: active ? 13 : 10, borderRadius: 999, backgroundColor: colors[bg], boxShadow: shadows.pin }}>
                <Icon name="star" size={active ? 15 : 12} color={text} filled />
                <Text v="numberM" color={text} maxFontSizeMultiplier={1.2} style={{ fontSize: active ? 17 : 14 }}>{formatScore(pin.score)}</Text>
              </Row>
            )}
            <Svg width={14} height={8} viewBox="0 0 12 7" style={{ alignSelf: 'center', marginTop: -2 }}><Path d="M0 0h12L6 7z" fill={colors[bg]} /></Svg>
          </Pop>
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', bottom: -DOT / 2, width: DOT, height: DOT, borderRadius: DOT, borderWidth: 2.5, borderColor: colors.surface, backgroundColor: colors[bg === 'surface' ? 'control' : bg], boxShadow: shadows.pin, opacity: small ? 1 : 0, transform: [{ scale: small ? 1 : 0.4 }] }, shrinking]} />
        {pin.score === undefined && !small && (active || pin.saved) && (
          <View style={{ position: 'absolute', top: '100%', marginTop: 2, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, backgroundColor: colors.surface, boxShadow: shadows.pin }}>
            <Text v="labelS" numberOfLines={1} maxFontSizeMultiplier={1.2}>{pin.name}</Text>
          </View>
        )}
      </View>
    </OnMap>
  );
}

const NEEDLE = 'M24 55C16 44 5 35 5 22a19 19 0 0 1 38 0c0 13-11 22-19 33z';

/** Kupferne Nadel, ihre Spitze sitzt auf der Mitte der Unterkante. */
export function Needle({ size }: { size: number }) {
  const { colors } = useTheme();
  const small = size < 32;
  return (
    <Svg width={size} height={(size * 55) / 48} viewBox="0 0 48 55" style={{ overflow: 'visible' }}>
      {!small && <Ellipse cx={24} cy={55} rx={10} ry={3} fill="rgba(35,26,29,0.22)" />}
      <Path d={NEEDLE} fill={colors.accent} stroke={colors.surface} strokeWidth={3.5} />
      <Circle cx={24} cy={22} r={7} fill={colors.surface} />
    </Svg>
  );
}
