import { TextField } from '@/components/field';

const MAX = 40;

export function GroupNameField({ value, onChange, hint }: { value: string; onChange: (name: string) => void; hint?: string }) {
  return <TextField label="Name der Gruppe" placeholder="Zum Beispiel Die Connoisseure" hint={hint} max={MAX} maxLength={MAX} autoFocus value={value} onChangeText={onChange} />;
}
