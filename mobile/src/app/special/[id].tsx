import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Photo } from '@/components/photo';
import { Text } from '@/components/text';
import { totalScore, whereIs } from '@/demo/data';
import { fullDay } from '@/demo/dates';
import { findRestaurant, useDemo } from '@/demo/store';
import { DetailScreen } from '@/feast/detail-screen';
import { DeleteSpecialDialog } from '@/friends/delete-special';
import { t } from '@/lib/i18n';

/** Eigenes Sonderfestmahl zum Nachlesen, Ändern und Teilen. */
export default function SpecialScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const special = useDemo((state) => state.specials.find((other) => other.id === id));
  if (!special) return null;
  const { rating, date, forFriends } = special;
  const restaurant = findRestaurant(special.restaurantId);

  return (
    <DetailScreen
      over={t('Sonderfestmahl')}
      restaurant={restaurant}
      line={`${fullDay(date)} · ${whereIs(restaurant).join(', ')}`}
      scoreLabel={t('Deine Note')}
      score={totalScore(rating.scores)}
      scores={rating.scores}
      beside={
        <Row gap={6} style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.10)' }}>
          <Icon name={forFriends ? 'eye' : 'lock'} size={16} color="onDark" />
          <Text v="labelS" color="onDark">{forFriends ? t('Für Freunde') : t('Nur für dich')}</Text>
        </Row>
      }
      onShare={() => router.push(`/feast/share?feast=${id}`)}
    >
      <Card pad={20}><Text v="voiceL">{t('„{text}“', { text: rating.comment })}</Text></Card>
      {rating.photos.length > 0 && (
        <Col gap={12}>
          <Text v="titleS" accessibilityRole="header">{rating.photos.length === 1 ? t('Foto') : t('Fotos')}</Text>
          <ScrollView horizontal={rating.photos.length > 1} scrollEnabled={rating.photos.length > 1} showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {rating.photos.map((photo, i) => (
              <View key={i} style={{ width: rating.photos.length > 1 ? 280 : '100%', height: 240, borderRadius: 20, overflow: 'hidden' }}><Photo index={photo} /></View>
            ))}
          </ScrollView>
        </Col>
      )}
      <List>
        <ListRow icon="edit" title={t('Bearbeiten')} onPress={() => router.push(`/special/rate?id=${id}`)} />
        <ListRow icon="trash" danger title={t('Löschen')} onPress={() => openOverlay(<DeleteSpecialDialog id={id} />)} />
      </List>
    </DetailScreen>
  );
}
