// Réglage « Garder les moteurs de lecture sur cet appareil » : dialogue avec app/sw-moteurs.js.
// Rien n'est gardé sans l'accord de l'utilisateur ; en navigation privée (ou sans service worker), l'appli se comporte comme avant.

const disponible = () => 'serviceWorker' in navigator && 'caches' in window && window.isSecureContext;

/** Enregistre le service worker des moteurs (il laisse tout passer tant que le réglage n'est pas choisi). */
export function installer() {
  if (!disponible()) return;
  navigator.serviceWorker.register(new URL('../sw-moteurs.js', import.meta.url).href).catch(e => console.warn('Moteurs : service worker indisponible', e));
}

async function demander(ordre, delai = 15 * 60e3) {
  if (!disponible()) throw new Error('Cet appareil (ou la navigation privée) ne permet pas de garder les moteurs.');
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, ko) => setTimeout(() => ko(new Error('Service worker indisponible (navigation privée ?)')), 5000))]);
  const sw = reg.active;
  if (!sw) throw new Error('Service worker pas encore actif : réessayez dans un instant.');
  return new Promise((ok, ko) => {
    const canal = new MessageChannel();
    const t = setTimeout(() => ko(new Error('Pas de réponse du service worker.')), delai);
    canal.port1.onmessage = e => { clearTimeout(t); e.data && e.data.ok === false ? ko(new Error(e.data.erreur || 'Échec')) : ok(e.data); };
    sw.postMessage(ordre, [canal.port2]);
  });
}

/** { garde, complet, fichiers, total, taille, version } ou null si impossible sur cet appareil. */
export const etat = () => demander('etat', 10000).catch(() => null);
/** Télécharge et garde les moteurs (≈ 32 Mo), et demande au navigateur de ne pas les effacer de lui-même. */
export async function garder() {
  const r = await demander('garder');
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch { /* facultatif */ }
  return r;
}
export const oublier = () => demander('oublier', 60000);

export const mo = n => (n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';
