import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Tile } from '@/components/card';
import { SearchField } from '@/components/field';
import { Col, Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { whereIs } from '@/demo/data';
import { findRestaurant, useDemo, useSearch } from '@/demo/store';
import { t } from '@/lib/i18n';

/** Erster Schritt zum Sonderfestmahl: das Restaurant. */
export default function NewSpecialScreen() {
  const router = useRouter();
  const { q = '' } = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(q);
  const saved = useDemo((state) => state.saved);
  const hits = useSearch(query);
  const name = query.trim();
  const remembered = saved.map((entry) => ({ ...entry, restaurant: findRestaurant(entry.restaurantId) })).filter(({ restaurant }) => restaurant.name.toLowerCase().includes(name.toLowerCase()));
  const pick = (restaurant: string) => router.push({ pathname: '/special/rate', params: { restaurant } });

  return (
    <Screen left="close" gap={20} top={16}>
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">{t('Wo warst du?')}</Text>
        <Text v="bodyL" color="muted">{t('Ein Sonderfestmahl ist ein Essen außerhalb deiner Gruppen, zum Beispiel mit Familie oder Kollegen.')}</Text>
      </Col>
      <Row><SearchField value={query} onChangeText={setQuery} placeholder={t('Restaurant suchen')} /></Row>
      {!!name && (
        <List inset={68}>
          {hits.map((restaurant) => (
            <ListRow key={restaurant.id} strong leading={<Tile icon="restaurant" tone="primary" size={40} />} title={restaurant.name} subtitle={whereIs(restaurant).join(' · ')} onPress={() => pick(restaurant.id)} />
          ))}
          <ListRow
            leading={<Row justify="center" style={{ width: 40 }}><Tile icon="plus" tone="primary" /></Row>}
            title={t('„{name}“ von Hand anlegen', { name })}
            onPress={() => router.push({ pathname: '/propose/create', params: { name, then: 'rate' } })}
          />
        </List>
      )}
      {remembered.length > 0 && (
        <List title={t('Aus deiner Merkliste')} inset={68}>
          {remembered.map(({ restaurant, note }) => (
            <ListRow
              key={restaurant.id}
              strong
              leading={<Tile icon="bookmark" size={40} />}
              title={restaurant.name}
              subtitle={note ? `${whereIs(restaurant)[0]} · ${t('„{text}“', { text: note })}` : whereIs(restaurant).join(' · ')}
              onPress={() => pick(restaurant.id)}
            />
          ))}
        </List>
      )}
    </Screen>
  );
}
