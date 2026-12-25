import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Platform, Pressable, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { interpolate, LayoutAnimationConfig, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { RoundButton } from '@/components/button';
import { StreetMap } from '@/components/map';
import { useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { colors, shadows } from '@/components/theme';
import { goesUnder, TopEdge } from '@/components/top-edge';
import { landing } from './landing';

/** Hier liegt das Blatt in Ruhe, die Nadel steht mittig darüber. */
const REST = 228;
const PIN = 141;
const HEADER = 56;
const WEB = Platform.OS === 'web';

/** Feste Karte, über die sich das Blatt mit dem Inhalt schiebt. Zieht man das Blatt herunter, füllt die Karte den Screen. */
export function MapSheet({ title, turn, street, children }: { title: string; turn: number; street: string; children: ReactNode }) {
  const back = useBack();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const { height } = useWindowDimensions();
  /** Bei großer Karte bleiben Name, Adresse und Öffnungszeiten unten stehen. */
  const peek = Math.max(132, insets.bottom + 114);
  const open = Math.max(REST + 1, height - peek);
  /** Scrollstand in Ruhe. Bei 0 ist das Blatt unten und die Karte groß. */
  const rest = open - REST;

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
      if (was !== null && now !== was) scheduleOnRN(setFull, now);
    },
  );
  // Die Karte steht fest, solange sich das Blatt darüberschiebt. Erst beim Herunterziehen wandert die Nadel in die neue Mitte.
  const centered = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(offset.value, [0, rest], [0, PIN - open / 2], 'clamp') }] }));
  // Kommt das Blatt oben an, bekommt der Zurück-Knopf die Kopfzeile der anderen Unterseiten, sonst läge er auf dem Text.
  const edge = useDerivedValue(() => open - offset.value);
  const covered = open - insets.top - HEADER;
  const name = useAnimatedStyle(() => ({ opacity: interpolate(offset.value, [covered + 52, covered + 72], [0, 1], 'clamp') }));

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
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: open / 2 - height, height: 2 * height }, centered]}>
        <StreetMap turn={turn} street={street.replace(/ \d+\w?$/, '')} style={{ flex: 1 }} />
      </Animated.View>
      <Animated.ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        style={[goesUnder, { marginTop: insets.top }]}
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
        <Pressable accessibilityRole="button" accessibilityLabel={`Karte: ${street}, groß zeigen`} disabled={full} onPress={() => go(0)} style={{ height: open - insets.top }} />
        <View style={{ minHeight: height - REST, gap: 24, paddingTop: 24, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 24), borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.bg, boxShadow: shadows.raised }}>
          {/* Unter dem Ende des Blatts läge sonst die Karte frei, sobald man weiter zieht. */}
          {!WEB && <View style={{ position: 'absolute', top: '100%', left: 0, right: 0, height, backgroundColor: colors.bg }} />}
          <View style={{ position: 'absolute', top: 8, alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong }} />
          <LayoutAnimationConfig skipEntering>{children}</LayoutAnimationConfig>
          {full && <Pressable accessibilityRole="button" accessibilityLabel="Karte wieder klein" onPress={() => go(rest)} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: peek }} />}
        </View>
      </Animated.ScrollView>
      <TopEdge header={HEADER} cut={edge} />
      <Animated.View aria-hidden pointerEvents="none" style={[{ position: 'absolute', top: insets.top, left: 68, right: 68, height: HEADER - 4, justifyContent: 'center' }, name]}>
        <Text v="labelL" center numberOfLines={1}>{title}</Text>
      </Animated.View>
      <View style={{ position: 'absolute', left: 16, top: insets.top + 4 }}>
        <RoundButton icon={full ? 'close' : 'back'} look="surface" label={full ? 'Karte schließen' : 'Zurück'} onPress={full ? () => go(rest) : back} />
      </View>
    </View>
  );
}
