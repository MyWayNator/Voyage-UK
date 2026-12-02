// Import de la liste des élèves exportée de Pronote (Nom, Prénom, Né(e) le, Sexe, Classe).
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
  nom: /^NOM$/, prenom: /^PRENOMS?$/, naissance: /^(NEE?LE|NEELE|DATEDENAISSANCE|NAISSANCE)$/, sexe: /^(SEXE|GENRE)$/, classe: /^CLASSES?$/
};
function dateIso(t) {
  const m = String(t).trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (!m) return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
  let a = +m[3]; if (a < 100) a += a > 50 ? 1900 : 2000;
  return `${a}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}
function sexe(t) {
  const k = cle(t);
  if (/^(F|FEMININ|FEMME|FILLE)$/.test(k)) return 'F';
  if (/^(M|G|H|MASCULIN|HOMME|GARCON)$/.test(k)) return 'M';
  return '';
}

/** Texte → { eleves: [{nom, prenom, naissance, sexe, classe}], erreurs: [texte] } */
export function lire(texte) {
  const lignes = texte.split(/\r?\n/).filter(l => l.trim());
  if (!lignes.length) return { eleves: [], erreurs: ['Fichier vide.'] };
  const seps = ['\t', ';', ','];
  const sep = seps.map(s => [s, decouper(lignes[0], s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const entete = decouper(lignes[0], sep).map(h => cle(h));
  const pos = {};
  for (const [k, re] of Object.entries(COLONNES)) pos[k] = entete.findIndex(h => re.test(h));
  const erreurs = [];
  if (pos.nom < 0 || pos.prenom < 0) return { eleves: [], erreurs: ['Colonnes « Nom » et « Prénom » introuvables dans la première ligne.'] };
  const eleves = [];
  lignes.slice(1).forEach((l, i) => {
    const c = decouper(l, sep);
    const e = {
      nom: c[pos.nom] || '', prenom: c[pos.prenom] || '',
      naissance: pos.naissance >= 0 ? dateIso(c[pos.naissance] || '') : '',
      sexe: pos.sexe >= 0 ? sexe(c[pos.sexe] || '') : '',
      classe: pos.classe >= 0 ? (c[pos.classe] || '') : ''
    };
    if (!e.nom && !e.prenom) return;
    if (pos.naissance >= 0 && !e.naissance) erreurs.push(`Ligne ${i + 2} : date de naissance illisible (${c[pos.naissance] || 'vide'}).`);
    eleves.push(e);
  });
  return { eleves, erreurs };
}

export const cleEleve = e => `${cle(e.nom)}|${cle(e.prenom)}|${e.naissance || ''}`;
