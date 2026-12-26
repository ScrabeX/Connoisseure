import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, RoundButton } from '@/components/button';
import { SearchField } from '@/components/field';
import { FloatingButton } from '@/components/floating-button';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { List } from '@/components/list';
import { BottomFade, PlaceCard, PlaceRow } from '@/components/place-card';
import { Pott } from '@/components/pott';
import { Screen, useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { findRestaurant, useDemo, useSearch } from '@/demo/store';
import { t } from '@/lib/i18n';

export default function ProposeSearchScreen() {
  const router = useRouter();
  const back = useBack();
  const insets = useSafeAreaInsets();
  const { q = '', ...params } = useLocalSearchParams<{ q?: string; replace?: string }>();
  const [query, setQuery] = useState(q);
  const saved = useDemo((state) => state.saved);
  const [first, ...more] = useSearch(query);
  const text = query.trim();
  const pick = (restaurant: string) => router.push({ pathname: '/propose/plea', params: { ...params, restaurant } });
  const byHand = () => router.push({ pathname: '/propose/create', params: { ...params, name: text } });

  return (
    <Screen
      header={
        <Row gap={8} style={{ height: 56, paddingHorizontal: 16, paddingBottom: 4 }}>
          <RoundButton icon="close" label={t('Abbrechen')} onPress={back} />
          <SearchField white autoFocus value={query} onChangeText={setQuery} placeholder={t('Restaurant suchen')} />
        </Row>
      }
      gap={20}
      top={16}
      contentStyle={{ paddingBottom: insets.bottom + 80 }}
      floating={
        (!text || first) && (
          <>
            <BottomFade />
            <FloatingButton size={48} variant="white" icon="map" label={t('Karte')} bottom={insets.bottom + 12} onPress={() => router.push({ pathname: '/propose/map', params })} />
          </>
        )
      }
    >
      {text && !first ? (
        <Col flex={1} align="center" justify="center" gap={20} style={{ paddingHorizontal: 24, paddingBottom: 40 }}>
          <Pott mood="skeptical" size={132} />
          <Col gap={8}>
            <Text v="titleL" center accessibilityRole="header">{t('Nichts gefunden')}</Text>
            <Text v="bodyL" color="muted" center>{t('Wir kennen „{text}“ nicht. Leg es einfach selbst an.', { text })}</Text>
          </Col>
          <Button icon="plus" label={t('Von Hand anlegen')} onPress={byHand} />
        </Col>
      ) : (
        <>
          {first && (
            <Col gap={10}>
              <Text v="over" color="muted" accessibilityRole="header" style={{ paddingHorizontal: 16 }}>{t('Treffer')}</Text>
              <PlaceCard restaurant={first}><Button size={44} hug label={t('Vorschlagen')} onPress={() => pick(first.id)} /></PlaceCard>
              <List inset={76}>
                {more.map((restaurant) => <PlaceRow key={restaurant.id} restaurant={restaurant}><Button size={36} variant="soft" label={t('Vorschlagen')} onPress={() => pick(restaurant.id)} /></PlaceRow>)}
                <Pressable accessibilityRole="button" onPress={byHand} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 16 }}>
                  <View style={{ width: 48, alignItems: 'center' }}><Icon name="plus" size={22} color="link" /></View>
                  <Col flex={1} gap={2}>
                    <Text v="labelL" color="link">{t('Nicht dabei?')}</Text>
                    <Text v="bodyS" color="muted">{t('„{text}“ von Hand anlegen', { text })}</Text>
                  </Col>
                  <Icon name="chevron" color="muted" />
                </Pressable>
              </List>
            </Col>
          )}
          {saved.length > 0 && (
            <List title={t('Aus deiner Merkliste')} inset={76}>
              {saved.slice(0, first ? 2 : undefined).map(({ restaurantId }) => (
                <PlaceRow key={restaurantId} restaurant={findRestaurant(restaurantId)}><Button size={36} variant="soft" label={t('Vorschlagen')} onPress={() => pick(restaurantId)} /></PlaceRow>
              ))}
            </List>
          )}
        </>
      )}
    </Screen>
  );
}
