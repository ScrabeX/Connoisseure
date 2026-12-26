import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Portrait } from '@/components/avatar';
import { Button, RoundButton } from '@/components/button';
import { Col } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { ME, person } from '@/demo/data';
import { initialDemo, startFresh } from '@/demo/store';
import { t } from '@/lib/i18n';
import { isNameOk, ProfileFields } from '@/profile/fields';
import { PictureSheet } from '@/sheets/picture';
import { enterApp } from '@/start/enter';

/** Letzter Schritt bei einem neuen Konto. Danach ist man drin, aber noch in keiner Gruppe. */
export default function CreateProfileScreen() {
  const { colors } = useTheme();
  const { email = initialDemo.profile.email, name: start = ME } = useLocalSearchParams<{ email?: string; name?: string }>();
  const [name, setName] = useState(start);
  const [city, setCity] = useState(initialDemo.profile.city);
  const [picture, setPicture] = useState<number>();
  const choose = () => openOverlay(<PictureSheet of="profile" onPick={setPicture} />);
  const done = () => {
    startFresh({ name: name.trim(), city: city.trim(), email, picture });
    enterApp();
  };

  return (
    <Screen header={null} top={20} footer={<Button label={t('Weiter')} disabled={!isNameOk(name)} onPress={done} />}>
      <Text v="titleL" accessibilityRole="header">{t('Wie sollen dich die anderen sehen?')}</Text>
      <Col gap={8} align="center">
        <View>
          <Portrait name={name.trim() || '?'} color={person(ME).color} picture={picture} size={96} />
          <RoundButton icon="camera" look="primary" color="onPrimary" size={40} iconSize={18} label={t('Bild wählen')} onPress={choose} style={{ position: 'absolute', right: -4, bottom: -4, borderWidth: 3, borderColor: colors.bg }} />
        </View>
        <Button size={36} variant="text" label={t('Bild wählen')} onPress={choose} />
      </Col>
      <ProfileFields name={name} city={city} onName={setName} onCity={setCity} />
    </Screen>
  );
}
