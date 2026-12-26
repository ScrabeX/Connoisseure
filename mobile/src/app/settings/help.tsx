import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { List, ListRow } from '@/components/list';
import { openOverlay, Sheet } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { leavesApp } from '@/demo/only';
import { t, type Key } from '@/lib/i18n';

const steps: Key[][] = [
  ['Sammeln', 'Jede:r wirft ein Restaurant mit Plädoyer in den Topf, bis die Frist abläuft.'],
  ['Termin', 'Nur „Mit Termin“: Ein Admin legt den Termin fest, alle sagen zu oder ab.'],
  ['Auslosung', 'Pott lost ein Restaurant aus. Wer es vorgeschlagen hat, bestätigt den Tisch.'],
  ['Festmahl', 'Ihr esst zusammen und bewertet verdeckt: Essen, Service, Ambiente, Preis-Leistung.'],
  ['Aufdecken', 'Wer bewertet hat, sieht die Noten der anderen. Ist die Runde durch, startet die nächste.'],
];

const questions: Key[][] = [
  ['Was ist das Goldene Ticket?', 'Ist der Topf zu, kostet jede Änderung ein Goldenes Ticket. Damit tauschst du deinen Vorschlag oder reichst einen nach. Wie viele es pro Runde gibt, steht in den Regeln der Gruppe.'],
  ['Was passiert bei „Geht nicht?“', 'Wer ausgelost ist, meldet damit: kein Tisch, geschlossen oder keine Zeit. Das gilt sofort. Entweder kommt ein anderes Restaurant dran, oder das Los geht zurück in den Topf und Pott lost neu aus. Alle anderen können ein Veto einlegen, darüber stimmt die Gruppe ab.'],
  ['Wer sieht meine Bewertung?', 'Wer selbst bewertet hat, sofort. Alle anderen in der Gruppe, sobald das Festmahl abgeschlossen ist. Deine Freunde sehen sie nur, wenn du sie im Feed teilst.'],
  ['Was ist ein Sonderfestmahl?', 'Ein Essen außerhalb deiner Gruppen, zum Beispiel mit Familie oder Kollegen. Du bewertest es wie jedes andere und entscheidest, ob deine Freunde es sehen.'],
  ['Was dürfen Admins?', 'Neue Einladungen anlegen, Mitglieder entfernen, Regeln ändern und Runden starten, pausieren und verwalten. Eine gültige Einladung teilen können alle. Es kann mehrere Admins geben. Geht der letzte, übernimmt das Mitglied, das am längsten dabei ist.'],
];

export default function HelpScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <Screen title={t('Hilfe & Regeln')}>
      <Card pad={20}>
        <Text v="titleS" accessibilityRole="header">{t('So läuft eine Runde')}</Text>
        <Col gap={14}>
          {steps.map(([title, text], i) => (
            <Row key={title} gap={12} align="flex-start">
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft }}>
                <Text v="numberM" color="onPrimarySoft" maxFontSizeMultiplier={1.2}>{i + 1}</Text>
              </View>
              <Col gap={2} flex={1}>
                <Text v="label">{t(title)}</Text>
                <Text v="bodyS" color="muted">{t(text)}</Text>
              </Col>
            </Row>
          ))}
        </Col>
      </Card>
      <List title={t('Häufige Fragen')} inset={16}>
        {questions.map(([question, answer]) => <ListRow key={question} title={t(question)} onPress={() => openOverlay(<Sheet title={t(question)}><Text>{t(answer)}</Text></Sheet>)} />)}
      </List>
      <List>
        <ListRow icon="play" title={t('Einführung noch mal ansehen')} onPress={() => router.push('/welcome')} />
        <ListRow icon="mail" title={t('Schreib uns')} subtitle="hallo@connoisseure.app" trailing={<Icon name="external" size={18} color="muted" />} onPress={() => leavesApp(t('eine neue Mail'))} />
      </List>
    </Screen>
  );
}
