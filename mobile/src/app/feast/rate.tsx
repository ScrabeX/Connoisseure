import { useRouter } from 'expo-router';

import { haptic } from '@/components/button';
import { showToast } from '@/components/overlay';
import { TallSheet } from '@/components/tall-sheet';
import { findRestaurant, ownPhotos, rateFeast, setDemo, setOwnPhotos, useDemo, useGroup } from '@/demo/store';
import { reveal } from '@/feast/reveal';
import { useDraft } from '@/rating/draft';
import { CategoryStars, CommentField, ScoreBox, SubmitRating } from '@/rating/fields';
import { PhotoPicker } from '@/rating/photo-picker';

export default function RateScreen() {
  const router = useRouter();
  const group = useGroup();
  const { rating, change, forget } = useDraft(`${group.id} ${group.drawn?.restaurantId}`);
  const offline = useDemo((state) => state.condition === 'offline');
  if (!group.drawn) return null;

  const send = () => {
    const finished = rateFeast(rating);
    forget();
    haptic('success');
    router.replace(reveal(finished));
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
      <PhotoPicker photos={ownPhotos(group.photos)} onChange={setOwnPhotos} />
      <ScoreBox scores={rating.scores} weights={group.rules.weights} />
      <CategoryStars scores={rating.scores} weights={group.rules.weights} onChange={(scores) => change({ ...rating, scores })} />
      <CommentField value={rating.comment} onChange={(comment) => change({ ...rating, comment })} />
    </TallSheet>
  );
}
