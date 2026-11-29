/**
 * Relais Voyage-UK (TEST) - Google Apps Script
 *
 * A coller dans un projet Apps Script du compte Google qui possedera les donnees
 * (idealement le compte de l'etablissement). Voir LISEZMOI.md pour la procedure.
 *
 * Le relais stocke des fichiers deja chiffres par l'appli : il ne voit jamais les
 * donnees en clair, sauf celles ecrites volontairement dans le Google Sheet.
 * Il refuse toute demande qui ne presente pas le jeton d'un prof autorise.
 */

// Empreinte(s) des profs autorises : copiee(s) depuis la page de test.
// Ce n'est pas un mot de passe ; ce fichier reste de toute facon dans votre compte Google.
const EMPREINTES = [
  'COLLER_ICI_L_EMPREINTE_AFFICHEE_PAR_LA_PAGE_DE_TEST'
];

const NOM_DOSSIER = 'Voyage-UK (test relais)';

/** A executer UNE fois depuis l'editeur : cree le dossier Drive et le Google Sheet de test. */
function installer() {
  const p = PropertiesService.getScriptProperties();
  let dossierId = p.getProperty('DOSSIER_ID');
  if (!dossierId) {
    dossierId = DriveApp.createFolder(NOM_DOSSIER).getId();
    p.setProperty('DOSSIER_ID', dossierId);
  }
  let sheetId = p.getProperty('SHEET_ID');
  if (!sheetId) {
    const ss = SpreadsheetApp.create(NOM_DOSSIER + ' - tableau');
    DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(dossierId));
    sheetId = ss.getId();
    p.setProperty('SHEET_ID', sheetId);
  }
  Logger.log('Dossier : ' + DriveApp.getFolderById(dossierId).getUrl());
  Logger.log('Tableau : ' + SpreadsheetApp.openById(sheetId).getUrl());
}

function doGet() {
  return json({ ok: true, message: 'Relais Voyage-UK actif' });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return json({ ok: false, erreur: 'requete_invalide' });
  }
  if (!autorise(req.jeton)) {
    Utilities.sleep(500); // freine les essais en serie
    return json({ ok: false, erreur: 'refuse' });
  }
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(20000)) return json({ ok: false, erreur: 'occupe' });
  try {
    return json(traiter(req));
  } catch (err) {
    return json({ ok: false, erreur: 'serveur', detail: String(err) });
  } finally {
    verrou.releaseLock();
  }
}

function traiter(req) {
  switch (req.action) {
    case 'lister': {
      const noms = [];
      const it = dossier().getFiles();
      while (it.hasNext()) {
        const f = it.next();
        if (f.getMimeType() !== MimeType.GOOGLE_SHEETS) noms.push(f.getName());
      }
      return { ok: true, fichiers: noms };
    }
    case 'lire': {
      if (!nomValide(req.nom)) return { ok: false, erreur: 'nom_invalide' };
      const f = fichier(req.nom);
      if (!f) return { ok: false, erreur: 'introuvable' };
      const contenu = f.getBlob().getDataAsString('UTF-8');
      return { ok: true, contenu: contenu, version: empreinteTexte(contenu, 'MD5') };
    }
    case 'ecrire': {
      // Ecriture protegee : "version" doit etre celle lue juste avant (null pour une creation).
      if (!nomValide(req.nom) || typeof req.contenu !== 'string') return { ok: false, erreur: 'requete_invalide' };
      if (req.contenu.length > 5000000) return { ok: false, erreur: 'trop_gros' };
      const f = fichier(req.nom);
      if (f) {
        const actuelle = empreinteTexte(f.getBlob().getDataAsString('UTF-8'), 'MD5');
        if (req.version !== actuelle) return { ok: false, erreur: 'conflit', version: actuelle };
        f.setContent(req.contenu);
      } else {
        if (req.version) return { ok: false, erreur: 'conflit', version: null };
        dossier().createFile(req.nom, req.contenu, MimeType.PLAIN_TEXT);
      }
      return { ok: true, version: empreinteTexte(req.contenu, 'MD5') };
    }
    case 'supprimer': {
      if (!nomValide(req.nom)) return { ok: false, erreur: 'nom_invalide' };
      const f = fichier(req.nom);
      if (!f) return { ok: false, erreur: 'introuvable' };
      f.setTrashed(true);
      return { ok: true };
    }
    case 'sheet_ajouter': {
      const v = req.valeurs;
      if (!Array.isArray(v) || v.length === 0 || v.length > 50 || v.some(x => typeof x !== 'string')) {
        return { ok: false, erreur: 'requete_invalide' };
      }
      const feuille = tableau();
      const ligne = feuille.getLastRow() + 1;
      const plage = feuille.getRange(ligne, 1, 1, v.length);
      plage.setNumberFormat('@'); // texte brut : pas de conversion des dates ni des zeros en tete
      // Le format texte ne suffit pas pour = + - @ en debut de valeur (teste le 29/11/2026 :
      // "=1+1" devenait 2). L'apostrophe force le texte et n'apparait pas dans la cellule.
      plage.setValues([v.map(x => /^[=+\-@]/.test(x) ? "'" + x : x)]);
      SpreadsheetApp.flush();
      return { ok: true, ligne: ligne };
    }
    case 'sheet_lire_ligne': {
      const feuille = tableau();
      const n = Number(req.ligne);
      if (!(n >= 1 && n <= feuille.getLastRow())) return { ok: false, erreur: 'introuvable' };
      return { ok: true, valeurs: feuille.getRange(n, 1, 1, feuille.getLastColumn()).getDisplayValues()[0] };
    }
    case 'sheet_supprimer_ligne': {
      const feuille = tableau();
      const n = Number(req.ligne);
      if (!(n >= 1 && n <= feuille.getLastRow())) return { ok: false, erreur: 'introuvable' };
      feuille.deleteRow(n);
      return { ok: true };
    }
    default:
      return { ok: false, erreur: 'action_inconnue' };
  }
}

// ---------- Outils ----------
function autorise(jeton) {
  if (typeof jeton !== 'string' || jeton.length < 32) return false;
  return EMPREINTES.indexOf(empreinteTexte(jeton, 'SHA_256')) !== -1;
}
function empreinteTexte(texte, algo) {
  const octets = Utilities.computeDigest(Utilities.DigestAlgorithm[algo], texte, Utilities.Charset.UTF_8);
  return octets.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}
function nomValide(nom) {
  return typeof nom === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(nom);
}
function dossier() {
  const id = PropertiesService.getScriptProperties().getProperty('DOSSIER_ID');
  if (!id) throw new Error("Relais non installe : executez la fonction installer() dans l'editeur.");
  return DriveApp.getFolderById(id);
}
function tableau() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error("Relais non installe : executez la fonction installer() dans l'editeur.");
  return SpreadsheetApp.openById(id).getSheets()[0];
}
function fichier(nom) {
  const it = dossier().getFilesByName(nom);
  return it.hasNext() ? it.next() : null;
}
function json(objet) {
  return ContentService.createTextOutput(JSON.stringify(objet)).setMimeType(ContentService.MimeType.JSON);
}
