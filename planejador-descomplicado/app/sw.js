// Permite abrir o app sem sinal no mercado. Rede primeiro; cópia guardada só quando falta internet.
const CACHE = 'planejador-2', ARQ = ['./', 'estilo.css', 'config.js', 'catalogo.js', 'nucleo.js', 'nuvem.js', 'pdf.js', 'app.js', 'lib/jspdf.umd.min.js', 'icones/logo.png',
  ...['frango-legumes', 'crepioca', 'iogurte', 'omelete', 'panqueca-banana'].map(f => `fotos/${f}.jpg`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQ)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
