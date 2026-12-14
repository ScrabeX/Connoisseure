import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type CurrentMemberState = {
  memberId: string | null;
  setMemberId: (memberId: string | null) => void;
};

// Wer man ist, wählt man nur auf dem Gerät (die Gruppe teilt ein Konto). Die Wahl überlebt App-Neustart und Abmelden.
// shortcut: prüft nicht, ob das gemerkte Mitglied noch aktiv ist (die Web-App tut das), nachrüsten mit dem Fressung-Screen.
export const useCurrentMemberStore = create<CurrentMemberState>()(
  persist(
    (set) => ({
      memberId: null,
      setMemberId: (memberId) => set({ memberId }),
    }),
    { name: 'connoisseure.member-id', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** false, solange die gemerkte Wahl noch vom Gerät geladen wird. */
export function useCurrentMemberLoaded() {
  return useSyncExternalStore(useCurrentMemberStore.persist.onFinishHydration, useCurrentMemberStore.persist.hasHydrated);
}
