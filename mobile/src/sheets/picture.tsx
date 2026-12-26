import { List, ListRow } from '@/components/list';
import { closeOverlay, Sheet } from '@/components/overlay';
import { t } from '@/lib/i18n';

/** Neues Bild für das Profil oder die Gruppe. Statt Kamera und Mediathek gibt es im Prototyp zwei Beispielbilder. */
export function PictureSheet({ of, onPick }: { of: 'profile' | 'group'; onPick: (picture?: number) => void }) {
  const pick = (picture?: number) => () => {
    closeOverlay();
    onPick(picture);
  };
  if (of === 'group') {
    return (
      <Sheet title={t('Gruppenbild')}>
        <List look="sunken">
          <ListRow icon="camera" title={t('Foto aufnehmen')} onPress={pick(1)} />
          <ListRow icon="image" title={t('Aus der Mediathek')} onPress={pick(3)} />
          <ListRow icon="trash" danger title={t('Bild entfernen')} onPress={pick()} />
        </List>
      </Sheet>
    );
  }
  return (
    <Sheet title={t('Profilbild')}>
      <List look="plain">
        <ListRow icon="camera" title={t('Foto aufnehmen')} trailing={null} onPress={pick(0)} />
        <ListRow icon="image" title={t('Aus deinen Fotos wählen')} trailing={null} onPress={pick(2)} />
        <ListRow icon="person" title={t('Initiale behalten')} trailing={null} onPress={pick()} />
      </List>
    </Sheet>
  );
}
