import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Segments } from '@/components/field';
import { Col, Row } from '@/components/layout';
import { OverPill } from '@/components/over-pill';
import { showToast } from '@/components/overlay';
import { Pott, type PottMood } from '@/components/pott';
import { Press } from '@/components/press';
import { Score } from '@/components/stars';
import { Swap } from '@/components/swap';
import { Bold, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { byWhom, listNames, ME, person } from '@/demo/data';
import { dayMonth } from '@/demo/dates';
import { sampleText } from '@/demo/sample-text';
import { findRestaurant, waitingFor, type Group } from '@/demo/store';
import { inWords } from '@/lib/format';
import { t } from '@/lib/i18n';

/** Ein Zettel im Topf: versiegelt, der eigene mit Rand, wer fehlt gestrichelt. */
function LotTile({ name, inPot, onPress }: { name: string; inPot: boolean; onPress?: () => void }) {
  const { colors, shadows } = useTheme();
  const me = name === ME;
  const open = !inPot;
  return (
    <Press
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress && 'button'}
      accessibilityLabel={`${me ? t('Du') : name}: ${inPot ? t('versiegelt') : t('noch offen')}`}
      style={[
        { flexGrow: 1, flexBasis: '21%', maxWidth: '23.6%', height: 100, gap: 6, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
        inPot ? { backgroundColor: colors.surface, boxShadow: shadows.card } : { borderWidth: 1.5, borderStyle: 'dashed', borderColor: me ? colors.primary : colors.lineStrong, backgroundColor: me ? colors.primarySoft : 'transparent' },
        inPot && me && { borderWidth: 2, borderColor: colors.accent },
      ]}
    >
      {inPot && (
        <View style={{ position: 'absolute', top: me ? -2 : 0, right: me ? -2 : 0, width: 18, height: 18, backgroundImage: `linear-gradient(225deg, ${colors.bg} 50%, ${me ? colors.accentSoft : colors.line} 50%)` }} />
      )}
      {open && !me ? (
        <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}><Text v="labelS" color="muted">{name.charAt(0)}</Text></View>
      ) : (
        <Avatar person={person(name)} size={32} />
      )}
      <Text v="labelS" color={open ? (me ? 'onPrimarySoft' : 'muted') : 'text'} numberOfLines={1} maxFontSizeMultiplier={1.3}>{me ? t('Du') : name}</Text>
      <Text v="caption" color={open && me ? 'onPrimarySoft' : 'muted'} numberOfLines={1} maxFontSizeMultiplier={1.2}>{inPot ? t('versiegelt') : me ? t('fehlst noch') : t('noch offen')}</Text>
    </Press>
  );
}

function potHead(group: Group): { mood: PottMood; line: string } | null {
  if (group.phase === 'collecting' && !group.lots.includes(ME)) {
    const count = group.lots.length;
    return { mood: 'hungry', line: count ? t(count === 1 ? 'Mmh, ein Los drin. Mehr!' : 'Mmh, {count} Lose drin. Mehr!', { count: inWords(count) }) : t('Leer. Ich habe Hunger!') };
  }
  if (group.phase === 'drawn' && group.drawn?.by === ME && !group.veto) return { mood: 'phoning', line: t('Ruf schnell an!') };
  return null;
}

export function PotSection({ group }: { group: Group }) {
  const { colors, shadows } = useTheme();
  const router = useRouter();
  const collecting = group.phase === 'collecting';
  const [tab, setTab] = useState<'pot' | 'drawn'>(collecting ? 'pot' : 'drawn');
  const missing = waitingFor(group).filter((name) => name !== group.drawn?.by);
  const others = missing.filter((name) => name !== ME);
  const head = potHead(group);
  const current = group.drawn && group.phase !== 'paused' ? group.drawn : null;
  const tiles = [...group.lots, ...(collecting ? missing.sort((a, b) => Number(b === ME) - Number(a === ME)) : [])];

  return (
    <Col gap={12} style={{ marginTop: 8 }}>
      <Row gap={10}>
        {head && <Pott mood={head.mood} size={64} />}
        <Col gap={4} flex={1}>
          <Text v="titleM" accessibilityRole="header">{t('Der Topf')}</Text>
          {head && <Text v="voiceS" color="muted">{t('„{text}“', { text: head.line })}</Text>}
        </Col>
      </Row>
      <Segments
        small
        value={tab}
        onChange={setTab}
        options={[{ value: 'pot', label: t('Im Topf · {count}', { count: group.lots.length }) }, { value: 'drawn', label: t('Ausgelost · {n}', { n: group.done.length + (current ? 1 : 0) }) }]}
      />
      <Swap id={tab} at={tab === 'pot' ? 0 : 1} style={{ gap: tab === 'pot' ? 12 : 8 }}>
        {tab === 'pot' ? (
          <>
            <Text v="bodyS" color="muted">{group.lots.length || collecting ? t('Alles verdeckt, bis ausgelost wird.') : t('Der Topf ist leer.')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {tiles.map((name) => {
                const inPot = group.lots.includes(name);
                const mine = name === ME && collecting ? () => router.push(inPot ? '/propose/plea?change=1' : '/propose') : undefined;
                return <LotTile key={name} name={name} inPot={inPot} onPress={mine} />;
              })}
            </View>
            {collecting && others.length > 0 && (
              <Row gap={12} style={{ minHeight: 44 }}>
                <Text v="bodyS" color="muted" style={{ flex: 1 }}><Bold style={{ color: colors.text }}>{listNames(others)}</Bold>{others.length === 1 ? t(' fehlt noch.') : t(' fehlen noch.')}</Text>
                <Button size={36} style={{ minHeight: 44 }} variant="outline" icon="bell" label={t('Anstupsen')} onPress={() => showToast(t(others.length === 1 ? '{names} wurde angestupst.' : '{names} wurden angestupst.', { names: listNames(others) }), { icon: 'nudge' })} />
              </Row>
            )}
          </>
        ) : (
          <>
            {group.done.length === 0 && !current && <Text v="bodyS" color="muted">{t('In dieser Runde wurde noch nichts ausgelost.')}</Text>}
            {group.done.map((feast, i) => (
              <Press
                key={feast.id}
                accessibilityRole="button"
                onPress={() => router.push(`/feast/${feast.id}`)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.surface, boxShadow: shadows.card }}
              >
                <Position value={i + 1} />
                <Col flex={1} gap={2}>
                  <Text v="labelL" numberOfLines={1}>{findRestaurant(feast.restaurantId).name}</Text>
                  <Text v="bodyS" color="muted">{byWhom(feast.by)} · {sampleText(feast.date)}</Text>
                </Col>
                <Score value={feast.score} />
              </Press>
            ))}
            {current && (
              <Row gap={12} style={{ minHeight: 68, paddingVertical: 11, paddingHorizontal: 13, borderRadius: 18, borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.surface }}>
                <Position value={group.done.length + 1} active />
                <Col flex={1} gap={2}>
                  <Text v="labelL" numberOfLines={1}>{findRestaurant(current.restaurantId).name}</Text>
                  <Text v="bodyS" color="muted">{byWhom(current.by)} · {group.phase === 'drawn' ? t('Termin offen') : dayMonth(group.date)}</Text>
                </Col>
                <OverPill label={t('Dran')} bg="accent" color="onAccent" />
              </Row>
            )}
          </>
        )}
      </Swap>
    </Col>
  );
}

function Position({ value, active = false }: { value: number; active?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.accentSoft : colors.sunken }}>
      <Text v="numberM" color={active ? 'onAccentSoft' : 'text'} style={{ fontSize: 15 }}>{value}</Text>
    </View>
  );
}
