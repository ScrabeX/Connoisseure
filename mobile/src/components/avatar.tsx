import { Image, View, type StyleProp, type ViewStyle } from 'react-native';

import { ME, nameOf } from '@/demo/data';
import { photoSource } from '@/demo/photos';
import { useDemo, type Group } from '@/demo/store';
import { Icon } from './icon';
import { Row } from './layout';
import { Text } from './text';
import { avatarColors, type Color, useTheme } from './theme';

// Jede Farbe hat ihr eigenes Muster, damit man Leute ohne Foto auseinanderhält.
const patterns = [
  require('@/assets/demo/avatar-1.png'), require('@/assets/demo/avatar-2.png'), require('@/assets/demo/avatar-3.png'), require('@/assets/demo/avatar-4.png'),
  require('@/assets/demo/avatar-5.png'), require('@/assets/demo/avatar-6.png'), require('@/assets/demo/avatar-7.png'), require('@/assets/demo/avatar-8.png'),
];

export type Person = { name: string; color: number };

/** Rundes Bild: ein Foto oder der erste Buchstabe auf dem Muster der Farbe. */
export function Portrait({ name, color, picture, size }: Person & { picture?: number; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: avatarColors[color - 1] }}>
      <Image source={picture === undefined ? patterns[color - 1] : photoSource(picture)} style={{ position: 'absolute', width: size, height: size }} />
      {picture === undefined && <Letter name={name} size={size} scale={0.44} color="onDark" />}
    </View>
  );
}

function Letter({ name, size, scale, color }: { name: string; size: number; scale: number; color: Color }) {
  return <Text maxFontSizeMultiplier={1} color={color} style={{ fontFamily: 'Bricolage-Initial', fontSize: Math.round(size * scale), lineHeight: size }}>{name.charAt(0)}</Text>;
}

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
  const { colors } = useTheme();
  // Eigener Name und eigenes Bild gelten sofort überall.
  const me = useDemo(({ profile }) => (person.name === ME ? profile : undefined));
  const name = me?.name ?? person.name;
  const circle = missing ? (
    <View
      style={{
        width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
        borderWidth: 1.5, borderStyle: 'dashed', borderColor: onDark ? colors.lineOnDark : colors.lineStrong,
      }}
    >
      <Letter name={name} size={size} scale={0.4} color={onDark ? 'onDarkMuted' : 'muted'} />
    </View>
  ) : (
    <Portrait name={name} color={person.color} picture={me?.picture} size={size} />
  );
  return (
    <View accessible accessibilityLabel={nameOf(name)} style={[ring && { padding: 2, borderWidth: 2, borderColor: colors.accent, borderRadius: size }, style]}>
      {circle}
      {badge && (
        <View
          style={{
            position: 'absolute', right: -4, bottom: -4, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.surface,
            alignItems: 'center', justifyContent: 'center', backgroundColor: badge === 'crown' ? colors.primary : colors.success,
          }}
        >
          <Icon name={badge} size={10} color="onPrimary" />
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
  const { colors } = useTheme();
  // Der Rand in der Farbe des Untergrunds trennt die Bilder voneinander.
  const rim = onDark ? colors.liveRim : colors.surface;
  const shown = people.length > max ? people.slice(0, max - 1) : people;
  const rest = people.length - shown.length;
  const ringed = (first: boolean): ViewStyle => ({ borderWidth: 2, borderColor: rim, backgroundColor: rim, borderRadius: size, marginLeft: first ? -2 : -size / 4 - 4 });
  return (
    <Row accessible accessibilityLabel={[...people, ...missing].map((p) => nameOf(p.name)).join(', ')}>
      {shown.map((p, i) => <View key={i} style={ringed(i === 0)}><Avatar person={p} size={size} /></View>)}
      {rest > 0 && (
        <View style={ringed(false)}>
          <View style={{ width: size, height: size, borderRadius: size, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
            <Text v="labelS" maxFontSizeMultiplier={1} style={{ fontSize: size * 0.32 }}>+{rest}</Text>
          </View>
        </View>
      )}
      {missing.map((p, i) => (
        <View key={i} style={[ringed(false), i === 0 && people.length > 0 && { marginLeft: -2 }]}><Avatar person={p} size={size} missing onDark={onDark} /></View>
      ))}
    </Row>
  );
}

const badgeLooks = {
  full: { bg: 'primary', text: 'onPrimary' },
  soft: { bg: 'primarySoft', text: 'onPrimarySoft' },
  danger: { bg: 'dangerSoft', text: 'danger' },
} satisfies Record<string, { bg: Color; text: Color }>;

/** Gruppen haben ohne Bild ihre Anfangsbuchstaben auf einer eckigen Fläche. */
export function GroupBadge({ group: { initials, picture }, size = 44, look = 'full' }: { group: Pick<Group, 'initials' | 'picture'>; size?: number; look?: keyof typeof badgeLooks }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size, height: size, borderRadius: size * 0.29, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
        backgroundColor: colors[badgeLooks[look].bg],
      }}
    >
      {picture === undefined ? (
        <Text v="titleS" maxFontSizeMultiplier={1} color={badgeLooks[look].text} style={{ fontSize: size * 0.385, lineHeight: size * 0.5 }}>{initials}</Text>
      ) : (
        <Image source={photoSource(picture)} style={{ width: size, height: size }} />
      )}
    </View>
  );
}
