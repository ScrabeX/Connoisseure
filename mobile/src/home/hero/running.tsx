import { useRouter } from 'expo-router';
import { Image, View } from 'react-native';

import { Avatar, AvatarStack } from '@/components/avatar';
import { Button } from '@/components/button';
import { Tile } from '@/components/card';
import { Col, Row } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { BigScore, CategoryBars, OwnScore } from '@/components/score-board';
import { Swap } from '@/components/swap';
import { Bold, Name, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { byWhom, ME, people, person, totalScore, whoIsMissing } from '@/demo/data';
import { averageScores } from '@/demo/history';
import { addPhoto, average, currentReviews, findRestaurant, isAdmin, MAX_PHOTOS, nextPhoto, ownPhotos, type Group } from '@/demo/store';
import { formatScore } from '@/lib/format';
import { FinishDialog } from '@/sheets/finish-dialog';
import { ContactBack } from './back';
import { HeroCard } from './card';
import { PlateRound } from './plate-round';

/** Das Festmahl läuft: Wer hat bewertet, und wie steht es? Es endet, sobald alle bewertet haben. */
export function Running({ group }: { group: Group }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { drawn, attending, rated, myRating, rules: { weights } } = group;
  if (!drawn) return null;
  const mine = drawn.by === ME;
  const restaurant = findRestaurant(drawn.restaurantId);
  const there = attending.includes(ME);
  const own = ownPhotos(group.photos);
  // Erst das Foto vom eigenen Teller, dann geht es ans Bewerten.
  const plateMissing = there && !myRating && own.length === 0;
  const shoot = () => addPhoto(nextPhoto(own));
  const missing = attending.filter((name) => !rated.includes(name));
  const reviews = currentReviews(group);
  const stand = average(reviews.map((review) => totalScore(review.scores, weights)));
  const quote = reviews.find((review) => review.by !== ME);

  const box = { gap: 14, padding: 16, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.06)' } as const;
  const closable = (mine || isAdmin(group)) && rated.length > 0 && (!there || !!myRating);
  const pill = !there ? 'Läuft' : myRating ? `Läuft · ${rated.length} von ${attending.length} bewertet` : 'Läuft · Bewertung offen';

  return (
    <HeroCard look="dark" live pill={pill} back={<ContactBack group={group} />}>
      <Col gap={4}>
        <Name v="display" room={(screen) => screen - 80} color="onDark" accessibilityRole="header">{restaurant.name}</Name>
        <Text v="bodyS" color="onDarkMuted">Heute · {mine ? 'du hast organisiert' : `organisiert ${byWhom(drawn.by)}`}</Text>
      </Col>

      {myRating ? (
        <>
          <BigScore label="Zwischenstand" value={stand}><OwnScore value={totalScore(myRating.scores, weights)} /></BigScore>
          <CategoryBars scores={averageScores(reviews)} weights={weights} onDark />
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {reviews.map((review) => (
              <Row
                key={review.by}
                gap={6}
                accessible
                accessibilityLabel={`${review.by}: ${formatScore(totalScore(review.scores, weights))} von 5`}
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
              <Text v="voice" color="onDark">„{quote.comment}“</Text>
              <Row gap={8}>
                <Avatar person={person(quote.by)} size={20} />
                <Text v="bodyS" color="onDarkMuted">{quote.by} · Essen {quote.scores[0].toLocaleString('de-DE')} Sterne</Text>
              </Row>
            </View>
          )}
        </>
      ) : (
        <Swap id={String(plateMissing)} style={box}>
          {plateMissing ? <PlateRound names={attending} photos={group.photos} /> : (
            <>
              <Row gap={16}>
                <View style={{ width: 110, height: 80, alignItems: 'center', justifyContent: 'center' }}>
                  <Image source={require('@/assets/demo/hidden-score.png')} style={{ position: 'absolute', width: 130, height: 100 }} />
                  <Tile icon="lock" tone="accentFull" size={40} round />
                </View>
                <Col gap={4} flex={1}>
                  <Text v="voice" color="onDark">{there ? 'Erst bewerten, dann gucken.' : 'Du warst nicht dabei.'}</Text>
                  <Text v="bodyS" color="onDarkMuted">
                    {there ? 'Die Noten der anderen bleiben verdeckt, bis du selbst bewertet hast.' : 'Noten und Kommentare siehst du, sobald das Festmahl abgeschlossen ist.'}
                  </Text>
                </Col>
              </Row>
              <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.10)' }} />
              <Row gap={12}>
                <AvatarStack people={people(attending.filter((name) => rated.includes(name)))} missing={people(missing)} size={28} onDark />
                <Text v="bodyS" color="onDark" style={{ flex: 1 }}><Bold>{rated.length} von {attending.length}</Bold> {rated.length === 1 ? 'hat' : 'haben'} bewertet</Text>
              </Row>
            </>
          )}
        </Swap>
      )}

      <Col gap={8}>
        {plateMissing && <Button variant="accent" icon="camera" label="Teller fotografieren" onPress={shoot} />}
        {there && !myRating && <Button variant={plateMissing ? 'outlineDark' : 'accent'} icon="star" label="Jetzt bewerten" onPress={() => router.push('/feast/rate')} />}
        {myRating && (reviews.length > 1
          ? <Button variant="accent" icon="eye" label="Alle Bewertungen ansehen" onPress={() => router.push('/feast/current')} />
          : <Button variant="accent" icon="share" label="Deine Bewertung teilen" onPress={() => router.push('/feast/share')} />)}
        {there && !plateMissing && own.length < MAX_PHOTOS && <Button variant="outlineDark" icon="camera" label={own.length > 0 ? 'Noch ein Foto' : 'Foto hochladen'} onPress={shoot} />}
        {closable && (
          <>
            <Button variant="outlineDark" icon="check" label="Festmahl abschließen" onPress={() => openOverlay(<FinishDialog missing={missing} />)} />
            <Text v="bodyS" color="onDarkMuted" center style={{ marginTop: 4 }}>Haben alle bewertet, deckt Pott von selbst auf.</Text>
          </>
        )}
      </Col>
    </HeroCard>
  );
}
