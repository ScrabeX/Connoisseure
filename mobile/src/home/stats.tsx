import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Card, EmptyState } from '@/components/card';
import { Facts } from '@/components/fact';
import { Chip } from '@/components/field';
import { Col, Row } from '@/components/layout';
import { Podium } from '@/components/podium';
import { Pott } from '@/components/pott';
import { Fill } from '@/components/score-board';
import { Swap } from '@/components/swap';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { called, ME, nameOf, person, usualScore } from '@/demo/data';
import { allFeasts, bestPickers } from '@/demo/history';
import { average, useGroup } from '@/demo/store';
import { formatScore } from '@/lib/format';
import { t } from '@/lib/i18n';

/** „Statistik“ der Gruppe, für alle Runden oder nur die laufende. */
export function Stats() {
  const { colors } = useTheme();
  const router = useRouter();
  const group = useGroup();
  const [onlyCurrent, setOnlyCurrent] = useState(false);
  const feasts = allFeasts(group).filter((feast) => !onlyCurrent || feast.round === group.round);
  const pickers = bestPickers(feasts);
  const place = pickers.findIndex((picker) => picker.name === ME) + 1;
  const top = [...feasts].sort((a, b) => b.score - a.score).slice(0, 3);

  return (
    <>
      <Row gap={8} accessibilityLabel={t('Zeitraum')}>
        <Chip label={t('Alle Runden')} selected={!onlyCurrent} onPress={() => setOnlyCurrent(false)} />
        <Chip label={t('Nur Runde {round}', { round: group.round })} selected={onlyCurrent} onPress={() => setOnlyCurrent(true)} />
      </Row>
      <Swap id={String(onlyCurrent)} at={Number(onlyCurrent)} style={{ gap: 16 }}>
        {feasts.length === 0 ? (
          <EmptyState mood="critical" title={t('Noch keine Zahlen')} text={t('Die Statistik startet mit dem ersten abgeschlossenen Festmahl.')} />
        ) : (
          <>
            <Facts
              items={[
                [formatScore(average(feasts.map((feast) => feast.score))), t('Gruppenschnitt')],
                [String(feasts.length), feasts.length === 1 ? t('Besuch') : t('Besuche')],
                [place ? t('{place}.', { place }) : '–', t('Dein Platz')],
              ]}
            />
            <Card gap={10}>
              <Text v="titleS" accessibilityRole="header">{t('Wer sucht am besten aus?')}</Text>
              <Text v="bodyS" color="muted">{t('Schnitt der Restaurants, die jemand vorgeschlagen hat und die ausgelost wurden.')}</Text>
              <Col gap={4}>
                {pickers.map(({ name, score }, i) => (
                  <Row key={name} gap={10} style={{ minHeight: 32 }}>
                    <Avatar person={person(name)} size={28} />
                    <Text v={name === ME ? 'labelS' : 'bodyS'} style={{ width: 72 }}>{nameOf(name)}</Text>
                    <View style={{ flex: 1, height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.fill }}>
                      <Fill share={score / 5} order={i} color={name === ME ? 'accent' : 'primary'} />
                    </View>
                    <Text v="numberM" style={{ width: 30, textAlign: 'right', fontSize: 15 }}>{formatScore(score)}</Text>
                  </Row>
                ))}
              </Col>
            </Card>
            <Card gap={2} style={{ paddingTop: 10, paddingHorizontal: 14, paddingBottom: 0, overflow: 'hidden' }}>
              <Text v="titleS" accessibilityRole="header">Top 3</Text>
              <Podium small feasts={top} onOpen={(feast) => router.push(`/feast/${feast.id}`)} />
            </Card>
            {!onlyCurrent && <Strictness names={group.members} />}
          </>
        )}
      </Swap>
    </>
  );
}

// Die Skala geht von 2,5 bis 5.
const at = (score: number) => `${((score - 2.5) / 2.5) * 100}%` as const;
const lines = [3, 4, 5];

function Strictness({ names }: { names: string[] }) {
  const { colors } = useTheme();
  const strictest = [...names].sort((a, b) => usualScore(a) - usualScore(b));
  return (
    <Card gap={12} style={{ paddingHorizontal: 18 }}>
      <Row gap={12}>
        <Col gap={4} flex={1}>
          <Text v="titleS" accessibilityRole="header">{t('Wer bewertet wie streng?')}</Text>
          <Text v="bodyS" color="muted">{t('Durchschnitt der Noten, die jede Person vergibt')}</Text>
        </Col>
        <Pott mood="critical" size={60} />
      </Row>
      <View>
        <Row justify="space-between" style={{ height: 24, marginLeft: 68, marginRight: 40 }}>
          <Text v="voiceS" color="muted" style={{ fontSize: 13 }}>{t('← streng')}</Text>
          <Text v="voiceS" color="muted" style={{ fontSize: 13 }}>{t('gnädig →')}</Text>
        </Row>
        {strictest.map((name) => {
          const mine = name === ME;
          const score = usualScore(name);
          return (
            <Row key={name} gap={10} style={{ height: 40 }} accessible accessibilityLabel={`${called(name)}: ${formatScore(score)}`}>
              <Text v={mine ? 'labelS' : 'caption'} style={{ width: 58, fontSize: 14 }}>{called(name)}</Text>
              <View style={{ flex: 1, height: 40 }}>
                {lines.map((line) => <View key={line} style={{ position: 'absolute', left: at(line), width: 1, height: 40, backgroundColor: colors.line }} />)}
                <View style={{ position: 'absolute', left: 0, right: 0, top: 19, height: 2, borderRadius: 1, backgroundColor: colors.line }} />
                <View
                  style={{
                    position: 'absolute', left: at(score), top: 11, width: 18, height: 18, marginLeft: -9, borderRadius: 9, borderWidth: 1, borderColor: colors[mine ? 'accentPressed' : 'primary'],
                    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface,
                  }}
                >
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors[mine ? 'accent' : 'primary'] }} />
                </View>
              </View>
              <Text v="numberM" style={{ width: 30, textAlign: 'right' }}>{formatScore(score)}</Text>
            </Row>
          );
        })}
        <View style={{ height: 18, marginLeft: 68, marginRight: 40 }}>
          {lines.map((line) => <Text key={line} v="tab" color="muted" center style={{ position: 'absolute', top: 4, left: at(line), width: 30, marginLeft: -15 }}>{formatScore(line)}</Text>)}
        </View>
      </View>
    </Card>
  );
}
