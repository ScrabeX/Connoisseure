import { Image } from 'expo-image';
import { useRef, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, makeMutable, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDecay, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { hold, tilesFor, zoomAt, type Frame, type Point, type Region, type Tile, type View as MapView } from './camera';
import { softly, SWITCH, useGlide } from '@/components/motion';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';

/** Worauf eine Karte gerade schaut. Zwei Karten können sich eine Kamera teilen, dann zeigen sie dasselbe. */
export type Camera = { x: SharedValue<number>; y: SharedValue<number>; m: SharedValue<number> };

export const createCamera = ({ x, y, m }: MapView): Camera => ({ x: makeMutable(x), y: makeMutable(y), m: makeMutable(m) });

export const useCamera = ({ x, y, m }: MapView): Camera => ({ x: useSharedValue(x), y: useSharedValue(y), m: useSharedValue(m) });

export function viewOf({ x, y, m }: Camera): MapView {
  'worklet';
  return { x: x.get(), y: y.get(), m: m.get() };
}

export function show({ x, y, m }: Camera, view: MapView) {
  'worklet';
  x.set(view.x);
  y.set(view.y);
  m.set(view.m);
}

/** Fährt weich zu einer anderen Stelle. Bei „Bewegung reduzieren“ springt die Karte dorthin. */
export function fly({ x, y, m }: Camera, view: MapView) {
  'worklet';
  const how = { duration: SWITCH, easing: softly };
  x.set(withTiming(view.x, how));
  y.set(withTiming(view.y, how));
  m.set(withTiming(view.m, how));
}

type MapProps = { region: Region; camera: Camera; frame: Frame };

/** Der gezeichnete Stadtplan. Was darauf steht, kommt als `children` und liegt in Metern. */
export function MapCanvas({ region, camera, frame, style, children }: MapProps & { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { colors } = useTheme();
  // Der grobe Plan steht vom ersten Bild an, bis die Kamera sagt, was genau gebraucht wird.
  const [tiles, setTiles] = useState(region.levels[0].tiles);
  const look = (view: MapView) => {
    const now = tilesFor(view, region, frame);
    setTiles((before) => (before.length === now.length && before.every((tile, i) => tile === now[i]) ? before : now));
  };
  useAnimatedReaction(
    // Alle paar Fingerbreit nachsehen, welche Bilder jetzt gebraucht werden, nicht bei jeder Bewegung.
    () => `${Math.round(camera.x.get() / camera.m.get() / 60)} ${Math.round(camera.y.get() / camera.m.get() / 60)} ${Math.round(Math.log2(camera.m.get()) * 4)}`,
    (now, before) => {
      if (now !== before) scheduleOnRN(look, viewOf(camera));
    },
  );
  const world = useAnimatedStyle(() => {
    const { x, y, m } = viewOf(camera);
    return { transform: [{ translateX: frame.ax - x / m }, { translateY: frame.ay - y / m }, { scale: 1 / m }] };
  });
  return (
    <View style={[{ width: frame.width, height: frame.height, overflow: 'hidden', backgroundColor: colors.fill }, style]}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: region.width, height: region.height, transformOrigin: '0 0' }, world]}>
        {tiles.map((tile) => <TileImage key={tile.image} tile={tile} coarse={region.levels[0].tiles.includes(tile)} />)}
        {children}
      </Animated.View>
    </View>
  );
}

/** Was einmal geladen war, bleibt im Speicher. So steht die Karte im Vollbild sofort und blendet nicht noch einmal ein. */
const kept = new Set<number>();

/** Ein Stück Stadtplan. Feine Stücke blenden über den groben ein, sobald sie geladen sind. */
function TileImage({ tile: { x, y, width, height, ...tile }, coarse }: { tile: Tile; coarse: boolean }) {
  const image = useTheme().scheme === 'dark' ? tile.dark : tile.image;
  const [loaded, setLoaded] = useState(coarse || kept.has(image));
  const fading = useGlide('opacity', 200);
  const onLoad = () => {
    kept.add(image);
    setLoaded(true);
  };
  return (
    <Animated.View style={[{ position: 'absolute', left: x, top: y, width, height, opacity: loaded ? 1 : 0 }, fading]}>
      <Image source={image} contentFit="fill" cachePolicy="memory-disk" onLoad={onLoad} style={{ flex: 1 }} />
    </Animated.View>
  );
}

/** Steht mit der Unterkante auf einer Stelle des Plans und bleibt beim Zoomen gleich groß. */
export function OnMap({ at: { x, y }, camera, order = 1, children }: { at: Point; camera: Camera; order?: number; children: ReactNode }) {
  const upright = useAnimatedStyle(() => ({ transform: [{ scale: camera.m.get() }] }));
  return (
    <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', left: x - 80, top: y - 80, width: 160, height: 80, zIndex: order, alignItems: 'center', justifyContent: 'flex-end', transformOrigin: '50% 100%' }, upright]}>
      {children}
    </Animated.View>
  );
}

type TouchProps = MapProps & {
  /** Ein Finger ist auf die Karte getippt. Sagt, ob dort etwas war. */
  onTap?: (at: Point, view: MapView) => boolean;
  /** Dort war nichts, und ein zweiter Tipp kam auch nicht. */
  onFree?: () => void;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/** Die Fläche, auf der man die Karte bedient: wischen mit Schwung, mit zwei Fingern oder einem Doppeltipp zoomen. */
export function MapTouch({ region, camera, frame, onTap, onFree, style, children }: TouchProps) {
  const { x, y, m } = camera;
  const zoomedAt = useSharedValue(0);
  /** Mehr als ein Finger lag auf. Kurz gezoomt sähe das sonst wie ein Tipp aus. */
  const several = useSharedValue(false);
  const pan = usePanGesture({
    minDistance: 4,
    onTouchesDown: ({ numberOfTouches }) => several.set(numberOfTouches > 1),
    onBegin: () => {
      cancelAnimation(x);
      cancelAnimation(y);
      cancelAnimation(m);
    },
    onUpdate: ({ changeX, changeY }) => {
      const view = viewOf(camera);
      show(camera, hold({ m: view.m, x: view.x - changeX * view.m, y: view.y - changeY * view.m }, region, frame));
    },
    onDeactivate: ({ canceled, velocityX, velocityY }) => {
      // Wer gerade gezoomt hat, hebt die Finger selten gleichzeitig. Das ist kein Schwung.
      if (canceled || performance.now() - zoomedAt.get() < 200) return;
      const scale = m.get();
      x.set(withDecay({ velocity: -velocityX * scale, clamp: [frame.ax * scale, region.width - (frame.width - frame.ax) * scale] }));
      y.set(withDecay({ velocity: -velocityY * scale, clamp: [frame.ay * scale, region.height - (frame.height - frame.ay) * scale] }));
    },
  });
  const pinch = usePinchGesture({
    onUpdate: ({ scaleChange, focalX, focalY }) => {
      zoomedAt.set(performance.now());
      show(camera, zoomAt(viewOf(camera), m.get() / scaleChange, { x: focalX, y: focalY }, region, frame));
    },
  });
  const double = useTapGesture({ numberOfTaps: 2, maxDelay: 250, onActivate: (at) => fly(camera, zoomAt(viewOf(camera), m.get() / 2, at, region, frame)) });
  // Was man antippt, reagiert sofort. Nur wer die freie Karte antippt, wartet kurz, ob es ein Doppeltipp wird.
  const met = useRef(false);
  const tap = (at: Point, view: MapView) => {
    met.current = onTap?.(at, view) ?? false;
  };
  const free = () => {
    if (!met.current) onFree?.();
  };
  const quick = useTapGesture({
    maxDistance: 12,
    onActivate: (at) => {
      if (!several.get()) scheduleOnRN(tap, { x: at.x, y: at.y }, viewOf(camera));
    },
  });
  const alone = useTapGesture({
    maxDistance: 12,
    onActivate: () => {
      if (!several.get()) scheduleOnRN(free);
    },
  });
  return (
    <GestureDetector gesture={useSimultaneousGestures(pan, pinch, quick, useExclusiveGestures(double, alone))}>
      <View style={style}>{children}</View>
    </GestureDetector>
  );
}

/** Woher die Karte kommt. Die Lizenz verlangt es auf jeder größeren Karte. */
export function MapCredit({ style }: { style?: ViewStyle }) {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={[{ alignSelf: 'flex-start', paddingHorizontal: 6, borderRadius: 6, backgroundColor: colors.credit }, style]}>
      <Text v="tab" color="muted" maxFontSizeMultiplier={1}>© OpenStreetMap</Text>
    </View>
  );
}
