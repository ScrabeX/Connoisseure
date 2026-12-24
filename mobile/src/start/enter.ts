import { router } from 'expo-router';

/** Nach der Anmeldung sind die Screens davor weg, zurück geht es nur über „Abmelden“. */
export function enterApp() {
  if (router.canDismiss()) router.dismissAll();
  router.replace('/');
}
