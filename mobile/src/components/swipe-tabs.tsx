import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import Animated, {
  clamp, measure, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useReducedMotion, useScrollOffset, useSharedValue,
  type AnimatedRef, type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Segments } from './field';
import { MAX_WIDTH, TAB_BAR_SPACE } from './theme';
import { web } from './wheel';

const ON_THE_WAY = -1;

type SwipeTabsProps<T extends string> = {
  options: { value: T; label: string; page: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  /** Die Liste, in der alles steht. Die Seiten teilen sich ihren Scrollstand. */
  scroll: AnimatedRef<Animated.ScrollView>;
};

/** Reiter eines Haupt-Tabs, zwischen denen man auch seitlich wischt, wie bei Instagram. Die Kapsel folgt dem Finger. */
export function SwipeTabs<T extends string>({ options, value, onChange, scroll }: SwipeTabsProps<T>) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const window = useWindowDimensions();
  const width = Math.min(window.width, MAX_WIDTH);
  const wanted = options.findIndex((option) => option.value === value);
  /** Die Seite, die ganz zu sehen ist. Nur ihre Höhe zählt. */
  const [at, setAt] = useState(wanted);
  const [nearest, setNearest] = useState(wanted);

  const pager = useAnimatedRef<Animated.ScrollView>();
  const x = useSharedValue(wanted * width);
  const y = useScrollOffset(scroll);
  const shown = useSharedValue(wanted);
  /** Ziel nach einem Tipp. Seiten auf dem Weg dorthin zählen nicht als angekommen. */
  const aim = useSharedValue(ON_THE_WAY);
  /** So weit rutschen die Nachbarn nach unten, damit man von weiter unten auf ihren Anfang wischt und nicht mitten hinein. */
  const lift = useSharedValue(0);
  const position = useDerivedValue(() => clamp(x.value / width, 0, options.length - 1));

  const onScroll = useAnimatedScrollHandler(({ contentOffset }) => {
    x.value = contentOffset.x;
  });
  useAnimatedReaction(
    () => Math.round(position.value),
    (page, before) => {
      if (before !== null && page !== before) scheduleOnRN(setNearest, page);
    },
  );

  const arrive = (page: number) => {
    setAt(page);
    if (page !== wanted) onChange(options[page].value);
  };
  useAnimatedReaction(
    () => (Math.abs(x.value - Math.round(x.value / width) * width) <= 1 ? Math.round(x.value / width) : ON_THE_WAY),
    (page, before) => {
      if (page === before) return;
      const start = measure(pager)?.pageY ?? Infinity;
      const hidden = Math.max(0, insets.top + 8 - start);
      if (page === ON_THE_WAY) lift.value = hidden;
      else if (page !== shown.value && (aim.value === ON_THE_WAY || aim.value === page)) {
        // Alles in einem Bild: Die neue Seite rutscht zurück an ihren Platz, und die Liste scrollt genauso weit nach oben. Zu sehen ist davon nichts.
        if (hidden) scrollTo(scroll, 0, y.value - hidden, false);
        lift.value = 0;
        shown.value = page;
        scheduleOnRN(arrive, page);
      }
    },
    [width, insets.top, wanted, onChange],
  );

  useLayoutEffect(() => pager.current?.scrollTo({ x: shown.get() * width, animated: false }), [pager, shown, width]);
  useEffect(() => {
    if (wanted === shown.get()) return;
    aim.set(wanted);
    pager.current?.scrollTo({ x: wanted * width, animated: !still });
  }, [aim, pager, shown, still, wanted, width]);

  return (
    <>
      <Segments value={options[nearest].value} position={position} onChange={onChange} options={options} />
      <Animated.ScrollView
        ref={pager}
        horizontal
        pagingEnabled={Platform.OS !== 'web'}
        showsHorizontalScrollIndicator={false}
        scrollsToTop={false}
        onScroll={onScroll}
        onTouchStart={() => aim.set(ON_THE_WAY)}
        style={[{ marginHorizontal: -16 }, web({ scrollSnapType: 'x mandatory' })]}
        contentContainerStyle={{ width: options.length * width }}
      >
        {options.map(({ value: name, page }, i) => (
          <Page key={name} index={i} current={i === at} shown={shown} lift={lift} width={width} minHeight={window.height - insets.top - 8} paddingBottom={TAB_BAR_SPACE + insets.bottom / 2}>{page}</Page>
        ))}
      </Animated.ScrollView>
    </>
  );
}

type PageProps = { index: number; current: boolean; shown: SharedValue<number>; lift: SharedValue<number>; width: number; minHeight: number; paddingBottom: number; children: ReactNode };

function Page({ index, current, shown, lift, width, minHeight, paddingBottom, children }: PageProps) {
  const lifted = useAnimatedStyle(() => ({ transform: [{ translateY: index === shown.value ? 0 : lift.value }] }));
  const place = current ? { marginLeft: index * width } : { position: 'absolute' as const, top: 0, left: index * width };
  return (
    <Animated.View aria-hidden={!current} style={[place, { width, minHeight, paddingBottom, paddingHorizontal: 16 }, web({ scrollSnapAlign: 'start' }), lifted]}>{children}</Animated.View>
  );
}
