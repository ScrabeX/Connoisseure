import { useRouter } from 'expo-router';
import { useWindowDimensions } from 'react-native';

import { Avatar } from '@/components/avatar';
import { haptic, RoundButton } from '@/components/button';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { Press } from '@/components/press';
import { Text } from '@/components/text';
import { MAX_WIDTH } from '@/components/theme';
import { called, ME, person } from '@/demo/data';
import { sampleText } from '@/demo/sample-text';
import { isSaved, save, useDemo, type Post } from '@/demo/store';
import { ScaledStory } from '@/feast/story-card';
import { t } from '@/lib/i18n';
import { forget } from '@/places/saved-card';

/** Beitrag im Feed: wer und wann, darunter genau die geteilte Karte. Im Profil eines Freundes fehlt der Kopf (`plain`). */
export function FeedPost({ post: { id, by, occasion, story, hidden }, plain = false }: { post: Post; plain?: boolean }) {
  const router = useRouter();
  const width = Math.min(useWindowDimensions().width, MAX_WIDTH) - 32;
  const { restaurant } = story;
  const saved = useDemo((state) => isSaved(state, restaurant.id));
  // Eigene Sonderfestmahle kann man noch ändern, deshalb führen sie zu ihren Details.
  const special = useDemo((state) => state.specials.some((other) => other.id === id));

  const toggle = () => {
    if (saved) return forget(restaurant);
    haptic('light');
    save(restaurant.id);
  };

  return (
    <Col gap={12}>
      {plain ? (
        <Text v="bodyS" color="muted">{sampleText(occasion)}</Text>
      ) : (
        <Row gap={12}>
          <Avatar person={person(by)} />
          <Col gap={2} flex={1}>
            <Text v="labelL">{called(by)}</Text>
            <Row gap={4}>
              {hidden && <Icon name="lock" size={12} color="muted" />}
              <Text v="caption" color="muted">{sampleText(occasion)}{hidden && t(' · nur für dich')}</Text>
            </Row>
          </Col>
          {by !== ME && <RoundButton icon="bookmark" color="primary" filled={saved} label={saved ? t('{name} von der Merkliste entfernen', { name: restaurant.name }) : t('{name} merken', { name: restaurant.name })} onPress={toggle} />}
        </Row>
      )}
      <Press
        accessibilityRole="button"
        accessibilityLabel={t('{name}, öffnen', { name: restaurant.name })}
        onPress={() => router.push(special ? `/special/${id}` : `/restaurant/${restaurant.id}`)}
      >
        <ScaledStory width={width} format="feed" {...story} />
      </Press>
    </Col>
  );
}
