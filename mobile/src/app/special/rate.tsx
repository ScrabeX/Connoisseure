import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { haptic } from '@/components/button';
import { showToast } from '@/components/overlay';
import { TallSheet } from '@/components/tall-sheet';
import { useWhen } from '@/components/when';
import { whereIs } from '@/demo/data';
import { daysUntil } from '@/demo/dates';
import { findRestaurant, saveSpecial, useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';
import { useDraft } from '@/rating/draft';
import { CategoryStars, CommentField, PhotoPicker, ScoreBox, SubmitRating } from '@/rating/fields';

/** Sonderfestmahl bewerten oder, mit `id`, ein gesichertes bearbeiten. */
export default function RateSpecialScreen() {
  const router = useRouter();
  const { id, restaurant: picked = '' } = useLocalSearchParams<{ id?: string; restaurant?: string }>();
  const specials = useDemo((state) => state.specials);
  const old = specials.find((special) => special.id === id);
  const [facts, setFacts] = useState(() => old ?? { id: `special-${Date.now()}`, restaurantId: picked, date: new Date(), forFriends: false });
  const { rating, change, forget } = useDraft(id ?? picked, old?.rating);
  const when = useWhen([{ label: t('Wann'), kind: 'day', value: facts.date, days: daysUntil(new Date()), onChange: (date) => setFacts({ ...facts, date }) }]);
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
    // Liegt auf dem unteren Ende der Karte, damit Kreise und Knöpfe frei bleiben.
    showToast(t('Sonderfestmahl gesichert.'), { bottom: 222 });
  };

  return (
    <TallSheet
      title={t(old ? '{name} bearbeiten' : '{name} bewerten', { name: restaurant.name })}
      subtitle={t('Sonderfestmahl · {v}', { v: whereIs(restaurant)[0] })}
      footer={(close) =>
        old ? (
          <SubmitRating
            rating={rating}
            icon="check"
            variant="primary"
            label={t('Änderungen sichern')}
            onPress={() => {
              save();
              close();
              showToast(t('Änderungen gesichert.'), { bottom: 16 });
            }}
          />
        ) : (
          <SubmitRating rating={rating} label={t('Sonderfestmahl speichern')} onPress={saveNew} />
        )
      }
    >
      <ScoreBox scores={rating.scores} />
      {when.fields}
      {when.wheel}
      <CategoryStars scores={rating.scores} onChange={(scores) => change({ ...rating, scores })} />
      <CommentField value={rating.comment} onChange={(comment) => change({ ...rating, comment })} />
      <PhotoPicker photos={rating.photos} onChange={(photos) => change({ ...rating, photos })} />
    </TallSheet>
  );
}
