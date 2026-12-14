import { StyleSheet, Text, View } from 'react-native';

import { formatScore } from '@/lib/format';

import { colors } from './theme';

// Ab 4,5 sattes Grün, ab 3,5 helles Grün, darunter Sand (wie in der Web-App).
const TIER_COLORS = {
  top: { background: colors.sageDark, text: '#ffffff', star: colors.copperLight },
  good: { background: colors.tint, text: colors.sageDark, star: colors.sageDark },
  plain: { background: colors.sand, text: colors.ink, star: colors.ink },
};

export function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) {
    return (
      <View style={styles.badge} accessible accessibilityLabel="Kein Restaurant-Score">
        <Text style={[styles.text, { color: colors.muted }]}>—</Text>
      </View>
    );
  }
  const tier = TIER_COLORS[score >= 4.5 ? 'top' : score >= 3.5 ? 'good' : 'plain'];
  return (
    <View
      style={[styles.badge, { backgroundColor: tier.background }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${formatScore(score)} von 5 Sternen`}>
      <Text style={[styles.text, { color: tier.star }]}>★ </Text>
      <Text style={[styles.text, { color: tier.text }]}>{formatScore(score)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', height: 30, paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors.sand },
  text: { fontSize: 15, fontWeight: '700' },
});
