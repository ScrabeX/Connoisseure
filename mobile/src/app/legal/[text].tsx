import { useLocalSearchParams } from 'expo-router';

import { Col } from '@/components/layout';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { t, type Key } from '@/lib/i18n';

type LegalText = { short: Key; title: Key; parts: [heading: Key, text: Key][] };

// Die echten Texte kommen später, wie im Design stehen hier Platzhalter.
const texts: Record<string, LegalText> = {
  privacy: {
    short: 'Datenschutz',
    title: 'Datenschutzerklärung',
    parts: [
      ['1. Wer verantwortlich ist', '[PLATZHALTER: Name und Anschrift der verantwortlichen Stelle.]'],
      ['2. Welche Daten wir speichern', '[PLATZHALTER: Profil (Name, Bild, Heimatstadt, Sprache, Freundescode), E-Mail für den Anmeldecode, Gruppen, Vorschläge, Bewertungen und Fotos.]'],
      ['3. Wer was sieht', '[PLATZHALTER: Bewertungen standardmäßig nur die Gruppe; geteilte Bewertungen und Sonderfestmahle die Freunde.]'],
      ['4. Löschen', '[PLATZHALTER: Was beim Löschen des Kontos passiert und was als „Ehemaliges Mitglied“ bleibt.]'],
    ],
  },
  terms: { short: 'Nutzungsbedingungen', title: 'Nutzungsbedingungen', parts: [['1. Worum es geht', '[PLATZHALTER: Was die App bietet und für wen sie gedacht ist.]'], ['2. Was nicht geht', '[PLATZHALTER: Regeln für Bewertungen, Fotos und Einladungen.]']] },
  imprint: { short: 'Impressum', title: 'Impressum', parts: [['Angaben zum Anbieter', '[PLATZHALTER: Name, Anschrift und Kontakt.]']] },
  licenses: { short: 'Lizenzen', title: 'Offene Software', parts: [['Was wir benutzen', '[PLATZHALTER: Liste der offenen Pakete mit ihren Lizenzen.]']] },
};

export default function LegalTextScreen() {
  const { text } = useLocalSearchParams<{ text: string }>();
  const { short, title, parts } = texts[text] ?? texts.imprint;
  return (
    <Screen title={t(short)}>
      <Col gap={6}>
        <Text v="titleM" accessibilityRole="header">{t(title)}</Text>
        <Text v="caption" color="muted">{t('Stand: [DATUM]')}</Text>
      </Col>
      {parts.map(([heading, body]) => (
        <Col key={heading} gap={8}>
          <Text v="titleS" accessibilityRole="header">{t(heading)}</Text>
          <Text>{t(body)}</Text>
        </Col>
      ))}
    </Screen>
  );
}
