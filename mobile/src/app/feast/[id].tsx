import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { Avatar, AvatarStack } from '@/components/avatar';
import { Tile } from '@/components/card';
import { Col, Row } from '@/components/layout';
import { Photo } from '@/components/photo';
import { OwnScore } from '@/components/score-board';
import { Score, Stars } from '@/components/stars';
import { Text } from '@/components/text';
import { colors, shadows } from '@/components/theme';
import { categories, ME, people, person, totalScore, type Review, type Scores } from '@/demo/data';
import { averageScores, feastDetails } from '@/demo/history';
import { findRestaurant, useGroup } from '@/demo/store';
import { DetailScreen } from '@/feast/detail-screen';
import { formatScore } from '@/lib/format';

function ReviewRow({ review: { by, guest, scores, comment }, weights }: { review: Review; weights?: Scores }) {
  return (
    <Col gap={14} style={{ paddingVertical: 16 }}>
      <Row gap={12}>
        {guest ? <Tile icon="person" tone="quiet" size={40} round /> : <Avatar person={person(by)} />}
        <Text v="labelL" style={{ flex: 1 }}>{by}{guest ? ' · Gast' : by === ME && ' (du)'}</Text>
        <Score value={totalScore(scores, weights)} />
      </Row>
      <Row gap={12} style={{ flexWrap: 'wrap' }}>
        {categories.map((name, i) => (
          <Col key={name} gap={4} accessible accessibilityLabel={`${name}: ${formatScore(scores[i])} von 5 Sternen`} style={{ width: '47%' }}>
            <Text v="caption" color="muted">{name}</Text>
            <Row gap={8}>
              <Stars value={scores[i]} />
              <Text v="labelS" style={{ fontVariant: ['tabular-nums'] }}>{formatScore(scores[i])}</Text>
            </Row>
          </Col>
        ))}
      </Row>
      <View style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.sunken }}><Text v="voiceS">„{comment}“</Text></View>
    </Col>
  );
}

export default function FeastScreen() {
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

  return (
    <DetailScreen
      over={`Festmahl ${no} · Runde ${round}`}
      restaurant={restaurant}
      line={`${fullDate} · ${[restaurant.area, restaurant.city].filter(Boolean).join(', ')}`}
      scoreLabel={id === 'current' ? 'Zwischenstand' : 'Gruppennote'}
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
        <Text v="bodyS" color="muted">{members.length} von {id === 'current' ? group.attending.length : group.members.length + group.former} haben bewertet</Text>
      </Col>
      {photos.length > 0 && (
        <Col gap={12}>
          <Row justify="space-between">
            <Text v="titleS" accessibilityRole="header">Fotos</Text>
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.push(`/feast/photos?feast=${id}`)}><Text v="labelS" color="link">Alle {photos.length}</Text></Pressable>
          </Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {photos.map((item, i) => (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Foto ${i + 1} von ${photos.length}, von ${item.by.name}`} onPress={() => router.push(`/feast/photos?feast=${id}&start=${i}`)} style={{ width: 112, height: 112 }}>
                <Photo index={item.photo} style={{ borderRadius: 16 }} />
                <View style={{ position: 'absolute', left: 6, top: 6, borderRadius: 14, borderWidth: 2, borderColor: colors.surface }}><Avatar person={item.by} size={24} /></View>
              </Pressable>
            ))}
          </ScrollView>
        </Col>
      )}
      <Col gap={12}>
        <Text v="titleS" accessibilityRole="header">Bewertungen</Text>
        <View style={{ paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.surface, boxShadow: shadows.card }}>
          {reviews.map((review, i) => (
            <View key={i} style={i > 0 && { borderTopWidth: 1, borderColor: colors.line }}><ReviewRow review={review} weights={weights} /></View>
          ))}
        </View>
      </Col>
    </DetailScreen>
  );
}
