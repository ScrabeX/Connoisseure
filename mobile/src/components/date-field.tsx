import { Pressable } from 'react-native';

import type { IconName } from './icon';
import { Icon } from './icon';
import { Col } from './layout';
import { Text } from './text';
import { colors } from './theme';

/** Sieht aus wie ein Textfeld, öffnet aber das Datumsrad. */
export function DateField({ label, icon, value, hint, active = false, locked = false, onPress }: { label: string; icon: IconName; value: string; hint?: string; active?: boolean; locked?: boolean; onPress?: () => void }) {
  return (
    <Col gap={6}>
      <Text v="labelS" color={locked ? 'disabled' : 'text'}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityState={{ selected: active, disabled: locked }}
        disabled={locked || !onPress}
        onPress={onPress}
        style={{
          flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: active ? 15 : 16, borderRadius: 16,
          borderWidth: active ? 2 : 1, borderColor: active ? colors.primary : locked ? colors.line : colors.control, backgroundColor: locked ? colors.fill : colors.surface,
        }}
      >
        <Icon name={icon} color="muted" />
        <Text v="bodyL" color={locked ? 'disabled' : 'text'} style={{ flex: 1 }}>{value}</Text>
      </Pressable>
      {hint && <Text v="bodyS" color="muted">{hint}</Text>}
    </Col>
  );
}
