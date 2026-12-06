// Intentionally cache only the public offline notice. No session, API, media, HTML app shell or user data.
const CACHE='edumentor-offline-v2'
const offline=new URL('offline.html',self.registration.scope).href
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(c=>c.add(offline)).then(()=>self.skipWaiting()))})
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('edumentor-offline-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))})
self.addEventListener('fetch',event=>{const r=event.request;if(r.method!=='GET'||r.mode!=='navigate'||!r.url.startsWith(self.registration.scope))return;event.respondWith(fetch(r,{cache:'no-store'}).catch(async()=>await caches.match(offline)||new Response('Offline — reconnect and try again',{status:503,headers:{'Content-Type':'text/plain'}})))})
