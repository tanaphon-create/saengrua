/* เปิดได้แม้ไม่มีเน็ต: ไฟล์แอปเอาของใหม่ก่อน ถ้าไม่มีเน็ตใช้ของที่เก็บไว้ */
const C = 'saengrua-v5', SHELL = ['./','index.html','css/app.css','js/app.js','js/data.js','js/engine.js','js/art.js','js/store.js','manifest.webmanifest','icons/icon.svg','icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('saengrua-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (u.origin !== location.origin && !font) return;
  const put = r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; };
  if (font) e.respondWith(caches.match(e.request).then(h => h || fetch(e.request).then(put)));
  else e.respondWith(fetch(e.request).then(put).catch(() => caches.match(e.request, { ignoreSearch: true }).then(h => h || caches.match('index.html'))));
});
