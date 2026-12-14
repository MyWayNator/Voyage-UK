// Répartition sur le terrain : familles d'accueil (logement) et groupes des adultes.
// Fichier « repartition » : { familles: [{id, nom, provisoire, places, sexe, adresse, telephone, remarques}],
//   logement: {idEleve: idFamille}, adultes: {idEleve: idAdulte} }  (identifiants des dossiers d'Embarquement)
import { cle, premierPrenom } from '../../app/js/regles.js';

export const sexeDe = p => { const s = String(p.sexe || (p.identite && p.identite.sexe) || '').toUpperCase(); return s === 'F' || s === 'M' ? s : ''; };
export const LIBELLE_SEXE = { F: 'filles', M: 'garçons', '': 'filles ou garçons' };
const tri = (a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr') || (a.prenom || '').localeCompare(b.prenom || '', 'fr');

/** Voyageurs en cours (non désistés) : élèves et adultes, triés. */
export function voyageurs(personnes) {
  const tous = [...personnes.values()].filter(p => !p.desiste);
  return { eleves: tous.filter(p => p.statut !== 'adulte').sort(tri), adultes: tous.filter(p => p.statut === 'adulte').sort(tri) };
}
/** Dossier adulte du compte connecté (même nom et même premier prénom), ou null. */
export function adulteDuCompte(compte, adultes) {
  if (!compte) return null;
  return adultes.find(a => cle(a.nom) === cle(compte.nom) && cle(premierPrenom(a.prenom)) === cle(premierPrenom(compte.prenom))) || null;
}

export const membres = (rep, idFamille, eleves) => eleves.filter(e => rep.logement[e.id] === idFamille);
export const famille = (rep, id) => rep.familles.find(f => f.id === id) || null;
/** Sexe d'une famille : celui que le voyagiste indique, sinon celui des élèves déjà placés. */
export function sexeFamille(rep, f, eleves) {
  if (f.sexe) return f.sexe;
  const s = new Set(membres(rep, f.id, eleves).map(sexeDe).filter(Boolean));
  return s.size === 1 ? [...s][0] : '';
}
export const placesLibres = (rep, f, eleves) => (Number(f.places) || 0) - membres(rep, f.id, eleves).length;

/** Sexe d'une sélection : 'F', 'M', '' (inconnu) ou 'mixte' (interdit). */
export function sexeSelection(sel) {
  const s = new Set(sel.map(sexeDe).filter(Boolean));
  return s.size > 1 ? 'mixte' : s.size ? [...s][0] : '';
}

/** Familles proposées pour une sélection d'élèves : assez de places, même sexe ; celles qui tombent juste en premier. */
export function famillesPossibles(rep, sel, eleves) {
  const n = sel.length, sx = sexeSelection(sel);
  if (sx === 'mixte') return [];
  return rep.familles
    .map(f => ({ f, libres: placesLibres(rep, f, eleves), sexe: sexeFamille(rep, f, eleves) }))
    .filter(x => x.libres >= n && (!sx || !x.sexe || x.sexe === sx))
    .sort((a, b) => (a.libres - n) - (b.libres - n) || a.f.nom.localeCompare(b.f.nom, 'fr', { numeric: true }));
}

/** Points à vérifier pour placer une sélection dans une famille (santé et repas face aux remarques de la famille). */
export function alertesPlacement(sel, f) {
  const out = [];
  for (const e of sel) {
    const s = e.sante || {};
    const bits = [];
    if (s.pai) bits.push('PAI' + (s.paiTraitement ? ` (${s.paiTraitement})` : ''));
    if (s.allergie) bits.push('allergie' + (s.allergies ? ` : ${s.allergies}` : ''));
    if (s.regime && s.regime !== 'aucun') bits.push(s.regime);
    for (const o of s.options || []) bits.push(o);
    if (bits.length) out.push(`${e.prenom} ${e.nom} : ${bits.join(', ')}`);
  }
  return out.length ? { texte: out, remarques: f ? (f.remarques || '') : '' } : null;
}

/** Nouvelle famille provisoire (« Famille 1 », « Famille 2 »…), en attendant la liste du voyagiste. */
export function nouvelleFamille(rep, places, sexe = '') {
  const pris = new Set(rep.familles.map(f => f.nom));
  let k = 1; while (pris.has(`Famille ${k}`)) k++;
  const f = { id: crypto.randomUUID(), nom: `Famille ${k}`, provisoire: true, places: Math.max(1, places), sexe: '', adresse: '', telephone: '', remarques: '' };
  rep.familles.push(f);
  return f;
}

/** Place des élèves dans une famille. Lève une erreur si c'est interdit (mélange, places). */
export function placer(rep, sel, idFamille, eleves) {
  const f = famille(rep, idFamille);
  if (!f) throw new Error('Famille introuvable.');
  const sx = sexeSelection(sel);
  if (sx === 'mixte') throw new Error('Un groupe de logement ne mélange pas filles et garçons.');
  const sf = sexeFamille(rep, f, eleves);
  if (sx && sf && sx !== sf) throw new Error(`Cette famille accueille des ${LIBELLE_SEXE[sf]}.`);
  const deja = sel.filter(e => rep.logement[e.id] === f.id).length;
  if (placesLibres(rep, f, eleves) + deja < sel.length) throw new Error(`Pas assez de places dans ${f.nom}.`);
  for (const e of sel) rep.logement[e.id] = f.id;
}
export function retirer(rep, ids) { for (const id of ids) delete rep.logement[id]; }

/** Confie des élèves à un adulte (idAdulte null : les retire de tout groupe). */
export function confier(rep, ids, idAdulte) {
  for (const id of ids) { if (idAdulte) rep.adultes[id] = idAdulte; else delete rep.adultes[id]; }
}

/** Groupe de chaque adulte, avec les familles coupées. */
export function groupes(rep, eleves, adultes) {
  return adultes.map(a => {
    const liste = eleves.filter(e => rep.adultes[e.id] === a.id);
    const parFamille = new Map();
    for (const e of liste) { const f = rep.logement[e.id] || ''; parFamille.set(f, (parFamille.get(f) || 0) + 1); }
    const coupees = [...parFamille.keys()].filter(fid => fid && eleves.some(e => rep.logement[e.id] === fid && rep.adultes[e.id] !== a.id));
    return { adulte: a, eleves: liste, coupees };
  });
}
/** Familles coupées entre plusieurs adultes : « Famille 3 : 2 avec X, 1 avec Y ». */
export function famillesCoupees(rep, eleves, adultes) {
  const out = [];
  for (const f of rep.familles) {
    const m = membres(rep, f.id, eleves);
    const par = new Map();
    for (const e of m) { const a = rep.adultes[e.id] || ''; par.set(a, (par.get(a) || 0) + 1); }
    if (par.size > 1) out.push({ f, detail: [...par].map(([aid, n]) => ({ n, adulte: adultes.find(a => a.id === aid) || null })) });
  }
  return out;
}

/**
 * Remplissage automatique : élèves sans adulte répartis entre les adultes, familles entières autant que possible,
 * effectifs équilibrés, le moins de familles coupées. Ne touche pas aux élèves déjà confiés. Renvoie le nombre d'élèves confiés.
 */
export function remplissageAuto(rep, eleves, adultes) {
  if (!adultes.length) return 0;
  const compte = new Map(adultes.map(a => [a.id, eleves.filter(e => rep.adultes[e.id] === a.id).length]));
  const cible = Math.ceil(eleves.length / adultes.length);
  // unités : membres sans adulte de chaque famille (en préférant l'adulte qui a déjà une partie de la famille), puis élèves non logés
  const libres = eleves.filter(e => !rep.adultes[e.id]);
  const unites = [];
  for (const f of rep.familles) { const m = libres.filter(e => rep.logement[e.id] === f.id); if (m.length) unites.push(m); }
  for (const e of libres.filter(e => !rep.logement[e.id] || !famille(rep, rep.logement[e.id]))) unites.push([e]);
  unites.sort((a, b) => b.length - a.length);
  let n = 0;
  const donner = (u, aid) => { for (const e of u) rep.adultes[e.id] = aid; compte.set(aid, compte.get(aid) + u.length); n += u.length; };
  for (const u of unites) {
    const fid = rep.logement[u[0].id];
    // un adulte qui a déjà des élèves de cette famille, sinon le moins chargé ; d'abord sans dépasser la cible, puis avec un élève de marge
    const dejaLa = fid ? adultes.map(a => a.id).filter(aid => eleves.some(e => rep.logement[e.id] === fid && rep.adultes[e.id] === aid)) : [];
    const choisir = max => dejaLa.find(x => compte.get(x) + u.length <= max) || [...compte].filter(([, c]) => c + u.length <= max).sort((a, b) => a[1] - b[1]).map(x => x[0])[0];
    const aid = choisir(cible) || choisir(cible + 1);
    if (aid) { donner(u, aid); continue; }
    // famille trop grande pour les places restantes : coupée en le moins de morceaux possible
    let reste = [...u];
    while (reste.length) {
      const [x, c] = [...compte].sort((a, b) => a[1] - b[1])[0];
      const k = Math.max(1, Math.min(reste.length, cible + 1 - c));
      donner(reste.slice(0, k), x); reste = reste.slice(k);
    }
  }
  return n;
}

/** Entrées de la répartition qui ne correspondent plus à un voyageur (désistement, suppression). */
export function orphelins(rep, eleves, adultes) {
  const ids = new Set(eleves.map(e => e.id)), ida = new Set(adultes.map(a => a.id));
  return {
    logement: Object.keys(rep.logement).filter(id => !ids.has(id)),
    adultes: Object.keys(rep.adultes).filter(id => !ids.has(id) || !ida.has(rep.adultes[id]))
  };
}
export function nettoyer(rep, eleves, adultes) {
  const o = orphelins(rep, eleves, adultes);
  for (const id of o.logement) delete rep.logement[id];
  for (const id of o.adultes) delete rep.adultes[id];
  return o.logement.length + o.adultes.length;
}
