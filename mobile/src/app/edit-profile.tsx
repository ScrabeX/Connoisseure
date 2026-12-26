import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Portrait } from '@/components/avatar';
import { Button, haptic } from '@/components/button';
import { Col } from '@/components/layout';
import { openOverlay, showToast } from '@/components/overlay';
import { HeaderAction, Screen, useBack } from '@/components/screen';
import { ME, person } from '@/demo/data';
import { setDemo, useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';
import { isNameOk, ProfileFields } from '@/profile/fields';
import { PictureSheet } from '@/sheets/picture';

export default function EditProfileScreen() {
  const back = useBack();
  const profile = useDemo((state) => state.profile);
  const { name: start = profile.name } = useLocalSearchParams<{ name?: string }>();
  const [name, setName] = useState(start);
  const [city, setCity] = useState(profile.city);
  const [picture, setPicture] = useState(profile.picture);
  const save = () => {
    haptic('light');
    setDemo({ profile: { ...profile, name: name.trim(), city: city.trim(), picture } });
    back();
    showToast(t('Dein Profil ist gesichert.'));
  };

  return (
    <Screen left="close" title={t('Profil bearbeiten')} top={24} right={<HeaderAction label={t('Sichern')} disabled={!isNameOk(name)} onPress={save} />}>
      <Col gap={8} align="center">
        <Portrait name={name.trim() || '?'} color={person(ME).color} picture={picture} size={96} />
        <Button size={36} variant="text" icon="camera" label={t('Bild ändern')} onPress={() => openOverlay(<PictureSheet of="profile" onPick={setPicture} />)} />
      </Col>
      <ProfileFields name={name} city={city} onName={setName} onCity={setCity} />
    </Screen>
  );
}
