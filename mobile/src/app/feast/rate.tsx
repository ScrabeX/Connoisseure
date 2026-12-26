import { useRouter } from 'expo-router';

import { haptic } from '@/components/button';
import { showToast } from '@/components/overlay';
import { TallSheet } from '@/components/tall-sheet';
import { findRestaurant, rateFeast, setDemo, useDemo, useGroup } from '@/demo/store';
import { reveal } from '@/feast/reveal';
import { t } from '@/lib/i18n';
import { useDraft } from '@/rating/draft';
import { CategoryStars, CommentField, PhotoPicker, ScoreBox, SubmitRating } from '@/rating/fields';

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
    showToast(t('Nicht gesendet – kein Netz. Deine Bewertung bleibt hier.'), {
      icon: 'offline',
      bottom: 110,
      action: {
        label: t('Nochmal'),
        onPress: () => {
          setDemo({ condition: 'ok' });
          send();
        },
      },
    });
  };

  return (
    <TallSheet
      title={t('{name} bewerten', { name: findRestaurant(group.drawn.restaurantId).name })}
      subtitle={t('Festmahl {n} · heute', { n: group.done.length + 1 })}
      footer={() => <SubmitRating rating={rating} label={t('Bewertung abgeben')} note={t('Danach kannst du sie nicht mehr ändern.')} onPress={submit} />}
    >
      <ScoreBox scores={rating.scores} weights={group.rules.weights} />
      <CategoryStars scores={rating.scores} weights={group.rules.weights} onChange={(scores) => change({ ...rating, scores })} />
      <CommentField value={rating.comment} onChange={(comment) => change({ ...rating, comment })} />
      <PhotoPicker photos={rating.photos} onChange={(photos) => change({ ...rating, photos })} note={t('freiwillig, bis 6')} />
    </TallSheet>
  );
}
