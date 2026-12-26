import { useLocalSearchParams, useRouter } from 'expo-router';
import { Platform } from 'react-native';

import { BrandLogo } from '@/components/brand-logo';
import { Button } from '@/components/button';
import { Banner } from '@/components/card';
import { Col } from '@/components/layout';
import { Pott } from '@/components/pott';
import { Press } from '@/components/press';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useTheme, type Theme } from '@/components/theme';
import { setDemo, useDemo, type Brand } from '@/demo/store';
import { t } from '@/lib/i18n';
import { enterApp } from '@/start/enter';

/** So schreiben Apple und Google ihre Knöpfe vor, für helle und dunkle Seiten. */
const brandLooks = {
  light: {
    Apple: { button: { backgroundColor: '#000000' }, text: { color: '#FFFFFF', fontSize: 17 } },
    Google: { button: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#747775' }, text: { color: '#1F1F1F', fontFamily: 'Inter-Medium' } },
  },
  dark: {
    Apple: { button: { backgroundColor: '#FFFFFF' }, text: { color: '#000000', fontSize: 17 } },
    Google: { button: { backgroundColor: '#131314', borderWidth: 1, borderColor: '#8E918F' }, text: { color: '#E3E3E3', fontFamily: 'Inter-Medium' } },
  },
} satisfies Record<Theme['scheme'], Record<Brand, unknown>>;

function BrandButton({ brand, onPress }: { brand: Brand; onPress: () => void }) {
  const { button, text } = brandLooks[useTheme().scheme][brand];
  return (
    <Press
      accessibilityRole="button"
      onPress={onPress}
      style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 56, borderRadius: 999 }, button]}
    >
      <BrandLogo brand={brand} color={text.color} />
      <Text v="labelL" style={text}>{t('Mit {brand} anmelden', { brand })}</Text>
    </Press>
  );
}

/** Im Prototyp führen Apple und Google in das fertige Beispielkonto, die E-Mail legt ein neues an. Mit Apple geht es nur auf dem iPhone. */
export default function LoginScreen() {
  const router = useRouter();
  const { phone = Platform.OS } = useLocalSearchParams<{ phone?: string }>();
  const offline = useDemo((state) => state.condition === 'offline');
  const signIn = (via: Brand) => () => {
    setDemo(({ profile }) => ({ signedIn: true, groupId: 'dc', condition: 'ok', profile: { ...profile, via } }));
    enterApp();
  };
  const legal = (label: string, href: '/legal/terms' | '/legal/privacy') => <Text v="caption" color="link" accessibilityRole="link" onPress={() => router.push(href)} style={{ textDecorationLine: 'underline' }}>{label}</Text>;

  return (
    <Screen
      header={null}
      centered
      gap={offline ? 12 : 24}
      footer={
        <>
          {offline && <Banner tone="danger" icon="offline" title={t('Keine Verbindung')} text={t('Anmelden geht nur mit Internet. Prüf WLAN oder mobile Daten und versuch es noch mal.')} />}
          {phone !== 'android' && <BrandButton brand="Apple" onPress={signIn('Apple')} />}
          <BrandButton brand="Google" onPress={signIn('Google')} />
          <Button variant="outline" icon="mail" label={t('Mit E-Mail weiter')} onPress={() => router.push('/login/email')} />
          <Text v="caption" color="muted" center style={{ marginTop: 4 }}>
            {t('Mit dem Anmelden stimmst du den ')}{legal(t('Nutzungsbedingungen'), '/legal/terms')}{t(' und dem ')}{legal(t('Datenschutz'), '/legal/privacy')}{t(' zu.')}
          </Text>
        </>
      }
    >
      <Col align="center"><Pott mood="content" size={offline ? 136 : 208} /></Col>
      <Col gap={10}>
        <Text v="display" center accessibilityRole="header" style={{ fontSize: 46, lineHeight: 48, letterSpacing: -1.2 }}>Connoisseure</Text>
        <Text v="bodyL" color="muted" center>{t('Gemeinsam essen gehen.\nFair ausgelost, ehrlich bewertet.')}</Text>
      </Col>
    </Screen>
  );
}
