import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Meal, Member } from '@/lib/api';
import { formatDate } from '@/lib/format';

import { Avatar } from './avatar';
import { ScoreBadge } from './score-badge';
import { colors } from './theme';

const MAX_AVATARS = 5;

type HistoryCardProps = {
  meal: Meal;
  score: number | null;
  ratingCount: number;
  photoCount: number;
  participants: Member[];
  /** null bei neutralen Fressungen. */
  creatorName: string | null;
};

export function HistoryCard({ meal, score, ratingCount, photoCount, participants, creatorName }: HistoryCardProps) {
  const counts = [
    `${ratingCount} ${ratingCount === 1 ? 'Bewertung' : 'Bewertungen'}`,
    photoCount ? `${photoCount} ${photoCount === 1 ? 'Foto' : 'Fotos'}` : null,
    creatorName ? `von ${creatorName}` : 'neutral',
  ].filter(Boolean);
  const hiddenParticipants = participants.length - MAX_AVATARS;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/meal/[id]', params: { id: meal.id } })}>
      <View style={styles.top}>
        <View style={styles.heading}>
          <Text style={styles.title}>{meal.restaurant_name}</Text>
          <Text style={styles.meta}>
            {formatDate(meal.completed_at ?? meal.created_at)} · {meal.place || 'Ort nicht angegeben'}
          </Text>
        </View>
        <ScoreBadge score={score} />
      </View>
      {meal.note ? <Text style={styles.note}>{meal.note}</Text> : null}
      <View style={styles.foot}>
        <View style={styles.avatars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {participants.slice(0, MAX_AVATARS).map((member) => (
            <View key={member.id} style={styles.stacked}>
              <Avatar member={member} size={26} />
            </View>
          ))}
          {hiddenParticipants > 0 ? <Text style={styles.more}>+{hiddenParticipants}</Text> : null}
        </View>
        <Text style={styles.meta}>{counts.join(' · ')}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 24, padding: 18, gap: 10, borderWidth: 1, borderColor: colors.line },
  pressed: { opacity: 0.85 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  heading: { flex: 1, gap: 2 },
  title: { fontSize: 20, fontWeight: '800', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted },
  note: { fontSize: 15, fontStyle: 'italic', color: colors.ink },
  foot: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  avatars: { flexDirection: 'row', alignItems: 'center', paddingLeft: 6 },
  stacked: { marginLeft: -6 },
  more: { marginLeft: 4, fontSize: 12, fontWeight: '700', color: colors.muted },
});
