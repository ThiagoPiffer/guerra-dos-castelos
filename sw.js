// Guerra dos Castelos 3D — service worker do app instalado (PWA)
// - o jogo (index.html) vem sempre da internet primeiro (atualizações na hora) e usa a cópia guardada só sem internet
// - bibliotecas com versão fixa (three, peerjs, mqtt, firebase) e ícones ficam guardados no aparelho
// - não mexe em nada da pasta bomba-na-marmita (outro jogo do mesmo site)
const CACHE = 'gdc-v1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './favicon-64.png'];
const LIBS = [
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js',
  'https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled([...CORE, ...LIBS].map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('gdc-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const base = new URL('./', self.registration.scope).pathname; // /guerra-dos-castelos/
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (!url.pathname.startsWith(base) || url.pathname.startsWith(base + 'bomba-na-marmita')) return;
    const rel = url.pathname.slice(base.length);
    if (rel === '' || rel === 'index.html') {            // o jogo: internet primeiro
      e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', cp)); } return r; })
        .catch(() => caches.match('./index.html')));
      return;
    }
    if (/^(icon-|apple-touch-icon|favicon-|manifest\.webmanifest)/.test(rel)) {
      e.respondWith(caches.match(req).then(m => m || fetch(req)));
    }
    return;
  }
  if ((url.hostname === 'cdn.jsdelivr.net' && /@\d/.test(url.pathname)) || (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'))) {
    e.respondWith(caches.match(req).then(m => m || fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; })));
  }
});
