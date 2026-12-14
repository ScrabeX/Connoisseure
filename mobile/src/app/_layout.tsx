import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { colors } from '@/components/theme';
import { useSignedIn } from '@/hooks/use-signed-in';
import { useCurrentMemberLoaded, useCurrentMemberStore } from '@/store/current-member';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <RootNavigator />
    </QueryClientProvider>
  );
}

// Wie in der Web-App: erst Gruppen-PIN, dann Vorname wählen, dann die App.
function RootNavigator() {
  const signedIn = useSignedIn();
  const memberId = useCurrentMemberStore((state) => state.memberId);
  const memberLoaded = useCurrentMemberLoaded();
  const ready = signedIn !== undefined && memberLoaded;

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;

  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.sageDark,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.paper },
      }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && memberId === null}>
        <Stack.Screen name="member" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && memberId !== null}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="meal/[id]" />
        <Stack.Screen name="map" />
        <Stack.Screen name="photos" />
        <Stack.Screen name="(modals)" options={{ headerShown: false, presentation: 'modal' }} />
      </Stack.Protected>
    </Stack>
  );
}
