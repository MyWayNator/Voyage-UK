/**
 * Relais Voyage-UK — version de production (Google Apps Script)
 *
 * Rôle : stocker dans un dossier Google Drive les fichiers DÉJÀ CHIFFRÉS par l'appli,
 * et refuser toute demande qui ne présente pas le jeton d'un prof autorisé.
 * Le relais ne voit jamais les données en clair. Aucun Google Sheet.
 *
 * Installation : voir app/LISEZMOI.md (étapes « Relais »).
 */

// Premier administrateur (amorçage) : identifiant et empreinte affichés par l'appli
// à l'étape « Préparer le relais ». Ensuite, les accès sont gérés depuis l'appli.
const PREMIER_ADMIN = {
  id: 'COLLER_ICI_L_IDENTIFIANT',
  empreinte: 'COLLER_ICI_L_EMPREINTE'
};

const NOM_DOSSIER = 'Données chiffrées';
const NOM_RANGEMENT = 'Voyage UK (appli)';
const TAILLE_MAX = 5000000;

/**
 * À exécuter UNE fois depuis l'éditeur. Crée, dans le Drive :
 *   Voyage UK (appli)/
 *     ├─ Relais Voyage-UK      (ce script)
 *     ├─ Données chiffrées     (fichiers de l'appli, illisibles sans mot de passe)
 *     └─ Anciens essais        (restes des tests de novembre, s'il y en a)
 */
function installer() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('DOSSIER_ID')) p.setProperty('DOSSIER_ID', DriveApp.createFolder(NOM_DOSSIER).getId());
  ranger();
  Logger.log('Dossier : ' + DriveApp.getFolderById(p.getProperty('RANGEMENT_ID')).getUrl());
}

/** Regroupe tout dans un seul dossier. Sans risque : peut être relancé, ne supprime rien. */
function ranger() {
  const p = PropertiesService.getScriptProperties();
  let rangement = p.getProperty('RANGEMENT_ID') ? DriveApp.getFolderById(p.getProperty('RANGEMENT_ID')) : null;
  if (!rangement) { rangement = DriveApp.createFolder(NOM_RANGEMENT); p.setProperty('RANGEMENT_ID', rangement.getId()); }
  // le dossier des données (installé par une version précédente : renommé au passage)
  const donnees = DriveApp.getFolderById(p.getProperty('DOSSIER_ID'));
  donnees.setName(NOM_DOSSIER);
  donnees.moveTo(rangement);
  // ce script lui-même
  DriveApp.getFileById(ScriptApp.getScriptId()).moveTo(rangement);
  // restes des tests du relais (même compte), déplacés et non supprimés
  let essais = null;
  const restes = [];
  const dossiers = DriveApp.getRootFolder().getFoldersByName('Voyage-UK (test relais)');
  while (dossiers.hasNext()) restes.push(dossiers.next());
  for (const nom of ['Voyage-UK (test relais) - tableau', 'Relais Voyage-UK (test)']) {
    const fichiers = DriveApp.getRootFolder().getFilesByName(nom);
    while (fichiers.hasNext()) restes.push(fichiers.next());
  }
  for (const r of restes) {
    if (!essais) { const it = rangement.getFoldersByName('Anciens essais'); essais = it.hasNext() ? it.next() : rangement.createFolder('Anciens essais'); }
    r.moveTo(essais);
  }
  Logger.log('Rangé dans « ' + NOM_RANGEMENT + ' » (' + restes.length + ' reste(s) d\'essai déplacé(s)).');
}

function doGet() {
  return json({ ok: true, message: 'Relais Voyage-UK actif' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); }
  catch (err) { return json({ ok: false, erreur: 'requete_invalide' }); }
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(25000)) return json({ ok: false, erreur: 'occupe' });
  try {
    const qui = identifier(req.id, req.jeton);
    if (!qui) { Utilities.sleep(700); return json({ ok: false, erreur: 'refuse' }); }
    return json(traiter(req, qui));
  } catch (err) {
    console.error(err);   // détail visible seulement dans les journaux d'exécution du script
    return json({ ok: false, erreur: 'serveur' });
  } finally {
    verrou.releaseLock();
  }
}

// ---------- Accès ----------
function lireAcces() {
  const brut = PropertiesService.getScriptProperties().getProperty('ACCES');
  return brut ? JSON.parse(brut) : {};
}
function ecrireAcces(acces) {
  PropertiesService.getScriptProperties().setProperty('ACCES', JSON.stringify(acces));
}
function identifier(id, jeton) {
  if (typeof id !== 'string' || typeof jeton !== 'string' || jeton.length < 32) return null;
  const empreinte = empreinteTexte(jeton, 'SHA_256');
  const acces = lireAcces();
  if (acces[id] && acces[id].empreinte === empreinte) return { id: id, role: acces[id].role };
  // amorçage : tant qu'aucun accès n'est enregistré, seul le premier admin est reconnu
  if (Object.keys(acces).length === 0 && id === PREMIER_ADMIN.id && empreinte === PREMIER_ADMIN.empreinte) {
    acces[id] = { empreinte: empreinte, role: 'admin' };
    ecrireAcces(acces);
    return { id: id, role: 'admin' };
  }
  return null;
}

// ---------- Droits sur les fichiers ----------
// voyage : réglages communs (lus et modifiés par tous, supprimés par un admin)
// annuaire : liste des classes (modifiée par tous, effacée par un admin)
// photos : vignettes des trombinoscopes (modifiées par tous, effacées par un admin)
// repartition : familles d'accueil et groupes (Carnet de route ; modifiée par tous, effacée par un admin)
// p-<uuid> : dossiers des voyageurs (tous)
// cle-<id> : clé emballée d'un prof (lue et modifiée par lui seul, ou par un admin ; supprimée par un admin)
const NOM_AUTORISE = /^(voyage|annuaire|photos|repartition|p-[0-9a-f-]{36}|cle-[a-z0-9._-]{2,40})$/;
const proprietaireCle = nom => nom.indexOf('cle-') === 0 ? nom.slice(4) : null;
function peutEcrire(nom, qui) {
  const p = proprietaireCle(nom);
  return p === null || p === qui.id || qui.role === 'admin';
}
function peutSupprimer(nom, qui) {
  if (nom.indexOf('p-') === 0) return true;
  return qui.role === 'admin';
}

// ---------- Actions ----------
function traiter(req, qui) {
  const admin = qui.role === 'admin';
  switch (req.action) {
    case 'qui':
      return { ok: true, id: qui.id, role: qui.role };

    case 'lireTout': {
      const fichiers = [];
      const it = dossier().getFiles();
      while (it.hasNext()) {
        const f = it.next();
        const p = proprietaireCle(f.getName());
        if (p !== null && p !== qui.id) continue;   // seule sa propre clé est renvoyée
        const contenu = f.getBlob().getDataAsString('UTF-8');
        fichiers.push({ nom: f.getName(), contenu: contenu, version: empreinteTexte(contenu, 'MD5') });
      }
      return { ok: true, id: qui.id, role: qui.role, fichiers: fichiers };
    }

    case 'versions': {
      // versions seules (Carnet de route : ne recharger que ce qui a changé)
      const versions = [];
      const it = dossier().getFiles();
      while (it.hasNext()) {
        const f = it.next();
        const p = proprietaireCle(f.getName());
        if (p !== null && p !== qui.id) continue;
        versions.push({ nom: f.getName(), version: empreinteTexte(f.getBlob().getDataAsString('UTF-8'), 'MD5') });
      }
      return { ok: true, id: qui.id, role: qui.role, versions: versions };
    }

    case 'lire': {
      // contenu de quelques fichiers nommés
      const noms = req.noms;
      if (!Array.isArray(noms) || noms.length > 300) return { ok: false, erreur: 'requete_invalide' };
      const fichiers = [];
      for (const nom of noms) {
        if (!nomValide(nom)) return { ok: false, erreur: 'requete_invalide', nom: nom };
        const p = proprietaireCle(nom);
        if (p !== null && p !== qui.id) continue;
        const f = fichier(nom);
        if (!f) continue;
        const contenu = f.getBlob().getDataAsString('UTF-8');
        fichiers.push({ nom: nom, contenu: contenu, version: empreinteTexte(contenu, 'MD5') });
      }
      return { ok: true, fichiers: fichiers };
    }

    case 'ecrireLot': {
      // Tout ou rien : on vérifie d'abord toutes les versions, puis on écrit.
      const lot = req.fichiers;
      if (!Array.isArray(lot) || lot.length === 0 || lot.length > 200) return { ok: false, erreur: 'requete_invalide' };
      const existants = {};
      for (const e of lot) {
        if (!nomValide(e.nom) || typeof e.contenu !== 'string' || e.contenu.length > TAILLE_MAX) return { ok: false, erreur: 'requete_invalide', nom: e.nom };
        if (!peutEcrire(e.nom, qui)) return { ok: false, erreur: 'reserve_admin', nom: e.nom };
        const f = fichier(e.nom);
        const actuelle = f ? empreinteTexte(f.getBlob().getDataAsString('UTF-8'), 'MD5') : null;
        if ((e.version || null) !== actuelle) return { ok: false, erreur: 'conflit', nom: e.nom, version: actuelle };
        existants[e.nom] = f;
      }
      const versions = {};
      for (const e of lot) {
        if (existants[e.nom]) existants[e.nom].setContent(e.contenu);
        else dossier().createFile(e.nom, e.contenu, MimeType.PLAIN_TEXT);
        versions[e.nom] = empreinteTexte(e.contenu, 'MD5');
      }
      return { ok: true, versions: versions };
    }

    case 'supprimer': {
      if (!nomValide(req.nom)) return { ok: false, erreur: 'nom_invalide' };
      if (!peutSupprimer(req.nom, qui)) return { ok: false, erreur: 'reserve_admin' };
      const f = fichier(req.nom);
      if (f) f.setTrashed(true);
      return { ok: true };
    }

    case 'motDePasse': {
      // un prof remplace l'empreinte de son propre jeton (changement de mot de passe)
      if (!/^[0-9a-f]{64}$/.test(req.empreinte || '')) return { ok: false, erreur: 'requete_invalide' };
      const acces = lireAcces();
      acces[qui.id].empreinte = req.empreinte;
      ecrireAcces(acces);
      return { ok: true };
    }

    case 'accesLister': {
      if (!admin) return { ok: false, erreur: 'reserve_admin' };
      const acces = lireAcces();
      return { ok: true, acces: Object.keys(acces).map(k => ({ id: k, role: acces[k].role })) };
    }

    case 'accesDefinir': {
      // créer un accès ou réinitialiser le mot de passe d'un prof (admin seulement)
      if (!admin) return { ok: false, erreur: 'reserve_admin' };
      if (!/^[a-z0-9._-]{2,40}$/.test(req.cible || '') || !/^[0-9a-f]{64}$/.test(req.empreinte || '') || ['admin', 'prof'].indexOf(req.role) < 0) {
        return { ok: false, erreur: 'requete_invalide' };
      }
      const acces = lireAcces();
      acces[req.cible] = { empreinte: req.empreinte, role: req.role };
      ecrireAcces(acces);
      return { ok: true };
    }

    case 'accesRetirer': {
      if (!admin) return { ok: false, erreur: 'reserve_admin' };
      const acces = lireAcces();
      if (!acces[req.cible]) return { ok: false, erreur: 'introuvable' };
      const admins = Object.keys(acces).filter(k => acces[k].role === 'admin');
      if (acces[req.cible].role === 'admin' && admins.length <= 1) return { ok: false, erreur: 'dernier_admin' };
      delete acces[req.cible];
      ecrireAcces(acces);
      return { ok: true };
    }

    case 'purger': {
      // fin du voyage : tous les fichiers à la corbeille (admin seulement)
      if (!admin || req.confirmation !== 'PURGER') return { ok: false, erreur: 'reserve_admin' };
      let n = 0;
      const it = dossier().getFiles();
      while (it.hasNext()) { it.next().setTrashed(true); n++; }
      return { ok: true, supprimes: n };
    }

    default:
      return { ok: false, erreur: 'action_inconnue' };
  }
}

// ---------- Outils ----------
function empreinteTexte(texte, algo) {
  const octets = Utilities.computeDigest(Utilities.DigestAlgorithm[algo], texte, Utilities.Charset.UTF_8);
  return octets.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}
function nomValide(nom) {
  return typeof nom === 'string' && NOM_AUTORISE.test(nom);
}
function dossier() {
  const id = PropertiesService.getScriptProperties().getProperty('DOSSIER_ID');
  if (!id) throw new Error("Relais non installé : exécutez la fonction installer() dans l'éditeur.");
  return DriveApp.getFolderById(id);
}
function fichier(nom) {
  const it = dossier().getFilesByName(nom);
  return it.hasNext() ? it.next() : null;
}
function json(objet) {
  return ContentService.createTextOutput(JSON.stringify(objet)).setMimeType(ContentService.MimeType.JSON);
}
