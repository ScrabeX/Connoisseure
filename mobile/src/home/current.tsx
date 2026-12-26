import { useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { Avatar, AvatarStack } from '@/components/avatar';
import { Button } from '@/components/button';
import { CalendarLeaf } from '@/components/calendar-leaf';
import { Banner, Card, EmptyState, LinkCard, Progress, Skeleton } from '@/components/card';
import { FeastCard } from '@/components/feast-card';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { openOverlay, showToast } from '@/components/overlay';
import { PhotoGrid } from '@/components/photo';
import { Pott } from '@/components/pott';
import { Press } from '@/components/press';
import { Bold, Text } from '@/components/text';
import { useTheme } from '@/components/theme';

import { byWhom, ME, people, person, possessive } from '@/demo/data';
import { clock, longDay, shortDay, weekday } from '@/demo/dates';
import { lastFeast } from '@/demo/history';
import { answerDate, findRestaurant, isAdmin, isSealed, setDemo, updateGroup, useDemo, useGroup, vetoNeeds, voteVeto, waitingFor, type Group } from '@/demo/store';
import { formatScore } from '@/lib/format';
import { t, type Key } from '@/lib/i18n';
import { ClosePotDialog } from '@/sheets/close-pot';
import { NoTicketSheet } from '@/sheets/no-ticket';
import { Hero } from './hero';
import { PotSection } from './pot-section';

export function DateVote({ group, onStatus, onChange }: { group: Group; onStatus?: () => void; onChange?: () => void }) {
  const { colors } = useTheme();
  const { yes, no, members, date, moved } = group;
  const open = members.filter((name) => !yes.includes(name) && !no.includes(name));
  const mine = yes.includes(ME) ? 'yes' : no.includes(ME) ? 'no' : null;
  const history = moved
    ? t('vorher {when}', { when: shortDay(moved.from) === shortDay(date) ? clock(moved.from) : shortDay(moved.from) })
    : t('festgelegt {by}', { by: byWhom(isAdmin(group) ? ME : group.admins[0]) });
  const vote = (coming: boolean) => {
    answerDate(coming);
    showToast(coming ? t('Du bist dabei.') : t('Schade. Dein Los wartet auf das nächste Mal.'));
  };
  return (
    <Card>
      <Row gap={14}>
        <CalendarLeaf date={date} outlined />
        <Col gap={2} flex={1}>
          <Text v="labelL">{longDay(date)}</Text>
          <Text v="bodyS" color="muted">{t('{time} Uhr · {n}', { time: clock(date), n: history.replaceAll(' ', '\u00A0') })}</Text>
        </Col>
        {onChange && <Button size={36} variant="text" label={t('Ändern')} onPress={onChange} style={{ marginRight: -8 }} />}
      </Row>
      <Pressable disabled={!onStatus} accessibilityRole={onStatus && 'button'} onPress={onStatus} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
        <AvatarStack people={people(yes)} missing={people(open)} />
        <Text v="bodyS" color="muted"><Text v="numberM">{yes.length}</Text> {t('dabei')}{no.length > 0 && (no.length === 1 ? t(' · 1 kann nicht') : t(' · {count} können nicht', { count: no.length }))}{t(' · {count} offen', { count: open.length })}</Text>
      </Pressable>
      <Row gap={12}>
        <Button size={48} style={{ flex: 1, paddingHorizontal: 8, ...(mine === 'yes' && { borderWidth: 1.5, borderColor: colors.primary }) }} variant={mine === 'yes' ? 'soft' : mine ? 'outline' : 'primary'} icon="check" label={t('Bin dabei')} onPress={() => vote(true)} />
        <Button size={48} style={{ flex: 1, paddingHorizontal: 8, ...(mine === 'no' && { borderWidth: 1.5, borderColor: colors.primary }) }} variant={mine === 'no' ? 'soft' : 'outline'} icon="close" label={t('Kann nicht')} onPress={() => vote(false)} />
      </Row>
      <Text v="bodyS" color="muted">
        {onStatus ? t('Antwort bis {day}, {time}. Ausgelost wird nur unter denen, die dabei sind.', { day: shortDay(group.answerBy), time: clock(group.answerBy) }) : open.length ? t('Noch offen: {names}.', { names: open.join(', ') }) : t('Alle haben geantwortet.')}
      </Text>
    </Card>
  );
}

function VetoCard({ group }: { group: Group }) {
  const { veto, drawn } = group;
  if (veto?.state !== 'open' || !drawn) return null;
  const needed = vetoNeeds(group);
  const mine = veto.by === ME;
  const quiet = group.members.filter((name) => !veto.support.includes(name));
  return (
    <Card>
      <Row gap={12} align="flex-start">
        <Avatar person={person(veto.by)} />
        <Col gap={2} flex={1}>
          <Text v="labelL">{mine ? t('Dein Veto läuft') : t('{by} legt ein Veto ein', { by: veto.by })}</Text>
          <Text v="caption" color="muted">{t('{name} · vor 2 Std. · läuft noch 22 Std.', { name: findRestaurant(drawn.restaurantId).name })}</Text>
        </Col>
      </Row>
      <Col gap={8}>
        <Text v="bodyS"><Text v="numberM">{veto.support.length}</Text> {t('von {needed} nötigen Stimmen', { needed })}</Text>
        <Progress value={veto.support.length / needed} />
        <Row gap={10}>
          <AvatarStack people={people(veto.support)} missing={people(quiet)} size={28} />
          <Text v="bodyS" color="muted">{t('{count} dagegen', { count: veto.against.length })}</Text>
        </Row>
      </Col>
      {mine ? (
        <Button size={48} variant="outline" label={t('Meldung zurückziehen')} onPress={() => updateGroup({ veto: null })} />
      ) : (
        <Row gap={12}>
          <Button size={48} style={{ flex: 1, paddingHorizontal: 8 }} icon="check" label={t('Unterstützen')} onPress={() => voteVeto(true)} />
          <Button size={48} style={{ flex: 1, paddingHorizontal: 8 }} variant="outline" label={t('Dagegen')} onPress={() => voteVeto(false)} />
        </Row>
      )}
    </Card>
  );
}

const steps: [Key, Key | ''][] = [
  ['Anrufen und Tisch reservieren', ''],
  ['Tisch bestätigen', 'Datum und Uhrzeit eintragen'],
  ['Alle bekommen Bescheid', 'Automatisch, sobald der Tisch steht'],
];

function NextSteps({ group }: { group: Group }) {
  const { colors, shadows } = useTheme();
  return (
    <View style={{ gap: 4, padding: 20, borderRadius: 24, backgroundColor: colors.surface, boxShadow: shadows.card }}>
      <Text v="titleS" style={{ marginBottom: 8 }}>{t('So geht’s weiter')}</Text>
      {steps.map(([title, text], i) => (
        <Row key={title} gap={12} style={{ minHeight: 52 }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', ...(i === 0 ? { borderWidth: 2, borderColor: colors.primary } : { backgroundColor: colors.fill }) }}>
            <Text v="labelS" color={i === 0 ? 'primary' : 'muted'}>{i + 1}</Text>
          </View>
          <Col gap={2} flex={1}>
            <Text v="label" color={i === 2 ? 'muted' : 'text'}>{t(title)}</Text>
            <Text v="bodyS" color="muted">{text ? t(text) : t('Für {n} Personen, mindestens {minimum} müssen kommen', { n: group.yes.length || group.members.length, minimum: group.rules.minimum })}</Text>
          </Col>
        </Row>
      ))}
    </View>
  );
}

function SavedIdeas() {
  const router = useRouter();
  const saved = useDemo((state) => state.saved);
  if (saved.length === 0) return null;
  return (
    <Col gap={4}>
      <Row justify="space-between" style={{ minHeight: 44 }}>
        <Text v="titleS" accessibilityRole="header">{t('Aus deiner Merkliste')}</Text>
        <Button size={44} variant="text" label={t('Alle')} onPress={() => router.navigate('/saved')} style={{ paddingHorizontal: 0 }} />
      </Row>
      <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 2, paddingBottom: 6 }}>
        {saved.map(({ restaurantId, note }) => {
          const restaurant = findRestaurant(restaurantId);
          return (
            <Card key={restaurantId} gap={4} pad={12} onPress={() => router.push(`/propose/plea?restaurant=${restaurantId}`)} style={{ width: 160, minHeight: 76, borderRadius: 16 }}>
              <Text v="label" numberOfLines={1}>{restaurant.name}</Text>
              <Text v="bodyS" color="muted" numberOfLines={1}>{restaurant.area}{note && ` · ${t('„{text}“', { text: note })}`}</Text>
            </Card>
          );
        })}
      </ScrollView>
    </Col>
  );
}

/** „Aktuell“: die Hauptkarte und darunter, was in dieser Phase noch wichtig ist. */
export function Current({ onStats }: { onStats: () => void }) {
  const { colors, shadows } = useTheme();
  const router = useRouter();
  const group = useGroup();
  const condition = useDemo((state) => state.condition);
  const { phase, done, veto } = group;
  const admin = isAdmin(group);

  if (condition === 'loading') {
    return (
      <Card big style={{ boxShadow: shadows.hero }}>
        <Skeleton width="45%" height={28} radius={14} />
        <Skeleton width="80%" height={40} />
        <Skeleton width="60%" height={16} />
        <Skeleton width="100%" height={120} radius={20} />
        <Skeleton width="100%" height={56} radius={28} />
      </Card>
    );
  }
  if (condition === 'error') {
    return (
      <EmptyState
        mood="shocked"
        title={t('Das hat nicht geklappt')}
        text={t('Das Festmahl konnte nicht geladen werden.')}
        actions={[
          { label: t('Nochmal versuchen'), onPress: () => setDemo({ condition: 'ok' }) },
          { label: t('Fehler melden'), variant: 'text', size: 36, onPress: () => showToast(t('Danke, wir schauen uns das an.')) },
        ]}
      />
    );
  }

  const missing = waitingFor(group);
  const showPot = !['new', 'closed', 'voting', 'running', 'finished'].includes(phase);
  const showLast = !['new', 'running', 'finished'].includes(phase) && !(phase === 'collecting' && group.lots.includes(ME)) && !(phase === 'drawn' && group.drawn?.by === ME);
  const leader = [...done].sort((a, b) => b.score - a.score)[0];
  const last = lastFeast(group);
  const canSwap = isSealed(phase) && group.lots.includes(ME) && group.rules.tickets > 0;

  return (
    <>
      <Hero group={group} />
      {phase === 'voting' && <DateVote group={group} onStatus={() => router.push('/round/date-status')} />}
      <VetoCard group={group} />
      {veto?.state === 'rejected' && (
        <Banner tone="info" icon="info" title={t('Veto abgelehnt')} text={t('Nur {count} von {count2} haben das Veto unterstützt. {x} bleibt.', { count: veto.support.length, count2: group.members.length, x: group.drawn ? findRestaurant(group.drawn.restaurantId).name : t('Der Vorschlag') })} />
      )}
      {canSwap && (
        <LinkCard
          icon="ticket"
          tone="ticket"
          title={t('Goldenes Ticket einlösen')}
          text={t('Noch {ticketsLeft} von {tickets} · Vorschlag tauschen', { ticketsLeft: group.ticketsLeft, tickets: group.rules.tickets })}
          onPress={() => (group.ticketsLeft > 0 ? router.push('/ticket') : openOverlay(<NoTicketSheet />))}
        />
      )}
      {phase === 'collecting' && admin && missing.length > 0 && group.lots.includes(ME) && (
        <LinkCard icon="crown" tone="primary" title={t('Runde {round} verwalten', { round: group.round })} text={t('Frist ändern, Topf schließen, Vorschläge prüfen')} onPress={() => router.push('/round/manage')} />
      )}
      {phase === 'collecting' && admin && missing.length === 0 && (
        <Card>
          <Row gap={12}>
            <Pott mood="impatient" size={80} />
            <Col gap={4} flex={1}>
              <Text v="titleS">{t('Alle sind drin.')}</Text>
              <Text v="bodyS" color="muted">{t('Ihr müsst nicht bis {day} warten. Danach lassen sich die Vorschläge nicht mehr ändern.', { day: weekday(group.deadline) })}</Text>
            </Col>
          </Row>
          <Button size={48} icon="lock" label={t('Topf jetzt schließen')} onPress={() => openOverlay(<ClosePotDialog />)} />
        </Card>
      )}
      {phase === 'drawn' && group.drawn?.by === ME && !veto && <NextSteps group={group} />}
      {phase === 'running' && group.photos.length > 0 && (
        <Col gap={12}>
          <Row gap={8} justify="space-between">
            <Text v="titleS" accessibilityRole="header">{t('Fotos des Abends')}</Text>
            <Text v="bodyS" color="muted">{group.photos.length}</Text>
          </Row>
          <PhotoGrid photos={group.photos.slice(0, 6)} onOpen={(index) => router.push(`/feast/photos?feast=current&start=${index}`)} />
        </Col>
      )}
      {showPot && <PotSection group={group} />}
      {phase === 'collecting' && !group.lots.includes(ME) && <SavedIdeas />}
      {showPot && leader && done.length > 1 && (
        <Press
          accessibilityRole="button"
          onPress={onStats}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.primarySoft }}
        >
          <Icon name="star" size={16} color="star" filled />
          <Text color="onPrimarySoft" style={{ flex: 1 }}><Bold>{t('{x} Vorschlag', { x: leader.by === ME ? t('Dein') : possessive(leader.by) })}</Bold>{t(' führt diese Runde mit {score}', { score: formatScore(leader.score) })}</Text>
          <Icon name="chevron" color="onPrimarySoft" />
        </Press>
      )}
      {showLast && last && (
        <Col gap={4}>
          <Row style={{ minHeight: 44 }}><Text v="titleS" accessibilityRole="header">{t('Letztes Festmahl')}</Text></Row>
          <FeastCard feast={last} round={last.round !== group.round} onPress={() => router.push(`/feast/${last.id}`)} />
        </Col>
      )}
    </>
  );
}
