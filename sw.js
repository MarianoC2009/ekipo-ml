// Ekipo ML: avisos (notificaciones push) y número en el icono
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
const BK=()=>self.registration.scope+'__badge';
async function bump(){const c=await caches.open('ekipo-badge');const r=await c.match(BK());let n=r?(+(await r.text())||0):0;n++;await c.put(BK(),new Response(String(n)));return n}
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){d={title:'Ekipo ML',body:e.data?e.data.text():''}}
 e.waitUntil((async()=>{const n=await bump();try{if(self.navigator.setAppBadge)await self.navigator.setAppBadge(n)}catch(x){}
  await self.registration.showNotification(d.title||'Ekipo ML',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||('ekipo-'+Date.now()),renotify:true,silent:false,data:{k:d.k||''}})})())});
self.addEventListener('notificationclick',e=>{e.notification.close();const k=(e.notification.data||{}).k||'';e.waitUntil((async()=>{const cs=await self.clients.matchAll({type:'window',includeUncontrolled:true});if(cs.length){if(k)cs[0].postMessage({open:k});return cs[0].focus()}return self.clients.openWindow(self.registration.scope+(k.startsWith('med:')?'?med='+encodeURIComponent(k.slice(4)):''))})())});
