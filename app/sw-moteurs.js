// Moteurs de lecture gardés sur l'appareil (réglage « Garder les moteurs de lecture sur cet appareil »).
// Ce service worker ne s'occupe QUE des fichiers de lib/moteur/ : tout le reste de l'appli passe par le réseau, comme avant.
// - Sans le réglage : il laisse passer (les moteurs sont téléchargés à chaque ouverture, comme avant).
// - Avec le réglage : il les sert depuis l'appareil ; ils ne sont retéléchargés que lorsqu'une version de l'appli les change.
// Changer VERSION à chaque modification d'un fichier de lib/moteur/ : l'ancienne copie est alors effacée et remplacée.
const VERSION = 'moteurs-2026-12-11';
const CACHE = 'voyage-uk-' + VERSION;
const GARDER = 'voyage-uk-moteurs-garder';   // petite marque : l'utilisateur a choisi de garder les moteurs
const FICHIERS = ['opencv.js', 'ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm',
  'mrz_rec.onnx', 'ppocr_det.onnx', 'ppocr_rec.onnx', 'ppocr_dict.txt', 'pdf.min.mjs', 'pdf.worker.min.mjs'];
const DOSSIER = new URL('lib/moteur/', self.registration.scope).href;
const estMoteur = url => url.startsWith(DOSSIER) && FICHIERS.includes(url.slice(DOSSIER.length).split(/[?#]/)[0]);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  // efface les copies d'anciennes versions (elles seront reprises dans la nouvelle à la prochaine lecture)
  for (const k of await caches.keys()) if (k.startsWith('voyage-uk-moteurs-') && k !== GARDER && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const garde = async () => { try { return await caches.has(GARDER); } catch { return false; } };

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !estMoteur(e.request.url)) return;
  e.respondWith((async () => {
    const cle = e.request.url.split(/[?#]/)[0];
    try {
      const c = await caches.open(CACHE);
      const r = await c.match(cle);
      if (r) return r;
      const n = await fetch(e.request);
      if (n.ok && await garde()) c.put(cle, n.clone()).catch(() => {});
      return n;
    } catch { return fetch(e.request); }
  })());
});

async function etat() {
  const oui = await garde();
  let taille = 0, n = 0;
  if (await caches.has(CACHE)) {
    const c = await caches.open(CACHE);
    for (const f of FICHIERS) {
      const r = await c.match(DOSSIER + f);
      if (!r) continue;
      n++;
      taille += Number(r.headers.get('content-length')) || (await r.blob()).size;
    }
  }
  return { garde: oui, complet: n === FICHIERS.length, fichiers: n, total: FICHIERS.length, taille, version: VERSION };
}

self.addEventListener('message', e => {
  const port = e.ports[0];
  const repondre = x => port && port.postMessage(x);
  (async () => {
    try {
      if (e.data === 'garder') {
        await (await caches.open(GARDER)).put('/marque', new Response('1'));
        const c = await caches.open(CACHE);
        for (const f of FICHIERS) if (!(await c.match(DOSSIER + f))) await c.add(DOSSIER + f);
      } else if (e.data === 'oublier') {
        for (const k of await caches.keys()) if (k.startsWith('voyage-uk-moteurs-')) await caches.delete(k);
        await caches.delete(GARDER);
      }
      repondre({ ok: true, ...(await etat()) });
    } catch (err) { repondre({ ok: false, erreur: String(err && err.message || err), ...(await etat().catch(() => ({}))) }); }
  })();
});
