import { useState } from 'react';

import { GroupBadge } from '@/components/avatar';
import { Button, haptic } from '@/components/button';
import { Col } from '@/components/layout';
import { openOverlay, showToast } from '@/components/overlay';
import { HeaderAction, Screen, useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { initialsOf } from '@/demo/data';
import { updateGroup, useGroup } from '@/demo/store';
import { GroupNameField } from '@/groups/name-field';
import { PictureSheet } from '@/sheets/picture';

/** Name und Bild der Gruppe ändern. */
export default function SetupGroupScreen() {
  const back = useBack();
  const group = useGroup();
  const [name, setName] = useState(group.name);
  const [picture, setPicture] = useState(group.picture);
  const initials = initialsOf(name);
  const save = () => {
    haptic('light');
    updateGroup({ name: name.trim(), initials, picture });
    back();
    showToast('Gesichert. Alle sehen es sofort.');
  };
  return (
    <Screen left="close" title="Gruppe einrichten" top={16} gap={20} right={<HeaderAction label="Sichern" disabled={!name.trim()} onPress={save} />}>
      <Col gap={8} align="center">
        <GroupBadge group={{ initials, picture }} size={96} />
        <Button size={36} variant="soft" icon="camera" label="Bild ändern" onPress={() => openOverlay(<PictureSheet of="group" onPick={setPicture} />)} />
      </Col>
      <GroupNameField value={name} onChange={setName} />
      <Text v="bodyS" color="muted">Alle Mitglieder sehen Namen und Bild. Ohne Bild zeigen wir die Anfangsbuchstaben.</Text>
    </Screen>
  );
}
