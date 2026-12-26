import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { haptic } from '@/components/button';
import { Card, Tile } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { Photo } from '@/components/photo';
import { Pott } from '@/components/pott';
import { Press } from '@/components/press';
import { BigScore, CategoryBars } from '@/components/score-board';
import { Screen } from '@/components/screen';
import { Score } from '@/components/stars';
import { Pop, Slot } from '@/components/swap';
import { Name, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { byWhom } from '@/demo/data';
import { withoutWeekday } from '@/demo/dates';
import { averageScores, visitsTo } from '@/demo/history';
import { leavesApp } from '@/demo/only';
import { sampleText } from '@/demo/sample-text';
import { average, findRestaurant, save, useDemo, useGroup } from '@/demo/store';
import { plural } from '@/lib/format';
import { t } from '@/lib/i18n';
import { MapSheet } from '@/places/map-sheet';
import { NoteSheet } from '@/places/note';
import { forget } from '@/places/saved-card';

type ActionProps = { icon: IconName; label: string; /** Für Screenreader, wenn `label` allein nicht reicht. */ name?: string; /** Das Icon ploppt auf, sobald das angeht. */ pop?: boolean; onPress: () => void };

function Action({ icon, label, name = label, pop = false, onPress }: ActionProps) {
  const { colors } = useTheme();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={onPress}
      style={{ flex: 1, gap: 6, minHeight: 68, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft }}
    >
      <Pop on={pop}><Icon name={icon} size={22} color="onPrimarySoft" /></Pop>
      <Text v="labelS" color="onPrimarySoft">{label}</Text>
    </Press>
  );
}

export default function RestaurantScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = useDemo((state) => state.saved.find((saved) => saved.restaurantId === id));
  const visits = visitsTo(useGroup(), id);
  const restaurant = findRestaurant(id);
  const { name, street, area, city, hours, byHand } = restaurant;
  const reviews = visits.flatMap((visit) => visit.reviews);

  const content = (
    <>
      <Col gap={8}>
        <Name v="display" room={(screen) => screen - 32} accessibilityRole="header">{name}</Name>
        <Text color="muted">{[street, [area, city].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</Text>
        {!byHand && (
          <Row gap={6}>
            <Icon name="clock" size={18} />
            <Text>{sampleText(hours ?? '')}</Text>
          </Row>
        )}
      </Col>
      <Row gap={8}>
        {!byHand && <Action icon="phone" label={t('Anrufen')} onPress={() => leavesApp(t('die Telefon-App'))} />}
        {!byHand && <Action icon="web" label="Website" onPress={() => leavesApp(t('die Website'))} />}
        {!!street && <Action icon="pin" label={t('Route')} onPress={() => leavesApp(t('die Karten-App'))} />}
        {/* Der Knopf sagt immer, was er tut. Dass es gemerkt ist, zeigt die Notiz darunter. */}
        {entry ? (
          <Action pop icon="bookmarkOff" label={t('Entfernen')} name={t('Von der Merkliste entfernen')} onPress={() => forget(restaurant)} />
        ) : (
          <Action
            icon="bookmark"
            label={t('Merken')}
            onPress={() => {
              haptic('light');
              save(id);
            }}
          />
        )}
      </Row>
      {entry && (
        <Slot>
          <Card label={t('Deine Notiz bearbeiten')} onPress={() => openOverlay(<NoteSheet restaurantId={id} />)} style={{ paddingLeft: 20 }}>
            <Row gap={12}>
              <Col gap={6} flex={1}>
                <Text v="over" color="muted">{t('Deine Notiz')}</Text>
                {entry.note ? <Text v="voice">{t('„{text}“', { text: entry.note })}</Text> : <Text color="muted">{t('Noch leer. Was willst du dir merken?')}</Text>}
              </Col>
              <Tile icon="edit" size={36} round />
            </Row>
          </Card>
        </Slot>
      )}
      <Slot style={{ gap: 24 }}>
        {visits.length > 0 ? (
          <>
            <Card big pad={20}>
              <BigScore label={t('Note der Gruppe')} value={average(visits.map((visit) => visit.score))} color="accent" muted="muted">
                <Text v="bodyS" color="muted" style={{ textAlign: 'right' }}>{plural(visits.length, t('Besuch'), t('Besuche'))}{'\n'}{plural(reviews.length, t('Bewertung'), t('Bewertungen'))}</Text>
              </BigScore>
              <CategoryBars scores={averageScores(reviews)} />
            </Card>
            <Col gap={12}>
              <Text v="titleS" accessibilityRole="header">{t('Eure Besuche')}</Text>
              {visits.map((visit) => (
                <Card key={visit.id} gap={14} onPress={() => router.push(`/feast/${visit.id}`)}>
                  <Row gap={12}>
                    <Col gap={2} flex={1}>
                      <Text v="labelL">{t('Festmahl {no} · Runde {round}', { no: visit.no, round: visit.round })}</Text>
                      <Text v="bodyS" color="muted">{sampleText(withoutWeekday(visit.fullDate))} · {byWhom(visit.by)}</Text>
                    </Col>
                    <Score value={visit.score} />
                  </Row>
                  <Text v="voice">{t('„{text}“', { text: visit.quote?.text ?? visit.reviews[0].comment })}</Text>
                  {visit.photos.length > 0 && (
                    <Row gap={6}>
                      {visit.photos.slice(0, 3).map(({ photo }, i) => <View key={i} style={{ flex: 1, height: 92, borderRadius: 12, overflow: 'hidden' }}><Photo index={photo} /></View>)}
                    </Row>
                  )}
                </Card>
              ))}
            </Col>
          </>
        ) : (
          <Card big pad={20}>
            <Row gap={16}>
              <Pott mood="hungry" size={96} />
              <Col gap={4} flex={1}>
                <Text v="titleS">{t('Noch nie besucht')}</Text>
                <Text color="muted">{t('Note und Besuche stehen hier nach eurem ersten Festmahl.')}</Text>
              </Col>
            </Row>
          </Card>
        )}
        {byHand && <Text v="bodyS" color="muted">{t('Von Hand angelegt, deshalb ohne Telefon, Website und Öffnungszeiten.')}</Text>}
      </Slot>
    </>
  );
  // Ohne Adresse gibt es keine Karte.
  return street ? <MapSheet restaurant={restaurant}>{content}</MapSheet> : <Screen>{content}</Screen>;
}
