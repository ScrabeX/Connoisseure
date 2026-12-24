import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Card, EmptyState } from '@/components/card';
import { Chip } from '@/components/field';
import { Col, Row } from '@/components/layout';
import { Podium } from '@/components/podium';
import { Pott } from '@/components/pott';
import { Text } from '@/components/text';
import { colors, shadows } from '@/components/theme';
import { called, ME, person } from '@/demo/data';
import { allFeasts, bestPickers, strictness } from '@/demo/history';
import { average, useGroup } from '@/demo/store';
import { formatScore } from '@/lib/format';

/** „Statistik“ der Gruppe, für alle Runden oder nur die laufende. */
export function Stats() {
  const router = useRouter();
  const group = useGroup();
  const [onlyCurrent, setOnlyCurrent] = useState(false);
  const feasts = onlyCurrent ? group.done : allFeasts(group);
  const pickers = bestPickers(feasts);
  const place = pickers.findIndex((picker) => picker.name === ME) + 1;
  const top = [...feasts].sort((a, b) => b.score - a.score).slice(0, 3);

  return (
    <>
      <Row gap={8} accessibilityLabel="Zeitraum">
        <Chip label="Alle Runden" selected={!onlyCurrent} onPress={() => setOnlyCurrent(false)} />
        <Chip label={`Nur Runde ${group.round}`} selected={onlyCurrent} onPress={() => setOnlyCurrent(true)} />
      </Row>
      {feasts.length === 0 ? (
        <EmptyState mood="critical" title="Noch keine Zahlen" text="Die Statistik startet mit dem ersten abgeschlossenen Festmahl." />
      ) : (
        <>
          <Row gap={8} align="stretch">
            <Fact value={formatScore(average(feasts.map((feast) => feast.score)))} label="Gruppenschnitt" />
            <Fact value={String(feasts.length)} label={feasts.length === 1 ? 'Besuch' : 'Besuche'} />
            <Fact value={place ? `${place}.` : '–'} label="Dein Platz" />
          </Row>
          <Card gap={10}>
            <Text v="titleS" accessibilityRole="header">Wer sucht am besten aus?</Text>
            <Text v="bodyS" color="muted">Schnitt der Restaurants, die jemand vorgeschlagen hat und die ausgelost wurden.</Text>
            <Col gap={4}>
              {pickers.map(({ name, score }) => (
                <Row key={name} gap={10} style={{ minHeight: 32 }}>
                  <Avatar person={person(name)} size={28} />
                  <Text v={name === ME ? 'labelS' : 'bodyS'} style={{ width: 72 }}>{name}</Text>
                  <View style={{ flex: 1, height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.fill }}>
                    <View style={{ width: `${(score / 5) * 100}%`, height: 10, backgroundColor: name === ME ? colors.accent : colors.primary }} />
                  </View>
                  <Text v="numberM" style={{ width: 30, textAlign: 'right', fontSize: 15 }}>{formatScore(score)}</Text>
                </Row>
              ))}
            </Col>
          </Card>
          <View style={{ gap: 20, paddingTop: 20, paddingHorizontal: 20, borderRadius: 28, backgroundColor: colors.accent, boxShadow: shadows.hero }}>
            <Text v="titleM" color="onAccent" accessibilityRole="header">Eure Top 3</Text>
            <Podium feasts={top} height={136} onOpen={(feast) => router.push(`/feast/${feast.id}`)} />
          </View>
          {!onlyCurrent && <Strictness />}
        </>
      )}
    </>
  );
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, gap: 2, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.surface, boxShadow: shadows.card }}>
      <Text v="numberL">{value}</Text>
      <Text v="caption" color="muted" numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    </View>
  );
}

// Die Skala geht von 2,5 bis 5.
const at = (score: number) => `${((score - 2.5) / 2.5) * 100}%` as const;
const lines = [3, 4, 5];

function Strictness() {
  return (
    <Card gap={12} style={{ paddingHorizontal: 18 }}>
      <Row gap={12}>
        <Col gap={4} flex={1}>
          <Text v="titleS" accessibilityRole="header">Wer bewertet wie streng?</Text>
          <Text v="bodyS" color="muted">Durchschnitt der Noten, die jede Person vergibt</Text>
        </Col>
        <Pott mood="critical" size={60} />
      </Row>
      <View>
        <Row justify="space-between" style={{ height: 24, marginLeft: 68, marginRight: 40 }}>
          <Text v="voiceS" color="muted" style={{ fontSize: 13 }}>← streng</Text>
          <Text v="voiceS" color="muted" style={{ fontSize: 13 }}>gnädig →</Text>
        </Row>
        {strictness.map(([name, score]) => {
          const mine = name === ME;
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
