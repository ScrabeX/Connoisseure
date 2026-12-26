import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from './button';
import { Icon, type IconName } from './icon';
import { Row } from './layout';
import { useGlide } from './motion';
import { openOverlay } from './overlay';
import { Pop } from './swap';
import { Text } from './text';
import { useTheme } from './theme';
import { useDemo } from '@/demo/store';
import { t, type Key } from '@/lib/i18n';
import { GroupsSheet } from '@/sheets/groups';

const tabs: Record<string, { label: Key; icon: IconName }> = {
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
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors, shadows } = useTheme();
  const bottom = useBottom();
  const glide = useGlide('transform');
  const hasGroup = useDemo((state) => state.groupId !== null);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom }}>
      <Row accessibilityRole="tablist" style={{ height: HEIGHT, padding: 3, borderRadius: 31, borderWidth: 1, borderColor: colors.glassLine, backgroundColor: colors.tabBar, boxShadow: shadows.glass }}>
        <View pointerEvents="none" style={{ position: 'absolute', top: 3, bottom: 3, left: 3, right: 3 }}>
          <Animated.View style={{ width: `${100 / state.routes.length}%`, height: '100%', borderRadius: 27, backgroundColor: colors.primarySoft, transform: [{ translateX: `${state.index * 100}%` }], ...glide }} />
        </View>
        {state.routes.map((route, index) => {
          const { label, icon } = tabs[route.name];
          const active = index === state.index;
          const switches = route.name === 'index' && hasGroup;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={t(label)}
              accessibilityState={{ selected: active }}
              accessibilityHint={switches ? t('Gedrückt halten, um die Gruppe zu wechseln') : undefined}
              onLongPress={switches ? () => {
                haptic('medium');
                openOverlay(<GroupsSheet />);
              } : undefined}
              onPress={() => {
                // Noch ein Tipp auf den eigenen Tab: zurück nach oben, zum Kopf der Seite.
                if (active) return emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                haptic('select');
                navigateToTab(route.key);
              }}
              style={{ flex: 1, gap: 2, height: 54, alignItems: 'center', justifyContent: 'center' }}
            >
              <Pop on={active}><Icon name={icon} size={24} color={active ? 'primary' : 'muted'} filled={active} /></Pop>
              <Text v="tab" color={active ? 'primary' : 'muted'} numberOfLines={1}>{t(label)}</Text>
            </Pressable>
          );
        })}
      </Row>
    </View>
  );
}
