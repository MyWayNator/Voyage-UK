// Base de données partagée : fichiers chiffrés stockés par le relais.
//   voyage      → réglages du voyage et liste des comptes profs (chiffré avec la clé du voyage)
//   cle-<id>    → clé du voyage emballée avec le mot de passe d'un prof
//   p-<uuid>    → dossier d'un voyageur (chiffré avec la clé du voyage)
//   annuaire    → élèves des classes concernées (Pronote), avec la case « inscrit » ; pas des voyageurs
import * as C from './coffre.js';
import { migrerParents } from './pieces.js';

export const VOYAGE_DEFAUT = {
  etablissement: '', ville: '',
  depart: '2027-03-21', retour: '2027-03-27',
  margeMois: 3,
  comptes: [],       // { id, nom, prenom, role, couleur?, photo? }
  responsable: '',   // identifiant du compte responsable du voyage
  ceamExigee: true,
  // autres documents demandés (simple case « reçu ») ; pour : 'eleves' | 'adultes' | 'tous'
  documents: [
    { id: 'sanitaire', nom: 'Fiche sanitaire de liaison', pour: 'eleves', actif: false },
    { id: 'image', nom: 'Autorisation de droit à l\'image', pour: 'eleves', actif: false },
    { id: 'reglement', nom: 'Règlement du voyage signé', pour: 'eleves', actif: false }
  ],
  // échéancier : date fixe, ou nombre de jours avant le départ
  echeances: [
    { id: 'collecte', libelle: 'Fin de la collecte des documents', jours: 45, affichee: true },
    { id: 'eta', libelle: 'ETA des profs obtenues', jours: 21, affichee: true },
    { id: 'courrier', libelle: 'Courrier « pièce à emporter » aux familles', jours: 30, affichee: false },
    { id: 'homeoffice', libelle: 'Formulaire Home Office envoyé', jours: 14, affichee: false },
    { id: 'irish', libelle: 'Liste des passagers Irish Ferries envoyée', jours: 7, affichee: true }
  ],
  derniereSauvegarde: null
};

export class Base {
  constructor(url) {
    this.url = url;
    this.versions = {};       // nom de fichier → version (empreinte MD5 côté relais)
    this.personnes = new Map();
    this.annuaire = { eleves: [] }; this.photos = {};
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
    this.chargeLe = new Date();   // affiché à côté du bouton « Recharger les données »
    this.personnes = new Map();
    this.annuaire = { eleves: [] };
    this.photos = {};
    this.versions = {};
    this.illisibles = [];
    for (const f of fichiers) {
      this.versions[f.nom] = f.version;
      try {
        if (f.nom === 'cle-' + this.id) this.maCle = JSON.parse(f.contenu);
        else if (f.nom === 'voyage') this.voyage = { ...VOYAGE_DEFAUT, ...await C.dechiffrer(this.cle, f.nom, f.contenu) };
        else if (f.nom === 'annuaire') this.annuaire = await C.dechiffrer(this.cle, f.nom, f.contenu);
        else if (f.nom === 'photos') this.photos = await C.dechiffrer(this.cle, f.nom, f.contenu);
        else if (f.nom.startsWith('p-')) { const p = await C.dechiffrer(this.cle, f.nom, f.contenu); migrerParents(p); this.personnes.set(p.id, p); }
      } catch (e) { this.illisibles.push(f.nom); }
    }
  }

  /** Reprise d'une session mémorisée sur cet appareil (clé non exportable). */
  async reprendre(s) {
    this.id = s.id; this.jeton = s.jeton; this.cle = s.cle; this.cleFigee = true;
    await this.recharger();
  }
  /** Clé du voyage exportable (pour préparer l'accès d'un collègue) : redemande le mot de passe si la session a été reprise. */
  async cleExportable() {
    if (!this.cleFigee) return this.cle;
    const mdp = this.demanderMotDePasse && await this.demanderMotDePasse();
    if (!mdp) throw new Error('Action annulée : votre mot de passe est nécessaire.');
    if (!this.maCle) await this.recharger();
    try { return await C.deballer(this.maCle, mdp, this.id); }
    catch { throw new Error('Mot de passe incorrect.'); }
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
  async enregistrer(personnes, quoi, annuaire = null, photos = null) {
    const lot = [];
    for (const p of personnes) {
      if (quoi) this.trace(p, quoi);
      lot.push({ nom: 'p-' + p.id, contenu: await C.chiffrer(this.cle, 'p-' + p.id, p) });
    }
    if (annuaire) lot.push({ nom: 'annuaire', contenu: await C.chiffrer(this.cle, 'annuaire', annuaire) });
    if (photos) lot.push({ nom: 'photos', contenu: await C.chiffrer(this.cle, 'photos', photos) });
    await this.ecrire(lot);
    for (const p of personnes) this.personnes.set(p.id, p);
    if (annuaire) this.annuaire = annuaire;
    if (photos) this.photos = photos;
  }
  async effacerAnnuaire() {
    await this.appel('supprimer', { nom: 'annuaire' });
    delete this.versions.annuaire;
    this.annuaire = { eleves: [] };
    if (this.versions.photos) { await this.appel('supprimer', { nom: 'photos' }); delete this.versions.photos; }
    this.photos = {};
  }
  async supprimer(p) {
    await this.appel('supprimer', { nom: 'p-' + p.id });
    this.personnes.delete(p.id);
    delete this.versions['p-' + p.id];
  }

  // ---------- comptes ----------
  async definirAcces(cible, mdpProvisoire, role) {
    const cle = await this.cleExportable();
    const jetonCible = await C.jeton(cible, mdpProvisoire);
    const fiche = await C.emballer(cle, mdpProvisoire, cible, true);
    // la clé d'abord : si l'accès échoue ensuite, la clé seule ne sert à rien.
    // Le relais ne montre pas aux autres la clé d'un prof : l'ancienne (réinitialisation) est d'abord supprimée.
    await this.appel('supprimer', { nom: 'cle-' + cible });
    delete this.versions['cle-' + cible];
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
    const cle = this.cleFigee ? await C.deballer(this.maCle, ancien, this.id) : this.cle;
    const avant = await C.emballer(cle, ancien, this.id, false);
    const apres = await C.emballer(cle, nouveau, this.id, false);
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
    let s;
    try { s = JSON.parse(texte); } catch { throw new Error('Ce fichier n\'est pas une sauvegarde de l\'appli.'); }
    if (s.format !== 'voyage-uk-sauvegarde' || !Array.isArray(s.fichiers)) throw new Error('Ce fichier n\'est pas une sauvegarde de l\'appli.');
    const voyage = s.fichiers.find(f => f.nom === 'voyage');
    if (!voyage) throw new Error('Sauvegarde incomplète : le fichier du voyage manque.');
    await this.recharger();
    let lot;
    if (this.cle) {
      // relais en service : la sauvegarde doit venir de CE voyage (même clé), sinon elle bloquerait tout le monde
      try { await C.dechiffrer(this.cle, 'voyage', voyage.contenu); }
      catch { throw new Error('Cette sauvegarde vient d\'un autre voyage (autre clé de chiffrement) : restauration refusée pour ne pas bloquer les accès.'); }
      lot = s.fichiers.filter(f => !f.nom.startsWith('cle-'));   // les clés actuelles des profs sont gardées
    } else {
      // relais vierge (transfert) : la sauvegarde doit s'ouvrir avec l'identifiant et le mot de passe utilisés
      const fiche = s.fichiers.find(f => f.nom === 'cle-' + this.id);
      if (!fiche) throw new Error(`Cette sauvegarde ne contient pas de clé pour « ${this.id} » : connectez-vous avec l'identifiant de l'administrateur qui l'a faite.`);
      try { const k = await C.deballer(JSON.parse(fiche.contenu), this.mdp, this.id); await C.dechiffrer(k, 'voyage', voyage.contenu); }
      catch { throw new Error('Cette sauvegarde ne s\'ouvre pas avec ce mot de passe : utilisez celui de la date de la sauvegarde.'); }
      lot = s.fichiers;
    }
    await this.ecrire(lot.map(({ nom, contenu }) => ({ nom, contenu })));
  }
  async purger() { return this.appel('purger', { confirmation: 'PURGER' }); }
}
