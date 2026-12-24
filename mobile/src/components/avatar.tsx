import { Image, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from './icon';
import { Row } from './layout';
import { Text } from './text';
import { avatarColors, colors } from './theme';

// Jede Farbe hat ihr eigenes Muster, damit man Leute ohne Foto auseinanderhält.
const patterns = [
  require('@/assets/demo/avatar-1.png'), require('@/assets/demo/avatar-2.png'), require('@/assets/demo/avatar-3.png'), require('@/assets/demo/avatar-4.png'),
  require('@/assets/demo/avatar-5.png'), require('@/assets/demo/avatar-6.png'), require('@/assets/demo/avatar-7.png'), require('@/assets/demo/avatar-8.png'),
];

export type Person = { name: string; color: number };

type AvatarProps = {
  person: Person;
  size?: number;
  /** Fehlt noch: gestrichelter Kreis statt Farbe. */
  missing?: boolean;
  onDark?: boolean;
  /** Ist gerade dran: Ring in Kupfer. */
  ring?: boolean;
  badge?: 'crown' | 'check';
  style?: StyleProp<ViewStyle>;
};

export function Avatar({ person, size = 40, missing = false, onDark = false, ring = false, badge, style }: AvatarProps) {
  const round: ViewStyle = { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' };
  const letter = (
    <Text maxFontSizeMultiplier={1} color={missing ? (onDark ? 'onDarkMuted' : 'muted') : 'onDark'} style={{ fontFamily: 'Bricolage-Initial', fontSize: Math.round(size * (missing ? 0.4 : 0.44)), lineHeight: size }}>
      {person.name.charAt(0)}
    </Text>
  );
  const circle = missing ? (
    <View style={[round, { borderWidth: 1.5, borderStyle: 'dashed', borderColor: onDark ? colors.lineOnDark : colors.lineStrong }]}>{letter}</View>
  ) : (
    <View style={[round, { backgroundColor: avatarColors[person.color - 1], overflow: 'hidden' }]}>
      <Image source={patterns[person.color - 1]} style={{ position: 'absolute', width: size, height: size }} />
      {letter}
    </View>
  );
  return (
    <View accessible accessibilityLabel={person.name} style={[ring && { padding: 2, borderWidth: 2, borderColor: colors.accent, borderRadius: size }, style]}>
      {circle}
      {badge && (
        <View
          style={{
            position: 'absolute', right: -4, bottom: -4, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.surface,
            alignItems: 'center', justifyContent: 'center', backgroundColor: badge === 'crown' ? colors.primary : colors.success,
          }}
        >
          <Icon name={badge} size={10} color="onDark" />
        </View>
      )}
    </View>
  );
}

type AvatarStackProps = {
  people: Person[];
  /** Wer noch fehlt, steht gestrichelt rechts daneben. */
  missing?: Person[];
  size?: number;
  max?: number;
  /** Auf der dunklen Karte. */
  onDark?: boolean;
};

export function AvatarStack({ people, missing = [], size = 32, max = 7, onDark = false }: AvatarStackProps) {
  // Der Rand in der Farbe des Untergrunds trennt die Bilder voneinander.
  const rim = onDark ? '#312A2C' : colors.surface;
  const shown = people.length > max ? people.slice(0, max - 1) : people;
  const rest = people.length - shown.length;
  const ringed = (first: boolean): ViewStyle => ({ borderWidth: 2, borderColor: rim, backgroundColor: rim, borderRadius: size, marginLeft: first ? -2 : -size / 4 - 4 });
  return (
    <Row accessible accessibilityLabel={[...people, ...missing].map((p) => p.name).join(', ')}>
      {shown.map((p, i) => <View key={p.name} style={ringed(i === 0)}><Avatar person={p} size={size} /></View>)}
      {rest > 0 && (
        <View style={ringed(false)}>
          <View style={{ width: size, height: size, borderRadius: size, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
            <Text v="labelS" maxFontSizeMultiplier={1} style={{ fontSize: size * 0.32 }}>+{rest}</Text>
          </View>
        </View>
      )}
      {missing.map((p, i) => (
        <View key={p.name} style={[ringed(false), i === 0 && people.length > 0 && { marginLeft: -2 }]}><Avatar person={p} size={size} missing onDark={onDark} /></View>
      ))}
    </Row>
  );
}

/** Gruppen haben ohne Bild ihre Anfangsbuchstaben auf einer eckigen Fläche. */
export function GroupBadge({ initials, size = 44, soft = false }: { initials: string; size?: number; soft?: boolean }) {
  return (
    <View
      style={{
        width: size, height: size, borderRadius: size * 0.29, alignItems: 'center', justifyContent: 'center',
        backgroundColor: soft ? colors.primarySoft : colors.primary,
      }}
    >
      <Text v="titleS" maxFontSizeMultiplier={1} color={soft ? 'onPrimarySoft' : 'onPrimary'} style={{ fontSize: size * 0.385, lineHeight: size * 0.5 }}>
        {initials}
      </Text>
    </View>
  );
}
