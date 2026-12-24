import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Tile } from '@/components/card';
import { SearchField } from '@/components/field';
import { Col, Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { restaurants, whereIs } from '@/demo/data';
import { findRestaurant, useDemo } from '@/demo/store';

/** Erster Schritt zum Sonderfestmahl: das Restaurant. */
export default function NewSpecialScreen() {
  const router = useRouter();
  const { q = '' } = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(q);
  const { saved, ownRestaurants } = useDemo();

  const name = query.trim();
  const matches = (text: string) => text.toLowerCase().includes(name.toLowerCase());
  const hits = name ? [...ownRestaurants, ...restaurants].filter((restaurant) => matches(restaurant.name)).slice(0, 5) : [];
  const remembered = saved.map((entry) => ({ ...entry, restaurant: findRestaurant(entry.restaurantId) })).filter(({ restaurant }) => matches(restaurant.name));
  const pick = (restaurant: string) => router.push({ pathname: '/special/rate', params: { restaurant } });

  return (
    <Screen left="close" gap={20} top={16}>
      <Col gap={8}>
        <Text v="titleL" accessibilityRole="header">Wo warst du?</Text>
        <Text v="bodyL" color="muted">Ein Sonderfestmahl ist ein Essen außerhalb deiner Gruppen, zum Beispiel mit Familie oder Kollegen.</Text>
      </Col>
      <Row><SearchField value={query} onChangeText={setQuery} placeholder="Restaurant suchen" /></Row>
      {!!name && (
        <List inset={68}>
          {hits.map((restaurant) => (
            <ListRow key={restaurant.id} strong leading={<Tile icon="restaurant" tone="primary" size={40} />} title={restaurant.name} subtitle={whereIs(restaurant).join(' · ')} onPress={() => pick(restaurant.id)} />
          ))}
          <ListRow
            leading={<Row justify="center" style={{ width: 40 }}><Tile icon="plus" tone="primary" /></Row>}
            title={`„${name}“ von Hand anlegen`}
            onPress={() => router.push({ pathname: '/propose/create', params: { name, then: 'rate' } })}
          />
        </List>
      )}
      {remembered.length > 0 && (
        <List title="Aus deiner Merkliste" inset={68}>
          {remembered.map(({ restaurant, note }) => (
            <ListRow
              key={restaurant.id}
              strong
              leading={<Tile icon="bookmark" size={40} />}
              title={restaurant.name}
              subtitle={note ? `${whereIs(restaurant)[0]} · „${note}“` : whereIs(restaurant).join(' · ')}
              onPress={() => pick(restaurant.id)}
            />
          ))}
        </List>
      )}
    </Screen>
  );
}
