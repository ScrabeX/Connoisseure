import { BlurView } from 'expo-blur';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { clamp, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Höhe in Prozent und Stärke. Jede Schicht verwischt noch einmal, was die tieferen schon verwischt haben, so wird es nach oben immer unschärfer. */
const layers = [[100, 3], [75, 5], [50, 8], [25, 12]] as const;
/** Hintergrund und dunkler Kopf als RGB. Ein Verlauf nach `transparent` würde unterwegs grau. */
const washes = { light: '245,242,238', dark: '35,26,29' };

/** Lässt den Inhalt einer Liste über ihren Anfang hinaus bis unter die Uhr scrollen. Im Browser geht das nicht, dort hört er an der Kopfzeile auf. */
export const goesUnder = Platform.OS === 'web' ? undefined : ({ overflow: 'visible' } as const);

type TopEdgeProps = {
  /** So hoch ist eine Kopfzeile unter der Uhr. Hinter ihrem Titel ist der Rand kräftiger, damit er lesbar bleibt. */
  header?: number;
  tint?: keyof typeof washes;
  /** Kante im Inhalt, vom oberen Bildschirmrand gemessen. Der dunkle Rand reicht nur bis zu ihr, der helle fängt erst dort an. */
  cut?: SharedValue<number>;
};

/**
 * Unter Uhr und Akku liegt keine Leiste: Der Inhalt scrollt durch und wird nach oben unscharf und blass, wie bei Instagram.
 * iOS legt so einen Rand selbst über Listen, die ganz oben anfangen, ab Version 27 aber als festen Balken. Deshalb fangen unsere darunter an.
 */
export function TopEdge({ header = 0, tint = 'light', cut }: TopEdgeProps) {
  const { top } = useSafeAreaInsets();
  const height = top + (header && header + 12);
  const dark = tint === 'dark';
  const part = useAnimatedStyle(() => {
    const at = cut ? clamp(cut.value, 0, height) : 0;
    return dark ? { top: 0, height: at } : { top: at, height: height - at };
  });
  const wash = (alpha: number) => `rgba(${washes[tint]},${alpha})`;
  const middle = header ? `${wash(0.88)} ${top + 0.7 * header}px` : `${wash(0.62)} 55%`;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, overflow: 'hidden', justifyContent: dark ? 'flex-start' : 'flex-end' }, part]}>
      <View style={{ height }}>
        {layers.map(([part, intensity]) => <BlurView key={part} tint={tint} intensity={intensity} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: `${part}%` }} />)}
        <View style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(${wash(1)}, ${middle}, ${wash(0)})` }]} />
      </View>
    </Animated.View>
  );
}
