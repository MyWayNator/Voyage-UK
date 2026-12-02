// Règles de contrôle d'un dossier (cahier des charges, sections 4 et 5).
// Chaque élément reçoit un état : 'vert' (bon), 'orange' (accepté mais à surveiller), 'rouge' (manquant ou refusé).

export const sansAccent = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Clé de comparaison des noms : majuscules A-Z seulement (accents, tirets, espaces ignorés). */
export const cle = s => sansAccent(s).toUpperCase().replace(/Œ/g, 'OE').replace(/Æ/g, 'AE').replace(/[^A-Z]/g, '');
export const premierPrenom = s => String(s || '').split(/[,\s]+/).filter(Boolean)[0] || '';
export const fr = iso => iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : (iso || '—');
const plusMois = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
const ORDRE = { vert: 0, orange: 1, rouge: 2 };
export const pire = etats => etats.reduce((a, b) => ORDRE[b] > ORDRE[a] ? b : a, 'vert');

export const TYPES_PIECE = { TD1: 'CNI (nouveau modèle)', FRCNI: 'CNI (ancien modèle)', TD3: 'Passeport', TD2: 'Titre (TD2)', manuel: 'Saisie manuelle' };

/** Validité d'une pièce de voyageur : valable jusqu'au retour, orange si elle expire peu après. */
export function validiteVoyageur(exp, v) {
  if (!exp) return { etat: 'rouge', texte: 'date d\'expiration inconnue' };
  if (exp < v.retour) return { etat: 'rouge', texte: `expire le ${fr(exp)}, avant le retour` };
  if (exp < plusMois(v.retour, v.margeMois ?? 3)) return { etat: 'orange', texte: `expire le ${fr(exp)}, moins de ${v.margeMois ?? 3} mois après le retour` };
  return { etat: 'vert', texte: `valable jusqu'au ${fr(exp)}` };
}
/** Pièce du parent signataire (Cerfa 15646) : française valable ou périmée depuis moins de 5 ans ; étrangère valable. */
export function validiteParent(id, v) {
  const exp = id.expiration;
  if (!exp) return { etat: 'rouge', texte: 'date d\'expiration inconnue' };
  if (exp >= v.depart) return { etat: 'vert', texte: `valable jusqu'au ${fr(exp)}` };
  const francaise = (id.emetteur || id.nationalite) === 'FRA';
  if (francaise && exp >= plusMois(v.depart, -60)) return { etat: 'orange', texte: `pièce française périmée le ${fr(exp)} (moins de 5 ans) : acceptée, à surveiller` };
  return { etat: 'rouge', texte: francaise ? `périmée depuis plus de 5 ans (${fr(exp)})` : `pièce étrangère périmée le ${fr(exp)} : doit être valable` };
}

function etatChamps(id) {
  const etats = Object.values(id.etats || {});
  return etats.length ? pire(etats) : 'vert';
}

/** Bilan d'un dossier : liste des éléments attendus avec leur état, et état global. */
export function bilan(p, v) {
  const items = [];
  const add = (cleItem, libelle, etat, texte) => items.push({ cle: cleItem, libelle, etat, texte });
  const id = p.identite;
  // pièce d'identité du voyageur
  if (!id) add('identite', 'Pièce d\'identité', 'rouge', 'à fournir');
  else {
    const val = validiteVoyageur(id.expiration, v);
    const notes = [val.texte];
    let etat = pire([val.etat, etatChamps(id) === 'rouge' ? 'rouge' : 'vert']);
    if (etatChamps(id) === 'orange') etat = pire([etat, 'orange']);
    if (p.nom && cle(p.nom) !== cle(id.nom)) { etat = pire([etat, 'orange']); notes.push(`nom différent de la liste (${p.nom})`); }
    if (p.naissance && id.naissance && p.naissance !== id.naissance) { etat = pire([etat, 'orange']); notes.push(`date de naissance différente de la liste (${fr(p.naissance)})`); }
    add('identite', `${TYPES_PIECE[id.format] || 'Pièce'}`, etat, notes.join(' ; '));
  }
  if (p.statut === 'eleve') {
    // autorisation de sortie du territoire
    const a = p.ast;
    if (!a) add('ast', 'Autorisation de sortie (AST)', 'rouge', 'à fournir');
    else {
      const notes = [], etats = [];
      if (!a.finValidite) { etats.push('rouge'); notes.push('date de fin de validité à saisir'); }
      else if (a.finValidite < v.retour) { etats.push('rouge'); notes.push(`valable jusqu'au ${fr(a.finValidite)}, avant le retour`); }
      else notes.push(`valable jusqu'au ${fr(a.finValidite)}`);
      if (!a.signee) { etats.push('rouge'); notes.push('non signée'); }
      const nomEnfant = id ? id.nom : p.nom;
      if (a.enfantNom && cle(a.enfantNom) !== cle(nomEnfant)) { etats.push('orange'); notes.push(`enfant nommé ${a.enfantNom} sur l'AST`); }
      add('ast', 'Autorisation de sortie (AST)', pire(etats), notes.join(' ; '));
    }
    // pièce d'identité du parent signataire
    const pp = p.parent;
    if (!pp) add('parent', 'Pièce du parent signataire', 'rouge', 'à fournir');
    else {
      const val = validiteParent(pp, v);
      const etats = [val.etat], notes = [`${pp.nom} ${premierPrenom(pp.prenoms)} — ${val.texte}`];
      if (a && a.signataireNom && cle(a.signataireNom) !== cle(pp.nom)) { etats.push('orange'); notes.push(`le signataire de l'AST est ${a.signataireNom}`); }
      if (etatChamps(pp) === 'rouge') { etats.push('rouge'); notes.push('champs à corriger'); }
      add('parent', 'Pièce du parent signataire', pire(etats), notes.join(' ; '));
    }
    // livret de famille : exigé dès que le nom du parent signataire diffère de celui de l'enfant
    const nomParent = (pp && pp.nom) || (a && a.signataireNom);
    const nomEnfant = id ? id.nom : p.nom;
    if (nomParent && cle(nomParent) !== cle(nomEnfant)) {
      if (!p.livret) add('livret', 'Livret de famille', 'rouge', `exigé : le parent (${nomParent}) ne porte pas le nom de l'enfant (${nomEnfant})`);
      else add('livret', 'Livret de famille', p.livret.deuxNoms ? 'vert' : 'orange', p.livret.deuxNoms ? 'filiation vérifiée' : 'à vérifier : les deux noms doivent y figurer');
    } else if (p.livret) add('livret', 'Livret de famille', 'vert', 'fourni (non exigé)');
  } else if (p.statut === 'adulte') {
    if (id && id.nationalite && id.nationalite !== 'GBR') {
      add('eta', 'ETA (autorisation britannique)', p.eta && p.eta.obtenue ? 'vert' : 'rouge', p.eta && p.eta.obtenue ? 'obtenue' : 'à obtenir en ligne');
    }
  }
  for (const r of p.aRefaire || []) add('refaire', 'À refaire', 'rouge', r.motif);
  return { items, etat: pire(items.map(i => i.etat)) };
}
