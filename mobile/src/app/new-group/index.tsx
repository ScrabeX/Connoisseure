import { useRouter } from 'expo-router';

import { GroupBadge } from '@/components/avatar';
import { Button } from '@/components/button';
import { Col, Row } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { PottTitle } from '@/components/pott-title';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { initialsOf } from '@/demo/data';
import { changeNewGroup, useDemo } from '@/demo/store';
import { GroupNameField } from '@/groups/name-field';
import { StepBar } from '@/groups/step-bar';
import { PictureSheet } from '@/sheets/picture';

export default function NewGroupScreen() {
  const router = useRouter();
  const { name, picture } = useDemo((state) => state.newGroup);
  const choose = () => openOverlay(<PictureSheet of="group" onPick={(next) => changeNewGroup({ picture: next })} />);
  return (
    <Screen left="close" title="Neue Gruppe" top={16} footer={<Button label="Weiter" disabled={name.trim() === ''} onPress={() => router.push('/new-group/rules')} />}>
      <StepBar step={1} />
      <PottTitle title="Wie heißt eure Gruppe?" mood="hungry" />
      <GroupNameField hint="Sehen alle Mitglieder." value={name} onChange={(next) => changeNewGroup({ name: next })} />
      <Row gap={16}>
        <GroupBadge group={{ initials: name.trim() ? initialsOf(name) : '?', picture }} size={80} />
        <Col gap={4} flex={1}>
          <Text v="label">Gruppenbild</Text>
          <Text v="bodyS" color="muted">Ohne Bild nehmen wir die Anfangsbuchstaben.</Text>
          <Button size={36} variant="soft" icon="camera" label={picture === undefined ? 'Bild wählen' : 'Bild ändern'} hug onPress={choose} />
        </Col>
      </Row>
    </Screen>
  );
}
