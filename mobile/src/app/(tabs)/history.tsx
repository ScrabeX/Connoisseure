import { Link } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ActivityList } from '@/components/activity-list';
import { Button } from '@/components/button';
import { HistoryCard } from '@/components/history-card';
import { TabHeader } from '@/components/tab-header';
import { colors } from '@/components/theme';
import { useMealParticipants, useMeals, useMembers, useRatings } from '@/hooks/use-group-data';
import { activityEvents, completedMeals, isNeutralMeal, mealScore } from '@/lib/history';

const ACTIVITY_LIMIT = 6;

export default function HistoryScreen() {
  const meals = useMeals();
  const ratings = useRatings();
  const participants = useMealParticipants();
  const members = useMembers();
  const queries = [meals, ratings, participants, members];
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all(queries.map((query) => query.refetch()));
    setRefreshing(false);
  };

  if (!meals.data || !ratings.data || !participants.data || !members.data) {
    const error = queries.find((query) => query.error)?.error;
    return (
      <View style={styles.screen}>
        <TabHeader title="Historie" />
        {error ? (
          <>
            <Text style={styles.error} accessibilityRole="alert">
              {error.message}
            </Text>
            <Button title="Erneut versuchen" onPress={() => void refresh()} />
          </>
        ) : (
          <ActivityIndicator color={colors.sageDark} accessibilityLabel="Historie wird geladen" />
        )}
      </View>
    );
  }

  const membersById = new Map(members.data.map((member) => [member.id, member]));
  const ratingList = ratings.data;
  const participantList = participants.data;

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.content}
      data={completedMeals(meals.data)}
      keyExtractor={(meal) => meal.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.sageDark} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <TabHeader title="Historie" />
          <View style={styles.views}>
            <Text style={[styles.viewLink, styles.viewActive]}>Liste</Text>
            <Link href="/map" style={styles.viewLink}>
              Karte
            </Link>
            <Link href="/photos" style={styles.viewLink}>
              Fotos
            </Link>
          </View>
          <ActivityList events={activityEvents(meals.data, ratingList).slice(0, ACTIVITY_LIMIT)} membersById={membersById} />
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>
          Noch keine abgeschlossenen Fressungen. Sobald alle Teilnehmenden bewertet haben, erscheint die Fressung hier.
        </Text>
      }
      renderItem={({ item: meal }) => {
        const mealRatings = ratingList.filter((rating) => rating.meal_id === meal.id);
        return (
          <HistoryCard
            meal={meal}
            score={mealScore(meal, ratingList)}
            ratingCount={mealRatings.length}
            photoCount={mealRatings.filter((rating) => rating.photo_path).length}
            participants={participantList.filter((participant) => participant.meal_id === meal.id).flatMap((participant) => membersById.get(participant.member_id) ?? [])}
            creatorName={isNeutralMeal(meal) ? null : (membersById.get(meal.creator_member_id ?? '')?.display_name ?? 'Unbekanntes Mitglied')}
          />
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20, gap: 12, backgroundColor: colors.paper },
  list: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 12 },
  header: { gap: 12 },
  views: { flexDirection: 'row', gap: 8 },
  viewLink: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, overflow: 'hidden', backgroundColor: colors.sand, color: colors.ink, fontWeight: '600' },
  viewActive: { backgroundColor: colors.sageDark, color: '#ffffff' },
  empty: { fontSize: 15, color: colors.muted, textAlign: 'center', paddingVertical: 24 },
  error: { color: colors.error, fontSize: 15 },
});
