import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Platform, Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './icon';
import { Text, type TextVariant } from './text';
import { colors, shadows, type Color } from './theme';

/** Kurzes Tippgefühl, nur als Antwort auf eigene Aktionen. Im Browser gibt es das nicht. */
export function haptic(style: 'light' | 'medium' | 'success' | 'select') {
  if (Platform.OS === 'web') return;
  if (style === 'select') Haptics.selectionAsync();
  else if (style === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else Haptics.impactAsync(style === 'light' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
}

type Look = { bg: Color; pressed?: Color; text: Color; border?: Color };

const looks = {
  primary: { bg: 'primary', pressed: 'primaryPressed', text: 'onPrimary' },
  accent: { bg: 'accent', pressed: 'accentPressed', text: 'onAccent' },
  soft: { bg: 'primarySoft', text: 'onPrimarySoft' },
  outline: { bg: 'surface', text: 'text', border: 'lineStrong' },
  fill: { bg: 'fill', text: 'text' },
  text: { bg: 'transparent', text: 'link' },
  danger: { bg: 'danger', pressed: 'dangerPressed', text: 'onDark' },
  dangerSoft: { bg: 'dangerSoft', text: 'danger' },
  dangerText: { bg: 'transparent', text: 'danger' },
  ink: { bg: 'dark', text: 'onDark' },
  outlineDark: { bg: 'transparent', text: 'onDark', border: 'lineOnDark' },
  textLight: { bg: 'transparent', text: 'onDark' },
  white: { bg: 'surface', text: 'text' },
} satisfies Record<string, Look>;

const sizes = {
  56: { pad: 24, text: 'labelL', icon: 20, gap: 8 },
  48: { pad: 20, text: 'label', icon: 20, gap: 8 },
  44: { pad: 18, text: 'label', icon: 18, gap: 8 },
  36: { pad: 14, text: 'labelS', icon: 16, gap: 6 },
} satisfies Record<number, { pad: number; text: TextVariant; icon: number; gap: number }>;

export type ButtonVariant = keyof typeof looks;

export type ButtonProps = Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  icon?: IconName;
  variant?: ButtonVariant;
  size?: keyof typeof sizes;
  busy?: boolean;
  /** Nur so breit wie der Inhalt, sonst volle Breite. */
  hug?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, icon, variant = 'primary', size = 56, busy = false, hug = false, disabled, style, ...props }: ButtonProps) {
  const look: Look = disabled ? { bg: variant === 'text' ? 'transparent' : 'fill', text: 'disabled' } : looks[variant];
  const s = sizes[size];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy }}
      disabled={disabled || busy}
      hitSlop={size === 36 ? 4 : undefined}
      {...props}
      style={({ pressed }) => [
        {
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: s.gap,
          minHeight: size, paddingHorizontal: s.pad, borderRadius: 999,
          backgroundColor: colors[(pressed && look.pressed) || look.bg],
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        look.border && { borderWidth: 1.5, borderColor: colors[look.border] },
        hug && { alignSelf: 'flex-start' },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={colors[look.text]} />
      ) : (
        <>
          {icon && <Icon name={icon} size={s.icon} color={look.text} />}
          <Text v={s.text} color={look.text} center style={{ flexShrink: 1 }}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const roundLooks = {
  glass: { backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassLine, boxShadow: shadows.card },
  surface: { backgroundColor: colors.surface, boxShadow: shadows.raised },
  fill: { backgroundColor: colors.fill },
  plain: {},
  primary: { backgroundColor: colors.primary },
  soft: { backgroundColor: colors.primarySoft },
  dark: { backgroundColor: 'rgba(255,255,255,0.12)' },
} satisfies Record<string, ViewStyle>;

type RoundButtonProps = Omit<PressableProps, 'style' | 'children'> & {
  icon: IconName;
  label: string;
  look?: keyof typeof roundLooks;
  color?: Color;
  size?: number;
  iconSize?: number;
  filled?: boolean;
  badge?: number;
  style?: StyleProp<ViewStyle>;
};

export function RoundButton({ icon, label, look = 'glass', color = 'text', size = 44, iconSize = 22, filled, badge, style, ...props }: RoundButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} neu` : label}
      hitSlop={Math.max(0, (44 - size) / 2)}
      {...props}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: 999, alignItems: 'center', justifyContent: 'center', opacity: props.disabled ? 0.4 : pressed ? 0.6 : 1 },
        roundLooks[look],
        style,
      ]}
    >
      <Icon name={icon} size={iconSize} color={color} filled={filled} />
      {!!badge && (
        <View
          style={{
            position: 'absolute', top: 2, right: 2, minWidth: 18, height: 18, paddingHorizontal: 3, borderRadius: 9,
            borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Text v="tab" color="onAccent" maxFontSizeMultiplier={1} style={{ lineHeight: 14 }}>{badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Schwebt unten rechts über einer Liste, höchstens einer pro Screen. */
export function FloatingButton({ bottom, ...props }: ButtonProps & { bottom: number }) {
  return <Button hug {...props} style={{ position: 'absolute', right: 16, bottom, boxShadow: shadows.raised }} />;
}
