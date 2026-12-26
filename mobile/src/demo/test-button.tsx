import { usePathname } from 'expo-router';
import { Pressable } from 'react-native';

import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { openOverlay } from '@/components/overlay';
import { t } from '@/lib/i18n';
import { useDemo } from './store';
import { TestMenu } from './test-menu';

/** Kleiner Griff am rechten Rand, öffnet das Testmenü. Gibt es nur im Prototyp. */
export function TestButton() {
  const { colors } = useTheme();
  const { testButton, signedIn } = useDemo();
  const path = usePathname();
  if (!testButton || !signedIn || path === '/test') return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Testmenü öffnen')}
      hitSlop={10}
      onPress={() => openOverlay(<TestMenu />)}
      style={{ position: 'absolute', right: 0, top: '46%', width: 24, height: 64, borderTopLeftRadius: 10, borderBottomLeftRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.live, opacity: 0.55 }}
    >
      <Text v="tab" color="onDark" maxFontSizeMultiplier={1} numberOfLines={1} style={{ width: 60, textAlign: 'center', transform: [{ rotate: '-90deg' }] }}>Test</Text>
    </Pressable>
  );
}
