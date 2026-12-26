import { TextField } from '@/components/field';
import { t } from '@/lib/i18n';

const MAX = 40;

export function GroupNameField({ value, onChange, hint }: { value: string; onChange: (name: string) => void; hint?: string }) {
  return <TextField label={t('Name der Gruppe')} placeholder={t('Zum Beispiel Die Connoisseure')} hint={hint} max={MAX} maxLength={MAX} autoFocus value={value} onChangeText={onChange} />;
}
