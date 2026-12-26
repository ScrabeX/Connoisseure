import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { Col, Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { Podium } from '@/components/podium';
import { Pott } from '@/components/pott';
import { Screen } from '@/components/screen';
import { Score } from '@/components/stars';
import { Name, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { byWhom, called, type Feast } from '@/demo/data';
import { sampleText } from '@/demo/sample-text';
import { average, findRestaurant, useGroup } from '@/demo/store';
import { formatScore, plural } from '@/lib/format';
import { t } from '@/lib/i18n';

export default function RoundScreen() {
  const { colors, shadows } = useTheme();
  const router = useRouter();
  const { no } = useLocalSearchParams<{ no: string }>();
  const { rounds } = useGroup();
  const round = rounds.find((item) => item.no === Number(no));
  if (!round) return null;
  const open = (feast: Feast) => router.push(`/feast/${feast.id}`);
  const facts = [
    { value: formatScore(average(round.feasts.map((feast) => feast.score))), label: t('Schnitt'), text: plural(round.feasts.length, t('Festmahl'), t('Festmahle')) },
    { value: formatScore(round.strictest.score), label: t('Strengste Kritik'), text: called(round.strictest.name) },
    { value: String(round.photos.count), label: t('Meiste Fotos'), text: called(round.photos.name) },
  ];
  return (
    <Screen title={t('Runde {no}', { no: round.no })} top={4}>
      <View style={{ gap: 28, paddingTop: 24, paddingHorizontal: 20, borderRadius: 28, backgroundColor: colors.heroCopper, boxShadow: shadows.hero }}>
        <Row gap={12} justify="space-between">
          <Col gap={6} flex={1}>
            <Name v="titleL" room={(screen) => screen - 180} color="onDark" accessibilityRole="header">{t('{name} holt Runde {no}', { name: findRestaurant(round.feasts[0].restaurantId).name, no: round.no })}</Name>
            <Text v="bodyS" color="onDark">{sampleText(round.longDates ?? round.dates)}</Text>
          </Col>
          <View style={{ width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
            <Pott mood="partying" size={80} />
          </View>
        </Row>
        <Podium feasts={round.feasts.slice(0, 3)} onOpen={open} />
      </View>
      {round.feasts.length > 3 && (
        <List inset={0}>
          {round.feasts.slice(3).map((feast, i) => (
            <ListRow
              key={feast.id}
              strong
              leading={<Text v="numberM" color="muted" style={{ width: 16 }}>{i + 4}</Text>}
              title={findRestaurant(feast.restaurantId).name}
              subtitle={`${byWhom(feast.by)} · ${sampleText(feast.date)}`}
              trailing={<Score value={feast.score} plain />}
              onPress={() => open(feast)}
            />
          ))}
        </List>
      )}
      <Col gap={12}>
        <Text v="titleS" accessibilityRole="header">{t('Sonst noch')}</Text>
        <Row gap={8} align="stretch">
          {facts.map(({ value, label, text }) => (
            <View key={label} style={{ flex: 1, gap: 4, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 20, backgroundColor: colors.surface, boxShadow: shadows.card }}>
              <Text v="numberL">{value}</Text>
              <Text v="labelS" style={{ flex: 1 }}>{label}</Text>
              <Text v="bodyS" color="muted">{text}</Text>
            </View>
          ))}
        </Row>
      </Col>
    </Screen>
  );
}
