import { useRouter } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { haptic } from '@/components/button';
import { showToast } from '@/components/overlay';
import { TallSheet } from '@/components/tall-sheet';
import { findRestaurant, rateFeast, setDemo, useDemo, useGroup } from '@/demo/store';
import { useDraft } from '@/rating/draft';
import { CategoryStars, CommentField, PhotoPicker, ScoreBox, SubmitRating } from '@/rating/fields';

export default function RateScreen() {
  const router = useRouter();
  const still = useReducedMotion();
  const group = useGroup();
  const { rating, change, forget } = useDraft(`${group.id} ${group.drawn?.restaurantId}`);
  const offline = useDemo((state) => state.condition === 'offline');
  if (!group.drawn) return null;

  const send = () => {
    rateFeast(rating);
    forget();
    haptic('success');
    if (still) router.dismissTo('/');
    else router.replace('/feast/reveal');
  };
  const submit = () => {
    if (!offline) return send();
    showToast('Nicht gesendet – kein Netz. Deine Bewertung bleibt hier.', {
      icon: 'offline',
      bottom: 110,
      action: {
        label: 'Nochmal',
        onPress: () => {
          setDemo({ condition: 'ok' });
          send();
        },
      },
    });
  };

  return (
    <TallSheet
      title={`${findRestaurant(group.drawn.restaurantId).name} bewerten`}
      subtitle={`Festmahl ${group.done.length + 1} · heute`}
      footer={() => <SubmitRating rating={rating} label="Bewertung abgeben" note="Danach kannst du sie nicht mehr ändern." onPress={submit} />}
    >
      <ScoreBox scores={rating.scores} weights={group.rules.weights} />
      <CategoryStars scores={rating.scores} weights={group.rules.weights} onChange={(scores) => change({ ...rating, scores })} />
      <CommentField value={rating.comment} onChange={(comment) => change({ ...rating, comment })} />
      <PhotoPicker photos={rating.photos} onChange={(photos) => change({ ...rating, photos })} note="freiwillig, bis 6" />
    </TallSheet>
  );
}
