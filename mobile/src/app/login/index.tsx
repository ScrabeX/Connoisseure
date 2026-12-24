import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/button';
import { Banner } from '@/components/card';
import { Col } from '@/components/layout';
import { Pott } from '@/components/pott';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { setDemo, useDemo } from '@/demo/store';
import { enterApp } from '@/start/enter';

/** Knöpfe von Apple und Google sehen so aus, wie die beiden es vorschreiben. */
function BrandButton({ label, look, light = false, logo, onPress }: { label: string; look: ViewStyle; light?: boolean; logo: ReactNode; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 56, borderRadius: 999, opacity: pressed ? 0.8 : 1 }, look]}
    >
      {logo}
      <Text v="labelL" style={light ? { color: '#FFFFFF', fontSize: 17 } : { color: '#1F1F1F', fontFamily: 'Inter-Medium' }}>{label}</Text>
    </Pressable>
  );
}

const apple = (
  <Svg width={20} height={20} viewBox="0 0 24 24" style={{ marginTop: -3 }}>
    <Path
      fill="#FFFFFF"
      d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
    />
  </Svg>
);
const google = (
  <Svg width={20} height={20} viewBox="0 0 48 48">
    <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </Svg>
);

/** Im Prototyp führen Apple und Google in das fertige Beispielkonto, die E-Mail legt ein neues an. */
export default function LoginScreen() {
  const router = useRouter();
  const offline = useDemo((state) => state.condition === 'offline');
  const signIn = () => {
    setDemo({ signedIn: true, groupId: 'dc', condition: 'ok' });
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
          {offline && <Banner tone="danger" icon="offline" title="Keine Verbindung" text="Anmelden geht nur mit Internet. Prüf WLAN oder mobile Daten und versuch es noch mal." />}
          <BrandButton label="Mit Apple anmelden" look={{ backgroundColor: '#000000' }} light logo={apple} onPress={signIn} />
          <BrandButton label="Mit Google anmelden" look={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#747775' }} logo={google} onPress={signIn} />
          <Button variant="outline" icon="mail" label="Mit E-Mail weiter" onPress={() => router.push('/login/email')} />
          <Text v="caption" color="muted" center style={{ marginTop: 4 }}>
            Mit dem Anmelden stimmst du den {legal('Nutzungsbedingungen', '/legal/terms')} und dem {legal('Datenschutz', '/legal/privacy')} zu.
          </Text>
        </>
      }
    >
      <Col align="center"><Pott mood="content" size={offline ? 136 : 208} /></Col>
      <Col gap={10}>
        <Text v="display" center accessibilityRole="header" style={{ fontSize: 46, lineHeight: 48, letterSpacing: -1.2 }}>Connoisseure</Text>
        <Text v="bodyL" color="muted" center>Gemeinsam essen gehen.{'\n'}Fair ausgelost, ehrlich bewertet.</Text>
      </Col>
    </Screen>
  );
}
