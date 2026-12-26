import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, haptic, RoundButton } from '@/components/button';
import { Col, Row } from '@/components/layout';
import { showToast } from '@/components/overlay';
import { QrCode } from '@/components/qr';
import { useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { light, ThemeContext } from '@/components/theme';
import { askFriend } from '@/demo/store';
import { t } from '@/lib/i18n';

// Eine dunkle Bühne, in beiden Darstellungen dieselbe.
const { colors } = light;

// Unscharfes Lokal statt des Kamerabilds.
const camera = [
  'radial-gradient(circle at 82% 12%, #FFD9A0AA 0%, #FFD9A0AA 3%, #FFD9A000 16%)',
  'radial-gradient(circle at 12% 24%, #FFBE7A88 0%, #FFBE7A88 4%, #FFBE7A00 18%)',
  'radial-gradient(ellipse 90% 40% at 50% 88%, #7A5038, #7A503800)',
  'linear-gradient(170deg, #40332F, #1D1719)',
].join(', ');

const FRAME = 248;
const corner: ViewStyle = { position: 'absolute', width: 44, height: 44, borderColor: colors.onDark };
const corners: ViewStyle[] = [
  { left: 0, top: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 26 },
  { right: 0, top: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 26 },
  { left: 0, bottom: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: 26 },
  { right: 0, bottom: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: 26 },
];

/** Kamera für QR-Codes von Freunden und, mit `for=group`, von Einladungen. Im Prototyp erkennt ein Tipp auf den Code ihn. */
export default function ScanScreen() {
  const router = useRouter();
  const back = useBack();
  const insets = useSafeAreaInsets();
  const { for: purpose } = useLocalSearchParams<{ for?: 'group' }>();
  const [lit, setLit] = useState(false);

  const recognise = () => {
    haptic('success');
    if (purpose === 'group') return router.replace('/invite/open');
    askFriend('Nele');
    router.dismissTo('/my-friends');
    showToast(t('Anfrage an Nele gesendet.'), { bottom: 16 });
  };

  return (
    <ThemeContext value={light}>
      <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16), overflow: 'hidden', backgroundColor: colors.dark, backgroundImage: camera }}>
        <StatusBar style="light" />
        <Row justify="space-between" style={{ zIndex: 1, paddingHorizontal: 16 }}>
          <RoundButton icon="close" look="dark" color="onDark" label={t('Schließen')} onPress={back} />
          <Text v="label" color="onDark">{t('Code scannen')}</Text>
          <RoundButton icon="flash" look={lit ? 'surface' : 'dark'} color={lit ? 'text' : 'onDark'} filled={lit} label={lit ? t('Licht aus') : t('Licht an')} onPress={() => setLit(!lit)} />
        </Row>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('QR-Code im Bild')}
            onPress={recognise}
            style={{ width: FRAME, height: FRAME, borderRadius: 26, alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 0 999px rgba(0,0,0,0.42)' }}
          >
            <View style={{ padding: 14, borderRadius: 14, backgroundColor: '#F3EEE8', transform: [{ rotate: '-5deg' }] }}><QrCode size={126} /></View>
            {corners.map((position, i) => <View key={i} style={[corner, position]} />)}
          </Pressable>
        </View>
        <Col gap={12} style={{ zIndex: 1, paddingHorizontal: 24, paddingBottom: 24 }}>
          <Text color="onDark" center>{t('Halte die Kamera auf den QR-Code {x}.', { x: purpose === 'group' ? t('der Einladung') : t('deines Freundes') })}</Text>
          <Button size={48} variant="glassDark" label={t('Code lieber eintippen')} onPress={back} />
        </Col>
      </View>
    </ThemeContext>
  );
}
