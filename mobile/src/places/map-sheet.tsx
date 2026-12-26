import { Stack } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Platform, Pressable, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { GestureDetector, usePinchGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, LayoutAnimationConfig, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { RoundButton } from '@/components/button';
import { useBack } from '@/components/screen';
import { MAX_WIDTH, useTheme } from '@/components/theme';
import { ScrollUnderClock, TopEdge } from '@/components/top-edge';
import type { Restaurant } from '@/demo/data';
import { t } from '@/lib/i18n';
import { Needle } from '@/map/pins';
import { placeOf } from '@/map/still';
import { fly, MapCanvas, MapCredit, MapTouch, OnMap, useCamera } from '@/map/view';
import { landing } from './landing';

/** Hier liegt das Blatt in Ruhe, die Nadel steht mittig darüber. */
const REST = 228;
const PIN = 165;
/** So nah ist der Stadtplan am Anfang, in Metern je Punkt. */
const START = 1.8;
/** So weit reicht der Zurück-Knopf herunter, mit etwas Luft. */
const BUTTON = 60;
const WEB = Platform.OS === 'web';

/** Feste Karte, über die sich das Blatt mit dem Inhalt schiebt. Zieht man das Blatt herunter, füllt die Karte den Screen, und man kann in ihr wischen und zoomen. */
export function MapSheet({ restaurant, children }: { restaurant: Restaurant; children: ReactNode }) {
  const { colors, shadows } = useTheme();
  const back = useBack();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const { width, height } = useWindowDimensions();
  /** Bei großer Karte bleiben Name, Adresse und Öffnungszeiten unten stehen. */
  const peek = Math.max(132, insets.bottom + 114);
  const open = Math.max(REST + 1, height - peek);
  /** Scrollstand in Ruhe. Bei 0 ist das Blatt unten und die Karte groß. */
  const rest = open - REST;

  const { region, x, y } = placeOf(restaurant);
  const home = { x, y, m: START };
  const camera = useCamera(home);
  const screen = Math.min(width, MAX_WIDTH);
  // Solange sie klein ist, liegt die Karte etwas höher. Deshalb reicht sie unten weiter als der Screen.
  const frame = { width: screen, height: height + open / 2 - PIN, ax: screen / 2, ay: open / 2 };

  const scroll = useAnimatedRef<Animated.ScrollView>();
  const offset = useSharedValue(rest);
  const from = useRef(rest);
  const [full, setFull] = useState(false);
  const go = (y: number) => scroll.current?.scrollTo({ y, animated: !still });

  // `contentOffset` kennt der Browser nicht.
  useLayoutEffect(() => scroll.current?.scrollTo({ y: rest, animated: false }), [scroll, rest]);

  const settle = (y: number, aim?: number) => {
    from.current = landing({ start: from.current, y, aim, rest });
    if (from.current !== y) go(from.current);
  };

  // Im Browser meldet niemand das Ende einer Bewegung. Es ist da, wenn nichts mehr scrollt und kein Finger aufliegt.
  const touching = useRef(false);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wait = (touched = touching.current) => {
    touching.current = touched;
    clearTimeout(idle.current);
    if (!touched) idle.current = setTimeout(() => settle(offset.get()), 120);
  };

  const onScroll = useAnimatedScrollHandler(({ contentOffset }) => {
    offset.value = contentOffset.y;
  });
  useAnimatedReaction(
    () => offset.value < rest / 2,
    (now, was) => {
      if (was === null || now === was) return;
      scheduleOnRN(setFull, now);
      if (!now) fly(camera, home);
    },
  );
  // Die Karte steht fest, solange sich das Blatt darüberschiebt. Erst beim Herunterziehen wandert die Nadel in die neue Mitte.
  const centered = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(offset.value, [0, rest], [0, PIN - open / 2], 'clamp') }] }));
  // Kommt das Blatt oben an, schiebt es den Zurück-Knopf hinaus, sonst läge er auf dem Text.
  const edge = useDerivedValue(() => open - offset.value);
  const pushed = useAnimatedStyle(() => ({ transform: [{ translateY: Math.min(0, edge.value - insets.top - BUTTON) }] }));
  // Wer auf der kleinen Karte zwei Finger auseinanderzieht, will sie groß haben.
  const spread = usePinchGesture({
    onActivate: () => scheduleOnRN(go, 0),
    onUpdate: ({ scaleChange }) => camera.m.set(Math.min(START, Math.max(1, camera.m.get() / scaleChange))),
  });

  useEffect(() => {
    if (!full) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      scroll.current?.scrollTo({ y: rest, animated: !still });
      return true;
    });
    return () => subscription.remove();
  }, [full, rest, scroll, still]);

  return (
    <View style={{ flex: 1, overflow: 'hidden', backgroundColor: colors.fill }}>
      {/* Auf der großen Karte bewegt der Finger die Karte, er wischt nicht zurück. */}
      <Stack.Screen options={{ gestureEnabled: !full }} />
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, centered]}>
        <MapCanvas region={region} camera={camera} frame={frame}>
          <OnMap at={home} camera={camera}><Needle size={48} /></OnMap>
        </MapCanvas>
      </Animated.View>
      <MapCredit style={{ position: 'absolute', left: 10, bottom: peek + 10 }} />
      <ScrollUnderClock
        ref={scroll}
        style={{ marginTop: insets.top }}
        contentOffset={{ x: 0, y: rest }}
        snapToOffsets={[rest]}
        snapToStart={false}
        snapToEnd={false}
        scrollEventThrottle={16}
        onScrollBeginDrag={({ nativeEvent }) => {
          from.current = nativeEvent.contentOffset.y;
        }}
        onScrollEndDrag={({ nativeEvent }) => settle(nativeEvent.contentOffset.y, nativeEvent.targetContentOffset?.y)}
        {...(WEB
          ? {
              onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
                offset.set(nativeEvent.contentOffset.y);
                wait();
              },
              onTouchStart: () => wait(true),
              onTouchEnd: () => wait(false),
              onTouchCancel: () => wait(false),
            }
          : { onScroll })}
      >
        <GestureDetector gesture={spread}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Karte: {street}, groß zeigen', { street: restaurant.street })} disabled={full} onPress={() => go(0)} style={{ height: open - insets.top }} />
        </GestureDetector>
        <View style={{ minHeight: height - REST, gap: 24, paddingTop: 24, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 24), borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.bg, boxShadow: shadows.raised }}>
          {/* Unter dem Ende des Blatts läge sonst die Karte frei, sobald man weiter zieht. */}
          {!WEB && <View style={{ position: 'absolute', top: '100%', left: 0, right: 0, height, backgroundColor: colors.bg }} />}
          <View style={{ position: 'absolute', top: 8, alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong }} />
          <LayoutAnimationConfig skipEntering>{children}</LayoutAnimationConfig>
          {full && <Pressable accessibilityRole="button" accessibilityLabel={t('Karte wieder klein')} onPress={() => go(rest)} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: peek }} />}
        </View>
      </ScrollUnderClock>
      {full && <MapTouch region={region} camera={camera} frame={frame} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: open }} />}
      <TopEdge cut={edge} />
      <Animated.View style={[{ position: 'absolute', left: 16, top: insets.top + 4 }, pushed]}>
        <RoundButton icon={full ? 'close' : 'back'} look="surface" label={full ? t('Karte schließen') : t('Zurück')} onPress={full ? () => go(rest) : back} />
      </Animated.View>
    </View>
  );
}
