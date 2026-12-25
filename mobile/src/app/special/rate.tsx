import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { haptic } from '@/components/button';
import { Segments } from '@/components/field';
import { Col } from '@/components/layout';
import { showToast } from '@/components/overlay';
import { TallSheet } from '@/components/tall-sheet';
import { Text } from '@/components/text';
import { useWhen } from '@/components/when';
import { whereIs } from '@/demo/data';
import { daysUntil } from '@/demo/dates';
import { findRestaurant, saveSpecial, useDemo } from '@/demo/store';
import { useDraft } from '@/rating/draft';
import { CategoryStars, CommentField, PhotoPicker, ScoreBox, SubmitRating } from '@/rating/fields';

/** Sonderfestmahl bewerten oder, mit `id`, ein gesichertes bearbeiten. */
export default function RateSpecialScreen() {
  const router = useRouter();
  const { id, restaurant: picked = '' } = useLocalSearchParams<{ id?: string; restaurant?: string }>();
  const specials = useDemo((state) => state.specials);
  const old = specials.find((special) => special.id === id);
  const [facts, setFacts] = useState(() => old ?? { id: `special-${Date.now()}`, restaurantId: picked, date: new Date(), forFriends: true });
  const { rating, change, forget } = useDraft(id ?? picked, old?.rating);
  const when = useWhen([{ label: 'Wann', kind: 'day', value: facts.date, days: daysUntil(new Date()), onChange: (date) => setFacts({ ...facts, date }) }]);
  const restaurant = findRestaurant(facts.restaurantId);

  const save = () => {
    haptic('success');
    saveSpecial({ ...facts, rating });
    forget();
  };
  /** Erst teilen. Dahinter wartet schon die Seite des Festmahls. */
  const saveNew = () => {
    save();
    router.dismissTo('/friends');
    router.push(`/special/${facts.id}`);
    router.push(`/feast/share?feast=${facts.id}`);
    showToast('Sonderfestmahl gesichert.', { bottom: 200 });
  };

  return (
    <TallSheet
      title={`${restaurant.name} ${old ? 'bearbeiten' : 'bewerten'}`}
      subtitle={`Sonderfestmahl · ${whereIs(restaurant)[0]}`}
      footer={(close) =>
        old ? (
          <SubmitRating
            rating={rating}
            icon="check"
            variant="primary"
            label="Änderungen sichern"
            onPress={() => {
              save();
              close();
              showToast('Änderungen gesichert.', { bottom: 16 });
            }}
          />
        ) : (
          <SubmitRating rating={rating} label="Sonderfestmahl speichern" onPress={saveNew} />
        )
      }
    >
      <ScoreBox scores={rating.scores} />
      {when.fields}
      {when.wheel}
      <CategoryStars scores={rating.scores} onChange={(scores) => change({ ...rating, scores })} />
      <CommentField value={rating.comment} onChange={(comment) => change({ ...rating, comment })} />
      <PhotoPicker photos={rating.photos} onChange={(photos) => change({ ...rating, photos })} />
      <Col gap={8}>
        <Text v="over" color="muted">Wer sieht das?</Text>
        <Segments
          small
          options={[{ value: 'friends', label: 'Meine Freunde' }, { value: 'me', label: 'Nur ich' }]}
          value={facts.forFriends ? 'friends' : 'me'}
          onChange={(value) => setFacts({ ...facts, forFriends: value === 'friends' })}
        />
      </Col>
    </TallSheet>
  );
}
