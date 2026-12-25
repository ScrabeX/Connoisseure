import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion, type CSSAnimationKeyframes, type CSSAnimationProperties } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { startOf } from './motion';
import { useTheme } from './theme';

// Pott, das Maskottchen. Gezeichnet auf 120 × 120. Alles, was sich bewegt, liegt auf einer eigenen Ebene.
const inks = {
  light: { GREEN: '#1F4D3A', DARK_GREEN: '#143628', COPPER: '#B8502F', DARK_COPPER: '#8C3A20', PEACH: '#F2A98B', INK: '#231A1D', LIGHT: '#CFE2D6', PAPER: '#F7DED3', WOOD: '#B9834F', STEAM: '#B5ABA6', LOCK: '#231A1D', SHADOW: 'rgba(35,26,29,0.14)' },
  // Auf dunklem Grund ginge sein Flaschengrün unter, deshalb ist er dort heller.
  dark: { GREEN: '#3F8A68', DARK_GREEN: '#2E6650', COPPER: '#E07A55', DARK_COPPER: '#B8502F', PEACH: '#F2C4AF', INK: '#231A1D', LIGHT: '#E3EEE7', PAPER: '#F7DED3', WOOD: '#C9965F', STEAM: '#8A7E81', LOCK: '#143628', SHADOW: 'rgba(0,0,0,0.35)' },
};
const MOUTH = '#0E1F17';

type Motion = Partial<CSSAnimationProperties> & Partial<ReturnType<typeof startOf>> & { origin?: [number, number] };
type Seconds = `${number}s`;

const loop = (duration: Seconds, frames: CSSAnimationKeyframes, extra?: Motion): Motion => ({
  ...startOf(frames), animationName: frames, animationDuration: duration, animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out', ...extra,
});
const swing = (duration: Seconds, from: ViewStyle['transform'], to: ViewStyle['transform'], origin: [number, number] = [60, 110]) =>
  loop(duration, { from: { transform: from }, to: { transform: to } }, { animationDirection: 'alternate', origin });

const move = {
  bob: swing('1.6s', [{ translateY: 0 }], [{ translateY: -2.5 }]),
  sway: swing('1.8s', [{ rotate: '-3deg' }], [{ rotate: '3deg' }]),
  shake: swing('0.14s', [{ rotate: '-5deg' }], [{ rotate: '5deg' }]),
  tremble: swing('0.07s', [{ translateX: -1 }], [{ translateX: 1 }]),
  breathe: swing('2.6s', [{ scaleX: 1 }, { scaleY: 1 }], [{ scaleX: 1.03 }, { scaleY: 1.02 }]),
  hop: loop('0.7s', {
    '0%': { transform: [{ translateY: 0 }, { scaleX: 1.04 }, { scaleY: 0.96 }] },
    '40%': { transform: [{ translateY: -9 }, { scaleX: 0.97 }, { scaleY: 1.03 }] },
    '80%': { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
    '100%': { transform: [{ translateY: 0 }, { scaleX: 1.04 }, { scaleY: 0.96 }] },
  }, { origin: [60, 110] }),
  nod: loop('2.4s', {
    '0%': { transform: [{ rotate: '0deg' }] }, '60%': { transform: [{ rotate: '0deg' }] }, '70%': { transform: [{ rotate: '4deg' }] },
    '85%': { transform: [{ rotate: '-1deg' }] }, '100%': { transform: [{ rotate: '0deg' }] },
  }, { origin: [60, 110] }),
  sigh: loop('3.4s', {
    '0%': { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
    '45%': { transform: [{ translateY: 2 }, { scaleX: 1.03 }, { scaleY: 0.96 }] },
    '100%': { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] },
  }, { origin: [60, 110] }),
  blink: loop('4.2s', {
    '0%': { transform: [{ scaleY: 0 }] }, '90%': { transform: [{ scaleY: 0 }] }, '94%': { transform: [{ scaleY: 1 }] }, '100%': { transform: [{ scaleY: 0 }] },
  }, { origin: [60, 63], animationDelay: '1s' }),
  squint: swing('1.5s', [{ translateX: -2.5 }], [{ translateX: 2.5 }]),
  sideGlance: loop('2.6s', {
    '0%': { transform: [{ translateX: -2.6 }, { translateY: -1.8 }] }, '40%': { transform: [{ translateX: -2.6 }, { translateY: -1.8 }] },
    '50%': { transform: [{ translateX: 0.6 }, { translateY: 0.4 }] }, '82%': { transform: [{ translateX: 0.6 }, { translateY: 0.4 }] },
    '92%': { transform: [{ translateX: -2.6 }, { translateY: -1.8 }] }, '100%': { transform: [{ translateX: -2.6 }, { translateY: -1.8 }] },
  }),
  chew: swing('0.8s', [{ scaleY: 1 }], [{ scaleY: 0.45 }], [60, 92]),
  talk: swing('0.22s', [{ scaleY: 1 }], [{ scaleY: 0.4 }], [60, 94]),
  hum: swing('0.9s', [{ scaleX: 1 }, { scaleY: 1 }], [{ scaleX: 0.8 }, { scaleY: 1.2 }], [60, 94]),
  lidMunch: swing('0.8s', [{ rotate: '-30deg' }], [{ rotate: '-8deg' }], [20, 47]),
  lidWide: swing('0.45s', [{ rotate: '-44deg' }], [{ rotate: '-36deg' }], [20, 47]),
  lidJump: swing('0.15s', [{ translateY: 0 }, { rotate: '0deg' }], [{ translateY: -7 }, { rotate: '-6deg' }], [60, 47]),
  lidRattle: loop('0.36s', {
    '0%': { transform: [{ translateY: 0 }] }, '38%': { transform: [{ translateY: 0 }] }, '46%': { transform: [{ translateY: 1.4 }] }, '100%': { transform: [{ translateY: 0 }] },
  }, { origin: [60, 47] }),
  lidBubble: loop('0.7s', {
    '0%': { transform: [{ translateY: 0 }, { rotate: '0deg' }] }, '55%': { transform: [{ translateY: 0 }, { rotate: '0deg' }] },
    '75%': { transform: [{ translateY: -2.5 }, { rotate: '-2deg' }] }, '100%': { transform: [{ translateY: 0 }, { rotate: '0deg' }] },
  }, { origin: [60, 47] }),
  waveL: swing('0.35s', [{ rotate: '8deg' }], [{ rotate: '-14deg' }], [25, 70]),
  waveR: swing('0.35s', [{ rotate: '-8deg' }], [{ rotate: '14deg' }], [95, 70]),
  stir: swing('0.35s', [{ rotate: '-22deg' }], [{ rotate: '22deg' }], [60, 60]),
  tapSpoon: swing('0.9s', [{ rotate: '-7deg' }], [{ rotate: '7deg' }], [108, 46]),
  drum: swing('0.18s', [{ rotate: '-40deg' }], [{ rotate: '-74deg' }], [108, 46]),
  tapFoot: swing('0.36s', [{ translateY: 0 }], [{ translateY: -4 }]),
  raise: swing('1.1s', [{ translateY: 0 }], [{ translateY: -3 }]),
  ring: loop('2.2s', {
    '0%': { transform: [{ rotate: '0deg' }] }, '60%': { transform: [{ rotate: '0deg' }] }, '66%': { transform: [{ rotate: '-10deg' }] },
    '72%': { transform: [{ rotate: '9deg' }] }, '78%': { transform: [{ rotate: '-7deg' }] }, '84%': { transform: [{ rotate: '4deg' }] },
    '100%': { transform: [{ rotate: '0deg' }] },
  }, { origin: [108, 45] }),
  brow: loop('2.8s', { '0%': { transform: [{ translateY: 0 }] }, '70%': { transform: [{ translateY: 0 }] }, '80%': { transform: [{ translateY: -3 }] }, '90%': { transform: [{ translateY: -3 }] }, '100%': { transform: [{ translateY: 0 }] } }),
  twinkle: swing('0.55s', [{ scale: 1 }], [{ scale: 0.92 }], [60, 20]),
};

const rising = (delay: number, [x, y]: [number, number], dx: number, dy: number, turn: number, duration = 1.8): Motion => loop(`${duration}s`, {
  '0%': { opacity: 0, transform: [{ translateX: 0 }, { translateY: 5 }, { rotate: '0deg' }] },
  '25%': { opacity: 1 },
  '100%': { opacity: 0, transform: [{ translateX: dx }, { translateY: dy }, { rotate: `${turn}deg` }] },
}, { animationDelay: `${delay}s`, origin: [x, y], animationTimingFunction: 'ease-out' });

const popping = (delay: number, origin: [number, number]): Motion => loop('1.4s', {
  '0%': { opacity: 0, transform: [{ scale: 0 }] }, '40%': { opacity: 1, transform: [{ scale: 1.2 }] },
  '70%': { opacity: 1, transform: [{ scale: 1 }] }, '100%': { opacity: 0, transform: [{ scale: 0 }] },
}, { animationDelay: `${delay}s`, origin });

const once = (duration: Seconds, frames: CSSAnimationKeyframes, extra?: Motion): Motion => ({
  ...startOf(frames), animationName: frames, animationDuration: duration, animationFillMode: 'both', animationTimingFunction: 'ease-out', ...extra,
});
const lidShut = once('0.45s', {
  '0%': { transform: [{ translateY: -10 }, { rotate: '-30deg' }] }, '55%': { transform: [{ translateY: 0 }, { rotate: '0deg' }] },
  '70%': { transform: [{ translateY: -3 }, { rotate: '-2deg' }] }, '100%': { transform: [{ translateY: 0 }, { rotate: '0deg' }] },
}, { origin: [20, 47] });
const squash = once('0.6s', {
  '0%': { transform: [{ scaleX: 1 }, { scaleY: 1 }] }, '30%': { transform: [{ scaleX: 1 }, { scaleY: 1 }] },
  '45%': { transform: [{ scaleX: 1.06 }, { scaleY: 0.9 }] }, '70%': { transform: [{ scaleX: 0.98 }, { scaleY: 1.03 }] },
  '100%': { transform: [{ scaleX: 1 }, { scaleY: 1 }] },
}, { origin: [60, 110] });
const lockDrop = once('0.6s', {
  '0%': { opacity: 0, transform: [{ translateY: -34 }] }, '55%': { opacity: 1, transform: [{ translateY: 0 }] },
  '72%': { transform: [{ translateY: -4 }] }, '100%': { opacity: 1, transform: [{ translateY: 0 }] },
}, { animationDelay: '0.35s' });

type Extra = 'papers' | 'spoon' | 'stir' | 'phone' | 'lock' | 'steam' | 'stars' | 'sparks' | 'party' | 'zzz';

type Look = {
  body: Motion;
  lid?: Motion | 'none' | 'raised';
  eyes: 'normal' | 'happy' | 'closed' | 'squeezed' | 'big' | 'critical' | 'sad';
  pupils?: Motion | 'up';
  mouth: 'smile' | 'open' | 'o' | 'grin' | 'flat' | 'wavy' | 'sad';
  mouthMotion?: Motion;
  arms: 'down' | 'up' | 'wave' | 'right' | 'none';
  monocle?: false;
  extra?: Extra[];
  spoon?: Motion;
  foot?: Motion;
};

const looks = {
  hungry: { body: move.bob, lid: move.lidMunch, eyes: 'normal', mouth: 'open', mouthMotion: move.chew, arms: 'down', extra: ['papers'] },
  expecting: { body: move.bob, lid: move.lidWide, eyes: 'normal', pupils: 'up', mouth: 'o', arms: 'up', extra: ['papers'] },
  full: { body: move.sway, eyes: 'happy', mouth: 'smile', arms: 'down' },
  curious: { body: move.bob, eyes: 'normal', mouth: 'o', arms: 'right', extra: ['spoon'], spoon: move.tapSpoon },
  stirring: { body: move.shake, lid: 'none', eyes: 'squeezed', mouth: 'wavy', arms: 'down', monocle: false, extra: ['stir', 'papers'] },
  phoning: { body: move.bob, eyes: 'normal', mouth: 'o', mouthMotion: move.talk, arms: 'right', extra: ['phone'] },
  critical: { body: move.bob, eyes: 'critical', mouth: 'flat', arms: 'down' },
  content: { body: move.nod, eyes: 'normal', mouth: 'smile', arms: 'down' },
  thrilled: { body: move.hop, eyes: 'happy', mouth: 'grin', arms: 'wave', extra: ['stars'] },
  skeptical: { body: move.bob, eyes: 'normal', pupils: move.squint, mouth: 'wavy', arms: 'down' },
  shocked: { body: move.tremble, lid: move.lidJump, eyes: 'big', mouth: 'o', arms: 'up', monocle: false },
  sleeping: { body: move.breathe, eyes: 'closed', mouth: 'o', arms: 'down', extra: ['zzz'] },
  partying: { body: move.hop, eyes: 'happy', mouth: 'grin', arms: 'wave', extra: ['party'] },
  impatient: { body: {}, lid: move.lidRattle, eyes: 'normal', pupils: move.sideGlance, mouth: 'flat', arms: 'right', extra: ['spoon'], spoon: move.drum, foot: move.tapFoot },
  sealed: { body: squash, lid: lidShut, eyes: 'happy', mouth: 'smile', arms: 'down', extra: ['lock'] },
  revealing: { body: {}, lid: 'raised', eyes: 'happy', mouth: 'grin', arms: 'none', extra: ['sparks'] },
  simmering: { body: move.breathe, lid: move.lidBubble, eyes: 'happy', mouth: 'o', mouthMotion: move.hum, arms: 'down', extra: ['steam'] },
  sad: { body: move.sigh, eyes: 'sad', mouth: 'sad', arms: 'down' },
} satisfies Record<string, Look>;

export type PottMood = keyof typeof looks;

const MARGIN = 24;
const CANVAS = 120 + 2 * MARGIN;

/** Eine Ebene über die ganze Zeichenfläche. Mit `motion` bewegt sie sich um ihren Drehpunkt. */
function Layer({ motion = {}, scale, svg = true, children }: { motion?: Motion; scale: number; svg?: boolean; children: ReactNode }) {
  const still = useReducedMotion();
  const { origin: [x, y] = [60, 60], ...animation } = motion;
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transformOrigin: [(x + MARGIN) * scale, (y + MARGIN) * scale, 0] }, !still && animation]}
    >
      {svg ? <Svg width="100%" height="100%" viewBox={`${-MARGIN} ${-MARGIN} ${CANVAS} ${CANVAS}`}>{children}</Svg> : children}
    </Animated.View>
  );
}

const stroke = (color: string, width: number) => ({ stroke: color, strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }) as const;

const moustache = 'M60 83c-2-3-7-4-11-1-2 1.5-4 1.6-6 .2 1 4 5 6.5 9 5.6 3-.6 6-2.2 8-4.3 2 2.1 5 3.7 8 4.3 4 .9 8-1.6 9-5.6-2 1.4-4 1.3-6-.2-4-3-9-2-11 1z';
type Sparkle = [path: string, x: number, y: number, color: string];

/** Alles an ihm, was eine Farbe hat und mehrmals vorkommt. */
function draw({ GREEN, DARK_GREEN, COPPER, DARK_COPPER, PEACH, INK, LIGHT }: (typeof inks)['light']) {
  const lidShape = (
    <>
      <Path d="M20 47q40-25 80 0z" fill={COPPER} />
      <Rect x="55" y="27" width="10" height="8" rx="4" fill={DARK_COPPER} />
      <Path d="M32 42q12-7 24-8" {...stroke('rgba(255,255,255,0.3)', 2.5)} />
    </>
  );

  const eyes: Record<Look['eyes'], ReactNode> = {
    normal: <><Circle cx="47" cy="71" r="7" fill="#FFF" /><Circle cx="73" cy="71" r="7" fill="#FFF" /></>,
    happy: <Path d="M41 73q6-7 12 0M67 73q6-7 12 0" {...stroke('#FFF', 2.6)} />,
    closed: <Path d="M41 70q6 6 12 0M67 70q6 6 12 0" {...stroke('#FFF', 2.6)} />,
    squeezed: <Path d="M42 67l9 4-9 4M78 67l-9 4 9 4" {...stroke('#FFF', 2.6)} />,
    big: <><Circle cx="46" cy="70" r="9" fill="#FFF" /><Circle cx="74" cy="70" r="9" fill="#FFF" /><Circle cx="46" cy="71" r="2.2" fill={INK} /><Circle cx="74" cy="71" r="2.2" fill={INK} /></>,
    critical: (
      <>
        <Circle cx="47" cy="72" r="6" fill="#FFF" /><Circle cx="48" cy="73" r="3" fill={INK} />
        <Path d="M40 72a7 7 0 0 1 14 0z" fill={GREEN} /><Path d="M40 72h14" {...stroke(DARK_GREEN, 1.6)} />
        <Circle cx="73" cy="71" r="8" fill="#FFF" /><Circle cx="74" cy="72" r="3.8" fill={INK} />
      </>
    ),
    sad: (
      <>
        <Circle cx="47" cy="71" r="7" fill="#FFF" /><Circle cx="73" cy="71" r="7" fill="#FFF" />
        <Circle cx="47" cy="74" r="3.4" fill={INK} /><Circle cx="73" cy="74" r="3.4" fill={INK} />
        <Path d="M39 63h16v2.5L39 70.5zM65 63h16v7.5L65 65.5z" fill={GREEN} />
        <Path d="M41 61Q47 60.5 52 57.5M79 61Q73 60.5 68 57.5" {...stroke(PEACH, 2.4)} />
      </>
    ),
  };

  const mouths: Record<Look['mouth'], ReactNode> = {
    smile: <Path d="M53 92q7 6 14 0" {...stroke(LIGHT, 2.4)} />,
    open: <><Ellipse cx="60" cy="94" rx="7" ry="5.5" fill={MOUTH} /><Ellipse cx="60" cy="97" rx="4" ry="2" fill={COPPER} /></>,
    o: <Ellipse cx="60" cy="94" rx="3.2" ry="4" fill={MOUTH} />,
    grin: <><Path d="M51 90q9 12 18 0z" fill={MOUTH} /><Path d="M55 95.5q5 2.5 10 0" {...stroke(COPPER, 2.5)} /></>,
    flat: <Path d="M54 93h12" {...stroke(LIGHT, 2.4)} />,
    wavy: <Path d="M52 94q4-3 8 0t8 0" {...stroke(LIGHT, 2.4)} />,
    sad: <Path d="M53 96q7-6 14 0" {...stroke(LIGHT, 2.4)} />,
  };

  const rightFoot = <Rect x="66" y="101" width="14" height="9" rx="4.5" fill={DARK_GREEN} />;
  const armUpLeft = <><Path d="M25 70Q11 66 10 48" {...stroke(GREEN, 6)} /><Circle cx="10" cy="45" r="5.5" fill={GREEN} /></>;
  const armUpRight = <><Path d="M95 70Q109 66 110 48" {...stroke(GREEN, 6)} /><Circle cx="110" cy="45" r="5.5" fill={GREEN} /></>;
  const rightHand = (scale: number) => <Layer scale={scale}><Circle cx="108" cy="46" r="5.5" fill={GREEN} /></Layer>;

  const twinkles: Sparkle[] = [
    ['M18 22l2 5 5 2-5 2-2 5-2-5-5-2 5-2z', 18, 29, COPPER],
    ['M102 14l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z', 102, 20, PEACH],
    ['M110 62l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4z', 110, 67, COPPER],
  ];
  const sparks: Sparkle[] = [
    ['M30 -2l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z', 30, 4, PEACH],
    ['M92 0l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z', 92, 6, COPPER],
    ['M60 -14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z', 60, -7, PEACH],
  ];
  const confetti: [x: number, y: number, turn: number, color: string][] = [
    [14, 18, 20, COPPER], [98, 10, -25, GREEN], [106, 30, 40, PEACH], [26, 4, -35, PEACH], [4, 34, 15, GREEN],
  ];
  return { lidShape, eyes, mouths, rightFoot, armUpLeft, armUpRight, rightHand, twinkles, sparks, confetti };
}
const drawings = { light: draw(inks.light), dark: draw(inks.dark) };

export function Pott({ mood = 'curious', size = 120 }: { mood?: PottMood; size?: number }) {
  const { scheme } = useTheme();
  const { GREEN, DARK_GREEN, COPPER, PEACH, INK, PAPER, WOOD, STEAM, LOCK, SHADOW } = inks[scheme];
  const { lidShape, eyes, mouths, rightFoot, armUpLeft, armUpRight, rightHand, twinkles, sparks, confetti } = drawings[scheme];
  const look: Look = looks[mood];
  const has = (extra: Extra) => look.extra?.includes(extra);
  const scale = size / 120;
  const still = useReducedMotion();
  return (
    <View style={{ width: size, height: size }} aria-hidden pointerEvents="none">
      <View style={{ position: 'absolute', left: -MARGIN * scale, top: -MARGIN * scale, width: CANVAS * scale, height: CANVAS * scale }}>
        <Layer scale={scale}><Ellipse cx="60" cy="113" rx="30" ry="4" fill={SHADOW} /></Layer>
        <Layer scale={scale} motion={look.body} svg={false}>
          {has('stir') && (
            <Layer scale={scale} motion={move.stir}><Path d="M60 62L86 12" {...stroke(WOOD, 4.5)} /><Circle cx="86" cy="12" r="3" fill="#9A6A3C" /></Layer>
          )}
          {look.lid === 'raised' && (
            <Layer scale={scale} motion={move.raise}>
              <Path d="M36 44l-8-12M48 44l-3-14M60 44V29M72 44l3-14M84 44l8-12" {...stroke(PEACH, 3)} />
              <Path d="M25 68Q8 58 19 28M95 68Q112 58 101 28" {...stroke(GREEN, 6)} />
              <G y={-21}>{lidShape}</G>
              <Circle cx="19" cy="27" r="5.5" fill={GREEN} /><Circle cx="101" cy="27" r="5.5" fill={GREEN} />
            </Layer>
          )}
          {look.arms === 'wave' && <Layer scale={scale} motion={move.waveL}>{armUpLeft}</Layer>}
          {look.arms === 'wave' && <Layer scale={scale} motion={move.waveR}>{armUpRight}</Layer>}
          {look.foot && <Layer scale={scale} motion={look.foot}>{rightFoot}</Layer>}
          <Layer scale={scale}>
            {has('papers') && (
              <>
                <Rect x="38" y="34" width="12" height="16" rx="2" fill={PAPER} transform="rotate(-14 44 42)" />
                <Rect x="55" y="30" width="12" height="18" rx="2" fill={COPPER} transform="rotate(6 61 39)" />
                <Rect x="71" y="35" width="11" height="15" rx="2" fill={PAPER} transform="rotate(18 76 42)" />
              </>
            )}
            <Rect x="40" y="101" width="14" height="9" rx="4.5" fill={DARK_GREEN} />
            {!look.foot && rightFoot}
            {look.arms === 'up' && <>{armUpLeft}{armUpRight}</>}
            {(look.arms === 'down' || look.arms === 'right') && <Path d="M24 66h-7a6 6 0 0 0 0 12h7" {...stroke(GREEN, 6)} />}
            {look.arms === 'down' && <Path d="M96 66h7a6 6 0 0 1 0 12h-7" {...stroke(GREEN, 6)} />}
            {look.arms === 'right' && <Path d="M95 70Q110 66 108 47" {...stroke(GREEN, 6)} />}
            <Path d="M24 52h72v36a16 16 0 0 1-16 16H40a16 16 0 0 1-16-16z" fill={GREEN} />
            <Path d="M31 60v24" {...stroke('rgba(255,255,255,0.16)', 5)} />
            <Rect x="18" y="46" width="84" height="10" rx="5" fill={DARK_GREEN} />
            <Ellipse cx="37" cy="85" rx="5" ry="3" fill={PEACH} opacity={0.4} />
            <Ellipse cx="83" cy="85" rx="5" ry="3" fill={PEACH} opacity={0.4} />
            {eyes[look.eyes]}
          </Layer>
          {look.eyes === 'normal' && (
            <Layer scale={scale} motion={look.pupils === 'up' ? undefined : look.pupils}>
              <G y={look.pupils === 'up' ? -2.5 : 0}><Circle cx="48" cy="72" r="3.4" fill={INK} /><Circle cx="74" cy="72" r="3.4" fill={INK} /></G>
            </Layer>
          )}
          {look.eyes === 'normal' && !still && (
            <Layer scale={scale} motion={move.blink}><Rect x="39" y="63" width="16" height="16" fill={GREEN} /><Rect x="65" y="63" width="16" height="16" fill={GREEN} /></Layer>
          )}
          {look.eyes === 'critical' && <Layer scale={scale} motion={move.brow}><Path d="M64 57q8-5 17-1" {...stroke(PEACH, 2.6)} /></Layer>}
          <Layer scale={scale} motion={look.mouthMotion}>{mouths[look.mouth]}</Layer>
          <Layer scale={scale}>
            {look.monocle !== false && (
              <>
                <Circle cx="73" cy="71" r="10" fill="rgba(255,255,255,0.12)" stroke={PEACH} strokeWidth={2.4} />
                <Path d="M67 67a7 7 0 0 1 5-4" {...stroke('#FFF', 1.6)} />
                <Path d="M82 77c5 6 3 13 8 19" stroke={PEACH} strokeWidth={1.3} strokeDasharray="2 2" fill="none" />
              </>
            )}
            <Path d={moustache} fill={PEACH} />
          </Layer>
          {look.lid !== 'none' && look.lid !== 'raised' && (
            <Layer scale={scale} motion={look.lid}>
              {still && (look.lid === move.lidMunch || look.lid === move.lidWide) ? <G transform="rotate(-30 20 47)">{lidShape}</G> : lidShape}
            </Layer>
          )}
          {has('party') && (
            <Layer scale={scale}>
              <Path d="M51 29L61 3l10 26z" fill={PEACH} /><Circle cx="57" cy="22" r="1.8" fill={COPPER} /><Circle cx="64" cy="15" r="1.8" fill={COPPER} />
              <Circle cx="63" cy="25" r="1.8" fill={GREEN} /><Circle cx="61" cy="3" r="3.5" fill={COPPER} />
            </Layer>
          )}
          {has('lock') && (
            <Layer scale={scale} motion={lockDrop}>
              <Path d="M54.5 25v-5a5.5 5.5 0 0 1 11 0v5" stroke={LOCK} strokeWidth={3} fill="none" /><Rect x="51" y="24" width="18" height="14" rx="3.5" fill={LOCK} />
              <Circle cx="60" cy="29.5" r="2" fill={PEACH} /><Path d="M60 30.5v3.5" {...stroke(PEACH, 1.8)} />
            </Layer>
          )}
          {has('steam') && [40, 60, 80].map((x, i) => (
            <Layer key={x} scale={scale} motion={rising(i * 0.6, [x, 20], 0, -16, 0)}><Path d={`M${x} ${x === 60 ? 17 : 24}q-4-4 0-8t0-8`} {...stroke(STEAM, 3)} /></Layer>
          ))}
          {has('spoon') && (
            <>
              <Layer scale={scale} motion={look.spoon}><Path d="M108 58V16" {...stroke(WOOD, 3.5)} /><Ellipse cx="108" cy="11" rx="5" ry="7" fill={WOOD} /></Layer>
              {rightHand(scale)}
            </>
          )}
          {has('phone') && (
            <>
              <Layer scale={scale} motion={move.ring}>
                <Path d="M99 41q9-7 18 0" {...stroke(COPPER, 5.5)} /><Circle cx="99" cy="42" r="4.5" fill={COPPER} /><Circle cx="117" cy="42" r="4.5" fill={COPPER} />
                <Path d="M114 27q5 2 6 8M117 19q9 4 10 15" {...stroke(PEACH, 2)} />
              </Layer>
              {rightHand(scale)}
            </>
          )}
          {has('stir') && (
            <>
              <Layer scale={scale} motion={rising(0, [52, 40], -18, -32, -50, 0.9)}><Rect x="47" y="34" width="10" height="13" rx="2" fill={PAPER} /></Layer>
              <Layer scale={scale} motion={rising(0.45, [68, 38], 18, -34, 55, 0.9)}><Rect x="63" y="32" width="10" height="13" rx="2" fill={COPPER} /></Layer>
            </>
          )}
        </Layer>
        {has('zzz') && (
          <>
            <Layer scale={scale} motion={rising(0, [90, 30], 8, -14, 0, 2.6)}><Path d="M86 26h7l-7 8h7" {...stroke(GREEN, 1.8)} /></Layer>
            <Layer scale={scale} motion={rising(1.3, [101, 16], 8, -14, 0, 2.6)}><Path d="M97 11h9l-9 11h9" {...stroke(GREEN, 2.2)} /></Layer>
          </>
        )}
        {has('stars') && twinkles.map(([d, x, y, color], i) => (
          <Layer key={d} scale={scale} motion={popping(i * 0.45, [x, y])}><Path d={d} fill={color} /></Layer>
        ))}
        {has('sparks') && sparks.map(([d, x, y, color], i) => (
          <Layer key={d} scale={scale} motion={popping(i * 0.45, [x, y])}><Path d={d} fill={color} /></Layer>
        ))}
        {has('party') && (
          <Layer scale={scale} motion={move.twinkle}>
            {confetti.map(([x, y, turn, color]) => (
              <Rect key={x} x={x} y={y} width="5" height="8" rx="1" fill={color} transform={`rotate(${turn} ${x + 2} ${y + 4})`} />
            ))}
          </Layer>
        )}
      </View>
    </View>
  );
}
