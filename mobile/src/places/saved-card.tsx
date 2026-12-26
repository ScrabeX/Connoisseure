import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { haptic } from '@/components/button';
import { Col } from '@/components/layout';
import { showToast } from '@/components/overlay';
import { Where } from '@/components/place-card';
import { Ribbon } from '@/components/ribbon';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import type { Restaurant } from '@/demo/data';
import { setDemo, unsave, useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';
import { MapThumb } from '@/map/still';

/** Nimmt ein Restaurant von der Merkliste. „Rückgängig“ holt es mit Notiz an dieselbe Stelle zurück. */
export function forget({ id, name }: Restaurant) {
  const { saved } = useDemo.getState();
  haptic('light');
  unsave(id);
  showToast(t('{name} entfernt.', { name }), { icon: 'trash', action: { label: t('Rückgängig'), onPress: () => setDemo({ saved }) } });
}

/** Gemerktes Restaurant. Ein Tipp auf das Lesezeichen nimmt es herunter. */
export function SavedCard({ restaurant, note, onPress, children }: { restaurant: Restaurant; note?: string; onPress?: () => void; children?: ReactNode }) {
  const { colors, shadows } = useTheme();
  return (
    <View style={{ borderRadius: 20, backgroundColor: colors.surface, boxShadow: shadows.card }}>
      <Pressable accessibilityRole={onPress && 'button'} disabled={!onPress} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', minHeight: 96, opacity: pressed ? 0.8 : 1 })}>
        <MapThumb restaurant={restaurant} pin={26} style={{ width: 96, borderTopLeftRadius: 20, borderBottomLeftRadius: children ? 0 : 20 }} />
        <Col flex={1} justify="center" gap={8} style={{ paddingVertical: 16, paddingLeft: 14, paddingRight: 16 }}>
          <Col gap={2} style={{ paddingRight: 36 }}>
            <Text v="titleS">{restaurant.name}</Text>
            <Where restaurant={restaurant} />
          </Col>
          {!!note && <Text v="voiceS">{t('„{text}“', { text: note })}</Text>}
        </Col>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('{name} von der Merkliste entfernen', { name: restaurant.name })} onPress={() => forget(restaurant)} style={{ position: 'absolute', top: 0, right: 8, width: 44, height: 48, alignItems: 'center' }}>
        <Ribbon />
      </Pressable>
      {children && <Col gap={8} style={{ paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, borderTopWidth: 1, borderColor: colors.line }}>{children}</Col>}
    </View>
  );
}
