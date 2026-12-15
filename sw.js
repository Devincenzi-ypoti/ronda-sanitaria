// Abre o app NA HORA com os arquivos guardados no celular e atualiza por trás quando tiver internet.
// Os dados (Supabase) não passam por aqui.
const CACHE = 'ronda-v19';
const FILES = ['./', 'index.html', 'config.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'lib/supabase.js',
  'lib/xlsx.full.min.js', 'lib/jspdf.umd.min.js', 'lib/jspdf.plugin.autotable.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(f).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // não interfere no Supabase
  const chave = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith(caches.open(CACHE).then(async c => {
    const guardado = await c.match(chave, { ignoreSearch: true });
    const daRede = fetch(e.request).then(r => { if (r.ok) c.put(chave, r.clone()); return r; });
    if (guardado) { e.waitUntil(daRede.catch(() => {})); return guardado; } // rápido: usa o guardado e atualiza por trás
    return daRede.catch(() => c.match('index.html'));
  }));
});
