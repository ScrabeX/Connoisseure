import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/button';
import { Tile } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { Score } from '@/components/stars';
import { Name, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { ME, nameOf, possessive } from '@/demo/data';
import { allFeasts, lastFeast } from '@/demo/history';
import { leavesApp } from '@/demo/only';
import { sampleText } from '@/demo/sample-text';
import { findRestaurant, useDemo, type Group } from '@/demo/store';
import { t } from '@/lib/i18n';
import { MapStill } from '@/map/still';

const full = { width: '100%' } as const;
const under = { ...full, paddingTop: 16, borderTopWidth: 1 } as const;

/**
 * Die Rückseite ist so groß wie die Vorderseite, und die ist mal niedrig und mal hoch. Deshalb zeigt sie von oben so viele Teile,
 * wie ganz hineinpassen. Alles Weitere bricht in eine zweite Spalte um, und die liegt außerhalb. Jedes Teil braucht die volle Breite.
 */
function AsMuchAsFits({ gap = 16, children }: { gap?: number; children: ReactNode }) {
  return <View style={{ flex: 1, flexWrap: 'wrap', justifyContent: 'space-between', gap, overflow: 'hidden' }}>{children}</View>;
}

/** Beim Sammeln: Ideen aus der Merkliste, ein Tipp führt zum Plädoyer. */
export function IdeasBack() {
  const router = useRouter();
  const saved = useDemo((state) => state.saved);
  return (
    <>
      <Col gap={2}>
        <Text v="titleL">{t('Noch keine Idee?')}</Text>
        <Text color="muted">{saved.length > 0 ? t('Das steht auf deiner Merkliste.') : t('Was du dir merkst, steht dann hier.')}</Text>
      </Col>
      <View style={{ flex: 1, flexWrap: 'wrap', gap: 4, overflow: 'hidden' }}>
        {saved.map(({ restaurantId, note }) => {
          const { name, area } = findRestaurant(restaurantId);
          return (
            <Pressable key={restaurantId} accessibilityRole="button" onPress={() => router.push(`/propose/plea?restaurant=${restaurantId}`)} style={({ pressed }) => ({ ...full, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 })}>
              <Tile icon="bookmark" tone="primary" size={40} round />
              <Col flex={1} gap={1}>
                <Text v="label">{name}</Text>
                <Text v="bodyS" color="muted" numberOfLines={1}>{note || area}</Text>
              </Col>
              <Icon name="chevron" color="muted" />
            </Pressable>
          );
        })}
      </View>
      <Button size={48} variant="outline" label={t('Zur Merkliste')} onPress={() => router.navigate('/saved')} />
    </>
  );
}

function LastFeast({ group }: { group: Group }) {
  const { colors } = useTheme();
  const last = lastFeast(group);
  if (!last) return null;
  return (
    <Col gap={8} style={[under, { borderColor: colors.line }]}>
      <Text v="over" color="muted">{t('Nachlese · letztes Festmahl')}</Text>
      <Row gap={12}>
        <Text v="labelL" style={{ flex: 1 }}>{findRestaurant(last.restaurantId).name}</Text>
        <Score value={last.score} />
      </Row>
      {last.quote && <Text v="voice" numberOfLines={3}>{t('„{text}“', { text: last.quote.text })} <Text v="bodyS" color="muted">– {nameOf(last.quote.by)}</Text></Text>}
    </Col>
  );
}

/** Solange es noch kein Restaurant gibt: das eigene Los und die Nachlese. Auf ganz niedrigen Karten ist fürs Plädoyer nur eine Zeile Platz (`low`). */
export function LotBack({ group, low = false }: { group: Group; low?: boolean }) {
  const { colors } = useTheme();
  const { myLot, round } = group;
  const feasts = allFeasts(group);
  const last = lastFeast(group);
  const eaten = feasts.find((feast) => feast.by === ME && feast.round === round);
  const lot = eaten ?? myLot;
  return (
    <AsMuchAsFits>
      <Col gap={6} style={full}>
        <Text v="over" color="muted">{t('Dein Los')}</Text>
        <Name v="titleL" room={(screen) => screen - 80}>{lot ? findRestaurant(lot.restaurantId).name : t('Keins im Topf')}</Name>
        {myLot && !eaten
          ? <Text v="voice" numberOfLines={low ? 1 : 3}>{t('„{text}“', { text: myLot.plea })}</Text>
          : <Text color="muted">{eaten ? t('Dein Vorschlag war in dieser Runde schon dran.') : t('Diese Runde isst du ohne eigenen Vorschlag mit.')}</Text>}
      </Col>
      <LastFeast group={group} />
      {feasts.filter((feast) => feast !== last).map((feast) => (
        <Row key={feast.id} gap={12} style={[under, { borderColor: colors.line }]}>
          <Col gap={2} flex={1}>
            <Text v="labelL">{findRestaurant(feast.restaurantId).name}</Text>
            <Text v="bodyS" color="muted">{t('Runde {round} · {date}', { round: feast.round, date: sampleText(feast.date) })}</Text>
          </Col>
          <Score value={feast.score} />
        </Row>
      ))}
    </AsMuchAsFits>
  );
}

/** Steht das Restaurant fest: wo es ist und wie man es erreicht, darunter das Plädoyer und die Nachlese. Die Karte füllt, was übrig bleibt. */
export function ContactBack({ group }: { group: Group }) {
  const { colors } = useTheme();
  const router = useRouter();
  if (!group.drawn) return null;
  const { by, plea, restaurantId } = group.drawn;
  const restaurant = findRestaurant(restaurantId);
  const { name, street, area, city, byHand } = restaurant;
  const ways: [IconName, string, string][] = [
    ...(street ? [['pin', t('Route'), t('die Karten-App')] as [IconName, string, string]] : []),
    ...(byHand ? [] : [['phone', t('Anrufen'), t('die Telefon-App')], ['web', 'Website', t('die Website')]] as [IconName, string, string][]),
  ];
  return (
    <AsMuchAsFits>
      <Col gap={2} style={full}>
        <Name v="titleL" room={(screen) => screen - 80}>{name}</Name>
        <Text v="bodyS" color="muted" numberOfLines={1}>{[street, area || city].filter(Boolean).join(' · ')}</Text>
      </Col>
      <Row gap={8} style={{ ...full, flexWrap: 'wrap' }}>
        {ways.map(([icon, label, app]) => <Button key={label} size={36} variant="soft" icon={icon} label={label} onPress={() => leavesApp(app)} style={{ flexGrow: 1, minWidth: '30%', minHeight: 44, paddingHorizontal: 8 }} />)}
      </Row>
      {!!street && <MapStill restaurant={restaurant} pin={36} onOpen={({ x, y, m }, middle) => router.push({ pathname: '/restaurant/map', params: { id: restaurantId, x, y, m, middle } })} style={{ ...full, flexGrow: 1, flexBasis: 64, borderRadius: 16 }} />}
      {group.phase !== 'drawn' && (
        <Col gap={6} style={[under, { borderColor: colors.line }]}>
          <Text v="over" color="muted">{t('{x} Plädoyer', { x: by === ME ? t('Dein') : possessive(by) })}</Text>
          <Text v="voice" numberOfLines={4}>{t('„{text}“', { text: plea })}</Text>
        </Col>
      )}
      <LastFeast group={group} />
    </AsMuchAsFits>
  );
}
