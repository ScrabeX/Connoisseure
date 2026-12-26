import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { FloatingButton } from '@/components/floating-button';
import { Icon } from '@/components/icon';
import { BottomFade, PlaceCard } from '@/components/place-card';
import { Press } from '@/components/press';
import { Header, Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { findRestaurant, useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';

export default function ProposeScreen() {
  const { colors, shadows } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const saved = useDemo((state) => state.saved);
  // `replace` heißt: Ersatz nach einem Veto. Das wandert bis zum Plädoyer mit.
  const params = useLocalSearchParams<{ replace?: string }>();

  return (
    <Screen
      header={<Header left="close" />}
      gap={20}
      top={16}
      contentStyle={{ paddingBottom: insets.bottom + 80 }}
      floating={
        <>
          <BottomFade />
          <FloatingButton size={48} variant="white" icon="map" label={t('Karte')} bottom={insets.bottom + 12} onPress={() => router.push({ pathname: '/propose/map', params })} />
        </>
      }
    >
      <Text v="titleL" accessibilityRole="header">{params.replace ? t('Was dann?') : t('Was schlägst du vor?')}</Text>
      <Press
        accessibilityRole="search"
        onPress={() => router.push({ pathname: '/propose/search', params })}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 56, paddingHorizontal: 18, borderRadius: 28, borderWidth: 1, borderColor: colors.glassLine, backgroundColor: colors.surface, boxShadow: shadows.card }}
      >
        <Icon name="search" size={22} color="muted" />
        <Text v="bodyL" color="muted">{t('Restaurant suchen')}</Text>
      </Press>
      {saved.length > 0 && (
        <View style={{ gap: 10 }}>
          <Text v="over" color="muted" accessibilityRole="header" style={{ paddingHorizontal: 16 }}>{t('Aus deiner Merkliste')}</Text>
          {saved.map(({ restaurantId, note }) => (
            <PlaceCard key={restaurantId} restaurant={findRestaurant(restaurantId)} note={note}>
              <Button size={36} hug variant="soft" label={t('Vorschlagen')} onPress={() => router.push({ pathname: '/propose/plea', params: { ...params, restaurant: restaurantId } })} />
            </PlaceCard>
          ))}
        </View>
      )}
    </Screen>
  );
}
