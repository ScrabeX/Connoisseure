import { useState, type ComponentProps, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, FadeInDown, FadeInLeft, FadeInRight, FadeOut, Keyframe, LayoutAnimationConfig, LinearTransition } from 'react-native-reanimated';

import { softly, SWITCH } from './motion';

const fromLeft = FadeInLeft.duration(SWITCH).easing(softly);
const fromRight = FadeInRight.duration(SWITCH).easing(softly);
const fromBelow = FadeInDown.duration(SWITCH).easing(softly);

type SwapProps = {
  /** Was gerade zu sehen ist. */
  id: string;
  /** Platz unter den Geschwistern, zum Beispiel der wievielte Reiter. Neues kommt von der Seite, auf der es liegt, sonst von unten. */
  at?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** Tauscht Inhalt mit einer kleinen Bewegung aus. Beim ersten Mal steht er einfach da. */
export function Swap({ id, at = 0, style, children }: SwapProps) {
  const [shown, setShown] = useState<{ id: string; at: number; entering?: ComponentProps<typeof Animated.View>['entering'] }>({ id, at });
  if (shown.id !== id) setShown({ id, at, entering: at === shown.at ? fromBelow : at > shown.at ? fromRight : fromLeft });
  return <Animated.View key={id} entering={shown.entering} style={style}>{children}</Animated.View>;
}

const makingRoom = LinearTransition.duration(SWITCH).easing(softly);

/** Teil einer Seite, auf der etwas dazukommt oder verschwindet: Es blendet ein und aus, alles andere rückt weich nach. */
export function Slot({ style, children }: Pick<SwapProps, 'style' | 'children'>) {
  return <Animated.View layout={makingRoom} entering={fromBelow} exiting={FadeOut.duration(180)} style={style}>{children}</Animated.View>;
}

const popping = new Keyframe({ 0: { transform: [{ scale: 0.5 }] }, 100: { transform: [{ scale: 1 }], easing: Easing.bezier(0.3, 1.6, 0.5, 1) } }).duration(320);

/** Lässt ein Symbol aufploppen, sobald `on` angeht. */
export function Pop({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <LayoutAnimationConfig skipEntering>
      <Animated.View key={String(on)} entering={on ? popping : undefined}>{children}</Animated.View>
    </LayoutAnimationConfig>
  );
}
