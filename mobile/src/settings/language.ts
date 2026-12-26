import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { setLanguage, type Language } from '@/lib/i18n';

export const languages: Record<Language, string> = { de: 'Deutsch', en: 'English' };

const KEY = 'language';

/** Bleibt wie die Darstellung nach dem Neuladen erhalten. `ready`, sobald sie gelesen ist. */
export const useLanguage = create<{ choice: Language; ready: boolean }>(() => ({ choice: 'de', ready: false }));

function apply(choice: Language) {
  setLanguage(choice);
  useLanguage.setState({ choice, ready: true });
}

AsyncStorage.getItem(KEY)
  .then((saved) => apply(saved === 'en' ? 'en' : 'de'))
  .catch(() => apply('de'));

export function chooseLanguage(choice: Language) {
  apply(choice);
  // Lässt es sich nicht speichern, gilt es trotzdem, bis die App neu startet.
  AsyncStorage.setItem(KEY, choice).catch(() => {});
}
