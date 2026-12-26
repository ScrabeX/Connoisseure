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
import { t } from '@/lib/i18n';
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
    <HeroCard look="light" pill={t('Runde {round} · Sammeln', { round: group.round })} back={<IdeasBack />}>
      {mine && group.myLot ? (
        <>
          <Text v="display" accessibilityRole="header">{t('Dein Los ist drin.')}</Text>
          <Row align="flex-start" gap={12} style={{ padding: 14, borderRadius: 20, backgroundColor: colors.sunken }}>
            <Tile icon="lot" tone="accent" size={40} />
            <Col flex={1} gap={4}>
              <Text v="over" color="muted">{t('Dein Los')}</Text>
              <Text v="titleS">{findRestaurant(group.myLot.restaurantId).name}</Text>
              <Text v="voiceS">{t('„{text}“', { text: group.myLot.plea })}</Text>
            </Col>
          </Row>
        </>
      ) : isLastDay(group) ? (
        <Plain title={t('Nur noch heute!')} text={t('Der Topf schließt heute um {time}. {x}', { time: clock(group.deadline), x: group.rules.tickets > 0 ? t('Danach geht nur noch was mit Goldenem Ticket.') : t('Danach geht nichts mehr.') })} />
      ) : (
        <Plain title={t('Was kommt in den Topf?')} text={t('Reich ein Restaurant ein, das noch keiner von euch kennt – mit einem kurzen Plädoyer, warum es sein muss.')} />
      )}
      <Countdown key={group.deadline.getTime() - group.now.getTime()} group={group} />
      <Row gap={12} style={{ flexWrap: 'wrap' }}>
        <AvatarStack people={people(group.members.filter((name) => !missing.includes(name)))} missing={people(missing)} size={28} />
        <Text><Bold>{t('{count} von {total}', { count, total })}</Bold> {missing.length === 1 && missing[0] === ME ? t('– nur du fehlst') : t('sind drin')}</Text>
      </Row>
      {mine ? (
        <Button size={48} variant="outline" icon="edit" label={t('Vorschlag ändern')} onPress={() => router.push('/propose/plea?change=1')} />
      ) : (
        <Button icon="plus" label={t('Vorschlag abgeben')} onPress={() => router.push('/propose')} />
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
  const inPot = group.lots.length === 1 ? t('1 Los ist drin.') : t('{count} Lose sind drin.', { count: group.lots.length });

  if (group.phase === 'new') {
    return (
      <HeroCard look="light" pill={t('Neue Gruppe')}>
        <Plain
          title={t('Willkommen am Tisch.')}
          text={
            admin
              ? t('Noch läuft keine Runde. Lad Leute ein und starte, sobald mindestens {minimum} dabei sind.', { minimum: group.rules.minimum })
              : t('Noch läuft keine Runde. Sobald {boss} sie startet, kannst du ein Restaurant in den Topf werfen.', { boss })
          }
          mood="hungry"
        >
          {admin && (
            <Col gap={8}>
              <Button icon="play" label={t('Erste Runde starten')} onPress={() => (group.members.length < group.rules.minimum ? showToast(t('Ihr braucht mindestens {minimum} Leute. Lad noch jemanden ein.', { minimum: group.rules.minimum }), { icon: 'info' }) : router.push('/round/new'))} />
              <Button size={48} variant="text" icon="send" label={t('Leute einladen')} onPress={() => router.push('/group/invite')} />
            </Col>
          )}
        </Plain>
      </HeroCard>
    );
  }

  if (group.phase === 'paused') {
    const until = group.pausedUntil ? dayMonth(group.pausedUntil) : '';
    return (
      <HeroCard look="paused" pill={t('Runde {round} · pausiert', { round: group.round })} back={<LotBack group={group} />}>
        <Plain
          title={t('Kleine Pause.')}
          text={
            admin
              ? (until ? t('Angehalten bis {until} Die Frist steht still und läuft weiter, sobald ihr fortsetzt.', { until }) : t('Angehalten. Die Frist steht still und läuft weiter, sobald ihr fortsetzt.'))
              : (until ? t('{boss} hat die Runde bis {until} angehalten. Deine Lose bleiben im Topf, die Frist läuft danach weiter.', { boss, until }) : t('{boss} hat die Runde angehalten. Deine Lose bleiben im Topf, die Frist läuft danach weiter.', { boss }))
          }
          mood="sleeping"
        >
          {admin && <Button icon="play" label={t('Runde fortsetzen')} onPress={resumeRound} />}
        </Plain>
      </HeroCard>
    );
  }

  if (group.phase === 'voting') {
    const { moved } = group;
    const mine = moved?.by === ME;
    return (
      <HeroCard look="light" pill={t('Runde {round} · {x}', { round: group.round, x: moved ? t('Neuer Termin') : t('Topf zu') })} back={<LotBack group={group} low />}>
        {moved ? (
          <Plain title={mine ? t('Alle sind noch mal gefragt.') : t('Klappt es da auch?')} text={mine ? t('Du hast den Termin geändert. Die Zusagen von vorher zählen nicht mehr.') : t('{by} hat den Termin geändert. Die Zusagen von vorher zählen nicht mehr.', { by: moved.by })} />
        ) : (
          <Plain title={t('Bist du dabei?')} text={t('Ausgelost wird nur unter denen, die zusagen.')} />
        )}
      </HeroCard>
    );
  }

  if (group.phase === 'closed') {
    const late = waitingFor(group).includes(ME) && !group.sittingOut && group.rules.tickets > 0;
    return (
      <HeroCard look="light" pill={t('Runde {round} · Topf zu', { round: group.round })} back={<LotBack group={group} />}>
        {late ? (
          <Plain title={t('Zu spät? Fast.')} text={t('Die Frist ist vorbei. Mit deinem Goldenen Ticket kannst du noch nachreichen, solange nicht ausgelost ist.')} mood="sealed">
            <Col gap={8}>
              <Button variant="accent" icon="ticket" label={t('Mit Ticket nachreichen')} onPress={() => (group.ticketsLeft > 0 ? router.push('/ticket') : openOverlay(<NoTicketSheet />))} />
              <SitOutButton />
            </Col>
          </Plain>
        ) : (
          <Plain
            title={t('Der Topf ist zu.')}
            text={
              admin
                ? t('{inPot} Leg den Termin fürs Festmahl fest, dann können alle zu- oder absagen.', { inPot })
                : t('{inPot} Sobald {boss} den Termin festgelegt hat, sagt ihr zu oder ab. Ausgelost wird nur unter denen, die können.', { inPot, boss })
            }
            mood="sealed"
          >
            {admin && <Button icon="calendar" label={t('Termin festlegen')} onPress={() => router.push('/round/date')} />}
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
      <HeroCard look="light" pill={t('Festmahl {n} · Abgesagt', { n: group.done.length + 1 })} back={<LotBack group={group} />}>
        <Plain
          title={cancelled.noTable ? t('{restaurant} hat keinen Tisch.', { restaurant }) : mine ? t('Du hast abgesagt.') : t('{by} hat abgesagt.', { by: cancelled.by })}
          text={t('{restaurant} fällt aus, {x} ist wieder im Topf. {x2}', { restaurant, x: mine ? t('dein Los') : t('das Los von {by}', { by: cancelled.by }), x2: admin ? t('Jetzt wird neu ausgelost.') : t('{boss} lost neu aus.', { boss }) })}
          mood="curious"
        >
          {admin && <Button variant="accent" icon="shuffle" label={t('Neu auslosen')} onPress={() => router.push('/round/draw')} />}
        </Plain>
      </HeroCard>
    );
  }
  return (
    <HeroCard look="light" pill={t('Runde {round} · {x}', { round: group.round, x: admin ? t('Bereit') : t('Gleich wird ausgelost') })} back={<LotBack group={group} />}>
      {admin ? (
        <Plain title={t('Alles bereit zur Auslosung.')} text={t('{count}{x}. Die anderen schauen live zu.', { count: plural(inPlay(group).length, t('Los'), t('Lose')), x: group.rules.planned ? t(' von allen, die {day} dabei sind', { day: shortDay(group.date) }) : t(' im Spiel') })} mood="curious">
          <Button variant="accent" icon="shuffle" label={t('Jetzt auslosen')} onPress={() => router.push('/round/draw')} />
        </Plain>
      ) : (
        <Plain
          title={t('Gleich geht’s los.')}
          text={t('Alle Lose sind drin, {count} von {count2} haben für {day} zugesagt. {boss} startet die Auslosung.', { count: coming.length, count2: group.members.length, day: shortDay(group.date), boss })}
          mood="curious"
        >
          <Row gap={12} style={{ flexWrap: 'wrap' }}>
            <AvatarStack people={people(coming)} missing={people(group.no)} size={28} />
            <Text><Bold>{coming.length}</Bold>{t(' dabei · {count} kann nicht', { count: group.no.length })}</Text>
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
      label={t('Ohne Vorschlag mitessen')}
      onPress={() => {
        sitOut();
        showToast(t('Alles klar, du isst einfach mit.'));
      }}
    />
  );
}
