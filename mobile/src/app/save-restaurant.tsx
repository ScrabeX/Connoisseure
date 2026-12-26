import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button, haptic } from '@/components/button';
import { SearchField } from '@/components/field';
import { Col, Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { Screen, useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { whereIs } from '@/demo/data';
import { save, setNote, useDemo, useSearch } from '@/demo/store';
import { t } from '@/lib/i18n';
import { NoteCounter, NoteInput } from '@/places/note';
import { SavedCard } from '@/places/saved-card';

/** Restaurant merken: ein Tipp auf den Treffer genügt, die Notiz ist freiwillig. */
export default function SaveRestaurantScreen() {
  // Kommt ein von Hand angelegtes Restaurant zurück, fängt die Suche mit dessen Namen neu an.
  const { q = '' } = useLocalSearchParams<{ q?: string }>();
  return <Search key={q} start={q} />;
}

function Search({ start }: { start: string }) {
  const router = useRouter();
  const back = useBack();
  const [query, setQuery] = useState(start);
  const saved = useDemo((state) => state.saved);
  const hits = useSearch(query);
  const text = query.trim();
  const noteOf = (id: string) => saved.find((entry) => entry.restaurantId === id)?.note;
  const kept = hits.filter(({ id }) => noteOf(id) !== undefined);
  const others = hits.filter(({ id }) => noteOf(id) === undefined);

  return (
    <Screen
      top={0}
      gap={16}
      header={
        <Row style={{ minHeight: 60, paddingTop: 4, paddingHorizontal: 16, paddingBottom: 12 }}>
          <Text v="titleL" accessibilityRole="header" style={{ flex: 1 }}>{t('Merken')}</Text>
          <Button size={44} label={t('Fertig')} onPress={back} />
        </Row>
      }
    >
      <Row><SearchField autoFocus={!start} value={query} onChangeText={setQuery} placeholder={t('Restaurant suchen')} /></Row>
      {!text && <Text color="muted" center style={{ paddingTop: 24, paddingHorizontal: 24 }}>{t('Tipp den Namen ein. Kennen wir das Restaurant noch nicht, legst du es selbst an.')}</Text>}
      {kept.map((restaurant) => {
        const note = noteOf(restaurant.id) ?? '';
        return (
          <SavedCard key={restaurant.id} restaurant={restaurant}>
            <Row justify="space-between">
              <Text v="labelS">{t('Notiz, wenn du magst')}</Text>
              <NoteCounter note={note} />
            </Row>
            <NoteInput value={note} onChange={(next) => setNote(restaurant.id, next)} />
          </SavedCard>
        );
      })}
      {!!text && (
        <List inset={0}>
          {others.map((restaurant) => (
            <Row key={restaurant.id} gap={12} style={{ minHeight: 68, paddingVertical: 10, paddingHorizontal: 16 }}>
              <Col flex={1} gap={2}>
                <Text v="labelL">{restaurant.name}</Text>
                <Text v="bodyS" color="muted">{whereIs(restaurant).join(' · ')}</Text>
              </Col>
              <Button
                size={36}
                variant="soft"
                label={t('Merken')}
                accessibilityLabel={t('{name} merken', { name: restaurant.name })}
                style={{ minHeight: 44, paddingHorizontal: 16 }}
                onPress={() => {
                  haptic('light');
                  save(restaurant.id);
                }}
              />
            </Row>
          ))}
          <ListRow icon="plus" tone="primary" title={t('„{text}“ als eigenes Restaurant anlegen', { text })} onPress={() => router.push({ pathname: '/propose/create', params: { name: text, then: 'save' } })} />
        </List>
      )}
    </Screen>
  );
}
