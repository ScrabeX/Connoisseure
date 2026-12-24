import { cubicBezier, Easing, useReducedMotion, type CSSAnimationKeyframes, type CSSTransitionProperties } from 'react-native-reanimated';

/** Eigene Kurve für einen Abschnitt. Reanimated kann das, seine Typen lassen in Keyframes aber nur Namen wie „linear“ zu. */
export const curve = (...points: Parameters<typeof cubicBezier>) => cubicBezier(...points) as unknown as 'linear';

/** Eine Bewegung, die einmal läuft und dann so stehen bleibt. */
export const once = (animationName: CSSAnimationKeyframes, animationDuration: `${number}s`, animationDelay: `${number}s` = '0s') =>
  ({ animationName, animationDuration, animationDelay, animationFillMode: 'both', animationTimingFunction: 'linear' }) as const;

/** Schnell los, weich an. Für alles, was seinen Platz wechselt. Einmal für `entering`, einmal für Stile. */
export const SOFT = [0.2, 0.8, 0.3, 1] as const;
export const softly = Easing.bezier(...SOFT);
export const softCurve = cubicBezier(...SOFT);
/** So lange dauert der Wechsel von Tab, Reiter oder Filter. */
export const SWITCH = 380;

/** Lässt diese Werte gleiten statt springen, wenn sie sich ändern. Bei „Bewegung reduzieren“ springen sie. */
export function useGlide(transitionProperty: CSSTransitionProperties['transitionProperty'], duration = SWITCH) {
  const still = useReducedMotion();
  return { transitionProperty, transitionDuration: still ? 0 : duration, transitionTimingFunction: softCurve };
}
