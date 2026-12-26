import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { LayoutAnimationConfig } from 'react-native-reanimated';

import { Avatar, AvatarStack } from '@/components/avatar';
import { Tile } from '@/components/card';
import { Col, Row } from '@/components/layout';
import { AddPhoto, Photo } from '@/components/photo';
import { OwnScore } from '@/components/score-board';
import { Score, Stars } from '@/components/stars';
import { Slot } from '@/components/swap';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { categories, howManyRated, ME, nameOf, people, person, type Review, type Scores, totalScore } from '@/demo/data';
import { averageScores, feastDetails } from '@/demo/history';
import { sampleText } from '@/demo/sample-text';
import { addPhoto, countOwn, findRestaurant, MAX_PHOTOS, useGroup } from '@/demo/store';
import { DetailScreen } from '@/feast/detail-screen';
import { formatScore } from '@/lib/format';
import { t } from '@/lib/i18n';

const tile = { width: 112, height: 112, borderRadius: 16 };

function ReviewRow({ review: { by, guest, scores, comment }, weights }: { review: Review; weights?: Scores }) {
  const { colors } = useTheme();
  return (
    <Col gap={14} style={{ paddingVertical: 16 }}>
      <Row gap={12}>
        {guest ? <Tile icon="person" tone="quiet" size={40} round /> : <Avatar person={person(by)} />}
        <Text v="labelL" style={{ flex: 1 }}>{nameOf(by)}{guest ? t(' · Gast') : by === ME && t(' (du)')}</Text>
        <Score value={totalScore(scores, weights)} />
      </Row>
      <Row gap={12} style={{ flexWrap: 'wrap' }}>
        {categories.map((name, i) => (
          <Col key={name} gap={4} accessible accessibilityLabel={t('{name}: {score} von 5 Sternen', { name: t(name), score: formatScore(scores[i]) })} style={{ width: '47%' }}>
            <Text v="caption" color="muted">{t(name)}</Text>
            <Row gap={8}>
              <Stars value={scores[i]} />
              <Text v="labelS" style={{ fontVariant: ['tabular-nums'] }}>{formatScore(scores[i])}</Text>
            </Row>
          </Col>
        ))}
      </Row>
      <View style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.sunken }}><Text v="voiceS">{t('„{text}“', { text: comment })}</Text></View>
    </Col>
  );
}

export default function FeastScreen() {
  const { colors, shadows } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup();
  const feast = feastDetails(group, id);
  if (!feast) return null;
  const { reviews, weights, photos, no, round, fullDate, score } = feast;
  const restaurant = findRestaurant(feast.restaurantId);
  const mine = reviews.find((review) => review.by === ME);
  const guests = reviews.filter((review) => review.guest).length;
  const members = reviews.filter((review) => !review.guest).map((review) => review.by);
  const own = countOwn(photos);
  const canAdd = feast.there && own < MAX_PHOTOS;

  return (
    <DetailScreen
      over={t('Festmahl {no} · Runde {round}', { no, round })}
      restaurant={restaurant}
      line={`${sampleText(fullDate)} · ${[restaurant.area, restaurant.city].filter(Boolean).join(', ')}`}
      scoreLabel={id === 'current' ? t('Zwischenstand') : t('Gruppennote')}
      score={score}
      scores={averageScores(reviews)}
      weights={weights}
      beside={mine && <OwnScore value={totalScore(mine.scores, weights)} />}
      onShare={mine && (() => router.push(`/feast/share?feast=${id}`))}
    >
      <Col gap={6}>
        <Row>
          <AvatarStack people={people(members)} />
          {Array.from({ length: guests }, (_, i) => (
            <View key={i} style={{ marginLeft: -12, borderWidth: 2, borderColor: colors.bg, borderRadius: 18, backgroundColor: colors.bg }}><Tile icon="person" tone="quiet" round /></View>
          ))}
        </Row>
        <Text v="bodyS" color="muted">{howManyRated(members.length, feast.attending?.length ?? group.members.length + group.former)}</Text>
      </Col>
      {(photos.length > 0 || canAdd) && (
        <Col gap={12}>
          <Row justify="space-between">
            <Text v="titleS" accessibilityRole="header">{t('Fotos')}</Text>
            {photos.length > 0 && <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.push(`/feast/photos?feast=${id}`)}><Text v="labelS" color="link">{t('Alle {count}', { count: photos.length })}</Text></Pressable>}
          </Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {canAdd && <AddPhoto count={own} label={t('Foto dazu')} style={tile} onPress={() => addPhoto(id)} />}
            <LayoutAnimationConfig skipEntering>
              {photos.map((item, i) => (
                <Slot key={photos.length - i}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Foto {n} von {count}, von {name}', { n: i + 1, count: photos.length, name: nameOf(item.by.name) })} onPress={() => router.push(`/feast/photos?feast=${id}&start=${i}`)} style={tile}>
                    <Photo index={item.photo} style={{ borderRadius: tile.borderRadius }} />
                    <View style={{ position: 'absolute', left: 6, top: 6, borderRadius: 14, borderWidth: 2, borderColor: colors.surface }}><Avatar person={item.by} size={24} /></View>
                  </Pressable>
                </Slot>
              ))}
            </LayoutAnimationConfig>
          </ScrollView>
        </Col>
      )}
      <Col gap={12}>
        <Text v="titleS" accessibilityRole="header">{t('Bewertungen')}</Text>
        <View style={{ paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.surface, boxShadow: shadows.card }}>
          {reviews.map((review, i) => (
            <View key={i} style={i > 0 && { borderTopWidth: 1, borderColor: colors.line }}><ReviewRow review={review} weights={weights} /></View>
          ))}
        </View>
      </Col>
    </DetailScreen>
  );
}
