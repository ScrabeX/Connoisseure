import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { setBackgroundColorAsync } from 'expo-system-ui';
import { useEffect, useMemo, type ReactNode } from 'react';
import { Appearance, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CrashScreen } from '@/components/crash-screen';
import { softCurve, SWITCH } from '@/components/motion';
import { OverlayHost } from '@/components/overlay';
import { dark, MAX_WIDTH, ThemeContext } from '@/components/theme';
import { TestButton } from '@/demo/test-button';
import { reportsErrors } from '@/lib/crash-reports';
import { useAppearance, useChosenTheme } from '@/settings/appearance';
import { useLanguage } from '@/settings/language';

void SplashScreen.preventAutoHideAsync();

/** Fängt Abstürze aller Screens ab, Expo Router sucht nach diesem Namen. */
export const ErrorBoundary = reportsErrors(CrashScreen);

/** Der vorige Screen bleibt dahinter sichtbar. Herein und hinaus bewegen sich diese Screens selbst. */
const overPrevious = { presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } } as const;

const arriving = { animationName: { from: { opacity: 0, transform: [{ translateY: 12 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, animationDuration: '0.28s', animationTimingFunction: softCurve } as const;

/** Auf dem Handy bewegt der Stapel neue Screens selbst, im Browser stünden sie ohne Übergang da. */
function WebScreen({ options, children }: { options: { presentation?: string }; children: ReactNode }) {
  const still = useReducedMotion();
  return <Animated.View style={[{ flex: 1 }, !still && options.presentation !== overPrevious.presentation && arriving]}>{children}</Animated.View>;
}

export default function RootLayout() {
  const { choice, ready: themeReady } = useAppearance();
  const { choice: language, ready: languageReady } = useLanguage();
  const ready = themeReady && languageReady;
  const theme = useChosenTheme();
  const { colors } = theme;
  const [loaded] = useFonts({
    'Bricolage-Title': require('@/assets/fonts/Bricolage-Title.ttf'),
    'Bricolage-Number': require('@/assets/fonts/Bricolage-Number.ttf'),
    'Bricolage-Initial': require('@/assets/fonts/Bricolage-Initial.ttf'),
    'Inter-Regular': require('@/assets/fonts/Inter-Regular.ttf'),
    'Inter-Medium': require('@/assets/fonts/Inter-Medium.ttf'),
    'Inter-SemiBold': require('@/assets/fonts/Inter-SemiBold.ttf'),
    'Fraunces-Italic': require('@/assets/fonts/Fraunces-Italic.ttf'),
    'Fraunces-MediumItalic': require('@/assets/fonts/Fraunces-MediumItalic.ttf'),
  });

  useEffect(() => {
    if (loaded && ready) SplashScreen.hide();
  }, [loaded, ready]);

  useEffect(() => {
    // Damit auch Tastatur und Menüs des Handys zur Wahl passen. Im Browser gibt es das nicht.
    if (ready && Platform.OS !== 'web') Appearance.setColorScheme(choice === 'auto' ? 'unspecified' : choice);
  }, [choice, ready]);

  // Beim Zurückwischen liegt für einen Moment frei, was hinter den Screens ist. Ohne diese beiden wäre das auch im Dunkeln hell.
  const behind = useMemo(() => ({ ...DefaultTheme, dark: theme === dark, colors: { ...DefaultTheme.colors, background: colors.bg } }), [theme, colors]);
  useEffect(() => void setBackgroundColorAsync(colors.bg), [colors]);

  if (!loaded || !ready) return null;

  // Mit der neuen Sprache baut sich alles neu auf, denn `t()` liest sie nur beim Zeichnen. Wo man in der App ist, bleibt.
  // Im Browser bleibt die App so schmal wie ein Handy, und Expo Router kennt dort die Ränder des Bildschirms nicht.
  return (
    <ThemeContext value={theme}>
      <StatusBar style={theme === dark ? 'light' : 'dark'} />
      <GestureHandlerRootView key={language} style={{ flex: 1, alignItems: 'center', backgroundColor: colors.fill }}>
        <SafeAreaProvider style={{ width: '100%', maxWidth: MAX_WIDTH, overflow: 'hidden', backgroundColor: colors.bg }}>
          <ThemeProvider value={behind}>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} screenLayout={Platform.OS === 'web' ? WebScreen : undefined}>
              <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
              {/* Auf einer Karte bewegt der Finger die Karte, er wischt nicht zurück. Bei den Runden steht sie schon da, nur die Seite davor blendet aus. */}
              <Stack.Screen name="round/map" options={{ animation: 'fade', animationDuration: SWITCH, gestureEnabled: false }} />
              <Stack.Screen name="restaurant/map" options={{ animation: 'fade', animationDuration: SWITCH, gestureEnabled: false }} />
              <Stack.Screen name="propose/map" options={{ gestureEnabled: false }} />
              <Stack.Screen name="feast/rate" options={overPrevious} />
              <Stack.Screen name="special/rate" options={overPrevious} />
              <Stack.Screen name="feast/reveal" options={overPrevious} />
            </Stack>
          </ThemeProvider>
          <TestButton />
          <OverlayHost />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ThemeContext>
  );
}
