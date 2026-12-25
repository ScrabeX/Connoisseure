import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { Tile, type Tone } from './card';
import { Icon, type IconName } from './icon';
import { Col, Row } from './layout';
import { Text } from './text';
import { type Color, type Theme, useTheme } from './theme';

const listLooks = ({ colors, shadows }: Theme) => ({
  card: { backgroundColor: colors.surface, boxShadow: shadows.card },
  /** In einem Blatt oder Dialog. */
  sunken: { backgroundColor: colors.sunken },
  plain: { marginHorizontal: -16 },
}) satisfies Record<string, ViewStyle>;

/** Überschrift, Karte mit Zeilen, Trennlinien dazwischen. */
export function List({ title, note, inset = 56, look = 'card', children }: { title?: string; note?: string; inset?: number; look?: keyof ReturnType<typeof listLooks>; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Col gap={8}>
      {title && <Text v="over" color="muted" accessibilityRole="header" style={{ paddingHorizontal: 16 }}>{title}</Text>}
      <View style={[{ borderRadius: 20 }, listLooks(theme)[look]]}>
        {Children.toArray(children).map((row, i) => (
          <Fragment key={i}>
            {i > 0 && <View style={{ height: 1, marginLeft: inset, marginBottom: -1, backgroundColor: theme.colors.line }} />}
            {row}
          </Fragment>
        ))}
      </View>
      {note && <Text v="bodyS" color="muted" style={{ paddingHorizontal: 16 }}>{note}</Text>}
    </Col>
  );
}

/** Der Schalter aus dem Design. Der eingebaute sieht auf iOS, Android und im Web jeweils anders aus. */
function Switch({ on, disabled }: { on: boolean; disabled: boolean }) {
  const { colors } = useTheme();
  return (
    <Animated.View
      style={{
        width: 51, height: 31, padding: 2, justifyContent: 'center', borderRadius: 16, borderWidth: 1.5,
        borderColor: colors[on ? 'primary' : disabled ? 'line' : 'control'], backgroundColor: colors[on ? 'primary' : 'fill'],
        transitionProperty: ['backgroundColor', 'borderColor'], transitionDuration: '0.18s',
      }}
    >
      <Animated.View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', boxShadow: '0 1px 3px rgba(20,16,18,0.25)', transform: [{ translateX: on ? 20 : 0 }], transitionProperty: 'transform', transitionDuration: '0.18s' }} />
    </Animated.View>
  );
}

type ListRowProps = {
  title: string;
  subtitle?: string;
  subtitleColor?: Color;
  /** Farbiger Punkt vor der zweiten Zeile. */
  dot?: Color;
  icon?: IconName;
  tone?: Tone;
  /** Statt des Icons, zum Beispiel ein Avatar. */
  leading?: ReactNode;
  value?: string;
  /** Genau ein Element rechts. Ohne Angabe ein Pfeil, wenn man tippen kann. */
  trailing?: ReactNode;
  /** Eigener Knopf rechts, der etwas anderes tut als die Zeile. */
  action?: ReactNode;
  /** Der Titel ist das Wichtigste der Zeile, zum Beispiel ein Name. */
  strong?: boolean;
  danger?: boolean;
  /** Macht aus der Zeile einen Schalter. */
  on?: boolean;
  disabled?: boolean;
  onPress?: () => void;
};

export function ListRow({ title, subtitle, subtitleColor = 'muted', dot, icon, tone = 'neutral', leading, value, trailing, action, strong = false, danger = false, on, disabled = false, onPress }: ListRowProps) {
  const { colors } = useTheme();
  const isSwitch = on !== undefined;
  const row: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: subtitle || strong ? 64 : 52, paddingVertical: 10, paddingHorizontal: 16 };
  const content = (
    <>
      {leading ?? (icon && <Tile icon={icon} tone={disabled ? 'disabled' : danger ? 'danger' : tone} />)}
      <Col flex={1} gap={2}>
        <Text v={strong ? 'labelL' : 'bodyL'} color={disabled && !isSwitch ? 'disabled' : danger ? 'danger' : 'text'}>{title}</Text>
        {subtitle && (
          <Row gap={6}>
            {dot && <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: dot === 'surface' ? 1 : 0, borderColor: colors.lineStrong, backgroundColor: colors[dot] }} />}
            <Text v="bodyS" color={subtitleColor} style={{ flex: 1 }}>{subtitle}</Text>
          </Row>
        )}
      </Col>
      {value && <Text color="muted" numberOfLines={1}>{value}</Text>}
      {isSwitch ? <Switch on={on} disabled={disabled} /> : trailing !== undefined ? trailing : onPress && !danger && !disabled && <Icon name="chevron" color="muted" />}
    </>
  );
  if (!onPress) return <View style={row}>{content}{action}</View>;
  const button = (
    <Pressable
      accessibilityRole={isSwitch ? 'switch' : 'button'}
      accessibilityState={{ disabled, ...(isSwitch && { checked: on }) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [row, action !== undefined && { flex: 1, paddingRight: 0 }, pressed && { opacity: 0.6 }]}
    >
      {content}
    </Pressable>
  );
  return action === undefined ? button : <Row gap={4} style={{ paddingRight: 8 }}>{button}{action}</Row>;
}

type SwitchRowProps = { title: string; subtitle?: string; strong?: boolean; icon?: IconName; value: boolean; disabled?: boolean; onChange: (value: boolean) => void };

/** Die ganze Zeile schaltet um, nicht nur der Schalter. */
export function SwitchRow({ value, onChange, ...row }: SwitchRowProps) {
  return <ListRow {...row} on={value} onPress={() => onChange(!value)} />;
}

/** Auswahl in einem Sheet: Haken bei dem, was gerade gilt. */
export function ChoiceRow({ title, subtitle, icon, selected, onPress }: { title: string; subtitle?: string; icon?: IconName; selected: boolean; onPress: () => void }) {
  return <ListRow title={title} subtitle={subtitle} icon={icon} onPress={onPress} trailing={selected ? <Icon name="check" color="link" /> : <Row />} />;
}
