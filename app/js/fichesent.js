// Lecture du PDF « fiches élèves » de l'ENT : une fiche par page, l'élève (prénom NOM, âge et date de naissance,
// classe) à gauche, ses « Contacts légaux » à droite (Civilité Prénom NOM (Rôle), Tél. mobile, Tél. domicile…).
// Mise en page validée le 13/12/2026 sur le diagnostic anonymisé (outils/fiches-ent). Le PDF est lu sur l'appareil,
// il n'est ni envoyé ni conservé. On garde, pour chaque responsable : civilité, nom, prénom, rôle, lien proposé,
// portables et téléphone du domicile au format international (pas le numéro professionnel), courriel et adresse postale
// (lignes telles qu'imprimées ; ajoutés le 21/12/2026 d'après le diagnostic de trois classes).
import { cle } from './regles.js';

const LIB = new URL('../lib/moteur/', import.meta.url).href;
let pdfjs = null;

const mul = (m1, m2) => [
  m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
  m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
  m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5]];

async function lignesDeLaPage(page) {
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const morceaux = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const t = mul(vp.transform, it.transform);
    const haut = Math.hypot(t[2], t[3]) || it.height || 8;
    morceaux.push({ s: it.str, x0: t[4], x1: t[4] + (it.width || 0), y: t[5], h: haut });
  }
  morceaux.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const lignes = [];
  for (const m of morceaux) {
    const l = lignes.find(l => Math.abs(l.y - m.y) < 0.4 * Math.max(l.h, m.h));
    l ? l.m.push(m) : lignes.push({ y: m.y, h: m.h, m: [m] });
  }
  lignes.sort((a, b) => a.y - b.y);
  for (const l of lignes) {
    l.m.sort((a, b) => a.x0 - b.x0);
    l.segs = [];
    let cur = null;
    for (const m of l.m) {
      if (cur && m.x0 - cur.x1 < 1.5 * l.h) {
        const colle = m.x0 - cur.x1 < 0.15 * l.h && !/\s$/.test(cur.s) && !/^\s/.test(m.s);
        cur.s += (colle ? '' : ' ') + m.s; cur.x1 = Math.max(cur.x1, m.x1);
      } else { cur = { s: m.s, x0: m.x0, x1: m.x1 }; l.segs.push(cur); }
    }
    for (const s of l.segs) s.s = s.s.replace(/\s+/g, ' ').trim();
  }
  return { largeur: vp.width, lignes };
}

/** Numéro → format international lisible (« +33 6 12 34 56 78 », « +44 7700 900123 »), ou null s'il est illisible. */
export function enInternational(num) {
  let d = String(num || '').replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (/^\+330/.test(d)) d = '+33' + d.slice(4);
  if (/^0[1-9]\d{8}$/.test(d)) d = '+33' + d.slice(1);
  if (/^0[1-9]\d{9}$/.test(d)) d = '+44' + d.slice(1);   // numéro britannique écrit à l'anglaise (07700 900123)
  if (/^\+33[1-9]\d{8}$/.test(d)) return d.replace(/^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, '+33 $1 $2 $3 $4 $5');
  if (/^\+440?7\d{9}$/.test(d) || /^\+44\d{9,10}$/.test(d)) return d.replace(/^\+440?/, '+44').replace(/^\+44(\d{4})(\d+)$/, '+44 $1 $2');
  return null;
}
/** Lien « tel: » sans espaces. */
export const lienTel = n => 'tel:' + String(n).replace(/[^\d+]/g, '');

const CIVILITE = /^(M\.|Mr\.?|Mme|Mlle|Monsieur|Madame|Mademoiselle)\s+/;
const DATE = /(\d{1,2})\/(\d{1,2})\/(\d{4})/;
const ETIQUETTES = [
  [/^t[ée]l\.?\s*(mobile|portable)/i, 'mobile'], [/^t[ée]l\.?\s*(domicile|fixe)/i, 'domicile'],
  [/^t[ée]l\.?\s*(professionnel|travail|bureau)/i, 'pro'], [/^(e-?mail|courriel)/i, 'email'], [/^adresse/i, 'adresse']];

function separerNom(txt) { // les mots en capitales forment le nom, les autres le prénom
  const mots = txt.split(/\s+/).filter(Boolean);
  const maj = w => /\p{Lu}/u.test(w) && w === w.toUpperCase();
  return { nom: mots.filter(maj).join(' '), prenom: mots.filter(w => !maj(w)).join(' ') };
}
/** Lien proposé avec l'élève : le rôle écrit prime ; « Responsable légal » → d'après la civilité (M. → père, Mme → mère). */
export function lienPropose(c) {
  const r = cle(c.role || '');
  if (/BEAU|BELLE|GRAND|ONCLE|TANTE|FRERE|SOEUR/.test(r)) return 'autre';
  if (/MERE/.test(r)) return 'mere';
  if (/PERE/.test(r)) return 'pere';
  if (/TUTEUR|TUTRICE/.test(r)) return 'tuteur';
  if (/RESPONSABLE|LEGAL/.test(r)) return /^m(me|lle|adame|ademoiselle)/i.test(c.civilite) ? 'mere' : /^m/i.test(c.civilite) ? 'pere' : 'tuteur';
  return 'autre';
}
export const LIBELLE_LIEN = { mere: 'Mère', pere: 'Père', tuteur: 'Responsable', autre: 'Autre contact' };

const valeur = (c, champ, t) => {
  t = t.replace(/\s+/g, ' ').trim();
  if (!t) return;
  if (champ === 'email') { const m = t.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/); if (m && !c.email) c.email = m[0].toLowerCase(); }
  else if (champ === 'adresse') c.adresse.push(t);
};
function extraireFiche({ largeur, lignes: brutes }, page) {
  const mi = 0.45 * largeur, seuilValeur = mi + 0.12 * largeur;
  const lignes = brutes.map(l => ({ g: l.segs.filter(s => s.x0 < mi), d: l.segs.filter(s => s.x0 >= mi) }));
  const f = { page, nom: '', prenom: '', naissance: '', classe: '', contacts: [], anomalies: [] };
  const gauche = lignes.flatMap(l => l.g);
  const tete = gauche.find(s => s.x0 > 60 && /\p{L}/u.test(s.s) && !/^\d/.test(s.s));
  if (tete) Object.assign(f, separerNom(tete.s.replace(CIVILITE, '')));
  if (!f.prenom && f.nom.includes(' ')) { const [pr, ...reste] = f.nom.split(' '); f.prenom = pr; f.nom = reste.join(' '); } // tout en capitales : « PRÉNOM NOM »
  const dn = gauche.find(s => DATE.test(s.s) && /ans|n[ée]/i.test(s.s)) || gauche.find(s => DATE.test(s.s) && !/[ée]dit/i.test(s.s));
  if (dn) { const [, j, m, a] = dn.s.match(DATE); f.naissance = `${a}-${m.padStart(2, '0')}-${j.padStart(2, '0')}`; }
  for (const l of lignes) {
    const i = l.g.findIndex(s => /^classe\b/i.test(s.s));
    if (i >= 0) f.classe = (l.g[i + 1] ? l.g[i + 1].s : l.g[i].s.replace(/^classe\s*:?\s*/i, '')).trim();
  }
  let cur = null, champ = null;
  for (const l of lignes) for (const s of l.d) {
    const role = s.s.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    if (role && s.x0 < seuilValeur) {
      const civilite = (role[1].match(CIVILITE) || [, ''])[1];
      cur = { civilite, ...separerNom(role[1].replace(CIVILITE, '')), role: role[2].trim(), mobile: [], domicile: [], email: '', adresse: [] };
      cur.lien = lienPropose(cur);
      f.contacts.push(cur); champ = null; continue;
    }
    if ((/^contacts?\b/i.test(s.s) && s.x0 < seuilValeur) || /^page\s+\d+\s+sur\s+\d+/i.test(s.s) || /^[ée]dit[ée]/i.test(s.s)) { champ = null; continue; }
    const et = s.x0 < seuilValeur && ETIQUETTES.find(([re]) => re.test(s.s));
    if (et) {
      champ = et[1];
      // « Email : x@y » dans le même morceau que l'intitulé (pas vu dans les fiches, accepté)
      const reste = s.s.replace(et[0], '').replace(/^[^:]*:\s*/, '').trim();
      if (reste && cur) valeur(cur, champ, reste);
      continue;
    }
    if (cur && (champ === 'email' || champ === 'adresse') && s.x0 >= seuilValeur - 5) { valeur(cur, champ, s.s); continue; }
    if (cur && (champ === 'mobile' || champ === 'domicile') && s.x0 >= seuilValeur - 5) {
      const n = enInternational(s.s);
      if (n) { if (!cur[champ].includes(n)) cur[champ].push(n); } else f.anomalies.push('numéro illisible');
    }
  }
  if (!f.nom) f.anomalies.push('élève non trouvé');
  if (!f.naissance) f.anomalies.push('date de naissance non trouvée');
  if (!f.contacts.length) f.anomalies.push('aucun contact');
  return f;
}

/** Lit un PDF de fiches ; renvoie une fiche par page qui contient du texte. */
export async function lire(fichier, etat = () => {}) {
  if (!pdfjs) { pdfjs = await import(LIB + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = LIB + 'pdf.worker.min.mjs'; }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()), isEvalSupported: false }).promise;
  const fiches = [];
  for (let n = 1; n <= doc.numPages; n++) {
    etat(`${fichier.name} : page ${n} sur ${doc.numPages}…`);
    const pg = await lignesDeLaPage(await doc.getPage(n));
    if (pg.lignes.length) fiches.push({ fichier: fichier.name, ...extraireFiche(pg, n) });
  }
  await doc.destroy();
  return fiches;
}
