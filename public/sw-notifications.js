// Custom service worker handlers for Web Push & device notification clicks
self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { title: 'NetKelola WiFi', body: event.data.text() };
    }
  }

  const title = (payload && typeof payload.title === 'string' && payload.title) || 'NetKelola WiFi';
  const body =
    (payload && typeof payload.body === 'string' && payload.body) ||
    'Ada pemberitahuan baru pada akun Anda.';
  const url = (payload && typeof payload.url === 'string' && payload.url) || '/';
  const kind = (payload && typeof payload.kind === 'string' && payload.kind) || 'info';
  const tag =
    (payload && typeof payload.tag === 'string' && payload.tag) || `netkelola-push-${Date.now()}`;
  const icon = (payload && typeof payload.icon === 'string' && payload.icon) || '/pwa-192x192.png';
  const badge = (payload && typeof payload.badge === 'string' && payload.badge) || '/pwa-192x192.png';
  const unreadCount = typeof payload.unreadCount === 'number' ? payload.unreadCount : undefined;

  const tasks = [];

  if (typeof unreadCount === 'number' && self.navigator && typeof self.navigator.setAppBadge === 'function') {
    tasks.push(
      (unreadCount > 0
        ? self.navigator.setAppBadge(unreadCount)
        : self.navigator.clearAppBadge()
      ).catch(() => null)
    );
  }

  tasks.push(
    self.registration.showNotification(title, {
      body,
      icon,
      badge,
      tag,
      renotify: true,
      silent: false,
      vibrate: [150, 80, 150],
      data: { url, kind },
    })
  );

  // Inform any open window so its notification list refreshes immediately
  tasks.push(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('postMessage' in client) {
          client.postMessage({ type: 'PUSH_RECEIVED', kind, title });
        }
      }
    })
  );

  event.waitUntil(Promise.all(tasks));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const targetUrl = data.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('postMessage' in client) {
            client.postMessage({ type: 'OPEN_NOTIFICATIONS', url: targetUrl, kind: data.kind });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('postMessage' in client) {
          client.postMessage({ type: 'PUSH_SUBSCRIPTION_CHANGED' });
        }
      }
    })
  );
});
