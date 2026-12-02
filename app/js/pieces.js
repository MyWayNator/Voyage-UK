// Plusieurs pièces d'une même sorte (pièce d'identité, AST, pièce du parent) : toutes sont gardées,
// une seule est « retenue » (p.identite, p.ast, p.parent) ; les autres vont dans p.autres[type].
// Seule la pièce retenue compte pour les contrôles et les documents officiels. Rien n'est effacé.
import { cle, validiteVoyageur, validiteParent } from './regles.js';

export const SORTES = { identite: 'pièce d\'identité', ast: 'AST', parent: 'pièce du parent', ceam: 'CEAM' };
const num = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
const maintenant = () => new Date().toISOString();

export const autres = (p, type) => ((p.autres || {})[type] || []);
/** Pièces non invalidées, retenue comprise. */
export const utilisables = (p, type) => [p[type], ...autres(p, type)].filter(x => x && !x.invalide);

/** Même pièce photographiée deux fois : même numéro (sans objet pour une AST). */
export function memePiece(type, a, b) {
  if (type === 'ast' || type === 'ceam' || !a || !b) return false;
  return !!num(a.numero) && num(a.numero) === num(b.numero);
}

/** Laquelle retenir entre l'actuelle (a) et la nouvelle (b) : { choix: 'a'|'b', raison }. */
export function recommander(type, a, b, p, v) {
  const plusRecente = (x, y) => String(x.valideLe || '') >= String(y.valideLe || '');
  if (type === 'identite') {
    const va = validiteVoyageur(a.expiration, v).etat !== 'rouge', vb = validiteVoyageur(b.expiration, v).etat !== 'rouge';
    if (va !== vb) return { choix: va ? 'a' : 'b', raison: 'seule pièce valable pendant tout le voyage' };
    if ((a.piece === 'P') !== (b.piece === 'P')) return { choix: a.piece === 'P' ? 'a' : 'b', raison: 'passeport prioritaire (document le moins discuté à la frontière)' };
    if (a.expiration !== b.expiration) return { choix: (a.expiration || '') > (b.expiration || '') ? 'a' : 'b', raison: 'expire le plus tard' };
    return { choix: 'b', raison: 'la plus récente' };
  }
  if (type === 'ceam') {
    const va = (a.expiration || '') >= v.retour, vb = (b.expiration || '') >= v.retour;
    if (va !== vb) return { choix: va ? 'a' : 'b', raison: 'seule carte valable jusqu\'au retour' };
    if (a.expiration !== b.expiration) return { choix: (a.expiration || '') > (b.expiration || '') ? 'a' : 'b', raison: 'expire le plus tard' };
    return { choix: 'b', raison: 'la plus récente' };
  }
  if (type === 'ast') {
    const ok = x => x.signee && x.finValidite && x.finValidite >= v.retour;
    if (ok(a) !== ok(b)) return { choix: ok(a) ? 'a' : 'b', raison: 'seule AST signée et valable jusqu\'au retour' };
    return { choix: 'b', raison: 'AST la plus récente' };
  }
  // pièce du parent : celle du signataire de l'AST retenue, puis la valable, puis la plus récente
  const sig = p.ast && p.ast.signataireNom;
  if (sig) {
    const ma = cle(a.nom) === cle(sig), mb = cle(b.nom) === cle(sig);
    if (ma !== mb) return { choix: ma ? 'a' : 'b', raison: `pièce du signataire de l'AST (${sig})` };
  }
  const va = validiteParent(a, v).etat !== 'rouge', vb = validiteParent(b, v).etat !== 'rouge';
  if (va !== vb) return { choix: va ? 'a' : 'b', raison: 'seule pièce acceptable pour l\'AST' };
  return { choix: plusRecente(b, a) ? 'b' : 'a', raison: 'la plus récente' };
}

function ranger(p, type, piece) {
  p.autres = p.autres || {};
  p.autres[type] = p.autres[type] || [];
  p.autres[type].push(piece);
}
function marquer(p, type) { if (type === 'identite') p.pieceModifieeLe = maintenant(); }

/** Ajoute une pièce validée. garderNouvelle : true = elle devient la retenue, false = elle va dans les autres. */
export function ajouter(p, type, nouvelle, garderNouvelle = true) {
  const piece = { ...nouvelle, uid: nouvelle.uid || uid(), recuLe: nouvelle.recuLe || maintenant() };
  if (!p[type]) { p[type] = piece; marquer(p, type); return; }
  if (garderNouvelle) { ranger(p, type, p[type]); p[type] = piece; marquer(p, type); }
  else ranger(p, type, piece);
}
/** Correction volontaire de la pièce retenue (formulaire « Corriger ») : les nouvelles valeurs remplacent les anciennes. */
export function corriger(p, type, valeurs) {
  p[type] = { ...p[type], ...valeurs, uid: p[type].uid || uid(), recuLe: p[type].recuLe || maintenant() };
  marquer(p, type);
}
/** Même pièce reçue une seconde fois : on ne fait que compléter les champs vides ; renvoie les champs qui diffèrent. */
export function completer(piece, nouvelle) {
  const differents = [];
  for (const [k, v] of Object.entries(nouvelle)) {
    if (['etats', 'lecture', 'validePar', 'valideLe', 'uid', 'recuLe'].includes(k) || v === '' || v === null || v === undefined) continue;
    if (piece[k] === undefined || piece[k] === '' || piece[k] === null) piece[k] = v;
    else if (String(piece[k]) !== String(v)) differents.push(k);
  }
  return differents;
}
/** Une autre pièce reçue devient la retenue. */
export function retenir(p, type, id) {
  const l = autres(p, type), i = l.findIndex(x => x.uid === id);
  if (i < 0) return false;
  const [x] = l.splice(i, 1);
  if (p[type]) l.push(p[type]);
  p[type] = x;
  marquer(p, type);
  return true;
}
/** Pièce perdue, volée ou erronée : elle reste dans le dossier mais ne peut plus être retenue. */
export function invalider(p, type, id, motif, par) {
  const marque = x => { x.invalide = { motif, le: maintenant(), par }; };
  if (p[type] && p[type].uid === id) { marque(p[type]); ranger(p, type, p[type]); p[type] = null; marquer(p, type); return true; }
  const x = autres(p, type).find(y => y.uid === id);
  if (!x) return false;
  marque(x); return true;
}
/** Après un changement d'AST : si une seule autre pièce de parent correspond au signataire, elle est retenue. */
export function ajusterParent(p) {
  const sig = p.ast && p.ast.signataireNom;
  if (!sig || (p.parent && cle(p.parent.nom) === cle(sig))) return null;
  const c = autres(p, 'parent').filter(x => !x.invalide && cle(x.nom) === cle(sig));
  if (c.length !== 1) return null;
  retenir(p, 'parent', c[0].uid);
  return c[0];
}
