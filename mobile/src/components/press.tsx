import { useState } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { useGlide } from './motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressProps = Omit<PressableProps, 'style' | 'onPressIn' | 'onPressOut'> & { style?: StyleProp<ViewStyle>; /** Dazu, solange der Finger darauf liegt. */ pressedStyle?: StyleProp<ViewStyle> };

/** Knopf oder Karte, die unter dem Finger leicht nachgibt. Bei „Bewegung reduzieren“ wird sie stattdessen blasser. */
export function Press({ style, pressedStyle, ...props }: PressProps) {
  const [pressed, setPressed] = useState(false);
  const still = useReducedMotion();
  const glide = useGlide(['transform', 'opacity', 'backgroundColor', 'borderColor'], 140);
  return (
    <AnimatedPressable
      {...props}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[style, pressed && (pressedStyle ?? (still && { opacity: 0.8 })), { transform: [{ scale: pressed && !still ? 0.97 : 1 }] }, glide]}
    />
  );
}
