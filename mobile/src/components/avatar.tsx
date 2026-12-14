import { StyleSheet, Text, View } from 'react-native';

import type { Member } from '@/lib/api';

// Gleiche Farben und gleiche Zuordnung wie in der Web-App, damit jede Person dieselbe Farbe behält.
const AVATAR_COLORS = ['#2f5d8a', '#a33d5e', '#5e6b2e', '#2e6e64', '#7a4e8c', '#8a5a1f', '#231a1d'];

export function Avatar({ member, size = 32 }: { member: Member | undefined; size?: number }) {
  const name = member?.display_name.trim() || '?';
  const initials = name.split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0] ?? '').join('').toLocaleUpperCase('de-DE');
  const hash = Array.from(member?.id ?? name).reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 7);
  return (
    <View style={[styles.circle, { width: size, height: size, backgroundColor: AVATAR_COLORS[hash % AVATAR_COLORS.length] }]}>
      <Text style={[styles.initials, { fontSize: size * 0.4 }]}>{initials}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#ffffff' },
  initials: { color: '#ffffff', fontWeight: '700' },
});
