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
import { sampleText } from '@/demo/sample-text';
import { findRestaurant, useGroup } from '@/demo/store';
import { t } from '@/lib/i18n';
import { NotPossibleSheet } from '@/sheets/not-possible';
import { TableSheet } from '@/sheets/table';

const external = <Icon name="external" size={18} color="muted" />;

/** Alles, was man zum Reservieren braucht. Nur für die Person, die dran ist. */
export default function DrawnScreen() {
  const { drawn, date, done, yes, members, rules } = useGroup();
  if (!drawn) return null;
  const restaurant = findRestaurant(drawn.restaurantId);
  const guests = yes.length || members.length;
  const title = t('Festmahl {n}', { n: done.length + 1 });
  return (
    <Screen
      title={title}
      gap={20}
      footer={
        <>
          <Button icon="table" label={t('Tisch bestätigen')} onPress={() => openOverlay(<TableSheet />)} />
          <Button size={48} variant="text" label={t('Ich kann nicht')} onPress={() => openOverlay(<NotPossibleSheet />)} />
        </>
      }
    >
      <Col gap={8}>
        <Row><Badge icon="lot" tone="accentFull" label={t('Du bist dran · {title}', { title })} /></Row>
        <Name v="display" room={(screen) => screen - 32} accessibilityRole="header">{restaurant.name}</Name>
        <Text color="muted">{restaurant.street} · {[restaurant.area, restaurant.city].filter(Boolean).join(', ')}</Text>
      </Col>
      {rules.planned
        ? <Banner tone="info" icon="info" title={t('Mit Termin')} text={t('Alle Dabei-Leute haben für {day}, {time} zugesagt. Reservier für {guests}.', { day: shortDay(date), time: clock(date), guests })} />
        : <Banner tone="info" icon="info" title={t('Spontan')} text={t('Such einen Abend aus, an dem mindestens {minimum} können, und reservier für {guests}.', { minimum: rules.minimum, guests })} />}
      <List>
        {!restaurant.byHand && <ListRow icon="phone" title={t('Anrufen')} subtitle="0511 …" trailing={external} onPress={() => leavesApp(t('die Telefon-App'))} />}
        {!restaurant.byHand && <ListRow icon="web" title="Website" subtitle={website(restaurant)} trailing={external} onPress={() => leavesApp(t('die Website'))} />}
        {!restaurant.byHand && <ListRow icon="clock" title={t('Öffnungszeiten')} subtitle={sampleText(restaurant.hours ?? '')} />}
        <ListRow icon="pin" title={t('In Karten öffnen')} trailing={external} onPress={() => leavesApp(t('die Karten-App'))} />
      </List>
      <Card gap={6}>
        <Text v="over" color="muted">{t('Dein Plädoyer')}</Text>
        <Text v="voice">{t('„{text}“', { text: drawn.plea })}</Text>
      </Card>
    </Screen>
  );
}
