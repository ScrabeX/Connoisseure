import { List, ListRow } from '@/components/list';
import { closeOverlay, Sheet } from '@/components/overlay';

/** Neues Bild für das Profil oder die Gruppe. Statt Kamera und Mediathek gibt es im Prototyp zwei Beispielbilder. */
export function PictureSheet({ of, onPick }: { of: 'profile' | 'group'; onPick: (picture?: number) => void }) {
  const pick = (picture?: number) => () => {
    closeOverlay();
    onPick(picture);
  };
  if (of === 'group') {
    return (
      <Sheet title="Gruppenbild">
        <List look="sunken">
          <ListRow icon="camera" title="Foto aufnehmen" onPress={pick(1)} />
          <ListRow icon="image" title="Aus der Mediathek" onPress={pick(3)} />
          <ListRow icon="trash" danger title="Bild entfernen" onPress={pick()} />
        </List>
      </Sheet>
    );
  }
  return (
    <Sheet title="Profilbild">
      <List look="plain">
        <ListRow icon="camera" title="Foto aufnehmen" trailing={null} onPress={pick(0)} />
        <ListRow icon="image" title="Aus deinen Fotos wählen" trailing={null} onPress={pick(2)} />
        <ListRow icon="person" title="Initiale behalten" trailing={null} onPress={pick()} />
      </List>
    </Sheet>
  );
}
