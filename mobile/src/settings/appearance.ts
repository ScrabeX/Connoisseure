import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/** Was man wählen kann. „Automatisch“ folgt dem Handy und wechselt mit ihm. */
export const appearances = { auto: 'Automatisch', light: 'Hell', dark: 'Dunkel' };
export type Appearance = keyof typeof appearances;

const KEY = 'appearance';

/** Anders als die Beispieldaten bleibt die Wahl nach dem Neuladen erhalten. `ready`, sobald sie gelesen ist. */
export const useAppearance = create<{ choice: Appearance; ready: boolean }>(() => ({ choice: 'auto', ready: false }));

AsyncStorage.getItem(KEY)
  .then((saved) => useAppearance.setState({ choice: saved === 'light' || saved === 'dark' ? saved : 'auto', ready: true }))
  .catch(() => useAppearance.setState({ ready: true }));

export function chooseAppearance(choice: Appearance) {
  useAppearance.setState({ choice });
  // Lässt es sich nicht speichern, gilt es trotzdem, bis die App neu startet.
  AsyncStorage.setItem(KEY, choice).catch(() => {});
}
