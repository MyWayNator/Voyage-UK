// « Rester connecté » sur un appareil personnel : la session est gardée au plus 8 h dans le navigateur.
// La clé du voyage y est stockée NON EXPORTABLE (le navigateur peut s'en servir, pas la recopier) ;
// le jeton de connexion est chiffré avec une clé d'appareil elle aussi non exportable.
const BASE = 'voyage-uk', MAGASIN = 'session', DUREE = 8 * 3600 * 1000;
const ouvrir = () => new Promise((ok, ko) => {
  const r = indexedDB.open(BASE, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN);
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
async function op(mode, f) {
  const db = await ouvrir();
  return new Promise((ok, ko) => { const t = db.transaction(MAGASIN, mode); const req = f(t.objectStore(MAGASIN)); t.oncomplete = () => ok(req && req.result); t.onerror = () => ko(t.error); });
}
const enc = new TextEncoder(), dec = new TextDecoder();

export async function memoriser({ url, id, role, jeton, cle }) {
  const appareil = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const jetonChiffre = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, appareil, enc.encode(jeton));
  const brute = await crypto.subtle.exportKey('raw', cle);
  const cleFigee = await crypto.subtle.importKey('raw', brute, 'AES-GCM', false, ['encrypt', 'decrypt']);
  await op('readwrite', s => s.put({ url, id, role, appareil, iv, jetonChiffre, cle: cleFigee, expire: Date.now() + DUREE }, 'courante'));
}
/** Session mémorisée encore valable, ou null (une session expirée est effacée). */
export async function lire() {
  try {
    const s = await op('readonly', st => st.get('courante'));
    if (!s) return null;
    if (s.expire < Date.now()) { await oublier(); return null; }
    return s;
  } catch { return null; }
}
export async function ouvrirSession(s) {
  const jeton = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv }, s.appareil, s.jetonChiffre));
  return { url: s.url, id: s.id, role: s.role, jeton, cle: s.cle, expire: s.expire };
}
export async function oublier() { try { await op('readwrite', s => s.delete('courante')); } catch { /* rien à effacer */ } }
