import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, Switch, View, type ViewStyle } from 'react-native';

import { Tile, type Tone } from './card';
import { Icon, type IconName } from './icon';
import { Col, Row } from './layout';
import { Text } from './text';
import { colors, shadows, type Color } from './theme';

const listLooks = {
  card: { backgroundColor: colors.surface, boxShadow: shadows.card },
  /** Auf Weiß, also in Sheets. */
  sunken: { backgroundColor: colors.sunken },
  plain: { marginHorizontal: -16 },
} satisfies Record<string, ViewStyle>;

/** Überschrift, Karte mit Zeilen, Trennlinien dazwischen. */
export function List({ title, note, inset = 56, look = 'card', children }: { title?: string; note?: string; inset?: number; look?: keyof typeof listLooks; children: ReactNode }) {
  return (
    <Col gap={8}>
      {title && <Text v="over" color="muted" accessibilityRole="header" style={{ paddingHorizontal: 16 }}>{title}</Text>}
      <View style={[{ borderRadius: 20 }, listLooks[look]]}>
        {Children.toArray(children).map((row, i) => (
          <Fragment key={i}>
            {i > 0 && <View style={{ height: 1, marginLeft: inset, marginBottom: -1, backgroundColor: colors.line }} />}
            {row}
          </Fragment>
        ))}
      </View>
      {note && <Text v="bodyS" color="muted" style={{ paddingHorizontal: 16 }}>{note}</Text>}
    </Col>
  );
}

type ListRowProps = {
  title: string;
  subtitle?: string;
  /** Farbiger Punkt vor der zweiten Zeile. */
  dot?: Color;
  icon?: IconName;
  tone?: Tone;
  /** Statt des Icons, zum Beispiel ein Avatar. */
  leading?: ReactNode;
  value?: string;
  /** Genau ein Element rechts. Ohne Angabe ein Pfeil, wenn man tippen kann. */
  trailing?: ReactNode;
  /** Der Titel ist das Wichtigste der Zeile, zum Beispiel ein Name. */
  strong?: boolean;
  danger?: boolean;
  onPress?: () => void;
};

export function ListRow({ title, subtitle, dot, icon, tone = 'neutral', leading, value, trailing, strong = false, danger = false, onPress }: ListRowProps) {
  return (
    <Pressable
      accessibilityRole={onPress && 'button'}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: subtitle || strong ? 64 : 52, paddingVertical: 10, paddingHorizontal: 16, opacity: pressed ? 0.6 : 1,
      })}
    >
      {leading ?? (icon && <Tile icon={icon} tone={danger ? 'danger' : tone} />)}
      <Col flex={1} gap={2}>
        <Text v={strong ? 'labelL' : 'bodyL'} color={danger ? 'danger' : 'text'}>{title}</Text>
        {subtitle && (
          <Row gap={6}>
            {dot && <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: dot === 'surface' ? 1 : 0, borderColor: colors.lineStrong, backgroundColor: colors[dot] }} />}
            <Text v="bodyS" color="muted" style={{ flex: 1 }}>{subtitle}</Text>
          </Row>
        )}
      </Col>
      {value && <Text color="muted" numberOfLines={1}>{value}</Text>}
      {trailing !== undefined ? trailing : onPress && !danger && <Icon name="chevron" color="muted" />}
    </Pressable>
  );
}

type SwitchRowProps = { title: string; subtitle?: string; strong?: boolean; icon?: IconName; value: boolean; disabled?: boolean; onChange: (value: boolean) => void };

export function SwitchRow({ title, subtitle, strong, icon, value, disabled, onChange }: SwitchRowProps) {
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      strong={strong}
      icon={icon}
      trailing={
        <Switch
          accessibilityLabel={title}
          value={value}
          disabled={disabled}
          onValueChange={onChange}
          trackColor={{ true: colors.primary, false: colors.fill }}
          thumbColor="#FFFFFF"
          ios_backgroundColor={colors.fill}
        />
      }
    />
  );
}

/** Auswahl in einem Sheet: Haken bei dem, was gerade gilt. */
export function ChoiceRow({ title, subtitle, icon, selected, onPress }: { title: string; subtitle?: string; icon?: IconName; selected: boolean; onPress: () => void }) {
  return <ListRow title={title} subtitle={subtitle} icon={icon} onPress={onPress} trailing={selected ? <Icon name="check" color="link" /> : <Row />} />;
}
