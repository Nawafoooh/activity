// يفتح التطبيق دون اتصال: الشبكة أولًا ليصل كل تحديث، والنسخة المحفوظة عند انقطاعها
const C='halaqah-app-1', F='halaqah-fonts-1';
const FILES=['./','style.css','quran.js','core.js','store.js','app.js','config.js','teacher.js','parent.js','sdk/firebase-app.js','sdk/firebase-auth.js','sdk/firebase-firestore.js','sdk/firebase-firestore-lite.js','manifest.webmanifest','icon-192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'no-cache'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(L=>Promise.all(L.filter(k=>/^halaqah-/.test(k)&&k!==C&&k!==F).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{ const r=e.request, u=new URL(r.url); if(r.method!=='GET') return;
  if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return e.respondWith(caches.open(F).then(async c=>await c.match(r)||fetch(r).then(x=>{ if(x.ok||x.type==='opaque') c.put(r,x.clone()); return x; })));
  if(u.origin!==location.origin||!r.url.startsWith(self.registration.scope)) return;
  const key=r.mode==='navigate'?'./':r;
  e.respondWith(fetch(r.mode==='navigate'?r:new Request(r,{cache:'no-cache'})).then(x=>{ if(x.ok){ const y=x.clone(); e.waitUntil(caches.open(C).then(c=>c.put(key,y))); } return x; }).catch(async()=>await (await caches.open(C)).match(key,{ignoreSearch:true})||Response.error())); });
