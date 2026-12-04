// Règles de contrôle d'un dossier (cahier des charges, sections 4 et 5).
// Chaque élément reçoit un état : 'vert' (bon), 'orange' (accepté mais à surveiller), 'rouge' (manquant ou refusé).

export const sansAccent = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Clé de comparaison des noms : majuscules A-Z seulement (accents, tirets, espaces ignorés). */
export const cle = s => sansAccent(s).toUpperCase().replace(/Œ/g, 'OE').replace(/Æ/g, 'AE').replace(/[^A-Z]/g, '');
/**
 * Texte d'un nom ou de prénoms tel qu'il est écrit sur la pièce, sans les défauts de lecture :
 *  - casse corrigée mot par mot : un mot surtout en majuscules passe entièrement en majuscules (« PÉRÈs » → « PÉRÈS »,
 *    « ANAïS » → « ANAÏS ») ; un mot en minuscules avec une majuscule égarée reprend son initiale seule (« ZoÉ » → « Zoé ») ;
 *  - ponctuation à sa place : une espace après chaque virgule et aucune avant (« Zoé,Anaïs » → « Zoé, Anaïs »),
 *    pas d'espace autour d'un tiret, espaces simples.
 * Les lettres, accents, tirets et apostrophes lus ne sont jamais changés.
 */
export function texteDocument(t) {
  let s = String(t ?? '').replace(/\s+/g, ' ').trim();
  s = s.replace(/\s*,\s*/g, ', ').replace(/\s*-\s*/g, '-').replace(/^[,\s]+|[,\s]+$/g, '');
  // casse décidée sur tout le champ : écrit en majuscules sur la pièce, ou en minuscules avec initiales
  const lettres = [...s].filter(c => c.toLowerCase() !== c.toUpperCase());
  const maj = lettres.filter(c => c !== c.toLowerCase()).length;
  if (lettres.length && maj >= 0.75 * lettres.length) return s.toUpperCase();
  return s.replace(/\p{L}+/gu, w => {
    if (w === w.toLowerCase()) return w;                               // particule en minuscules (de, da…)
    const l = [...w];
    return l[0].toUpperCase() + l.slice(1).join('').toLowerCase();     // « ZoÉ » → « Zoé »
  });
}
export const premierPrenom = s => String(s || '').split(/[,\s]+/).filter(Boolean)[0] || '';
export const fr = iso => iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : (iso || '—');
const plusMois = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
const ORDRE = { vert: 0, orange: 1, rouge: 2 };
export const pire = etats => etats.reduce((a, b) => ORDRE[b] > ORDRE[a] ? b : a, 'vert');

// Pays de l'Union européenne (codes de la MRZ) : sections A et B du formulaire Home Office
export const UE = new Set(['AUT', 'BEL', 'BGR', 'HRV', 'CYP', 'CZE', 'DNK', 'EST', 'FIN', 'FRA', 'D', 'DEU', 'GRC', 'HUN', 'IRL', 'ITA', 'LVA', 'LTU', 'LUX', 'MLT', 'NLD', 'POL', 'PRT', 'ROU', 'SVK', 'SVN', 'ESP', 'SWE']);
const autresPieces = (p, type) => [...((p.autres || {})[type] || [])].filter(x => !x.invalide);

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
  const secours = autresPieces(p, 'identite').filter(x => validiteVoyageur(x.expiration, v).etat !== 'rouge');
  if (!id) add('identite', 'Pièce d\'identité', 'rouge', secours.length ? 'aucune pièce retenue : une autre pièce reçue est valable, la retenir' : 'à fournir');
  else {
    const val = validiteVoyageur(id.expiration, v);
    const notes = [val.texte];
    let etat = pire([val.etat, etatChamps(id) === 'rouge' ? 'rouge' : 'vert']);
    if (etatChamps(id) === 'orange') etat = pire([etat, 'orange']);
    if (val.etat === 'rouge' && secours.length) notes.push('une autre pièce reçue est valable : la retenir');
    if (secours.length && val.etat !== 'rouge') notes.push(`${secours.length + 1} pièces valables reçues : l'élève doit emporter celle-ci`);
    const nats = new Set([id, ...autresPieces(p, 'identite')].map(x => x.nationalite).filter(Boolean));
    if (nats.size > 1) { etat = pire([etat, 'orange']); notes.push(`double nationalité (${[...nats].join(', ')}) : vérifier la section du formulaire Home Office et les formalités d'entrée`); }
    if (id.nationalite && !UE.has(id.nationalite) && id.nationalite !== 'GBR' && p.statut === 'eleve') { etat = pire([etat, 'orange']); notes.push(`pièce hors Union européenne (${id.nationalite}) : formalités d'entrée (visa ou ETA) à vérifier`); }
    add('identite', `${TYPES_PIECE[id.format] || 'Pièce'}`, etat, notes.join(' ; '));
  }
  // documents officiels déjà envoyés : la pièce retenue a changé depuis
  if (v.envoiLe && p.pieceModifieeLe && p.pieceModifieeLe > v.envoiLe) {
    add('envoi', 'Documents officiels', 'orange', `pièce ajoutée ou modifiée après l'envoi du ${fr(v.envoiLe.slice(0, 10))} : envoyer une mise à jour (Home Office, Irish Ferries)`);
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
      if (a && a.signataireNom && cle(a.signataireNom) !== cle(pp.nom)) {
        etats.push('orange');
        const autre = autresPieces(p, 'parent').find(x => cle(x.nom) === cle(a.signataireNom));
        notes.push(`le signataire de l'AST est ${a.signataireNom}${autre ? ' : sa pièce a été reçue, la retenir' : ' : fournir sa pièce'}`);
      }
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
      const ok = p.eta && p.eta.obtenue, autrePiece = ok && p.eta.numeroPiece && p.eta.numeroPiece !== id.numero;
      add('eta', 'ETA (autorisation britannique)', ok && !autrePiece ? 'vert' : 'rouge',
        !ok ? 'à obtenir en ligne' : autrePiece ? `à refaire : obtenue pour la pièce n° ${p.eta.numeroPiece}, la pièce retenue est le n° ${id.numero}` : 'obtenue');
    }
  }
  // CEAM (tous les voyageurs, sauf si l'établissement ne la demande pas)
  if (v.ceamExigee !== false) {
    const c = p.ceam;
    if (!c) add('ceam', 'CEAM', 'rouge', 'à fournir');
    else {
      const etats = [], notes = [];
      if (!c.expiration) { etats.push('rouge'); notes.push('date d\'expiration à saisir'); }
      else if (c.expiration < v.retour) { etats.push('rouge'); notes.push(`expire le ${fr(c.expiration)}, avant le retour`); }
      else notes.push(`valable jusqu'au ${fr(c.expiration)}`);
      if (c.provisoire) notes.push('certificat provisoire de remplacement');
      const doute = Object.entries(c.etats || {}).filter(([k, e]) => e === 'orange' && k !== 'expiration').length;
      if (doute) { etats.push('orange'); notes.push('nom ou date de naissance différents de la pièce d\'identité'); }
      add('ceam', 'CEAM', pire(etats), notes.join(' ; '));
    }
  }
  // autres documents demandés par l'établissement (simple case « reçu »)
  for (const d of (v.documents || []).filter(d => d.actif && (d.pour === 'tous' || (d.pour || 'eleves') === (p.statut === 'eleve' ? 'eleves' : 'adultes')))) {
    const r = (p.docs || {})[d.id];
    add('doc-' + d.id, d.nom, r ? 'vert' : 'rouge', r ? `reçu le ${fr(r.le.slice(0, 10))}` : 'à fournir');
  }
  for (const r of p.aRefaire || []) add('refaire', 'À refaire', 'rouge', r.motif);
  return { items, etat: pire(items.map(i => i.etat)) };
}
