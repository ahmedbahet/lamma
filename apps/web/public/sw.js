// No fetch handler or Cache Storage. All routes, including authenticated ones, go to the network.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
