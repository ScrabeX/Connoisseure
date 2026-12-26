import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { CalendarLeaf } from '@/components/calendar-leaf';
import { Col, Row } from '@/components/layout';
import { openOverlay, showToast } from '@/components/overlay';
import { Pott } from '@/components/pott';
import { Name, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { ME, person, possessive } from '@/demo/data';
import { clock, longDay } from '@/demo/dates';
import { leavesApp } from '@/demo/only';
import { answerDate, findRestaurant, isAdmin, type Group } from '@/demo/store';
import { t } from '@/lib/i18n';
import { NotPossibleSheet, VetoSheet } from '@/sheets/not-possible';
import { TableSheet } from '@/sheets/table';
import { ContactBack, LotBack } from './back';
import { HeroCard } from './card';

function DateBox({ title, text, date }: { title: string; text: string; date: Date }) {
  return (
    <Row gap={14} style={{ padding: 14, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.10)' }}>
      <CalendarLeaf date={date} />
      <Col gap={2} flex={1}>
        <Text v="labelL" color="onDark">{title}</Text>
        <Text v="bodyS" color="onDarkMuted">{text}</Text>
      </Col>
    </Row>
  );
}

/** Das Restaurant steht fest, bis das Festmahl beginnt. */
export function Drawn({ group }: { group: Group }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { drawn, veto, phase, date } = group;
  if (!drawn) return null;
  const mine = drawn.by === ME;
  const restaurant = findRestaurant(drawn.restaurantId);
  const number = t('Festmahl {n} von {count}', { n: group.done.length + 1, count: group.members.length });

  if (veto?.state === 'accepted') {
    return (
      <HeroCard look="green" pill={t('Ausgelost · Ersatz nötig')} back={<LotBack group={group} />}>
        <View style={{ alignSelf: 'center', width: 128, height: 128, borderRadius: 64, boxShadow: '0 0 0 10px rgba(255,255,255,0.10)', backgroundColor: '#DCEBDD', alignItems: 'center', justifyContent: 'center' }}>
          <Pott mood="skeptical" size={100} />
        </View>
        <Col gap={12}>
          <Name v="display" room={(screen) => screen - 80} color="onDark" accessibilityRole="header">{t('{name} ist raus.', { name: restaurant.name })}</Name>
          <Text color="onDarkMuted">
            {mine
              ? t('Die Mehrheit sagt: {name} soll es nicht werden. Nenn ein anderes Restaurant, du organisierst weiter.', { name: restaurant.name })
              : t('Die Mehrheit unterstützt das Veto. {by} nennt jetzt einen anderen Vorschlag und bleibt dran.', { by: drawn.by })}
          </Text>
        </Col>
        {mine && <Button variant="accent" icon="plus" label={t('Ersatz nennen')} onPress={() => router.push('/propose?replace=1')} />}
      </HeroCard>
    );
  }

  const voting = veto?.state === 'open';
  const pill = voting ? t('Ausgelost · Abstimmung läuft') : phase === 'booked' ? t('Tisch steht · {number}', { number }) : phase === 'today' ? t('Heute · {number}', { number }) : t('Ausgelost · {number}', { number });
  const voice = phase === 'today' ? t('Heute ist es so weit.') : phase === 'booked' ? (mine ? t('Du hast reserviert.') : t('{by} hat reserviert.', { by: drawn.by })) : mine ? t('Du bist dran.') : t('{by} ist dran.', { by: drawn.by });

  const absent = group.no.includes(ME);
  const changeMind = () => {
    if (mine) return openOverlay(<NotPossibleSheet />);
    answerDate(absent);
    showToast(absent ? t('Schön, du bist wieder dabei.') : t('Du bist abgemeldet. {by} weiß Bescheid.', { by: drawn.by }));
  };

  return (
    <HeroCard look="green" pill={pill} back={<ContactBack group={group} />}>
      <Col gap={12}>
        <Row gap={10}>
          <View style={{ borderRadius: 22, borderWidth: 2, borderColor: colors.accentOnDark }}><Avatar person={person(drawn.by)} size={36} /></View>
          <Text v="voiceL" color="accentOnDark" style={{ flex: 1 }}>{voice}</Text>
        </Row>
        <Col gap={4}>
          <Name v="display" room={(screen) => screen - 80} color="onDark" accessibilityRole="header">{restaurant.name}</Name>
          <Text v="bodyS" color="onDarkMuted">{restaurant.area} · {restaurant.street.replace(/ \d+\w?$/, '')}</Text>
        </Col>
      </Col>

      {voting ? null : phase === 'drawn' ? (
        <>
          <Col gap={6}>
            <Text v="over" color="onDarkMuted">{t('{x} Plädoyer', { x: mine ? t('Dein') : possessive(drawn.by) })}</Text>
            <Text v="voice" color="onDark">{t('„{text}“', { text: drawn.plea })}</Text>
          </Col>
          <Col gap={6} style={{ padding: 16, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.10)' }}>
            {mine ? (
              <Row gap={8}>
                <Button size={36} variant="outlineDark" icon="phone" label={t('Anrufen')} onPress={() => leavesApp(t('die Telefon-App'))} />
                <Button size={36} variant="outlineDark" icon="web" label="Website" onPress={() => leavesApp(t('die Website'))} />
              </Row>
            ) : (
              <>
                <Text v="label" color="onDark">{t('{by} kümmert sich um den Tisch.', { by: drawn.by })}</Text>
                <Text v="bodyS" color="onDarkMuted">{t('Sobald alles bestätigt ist, steht hier der Termin.')}</Text>
              </>
            )}
          </Col>
          <Col gap={8}>
            {mine && <Button variant="accent" icon="table" label={t('Tisch bestätigen')} onPress={() => openOverlay(<TableSheet />)} />}
            <Button variant="outlineDark" icon={mine ? undefined : 'ban'} label={t('Geht nicht?')} onPress={() => openOverlay(mine ? <NotPossibleSheet /> : <VetoSheet />)} />
          </Col>
        </>
      ) : phase === 'booked' ? (
        <>
          <DateBox date={date} title={longDay(date)} text={t('{time} Uhr · Tisch reserviert', { time: clock(date) })} />
          {veto?.state !== 'rejected' && (
            <Col gap={8}>
              <Button variant="accent" icon="calendar" label={t('In den Kalender')} onPress={() => leavesApp(t('dein Kalender'))} />
              <Button variant="outlineDark" label={absent ? t('Ich kann doch') : t('Ich kann nicht')} onPress={changeMind} />
            </Col>
          )}
        </>
      ) : (
        <>
          <DateBox date={date} title={t('Heute, {time} Uhr', { time: clock(date) })} text={t('{n} sind dabei · Tisch auf {by}', { n: group.yes.length || group.members.length, by: drawn.by })} />
          <Col gap={8}>
            {(mine || isAdmin(group)) && <Button variant="accent" icon="play" label={t('Festmahl beginnen')} onPress={() => router.push('/feast/start')} />}
            <Button variant="outlineDark" icon="pin" label={t('Wegbeschreibung')} onPress={() => leavesApp(t('die Karten-App'))} />
            {!mine && <Text v="bodyS" color="onDarkMuted" center style={{ marginTop: 4 }}>{t('Starten können {by} und alle Admins.', { by: drawn.by })}</Text>}
          </Col>
        </>
      )}
    </HeroCard>
  );
}
