// Service Worker nur für Push-Benachrichtigungen.
// Absichtlich KEIN fetch-Handler und kein Cache: index.html, app.js und styles.css
// laufen weiter direkt übers Netz, damit Pull-to-refresh und die Versionsprüfung
// unverändert funktionieren.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {body: event.data?.text() || ''};
  }
  const title = data.title || 'Connoisseure';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    tag: data.tag || undefined,
    icon: new URL('icons/icon-192.png', self.registration.scope).href,
    badge: new URL('icons/badge-96.png', self.registration.scope).href,
    data: {url: new URL(data.url || './', self.registration.scope).href}
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url || self.registration.scope;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    const client = windows.find(entry => entry.url.startsWith(self.registration.scope));
    if (client) {
      // Die App ist schon offen: dorthin springen, ohne sie neu zu laden.
      client.postMessage({type: 'open-url', url});
      return client.focus();
    }
    return self.clients.openWindow(url);
  })());
});
