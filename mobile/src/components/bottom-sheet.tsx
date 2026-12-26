import { createContext, use, useEffect, useEffectEvent, type ReactElement, type ReactNode } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewProps, type ViewStyle } from 'react-native';
import { GestureDetector, useExclusiveGestures, useNativeGesture, usePanGesture, type PanGesture } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { t } from '@/lib/i18n';
import { Row } from './layout';
import { softly } from './motion';
import { goesAway } from './pull';
import { raised, ThemeContext, useTheme } from './theme';

// Alles, was ein Blatt von unten kann: Es gleitet herein, folgt dem Finger und gleitet beim Schließen wieder hinaus.

const IN = 320;
const OUT = 240;
const WEB = Platform.OS === 'web';

type StageState = {
  /** So weit ist das Blatt heruntergezogen. */
  y: SharedValue<number>;
  /** So hoch ist es. Bei einem Dialog bleibt das 0, den kann man nicht ziehen. */
  height: SharedValue<number>;
  /** Losgelassen: Das Blatt gleitet ganz hinaus oder federt zurück. */
  release: (away: boolean, speed: number) => void;
  /** Schließen mit einem Tipp auf den Griff oder daneben, oder mit Zurück. */
  close: () => void;
};

const StageContext = createContext<StageState | null>(null);

export function useStage() {
  const stage = use(StageContext);
  if (!stage) throw new Error('useStage geht nur innerhalb von <Stage>.');
  return stage;
}

const hideKeyboard = () => Keyboard.dismiss();

/** Der Platz für ein Blatt oder einen Dialog. Dahinter ist es abgedunkelt, und je weiter das Blatt heruntergezogen ist, desto heller wird es. */
export function Stage({ onClosed, children }: { /** Räumt ab, sobald das Blatt draußen ist. */ onClosed: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  const y = useSharedValue(0);
  const height = useSharedValue(0);
  const leaving = useSharedValue(false);
  const release = (away: boolean, speed: number) => {
    'worklet';
    leaving.set(away);
    if (away) scheduleOnRN(hideKeyboard);
    // Reanimated rechnet auf `duration` noch die Hälfte drauf, bis die Feder steht.
    const spring = { duration: (away ? OUT : IN) / 1.5, energyThreshold: 1e-4, dampingRatio: 1, velocity: speed, overshootClamping: true };
    y.set(
      withSpring(away ? height.get() : 0, spring, (arrived) => {
        if (arrived && away) scheduleOnRN(onClosed);
      }),
    );
  };
  const close = () => (height.get() > 0 ? release(true, 0) : onClosed());
  // Sobald das Blatt hinausgleitet, lässt sich dahinter schon wieder tippen.
  const dim = useAnimatedStyle(() => ({ opacity: height.get() > 0 ? 1 - y.get() / height.get() : 1, pointerEvents: leaving.get() ? 'none' : 'auto' }));

  const goBack = useEffectEvent(close);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, []);

  return (
    <StageContext value={{ y, height, release, close }}>
      <Animated.View entering={FadeIn.duration(IN)} exiting={FadeOut.duration(OUT)} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <Animated.View style={[{ flex: 1 }, dim]}>
          <Pressable accessibilityLabel={t('Schließen')} onPress={close} style={{ flex: 1, backgroundColor: colors.scrim }} />
        </Animated.View>
      </Animated.View>
      {children}
    </StageContext>
  );
}

/** Das Blatt selbst, so hoch wie sein Inhalt oder mit `tall` so hoch wie der Platz. */
export function Panel({ tall = false, look, children }: { tall?: boolean; look?: ViewStyle; children: ReactNode }) {
  const theme = useTheme();
  const { colors, shadows } = theme;
  const { y, height, close } = useStage();
  const edge = { originY: useWindowDimensions().height };
  const size: ViewStyle = tall ? { flex: 1 } : { flexShrink: 1 };
  const pulled = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <Animated.View entering={SlideInDown.duration(IN).easing(softly).withInitialValues(edge)} exiting={SlideOutDown.duration(OUT).easing(softly).withTargetValues(edge)} style={size}>
      <Animated.View
        accessibilityViewIsModal
        onAccessibilityEscape={close}
        onLayout={({ nativeEvent }) => height.set(nativeEvent.layout.height)}
        style={[size, { borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.raised, boxShadow: shadows.raised }, look, pulled]}
      >
        <ThemeContext value={raised(theme)}>{children}</ThemeContext>
      </Animated.View>
    </Animated.View>
  );
}

/** Die Geste, die das Blatt an dieser Stelle zieht. */
const DragContext = createContext<PanGesture | null>(null);

function useDrag(enabled: boolean | SharedValue<boolean>) {
  const { y, height, release } = useStage();
  const start = useSharedValue(0);
  return usePanGesture({
    enabled,
    activeOffsetY: 8,
    failOffsetY: -8,
    failOffsetX: [-16, 16],
    onActivate: () => start.set(y.get()),
    onUpdate: ({ translationY }) => y.set(Math.min(height.get(), Math.max(0, start.get() + translationY))),
    onDeactivate: ({ canceled, velocityY }) => release(!canceled && goesAway({ y: y.get(), speed: velocityY, height: height.get() }), velocityY),
  });
}

/** Hier lässt sich das Blatt anfassen. Im Browser nur mit `mouse`: Die Maus würde beim Loslassen sonst auf das klicken, woran sie gezogen hat. */
export function Grab({ mouse = false, children }: { mouse?: boolean; children: ReactElement }) {
  const drag = useDrag(mouse || !WEB);
  return (
    <DragContext value={drag}>
      <GestureDetector gesture={drag}>{children}</GestureDetector>
    </DragContext>
  );
}

/** Der Griff. Ein Tipp darauf schließt auch, denn wischen können Tastatur und Screenreader nicht. */
function Grip() {
  const { colors } = useTheme();
  const { y, close } = useStage();
  // Wer ihn mit der Maus zieht und loslässt, hat ihn nicht angetippt.
  const tap = () => y.get() === 0 && close();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('Schließen')} onPress={tap} style={{ alignSelf: 'center', paddingTop: 8, paddingBottom: 16, paddingHorizontal: 40 }}>
      <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong }} />
    </Pressable>
  );
}

/** Fester Kopf mit Griff. */
export function PanelHead({ style, children }: { style?: ViewStyle; children: ReactNode }) {
  return (
    <Grab mouse>
      <View>
        <Grip />
        <Row gap={12} style={[{ paddingHorizontal: 16, paddingBottom: 16 }, style]}>{children}</Row>
      </View>
    </Grab>
  );
}

/** So viel Platz braucht der Griff über dem Inhalt. */
export const GRIP = 29;

/** Nur der Griff: Alles andere scrollt darunter weg und läuft weich aus. */
export function PanelGrip() {
  const { colors } = useTheme();
  return (
    <Grab mouse>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, backgroundImage: `linear-gradient(${colors.raised} 50%, ${colors.raised}00)` }}><Grip /></View>
    </Grab>
  );
}

/** Das eigene Scrollen einer Liste als Geste, damit klar ist, wem der Finger gehört. Mit `block` wartet das Ziehen, bis die Liste nicht will. */
const useScrolling = (block?: PanGesture) => useNativeGesture({ disallowInterruption: true, shouldCancelWhenOutside: false, block });

/** Inhalt, der bei Bedarf scrollt. Steht er ganz oben, zieht der Finger das Blatt herunter. */
export function PanelScroll(props: ScrollViewProps) {
  const atTop = useSharedValue(!WEB);
  const drag = useDrag(atTop);
  const gesture = useExclusiveGestures(drag, useScrolling());
  return (
    <DragContext value={drag}>
      <GestureDetector gesture={gesture}>
        <ScrollView keyboardShouldPersistTaps="handled" scrollEventThrottle={16} onScroll={({ nativeEvent }) => atTop.set(!WEB && nativeEvent.contentOffset.y <= 0)} {...props} />
      </GestureDetector>
    </DragContext>
  );
}

/** Für eine Liste, die sich im Blatt selbst dreht: Sie bewegt sich unter dem Finger, nicht das Blatt. */
export function KeepsStill({ children }: { children: ReactElement }) {
  const drag = use(DragContext);
  return drag ? <Holding drag={drag}>{children}</Holding> : children;
}

function Holding({ drag, children }: { drag: PanGesture; children: ReactElement }) {
  return <GestureDetector gesture={useScrolling(drag)}>{children}</GestureDetector>;
}
