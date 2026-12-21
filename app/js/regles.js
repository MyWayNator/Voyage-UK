// Règles de contrôle d'un dossier (cahier des charges, sections 4 et 5).
// Chaque élément reçoit un état : 'vert' (bon), 'orange' (accepté mais à surveiller), 'rouge' (manquant ou refusé).

export const sansAccent = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Clé de comparaison des noms : majuscules A-Z seulement (accents, tirets, espaces ignorés). */
export const cle = s => sansAccent(s).toUpperCase().replace(/Œ/g, 'OE').replace(/Æ/g, 'AE').replace(/[^A-Z]/g, '');
/**
 * Texte d'un nom ou de prénoms tel qu'il est écrit sur la pièce, sans les défauts de lecture :
 *  - casse corrigée mot par mot, seulement quand un mot mélange majuscules et minuscules : un mot surtout en majuscules
 *    (ou dans un champ écrit en majuscules) passe entièrement en majuscules (« PÉRÈs » → « PÉRÈS », « ANAïS » → « ANAÏS ») ;
 *    sinon il garde son initiale, et une majuscule égarée redevient minuscule (« ZoÉ » → « Zoé ») — sauf une vraie
 *    majuscule intérieure, suivie d'au moins deux minuscules (« McDonald », « LeAnn », « DeShawn » restent tels quels) ;
 *  - un mot écrit tout en majuscules ou tout en minuscules n'est jamais changé (« IBRAHIMA, Moussa », « van der BERG ») ;
 *  - virgules gardées telles qu'imprimées, avec ou sans espace après (« Zoé,Anaïs » reste « Zoé,Anaïs » : certaines
 *    cartes sont imprimées ainsi) ; seules les fautes de lecture sont retirées : espace avant une virgule, espaces
 *    autour d'un tiret, espaces doublées.
 * Les lettres, accents, tirets et apostrophes lus ne sont jamais changés.
 */
export function texteDocument(t) {
  let s = String(t ?? '').replace(/\s+/g, ' ').trim();
  s = s.replace(/\s+,/g, ',').replace(/\s*-\s*/g, '-').replace(/^[,\s]+|[,\s]+$/g, '');
  const estMaj = c => c !== c.toLowerCase(), estMin = c => c !== c.toUpperCase();
  const lettres = [...s].filter(c => estMaj(c) || estMin(c));
  const champMaj = lettres.length > 0 && lettres.filter(estMaj).length >= 0.75 * lettres.length;
  return s.replace(/\p{L}+/gu, w => {
    if (w === w.toLowerCase() || w === w.toUpperCase()) return w;
    const l = [...w];
    if (champMaj || l.filter(estMaj).length >= 0.75 * l.length) return w.toUpperCase();
    return l.map((c, i) => i === 0 ? c.toUpperCase()
      : estMaj(c) && l[i + 1] && l[i + 2] && estMin(l[i + 1]) && estMin(l[i + 2]) ? c : c.toLowerCase()).join('');
  });
}
// Police des formulaires PDF (Helvetica standard, codage WinAnsi) : Latin-1 et quelques signes en plus.
const WINANSI = new Set([...'€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ']);
const LETTRES_SANS_ACCENT = { Ł: 'L', ł: 'l', Đ: 'D', đ: 'd', Ħ: 'H', ħ: 'h', ı: 'i', Ŧ: 'T', ŧ: 't', ĸ: 'k', Ŀ: 'L', ŀ: 'l', ŉ: "'n" };
const ecrivable = c => { const n = c.codePointAt(0); return (n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff) || WINANSI.has(c); };
/** Caractères d'un texte que la police des formulaires ne sait pas écrire (« Ł », « Ș », « ễ »…). */
export const horsPolice = t => [...new Set([...String(t ?? '')].filter(c => !ecrivable(c)))];
/** Texte écrivable dans la police des formulaires : une lettre absente perd son accent (« Ș » → « S », « Ł » → « L »), comme dans la MRZ. */
export const versPolice = t => [...String(t ?? '')].map(c => {
  if (ecrivable(c)) return c;
  if (LETTRES_SANS_ACCENT[c]) return LETTRES_SANS_ACCENT[c];
  const d = [...c.normalize('NFD')], base = d[0], accent = d.slice(1).join('');
  // garder l'accent quand la lettre accentuée existe dans la police sous une autre forme (« ễ » → « ê »)
  for (const a of [...accent]) { const essai = (base + a).normalize('NFC'); if (essai.length === 1 && ecrivable(essai)) return essai; }
  return ecrivable(base) ? base : '?';
}).join('');
export const premierPrenom = s => String(s || '').split(/[,\s]+/).filter(Boolean)[0] || '';
export const fr = iso => iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : (iso || '—');
const plusMois = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
const ORDRE = { vert: 0, orange: 1, rouge: 2 };
export const pire = etats => etats.reduce((a, b) => ORDRE[b] > ORDRE[a] ? b : a, 'vert');

// Pays de l'Union européenne (codes de la MRZ) : sections A et B du formulaire Home Office
export const UE = new Set(['AUT', 'BEL', 'BGR', 'HRV', 'CYP', 'CZE', 'DNK', 'EST', 'FIN', 'FRA', 'D', 'DEU', 'GRC', 'HUN', 'IRL', 'ITA', 'LVA', 'LTU', 'LUX', 'MLT', 'NLD', 'POL', 'PRT', 'ROU', 'SVK', 'SVN', 'ESP', 'SWE']);
const autresPieces = (p, type) => [...((p.autres || {})[type] || [])].filter(x => !x.invalide);

// pièces des responsables légaux gardées dans le dossier de l'élève
export const PARENTS = ['pere', 'mere', 'tuteur'];
/** AST dont la fin tombe entre le retour et retour + 7 jours (inclus) : orange, peu ou pas de marge. */
export const MARGE_AST_JOURS = 7;
export const ajouterJours = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Fin de validité proposée pour une AST refaite par l'appli : retour + n mois (même jour). */
export const ajouterMois = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'), j = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(j, fin)); return d.toISOString().slice(0, 10); };
export const LIBELLE_PARENT = { pere: 'père', mere: 'mère', tuteur: 'autre responsable' };
// ---------- noms de naissance et noms d'usage ----------
// Mentions qui précèdent un nom d'usage (service-public F868, RNIV) : époux/épouse de, ép., EP, EPS, EPSE,
// divorcé(e) de, div., veuf/veuve, vve, usage — avec ou sans point, espace, accent ou « de ».
// Même liste dans app/moteur/rapprochement.js (qui ne peut pas importer ce fichier).
export const MENTION_USAGE = /^\s*(?:(?:[ÉE]POU(?:X|SE)|DIVORC[ÉE]E?)(?:\s+(?:DE|D['’])\s*|\.\s*|\s*[:：]\s*|\s+)|(?:[ÉE]PSE|[ÉE]PS|[ÉE]P|DIV|VVE|VEUVE|VEUF|USAGE)(?:\.\s*[:：]?\s*|\s*[:：]\s*|\s+))(?=\p{L})/iu;
/** Nom d'usage sans sa mention (« ép. DURAND », « Veuve Durand », « Div. Durand » → le nom seul) : sert à toutes les comparaisons.
 *  Le texte imprimé, mention comprise, reste celui qu'on affiche. */
export const sansPrefixeUsage = n => String(n || '').trim().replace(MENTION_USAGE, '').trim();
/** Noms d'une pièce (naissance, usage) ou du signataire d'une AST (cases « Nom » et « Nom d'usage »), sans doublon. */
export const nomsPiece = x => x ? [x.nom, sansPrefixeUsage(x.nomUsage)].filter(n => cle(n)) : [];
export const nomsSignataire = a => a ? [a.signataireNom, sansPrefixeUsage(a.signataireNomUsage)].filter(n => cle(n)) : [];
const memeNom = (l1, l2) => l1.some(x => l2.some(y => cle(x) === cle(y)));
// particules qui ne suffisent pas à rapprocher deux noms (LE GALL / LE ROUX)
const PARTICULES = new Set(['LE', 'LA', 'LES', 'DE', 'DU', 'DES', 'D', 'L', 'DA', 'DI', 'DO', 'DOS', 'DAS', 'DEL', 'DELLA', 'VAN', 'VON', 'DER', 'DEN', 'TEN', 'TER', 'MC', 'MAC', 'O', 'EL', 'AL', 'BEN', 'Y', 'E']);
/** Parties d'un nom : le nom entier, chaque partie entre tirets, et chaque mot qui n'est pas une particule. */
function partiesNom(n) {
  const t = String(n || '').trim();
  const out = new Set([cle(t)]);
  for (const morceau of t.split(/\s*-\s*|\s*\/\s*/)) {
    out.add(cle(morceau));
    for (const mot of morceau.split(/[\s'’]+/)) { const k = cle(mot); if (k.length > 1 && !PARTICULES.has(k)) out.add(k); }
  }
  out.delete('');
  return out;
}
/**
 * Le nom de l'enfant se retrouve-t-il dans l'un des noms du parent (naissance ou usage) ?
 * Oui si un nom est le même, ou si une partie d'un nom composé est commune (décision du 15/12/2026).
 */
export function nomCommun(nomsParent, nomEnfant) {
  const e = partiesNom(nomEnfant);
  return nomsParent.some(n => [...partiesNom(n)].some(k => e.has(k)));
}

/**
 * Pièce du parent signataire : celle des trois (père, mère, autre responsable) dont le nom est celui du signataire de l'AST.
 * Sans AST : la première pièce de parent présente. Renvoie { type, piece } ou null.
 */
export function signataire(p) {
  const presentes = PARENTS.filter(t => p[t]).map(t => ({ type: t, piece: p[t] }));
  const sig = p.ast && p.ast.signataireNom;
  if (!sig) return presentes[0] || null;
  const nomsAst = nomsSignataire(p.ast);
  const parNom = presentes.find(x => memeNom(nomsPiece(x.piece), nomsAst) || (x.piece.prenoms && p.ast.signatairePrenoms && cle(x.piece.nom + x.piece.prenoms) === cle(sig + p.ast.signatairePrenoms)));
  if (parNom) return parNom;
  // repli : nom d'usage écrit dans la case « Nom » de l'AST mais absent de la pièce → même premier prénom
  // (et même date de naissance si l'AST l'indique) ; le bilan signale alors le nom absent de la pièce, en orange
  const prem = s => cle(String(s || '').split(/[,\s]+/).filter(Boolean)[0] || '');
  const parPrenom = presentes.filter(x => prem(x.piece.prenoms) && prem(x.piece.prenoms) === prem(p.ast.signatairePrenoms)
    && (!p.ast.signataireNaissance || !x.piece.naissance || x.piece.naissance === p.ast.signataireNaissance));
  return parPrenom.length === 1 ? parPrenom[0] : null;
}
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
      else if (a.finValidite <= ajouterJours(v.retour, MARGE_AST_JOURS)) { etats.push('orange'); notes.push(`valable jusqu'au ${fr(a.finValidite)} : peu ou pas de marge après le retour, en cas de retard l'AST ne serait plus valable`); }
      else notes.push(`valable jusqu'au ${fr(a.finValidite)}`);
      // AST préparée par l'appli : envoyée à la famille, en attente de l'exemplaire signé
      if (a.prepare && !a.signee) { etats.push('orange'); notes.push('préparée par l\'appli, à faire signer : en attente de l\'exemplaire signé'); }
      else if (!a.signee) { etats.push('rouge'); notes.push('non signée'); }
      const nomEnfant = id ? id.nom : p.nom;
      if (a.enfantNom && cle(a.enfantNom) !== cle(nomEnfant)) { etats.push('orange'); notes.push(`enfant nommé ${a.enfantNom} sur l'AST`); }
      add('ast', 'Autorisation de sortie (AST)', pire(etats), notes.join(' ; '));
    }
    // pièce d'identité du parent signataire
    const sg = signataire(p), pp = sg && sg.piece;
    const presentes = PARENTS.filter(t => p[t]);
    if (!pp) {
      if (a && a.signataireNom && presentes.length) {
        // des pièces de parents existent, mais aucune n'est celle du signataire de l'AST
        const ailleurs = PARENTS.some(t => autresPieces(p, t).some(x => memeNom(nomsPiece(x), nomsSignataire(a))));
        add('parent', 'Pièce du parent signataire', 'rouge', `le signataire de l'AST est ${a.signataireNom} : ${ailleurs ? 'sa pièce a été reçue, la retenir' : 'fournir sa pièce'} (reçu : ${presentes.map(t => LIBELLE_PARENT[t]).join(', ')})`);
      } else add('parent', 'Pièce du parent signataire', 'rouge', 'à fournir');
    } else {
      const val = validiteParent(pp, v);
      const etats = [val.etat], notes = [`${pp.nom} ${premierPrenom(pp.prenoms)} (${LIBELLE_PARENT[sg.type]}) — ${val.texte}`];
      if (!a) notes.push('signataire à confirmer par l\'AST');
      if (etatChamps(pp) === 'rouge') { etats.push('rouge'); notes.push('champs à corriger'); }
      // nom porté sur l'AST mais absent de la pièce (ex. nom d'usage écrit dans la case « Nom »)
      if (a) {
        // seule la case « Nom » compte : un nom d'usage écrit dans sa propre case est normal, même absent de la pièce
        const surPiece = nomsPiece(pp);
        if (a.signataireNom && !surPiece.some(x => cle(x) === cle(a.signataireNom))) { etats.push('orange'); notes.push(`l'AST porte le nom ${a.signataireNom}, absent de la pièce (${surPiece.join(', ')}) : vérifier que c'est bien la même personne (nom d'usage non imprimé ?)`); }
      }
      // partie 5 de l'AST : type et date de délivrance de la pièce jointe par le signataire
      if (a) {
        const typeAst = { cni: 'I', passeport: 'P' }[a.pieceType];
        if (typeAst && pp.piece && typeAst !== pp.piece) { etats.push('orange'); notes.push(`l'AST indique ${a.pieceType === 'cni' ? 'une carte d\'identité' : 'un passeport'}, la pièce reçue est ${pp.piece === 'P' ? 'un passeport' : 'une carte d\'identité'}`); }
        if (!a.pieceDelivrance) { etats.push('orange'); notes.push('date de délivrance de l\'AST (partie 5) à saisir'); }
        else if (!pp.delivrance) { etats.push('orange'); notes.push(`l'AST indique une pièce délivrée le ${fr(a.pieceDelivrance)} : saisir la date de délivrance de la pièce reçue pour comparer`); }
        else if (pp.delivrance !== a.pieceDelivrance) { etats.push('orange'); notes.push(`l'AST indique une pièce délivrée le ${fr(a.pieceDelivrance)}, la pièce reçue l'a été le ${fr(pp.delivrance)} : ce n'est peut-être pas la même pièce`); }
        else notes.push(`délivrée le ${fr(pp.delivrance)}, comme sur l'AST`);
      }
      add('parent', 'Pièce du parent signataire', pire(etats), notes.join(' ; '));
    }
    // livret de famille : exigé seulement si le nom de l'enfant ne se retrouve dans aucun nom du parent signataire
    // (nom de naissance ou d'usage, sur sa pièce ou sur l'AST ; une partie commune d'un nom composé suffit)
    const nomsParent = [...new Set([...nomsPiece(pp), ...nomsSignataire(a)].map(n => n.trim()))];
    const nomEnfant = id ? id.nom : p.nom;
    if (nomsParent.length && !nomCommun(nomsParent, nomEnfant)) {
      if (!p.livret) add('livret', 'Livret de famille', 'rouge', `exigé : le nom de l'enfant (${nomEnfant}) ne se retrouve pas dans celui du parent (${nomsParent.join(', ')})`);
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

// ---------- vérification des dossiers ----------
/** Empreinte de ce qui compte dans un dossier : si elle change après une vérification, le dossier est à revérifier. */
export function empreinteDossier(p) {
  // champs ajoutés après coup : seulement s'ils sont remplis, pour ne pas faire revérifier les dossiers déjà vérifiés
  const pc = x => x ? [x.uid, x.nom, x.prenoms, x.naissance, x.numero, x.expiration, x.nationalite, x.piece, ...(x.nomUsage ? [x.nomUsage] : [])] : null;
  const t = JSON.stringify([p.statut, p.classe, pc(p.identite), p.ast ? [p.ast.uid, p.ast.signataireNom, p.ast.signatairePrenoms, p.ast.finValidite, p.ast.signee, p.ast.enfantNom, p.ast.pieceType, p.ast.pieceDelivrance, ...(p.ast.signataireNomUsage ? [p.ast.signataireNomUsage] : [])] : null,
    ...PARENTS.map(k => pc(p[k])), p.livret ? !!p.livret.deuxNoms : null, p.ceam ? [p.ceam.uid, p.ceam.expiration, p.ceam.nom] : null, Object.keys(p.docs || {}).sort(), p.eta ? [p.eta.obtenue, p.eta.numeroPiece] : null]);
  let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
/** État de vérification : 'jamais', 'ok' ou 'a_revoir' (dossier changé depuis la dernière vérification). */
export function etatVerification(p) {
  const v = p.verification;
  if (!v || !v.nombre) return 'jamais';
  return v.empreinte === empreinteDossier(p) ? 'ok' : 'a_revoir';
}
