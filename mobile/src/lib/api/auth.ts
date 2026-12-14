import type { AuthError } from '@supabase/supabase-js';

import { supabase } from './client';

// Die ganze Gruppe teilt ein Supabase-Konto; der Gruppen-PIN ist sein Passwort.
const GROUP_EMAIL = 'connoisseur.pro@gmx.de';

export async function signInWithGroupPin(pin: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: GROUP_EMAIL, password: pin });
  if (error) throw new Error(authErrorMessage(error));
}

export async function signOut() {
  // Nur dieses Gerät: Der Standard („global“) würde die ganze Gruppe auf allen Geräten abmelden, weil alle dasselbe Konto nutzen.
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw new Error(authErrorMessage(error));
}

/** Meldet sofort den gespeicherten Zustand und danach jede Änderung. Gibt die Abmeldung des Listeners zurück. */
export function onSignedInChange(listener: (signedIn: boolean) => void) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => listener(session !== null));
  return () => data.subscription.unsubscribe();
}

function authErrorMessage(error: AuthError) {
  if (error.code === 'invalid_credentials') return 'Der Gruppen-PIN ist nicht korrekt. Bitte versuche es erneut.';
  if (error.code === 'email_not_confirmed') return 'Das Gruppen-Konto ist noch nicht bestätigt. Bitte prüfe die Supabase-Auth-Einstellung.';
  return `Anmeldung fehlgeschlagen: ${error.message}`;
}
