import { BlurView } from 'expo-blur';
import type { ComponentProps } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { clamp, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from './theme';

/** Höhe in Prozent und Stärke. Jede Schicht verwischt noch einmal, was die tieferen schon verwischt haben, so wird es nach oben immer unschärfer. */
const layers = [[100, 3], [75, 5], [50, 8], [25, 12]] as const;

const WEB = Platform.OS === 'web';
const list: ViewStyle | undefined = WEB ? undefined : { overflow: 'visible' };
/** Mit `visible` misst React Native den Inhalt nur noch so hoch wie die Liste und staucht ihn, das Ende wäre nicht zu erreichen. Absolut gelegt wird er so hoch, wie er ist. */
const content: ViewStyle = WEB ? { flexGrow: 1 } : { position: 'absolute', top: 0, left: 0, right: 0, minHeight: '100%' };

/** Liste, deren Inhalt über ihren Anfang hinaus bis unter die Uhr scrollt. Im Browser geht das nicht, dort hört er darunter auf. */
export function ScrollUnderClock({ style, contentContainerStyle, ...props }: ComponentProps<typeof Animated.ScrollView>) {
  return <Animated.ScrollView showsVerticalScrollIndicator={false} style={[list, style]} contentContainerStyle={[content, contentContainerStyle]} {...props} />;
}

type TopEdgeProps = {
  /** Worunter der Rand liegt: der Hintergrund der Seite oder ein dunkler Kopf. */
  over?: 'bg' | 'dark';
  /** Kante im Inhalt, vom oberen Bildschirmrand gemessen. Der dunkle Rand reicht nur bis zu ihr, der helle fängt erst dort an. */
  cut?: SharedValue<number>;
};

/**
 * Unter Uhr und Akku liegt keine Leiste: Der Inhalt scrollt durch und wird nach oben unscharf und blass, wie bei Instagram.
 * iOS legt so einen Rand selbst über Listen, die ganz oben anfangen, ab Version 27 aber als festen Balken. Deshalb fangen unsere darunter an.
 */
export function TopEdge({ over = 'bg', cut }: TopEdgeProps) {
  const { scheme, colors } = useTheme();
  const { top: height } = useSafeAreaInsets();
  const dark = over === 'dark';
  const part = useAnimatedStyle(() => {
    const at = cut ? clamp(cut.value, 0, height) : 0;
    return dark ? { top: 0, height: at } : { top: at, height: height - at };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, overflow: 'hidden', justifyContent: dark ? 'flex-start' : 'flex-end' }, part]}>
      <View style={{ height }}>
        {layers.map(([part, intensity]) => <BlurView key={part} tint={dark ? 'dark' : scheme} intensity={intensity} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: `${part}%` }} />)}
        <View style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(${colors[over]}, ${colors[over]}9E 55%, ${colors[over]}00)` }]} />
      </View>
    </Animated.View>
  );
}
