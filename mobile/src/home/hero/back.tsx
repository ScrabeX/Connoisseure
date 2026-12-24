import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/button';
import { Tile } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { Score } from '@/components/stars';
import { Name, Text } from '@/components/text';
import { colors } from '@/components/theme';
import { ME, possessive } from '@/demo/data';
import { allFeasts, lastFeast } from '@/demo/history';
import { leavesApp } from '@/demo/only';
import { findRestaurant, useDemo, type Group } from '@/demo/store';

const line = <View style={{ height: 1, backgroundColor: colors.line }} />;

function BackRow({ icon, title, text, onPress }: { icon: IconName; title: string; text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 })}>
      <Tile icon={icon} tone="primary" size={40} round />
      <Col flex={1} gap={1}>
        <Text v="label">{title}</Text>
        <Text v="bodyS" color="muted" numberOfLines={1}>{text}</Text>
      </Col>
      <Icon name="chevron" color="muted" />
    </Pressable>
  );
}

/** Beim Sammeln: Ideen aus der Merkliste, ein Tipp führt zum Plädoyer. */
export function IdeasBack() {
  const router = useRouter();
  const saved = useDemo((state) => state.saved);
  return (
    <>
      <Col gap={2}>
        <Text v="titleL">Noch keine Idee?</Text>
        <Text color="muted">{saved.length > 0 ? 'Das steht auf deiner Merkliste.' : 'Was du dir merkst, steht dann hier.'}</Text>
      </Col>
      <Col gap={4}>
        {saved.slice(0, 4).map(({ restaurantId, note }) => {
          const restaurant = findRestaurant(restaurantId);
          return <BackRow key={restaurantId} icon="bookmark" title={restaurant.name} text={note || restaurant.area} onPress={() => router.push(`/propose/plea?restaurant=${restaurantId}`)} />;
        })}
      </Col>
      <Button size={48} variant="outline" label="Zur Merkliste" onPress={() => router.navigate('/saved')} />
    </>
  );
}

function LastFeast({ group }: { group: Group }) {
  const last = lastFeast(group);
  if (!last) return null;
  return (
    <>
      {line}
      <Col gap={8}>
        <Text v="over" color="muted">Nachlese · letztes Festmahl</Text>
        <Row gap={12} justify="space-between">
          <Text v="labelL" style={{ flex: 1 }}>{findRestaurant(last.restaurantId).name}</Text>
          <Score value={last.score} />
        </Row>
        {last.quote && <Text v="voice">„{last.quote.text}“ <Text v="bodyS" color="muted">– {last.quote.by}</Text></Text>}
      </Col>
    </>
  );
}

/** Solange es noch kein Restaurant gibt: das eigene Los und die Nachlese. */
export function LotBack({ group }: { group: Group }) {
  const { myLot, round } = group;
  const eaten = allFeasts(group).find((feast) => feast.by === ME && feast.round === round);
  const lot = eaten ?? myLot;
  return (
    <>
      <Col gap={6}>
        <Text v="over" color="muted">Dein Los</Text>
        <Name v="titleL" room={(screen) => screen - 80}>{lot ? findRestaurant(lot.restaurantId).name : 'Keins im Topf'}</Name>
        {myLot && !eaten
          ? <Text v="voice">„{myLot.plea}“</Text>
          : <Text color="muted">{eaten ? 'Dein Vorschlag war in dieser Runde schon dran.' : 'Diese Runde isst du ohne eigenen Vorschlag mit.'}</Text>}
      </Col>
      <LastFeast group={group} />
    </>
  );
}

/** Steht das Restaurant fest: Kontakt und die Nachlese. */
export function ContactBack({ group }: { group: Group }) {
  if (!group.drawn) return null;
  const { by, plea } = group.drawn;
  const restaurant = findRestaurant(group.drawn.restaurantId);
  return (
    <>
      <Col gap={2}>
        <Name v="titleL" room={(screen) => screen - 80}>{restaurant.name}</Name>
        <Text color="muted">{restaurant.area}, {restaurant.city}</Text>
      </Col>
      <Col gap={6}>
        <Text v="over" color="muted">Kontakt</Text>
        <BackRow icon="pin" title={restaurant.street} text="In Karten öffnen" onPress={() => leavesApp('die Karten-App')} />
        <BackRow icon="phone" title="0511 …" text="Anrufen" onPress={() => leavesApp('die Telefon-App')} />
        <BackRow icon="web" title="Website" text="Speisekarte und Öffnungszeiten" onPress={() => leavesApp('die Website')} />
      </Col>
      {group.phase === 'drawn' ? <LastFeast group={group} /> : (
        <>
          {line}
          <Col gap={6}>
            <Text v="over" color="muted">{by === ME ? 'Dein' : possessive(by)} Plädoyer</Text>
            <Text v="voice">„{plea}“</Text>
          </Col>
        </>
      )}
    </>
  );
}
