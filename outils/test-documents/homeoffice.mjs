// Remplissage du formulaire Home Office (France-UK School Trip Travel Information Form, 12/2023).
// Les champs sont repérés par leur POSITION sur la page (les noms internes du PDF sont trompeurs).
import fs from 'fs';
import { PDFDocument, PDFName } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

// --- modèle : cases de l'en-tête (page 2) repérées par leur coin bas-gauche ---
const ENTETE = {
  ecole: [336, 756], adresse: [21, 678], ville: [21, 633], cp: [408, 633], region: [22, 597], pays: [408, 597],
  arrivee: [201, 558], depart: [493, 558],
  destAdresse: [22, 471], destVille: [21, 435], destCp: [408, 435], destRegion: [22, 399], destPays: [408, 399],
  totalEleves: [122, 216], date: [122, 180], chef: [391, 180]
};
// sections : pages (index 0) et nombre de lignes
const SECTIONS = { A: { pages: [3, 4], lignes: 32 }, B: { pages: [5, 6], lignes: 32 }, C: { pages: [7, 8], lignes: 32 }, D: { pages: [9], lignes: 18 } };

function cases(pdf) {
  // pour chaque champ texte : page, rectangle, champ pdf-lib
  const form = pdf.getForm(), out = [];
  const pageDe = new Map();
  pdf.getPages().forEach((p, i) => { const a = p.node.Annots(); if (a) for (let k = 0; k < a.size(); k++) pageDe.set(a.get(k).toString(), i); });
  for (const f of form.getFields()) {
    for (const w of f.acroField.getWidgets()) {
      const ref = pdf.context.getObjectRef(w.dict);
      const r = w.getRectangle();
      out.push({ champ: f, page: pageDe.get(ref && ref.toString()), x: r.x, y: r.y, w: r.width, h: r.height });
    }
  }
  return out;
}

const frDate = iso => iso.split('-').reverse().join('/');
const prenomsFormulaire = p => p.replace(/\s*,\s*/g, ' ');

export async function remplir(modele, entete, eleves, adultes, { police, taille = 9 } = {}) {
  const pdf = await PDFDocument.load(modele);
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(police, { subset: true });
  const form = pdf.getForm();
  // 1. formulaire « hybride » : on retire la partie XFA, sinon Adobe afficherait l'ancienne version
  form.deleteXFA();
  // 2. on retire la signature de droits étendus d'Adobe, que toute modification invalide
  pdf.catalog.delete(PDFName.of('Perms'));
  const C = cases(pdf);
  // cases d'une seule ligne (sauf les adresses) : texte centré verticalement
  const ecrire = (c, v, t = taille, multi = false) => { const tf = c.champ; if (!multi) tf.disableMultiline(); tf.setText(v); tf.setFontSize(t); };
  // en-tête : case la plus proche du coin attendu sur la page 2
  for (const [cle, [x, y]] of Object.entries(ENTETE)) {
    if (entete[cle] === undefined) continue;
    const c = C.filter(c => c.page === 1).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    ecrire(c, String(entete[cle]), 10, cle === 'adresse' || cle === 'destAdresse');
  }
  // lignes des sections : 5 cases par ligne, de haut en bas puis de gauche à droite
  const lignesSection = s => SECTIONS[s].pages.flatMap(p => {
    const cs = C.filter(c => c.page === p).sort((a, b) => (b.y - a.y) || (a.x - b.x));
    const lignes = [];
    for (let i = 0; i < cs.length; i += 5) lignes.push(cs.slice(i, i + 5).sort((a, b) => a.x - b.x));
    return lignes;
  });
  const remplirSection = (s, personnes) => {
    const L = lignesSection(s);
    if (personnes.length > L.length) throw new Error(`section ${s} : ${personnes.length} personnes pour ${L.length} lignes`);
    personnes.forEach((p, i) => {
      const [nom, prenoms, naiss, nat, num] = L[i];
      ecrire(nom, p.nom); ecrire(prenoms, prenomsFormulaire(p.prenoms)); ecrire(naiss, frDate(p.naissance));
      ecrire(nat, p.libelleNationalite); ecrire(num, p.numero);
    });
  };
  for (const s of ['A', 'B', 'C']) remplirSection(s, eleves[s] || []);
  remplirSection('D', adultes);
  form.updateFieldAppearances(font);
  return pdf.save();
}

export { SECTIONS };
