import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { Avatar, AvatarStack } from '@/components/avatar';
import { Button } from '@/components/button';
import { Badge, Card, Progress, Skeleton, Tile } from '@/components/card';
import { Chip } from '@/components/field';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { PhotoGrid } from '@/components/photo';
import { Score } from '@/components/stars';
import { Swap } from '@/components/swap';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { byWhom, people, person, type Feast, type Round } from '@/demo/data';
import { allFeasts, feastDetails } from '@/demo/history';
import { sampleText } from '@/demo/sample-text';
import { average, findRestaurant, useDemo, useGroup, type Group } from '@/demo/store';
import { formatScore, plural } from '@/lib/format';
import { t } from '@/lib/i18n';
import { RoundFilterSheet } from '@/sheets/round-filter';
import { EmptyMap, RoundsMap } from './rounds-map';

const views = [{ value: 'list', label: 'Liste', icon: undefined }, { value: 'map', label: 'Karte', icon: 'map' }, { value: 'photos', label: 'Fotos', icon: 'image' }] as const;
type RoundsView = (typeof views)[number]['value'];

/** Alle Festmahle, oder nur die der gewählten Runde. Nach einem Gruppenwechsel kann sie fehlen. */
export function feastsIn(group: Group, round?: string) {
  const all = allFeasts(group);
  const filter = all.find((feast) => String(feast.round) === round)?.round ?? null;
  return { filter, feasts: all.filter((feast) => filter === null || feast.round === filter) };
}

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
        <Text v="titleS" center>{t('Noch keine Runden')}</Text>
        <Text color="muted" center>{t('Sobald eure erste Runde läuft, steht sie hier. Mit Sieger, Noten und allen Festmahlen.')}</Text>
        <Button size={48} label={t('Zur aktuellen Runde')} onPress={onCurrent} style={{ marginTop: 8 }} />
      </Card>
    );
  }

  const { filter, feasts } = feastsIn(group, round);
  return (
    <>
      <Row gap={5}>
        {/* Ohne Symbole bleibt auf schmalen Handys Platz für „Alle Runden“. */}
        {views.map((option) => <Chip key={option.value} label={t(option.label)} icon={narrow ? undefined : option.icon} selected={show === option.value} onPress={() => router.setParams({ show: option.value })} />)}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Runde wählen')}
          onPress={() => openOverlay(<RoundFilterSheet value={filter} onApply={(next) => router.setParams({ round: next === null ? undefined : String(next) })} />)}
          style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}
        >
          <Icon name="filter" size={18} color="link" />
          <Text v="labelS" color="link" numberOfLines={1}>{filter === null ? t('Alle Runden') : t('Runde {filter}', { filter })}</Text>
        </Pressable>
      </Row>
      <Swap id={`${show}-${filter}`} at={views.findIndex(({ value }) => value === show)} style={{ gap: 16 }}>
        {show === 'map' ? (feasts.length > 0 ? <RoundsMap feasts={feasts} round={round} /> : <EmptyMap onCurrent={onCurrent} />) : show === 'photos' ? <FeastPhotos feasts={feasts} /> : filter === null ? <RoundCards onCurrent={onCurrent} /> : <FeastList feasts={feasts} running={filter === group.round && group.done.length > 0} />}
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
          <RoundHead title={t('Runde {round}', { round })} dates={group.id === 'dc' && round === 4 ? t('seit {n}', { n: sampleText('20. November 2026') }) : t('läuft gerade')} badge={<Badge icon="play" label={phase === 'paused' ? t('Pausiert') : t('Läuft')} tone="accent" />} />
          <Col gap={8}>
            <Row justify="space-between" align="flex-end">
              <Text v="label">{t('Festmahle')}</Text>
              <Text v="numberM">{t('{count} von {count2}', { count: done.length, count2: members.length })}</Text>
            </Row>
            <Progress value={done.length / members.length} />
          </Col>
          <RoundFoot names={done.map((feast) => feast.by)} text={group.lots.length ? t('Noch {count} im Topf', { count: plural(group.lots.length, t('Los'), t('Lose')) }) : t('Der Topf ist leer')} />
        </Card>
      )}
      {group.rounds.map((item) => <FinishedRound key={item.no} round={item} onPress={() => router.push(`/round/${item.no}`)} />)}
    </Col>
  );
}

function FinishedRound({ round, onPress }: { round: Round; onPress: () => void }) {
  const { colors } = useTheme();
  const [winner] = round.feasts;
  return (
    <Card gap={14} onPress={onPress}>
      <RoundHead title={t('Runde {no}', { no: round.no })} dates={sampleText(round.dates)} badge={<Badge icon="check" label={t('Abgeschlossen')} tone="primary" />} />
      <Row gap={12} style={{ padding: 12, borderRadius: 16, backgroundColor: colors.sunken }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>
          <Icon name="star" size={20} color="starOnPrimary" filled />
        </View>
        <Col gap={2} flex={1}>
          <Text v="over" color="muted">{t('Sieger der Runde')}</Text>
          <Text v="labelL">{findRestaurant(winner.restaurantId).name}</Text>
          <Text v="bodyS" color="muted">{t('ausgesucht {by}', { by: byWhom(winner.by) })}</Text>
        </Col>
        <Score value={winner.score} />
      </Row>
      <RoundFoot names={round.feasts.map((feast) => feast.by)} text={`${plural(round.feasts.length, t('Festmahl'), t('Festmahle'))} · ${t('Ø')}\u00A0${formatScore(average(round.feasts.map((feast) => feast.score)))}`} />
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
    <List title={t('Runde {round}{x}', { round: feasts[0].round, x: running ? t(' · läuft') : '' })} inset={68}>
      {feasts.map((feast) => (
        <ListRow
          key={feast.id}
          strong
          leading={<Avatar person={person(feast.by)} />}
          title={findRestaurant(feast.restaurantId).name}
          subtitle={t('Festmahl {no} · Runde {round} · {date}', { no: feast.no, round: feast.round, date: sampleText(feast.date) })}
          trailing={<Score value={feast.score} />}
          onPress={() => router.push(`/feast/${feast.id}`)}
        />
      ))}
    </List>
  );
}

function FeastPhotos({ feasts }: { feasts: Feast[] }) {
  const router = useRouter();
  const group = useGroup();
  const albums = feasts.map((feast) => ({ feast, photos: feastDetails(group, feast.id)?.photos ?? [] })).filter(({ photos }) => photos.length > 0);
  if (albums.length === 0) return <Text color="muted" center style={{ paddingVertical: 24 }}>{t('Noch keine Fotos. Sie kommen mit dem ersten Festmahl.')}</Text>;
  return albums.slice(0, 6).map(({ feast, photos }, i) => (
    <Col key={feast.id} gap={8}>
      <Text v="over" color="muted">{findRestaurant(feast.restaurantId).name} · {sampleText(feast.date)}</Text>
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
