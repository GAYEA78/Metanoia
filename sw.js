// Hors connexion : la dernière version de l'appli reste disponible. L'API n'est jamais mise en cache.
const CACHE = 'aronastan-__BUILD__', LIBS = 'aronastan-libs';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/badge.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('aronastan-') && k !== CACHE && k !== LIBS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate' && url.origin === location.origin && url.pathname === '/') {
    // Réseau d'abord ; une redirection vers la page de connexion passe telle quelle.
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([fetch(req), new Promise((_, no) => setTimeout(no, 5000))]);
        if (res.ok && res.type === 'basic') e.waitUntil(cache.put('/', res.clone()));
        return res;
      } catch { return (await cache.match('/')) || fetch(req); }
    })());
    return;
  }
  const lib = url.hostname === 'cdnjs.cloudflare.com' || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || (url.origin === location.origin && (url.pathname.startsWith('/api/images/') || url.pathname.startsWith('/corps/') || url.pathname.startsWith('/arena/')));
  const shell = url.origin === location.origin && SHELL.includes(url.pathname);
  if (!lib && !shell) return;
  e.respondWith((async () => {
    const cache = await caches.open(lib ? LIBS : CACHE), hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') e.waitUntil(cache.put(req, res.clone()));
    return res;
  })());
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'Aronastan', {body:d.body || '', tag:d.tag, icon:'/icons/icon-192.png', badge:'/icons/badge.png', data:{url:d.url || '/'}}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || '/', location.origin);
  e.waitUntil((async () => {
    const win = (await self.clients.matchAll({type:'window', includeUncontrolled:true}))[0];
    if (win) { win.postMessage({go:target.hash}); return win.focus(); }
    return self.clients.openWindow(target.href);
  })());
});
