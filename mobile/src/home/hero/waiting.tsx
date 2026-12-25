import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { AvatarStack } from '@/components/avatar';
import { Button } from '@/components/button';
import { Tile } from '@/components/card';
import { Col, Row } from '@/components/layout';
import { openOverlay, showToast } from '@/components/overlay';
import { Pott, type PottMood } from '@/components/pott';
import { Bold, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { ME, people } from '@/demo/data';
import { clock, dayMonth, shortDay } from '@/demo/dates';
import { findRestaurant, inPlay, isAdmin, isLastDay, resumeRound, sitOut, waitingFor, type Group } from '@/demo/store';
import { plural } from '@/lib/format';
import { NoTicketSheet } from '@/sheets/no-ticket';
import { Countdown } from '../countdown';
import { IdeasBack, LotBack } from './back';
import { HeroCard } from './card';

/** Titel, ein Satz und vielleicht Pott: so sehen alle ruhigen Phasen aus. */
function Plain({ title, text, mood, children }: { title: string; text?: string; mood?: PottMood; children?: ReactNode }) {
  return (
    <>
      <Col gap={12}>
        <Text v="display" accessibilityRole="header">{title}</Text>
        {text && <Text color="muted">{text}</Text>}
      </Col>
      {mood && <View style={{ alignItems: 'center' }}><Pott mood={mood} size={116} /></View>}
      {children}
    </>
  );
}

/** Solange Vorschläge gesammelt werden. */
export function Collecting({ group }: { group: Group }) {
  const { colors } = useTheme();
  const router = useRouter();
  const missing = waitingFor(group);
  const mine = group.lots.includes(ME);
  const total = group.members.length;
  const count = total - missing.length;

  return (
    <HeroCard look="light" pill={`Runde ${group.round} · Sammeln`} back={<IdeasBack />}>
      {mine && group.myLot ? (
        <>
          <Text v="display" accessibilityRole="header">Dein Los ist drin.</Text>
          <Row align="flex-start" gap={12} style={{ padding: 14, borderRadius: 20, backgroundColor: colors.sunken }}>
            <Tile icon="lot" tone="accent" size={40} />
            <Col flex={1} gap={4}>
              <Text v="over" color="muted">Dein Los</Text>
              <Text v="titleS">{findRestaurant(group.myLot.restaurantId).name}</Text>
              <Text v="voiceS">„{group.myLot.plea}“</Text>
            </Col>
          </Row>
        </>
      ) : isLastDay(group) ? (
        <Plain title="Nur noch heute!" text={`Der Topf schließt heute um ${clock(group.deadline)}. ${group.rules.tickets > 0 ? 'Danach geht nur noch was mit Goldenem Ticket.' : 'Danach geht nichts mehr.'}`} />
      ) : (
        <Plain title="Was kommt in den Topf?" text="Reich ein Restaurant ein, das noch keiner von euch kennt – mit einem kurzen Plädoyer, warum es sein muss." />
      )}
      <Countdown key={group.deadline.getTime() - group.now.getTime()} group={group} />
      <Row gap={12} style={{ flexWrap: 'wrap' }}>
        <AvatarStack people={people(group.members.filter((name) => !missing.includes(name)))} missing={people(missing)} size={28} />
        <Text><Bold>{count} von {total}</Bold> {missing.length === 1 && missing[0] === ME ? '– nur du fehlst' : 'sind drin'}</Text>
      </Row>
      {mine ? (
        <Button size={48} variant="outline" icon="edit" label="Vorschlag ändern" onPress={() => router.push('/propose/plea?change=1')} />
      ) : (
        <Button icon="plus" label="Vorschlag abgeben" onPress={() => router.push('/propose')} />
      )}
    </HeroCard>
  );
}

/** Alles zwischen den Festmahlen: neue Gruppe, Pause, Termin suchen, bereit zur Auslosung. */
export function Waiting({ group }: { group: Group }) {
  const router = useRouter();
  const admin = isAdmin(group);
  // Nur für Mitglieder, da ist man selbst kein Admin.
  const [boss] = group.admins;
  const inPot = `${plural(group.lots.length, 'Los', 'Lose')} ${group.lots.length === 1 ? 'ist' : 'sind'} drin.`;

  if (group.phase === 'new') {
    return (
      <HeroCard look="light" pill="Neue Gruppe">
        <Plain
          title="Willkommen am Tisch."
          text={
            admin
              ? `Noch läuft keine Runde. Lad Leute ein und starte, sobald mindestens ${group.rules.minimum} dabei sind.`
              : `Noch läuft keine Runde. Sobald ${boss} sie startet, kannst du ein Restaurant in den Topf werfen.`
          }
          mood="hungry"
        >
          {admin && (
            <Col gap={8}>
              <Button icon="play" label="Erste Runde starten" onPress={() => (group.members.length < group.rules.minimum ? showToast(`Ihr braucht mindestens ${group.rules.minimum} Leute. Lad noch jemanden ein.`, { icon: 'info' }) : router.push('/round/new'))} />
              <Button size={48} variant="text" icon="send" label="Leute einladen" onPress={() => router.push('/group/invite')} />
            </Col>
          )}
        </Plain>
      </HeroCard>
    );
  }

  if (group.phase === 'paused') {
    const until = group.pausedUntil ? dayMonth(group.pausedUntil) : '';
    return (
      <HeroCard look="paused" pill={`Runde ${group.round} · pausiert`} back={<LotBack group={group} />}>
        <Plain
          title="Kleine Pause."
          text={
            admin
              ? `Angehalten${until ? ` bis ${until}` : '.'} Die Frist steht still und läuft weiter, sobald ihr fortsetzt.`
              : `${boss} hat die Runde${until && ` bis ${until}`} angehalten. Deine Lose bleiben im Topf, die Frist läuft danach weiter.`
          }
          mood="sleeping"
        >
          {admin && <Button icon="play" label="Runde fortsetzen" onPress={resumeRound} />}
        </Plain>
      </HeroCard>
    );
  }

  if (group.phase === 'voting') {
    const { moved } = group;
    const mine = moved?.by === ME;
    return (
      <HeroCard look="light" pill={`Runde ${group.round} · ${moved ? 'Neuer Termin' : 'Topf zu'}`} back={<LotBack group={group} low />}>
        {moved ? (
          <Plain title={mine ? 'Alle sind noch mal gefragt.' : 'Klappt es da auch?'} text={`${mine ? 'Du hast' : `${moved.by} hat`} den Termin geändert. Die Zusagen von vorher zählen nicht mehr.`} />
        ) : (
          <Plain title="Bist du dabei?" text="Ausgelost wird nur unter denen, die zusagen." />
        )}
      </HeroCard>
    );
  }

  if (group.phase === 'closed') {
    const late = waitingFor(group).includes(ME) && !group.sittingOut && group.rules.tickets > 0;
    return (
      <HeroCard look="light" pill={`Runde ${group.round} · Topf zu`} back={<LotBack group={group} />}>
        {late ? (
          <Plain title="Zu spät? Fast." text="Die Frist ist vorbei. Mit deinem Goldenen Ticket kannst du noch nachreichen, solange nicht ausgelost ist." mood="sealed">
            <Col gap={8}>
              <Button variant="accent" icon="ticket" label="Mit Ticket nachreichen" onPress={() => (group.ticketsLeft > 0 ? router.push('/ticket') : openOverlay(<NoTicketSheet />))} />
              <SitOutButton />
            </Col>
          </Plain>
        ) : (
          <Plain
            title="Der Topf ist zu."
            text={
              admin
                ? `${inPot} Leg den Termin fürs Festmahl fest, dann können alle zu- oder absagen.`
                : `${inPot} Sobald ${boss} den Termin festgelegt hat, sagt ihr zu oder ab. Ausgelost wird nur unter denen, die können.`
            }
            mood="sealed"
          >
            {admin && <Button icon="calendar" label="Termin festlegen" onPress={() => router.push('/round/date')} />}
          </Plain>
        )}
      </HeroCard>
    );
  }

  // Bereit zur Auslosung, vielleicht nach einer Absage.
  const { cancelled } = group;
  const coming = group.members.filter((name) => group.yes.includes(name));
  if (cancelled) {
    const mine = cancelled.by === ME;
    const restaurant = findRestaurant(cancelled.restaurantId).name;
    return (
      <HeroCard look="light" pill={`Festmahl ${group.done.length + 1} · Abgesagt`} back={<LotBack group={group} />}>
        <Plain
          title={cancelled.noTable ? `${restaurant} hat keinen Tisch.` : mine ? 'Du hast abgesagt.' : `${cancelled.by} hat abgesagt.`}
          text={`${restaurant} fällt aus, ${mine ? 'dein Los' : `das Los von ${cancelled.by}`} ist wieder im Topf. ${admin ? 'Jetzt wird neu ausgelost.' : `${boss} lost neu aus.`}`}
          mood="curious"
        >
          {admin && <Button variant="accent" icon="shuffle" label="Neu auslosen" onPress={() => router.push('/round/draw')} />}
        </Plain>
      </HeroCard>
    );
  }
  return (
    <HeroCard look="light" pill={`Runde ${group.round} · ${admin ? 'Bereit' : 'Gleich wird ausgelost'}`} back={<LotBack group={group} />}>
      {admin ? (
        <Plain title="Alles bereit zur Auslosung." text={`${plural(inPlay(group).length, 'Los', 'Lose')}${group.rules.planned ? ` von allen, die ${shortDay(group.date)} dabei sind` : ' im Spiel'}. Die anderen schauen live zu.`} mood="curious">
          <Button variant="accent" icon="shuffle" label="Jetzt auslosen" onPress={() => router.push('/round/draw')} />
        </Plain>
      ) : (
        <Plain
          title="Gleich geht’s los."
          text={`Alle Lose sind drin, ${coming.length} von ${group.members.length} haben für ${shortDay(group.date)} zugesagt. ${boss} startet die Auslosung.`}
          mood="curious"
        >
          <Row gap={12} style={{ flexWrap: 'wrap' }}>
            <AvatarStack people={people(coming)} missing={people(group.no)} size={28} />
            <Text><Bold>{coming.length}</Bold> dabei · {group.no.length} kann nicht</Text>
          </Row>
        </Plain>
      )}
    </HeroCard>
  );
}

function SitOutButton() {
  return (
    <Button
      size={48}
      variant="text"
      label="Ohne Vorschlag mitessen"
      onPress={() => {
        sitOut();
        showToast('Alles klar, du isst einfach mit.');
      }}
    />
  );
}
