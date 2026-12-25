import { Pressable, View } from 'react-native';

import { haptic } from './button';
import { Icon } from './icon';
import { Col } from './layout';
import { Pop } from './swap';
import { Text } from './text';
import { useTheme } from './theme';

/** Eine von mehreren Möglichkeiten, mit Erklärung darunter. */
export function RadioRow({ title, subtitle, selected, onPress }: { title: string; subtitle?: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={() => {
        haptic('select');
        onPress();
      }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}
    >
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: selected ? colors.primary : colors.control, alignItems: 'center', justifyContent: 'center' }}>
        <Pop on={selected}>{selected && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />}</Pop>
      </View>
      <Col flex={1} gap={2}>
        <Text>{title}</Text>
        {subtitle && <Text v="bodyS" color="muted">{subtitle}</Text>}
      </Col>
    </Pressable>
  );
}

export function Checkbox({ checked }: { checked: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 24, height: 24, borderRadius: 6, alignItems: 'center', justifyContent: 'center', borderWidth: checked ? 0 : 2, borderColor: colors.control,
        backgroundColor: checked ? colors.primary : 'transparent',
      }}
    >
      <Pop on={checked}>{checked && <Icon name="check" size={16} color="onPrimary" />}</Pop>
    </View>
  );
}
