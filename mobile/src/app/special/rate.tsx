import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { haptic } from '@/components/button';
import { Segments } from '@/components/field';
import { Col } from '@/components/layout';
import { showToast } from '@/components/overlay';
import { useBack } from '@/components/screen';
import { TallSheet } from '@/components/tall-sheet';
import { Text } from '@/components/text';
import { useWhen } from '@/components/when';
import { whereIs } from '@/demo/data';
import { daysUntil } from '@/demo/dates';
import { findRestaurant, saveSpecial, useDemo, type SpecialFeast } from '@/demo/store';
import { CategoryStars, CommentField, emptyRating, PhotoPicker, ScoreBox, SubmitRating } from '@/rating/fields';

/** Sonderfestmahl bewerten oder, mit `id`, ein gesichertes bearbeiten. */
export default function RateSpecialScreen() {
  const router = useRouter();
  const back = useBack();
  const { id, restaurant: picked = '', draft } = useLocalSearchParams<{ id?: string; restaurant?: string; draft?: string }>();
  const specials = useDemo((state) => state.specials);
  const old = specials.find((special) => special.id === id);
  const [special, setSpecial] = useState<SpecialFeast>(
    old ?? { id: `special-${specials.length + 1}`, restaurantId: picked, date: new Date(), forFriends: true, rating: draft ? JSON.parse(draft) : emptyRating },
  );
  const { rating } = special;
  const change = (patch: Partial<SpecialFeast>) => setSpecial({ ...special, ...patch });
  const when = useWhen([{ label: 'Wann', kind: 'day', value: special.date, days: daysUntil(new Date()), onChange: (date) => change({ date }) }]);
  const restaurant = findRestaurant(special.restaurantId);

  const submit = () => {
    haptic('success');
    saveSpecial(special);
    if (old) {
      back();
      showToast('Änderungen gesichert.', { bottom: 16 });
      return;
    }
    router.dismissTo('/friends');
    router.push(`/special/${special.id}`);
    showToast(special.forFriends ? 'Gesichert. Deine Freunde sehen es im Feed.' : 'Gesichert. Das siehst nur du.', { bottom: 16 });
  };

  return (
    <TallSheet
      title={`${restaurant.name} ${old ? 'bearbeiten' : 'bewerten'}`}
      subtitle={`Sonderfestmahl · ${whereIs(restaurant)[0]}`}
      footer={
        old ? <SubmitRating rating={rating} icon="check" variant="primary" label="Änderungen sichern" onPress={submit} /> : <SubmitRating rating={rating} label="Sonderfestmahl speichern" onPress={submit} />
      }
    >
      <ScoreBox scores={rating.scores} />
      {when.fields}
      {when.wheel}
      <CategoryStars scores={rating.scores} onChange={(scores) => change({ rating: { ...rating, scores } })} />
      <CommentField value={rating.comment} onChange={(comment) => change({ rating: { ...rating, comment } })} />
      <PhotoPicker photos={rating.photos} onChange={(photos) => change({ rating: { ...rating, photos } })} />
      <Col gap={8}>
        <Text v="over" color="muted">Wer sieht das?</Text>
        <Segments
          small
          options={[{ value: 'friends', label: 'Meine Freunde' }, { value: 'me', label: 'Nur ich' }]}
          value={special.forFriends ? 'friends' : 'me'}
          onChange={(value) => change({ forFriends: value === 'friends' })}
        />
      </Col>
    </TallSheet>
  );
}
