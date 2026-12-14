// Carnet de route — données : mêmes comptes, même relais et même chiffrement qu'Embarquement.
// Les fichiers du relais sont gardés TELS QUELS (chiffrés) sur le téléphone : le carnet s'ouvre sans réseau
// avec le mot de passe (la clé du voyage est emballée dans le fichier cle-<id>, comme sur le relais).
// Avec du réseau : seules les versions sont demandées, puis les seuls fichiers changés.
// Les modifications (répartition) exigent du réseau : pas de file d'attente hors ligne, donc pas de conflit à fusionner.
import * as C from '../../app/js/coffre.js';
import { migrerParents } from '../../app/js/pieces.js';
import { VOYAGE_DEFAUT } from '../../app/js/base.js';

const BASE = 'carnet-de-route', DUREE_SESSION = 24 * 3600 * 1000;
const ouvrirBase = () => new Promise((ok, ko) => {
  const r = indexedDB.open(BASE, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('fichiers'); r.result.createObjectStore('etat'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
async function op(magasin, mode, f) {
  const db = await ouvrirBase();
  return new Promise((ok, ko) => {
    const t = db.transaction(magasin, mode), req = f(t.objectStore(magasin));
    t.oncomplete = () => { db.close(); ok(req && req.result); }; t.onerror = () => { db.close(); ko(t.error); };
  });
}
const lireEtat = k => op('etat', 'readonly', s => s.get(k)).catch(() => null);
const ecrireEtat = (k, v) => op('etat', 'readwrite', s => s.put(v, k));
const enc = new TextEncoder(), dec = new TextDecoder();

export const VIDE_REPARTITION = () => ({ v: 1, familles: [], logement: {}, adultes: {} });

export class Carnet {
  constructor() {
    this.fichiers = new Map();   // nom → { contenu, version } (chiffrés)
    this.voyage = null; this.personnes = new Map(); this.annuaire = { eleves: [] }; this.photos = {}; this.repartition = VIDE_REPARTITION();
    this.memoire = false;        // mode démonstration : rien n'est gardé sur l'appareil
    this.derniereSynchro = null; this.illisibles = [];
  }
  appel(action, extra = {}) { return C.appeler(this.url, { action, id: this.id, jeton: this.jeton, ...extra }); }

  // ---------- ouverture ----------
  /** Compte dont la copie est sur ce téléphone, ou null. */
  static async compteLocal() { return lireEtat('compte'); }

  /** Première connexion ou reconnexion : avec du réseau si possible, sinon avec la copie du téléphone. Renvoie 'en_ligne' ou 'hors_ligne'. */
  async connecter(url, id, mdp) {
    this.url = url; this.id = id.trim().toLowerCase();
    this.jeton = await C.jeton(this.id, mdp);
    const local = await Carnet.compteLocal();
    if (local && local.id === this.id) { await this.chargerLocal(); this.url = this.url || local.url; }
    else { this.fichiers = new Map(); if (local && !this.memoire) await op('fichiers', 'readwrite', s => s.clear()); }   // autre compte : la copie précédente est effacée
    // copie déjà sur le téléphone : le mot de passe l'ouvre tout de suite, la mise à jour se fait ensuite en arrière-plan
    const ficheLocale = this.fichiers.get('cle-' + this.id);
    if (ficheLocale && this.fichiers.has('voyage')) {
      try {
        this.cle = await this.deballer(JSON.parse(ficheLocale.contenu), mdp);
        await this.dechiffrerTout();
        return 'local';
      } catch (e) { this.cle = null; if (!navigator.onLine) throw e; }   // mot de passe changé depuis : on demande au relais
    }
    let enLigne = true;
    try { await this.synchroniser(); }
    catch (e) {
      if (e.code !== 'reseau' || !this.fichiers.size) throw e;
      enLigne = false;  // pas de réseau : on ouvre la copie du téléphone avec le mot de passe
    }
    const fiche = this.fichiers.get('cle-' + this.id);
    if (!fiche) throw new Error('Pas d\'accès au voyage pour ce compte : demandez à un administrateur.');
    this.cle = await this.deballer(JSON.parse(fiche.contenu), mdp);
    await this.dechiffrerTout();
    if (!this.memoire) await ecrireEtat('compte', { id: this.id, url: this.url, role: this.role, derniereSynchro: this.derniereSynchro });
    return enLigne ? 'en_ligne' : 'hors_ligne';
  }
  async deballer(fiche, mdp) {
    try { return await C.deballer(fiche, mdp, this.id); }
    catch {
      if (fiche.precedent) { try { return await C.deballer(fiche.precedent, mdp, this.id); } catch { /* suite */ } }
      throw new Error('Mot de passe incorrect.');
    }
  }
  /** Reprise de la session mémorisée (24 h) : aucune saisie, même sans réseau. */
  async reprendre(s) {
    this.url = s.url; this.id = s.id; this.role = s.role; this.jeton = s.jeton; this.cle = s.cle;
    await this.chargerLocal();
    await this.dechiffrerTout();
  }
  async chargerLocal() {
    const tous = await op('fichiers', 'readonly', s => s.getAll()).catch(() => []);
    this.fichiers = new Map((tous || []).map(f => [f.nom, { contenu: f.contenu, version: f.version }]));
    const c = await Carnet.compteLocal();
    if (c) { this.derniereSynchro = c.derniereSynchro || null; this.role = this.role || c.role; }
  }

  // ---------- synchronisation ----------
  /** Demande les versions au relais, puis télécharge les seuls fichiers changés. Renvoie le nombre de fichiers mis à jour. */
  async synchroniser() {
    let liste, complet = null;
    // première fois (rien sur le téléphone) : tout lire en une seule fois ; ensuite, les versions puis les seuls fichiers changés
    try {
      if (!this.fichiers.size) throw Object.assign(new Error(), { code: 'action_inconnue' });
      const r = await this.appel('versions'); liste = r.versions; this.role = r.role;
    } catch (e) {
      if (e.code !== 'action_inconnue') throw e;
      const r = await this.appel('lireTout'); complet = r.fichiers; this.role = r.role;   // relais pas encore mis à jour
      liste = complet.map(f => ({ nom: f.nom, version: f.version }));
    }
    const changes = liste.filter(f => !this.fichiers.has(f.nom) || this.fichiers.get(f.nom).version !== f.version).map(f => f.nom);
    const disparus = [...this.fichiers.keys()].filter(n => !liste.some(f => f.nom === n));
    let recus = complet ? complet.filter(f => changes.includes(f.nom)) : [];
    if (!complet) for (let i = 0; i < changes.length; i += 100) recus = recus.concat((await this.appel('lire', { noms: changes.slice(i, i + 100) })).fichiers);
    for (const f of recus) this.fichiers.set(f.nom, { contenu: f.contenu, version: f.version });
    for (const n of disparus) this.fichiers.delete(n);
    this.derniereSynchro = new Date().toISOString();
    if (!this.memoire) {
      await op('fichiers', 'readwrite', s => { for (const f of recus) s.put({ nom: f.nom, contenu: f.contenu, version: f.version }, f.nom); for (const n of disparus) s.delete(n); });
      const c = (await Carnet.compteLocal()) || {};
      await ecrireEtat('compte', { ...c, id: this.id, url: this.url, role: this.role, derniereSynchro: this.derniereSynchro });
    }
    if (this.cle && (recus.length || disparus.length)) await this.dechiffrerTout();
    return recus.length + disparus.length;
  }

  async dechiffrerTout() {
    this.personnes = new Map(); this.annuaire = { eleves: [] }; this.photos = {}; this.repartition = VIDE_REPARTITION(); this.illisibles = [];
    for (const [nom, f] of this.fichiers) {
      try {
        if (nom === 'voyage') this.voyage = { ...VOYAGE_DEFAUT, ...await C.dechiffrer(this.cle, nom, f.contenu) };
        else if (nom === 'annuaire') this.annuaire = await C.dechiffrer(this.cle, nom, f.contenu);
        else if (nom === 'photos') this.photos = await C.dechiffrer(this.cle, nom, f.contenu);
        else if (nom === 'repartition') this.repartition = { ...VIDE_REPARTITION(), ...await C.dechiffrer(this.cle, nom, f.contenu) };
        else if (nom.startsWith('p-')) { const p = await C.dechiffrer(this.cle, nom, f.contenu); migrerParents(p); this.personnes.set(p.id, p); }
      } catch { if (!nom.startsWith('cle-')) this.illisibles.push(nom); }
    }
    if (!this.voyage) throw new Error('Le voyage n\'est pas encore créé dans Embarquement.');
  }

  /** Enregistre la répartition (réseau obligatoire). En cas de conflit, recharge et signale. */
  async enregistrerRepartition(rep) {
    if (this.memoire === false && typeof navigator !== 'undefined' && navigator.onLine === false) throw new C.ErreurRelais('reseau');
    const contenu = await C.chiffrer(this.cle, 'repartition', { ...rep, modifLe: new Date().toISOString(), modifPar: this.id });
    const actuelle = this.fichiers.get('repartition');
    try {
      const r = await this.appel('ecrireLot', { fichiers: [{ nom: 'repartition', contenu, version: actuelle ? actuelle.version : null }] });
      this.fichiers.set('repartition', { contenu, version: r.versions.repartition });
      if (!this.memoire) await op('fichiers', 'readwrite', s => s.put({ nom: 'repartition', contenu, version: r.versions.repartition }, 'repartition'));
      this.repartition = await C.dechiffrer(this.cle, 'repartition', contenu);
    } catch (e) {
      if (e.code === 'conflit') { await this.synchroniser(); throw new Error('Un collègue a modifié la répartition entre-temps : elle vient d\'être rechargée, refaites votre geste.'); }
      if (e.code === 'requete_invalide') throw new Error('Le relais refuse la répartition : il doit être mis à jour (mode d\'emploi du Carnet de route).');
      throw e;
    }
  }

  // ---------- « Prêt pour le départ » ----------
  async pret() {
    const raisons = [];
    if (this.memoire) return { pret: false, raisons: ['mode démonstration : rien n\'est gardé sur ce téléphone'] };
    const appli = 'serviceWorker' in navigator && !!navigator.serviceWorker.controller && (await caches.keys()).some(k => k.startsWith('carnet-de-route'));
    if (!appli) raisons.push('l\'appli n\'est pas encore gardée pour un usage sans réseau (rouvrez-la une fois avec du réseau)');
    if (!this.fichiers.has('voyage') || !this.fichiers.has('cle-' + this.id)) raisons.push('les données du voyage ne sont pas sur ce téléphone');
    if (this.illisibles.length) raisons.push(`${this.illisibles.length} fichier(s) illisible(s)`);
    if (!this.derniereSynchro) raisons.push('jamais mis à jour');
    else if (Date.now() - new Date(this.derniereSynchro) > 24 * 3600 * 1000) raisons.push('dernière mise à jour il y a plus de 24 h');
    let persistant = null;
    try { persistant = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch { /* inconnu */ }
    return { pret: !raisons.length, raisons, persistant };
  }

  /** Efface tout de ce téléphone (copie chiffrée et session). */
  static async effacer() {
    await op('fichiers', 'readwrite', s => s.clear()).catch(() => {});
    await op('etat', 'readwrite', s => s.clear()).catch(() => {});
  }
}

// ---------- « Rester connecté » 24 h : clé du voyage non exportable, jeton chiffré par une clé d'appareil ----------
export async function memoriserSession(c) {
  const appareil = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const jetonChiffre = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, appareil, enc.encode(c.jeton));
  const brute = await crypto.subtle.exportKey('raw', c.cle);
  const cleFigee = await crypto.subtle.importKey('raw', brute, 'AES-GCM', false, ['encrypt', 'decrypt']);
  await ecrireEtat('session', { url: c.url, id: c.id, role: c.role, appareil, iv, jetonChiffre, cle: cleFigee, expire: Date.now() + DUREE_SESSION });
}
export async function sessionValide() {
  const s = await lireEtat('session');
  if (!s) return null;
  if (s.expire < Date.now()) { await oublierSession(); return null; }
  const jeton = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv }, s.appareil, s.jetonChiffre));
  return { url: s.url, id: s.id, role: s.role, jeton, cle: s.cle, expire: s.expire };
}
export const oublierSession = () => op('etat', 'readwrite', s => s.delete('session')).catch(() => {});
