// Agenda M: service worker mínimo (instalable; sin caché para que siempre cargue la última versión)
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',()=>{});
