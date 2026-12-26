import { View } from 'react-native';

import { Icon } from './icon';
import { Col, Row } from './layout';
import { Photo } from './photo';
import { Press } from './press';
import { Text } from './text';
import { useTheme } from './theme';
import { byWhom, nameOf, type Feast } from '@/demo/data';
import { sampleText } from '@/demo/sample-text';
import { findRestaurant } from '@/demo/store';
import { formatScore } from '@/lib/format';
import { t } from '@/lib/i18n';

/** Letztes Festmahl mit Foto, Note und einem Zitat. */
export function FeastCard({ feast, round, onPress }: { feast: Feast; round: boolean; onPress: () => void }) {
  const { colors, shadows } = useTheme();
  return (
    <Press
      accessibilityRole="button"
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 20, backgroundColor: colors.surface, boxShadow: shadows.card }}
    >
      <View style={{ width: 88, height: 88, borderRadius: 14, overflow: 'hidden' }}><Photo index={feast.photo} /></View>
      <Col flex={1} gap={4}>
        <Row gap={8} justify="space-between">
          <Text v="labelL" numberOfLines={1} style={{ flex: 1 }}>{findRestaurant(feast.restaurantId).name}</Text>
          <Row gap={4}>
            <Icon name="star" size={16} color="star" filled />
            <Text v="numberM">{formatScore(feast.score)}</Text>
          </Row>
        </Row>
        <Text v="bodyS" color="muted">{round ? t('Runde {round} · ', { round: feast.round }) : ''}{sampleText(feast.date)} · {byWhom(feast.by)}</Text>
        {feast.quote && (
          <Text v="voiceS" numberOfLines={2}>{t('„{text}“', { text: feast.quote.text })} <Text v="caption" color="muted">{nameOf(feast.quote.by)}</Text></Text>
        )}
      </Col>
    </Press>
  );
}
