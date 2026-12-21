// AST préparée par l'appli : formulaire Cerfa 15646 prérempli d'après les pièces du dossier (enfant et parent),
// les téléphones de l'ENT et les dates du voyage. Signature et date de signature restent vierges.
// Le modèle officiel n'est jamais dans le dépôt : l'utilisateur le choisit une fois (PDF de service-public.gouv.fr),
// il est gardé sur l'appareil comme le formulaire Home Office. Tout est fait sur l'appareil, rien n'est envoyé.
import { cle, nomsPiece, nomsSignataire, sansPrefixeUsage, versPolice, ajouterMois, ajouterJours, MARGE_AST_JOURS, PARENTS, signataire } from './regles.js';
import { NATIONALITE_FR, modeleGarde as garde, garderModele as garder, oublierModele as oublier } from './homeoffice.js';

export const CLE_MODELE = 'cerfa15646';
export const modeleGarde = () => garde(CLE_MODELE);
export const garderModele = (octets, nom) => garder(octets, nom, CLE_MODELE);
export const oublierModele = () => oublier(CLE_MODELE);

/** Les cases du formulaire, dans l'ordre du Cerfa : [clé, libellé, sorte]. */
export const CASES = [
  ['enfantNom', 'Nom de l\'enfant'], ['enfantPrenoms', 'Prénoms de l\'enfant'], ['enfantNaissance', 'Enfant né(e) le', 'date'],
  ['enfantLieu', 'Lieu de naissance de l\'enfant'], ['enfantPays', 'Pays de naissance de l\'enfant'],
  ['parentNom', 'Nom du parent'], ['parentNomUsage', 'Nom d\'usage du parent'], ['parentPrenoms', 'Prénoms du parent'], ['parentNaissance', 'Parent né(e) le', 'date'],
  ['parentLieu', 'Lieu de naissance du parent'], ['parentPays', 'Pays de naissance du parent'], ['parentNationalite', 'Nationalité du parent'],
  ['qualite', 'Qualité (case cochée)', 'qualite'], ['qualiteAutre', 'Qualité, si « autre »'],
  ['adrNum', 'Adresse : n°'], ['adrExt', 'Extension (bis, ter…)'], ['adrTypeVoie', 'Type de voie', 'voie'], ['adrVoie', 'Nom de la voie'],
  ['adrCp', 'Code postal'], ['adrCommune', 'Commune'], ['adrPays', 'Pays'],
  ['telephone', 'Téléphone'], ['courriel', 'Courriel'], ['finValidite', 'Sortie autorisée jusqu\'au', 'date'],
  ['typeDoc', 'Pièce jointe : type (case cochée)', 'type'], ['typeAutre', 'Pièce jointe : type, si « autre »'], ['delivrance', 'Pièce jointe : délivrée le', 'date'],
  ['autorite', 'Pièce jointe : autorité de délivrance']];
export const TYPES_VOIE = ['Rue', 'Avenue', 'Boulevard', 'Allée', 'Place', 'Route', 'Centre', 'Ctre Cial', 'Immeuble', 'Impasse', 'Lieu-dit', 'Lotissement', 'Passage', 'Résidence', 'Résidence privée', 'Rond-Point', 'Square', 'Village', 'Z.A', 'Z.I', 'Z.A.C'];
// cases qu'aucune pièce ne donne : reprises d'une AST déjà validée du même parent (en orange)
const REPRISES = ['enfantLieu', 'enfantPays', 'parentLieu', 'parentPays', 'adrNum', 'adrExt', 'adrTypeVoie', 'adrVoie', 'adrCp', 'adrCommune', 'adrPays', 'courriel', 'autorite', 'qualiteAutre'];

/** Le dossier a ce qu'il faut pour préparer une AST : la pièce de l'enfant et au moins une pièce de parent. */
export const preparable = p => p.statut === 'eleve' && !!p.identite && PARENTS.some(t => p[t]);
/** AST retenue bonne : signée et valable plus d'une semaine après le retour (une AST préparée non signée ne l'est pas). */
export const astBonne = (p, v) => !!(p.ast && p.ast.signee && p.ast.finValidite && p.ast.finValidite > ajouterJours(v.retour, MARGE_AST_JOURS));
/** AST préparée par l'appli, pas encore revenue signée (retenue ou parmi les autres), ou null. */
export const astPreparee = p => [p.ast, ...((p.autres || {}).ast || [])].find(a => a && a.prepare && !a.signee && !a.invalide) || null;

/** Parents proposables (pièce reçue) et celui proposé : le signataire de l'AST reçue, sinon la mère, puis le père. */
export function parentsPossibles(p) {
  const presents = ['mere', 'pere', 'tuteur'].filter(t => p[t]);
  const sg = p.ast && signataire(p);
  const propose = sg && presents.includes(sg.type) ? sg.type : presents[0] || null;
  return { presents, propose };
}

/**
 * Adresse de l'ENT (lignes telles qu'imprimées) découpée pour le Cerfa. Diagnostic de trois classes (21/12/2026,
 * 179 responsables) : adresses françaises sur 2 à 4 lignes ; dernière ligne « code postal commune » ; ligne d'avant
 * « n° [lettre, BIS, TER] type de voie nom » ; lignes au-dessus : compléments (appartement, résidence, bâtiment…),
 * ajoutés à la fin du nom de la voie (le Cerfa n'a pas de case complément). Renvoie null si la dernière ligne n'a pas de code postal.
 */
export function decouperAdresse(lignes) {
  const L = (lignes || []).map(t => String(t).replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (L.length < 2) return null;
  const cp = L[L.length - 1].match(/^(\d{5})\s+(.+)$/);
  if (!cp) return null;
  const voie = L[L.length - 2], complements = L.slice(0, -2);
  // seul le numéro en tête est séparé (« RUE DU 8 MAI 1945 » garde ses nombres)
  const m = voie.match(/^(\d+)\s*(?:(BIS|TER|QUATER|[A-Z])\s+)?(.*)$/i);
  const num = m ? m[1] : '', ext = m && m[2] ? m[2].toUpperCase() : '', reste = m ? m[3] : voie;
  const premier = reste.split(' ')[0], cleType = cle(premier);
  const type = TYPES_VOIE.find(t => cle(t) === cleType) || (VOIES_HORS_LISTE[cleType] || '');
  const nom = type ? reste.slice(premier.length).trim() : reste;
  return { adrNum: num, adrExt: ext, adrTypeVoie: type, adrVoie: [nom, ...complements].filter(Boolean).join(', '), adrCp: cp[1], adrCommune: cp[2], adrPays: 'France' };
}
// types de voie absents de la liste du Cerfa (la liste accepte une saisie libre)
const VOIES_HORS_LISTE = { CHEMIN: 'Chemin', QUAI: 'Quai', COURS: 'Cours', SENTIER: 'Sentier', HAMEAU: 'Hameau', CITE: 'Cité', ALLEES: 'Allées', AV: 'Avenue', BD: 'Boulevard', RTE: 'Route', IMP: 'Impasse', PL: 'Place', CHE: 'Chemin', VOIE: 'Voie', PARC: 'Parc', DOMAINE: 'Domaine', CLOS: 'Clos', MONTEE: 'Montée', RUELLE: 'Ruelle', VENELLE: 'Venelle', ESPLANADE: 'Esplanade', PROMENADE: 'Promenade', QUARTIER: 'Quartier', FAUBOURG: 'Faubourg', MAIL: 'Mail' };

/** Téléphone au format du Cerfa (10 chiffres, sans indicatif pour la France). */
export const telCerfa = t => { let d = String(t || '').replace(/[^\d+]/g, ''); if (d.startsWith('+33')) d = '0' + d.slice(3); else if (d.startsWith('0033')) d = '0' + d.slice(4); return d.replace(/\+/g, '00'); };

/**
 * Valeurs proposées pour l'AST, chacune { v, etat ('vert' sourcée, 'orange' à vérifier ou vide), source }.
 * Jamais reprise de l'AST reçue : une valeur que les pièces ou le voyage donnent (noms, dates, fin de validité, pièce jointe).
 * contacts : responsables de l'ENT de l'élève ; finMois : fin de validité = retour + finMois mois.
 */
export function preparer(p, place, v, { contacts = [], finMois = 1 } = {}) {
  const enf = p.identite || {}, par = p[place] || {};
  const C = {};
  const mettre = (k, val, source, etat = 'vert') => { C[k] = val ? { v: String(val), etat, source } : { v: '', etat: 'orange', source: 'à compléter' }; };
  for (const [k] of CASES) mettre(k, '');
  mettre('enfantNom', enf.nom, 'pièce de l\'enfant'); mettre('enfantPrenoms', enf.prenoms, 'pièce de l\'enfant'); mettre('enfantNaissance', enf.naissance, 'pièce de l\'enfant');
  mettre('parentNom', par.nom, 'pièce du parent'); mettre('parentNomUsage', sansPrefixeUsage(par.nomUsage), 'pièce du parent');
  if (!C.parentNomUsage.v) C.parentNomUsage = { v: '', etat: 'vert', source: 'aucun sur la pièce' };
  mettre('parentPrenoms', par.prenoms, 'pièce du parent'); mettre('parentNaissance', par.naissance, 'pièce du parent');
  const nat = String(par.nationalite || '').toUpperCase();
  mettre('parentNationalite', NATIONALITE_FR[nat] || nat, 'pièce du parent', NATIONALITE_FR[nat] ? 'vert' : 'orange');
  mettre('qualite', place === 'mere' ? 'mere' : place === 'pere' ? 'pere' : 'autre', 'place de la pièce dans le dossier');
  // pièce jointe : celle du parent reçue
  const fr = nat === 'FRA' || String(par.emetteur || '').toUpperCase() === 'FRA';
  if (par.piece === 'P') mettre('typeDoc', 'passeport', 'pièce du parent');
  else if (par.piece && fr) mettre('typeDoc', 'cni', 'pièce du parent');
  else if (par.piece) { mettre('typeDoc', 'autre', 'pièce du parent'); mettre('typeAutre', `Carte d'identité ${NATIONALITE_FR[nat] ? NATIONALITE_FR[nat].toLowerCase() : nat}`.trim(), 'pièce du parent', 'orange'); }
  mettre('delivrance', par.delivrance, 'pièce du parent');
  mettre('finValidite', v.retour ? ajouterMois(v.retour, finMois) : '', `retour + ${finMois} mois`);
  // téléphone : portable du même responsable dans l'ENT
  const noms = nomsPiece(par).map(cle);
  const k = contacts.find(x => x.lien === place && (!noms.length || noms.includes(cle(x.nom)) || noms.includes(cle(sansPrefixeUsage(x.nom)))))
    || contacts.find(x => noms.includes(cle(x.nom)) && cle(String(x.prenom || '').split(/[\s,-]/)[0]) === cle(String(par.prenoms || '').split(/[\s,-]/)[0]));
  const tel = k && ((k.mobile || [])[0] || (k.domicile || [])[0]);
  if (tel) mettre('telephone', telCerfa(tel), 'ENT');
  if (k && k.email) mettre('courriel', k.email, 'ENT');
  const adr = k && decouperAdresse(k.adresse);
  if (adr) for (const [key, val] of Object.entries(adr)) C[key] = val ? { v: val, etat: 'orange', source: 'ENT, découpée par l\'appli : à vérifier' } : { v: '', etat: key === 'adrExt' ? 'vert' : 'orange', source: key === 'adrExt' ? 'aucune' : 'à compléter' };
  // reprises d'une AST déjà validée de ce parent (lieux, adresse, courriel…) : orange, pas de vérification matérielle
  const asts = [p.ast, ...((p.autres || {}).ast || [])].filter(a => a && !a.invalide && nomsSignataire(a).some(n => noms.includes(cle(n))));
  for (const a of asts) {
    for (const key of REPRISES) if (!C[key].v && a[key]) C[key] = { v: String(a[key]), etat: 'orange', source: 'AST déjà validée (non vérifiable sur une pièce)' };
    if (!C.telephone.v && a.telephone) C.telephone = { v: telCerfa(a.telephone), etat: 'orange', source: 'AST déjà validée' };
    if (place === 'tuteur' && !C.qualiteAutre.v && a.qualite && !/^(mère|père)$/.test(a.qualite)) C.qualiteAutre = { v: a.qualite, etat: 'orange', source: 'AST déjà validée' };
  }
  if (C.qualite.v !== 'autre') C.qualiteAutre = { v: '', etat: 'vert', source: 'sans objet' };
  if (C.typeDoc.v !== 'autre') C.typeAutre = { v: '', etat: 'vert', source: 'sans objet' };
  return C;
}

/** Valeurs à garder dans le dossier pour l'AST préparée (mêmes clés que l'AST saisie, plus les cases reprises). */
export function versDossier(val, place) {
  return {
    enfantNom: val.enfantNom, enfantPrenoms: val.enfantPrenoms, enfantNaissance: val.enfantNaissance,
    signataireNom: val.parentNom, signataireNomUsage: val.parentNomUsage, signatairePrenoms: val.parentPrenoms, signataireNaissance: val.parentNaissance,
    qualite: val.qualite === 'mere' ? 'mère' : val.qualite === 'pere' ? 'père' : (val.qualiteAutre || (place === 'tuteur' ? 'tuteur ou tutrice' : 'autre')),
    telephone: val.telephone, courriel: val.courriel, finValidite: val.finValidite, dateSignature: '', signee: false, prepare: true,
    pieceType: val.typeDoc, pieceDelivrance: val.delivrance,
    ...Object.fromEntries(REPRISES.filter(k => val[k]).map(k => [k, val[k]]))
  };
}

let lib = null;
const pdfLib = async () => (lib = lib || await import(new URL('../lib/pdf-lib.esm.min.js', import.meta.url).href));
const N = n => `topmostSubform[0].Page1[0].${n}[0]`;
const TEXTE = {
  enfantNom: 'txt_NomMineur', enfantPrenoms: 'txt_PenomMineur', enfantNaissance: 'txt_DateNaissanceMineur', enfantLieu: 'txt_LieuNaissanceMineur', enfantPays: 'txt_PaysNaissanceMineur',
  parentNom: 'txt_NomParent', parentNomUsage: 'txt_NomUsageParent', parentPrenoms: 'txt_PenomParent', parentNaissance: 'txt_DateNaissanceParent',
  parentLieu: 'txt_LieuNaissanceParent', parentPays: 'txt_PaysNaissanceParent', parentNationalite: 'txt_NationaliteParent', qualiteAutre: 'txt_AutreQualiteParent',
  adrNum: 'txt_NumAdresseParent', adrExt: 'txt_ExtensionAdresseParent', adrVoie: 'txt_NomVoieAdresseParent', adrCp: 'txt_CodePostalAdresseParent',
  adrCommune: 'txt_CommuneAdresseParent', adrPays: 'txt_PaysAdresseParent', telephone: 'txt_TelephoneParent', courriel: 'txt_CourrielParent',
  finValidite: 'txt_DateDureeAutorisation', typeAutre: 'txt_AutreTypeDocument', delivrance: 'txt_DateDelivranceDocument', autorite: 'txt_AutoriteDelivranceDocument'
};
const DATES = new Set(['enfantNaissance', 'parentNaissance', 'finValidite', 'delivrance']);
const jjmmaaaa = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.slice(8, 10) + iso.slice(5, 7) + iso.slice(0, 4) : '';

/** Vérifie que le PDF choisi est bien le Cerfa 15646 à remplir. Lève une erreur sinon. */
export async function verifierModele(octets) {
  const { PDFDocument } = await pdfLib();
  let pdf;
  try { pdf = await PDFDocument.load(octets, { ignoreEncryption: true }); } catch { throw new Error('Ce fichier n\'est pas un PDF lisible.'); }
  try {
    const f = pdf.getForm();
    f.getTextField(N('txt_NomMineur')); f.getTextField(N('txt_DateDureeAutorisation')); f.getRadioGroup(N('grp_rdb_Qualite')); f.getRadioGroup(N('grp_rdb_TypeDocument'));
  } catch { throw new Error('Ce PDF n\'est pas le formulaire attendu : Cerfa 15646 « Autorisation de sortie du territoire d\'un mineur non accompagné », version à remplir à l\'écran.'); }
  return true;
}

/**
 * Remplit le Cerfa avec val (valeurs texte, dates iso). Le formulaire reste modifiable (la famille peut compléter à l'écran),
 * sauf options.aplatir. options.couverture : octets d'un PDF (le message à la famille) placé avant le formulaire.
 */
export async function remplir(modele, val, options = {}) {
  const { PDFDocument, PDFName, StandardFonts, rgb, degrees } = await pdfLib();
  const pdf = await PDFDocument.load(modele, { ignoreEncryption: true });
  const police = await pdf.embedFont(StandardFonts.Helvetica);
  const form = pdf.getForm();
  try { form.deleteXFA(); } catch { /* pas de XFA */ }
  pdf.catalog.delete(PDFName.of('Perms'));
  for (const [k, nom] of Object.entries(TEXTE)) {
    let t = DATES.has(k) ? jjmmaaaa(val[k]) : versPolice(String(val[k] || '').trim());
    const tf = form.getTextField(N(nom));
    if (k === 'adrCp') t = t.replace(/\s/g, '');
    if (k === 'telephone') t = t.replace(/\s/g, '');
    const max = tf.getMaxLength();
    if (max && t.length > max) tf.setMaxLength(undefined);
    tf.setText(t || '');
    // Texte trop long (adresse avec complément) : on réduit la police pour qu'il tienne dans la case.
    const w = !max && t && tf.acroField.getWidgets()[0]?.getRectangle().width, l = w && police.widthOfTextAtSize(t, 1);
    if (l && l * 10 > w - 4) tf.setFontSize(Math.max(5, Math.floor((w - 4) / l * 10) / 10));
  }
  const qual = { pere: '3', mere: '2', autre: '1' }[val.qualite], type = { cni: '3', passeport: '2', autre: '1' }[val.typeDoc];
  if (qual) form.getRadioGroup(N('grp_rdb_Qualite')).select(qual);
  if (type) form.getRadioGroup(N('grp_rdb_TypeDocument')).select(type);
  if (val.adrTypeVoie) { try { form.getDropdown(N('list_TypeVoieAdresseParent')).select(val.adrTypeVoie); } catch { /* type de voie absent de la liste */ } }
  form.updateFieldAppearances(police);
  if (options.filigrane) {
    const B = await pdf.embedFont(StandardFonts.HelveticaBold), t = versPolice(options.filigrane), tt = 64, l = B.widthOfTextAtSize(t, tt);
    for (const page of pdf.getPages()) {
      const { width: W, height: H } = page.getSize();
      page.drawText(t, { x: W / 2 - (l / 2) * Math.cos(Math.PI / 5), y: H / 2 - (l / 2) * Math.sin(Math.PI / 5), size: tt, font: B, color: rgb(0.85, 0.1, 0.1), opacity: 0.2, rotate: degrees(36) });
    }
  }
  if (options.aplatir) form.flatten();
  pdf.setTitle('Autorisation de sortie du territoire (Cerfa 15646)');
  if (options.couverture) {
    const c = await PDFDocument.load(options.couverture);
    const pages = await pdf.copyPages(c, c.getPageIndices());
    pages.reverse().forEach(pg => pdf.insertPage(0, pg));
  }
  return pdf.save();
}

/** Réunit des PDF en un seul (formulaires aplatis au préalable : les noms de cases sont les mêmes d'un PDF à l'autre). */
export async function reunir(liste) {
  const { PDFDocument } = await pdfLib();
  const out = await PDFDocument.create();
  out.setTitle('Autorisations de sortie du territoire à faire signer');
  for (const o of liste) {
    const d = await PDFDocument.load(o);
    (await out.copyPages(d, d.getPageIndices())).forEach(pg => out.addPage(pg));
  }
  return out.save();
}

/** Nom de fichier : classe-NOM-Prénom.pdf (sans accent ni espace). */
export const nomFichier = p => `${[p.classe, p.nom, String(p.prenom || '').split(/[\s,]/)[0]].filter(Boolean).join('-').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_')}.pdf`;
