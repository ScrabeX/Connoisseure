import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Member } from '@/lib/api';
import { formatScore, relativeTime } from '@/lib/format';
import type { ActivityEvent } from '@/lib/history';

import { Avatar } from './avatar';
import { colors } from './theme';

const NEUTRAL_MARKS = { proposed: '+', started: '→', completed: '✓', rated: '★' };

function ActivityText({ event, member }: { event: ActivityEvent; member: Member | undefined }) {
  const restaurant = <Text style={styles.bold}>{event.restaurantName}</Text>;
  const name = <Text style={styles.bold}>{member?.display_name ?? 'Unbekanntes Mitglied'}</Text>;
  switch (event.kind) {
    case 'proposed':
      return event.memberId ? <>{name} hat {restaurant} vorgeschlagen</> : <>{restaurant} wurde als neutrale Fressung angelegt</>;
    case 'started':
      return <>{restaurant} ist gestartet. Bewertung läuft</>;
    case 'completed':
      return <>{restaurant} ist abgeschlossen{event.score === null ? '' : ` · ${formatScore(event.score)} ★`}</>;
    case 'rated':
      return <>{name} hat {restaurant} bewertet</>;
  }
}

export function ActivityList({ events, membersById }: { events: ActivityEvent[]; membersById: Map<string, Member> }) {
  return (
    <View style={styles.card}>
      <Text style={styles.heading} accessibilityRole="header">
        Aktivität
      </Text>
      {events.length === 0 ? <Text style={styles.time}>Noch keine Aktivität vorhanden.</Text> : null}
      {events.map((event) => {
        const member = event.memberId ? membersById.get(event.memberId) : undefined;
        return (
          <Pressable
            key={event.key}
            style={styles.row}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/meal/[id]', params: { id: event.mealId } })}>
            {event.memberId ? (
              <Avatar member={member} size={30} />
            ) : (
              <View style={styles.mark}>
                <Text style={styles.markText}>{NEUTRAL_MARKS[event.kind]}</Text>
              </View>
            )}
            <Text style={styles.text}>
              <ActivityText event={event} member={member} />
              <Text style={styles.time}>{`  ${relativeTime(event.at)}`}</Text>
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 24, padding: 18, gap: 12, borderWidth: 1, borderColor: colors.line },
  heading: { fontSize: 20, fontWeight: '800', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  mark: { width: 30, height: 30, borderRadius: 999, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  markText: { color: colors.sageDark, fontWeight: '700' },
  text: { flex: 1, fontSize: 15, color: colors.ink },
  bold: { fontWeight: '700' },
  time: { fontSize: 13, color: colors.muted },
});
