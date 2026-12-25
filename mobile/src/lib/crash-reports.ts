import * as Sentry from '@sentry/react-native';

import { withoutPersonalData } from './without-personal-data';

/** Adresse des Projekts bei Sentry (EU). Sie ist nicht geheim, mit ihr kann man nur Reports einwerfen. Solange sie leer ist, wird nichts gesammelt und nichts verschickt. */
const SENTRY_DSN = '';

// Beim Entwickeln stehen Fehler schon im Terminal, deshalb melden sich nur fertige Builds.
if (SENTRY_DSN && !__DEV__) {
  // Name, E-Mail und IP-Adresse schickt Sentry nur mit, wenn man es einschaltet. Das bleibt aus.
  Sentry.init({ dsn: SENTRY_DSN, beforeBreadcrumb: withoutPersonalData, enableNetworkBreadcrumbs: false });
}

/** Meldet Fehler, die eine Fehlerseite abfängt. Ohne diese Hülle erfährt Sentry nichts davon. */
export const reportsErrors = Sentry.wrapExpoRouterErrorBoundary;
