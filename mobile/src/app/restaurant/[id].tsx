import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic, RoundButton } from '@/components/button';
import { Card, Tile } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { StreetMap } from '@/components/map';
import { openOverlay } from '@/components/overlay';
import { Photo } from '@/components/photo';
import { Pott } from '@/components/pott';
import { BigScore, CategoryBars } from '@/components/score-board';
import { useBack } from '@/components/screen';
import { Score } from '@/components/stars';
import { Name, Text } from '@/components/text';
import { colors } from '@/components/theme';
import { byWhom } from '@/demo/data';
import { withoutWeekday } from '@/demo/dates';
import { averageScores, visitsTo } from '@/demo/history';
import { leavesApp } from '@/demo/only';
import { average, findRestaurant, save, useDemo, useGroup } from '@/demo/store';
import { plural } from '@/lib/format';
import { NoteSheet } from '@/places/note';
import { forget } from '@/places/saved-card';

const MAP_HEIGHT = 282;
/** Hier fängt das Blatt an, das sich über die Karte schiebt. */
const SHEET_TOP = 228;

function Action({ icon, label, active = false, onPress }: { icon: IconName; label: string; active?: boolean; onPress: () => void }) {
  const color = active ? 'onPrimary' : 'onPrimarySoft';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1, gap: 6, minHeight: 68, borderRadius: 20, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1, backgroundColor: active ? colors.primary : colors.primarySoft,
      })}
    >
      <Icon name={icon} size={22} color={color} />
      <Text v="labelS" color={color}>{label}</Text>
    </Pressable>
  );
}

export default function RestaurantScreen() {
  const router = useRouter();
  const back = useBack();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = useDemo((state) => state.saved.find((saved) => saved.restaurantId === id));
  const visits = visitsTo(useGroup(), id);
  const restaurant = findRestaurant(id);
  const { name, street, area, city, hours, byHand, turn } = restaurant;
  const reviews = visits.flatMap((visit) => visit.reviews);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        {/* Ohne Adresse gibt es keine Karte. */}
        {!!street && (
          <Pressable accessibilityRole="link" accessibilityLabel={`Karte: ${street}`} onPress={() => leavesApp('die Karten-App')}>
            <StreetMap turn={turn} street={street.replace(/ \d+\w?$/, '')} style={{ height: MAP_HEIGHT }} />
          </Pressable>
        )}
        <Col gap={24} flex={1} style={{ marginTop: street ? SHEET_TOP - MAP_HEIGHT : insets.top + 52, paddingTop: 24, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 24), borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.bg }}>
          <Col gap={8}>
            <Name v="display" room={(screen) => screen - 32} accessibilityRole="header">{name}</Name>
            <Text color="muted">{[street, [area, city].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</Text>
            {!byHand && (
              <Row gap={6}>
                <Icon name="clock" size={18} />
                <Text>{hours}</Text>
              </Row>
            )}
          </Col>
          <Row gap={8}>
            {!byHand && <Action icon="phone" label="Anrufen" onPress={() => leavesApp('die Telefon-App')} />}
            {!byHand && <Action icon="web" label="Website" onPress={() => leavesApp('die Website')} />}
            {!!street && <Action icon="pin" label="Route" onPress={() => leavesApp('die Karten-App')} />}
            {entry ? (
              <Action active icon="check" label="Gemerkt" onPress={() => forget(restaurant)} />
            ) : (
              <Action
                icon="bookmark"
                label="Merken"
                onPress={() => {
                  haptic('light');
                  save(id);
                }}
              />
            )}
          </Row>
          {entry && (
            <Card label="Deine Notiz bearbeiten" onPress={() => openOverlay(<NoteSheet restaurantId={id} />)} style={{ paddingLeft: 20 }}>
              <Row gap={12}>
                <Col gap={6} flex={1}>
                  <Text v="over" color="muted">Deine Notiz</Text>
                  {entry.note ? <Text v="voice">„{entry.note}“</Text> : <Text color="muted">Noch leer. Was willst du dir merken?</Text>}
                </Col>
                <Tile icon="edit" size={36} round />
              </Row>
            </Card>
          )}
          {visits.length > 0 ? (
            <>
              <Card big pad={20}>
                <BigScore label="Note der Gruppe" value={average(visits.map((visit) => visit.score))} color="accent" muted="muted">
                  <Text v="bodyS" color="muted" style={{ textAlign: 'right' }}>{plural(visits.length, 'Besuch', 'Besuche')}{'\n'}{plural(reviews.length, 'Bewertung', 'Bewertungen')}</Text>
                </BigScore>
                <CategoryBars scores={averageScores(reviews)} />
              </Card>
              <Col gap={12}>
                <Text v="titleS" accessibilityRole="header">Eure Besuche</Text>
                {visits.map((visit) => (
                  <Card key={visit.id} gap={14} onPress={() => router.push(`/feast/${visit.id}`)}>
                    <Row gap={12}>
                      <Col gap={2} flex={1}>
                        <Text v="labelL">Festmahl {visit.no} · Runde {visit.round}</Text>
                        <Text v="bodyS" color="muted">{withoutWeekday(visit.fullDate)} · {byWhom(visit.by)}</Text>
                      </Col>
                      <Score value={visit.score} />
                    </Row>
                    <Text v="voice">„{visit.quote?.text ?? visit.reviews[0].comment}“</Text>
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
                  <Text v="titleS">Noch nie besucht</Text>
                  <Text color="muted">Note und Besuche stehen hier nach eurem ersten Festmahl.</Text>
                </Col>
              </Row>
            </Card>
          )}
          {byHand && <Text v="bodyS" color="muted">Von Hand angelegt, deshalb ohne Telefon, Website und Öffnungszeiten.</Text>}
        </Col>
      </ScrollView>
      <View style={{ position: 'absolute', left: 16, top: insets.top + 4 }}><RoundButton icon="back" look="surface" label="Zurück" onPress={back} /></View>
    </View>
  );
}
