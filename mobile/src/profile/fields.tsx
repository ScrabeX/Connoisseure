import { TextField } from '@/components/field';
import { t } from '@/lib/i18n';

const MAX_NAME = 30;

export const isNameOk = (name: string) => name.trim() !== '' && name.length <= MAX_NAME;

/** Name und Heimatstadt, beim Anlegen und beim Bearbeiten des Profils. */
export function ProfileFields({ name, city, onName, onCity }: { name: string; city: string; onName: (name: string) => void; onCity: (city: string) => void }) {
  const tooLong = name.length > MAX_NAME;
  return (
    <>
      <TextField
        label="Name"
        placeholder={t('Wie nennen dich die anderen?')}
        hint={t('So sehen dich deine Gruppen und Freunde.')}
        error={tooLong ? t('Höchstens 30 Zeichen. Kürze ihn ein wenig.') : name.trim() === '' ? t('Ohne Namen weiß deine Gruppe nicht, wer du bist.') : undefined}
        max={tooLong ? MAX_NAME : undefined}
        autoComplete="given-name"
        value={name}
        onChangeText={onName}
      />
      <TextField label={t('Heimatstadt')} icon="pin" placeholder={t('Zum Beispiel Hannover')} hint={t('Hilft bei der Restaurantsuche.')} value={city} onChangeText={onCity} />
    </>
  );
}
