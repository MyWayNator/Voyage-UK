// Base de données partagée : fichiers chiffrés stockés par le relais.
//   voyage      → réglages du voyage et liste des comptes profs (chiffré avec la clé du voyage)
//   cle-<id>    → clé du voyage emballée avec le mot de passe d'un prof
//   p-<uuid>    → dossier d'un voyageur (chiffré avec la clé du voyage)
//   annuaire    → élèves des classes concernées (Pronote), avec la case « inscrit » ; pas des voyageurs
import * as C from './coffre.js';

export const VOYAGE_DEFAUT = {
  etablissement: '', ville: '',
  depart: '2027-03-21', retour: '2027-03-27',
  margeMois: 3,
  comptes: []        // { id, nom, prenom, role }
};

export class Base {
  constructor(url) {
    this.url = url;
    this.versions = {};       // nom de fichier → version (empreinte MD5 côté relais)
    this.personnes = new Map();
    this.annuaire = { eleves: [] };
    this.voyage = null;
    this.cle = null;
  }

  appel(action, extra = {}) {
    return C.appeler(this.url, { action, id: this.id, jeton: this.jeton, ...extra });
  }

  /** Connexion : renvoie 'ok', 'provisoire' (mot de passe à changer), 'a_creer' (voyage à créer) ou 'sans_cle'. */
  async connecter(id, mdp) {
    this.id = id.trim().toLowerCase();
    this.jeton = await C.jeton(this.id, mdp);
    const r = await this.appel('lireTout');
    this.role = r.role;
    const fichiers = Object.fromEntries(r.fichiers.map(f => [f.nom, f]));
    this.versions = Object.fromEntries(r.fichiers.map(f => [f.nom, f.version]));
    const maCle = fichiers['cle-' + this.id];
    if (!fichiers.voyage) {
      this.mdp = mdp;          // gardé le temps de créer le voyage (premier admin)
      return this.role === 'admin' ? 'a_creer' : 'sans_cle';
    }
    if (!maCle) return 'sans_cle';
    const fiche = JSON.parse(maCle.contenu);
    try { this.cle = await C.deballer(fiche, mdp, this.id); }
    catch (e) {
      // changement de mot de passe interrompu : l'ancienne version est encore là
      if (!fiche.precedent) throw new Error('Clé illisible avec ce mot de passe : demandez à un administrateur de réinitialiser votre accès.');
      this.cle = await C.deballer(fiche.precedent, mdp, this.id);
    }
    await this.charger(r.fichiers);
    if (fiche.provisoire) { this.mdp = mdp; return 'provisoire'; }
    return 'ok';
  }

  async charger(fichiers) {
    this.personnes = new Map();
    this.annuaire = { eleves: [] };
    this.versions = {};
    this.illisibles = [];
    for (const f of fichiers) {
      this.versions[f.nom] = f.version;
      try {
        if (f.nom === 'voyage') this.voyage = { ...VOYAGE_DEFAUT, ...await C.dechiffrer(this.cle, f.nom, f.contenu) };
        else if (f.nom === 'annuaire') this.annuaire = await C.dechiffrer(this.cle, f.nom, f.contenu);
        else if (f.nom.startsWith('p-')) { const p = await C.dechiffrer(this.cle, f.nom, f.contenu); this.personnes.set(p.id, p); }
      } catch (e) { this.illisibles.push(f.nom); }
    }
  }

  async recharger() {
    const r = await this.appel('lireTout');
    this.role = r.role;
    await this.charger(r.fichiers);
  }

  /** Écrit plusieurs fichiers d'un coup (tout ou rien). En cas de conflit, recharge puis signale l'erreur. */
  async ecrire(lot) {
    const corps = lot.map(({ nom, contenu }) => ({ nom, contenu, version: this.versions[nom] || null }));
    const morceaux = [];
    for (let i = 0; i < corps.length; i += 150) morceaux.push(corps.slice(i, i + 150));
    for (const m of morceaux) {
      try {
        const r = await this.appel('ecrireLot', { fichiers: m });
        Object.assign(this.versions, r.versions);
      } catch (e) {
        if (e.code === 'conflit') await this.recharger();
        throw e;
      }
    }
  }

  // ---------- premier démarrage ----------
  async creerVoyage(reglages, compte) {
    this.cle = await C.nouvelleCleVoyage();
    this.voyage = { ...VOYAGE_DEFAUT, ...reglages, comptes: [{ id: this.id, nom: compte.nom, prenom: compte.prenom, role: 'admin' }] };
    await this.ecrire([
      { nom: 'cle-' + this.id, contenu: JSON.stringify(await C.emballer(this.cle, this.mdp, this.id, false)) },
      { nom: 'voyage', contenu: await C.chiffrer(this.cle, 'voyage', this.voyage) }
    ]);
    this.mdp = null;
  }

  // ---------- voyage ----------
  async enregistrerVoyage() {
    await this.ecrire([{ nom: 'voyage', contenu: await C.chiffrer(this.cle, 'voyage', this.voyage) }]);
  }

  // ---------- voyageurs ----------
  nouvelId() { return crypto.randomUUID(); }
  trace(p, quoi) {
    p.historique = p.historique || [];
    p.historique.push({ le: new Date().toISOString(), par: this.id, quoi });
    if (p.historique.length > 200) p.historique.splice(0, p.historique.length - 200);
    p.maj = { le: new Date().toISOString(), par: this.id };
  }
  /** Enregistre des dossiers, et l'annuaire s'il est fourni, en une seule écriture (tout ou rien). */
  async enregistrer(personnes, quoi, annuaire = null) {
    const lot = [];
    for (const p of personnes) {
      if (quoi) this.trace(p, quoi);
      lot.push({ nom: 'p-' + p.id, contenu: await C.chiffrer(this.cle, 'p-' + p.id, p) });
    }
    if (annuaire) lot.push({ nom: 'annuaire', contenu: await C.chiffrer(this.cle, 'annuaire', annuaire) });
    await this.ecrire(lot);
    for (const p of personnes) this.personnes.set(p.id, p);
    if (annuaire) this.annuaire = annuaire;
  }
  async effacerAnnuaire() {
    await this.appel('supprimer', { nom: 'annuaire' });
    delete this.versions.annuaire;
    this.annuaire = { eleves: [] };
  }
  async supprimer(p) {
    await this.appel('supprimer', { nom: 'p-' + p.id });
    this.personnes.delete(p.id);
    delete this.versions['p-' + p.id];
  }

  // ---------- comptes ----------
  async definirAcces(cible, mdpProvisoire, role) {
    const jetonCible = await C.jeton(cible, mdpProvisoire);
    const fiche = await C.emballer(this.cle, mdpProvisoire, cible, true);
    // la clé d'abord : si l'accès échoue ensuite, la clé seule ne sert à rien
    await this.ecrire([{ nom: 'cle-' + cible, contenu: JSON.stringify(fiche) }]);
    await this.appel('accesDefinir', { cible, role, empreinte: await C.empreinte(jetonCible) });
  }
  async ajouterCompte({ id, nom, prenom, role }, mdpProvisoire) {
    id = id.trim().toLowerCase();
    if (this.voyage.comptes.some(c => c.id === id)) throw new Error('Cet identifiant existe déjà.');
    await this.definirAcces(id, mdpProvisoire, role);
    this.voyage.comptes.push({ id, nom, prenom, role });
    await this.enregistrerVoyage();
  }
  async reinitialiserCompte(id, mdpProvisoire) {
    const c = this.voyage.comptes.find(c => c.id === id);
    await this.definirAcces(id, mdpProvisoire, c.role);
  }
  async retirerCompte(id) {
    await this.appel('accesRetirer', { cible: id });
    await this.appel('supprimer', { nom: 'cle-' + id });
    delete this.versions['cle-' + id];
    this.voyage.comptes = this.voyage.comptes.filter(c => c.id !== id);
    await this.enregistrerVoyage();
  }
  async listerAcces() { return (await this.appel('accesLister')).acces; }

  /** Changement de son propre mot de passe (en 3 temps, sans risque de se bloquer). */
  async changerMotDePasse(ancien, nouveau) {
    const nom = 'cle-' + this.id;
    const avant = await C.emballer(this.cle, ancien, this.id, false);
    const apres = await C.emballer(this.cle, nouveau, this.id, false);
    // 1. la clé s'ouvre avec les deux mots de passe
    await this.ecrire([{ nom, contenu: JSON.stringify({ ...apres, precedent: avant }) }]);
    // 2. le relais reconnaît le nouveau mot de passe
    const nouveauJeton = await C.jeton(this.id, nouveau);
    await this.appel('motDePasse', { empreinte: await C.empreinte(nouveauJeton) });
    this.jeton = nouveauJeton;
    // 3. l'ancien mot de passe n'ouvre plus rien
    await this.ecrire([{ nom, contenu: JSON.stringify(apres) }]);
    this.mdp = null;
  }

  // ---------- sauvegarde ----------
  /** Sauvegarde : les fichiers tels que stockés (chiffrés). Lisible seulement avec un mot de passe valide à cette date. */
  async exporter() {
    const r = await this.appel('lireTout');
    return JSON.stringify({ format: 'voyage-uk-sauvegarde', v: 1, le: new Date().toISOString(), fichiers: r.fichiers.map(({ nom, contenu }) => ({ nom, contenu })) });
  }
  async restaurer(texte) {
    const s = JSON.parse(texte);
    if (s.format !== 'voyage-uk-sauvegarde') throw new Error('Ce fichier n\'est pas une sauvegarde de l\'appli.');
    await this.recharger();
    // une clé déjà présente n'est pas remplacée (elle correspond au mot de passe actuel du prof)
    const lot = s.fichiers.filter(f => /^[A-Za-z0-9._-]{1,100}$/.test(f.nom) && !(f.nom.startsWith('cle-') && this.versions[f.nom]));
    await this.ecrire(lot);
  }
  async purger() { return this.appel('purger', { confirmation: 'PURGER' }); }
}
