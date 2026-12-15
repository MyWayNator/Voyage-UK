// Service worker du Carnet de route : garde l'appli sur le téléphone pour l'ouvrir sans réseau.
// Les données (chiffrées) sont gardées à part, par l'appli elle-même. Les appels au relais ne passent jamais par ce cache.
const VERSION = 'carnet-de-route-2026-12-15c';
const CHARTES = ['bletchley', 'camden', 'ivoire-rouge', 'neutre', 'normandy', 'nuit-enchantee', 'sceau-royal', 'trip-london', 'vert-anglais', 'windsor'];
const FICHIERS = ['./', 'index.html', 'carnet.css', 'manifest.webmanifest', 'icones/icone-192.png', 'icones/icone-512.png',
  'js/carnet.js', 'js/donnees.js', 'js/repartition.js', 'js/demo.js',
  '../app/app.css', '../app/js/coffre.js', '../app/js/chartes.js', '../app/js/regles.js', '../app/js/pronote.js', '../app/js/fichesent.js',
  '../app/js/pieces.js', '../app/js/base.js', '../app/js/demo.js', '../app/js/relaislocal.js',
  ...CHARTES.flatMap(c => [`../app/img/chartes/${c}-96.webp`, `../app/img/chartes/${c}-256.webp`])];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('carnet-de-route') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
// Le cache d'abord (ouverture immédiate, même sans réseau), puis mise à jour en arrière-plan.
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const enCache = await c.match(r, { ignoreSearch: true });
    const reseau = fetch(r).then(rep => { if (rep.ok) c.put(r, rep.clone()); return rep; }).catch(() => null);
    if (enCache) { e.waitUntil(reseau); return enCache; }
    return (await reseau) || new Response('Hors ligne', { status: 503, statusText: 'Hors ligne' });
  }));
});
