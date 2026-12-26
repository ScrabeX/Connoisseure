import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Button } from '@/components/button';
import { Col, Row } from '@/components/layout';
import { Pott } from '@/components/pott';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { byWhom, called, ME } from '@/demo/data';
import { findRestaurant, isAdmin, type Group } from '@/demo/store';
import { formatScore, inWords } from '@/lib/format';
import { t } from '@/lib/i18n';
import { LotBack } from './back';
import { HeroCard } from './card';

function Medal() {
  const { colors } = useTheme();
  return (
    <Svg width={52} height={52} viewBox="0 0 52 52">
      <Path d="M18 30L12 50l7-4 4 5 4-17z" fill={colors.primary} />
      <Path d="M34 30l6 20-7-4-4 5-4-17z" fill={colors.primaryPressed} />
      <Circle cx={26} cy={22} r={17} fill={colors.accent} />
      <Circle cx={26} cy={22} r={12} fill="none" stroke={colors.onAccent} strokeWidth={1.5} strokeDasharray="2 2.5" />
      <Path d="M26 14.5l2.2 4.5 5 .7-3.6 3.5.85 4.9L26 25.8l-4.45 2.3.85-4.9-3.6-3.5 5-.7z" fill={colors.onAccent} />
    </Svg>
  );
}
function RedLight() {
  const { colors } = useTheme();
  return (
    <Svg width={52} height={52} viewBox="0 0 52 52">
      <Path d="M7 24H3M45 24h4M13 11l-3-3M39 11l3-3M13 37l-3 3M39 37l3 3" stroke="#E07A55" strokeWidth={2.5} strokeLinecap="round" />
      <Rect x={12} y={14} width={28} height={20} rx={6} fill={colors.text} />
      <Rect x={16} y={18} width={20} height={12} rx={4} fill="#E07A55" />
      <Path d="M20 41h12" stroke={colors.text} strokeWidth={2.5} strokeLinecap="round" />
    </Svg>
  );
}
function Monocle() {
  const { colors } = useTheme();
  return (
    <Svg width={52} height={52} viewBox="0 0 52 52">
      <Circle cx={22} cy={21} r={13} fill={colors.accentSoft} stroke={colors.text} strokeWidth={3} />
      <Path d="M15 16a8 8 0 0 1 6-5" stroke={colors.surface} strokeWidth={2.5} strokeLinecap="round" fill="none" />
      <Path d="M32 30c4 6 2 11 9 16" stroke={colors.text} strokeWidth={1.8} strokeDasharray="2 2.5" fill="none" strokeLinecap="round" />
    </Svg>
  );
}

function Award({ picture, name, title, text, score }: { picture: ReactNode; name: string; title: string; text: string; score: number }) {
  const { colors } = useTheme();
  return (
    <Row gap={14} style={{ padding: 14, borderRadius: 20, backgroundColor: colors.surface }}>
      {picture}
      <Col gap={2} flex={1}>
        <Text v="voiceS" color="primary">{name}</Text>
        <Text v="titleS">{title}</Text>
        <Text v="bodyS" color="muted">{text}</Text>
      </Col>
      <Text v="numberL">{formatScore(score)}</Text>
    </Row>
  );
}

/** Die Runde ist durch: drei Auszeichnungen. */
export function Finished({ group }: { group: Group }) {
  const { colors } = useTheme();
  const router = useRouter();
  const [{ feasts, strictest }] = group.rounds;
  const [best, last] = [feasts[0], feasts[feasts.length - 1]];
  const evenings = inWords(feasts.length);
  return (
    <HeroCard look="copper" pill={t('Runde {round} · durch', { round: group.round })} back={<LotBack group={group} />}>
      <Col gap={8}>
        <Row gap={12} justify="space-between">
          <Text v="display" color="onDark" accessibilityRole="header" style={{ flex: 1 }}>{t('Der Topf ist leer.')}</Text>
          <View style={{ width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}><Pott mood="partying" size={80} /></View>
        </Row>
        <Text v="voice" color="onDark">{t('{n} {x}, ein Urteil. Die Auszeichnungen gehen an:', { n: evenings[0].toUpperCase() + evenings.slice(1), x: feasts.length === 1 ? t('Abend') : t('Abende') })}</Text>
      </Col>
      <Col gap={10}>
        <Award picture={<Medal />} name={t('Bestes Festmahl')} title={findRestaurant(best.restaurantId).name} text={t('vorgeschlagen {by}', { by: byWhom(best.by) })} score={best.score} />
        {last !== best && <Award picture={<RedLight />} name={t('Schlusslicht')} title={findRestaurant(last.restaurantId).name} text={t('vorgeschlagen {by}', { by: byWhom(last.by) })} score={last.score} />}
        <Award picture={<Monocle />} name={t('Strengste Kritik')} title={called(strictest.name)} text={strictest.name === ME ? t('vergibst im Schnitt') : t('vergibt im Schnitt')} score={strictest.score} />
      </Col>
      <Col gap={8}>
        {isAdmin(group) && <Button variant="ink" icon="play" label={t('Runde {n} starten', { n: group.round + 1 })} onPress={() => router.push('/round/new')} />}
        {isAdmin(group)
          ? <Button size={48} variant="textLight" label={t('Alle Ergebnisse')} onPress={() => router.push(`/round/${group.round}`)} />
          : <Button variant="ink" label={t('Alle Ergebnisse')} onPress={() => router.push(`/round/${group.round}`)} />}
      </Col>
    </HeroCard>
  );
}
