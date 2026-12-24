import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Avatar, AvatarStack } from '@/components/avatar';
import { Button, type ButtonProps } from '@/components/button';
import { CalendarLeaf } from '@/components/calendar-leaf';
import { Icon } from '@/components/icon';
import { Tile } from '@/components/card';
import { Col, Row } from '@/components/layout';
import { openOverlay, showToast } from '@/components/overlay';
import { Pott, type PottMood } from '@/components/pott';
import { BigScore, CategoryBars, OwnScore } from '@/components/score-board';
import { Bold, Text } from '@/components/text';
import { colors } from '@/components/theme';
import { byWhom, listNames, ME, people, person, possessive, totalScore } from '@/demo/data';
import { clock, dayMonth, longDay, shortDay } from '@/demo/dates';
import { averageScores } from '@/demo/history';
import { leavesApp } from '@/demo/only';
import { addPhoto, answerDate, average, currentReviews, findRestaurant, finishFeast, inPlay, isAdmin, isLastDay, resumeRound, sitOut, waitingFor, type Group } from '@/demo/store';
import { formatScore } from '@/lib/format';
import { NotPossibleSheet, VetoSheet } from '@/sheets/not-possible';
import { TableSheet } from '@/sheets/table';
import { FinishDialog } from '@/sheets/finish-dialog';
import { NoTicketSheet } from '@/sheets/no-ticket';
import { Countdown } from './countdown';
import { ContactBack, IdeasBack, LotBack } from './hero-back';
import { HeroCard } from './hero-card';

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

export function Hero({ group }: { group: Group }) {
  const { phase } = group;
  if (phase === 'collecting') return <Collecting group={group} />;
  if (phase === 'drawn' || phase === 'booked' || phase === 'today') return <Drawn group={group} />;
  if (phase === 'running') return <Running group={group} />;
  if (phase === 'finished') return <Finished group={group} />;
  return <Waiting group={group} />;
}

function Collecting({ group }: { group: Group }) {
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
        <Plain title="Nur noch heute!" text={`Der Topf schließt heute um ${clock(group.deadline)}. Danach geht nur noch was mit Goldenem Ticket.`} />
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

function Waiting({ group }: { group: Group }) {
  const router = useRouter();
  const admin = isAdmin(group);
  const boss = group.admins.find((name) => name !== ME) ?? 'Cerell';
  const inPot = group.lots.length;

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
    return (
      <HeroCard look="light" pill={`Runde ${group.round} · Topf zu`} back={<LotBack group={group} />}>
        <Plain title="Bist du dabei?" text="Ausgelost wird nur unter denen, die zusagen." />
      </HeroCard>
    );
  }

  if (group.phase === 'closed') {
    const late = waitingFor(group).includes(ME) && !group.sittingOut;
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
                ? `${inPot} ${inPot === 1 ? 'Los ist' : 'Lose sind'} drin. Leg den Termin fürs Festmahl fest, dann können alle zu- oder absagen.`
                : `${inPot} Lose sind drin. Sobald ${boss} den Termin festgelegt hat, sagt ihr zu oder ab. Ausgelost wird nur unter denen, die können.`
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
    return (
      <HeroCard look="light" pill={`Festmahl ${group.done.length + 1} · Abgesagt`} back={<LotBack group={group} />}>
        <Plain
          title={mine ? 'Du hast abgesagt.' : `${cancelled.by} hat abgesagt.`}
          text={`${findRestaurant(cancelled.restaurantId).name} fällt aus, ${mine ? 'dein Los' : `das Los von ${cancelled.by}`} ist wieder im Topf. ${admin ? 'Jetzt wird neu ausgelost.' : `${boss} lost neu aus.`}`}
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
        <Plain title="Alles bereit zur Auslosung." text={`${inPlay(group).length} Lose${group.rules.planned ? ` von allen, die ${shortDay(group.date)} dabei sind` : ' sind im Spiel'}. Die anderen schauen live zu.`} mood="curious">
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

const onGreen = (props: ButtonProps) => <Button variant="outlineDark" {...props} />;

function Drawn({ group }: { group: Group }) {
  const router = useRouter();
  const { drawn, veto, phase, date } = group;
  if (!drawn) return null;
  const mine = drawn.by === ME;
  const restaurant = findRestaurant(drawn.restaurantId);
  const number = `Festmahl ${group.done.length + 1} von ${group.members.length}`;

  if (veto?.state === 'accepted') {
    return (
      <HeroCard look="green" pill="Ausgelost · Ersatz nötig" back={<ContactBack group={group} />}>
        <View style={{ alignSelf: 'center', width: 128, height: 128, borderRadius: 64, boxShadow: '0 0 0 10px rgba(255,255,255,0.10)', backgroundColor: '#DCEBDD', alignItems: 'center', justifyContent: 'center' }}>
          <Pott mood="skeptical" size={100} />
        </View>
        <Col gap={12}>
          <Text v="display" color="onDark" accessibilityRole="header">{restaurant.name} ist raus.</Text>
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

  return (
    <HeroCard look="green" pill={pill} back={<ContactBack group={group} />}>
      <Col gap={12}>
        <Row gap={10}>
          <View style={{ borderRadius: 22, borderWidth: 2, borderColor: colors.accentOnDark }}><Avatar person={person(drawn.by)} size={36} /></View>
          <Text v="voiceL" color="accentOnDark" style={{ flex: 1 }}>{voice}</Text>
        </Row>
        <Col gap={4}>
          <Text v="display" color="onDark" accessibilityRole="header">{restaurant.name}</Text>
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
                {onGreen({ size: 36, icon: 'phone', label: 'Anrufen', onPress: () => leavesApp('die Telefon-App') })}
                {onGreen({ size: 36, icon: 'web', label: 'Website', onPress: () => leavesApp('die Website') })}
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
            {onGreen({ label: 'Geht nicht?', icon: mine ? undefined : 'ban', onPress: () => openOverlay(mine ? <NotPossibleSheet /> : <VetoSheet />) })}
          </Col>
        </>
      ) : phase === 'booked' ? (
        <>
          <DateBox date={date} title={longDay(date)} text={`${clock(date)} Uhr · Tisch reserviert`} />
          {veto?.state !== 'rejected' && (
            <Col gap={8}>
              <Button variant="accent" icon="calendar" label="In den Kalender" onPress={() => leavesApp('dein Kalender')} />
              {onGreen({
                label: 'Ich kann nicht',
                onPress: () => {
                  if (mine) return openOverlay(<NotPossibleSheet />);
                  answerDate(false);
                  showToast(`Du bist abgemeldet. ${drawn.by} weiß Bescheid.`, { action: { label: 'Rückgängig', onPress: () => answerDate(true) } });
                },
              })}
            </Col>
          )}
        </>
      ) : (
        <>
          <DateBox date={date} title={`Heute, ${clock(date)} Uhr`} text={`${group.yes.length || group.members.length} sind dabei · Tisch auf ${drawn.by}`} />
          <Col gap={8}>
            <Button variant="accent" icon="play" label="Festmahl beginnen" onPress={() => router.push('/feast/start')} />
            {onGreen({ icon: 'pin', label: 'Wegbeschreibung', onPress: () => leavesApp('die Karten-App') })}
          </Col>
        </>
      )}
    </HeroCard>
  );
}

function Running({ group }: { group: Group }) {
  const router = useRouter();
  const { drawn, attending, rated, myRating, rules: { weights } } = group;
  if (!drawn) return null;
  const mine = drawn.by === ME;
  const restaurant = findRestaurant(drawn.restaurantId);
  const there = attending.includes(ME);
  const missing = attending.filter((name) => !rated.includes(name));
  const everyone = missing.length === 0;
  const organizes = mine || isAdmin(group);
  const reviews = currentReviews(group);
  const stand = average(reviews.map((review) => totalScore(review.scores, weights)));
  const quote = reviews.find((review) => review.by !== ME);

  const finish = () => {
    if (!everyone) return openOverlay(<FinishDialog missing={missing} onConfirm={done} />);
    done();
  };
  const done = () => {
    const feast = finishFeast();
    if (feast) router.push(`/feast/${feast.id}`);
  };

  const box = { gap: 14, padding: 16, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.06)' } as const;
  const progress = (
    <Row gap={12}>
      <AvatarStack people={people(attending.filter((name) => rated.includes(name)))} missing={people(missing)} size={28} onDark />
      <Text v="bodyS" color="onDark" style={{ flex: 1 }}>
        {everyone ? <><Bold>Alle {attending.length}</Bold> haben bewertet</> : <><Bold>{rated.length} von {attending.length}</Bold> haben bewertet</>}
      </Text>
    </Row>
  );
  const closable = organizes && (!there || !!myRating);
  const pill = !there ? 'Läuft' : !myRating || everyone ? 'Läuft · Bewertung offen' : `Läuft · ${rated.length} von ${attending.length} bewertet`;

  return (
    <HeroCard look="dark" live pill={pill} back={<ContactBack group={group} />}>
      <Col gap={4}>
        <Text v="display" color="onDark" accessibilityRole="header">{restaurant.name}</Text>
        <Text v="bodyS" color="onDarkMuted">Heute · {mine ? 'du hast organisiert' : `organisiert ${byWhom(drawn.by)}`}</Text>
      </Col>

      {there && myRating ? (
        everyone && closable ? (
          <View style={box}>
            <Text color="onDark">Schließ das Festmahl ab, dann deckt Pott für alle auf.</Text>
            <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.10)' }} />
            {progress}
          </View>
        ) : (
          <>
            <BigScore label="Zwischenstand" value={stand}><OwnScore value={totalScore(myRating.scores, weights)} /></BigScore>
            <CategoryBars scores={averageScores(reviews)} weights={weights} onDark />
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              {reviews.map((review) => (
                <Row
                  key={review.by}
                  gap={6}
                  accessible
                  accessibilityLabel={`${review.by}: ${formatScore(totalScore(review.scores, weights))} von 5`}
                  style={{ height: 36, paddingLeft: 3, paddingRight: 12, borderRadius: 18, borderWidth: 1.5, borderColor: review.by === ME ? colors.accentOnDark : 'transparent', backgroundColor: colors.darkCard }}
                >
                  <Avatar person={person(review.by)} size={28} />
                  <Text v="numberM" color="onDark">{formatScore(totalScore(review.scores, weights))}</Text>
                </Row>
              ))}
              {missing.length > 0 && (
                <Row style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.lineOnDark }}>
                  <Text v="bodyS" color="onDark">{listNames(missing)} {missing.length === 1 ? 'fehlt' : 'fehlen'}</Text>
                </Row>
              )}
            </Row>
            {quote && (
              <View style={{ ...box, gap: 8 }}>
                <Text v="voice" color="onDark">„{quote.comment}“</Text>
                <Row gap={8}>
                  <Avatar person={person(quote.by)} size={20} />
                  <Text v="bodyS" color="onDarkMuted">{quote.by} · Essen {quote.scores[0].toLocaleString('de-DE')} Sterne</Text>
                </Row>
              </View>
            )}
          </>
        )
      ) : (
        <View style={box}>
          <Row gap={16}>
            <View style={{ width: 110, height: 80, alignItems: 'center', justifyContent: 'center' }}>
              <Image source={require('@/assets/demo/hidden-score.png')} style={{ position: 'absolute', width: 130, height: 100 }} />
              <Tile icon="lock" tone="accentFull" size={40} round />
            </View>
            <Col gap={4} flex={1}>
              <Text v="voice" color="onDark">{there ? 'Erst bewerten, dann gucken.' : 'Du warst nicht dabei.'}</Text>
              <Text v="bodyS" color="onDarkMuted">
                {there
                  ? 'Die Noten der anderen bleiben verdeckt, bis du selbst bewertet hast.'
                  : `Noten und Kommentare siehst du, sobald ${mine ? 'du das Festmahl abschließt' : `${drawn.by} das Festmahl abschließt`}.`}
              </Text>
            </Col>
          </Row>
          <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.10)' }} />
          {progress}
        </View>
      )}

      <Col gap={8}>
        {there && !myRating && <Button variant="accent" icon="star" label="Jetzt bewerten" onPress={() => router.push('/feast/rate')} />}
        {there && myRating && !everyone && (reviews.length > 1
          ? <Button variant="accent" icon="eye" label="Alle Bewertungen ansehen" onPress={() => router.push('/feast/current')} />
          : <Button variant="accent" icon="share" label="Deine Bewertung teilen" onPress={() => router.push('/feast/share')} />)}
        {closable && (everyone
          ? <Button variant="accent" icon="check" label="Festmahl abschließen" onPress={finish} />
          : onGreen({ icon: 'check', label: 'Festmahl abschließen', onPress: finish }))}
        {there && onGreen({ icon: 'camera', label: 'Foto hochladen', onPress: addPhoto })}
      </Col>
    </HeroCard>
  );
}

const medal = (
  <Svg width={52} height={52} viewBox="0 0 52 52">
    <Path d="M18 30L12 50l7-4 4 5 4-17z" fill={colors.primary} />
    <Path d="M34 30l6 20-7-4-4 5-4-17z" fill={colors.primaryPressed} />
    <Circle cx={26} cy={22} r={17} fill={colors.accent} />
    <Circle cx={26} cy={22} r={12} fill="none" stroke={colors.onAccent} strokeWidth={1.5} strokeDasharray="2 2.5" />
    <Path d="M26 14.5l2.2 4.5 5 .7-3.6 3.5.85 4.9L26 25.8l-4.45 2.3.85-4.9-3.6-3.5 5-.7z" fill={colors.onAccent} />
  </Svg>
);
const redLight = (
  <Svg width={52} height={52} viewBox="0 0 52 52">
    <Path d="M7 24H3M45 24h4M13 11l-3-3M39 11l3-3M13 37l-3 3M39 37l3 3" stroke="#E07A55" strokeWidth={2.5} strokeLinecap="round" />
    <Rect x={12} y={14} width={28} height={20} rx={6} fill={colors.dark} />
    <Rect x={16} y={18} width={20} height={12} rx={4} fill="#E07A55" />
    <Path d="M20 41h12" stroke={colors.dark} strokeWidth={2.5} strokeLinecap="round" />
  </Svg>
);
const monocle = (
  <Svg width={52} height={52} viewBox="0 0 52 52">
    <Circle cx={22} cy={21} r={13} fill={colors.accentSoft} stroke={colors.dark} strokeWidth={3} />
    <Path d="M15 16a8 8 0 0 1 6-5" stroke={colors.surface} strokeWidth={2.5} strokeLinecap="round" fill="none" />
    <Path d="M32 30c4 6 2 11 9 16" stroke={colors.dark} strokeWidth={1.8} strokeDasharray="2 2.5" fill="none" strokeLinecap="round" />
  </Svg>
);

function Award({ picture, name, title, text, score }: { picture: ReactNode; name: string; title: string; text: string; score: number }) {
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

function Finished({ group }: { group: Group }) {
  const router = useRouter();
  const ranking = [...group.done].sort((a, b) => b.score - a.score);
  const [best, last] = [ranking[0], ranking.at(-1)];
  if (!best || !last) return null;
  const evenings = ['Null', 'Ein', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben'][group.done.length] ?? group.done.length;
  return (
    <HeroCard look="copper" pill={`Runde ${group.round} · durch`} back={<LotBack group={group} />}>
      <Col gap={8}>
        <Row gap={12} justify="space-between">
          <Text v="display" color="onAccent" accessibilityRole="header" style={{ flex: 1 }}>Der Topf ist leer.</Text>
          <View style={{ width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}><Pott mood="partying" size={80} /></View>
        </Row>
        <Text v="voice" color="onAccent">{evenings} {group.done.length === 1 ? 'Abend' : 'Abende'}, ein Urteil. Die Auszeichnungen gehen an:</Text>
      </Col>
      <Col gap={10}>
        <Award picture={medal} name="Bestes Festmahl" title={findRestaurant(best.restaurantId).name} text={`vorgeschlagen ${byWhom(best.by)}`} score={best.score} />
        {last !== best && <Award picture={redLight} name="Schlusslicht" title={findRestaurant(last.restaurantId).name} text={`vorgeschlagen ${byWhom(last.by)}`} score={last.score} />}
        <Award picture={monocle} name="Strengste Kritik" title="Peer" text="vergibt im Schnitt" score={3.2} />
      </Col>
      <Col gap={8}>
        {isAdmin(group) && <Button variant="ink" icon="play" label={`Runde ${group.round + 1} starten`} onPress={() => router.push('/round/new')} />}
        {isAdmin(group)
          ? <Button size={48} variant="textLight" label="Alle Ergebnisse" onPress={() => router.push(`/round/${group.round}`)} />
          : <Button variant="ink" label="Alle Ergebnisse" onPress={() => router.push(`/round/${group.round}`)} />}
      </Col>
    </HeroCard>
  );
}
