import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Button, type ButtonProps } from './button';
import { Icon, type IconName } from './icon';
import { Col, Row } from './layout';
import { useGlide } from './motion';
import { Pott, type PottMood } from './pott';
import { Press } from './press';
import { Text } from './text';
import { type Color, useTheme } from './theme';

type CardProps = { children: ReactNode; big?: boolean; gap?: number; pad?: number; onPress?: () => void; label?: string; style?: StyleProp<ViewStyle> };

export function Card({ children, big = false, gap = 16, pad = big ? 24 : 16, onPress, label, style }: CardProps) {
  const { colors, shadows } = useTheme();
  const look = [{ gap, padding: pad, borderRadius: big ? 28 : 20, backgroundColor: colors.surface, boxShadow: shadows.card }, style];
  return onPress ? <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={look}>{children}</Press> : <View style={look}>{children}</View>;
}

const tones = {
  neutral: { bg: 'fill', text: 'text' },
  quiet: { bg: 'fill', text: 'muted' },
  disabled: { bg: 'fill', text: 'disabled' },
  primary: { bg: 'primarySoft', text: 'onPrimarySoft' },
  primaryFull: { bg: 'primary', text: 'onPrimary' },
  accent: { bg: 'accentSoft', text: 'onAccentSoft' },
  accentFull: { bg: 'accent', text: 'onAccent' },
  success: { bg: 'successSoft', text: 'success' },
  warning: { bg: 'warningSoft', text: 'warning' },
  danger: { bg: 'dangerSoft', text: 'danger' },
  info: { bg: 'infoSoft', text: 'info' },
  ticket: { bg: 'ticket', text: 'onTicket' },
} satisfies Record<string, { bg: Color; text: Color }>;

export type Tone = keyof typeof tones;

/** Kleine Fläche mit Icon, vorne in Listen und Karten. */
export function Tile({ icon, tone = 'neutral', size = 32, round = false }: { icon: IconName; tone?: Tone; size?: number; round?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size, height: size, borderRadius: round ? size : size <= 32 ? 8 : 12, alignItems: 'center', justifyContent: 'center',
        backgroundColor: colors[tones[tone].bg],
      }}
    >
      <Icon name={icon} size={size <= 32 ? 18 : Math.round(size / 2)} color={tones[tone].text} />
    </View>
  );
}

/** Ganze Karte als Knopf: Icon, zwei Zeilen und Pfeil. */
export function LinkCard({ icon, tone, title, text, onPress }: { icon: IconName; tone: Tone; title: string; text: string; onPress: () => void }) {
  return (
    <Card onPress={onPress}>
      <Row gap={12}>
        <Tile icon={icon} tone={tone} size={40} />
        <Col gap={2} flex={1}>
          <Text v="label">{title}</Text>
          <Text v="bodyS" color="muted">{text}</Text>
        </Col>
        <Icon name="chevron" color="muted" />
      </Row>
    </Card>
  );
}

/** Etikett für einen Status. */
export function Badge({ label, icon, dot = false, tone = 'neutral' }: { label: string; icon?: IconName; dot?: boolean; tone?: Tone }) {
  const { colors } = useTheme();
  return (
    <Row gap={6} style={{ minHeight: 24, paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors[tones[tone].bg] }}>
      {dot && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors[tones[tone].text] }} />}
      {icon && <Icon name={icon} size={14} color={tones[tone].text} />}
      <Text v="labelS" color={tones[tone].text} numberOfLines={1}>{label}</Text>
    </Row>
  );
}

type BannerProps = { title?: string; text: string; icon: IconName; tone: Tone; action?: { label: string; onPress: () => void } };

/** Hinweis im Inhalt, in der zarten Farbe seines Tons. */
export function Banner({ title, text, icon, tone, action }: BannerProps) {
  const { colors } = useTheme();
  return (
    <Row align="flex-start" gap={12} accessibilityRole="alert" style={{ paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors[tones[tone].bg] }}>
      <Icon name={icon} size={22} color={tones[tone].text} />
      <Col flex={1} gap={2}>
        {title && <Text v="label">{title}</Text>}
        <Text v="bodyS">{text}</Text>
        {action && (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={action.onPress} style={{ minHeight: 32, marginTop: 4, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <Text v="labelS" color={tones[tone].text}>{action.label}</Text>
          </Pressable>
        )}
      </Col>
    </Row>
  );
}

/** Nichts da oder etwas ging schief: Pott, ein Satz, was man tun kann. */
export function EmptyState({ mood, title, text, actions = [], bare = false }: { mood: PottMood; title: string; text: string; actions?: ButtonProps[]; bare?: boolean }) {
  const content = (
    <Col gap={16} align="center" style={{ paddingVertical: 32, paddingHorizontal: 24 }}>
      <Pott mood={mood} />
      <Col gap={8} style={{ maxWidth: 300 }}>
        <Text v="titleM" center accessibilityRole="header">{title}</Text>
        <Text color="muted" center>{text}</Text>
      </Col>
      {actions.length > 0 && (
        <Col gap={8} align="center" style={{ alignSelf: 'stretch', marginTop: 8 }}>
          {actions.map((action) => <Button key={action.label} size={48} {...action} />)}
        </Col>
      )}
    </Col>
  );
  return bare ? content : <Card big pad={0}>{content}</Card>;
}

/** Ganzer Screen mit einer einzigen Nachricht. */
export function Message({ mood, title, text, children }: { mood: PottMood; title: string; text: string; children?: ReactNode }) {
  return (
    <Col gap={24} align="center" style={{ paddingHorizontal: 24 }}>
      <Pott mood={mood} size={168} />
      <Col gap={8} style={{ maxWidth: 300 }}>
        <Text v="titleL" center accessibilityRole="header">{title}</Text>
        <Text v="bodyL" color="muted" center>{text}</Text>
      </Col>
      {children}
    </Col>
  );
}

/** Platzhalter beim Laden, pulsiert sanft. */
export function Skeleton({ width, height, radius = 8 }: { width: ViewStyle['width']; height: number; radius?: number }) {
  const { colors } = useTheme();
  const still = useReducedMotion();
  return (
    <Animated.View
      style={[
        { width, height, borderRadius: radius, backgroundColor: colors.fill },
        !still && { animationName: { from: { opacity: 1 }, to: { opacity: 0.5 } }, animationDuration: '0.9s', animationIterationCount: 'infinite', animationDirection: 'alternate' },
      ]}
    />
  );
}

export function Progress({ value, color = 'primary' }: { value: number; color?: Color }) {
  const { colors } = useTheme();
  const glide = useGlide('width');
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }} style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.fill }}>
      <Animated.View style={{ width: `${value * 100}%`, height: 8, borderRadius: 4, backgroundColor: colors[color], ...glide }} />
    </View>
  );
}
