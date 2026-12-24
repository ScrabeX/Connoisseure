import { Badge, Banner, Card } from '@/components/card';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Name, Text } from '@/components/text';
import { clock, shortDay } from '@/demo/dates';
import { website } from '@/demo/data';
import { leavesApp } from '@/demo/only';
import { findRestaurant, useGroup } from '@/demo/store';
import { NotPossibleSheet } from '@/sheets/not-possible';
import { TableSheet } from '@/sheets/table';

const external = <Icon name="external" size={18} color="muted" />;

/** Alles, was man zum Reservieren braucht. Nur für die Person, die dran ist. */
export default function DrawnScreen() {
  const { drawn, date, done, yes, members, rules } = useGroup();
  if (!drawn) return null;
  const restaurant = findRestaurant(drawn.restaurantId);
  const guests = yes.length || members.length;
  const title = `Festmahl ${done.length + 1}`;
  return (
    <Screen
      title={title}
      gap={20}
      footer={
        <>
          <Button icon="table" label="Tisch bestätigen" onPress={() => openOverlay(<TableSheet />)} />
          <Button size={48} variant="text" label="Ich kann nicht" onPress={() => openOverlay(<NotPossibleSheet />)} />
        </>
      }
    >
      <Col gap={8}>
        <Row><Badge icon="lot" tone="accentFull" label={`Du bist dran · ${title}`} /></Row>
        <Name v="display" room={(screen) => screen - 32} accessibilityRole="header">{restaurant.name}</Name>
        <Text color="muted">{restaurant.street} · {[restaurant.area, restaurant.city].filter(Boolean).join(', ')}</Text>
      </Col>
      {rules.planned
        ? <Banner tone="info" icon="info" title="Mit Termin" text={`Alle Dabei-Leute haben für ${shortDay(date)}, ${clock(date)} zugesagt. Reservier für ${guests}.`} />
        : <Banner tone="info" icon="info" title="Spontan" text={`Such einen Abend aus, an dem mindestens ${rules.minimum} können, und reservier für ${guests}.`} />}
      <List>
        {!restaurant.byHand && <ListRow icon="phone" title="Anrufen" subtitle="0511 …" trailing={external} onPress={() => leavesApp('die Telefon-App')} />}
        {!restaurant.byHand && <ListRow icon="web" title="Website" subtitle={website(restaurant)} trailing={external} onPress={() => leavesApp('die Website')} />}
        {!restaurant.byHand && <ListRow icon="clock" title="Öffnungszeiten" subtitle={restaurant.hours} />}
        <ListRow icon="pin" title="In Karten öffnen" trailing={external} onPress={() => leavesApp('die Karten-App')} />
      </List>
      <Card gap={6}>
        <Text v="over" color="muted">Dein Plädoyer</Text>
        <Text v="voice">„{drawn.plea}“</Text>
      </Card>
    </Screen>
  );
}
