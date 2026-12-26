import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { SearchField } from '@/components/field';
import { Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { areas, boards } from '@/demo/boards';
import { t } from '@/lib/i18n';

/** Verzeichnis aller Screens aus dem Design. `/test?open=B3.01a` öffnet einen direkt. */
export default function TestScreen() {
  const { open } = useLocalSearchParams<{ open?: string }>();
  const [query, setQuery] = useState('');

  useEffect(() => {
    boards.find((board) => board.id === open)?.open();
  }, [open]);

  const found = areas
    .map((area) => ({ ...area, boards: area.boards.filter((board) => `${board.id} ${board.title}`.toLowerCase().includes(query.trim().toLowerCase())) }))
    .filter((area) => area.boards.length > 0);
  return (
    <Screen title={t('Alle Screens')}>
      <Row><SearchField value={query} onChangeText={setQuery} placeholder={t('Nummer oder Name')} /></Row>
      {found.map((area) => (
        <List key={area.title} title={area.title} inset={76}>
          {area.boards.map((board) => (
            <ListRow key={board.id} leading={<Text v="labelS" color="muted" style={{ width: 48 }}>{board.id}</Text>} title={board.title} onPress={board.open} />
          ))}
        </List>
      ))}
    </Screen>
  );
}
