import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { OverlayHost } from '@/components/overlay';
import { colors, MAX_WIDTH } from '@/components/theme';
import { TestButton } from '@/demo/test-button';

void SplashScreen.preventAutoHideAsync();

/** Der vorige Screen bleibt dahinter sichtbar. */
const overPrevious = { presentation: 'transparentModal', contentStyle: { backgroundColor: 'transparent' } } as const;

export default function RootLayout() {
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
    if (loaded) SplashScreen.hide();
  }, [loaded]);

  if (!loaded) return null;

  // Im Browser bleibt die App so schmal wie ein Handy, und Expo Router kennt dort die Ränder des Bildschirms nicht.
  return (
    <GestureHandlerRootView style={{ flex: 1, alignItems: 'center', backgroundColor: colors.fill }}>
      <SafeAreaProvider style={{ width: '100%', maxWidth: MAX_WIDTH, overflow: 'hidden', backgroundColor: colors.bg }}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="feast/rate" options={{ ...overPrevious, animation: 'fade' }} />
          <Stack.Screen name="special/rate" options={{ ...overPrevious, animation: 'fade' }} />
          <Stack.Screen name="feast/reveal" options={{ ...overPrevious, animation: 'none' }} />
        </Stack>
        <TestButton />
        <OverlayHost />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
