// Import des classes exportées de Pronote (Nom, Prénom, Né(e) le, Classe ; les autres colonnes sont ignorées).
// Ces listes forment l'annuaire : elles servent à retrouver la classe d'un élève, pas à définir les voyageurs.
// Accepte un fichier CSV ou texte (séparateur ; , ou tabulation, UTF-8 ou Windows-1252), ou un copier-coller.
import { cle } from './regles.js';

export function decoder(octets) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(octets).replace(/^﻿/, ''); }
  catch { return new TextDecoder('windows-1252').decode(octets); }
}

function decouper(ligne, sep) {
  const out = []; let cur = '', guill = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (guill) { if (c === '"' && ligne[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') guill = false; else cur += c; }
    else if (c === '"') guill = true;
    else if (c === sep) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map(s => s.trim());
}
const COLONNES = {
  nom: /^NOM$/, prenom: /^PRENOMS?$/, naissance: /^(NEE?LE|NEELE|DATEDENAISSANCE|NAISSANCE)$/, classe: /^CLASSES?$/
};
function dateIso(t) {
  const m = String(t).trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (!m) return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
  let a = +m[3]; if (a < 100) a += a > 50 ? 1900 : 2000;
  return `${a}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}
/** Texte → { eleves: [{nom, prenom, naissance, classe}], erreurs: [texte] } */
export function lire(texte) {
  const lignes = texte.split(/\r?\n/).filter(l => l.trim());
  if (!lignes.length) return { eleves: [], erreurs: ['Fichier vide.'] };
  const seps = ['\t', ';', ','];
  const sep = seps.map(s => [s, decouper(lignes[0], s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const entete = decouper(lignes[0], sep).map(h => cle(h));
  const pos = {};
  for (const [k, re] of Object.entries(COLONNES)) pos[k] = entete.findIndex(h => re.test(h));
  const erreurs = [];
  if (pos.nom < 0 || pos.prenom < 0 || pos.naissance < 0 || pos.classe < 0) return { eleves: [], erreurs: ['Colonnes « Nom », « Prénom », « Né(e) le » et « Classe » attendues dans la première ligne.'] };
  const eleves = [];
  lignes.slice(1).forEach((l, i) => {
    const c = decouper(l, sep);
    const e = {
      nom: c[pos.nom] || '', prenom: c[pos.prenom] || '',
      naissance: pos.naissance >= 0 ? dateIso(c[pos.naissance] || '') : '',
      classe: pos.classe >= 0 ? (c[pos.classe] || '') : ''
    };
    if (!e.nom && !e.prenom) return;
    if (pos.naissance >= 0 && !e.naissance) erreurs.push(`Ligne ${i + 2} : date de naissance illisible (${c[pos.naissance] || 'vide'}).`);
    eleves.push(e);
  });
  return { eleves, erreurs };
}

export const cleEleve = e => `${cle(e.nom)}|${cle(e.prenom)}|${e.naissance || ''}`;

// ---------- rapprochement pièce ↔ annuaire (orthographes de Pronote parfois différentes) ----------
function distance(a, b) {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length][b.length];
}
/** Deux noms « proches » : égaux sans accents ni tirets, l'un contenu dans l'autre (nom composé), ou à 2 lettres près. */
export function proche(a, b) {
  const x = cle(a), y = cle(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x))) return true;
  return distance(x, y) <= Math.max(1, Math.floor(Math.min(x.length, y.length) / 6));
}
/** Élèves de l'annuaire qui peuvent correspondre à une pièce : même date de naissance et nom ou premier prénom proche. */
export function candidats(annuaire, nom, prenoms, naissance) {
  const premier = String(prenoms || '').split(/[,\s]+/).filter(Boolean)[0] || '';
  return annuaire.eleves.filter(e => e.naissance === naissance && (proche(e.nom, nom) || proche(e.prenom, premier)));
}
