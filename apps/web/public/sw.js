// Never cache private routes, API responses, media, guest tokens or pushed content.
const offlineCache = 'lamma-offline-v1';
self.addEventListener('install', event => event.waitUntil((async()=>{
  const response=await fetch('/offline',{credentials:'omit',redirect:'error',cache:'no-store'});
  if(!response.ok || response.headers.get('X-Lamma-Offline')!=='1')throw Error('Offline page unavailable');
  await (await self.caches.open(offlineCache)).put('/offline',response);
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async()=>{
  for(const key of await self.caches.keys()) if(key.startsWith('lamma-offline-') && key!==offlineCache)await self.caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  const url=new URL(req.url);
  if(req.method!=='GET'||req.mode!=='navigate'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
  event.respondWith(fetch(req).catch(async()=> (await self.caches.open(offlineCache)).match('/offline')));
});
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
