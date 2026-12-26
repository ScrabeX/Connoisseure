import { useRouter } from 'expo-router';
import { Image, View } from 'react-native';

import { Avatar, AvatarStack } from '@/components/avatar';
import { Button } from '@/components/button';
import { Tile } from '@/components/card';
import { Col, Row } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { BigScore, CategoryBars, OwnScore } from '@/components/score-board';
import { Bold, Name, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { byWhom, ME, people, person, totalScore, whoIsMissing } from '@/demo/data';
import { averageScores } from '@/demo/history';
import { addPhoto, average, countOwn, currentReviews, findRestaurant, isAdmin, MAX_PHOTOS, type Group } from '@/demo/store';
import { formatScore } from '@/lib/format';
import { locale, t } from '@/lib/i18n';
import { FinishDialog } from '@/sheets/finish-dialog';
import { ContactBack } from './back';
import { HeroCard } from './card';

/** Das Festmahl läuft: Wer hat bewertet, und wie steht es? Es endet, sobald alle bewertet haben. */
export function Running({ group }: { group: Group }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { drawn, attending, rated, myRating, rules: { weights } } = group;
  if (!drawn) return null;
  const mine = drawn.by === ME;
  const restaurant = findRestaurant(drawn.restaurantId);
  const there = attending.includes(ME);
  const missing = attending.filter((name) => !rated.includes(name));
  const reviews = currentReviews(group);
  const stand = average(reviews.map((review) => totalScore(review.scores, weights)));
  const quote = reviews.find((review) => review.by !== ME);

  const box = { gap: 14, padding: 16, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.06)' } as const;
  const closable = (mine || isAdmin(group)) && rated.length > 0 && (!there || !!myRating);
  const pill = !there ? t('Läuft') : myRating ? t('Läuft · {count} von {count2} bewertet', { count: rated.length, count2: attending.length }) : t('Läuft · Bewertung offen');

  return (
    <HeroCard look="dark" live pill={pill} back={<ContactBack group={group} />}>
      <Col gap={4}>
        <Name v="display" room={(screen) => screen - 80} color="onDark" accessibilityRole="header">{restaurant.name}</Name>
        <Text v="bodyS" color="onDarkMuted">{t('Heute · {x}', { x: mine ? t('du hast organisiert') : t('organisiert {by}', { by: byWhom(drawn.by) }) })}</Text>
      </Col>

      {myRating ? (
        <>
          <BigScore label={t('Zwischenstand')} value={stand}><OwnScore value={totalScore(myRating.scores, weights)} /></BigScore>
          <CategoryBars scores={averageScores(reviews)} weights={weights} onDark />
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {reviews.map((review) => (
              <Row
                key={review.by}
                gap={6}
                accessible
                accessibilityLabel={t('{by}: {score} von 5', { by: review.by, score: formatScore(totalScore(review.scores, weights)) })}
                style={{ height: 36, paddingLeft: 3, paddingRight: 12, borderRadius: 18, borderWidth: 1.5, borderColor: review.by === ME ? colors.accentOnDark : 'transparent', backgroundColor: colors.darkCard }}
              >
                <Avatar person={person(review.by)} size={28} />
                <Text v="numberM" color="onDark">{formatScore(totalScore(review.scores, weights))}</Text>
              </Row>
            ))}
            <Row style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.lineOnDark }}>
              <Text v="bodyS" color="onDark">{whoIsMissing(missing)}</Text>
            </Row>
          </Row>
          {quote && (
            <View style={{ ...box, gap: 8 }}>
              <Text v="voice" color="onDark">{t('„{text}“', { text: quote.comment })}</Text>
              <Row gap={8}>
                <Avatar person={person(quote.by)} size={20} />
                <Text v="bodyS" color="onDarkMuted">{t('{by} · Essen {n} Sterne', { by: quote.by, n: quote.scores[0].toLocaleString(locale()) })}</Text>
              </Row>
            </View>
          )}
        </>
      ) : (
        <View style={box}>
          <Row gap={16}>
            <View style={{ width: 110, height: 80, alignItems: 'center', justifyContent: 'center' }}>
              <Image source={require('@/assets/demo/hidden-score.png')} style={{ position: 'absolute', width: 130, height: 100 }} />
              <Tile icon="lock" tone="accentFull" size={40} round />
            </View>
            <Col gap={4} flex={1}>
              <Text v="voice" color="onDark">{there ? t('Erst bewerten, dann gucken.') : t('Du warst nicht dabei.')}</Text>
              <Text v="bodyS" color="onDarkMuted">
                {there ? t('Die Noten der anderen bleiben verdeckt, bis du selbst bewertet hast.') : t('Noten und Kommentare siehst du, sobald das Festmahl abgeschlossen ist.')}
              </Text>
            </Col>
          </Row>
          <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.10)' }} />
          <Row gap={12}>
            <AvatarStack people={people(attending.filter((name) => rated.includes(name)))} missing={people(missing)} size={28} onDark />
            <Text v="bodyS" color="onDark" style={{ flex: 1 }}><Bold>{t('{count} von {count2}', { count: rated.length, count2: attending.length })}</Bold>{rated.length === 1 ? t(' hat bewertet') : t(' haben bewertet')}</Text>
          </Row>
        </View>
      )}

      <Col gap={8}>
        {there && !myRating && <Button variant="accent" icon="star" label={t('Jetzt bewerten')} onPress={() => router.push('/feast/rate')} />}
        {myRating && (reviews.length > 1
          ? <Button variant="accent" icon="eye" label={t('Alle Bewertungen ansehen')} onPress={() => router.push('/feast/current')} />
          : <Button variant="accent" icon="share" label={t('Deine Bewertung teilen')} onPress={() => router.push('/feast/share')} />)}
        {there && countOwn(group.photos) < MAX_PHOTOS && <Button variant="outlineDark" icon="camera" label={t('Foto hochladen')} onPress={() => addPhoto()} />}
        {closable && (
          <>
            <Button variant="outlineDark" icon="check" label={t('Festmahl abschließen')} onPress={() => openOverlay(<FinishDialog missing={missing} />)} />
            <Text v="bodyS" color="onDarkMuted" center style={{ marginTop: 4 }}>{t('Haben alle bewertet, deckt Pott von selbst auf.')}</Text>
          </>
        )}
      </Col>
    </HeroCard>
  );
}
