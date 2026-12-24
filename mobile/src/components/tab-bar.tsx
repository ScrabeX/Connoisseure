import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from './button';
import { Icon, type IconName } from './icon';
import { Row } from './layout';
import { Text } from './text';
import { colors, shadows } from './theme';

const tabs: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Gruppe', icon: 'pot' },
  saved: { label: 'Merkliste', icon: 'bookmark' },
  friends: { label: 'Freunde', icon: 'friends' },
  profile: { label: 'Profil', icon: 'person' },
};

const HEIGHT = 62;
const useBottom = () => Math.max(useSafeAreaInsets().bottom - 13, 12);
/** Abstand vom unteren Rand für Knöpfe, die über der Leiste schweben. */
export const useAboveTabBar = () => useBottom() + HEIGHT + 17;

/** Schwebende Kapsel, liegt über dem Inhalt. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const bottom = useBottom();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom }}>
      <Row accessibilityRole="tablist" style={{ height: HEIGHT, padding: 3, borderRadius: 31, borderWidth: 1, borderColor: colors.glassLine, backgroundColor: colors.tabBar, boxShadow: shadows.glass }}>
        {state.routes.map((route, index) => {
          const { label, icon } = tabs[route.name];
          const active = index === state.index;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (active) return;
                haptic('select');
                navigateToTab(route.key);
              }}
              style={{ flex: 1, gap: 2, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.primarySoft : 'transparent' }}
            >
              <Icon name={icon} size={24} color={active ? 'primary' : 'muted'} filled={active} />
              <Text v="tab" color={active ? 'primary' : 'muted'} numberOfLines={1}>{label}</Text>
            </Pressable>
          );
        })}
      </Row>
    </View>
  );
}
