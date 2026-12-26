import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Card, Tile } from '@/components/card';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { Pott, type PottMood } from '@/components/pott';
import { Screen } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { totalScore } from '@/demo/data';
import { clock } from '@/demo/dates';
import { leavesApp } from '@/demo/only';
import { findRestaurant, useGroup, type Rating } from '@/demo/store';
import { broyhan } from '@/demo/stage';
import { formatScore } from '@/lib/format';
import { t } from '@/lib/i18n';
import { CategoryStars, CommentField, emptyRating, ScoreBox, SubmitRating } from '@/rating/fields';

/** Gäste bewerten ohne App. Deshalb sieht alles hier wie eine Webseite aus. */
function WebPage({ children, footer, logo = true }: { children: ReactNode; footer: ReactNode; logo?: boolean }) {
  const { colors } = useTheme();
  return (
    <Screen
      header={
        <View style={{ paddingTop: 4, paddingHorizontal: 12, paddingBottom: 8, borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
          <Row gap={6} justify="center" style={{ height: 36, borderRadius: 12, backgroundColor: colors.fill }}>
            <Icon name="lock" size={14} color="muted" />
            <Text v="bodyS">connoisseure.app</Text>
          </Row>
        </View>
      }
      gap={20}
      top={20}
      footer={footer}
    >
      {logo && (
        <Row gap={8}>
          <Tile icon="meal" tone="primaryFull" />
          <Text v="titleS">Connoisseure</Text>
        </Row>
      )}
      {children}
    </Screen>
  );
}

function News({ mood, title, text, big = false }: { mood: PottMood; title: string; text: string; big?: boolean }) {
  return (
    <Col flex={1} gap={16} align="center" justify="center">
      <Pott mood={mood} size={big ? 140 : 128} />
      <Text v={big ? 'display' : 'titleL'} center accessibilityRole="header">{title}</Text>
      <Text v="bodyL" color="muted" center>{text}</Text>
    </Col>
  );
}

const getApp = () => leavesApp(t('der App Store'));

export default function GuestScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { step, draft } = useLocalSearchParams<{ step: 'hello' | 'rate' | 'thanks' | 'expired' | 'used'; draft?: string }>();
  const group = useGroup();
  const [rating, setRating] = useState<Rating>(draft ? JSON.parse(draft) : emptyRating);
  const { by, restaurantId } = group.drawn ?? { ...broyhan, by: 'Lucas' };
  const restaurant = findRestaurant(restaurantId);
  const guest = group.guests[0] ?? 'Jana';
  const { weights } = group.rules;

  if (step === 'hello') {
    return (
      <WebPage footer={<Button variant="accent" icon="star" label={t('Jetzt bewerten')} onPress={() => router.replace('/guest/rate')} />}>
        <Row justify="center"><Pott mood="hungry" size={128} /></Row>
        <Col gap={8}>
          <Text v="display" accessibilityRole="header">{t('Hallo {guest}!', { guest })}</Text>
          <Text v="bodyL" color="muted">{t('{by} hat dich zum Festmahl der Gruppe „{name}“ mitgenommen. Wie war es im {name2}?', { by, name: group.name, name2: restaurant.name })}</Text>
        </Col>
        <Card>
          <Row gap={12}>
            <Tile icon="restaurant" tone="primary" size={40} />
            <Col gap={2} flex={1}>
              <Text v="labelL">{restaurant.name}</Text>
              <Text v="bodyS" color="muted">{t('Heute, {time} · {city}', { time: clock(group.date), city: restaurant.city })}</Text>
            </Col>
          </Row>
        </Card>
        <Text v="bodyS" color="muted">{t('Ohne Konto, ohne App. Deine Note zählt fürs Restaurant.')}</Text>
      </WebPage>
    );
  }

  if (step === 'rate') {
    return (
      <WebPage logo={false} footer={<SubmitRating rating={rating} label={t('Bewertung abgeben')} note={t('Danach kannst du sie nicht mehr ändern.')} onPress={() => router.setParams({ step: 'thanks' })} />}>
        <Col gap={4}>
          <Name v="titleL" room={(screen) => screen - 32} accessibilityRole="header">{t('{name} bewerten', { name: restaurant.name })}</Name>
          <Text v="bodyS" color="muted">{t('Als Gast von {by} · Festmahl {n}', { by, n: group.done.length + 1 })}</Text>
        </Col>
        <ScoreBox scores={rating.scores} weights={weights} />
        <CategoryStars scores={rating.scores} weights={weights} onChange={(scores) => setRating({ ...rating, scores })} />
        <CommentField value={rating.comment} onChange={(comment) => setRating({ ...rating, comment })} />
      </WebPage>
    );
  }

  if (step === 'thanks') {
    return (
      <WebPage
        footer={
          <>
            <Button label={t('Hol dir die App')} onPress={getApp} />
            <Button size={48} variant="text" label={t('Fenster schließen')} onPress={() => router.dismissTo('/')} />
          </>
        }
      >
        <News big mood="thrilled" title={t('Danke, {guest}!', { guest })} text={t('Deine {score} ist drin. Die Gruppe sieht sie, sobald sie selbst bewertet hat.', { score: formatScore(totalScore(rating.scores, weights)) })} />
        <Card gap={6}>
          <Text v="titleS">{t('Selbst eine Runde starten?')}</Text>
          <Text v="bodyS" color="muted">{t('Mit der App sammelt ihr Vorschläge in einem Topf, Pott lost aus, ihr esst und bewertet zusammen.')}</Text>
        </Card>
      </WebPage>
    );
  }

  return (
    <WebPage footer={<Button variant="soft" label={t('Hol dir die App')} onPress={getApp} />}>
      {step === 'expired'
        ? <News mood="sleeping" title={t('Der Link ist abgelaufen')} text={t('Gast-Links gelten bis zum Tag nach dem Festmahl, 12:00. Frag {by} nach einem neuen.', { by })} />
        : <News mood="skeptical" title={t('Schon bewertet')} text={t('Mit diesem Link wurde schon eine Bewertung abgegeben. Jeder Gast-Link geht nur einmal.')} />}
      <View style={{ height: insets.bottom }} />
    </WebPage>
  );
}
