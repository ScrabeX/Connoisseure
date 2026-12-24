import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { Avatar, AvatarStack } from '@/components/avatar';
import { Button } from '@/components/button';
import { Badge, Card, Progress, Skeleton, Tile } from '@/components/card';
import { Chip } from '@/components/field';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { CityMap } from '@/components/map';
import { openOverlay } from '@/components/overlay';
import { PhotoGrid } from '@/components/photo';
import { Score } from '@/components/stars';
import { Swap } from '@/components/swap';
import { Text } from '@/components/text';
import { colors } from '@/components/theme';
import { byWhom, people, person, type Feast, type Round } from '@/demo/data';
import { allFeasts, feastDetails, visits } from '@/demo/history';
import { average, findRestaurant, useDemo, useGroup } from '@/demo/store';
import { formatScore, plural } from '@/lib/format';
import { RoundFilterSheet } from '@/sheets/round-filter';

const views = [{ value: 'list', label: 'Liste', icon: undefined }, { value: 'map', label: 'Karte', icon: 'map' }, { value: 'photos', label: 'Fotos', icon: 'image' }] as const;
type RoundsView = (typeof views)[number]['value'];

/** „Runden“: alle Runden als Karten, dazu Karte und Fotos aller Festmahle. */
export function Rounds({ onCurrent }: { onCurrent: () => void }) {
  const router = useRouter();
  const group = useGroup();
  const condition = useDemo((state) => state.condition);
  const narrow = useWindowDimensions().width < 390;
  const { show = 'list', round } = useLocalSearchParams<{ show?: RoundsView; round?: string }>();

  if (condition === 'loading') return [0, 1, 2].map((i) => <LoadingCard key={i} />);
  if (group.phase === 'new' && group.rounds.length === 0) {
    return (
      <Card big style={{ alignItems: 'center', gap: 12, paddingVertical: 48 }}>
        <Tile icon="history" tone="primary" size={64} round />
        <Text v="titleS" center>Noch keine Runden</Text>
        <Text color="muted" center>Sobald eure erste Runde läuft, steht sie hier. Mit Sieger, Noten und allen Festmahlen.</Text>
        <Button size={48} label="Zur aktuellen Runde" onPress={onCurrent} style={{ marginTop: 8 }} />
      </Card>
    );
  }

  const all = allFeasts(group);
  // Nach einem Gruppenwechsel kann die gewählte Runde fehlen.
  const filter = all.find((feast) => String(feast.round) === round)?.round ?? null;
  const feasts = all.filter((feast) => filter === null || feast.round === filter);
  return (
    <>
      <Row gap={5}>
        {/* Ohne Symbole bleibt auf schmalen Handys Platz für „Alle Runden“. */}
        {views.map((option) => <Chip key={option.value} label={option.label} icon={narrow ? undefined : option.icon} selected={show === option.value} onPress={() => router.setParams({ show: option.value })} />)}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Runde wählen"
          onPress={() => openOverlay(<RoundFilterSheet value={filter} onApply={(next) => router.setParams({ round: next === null ? undefined : String(next) })} />)}
          style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}
        >
          <Icon name="filter" size={18} color="link" />
          <Text v="labelS" color="link" numberOfLines={1}>{filter === null ? 'Alle Runden' : `Runde ${filter}`}</Text>
        </Pressable>
      </Row>
      <Swap id={`${show}-${filter}`} at={views.findIndex(({ value }) => value === show)} style={{ gap: 16 }}>
        {show === 'map' ? <FeastMap feasts={feasts} /> : show === 'photos' ? <FeastPhotos feasts={feasts} /> : filter === null ? <RoundCards onCurrent={onCurrent} /> : <FeastList feasts={feasts} running={filter === group.round && group.done.length > 0} />}
      </Swap>
    </>
  );
}

function RoundCards({ onCurrent }: { onCurrent: () => void }) {
  const router = useRouter();
  const group = useGroup();
  const { done, members, round, phase } = group;
  return (
    <Col gap={12}>
      {phase !== 'finished' && (
        <Card gap={14} onPress={onCurrent}>
          <RoundHead title={`Runde ${round}`} dates={group.id === 'dc' && round === 4 ? 'seit 20. November 2026' : 'läuft gerade'} badge={<Badge icon="play" label={phase === 'paused' ? 'Pausiert' : 'Läuft'} tone="accent" />} />
          <Col gap={8}>
            <Row justify="space-between" align="flex-end">
              <Text v="label">Festmahle</Text>
              <Text v="numberM">{done.length} von {members.length}</Text>
            </Row>
            <Progress value={done.length / members.length} />
          </Col>
          <RoundFoot names={done.map((feast) => feast.by)} text={group.lots.length ? `Noch ${plural(group.lots.length, 'Los', 'Lose')} im Topf` : 'Der Topf ist leer'} />
        </Card>
      )}
      {group.rounds.map((item) => <FinishedRound key={item.no} round={item} onPress={() => router.push(`/round/${item.no}`)} />)}
    </Col>
  );
}

function FinishedRound({ round, onPress }: { round: Round; onPress: () => void }) {
  const [winner] = round.feasts;
  return (
    <Card gap={14} onPress={onPress}>
      <RoundHead title={`Runde ${round.no}`} dates={round.dates} badge={<Badge icon="check" label="Abgeschlossen" tone="primary" />} />
      <Row gap={12} style={{ padding: 12, borderRadius: 16, backgroundColor: colors.sunken }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>
          <Icon name="star" size={20} color="accentOnDark" filled />
        </View>
        <Col gap={2} flex={1}>
          <Text v="over" color="muted">Sieger der Runde</Text>
          <Text v="labelL">{findRestaurant(winner.restaurantId).name}</Text>
          <Text v="bodyS" color="muted">ausgesucht {byWhom(winner.by)}</Text>
        </Col>
        <Score value={winner.score} />
      </Row>
      <RoundFoot names={round.feasts.map((feast) => feast.by)} text={`${plural(round.feasts.length, 'Festmahl', 'Festmahle')} · Ø\u00A0${formatScore(average(round.feasts.map((feast) => feast.score)))}`} />
    </Card>
  );
}

function RoundHead({ title, dates, badge }: { title: string; dates: string; badge: ReactNode }) {
  return (
    <Row align="flex-start" gap={12}>
      <Col gap={2} flex={1}>
        <Text v="titleS">{title}</Text>
        <Text v="bodyS" color="muted">{dates}</Text>
      </Col>
      {badge}
    </Row>
  );
}

function RoundFoot({ names, text }: { names: string[]; text: string }) {
  return (
    <Row gap={10}>
      {names.length > 0 && <AvatarStack people={people(names)} size={28} />}
      <Text v="bodyS" color="muted" style={{ flex: 1 }}>{text}</Text>
      <Icon name="chevron" color="muted" />
    </Row>
  );
}

function FeastList({ feasts, running }: { feasts: Feast[]; running: boolean }) {
  const router = useRouter();
  return (
    <List title={`Runde ${feasts[0].round}${running ? ' · läuft' : ''}`} inset={68}>
      {feasts.map((feast) => (
        <ListRow
          key={feast.id}
          strong
          leading={<Avatar person={person(feast.by)} />}
          title={findRestaurant(feast.restaurantId).name}
          subtitle={`Festmahl ${feast.no} · Runde ${feast.round} · ${feast.date}`}
          trailing={<Score value={feast.score} />}
          onPress={() => router.push(`/feast/${feast.id}`)}
        />
      ))}
    </List>
  );
}

function FeastMap({ feasts }: { feasts: Feast[] }) {
  const router = useRouter();
  const places = visits(feasts);
  const best = [...places].sort((a, b) => b.score - a.score)[0];
  const [active, setActive] = useState(best?.restaurant.id);
  const shown = places.find((place) => place.restaurant.id === active) ?? best;
  return (
    <>
      <CityMap
        top={200}
        active={shown?.restaurant.id}
        onSelect={setActive}
        pins={places.map(({ restaurant, score }) => ({ key: restaurant.id, name: restaurant.name, x: restaurant.x, y: restaurant.y, score }))}
        style={{ height: 470, borderRadius: 20, borderWidth: 1, borderColor: colors.line }}
      />
      {shown && (
        <Swap id={shown.restaurant.id}>
          <Card onPress={() => router.push(`/restaurant/${shown.restaurant.id}`)}>
            <Row gap={12}>
              <Tile icon="restaurant" tone="primary" size={40} />
              <Col gap={2} flex={1}>
                <Text v="labelL">{shown.restaurant.name}</Text>
                <Text v="bodyS" color="muted">{shown.restaurant.area} · {plural(shown.feasts.length, 'Besuch', 'Besuche')}</Text>
              </Col>
              <Score value={shown.score} />
            </Row>
          </Card>
        </Swap>
      )}
    </>
  );
}

function FeastPhotos({ feasts }: { feasts: Feast[] }) {
  const router = useRouter();
  const group = useGroup();
  const albums = feasts.map((feast) => ({ feast, photos: feastDetails(group, feast.id)?.photos ?? [] })).filter(({ photos }) => photos.length > 0);
  if (albums.length === 0) return <Text color="muted" center style={{ paddingVertical: 24 }}>Noch keine Fotos. Sie kommen mit dem ersten Festmahl.</Text>;
  return albums.slice(0, 6).map(({ feast, photos }, i) => (
    <Col key={feast.id} gap={8}>
      <Text v="over" color="muted">{findRestaurant(feast.restaurantId).name} · {feast.date}</Text>
      <PhotoGrid photos={photos.slice(0, i === 0 ? 6 : 3)} onOpen={(index) => router.push(`/feast/photos?feast=${feast.id}&start=${index}`)} />
    </Col>
  ));
}

function LoadingCard() {
  return (
    <Card gap={14}>
      <Row justify="space-between" align="flex-start">
        <Col gap={8}>
          <Skeleton width={86} height={22} radius={8} />
          <Skeleton width={130} height={14} radius={7} />
        </Col>
        <Skeleton width={96} height={24} radius={12} />
      </Row>
      <Skeleton width="100%" height={64} radius={16} />
      <Row gap={10}>
        <Skeleton width={96} height={28} radius={14} />
        <Skeleton width={146} height={14} radius={7} />
      </Row>
    </Card>
  );
}
