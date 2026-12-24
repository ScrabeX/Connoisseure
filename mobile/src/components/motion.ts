import { cubicBezier, type CSSAnimationKeyframes } from 'react-native-reanimated';

/** Eigene Kurve für einen Abschnitt. Reanimated kann das, seine Typen lassen in Keyframes aber nur Namen wie „linear“ zu. */
export const curve = (...points: Parameters<typeof cubicBezier>) => cubicBezier(...points) as unknown as 'linear';

/** Eine Bewegung, die einmal läuft und dann so stehen bleibt. */
export const once = (animationName: CSSAnimationKeyframes, animationDuration: `${number}s`, animationDelay: `${number}s` = '0s') =>
  ({ animationName, animationDuration, animationDelay, animationFillMode: 'both', animationTimingFunction: 'linear' }) as const;
