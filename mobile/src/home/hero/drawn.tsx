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
  const number = `Festmahl ${group.done.length + 1} von ${group.members.length}`;

  if (veto?.state === 'accepted') {
    return (
      <HeroCard look="green" pill="Ausgelost · Ersatz nötig" back={<LotBack group={group} />}>
        <View style={{ alignSelf: 'center', width: 128, height: 128, borderRadius: 64, boxShadow: '0 0 0 10px rgba(255,255,255,0.10)', backgroundColor: '#DCEBDD', alignItems: 'center', justifyContent: 'center' }}>
          <Pott mood="skeptical" size={100} />
        </View>
        <Col gap={12}>
          <Name v="display" room={(screen) => screen - 80} color="onDark" accessibilityRole="header">{`${restaurant.name} ist raus.`}</Name>
          <Text color="onDarkMuted">
            {mine
              ? `Die Mehrheit sagt: ${restaurant.name} soll es nicht werden. Nenn ein anderes Restaurant, du organisierst weiter.`
              : `Die Mehrheit unterstützt das Veto. ${drawn.by} nennt jetzt einen anderen Vorschlag und bleibt dran.`}
          </Text>
        </Col>
        {mine && <Button variant="accent" icon="plus" label="Ersatz nennen" onPress={() => router.push('/propose?replace=1')} />}
      </HeroCard>
    );
  }

  const voting = veto?.state === 'open';
  const pill = voting ? 'Ausgelost · Abstimmung läuft' : phase === 'booked' ? `Tisch steht · ${number}` : phase === 'today' ? `Heute · ${number}` : `Ausgelost · ${number}`;
  const voice = phase === 'today' ? 'Heute ist es so weit.' : phase === 'booked' ? (mine ? 'Du hast reserviert.' : `${drawn.by} hat reserviert.`) : mine ? 'Du bist dran.' : `${drawn.by} ist dran.`;

  const absent = group.no.includes(ME);
  const changeMind = () => {
    if (mine) return openOverlay(<NotPossibleSheet />);
    answerDate(absent);
    showToast(absent ? 'Schön, du bist wieder dabei.' : `Du bist abgemeldet. ${drawn.by} weiß Bescheid.`);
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
            <Text v="over" color="onDarkMuted">{mine ? 'Dein' : possessive(drawn.by)} Plädoyer</Text>
            <Text v="voice" color="onDark">„{drawn.plea}“</Text>
          </Col>
          <Col gap={6} style={{ padding: 16, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.10)' }}>
            {mine ? (
              <Row gap={8}>
                <Button size={36} variant="outlineDark" icon="phone" label="Anrufen" onPress={() => leavesApp('die Telefon-App')} />
                <Button size={36} variant="outlineDark" icon="web" label="Website" onPress={() => leavesApp('die Website')} />
              </Row>
            ) : (
              <>
                <Text v="label" color="onDark">{drawn.by} kümmert sich um den Tisch.</Text>
                <Text v="bodyS" color="onDarkMuted">Sobald alles bestätigt ist, steht hier der Termin.</Text>
              </>
            )}
          </Col>
          <Col gap={8}>
            {mine && <Button variant="accent" icon="table" label="Tisch bestätigen" onPress={() => openOverlay(<TableSheet />)} />}
            <Button variant="outlineDark" icon={mine ? undefined : 'ban'} label="Geht nicht?" onPress={() => openOverlay(mine ? <NotPossibleSheet /> : <VetoSheet />)} />
          </Col>
        </>
      ) : phase === 'booked' ? (
        <>
          <DateBox date={date} title={longDay(date)} text={`${clock(date)} Uhr · Tisch reserviert`} />
          {veto?.state !== 'rejected' && (
            <Col gap={8}>
              <Button variant="accent" icon="calendar" label="In den Kalender" onPress={() => leavesApp('dein Kalender')} />
              <Button variant="outlineDark" label={absent ? 'Ich kann doch' : 'Ich kann nicht'} onPress={changeMind} />
            </Col>
          )}
        </>
      ) : (
        <>
          <DateBox date={date} title={`Heute, ${clock(date)} Uhr`} text={`${group.yes.length || group.members.length} sind dabei · Tisch auf ${drawn.by}`} />
          <Col gap={8}>
            {(mine || isAdmin(group)) && <Button variant="accent" icon="play" label="Festmahl beginnen" onPress={() => router.push('/feast/start')} />}
            <Button variant="outlineDark" icon="pin" label="Wegbeschreibung" onPress={() => leavesApp('die Karten-App')} />
            {!mine && <Text v="bodyS" color="onDarkMuted" center style={{ marginTop: 4 }}>Starten können {drawn.by} und alle Admins.</Text>}
          </Col>
        </>
      )}
    </HeroCard>
  );
}
