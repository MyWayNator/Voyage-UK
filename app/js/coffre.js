// Chiffrement (WebCrypto) et dialogue avec le relais.
// Rien ne sort de l'appareil en clair : le relais ne reçoit que des fichiers chiffrés
// et l'empreinte du jeton de connexion (jamais le mot de passe).

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = octets => { let s = ''; const u = new Uint8Array(octets); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const deB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const hex = octets => [...new Uint8Array(octets)].map(b => b.toString(16).padStart(2, '0')).join('');
const alea = n => crypto.getRandomValues(new Uint8Array(n));

const ITER_JETON = 300000, ITER_CLE = 600000;

async function pbkdf2(mdp, sel, iterations) {
  const base = await crypto.subtle.importKey('raw', enc.encode(mdp.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations }, base, 256);
}

/** Jeton de connexion (envoyé au relais) : dérivé du mot de passe et de l'identifiant. */
export async function jeton(id, mdp) {
  return hex(await pbkdf2(mdp, enc.encode('voyage-uk/acces/' + id), ITER_JETON));
}
/** Empreinte du jeton, seule information conservée par le relais. */
export async function empreinte(texte) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(texte)));
}

/** Clé personnelle (jamais envoyée) qui protège la clé du voyage. */
async function clePerso(mdp, sel) {
  const bits = await pbkdf2(mdp, sel, ITER_CLE);
  return crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function nouvelleCleVoyage() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}
/** Emballe la clé du voyage avec le mot de passe d'un prof → contenu du fichier cle-<id>. */
export async function emballer(cleVoyage, mdp, id, provisoire) {
  const sel = alea(16), iv = alea(12);
  const brute = await crypto.subtle.exportKey('raw', cleVoyage);
  const k = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode('cle-' + id) }, await clePerso(mdp, sel), brute);
  return { v: 1, sel: b64(sel), iv: b64(iv), k: b64(k), provisoire: !!provisoire };
}
export async function deballer(fiche, mdp, id) {
  const brute = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(fiche.iv), additionalData: enc.encode('cle-' + id) },
    await clePerso(mdp, deB64(fiche.sel)), deB64(fiche.k));
  return crypto.subtle.importKey('raw', brute, 'AES-GCM', true, ['encrypt', 'decrypt']);
}

/** Chiffre un objet ; le nom du fichier est lié au chiffré (un fichier ne peut pas être substitué à un autre). */
export async function chiffrer(cle, nom, objet) {
  const iv = alea(12);
  const d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(nom) }, cle, enc.encode(JSON.stringify(objet)));
  return JSON.stringify({ v: 1, iv: b64(iv), d: b64(d) });
}
export async function dechiffrer(cle, nom, texte) {
  const { iv, d } = JSON.parse(texte);
  const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(iv), additionalData: enc.encode(nom) }, cle, deB64(d));
  return JSON.parse(dec.decode(clair));
}

// ---------- relais ----------
export class ErreurRelais extends Error {
  constructor(code, detail) { super(MESSAGES[code] || code); this.code = code; this.detail = detail; }
}
const MESSAGES = {
  refuse: 'Identifiant ou mot de passe incorrect.',
  conflit: 'Un collègue a modifié ce dossier entre-temps.',
  occupe: 'Le relais est occupé, réessayez dans un instant.',
  reserve_admin: 'Action réservée aux administrateurs.',
  dernier_admin: 'Impossible de retirer le dernier administrateur.',
  reseau: 'Relais injoignable : vérifiez la connexion internet et l\'adresse du relais.',
  serveur: 'Erreur du relais.',
  requete_invalide: 'Requête refusée par le relais. S\'il s\'agit des photos, le relais doit être mis à jour (mode d\'emploi, « Mettre à jour le relais »).'
};

/** Appel du relais : POST en text/plain (pas de requête préalable CORS). */
let relaisLocal = null;
/** Mode démonstration : les appels vont à un relais en mémoire, jamais sur le réseau. */
export function utiliserRelaisLocal(r) { relaisLocal = r; }
export async function appeler(url, corps) {
  if (url === 'demo:') {
    if (!relaisLocal) throw new ErreurRelais('reseau', 'relais de démonstration absent');
    const r = await relaisLocal.appeler(JSON.parse(JSON.stringify(corps)));
    if (!r.ok) throw new ErreurRelais(r.erreur, r);
    return r;
  }
  let rep;
  try {
    rep = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corps), redirect: 'follow' });
  } catch (e) { throw new ErreurRelais('reseau', String(e)); }
  let r;
  try { r = await rep.json(); } catch (e) { throw new ErreurRelais('reseau', 'réponse illisible (' + rep.status + ')'); }
  if (!r.ok) throw new ErreurRelais(r.erreur, r);
  return r;
}
