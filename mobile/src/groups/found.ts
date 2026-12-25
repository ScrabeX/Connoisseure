import { router } from 'expo-router';

import { haptic } from '@/components/button';
import { createGroup } from '@/demo/store';

/** Die Gruppe gibt es ab jetzt. Zurück geht es deshalb zur Startseite und nicht mehr zu den Regeln. */
export function found() {
  createGroup();
  haptic('success');
  router.dismissTo('/');
  router.push('/new-group/invite');
}
