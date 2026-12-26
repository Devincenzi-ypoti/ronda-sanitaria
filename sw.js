// Abre o app NA HORA com os arquivos guardados no celular e atualiza por trás quando tiver internet.
// Os dados (Supabase) não passam por aqui.
const CACHE = 'ronda-v48';
// mudam a cada versão: sempre baixados de novo, e todos juntos
const APP = ['index.html', 'config.js', 'manifest.json'];
// quase nunca mudam: aproveita os que já estão no celular
const LIBS = ['lib/supabase.js', 'icon-192.png', 'icon-512.png', 'lib/xlsx.full.min.js', 'lib/jspdf.umd.min.js', 'lib/jspdf.plugin.autotable.min.js'];

async function baixar(c, f) {
  const r = await fetch(new Request(f, { cache: 'reload' }));
  if (!r.ok) throw new Error(f + ' ' + r.status);
  await c.put(f, r);
}
self.addEventListener('install', e => {
  // Se faltar QUALQUER arquivo (sinal fraco), a instalação falha e o celular continua com a versão antiga completa.
  e.waitUntil((async () => {
    const velhos = new Map();
    for (const f of LIBS) { const v = await caches.match(f, { ignoreSearch: true }); if (v) velhos.set(f, v); }
    const c = await caches.open(CACHE);
    await Promise.all(APP.map(f => baixar(c, f)));
    await Promise.all(LIBS.map(f => velhos.has(f) ? c.put(f, velhos.get(f)) : baixar(c, f)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ronda-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // não interfere no Supabase
  const chave = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const guardado = await c.match(chave, { ignoreSearch: true });
    if (guardado) return guardado;                       // a versão nova chega inteira pelo "install"
    try {
      const r = await fetch(e.request);
      if (r.ok && r.type === 'basic') e.waitUntil(c.put(chave, r.clone()).catch(() => {}));
      return r;
    } catch (err) {
      if (e.request.mode === 'navigate') { const i = await c.match('index.html'); if (i) return i; }
      throw err;
    }
  })());
});
