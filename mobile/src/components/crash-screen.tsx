import type { ErrorBoundaryProps } from 'expo-router';
import { View } from 'react-native';

import { t } from '@/lib/i18n';
import { useChosenTheme } from '@/settings/appearance';
import { Button } from './button';
import { Col } from './layout';
import { closeOverlay } from './overlay';
import { Pott } from './pott';
import { Text } from './text';
import { MAX_WIDTH, ThemeContext } from './theme';

/** Steht da, wenn ein Screen abstürzt, statt dass die App einfach zugeht. */
export function CrashScreen({ retry }: ErrorBoundaryProps) {
  const theme = useChosenTheme();
  const again = () => {
    // Lag der Fehler in einem offenen Blatt, käme er sonst sofort wieder.
    closeOverlay();
    void retry();
  };
  return (
    <ThemeContext value={theme}>
      <View style={{ flex: 1, alignItems: 'center', backgroundColor: theme.colors.bg }}>
        <Col flex={1} align="center" justify="center" gap={24} style={{ width: '100%', maxWidth: MAX_WIDTH, paddingHorizontal: 24 }}>
          <Pott mood="shocked" size={132} />
          <Col gap={8}>
            <Text v="titleM" center accessibilityRole="header">{t('Da ist etwas angebrannt')}</Text>
            <Text color="muted" center>{t('Das lag an der App, nicht an dir. Versuch es einfach nochmal.')}</Text>
          </Col>
          <Button label={t('Nochmal versuchen')} onPress={again} />
        </Col>
      </View>
    </ThemeContext>
  );
}
