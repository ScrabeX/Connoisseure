import { TextInput, View } from 'react-native';

import { Avatar } from './avatar';
import { Button } from './button';
import { Icon } from './icon';
import { Col, Row } from './layout';
import { Where } from './place-card';
import { Name, Text, textStyles } from './text';
import { useTheme } from './theme';
import { ME, person, type Restaurant } from '@/demo/data';
import { t } from '@/lib/i18n';

const PLEA_MAX = 280;
const LINE = 32;
const LINES = 8;
const CORNER = 40;

type LotPaperProps = {
  round: number;
  restaurant: Restaurant;
  plea: string;
  /** Ohne `onChange` ist der Zettel nur zum Lesen, so fällt er in den Topf. */
  onChange?: (plea: string) => void;
  swap?: { label: string; onPress: () => void };
  missing?: boolean;
};

/** Das Los als Zettel mit umgeknickter Ecke und Linien für das Plädoyer. */
export function LotPaper({ round, restaurant, plea, onChange, swap, missing = false }: LotPaperProps) {
  const { colors, shadows } = useTheme();
  const writing = [textStyles.voice, { minHeight: LINE * LINES, padding: 0, paddingTop: 2, fontSize: 20, lineHeight: LINE, color: colors.text }];
  return (
    <View style={{ gap: 14, paddingTop: 22, paddingHorizontal: 20, paddingBottom: 16, borderRadius: 22, backgroundColor: colors.surface, boxShadow: shadows.hero }}>
      <View style={{ position: 'absolute', top: 0, right: 0, width: CORNER, height: CORNER, backgroundColor: colors.bg }}>
        <View style={{ width: CORNER, height: CORNER, borderBottomLeftRadius: 12, backgroundImage: `linear-gradient(45deg, ${colors.fill} 50%, ${colors.bg} 50%)` }} />
      </View>
      <Col gap={6}>
        <Row gap={6}>
          <Icon name="lot" size={16} color="accent" />
          <Text v="over" color="accent">{t('Dein Los · Runde {round}', { round })}</Text>
        </Row>
        <Row gap={12}>
          <Col flex={1} gap={2}>
            <Name v="titleL" room={(screen) => screen - (swap ? 184 : 72)} accessibilityRole="header">{restaurant.name}</Name>
            <Where restaurant={restaurant} />
          </Col>
          {swap && <Button size={36} variant="soft" {...swap} />}
        </Row>
      </Col>
      <View>
        {Array.from({ length: LINES + 1 }, (_, i) => (
          <View key={i} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: i * LINE - 1, height: missing && i === 1 ? 2 : 1, backgroundColor: missing && i === 1 ? colors.danger : colors.line }} />
        ))}
        {onChange ? (
          <TextInput
            accessibilityLabel={t('Dein Plädoyer')}
            multiline
            maxLength={PLEA_MAX}
            placeholder={t('Mach uns Appetit!')}
            placeholderTextColor={colors.muted}
            selectionColor={colors.primary}
            value={plea}
            onChangeText={onChange}
            style={[writing, { textAlignVertical: 'top' }]}
          />
        ) : (
          <Text style={writing}>{plea}</Text>
        )}
      </View>
      <Row gap={8}>
        <Avatar person={person(ME)} size={28} />
        <Text v="labelS" style={{ flex: 1 }}>{ME}</Text>
        <Text v="bodyS" color="muted" style={{ fontVariant: ['tabular-nums'] }}>{plea.length} / {PLEA_MAX}</Text>
      </Row>
    </View>
  );
}
