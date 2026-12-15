// Lecture des documents sans MRZ : AST (Cerfa 15646*01) et CEAM (modèle européen).
// Entrée : les lignes du moteur de texte (texte, score, boîte), image déjà remise à l'endroit.
// Rien n'est validé ici : on propose des valeurs, le prof vérifie et valide.
import { cle, texteDocument, sansPrefixeUsage } from './regles.js';

const centreY = l => l.boite.reduce((s, q) => s + q[1], 0) / 4;
const hauteur = l => Math.max(...l.boite.map(q => q[1])) - Math.min(...l.boite.map(q => q[1]));
const gauche = l => Math.min(...l.boite.map(q => q[0]));
const sansAccent = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const pad = n => String(n).padStart(2, '0');

/** Date jj/mm/aaaa lue (tolère espaces, points, tirets, soulignés) → ISO, ou '' si invalide. */
export function dateLue(t) {
  const m = String(t || '').replace(/[_|]/g, '/').match(/(\d{1,2})\s*[/.\- ]\s*(\d{1,2})\s*[/.\- ]\s*(\d{4})/);
  // date écrite dans des cases (« 1|6|0|9|2|0|2|2 », « 16092022 ») : huit chiffres jjmmaaaa
  const huit = !m && String(t || '').replace(/\D/g, '').match(/^(\d{2})(\d{2})(\d{4})$/);
  if (!m && !huit) return '';
  const [j, mo, a] = m ? [+m[1], +m[2], +m[3]] : [+huit[1], +huit[2], +huit[3]];
  if (mo < 1 || mo > 12 || j < 1 || j > 31 || a < 1900 || a > 2100) return '';
  const d = new Date(Date.UTC(a, mo - 1, j));
  return d.getUTCDate() === j ? `${a}-${pad(mo)}-${pad(j)}` : '';
}
/** Valeur d'un champ nominatif : points de remplissage retirés, espaces normalisés. */
// les noms ne contiennent pas de point : ceux lus viennent des pointillés du formulaire
const nettoyer = t => texteDocument(String(t || '').replace(/\./g, ' ').replace(/[«»"]/g, '').replace(/^[\s:;]+|[\s:;]+$/g, ''));
/** Un nom plausible : des lettres (accents, tirets, apostrophes, espaces), au moins 2. */
const nomPlausible = t => /^[\p{L}][\p{L}' ’\-,]+$/u.test(t) && t.replace(/[^\p{L}]/gu, '').length >= 2;

/** Ajoute aux lignes « étiquette : » vides le texte lu à droite sur la même hauteur. */
function lignesAvecSuite(lignes) {
  const tri = [...lignes].sort((a, b) => centreY(a) - centreY(b) || gauche(a) - gauche(b));
  return tri.map(l => ({ l, y: centreY(l), x: gauche(l), h: hauteur(l), t: l.texte }));
}
function apres(ls, i, re) {
  const L = ls[i], m = L.t.match(re);
  if (!m) return null;
  let v = m[m.length - 1] || '';
  if (!nettoyer(v)) {
    // valeur écrite à part (ligne voisine à droite, même hauteur)
    const voisine = ls.find(o => o !== L && Math.abs(o.y - L.y) < 0.6 * Math.max(L.h, 12) && o.x > L.x && !/:/.test(o.t));
    if (voisine) v = voisine.t;
  }
  return v;
}

/** Date après un libellé : sur la même ligne lue, sinon sur la ligne voisine à droite (date écrite dans des cases, à part). */
function dateApres(ls, i, re) {
  const d = dateLue(apres(ls, i, re));
  if (d) return d;
  const L = ls[i];
  const voisines = ls.filter(o => o !== L && Math.abs(o.y - L.y) < 0.6 * Math.max(L.h, 12) && o.x > L.x).sort((a, b) => a.x - b.x);
  for (const o of voisines) { const v = dateLue(o.t); if (v) return v; }
  return '';
}

// ---------------------------------------------------------------- AST
export const estAst = lignes => lignes.some(l => /15646|autorisation de sortie du territoire/i.test(sansAccent(l.texte)));

/**
 * Lit une AST. Renvoie { imprimee: bool, champs: {…}, plausibles, total }.
 * Imprimée (remplie en ligne) : la plupart des champs clés sont lisibles et cohérents.
 * Manuscrite : lecture trop incertaine, rien n'est proposé d'après l'écriture.
 */
export function lireAst(lignes) {
  const ls = lignesAvecSuite(lignes);
  // titre de chaque partie : « 1. PERSONNE MINEURE… » ; le numéro est parfois perdu à la lecture, le titre suffit alors
  const TITRES = { 1: /PERSONNE MINEURE/, 2: /TITULAIRE DE L.AUTORITE PARENTALE,? SIGNATAIRE/, 3: /DUREE DE L.AUTORISATION/, 4: /SIGNATURE DU TITULAIRE/, 5: /COPIE DU DOCUMENT/ };
  const sect = n => {
    const l = ls.find(o => new RegExp('^\\s*' + n + '\\s*[.)]?\\s*[A-Z]').test(sansAccent(o.t).toUpperCase()))
      || ls.find(o => TITRES[n].test(sansAccent(o.t).toUpperCase()) && !/certifie/i.test(o.t));
    return l ? l.y : null;
  };
  const y1 = sect(1) ?? -1e9, y2 = sect(2) ?? 1e9, y3 = sect(3) ?? 1e9, y4 = sect(4) ?? 1e9, y5 = sect(5) ?? 1e9;
  const dans = (o, a, b) => o.y > a && o.y < b;
  const c = {};
  // première valeur trouvée seulement (« Nom de la voie », etc. ne doivent pas l'écraser)
  const poser = (k, v) => { if (v && !c[k]) c[k] = v; };
  // ligne de l'intitulé de chaque case (imprimé, donc repéré même sur une AST manuscrite) : sert à montrer l'extrait de la photo
  const zones = {}, marquer = (k, o) => { if (!zones[k]) zones[k] = o.l; };
  ls.forEach((o, i) => {
    const t = sansAccent(o.t);
    const zone = dans(o, y1, y2) ? 'enfant' : dans(o, y2, y3) ? 'parent' : dans(o, y3, y4) ? 'duree' : dans(o, y4, y5) ? 'signature' : o.y >= y5 ? 'document' : '';
    let v;
    if (zone === 'enfant' || zone === 'parent') {
      if (/^nom\s*d.?usage/i.test(t)) { v = apres(ls, i, /usage[^:]*:\s*(.*)$/i); if (zone === 'parent') { marquer('signataireNomUsage', o); poser('signataireNomUsage', nettoyer(v)); } }
      else if (/^nom\b[^:]*:/i.test(t)) { v = apres(ls, i, /^nom[^:]*:\s*(.*)$/i); marquer(zone === 'enfant' ? 'enfantNom' : 'signataireNom', o); poser(zone === 'enfant' ? 'enfantNom' : 'signataireNom', nettoyer(v)); }
      else if (/^pr.nom/i.test(t)) { v = apres(ls, i, /^pr.nom[^:]*:\s*(.*)$/i); marquer(zone === 'enfant' ? 'enfantPrenoms' : 'signatairePrenoms', o); poser(zone === 'enfant' ? 'enfantPrenoms' : 'signatairePrenoms', nettoyer(v)); }
      else if (/^n.\s*\(?e?\)?\s*le/i.test(t)) { v = apres(ls, i, /le\s*:?\s*(.*)$/i); marquer(zone === 'enfant' ? 'enfantNaissance' : 'signataireNaissance', o); poser(zone === 'enfant' ? 'enfantNaissance' : 'signataireNaissance', dateLue(v)); }
      else if (/t.l.phone/i.test(t)) { v = apres(ls, i, /phone[^:]*:\s*(.*)$/i); marquer('telephone', o); const chiffres = String(v || '').replace(/\D/g, ''); if (chiffres.length >= 9) poser('telephone', chiffres.replace(/(\d{2})(?=\d)/g, '$1 ').trim()); }
      else if (zone === 'parent' && /(^|[^a-z])pere\b/i.test(t) && !/qualit/i.test(t)) marquer('qualite', o);
      else if (/courriel/i.test(t)) { v = apres(ls, i, /courriel[^:]*:\s*(.*)$/i); marquer('courriel', o); const m = String(v || '').replace(/\s/g, '').match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/); if (m) poser('courriel', m[0].replace(/\.$/, '')); }
    } else if (zone === 'duree' && /jusqu/i.test(t)) { v = apres(ls, i, /jusqu.?au\s*:?\s*(.*)$/i); marquer('finValidite', o); poser('finValidite', dateLue(v)); }
    else if (zone === 'signature' && /signature du titulaire/i.test(t) && !/^date/i.test(t)) marquer('signee', o);
    // partie 5 : pièce jointe par le signataire (type coché, date de délivrance)
    else if (zone === 'document' && /type de document/i.test(t)) marquer('pieceType', o);
    else if (zone === 'document' && /^d.l.vr/i.test(t)) { marquer('pieceDelivrance', o); poser('pieceDelivrance', dateApres(ls, i, /le\s*:?\s*(.*)$/i)); }
    else if (zone === 'signature' && /^date\s*:/i.test(t)) { v = apres(ls, i, /^date\s*:\s*(.*)$/i); marquer('dateSignature', o); poser('dateSignature', dateLue(v)); }
  });
  // plausibilité des champs clés : décide « imprimée » ou « manuscrite »
  const cles = [nomPlausible(c.enfantNom || ''), nomPlausible(c.enfantPrenoms || ''), !!c.enfantNaissance,
    nomPlausible(c.signataireNom || ''), nomPlausible(c.signatairePrenoms || ''), !!c.finValidite];
  const plausibles = cles.filter(Boolean).length;
  return { imprimee: plausibles >= 5, plausibles, total: cles.length, champs: c, zones };
}

/** Compare la lecture de l'AST avec les pièces du dossier : état et note par champ. */
export function comparerAst(champs, enfant, parent) {
  const etats = {}, notes = {};
  const nom = (k, ref, lib) => {
    if (!champs[k]) { etats[k] = 'rouge'; notes[k] = 'non lu'; return; }
    if (ref && cle(champs[k]) === cle(ref)) { etats[k] = 'vert'; notes[k] = `conforme à ${lib}`; }
    else if (ref) { etats[k] = 'orange'; notes[k] = `différent de ${lib} (${ref})`; }
    else { etats[k] = 'orange'; notes[k] = 'lu sur l\'AST, rien à comparer'; }
  };
  nom('enfantNom', enfant && enfant.nom, 'la pièce de l\'enfant');
  const prem = s => String(s || '').split(/[,\s]+/).filter(Boolean)[0] || '';
  if (champs.enfantPrenoms && enfant && cle(prem(champs.enfantPrenoms)) === cle(prem(enfant.prenoms))) { etats.enfantPrenoms = 'vert'; notes.enfantPrenoms = 'premier prénom conforme à la pièce'; }
  else nom('enfantPrenoms', enfant && enfant.prenoms, 'la pièce de l\'enfant');
  nom('signataireNom', parent && parent.nom, 'la pièce du parent');
  // nom d'usage du parent écrit dans la case « Nom » : c'est le sien, mais pas son nom de naissance
  const usagePiece = parent && sansPrefixeUsage(parent.nomUsage);
  if (champs.signataireNom && usagePiece && cle(champs.signataireNom) === cle(usagePiece)) {
    etats.signataireNom = 'orange'; notes.signataireNom = `nom d'usage de la pièce du parent (${parent.nomUsage}) ; nom de naissance : ${parent.nom}`;
  }
  if (champs.signatairePrenoms && parent && cle(prem(champs.signatairePrenoms)) === cle(prem(parent.prenoms))) { etats.signatairePrenoms = 'vert'; notes.signatairePrenoms = 'premier prénom conforme à la pièce'; }
  else nom('signatairePrenoms', parent && parent.prenoms, 'la pièce du parent');
  if (champs.enfantNaissance && enfant && enfant.naissance) {
    etats.enfantNaissance = champs.enfantNaissance === enfant.naissance ? 'vert' : 'orange';
    notes.enfantNaissance = champs.enfantNaissance === enfant.naissance ? 'conforme à la pièce de l\'enfant' : 'différente de la pièce de l\'enfant';
  }
  etats.finValidite = champs.finValidite ? 'orange' : 'rouge';
  notes.finValidite = champs.finValidite ? 'lue sur l\'AST : à vérifier' : 'non lue : à saisir';
  return { etats, notes };
}

// ---------------------------------------------------------------- CEAM
export const estCeam = lignes => {
  const t = sansAccent(lignes.map(l => l.texte).join(' ')).toUpperCase();
  return /CARTE EUROPEENNE|EUROPEAN HEALTH|ASSURANCE MALADIE/.test(t) || (/\b5\s*[.)]?\s*DATE DE NAISSANCE/.test(t) && /\b9\s*[.)]?\s*DATE D.?EXPIRATION/.test(t));
};
/**
 * Lit les cases imprimées d'une CEAM : 3 nom, 4 prénoms, 5 date de naissance, 9 date d'expiration.
 * Les numéros (cases 6, 7, 8) ne sont jamais lus ni gardés.
 */
export function lireCeam(lignes) {
  const ls = lignesAvecSuite(lignes);
  const c = {}, zones = {};
  // 1. d'après les intitulés quand ils sont lus (« 3 Nom », « 9 Date d'expiration »…)
  const valeurSous = (o, k) => {
    const m = o.t.match(/^\s*\d\s*[.)]?\s*[\p{L}' ’]+?(?:\s*\/\s*[\p{L}' ’]+)?\s*:\s*(.+)$/u);
    if (m) { zones[k] = o.l; return m[1]; }
    const sous = ls.filter(x => x.y > o.y + 0.4 * o.h && x.y < o.y + 3.5 * Math.max(o.h, 12) && Math.abs(x.x - o.x) < 0.25 * largeur && !estIntitule(x.t))
      .sort((a, b) => a.y - b.y)[0];
    if (sous) zones[k] = sous.l;
    return sous ? sous.t : '';
  };
  const largeur = Math.max(...ls.map(o => o.x + 1), 1) * 1.2;
  for (const o of ls) {
    const t = sansAccent(o.t);
    const n = (t.match(/^\s*(\d)\s*[.)]?\s*\D/) || [])[1];
    if (n === '3' && /\bnom\b|name/i.test(t)) c.nom = nettoyer(valeurSous(o, 'nom'));
    else if (n === '4' && /pr.nom|given/i.test(t)) c.prenoms = nettoyer(valeurSous(o, 'prenoms'));
  }
  // 2. d'après les valeurs elles-mêmes (sur une vraie carte, les intitulés gris clair sont souvent illisibles) :
  //    les deux dates de la carte sont la naissance (la plus ancienne) et l'expiration (la plus récente) ;
  //    le nom et les prénoms sont les deux premières lignes de lettres sous le titre, au-dessus de la date de naissance.
  const dates = [];
  for (const o of ls) for (const m of o.t.replace(/[_|]/g, '/').matchAll(/(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{4})/g)) {
    const iso = dateLue(m[0]); if (iso) dates.push({ iso, y: o.y, l: o.l });
  }
  dates.sort((a, b) => a.iso.localeCompare(b.iso));
  if (dates.length) {
    if (!c.naissance) { c.naissance = dates[0].iso; zones.naissance = dates[0].l; }
    if (!c.expiration && dates.length > 1) { c.expiration = dates[dates.length - 1].iso; zones.expiration = dates[dates.length - 1].l; }
  }
  if (!c.nom || !c.prenoms) {
    const yNaissance = dates.length ? dates[0].y : Infinity;
    const titre = ls.find(o => /CARTE|EUROP|ASSURANCE|HEALTH/i.test(sansAccent(o.t)));
    const noms = ls.filter(o => o !== titre && (!titre || o.y > titre.y) && o.y < yNaissance && !estIntitule(o.t) && !/\d/.test(o.t) && nomPlausible(nettoyer(o.t)) && nettoyer(o.t).replace(/[^\p{L}]/gu, '').length >= 3 && o.l.score >= 0.8)   // « FR », étoiles : écartés
      .sort((a, b) => a.y - b.y);
    if (!c.nom && noms[0]) { c.nom = nettoyer(noms[0].t); zones.nom = noms[0].l; }
    if (!c.prenoms && noms[1]) { c.prenoms = nettoyer(noms[1].t); zones.prenoms = noms[1].l; }
  }
  // lignes de la photo où chaque valeur a été lue (extraits sous les cases) : non énumérables, jamais enregistrées
  Object.defineProperty(c, 'zones', { value: zones, enumerable: false });
  return c;
}
/** Intitulé imprimé de la carte (et non une valeur). */
function estIntitule(t) {
  return /\b(nom|name|pr.nom|given|date|naissance|birth|num.ro|identification|personnel|institution|carte|card|expiration|expiry)\b/i.test(sansAccent(t))
    && !/^[A-ZÀ-Ý' -]+$/.test(t.trim());
}
/** Compare une CEAM lue avec la pièce d'identité retenue. */
export function comparerCeam(c, id) {
  const etats = {}, notes = {};
  const prem = s => String(s || '').split(/[,\s]+/).filter(Boolean)[0] || '';
  if (!id) { for (const k of ['nom', 'prenoms', 'naissance']) { etats[k] = c[k] ? 'orange' : 'rouge'; notes[k] = c[k] ? 'aucune pièce d\'identité à comparer' : 'non lu'; } }
  else {
    etats.nom = !c.nom ? 'rouge' : cle(c.nom) === cle(id.nom) ? 'vert' : 'orange';
    notes.nom = !c.nom ? 'non lu' : etats.nom === 'vert' ? 'conforme à la pièce d\'identité' : `différent de la pièce (${id.nom})`;
    etats.prenoms = !c.prenoms ? 'rouge' : cle(prem(c.prenoms)) === cle(prem(id.prenoms)) ? 'vert' : 'orange';
    notes.prenoms = !c.prenoms ? 'non lu' : etats.prenoms === 'vert' ? 'premier prénom conforme à la pièce' : `différent de la pièce (${id.prenoms})`;
    etats.naissance = !c.naissance ? 'rouge' : c.naissance === id.naissance ? 'vert' : 'orange';
    notes.naissance = !c.naissance ? 'non lue' : etats.naissance === 'vert' ? 'conforme à la pièce' : 'différente de la pièce';
  }
  etats.expiration = c.expiration ? 'vert' : 'rouge';
  notes.expiration = c.expiration ? 'lue sur la carte' : 'non lue : à saisir';
  return { etats, notes };
}
