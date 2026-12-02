// Remplissage du tableur passagers Irish Ferries (groupes scolaires Calais-Douvres).
import fs from 'fs';
import ExcelJS from 'exceljs';
import { personnes, VOYAGE, ISO2 } from './donnees.mjs';

const D = new URL('.', import.meta.url).pathname;
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(D + 'modele/irish.xlsx');
const ws = wb.getWorksheet('GroupManifest');

const dateExcel = iso => { const [a, m, j] = iso.split('-').map(Number); return new Date(Date.UTC(a, m - 1, j)); };
const frDate = iso => iso.split('-').reverse().join('/');
const premierPrenom = p => p.split(',')[0].trim();

// En-tête du groupe (cellules fusionnées F:G)
ws.getCell('F5').value = 'IF-EXEMPLE-0000';
ws.getCell('F6').value = 'Collège fictif Jean Exemple';
ws.getCell('F7').value = 'Calais → Douvres / Douvres → Calais';
ws.getCell('F8').value = `${frDate(VOYAGE.depart)} et ${frDate(VOYAGE.retour)}`;
ws.getCell('F9').value = 'AB-123-CD';
const resp = personnes.find(p => p.responsable);
ws.getCell('F10').value = `${resp.nom} ${premierPrenom(resp.prenoms)} — 06 00 00 00 00`;
// Nombres : le bloc P6:Q10 est une seule cellule fusionnée dans le modèle ; on renseigne la colonne TOTAL.
const profs = personnes.filter(p => p.statut === 'prof'), eleves = personnes.filter(p => p.statut === 'élève');
ws.getCell('R6').value = 0;                 // chauffeurs : à compléter
ws.getCell('R7').value = profs.length;      // accompagnateurs
ws.getCell('R8').value = 0;                 // autres adultes
ws.getCell('R9').value = eleves.length;     // enfants

// Une ligne par passager à partir de la ligne 21 : profs (responsable d'abord), puis élèves par ordre alphabétique.
const tri = (a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenoms.localeCompare(b.prenoms, 'fr');
const liste = [...profs.sort((a, b) => (b.responsable ? 1 : 0) - (a.responsable ? 1 : 0)), ...eleves.sort(tri)];
liste.forEach((p, i) => {
  const r = 21 + i;
  const set = (col, v, fmt) => { const c = ws.getCell(`${col}${r}`); c.value = v; if (fmt) c.numFmt = fmt; };
  set('C', premierPrenom(p.prenoms));
  set('D', p.nom);
  set('E', p.sexe);
  set('F', dateExcel(p.naissance), 'dd/mm/yyyy');
  set('G', ISO2[p.nationalite]);
  set('O', p.piece);
  set('P', p.numero, '@');
  set('Q', dateExcel(p.expiration), 'dd/mm/yyyy');
  set('R', ISO2[p.emetteur]);
  if (p.responsable) { set('L', 'prof.responsable@example.org'); set('M', '06 00 00 00 00', '@'); }
});
await wb.xlsx.writeFile(D + 'sortie/IrishFerries-passagers.xlsx');
console.log('lignes passagers :', liste.length);
