// No fetch handler or Cache Storage. All routes, including authenticated ones, go to the network.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      const data = event.data?.json();
      if (!/^[a-f0-9-]{36}$/.test(data?.id)) return;
      const copy = await fetch('/notification-copy', { cache: 'no-store' })
        .then((r) => r.json())
        .catch(() => ({ title: self.location.hostname }));
      await self.registration.showNotification(copy.title, { body: copy.body, tag: data.id });
    })(),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/notifications'));
});
