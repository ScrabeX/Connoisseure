import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { Photo, type TablePhoto } from '@/components/photo';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { called, listNames, ME } from '@/demo/data';

const ROOM = 5;

/** Wer hat das Essen schon fotografiert? Ein Teller je Person am Tisch, gefüllt mit dem Foto oder gestrichelt. */
export function PlateRound({ names, photos }: { names: string[]; photos: TablePhoto[] }) {
  const { colors } = useTheme();
  const photoOf = (name: string) => photos.find(({ by }) => by.name === name)?.photo;
  const others = names.filter((name) => name !== ME);
  const done = others.filter((name) => photoOf(name) !== undefined);
  // Der eigene leere Teller steht immer dabei, neben denen, die schon ein Foto haben.
  const order = [...done.slice(0, 3), ME, ...done.slice(3), ...others.filter((name) => !done.includes(name))];
  const shown = order.length > ROOM ? order.slice(0, ROOM - 1) : order;
  const full = order.length >= ROOM;

  const plate = { width: '100%', aspectRatio: 1, borderRadius: 25, alignItems: 'center', justifyContent: 'center' } as const;
  const empty = { ...plate, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.3)' } as const;
  return (
    <>
      <Col gap={4}>
        <Text v="voice" color="onDark">Erst das Foto, dann die Gabel.</Text>
        <Text v="bodyS" color="onDarkMuted">
          {done.length === 0
            ? 'Halt deinen Teller fest, bevor er leer ist.'
            : `${done.length > 3 ? `${done.length} von ${names.length}` : listNames(done)} ${done.length === 1 ? 'hat das Essen' : 'haben ihren Teller'} schon fotografiert.`}
        </Text>
      </Col>
      <Row aria-hidden align="flex-start" gap={full ? 4 : 14} justify={full ? 'space-between' : undefined}>
        {shown.map((name) => {
          const photo = photoOf(name);
          const mine = name === ME;
          return (
            <Col key={name} gap={6} flex={1} align="center" style={{ maxWidth: 50 }}>
              {photo === undefined ? (
                <View style={[empty, mine && { borderColor: colors.accentOnDark }]}>{mine && <Icon name="camera" size={22} color="accentOnDark" />}</View>
              ) : (
                <View style={{ ...plate, padding: 4, backgroundColor: '#FFFFFF' }}><Photo index={photo} style={{ borderRadius: 21 }} /></View>
              )}
              <Text v="tab" color={photo === undefined && !mine ? 'onDarkMuted' : 'onDark'} numberOfLines={1}>{called(name)}</Text>
            </Col>
          );
        })}
        {order.length > shown.length && (
          <Col flex={1} style={{ maxWidth: 50 }}><View style={empty}><Text v="labelS" color="onDark">+{order.length - shown.length}</Text></View></Col>
        )}
      </Row>
    </>
  );
}
