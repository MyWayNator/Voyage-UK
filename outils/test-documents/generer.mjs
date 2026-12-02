import fs from 'fs';
import { personnes, VOYAGE, ISO2, NATIONALITE_FR, UE } from './donnees.mjs';
import { remplir, SECTIONS } from './homeoffice.mjs';

const D = new URL('.', import.meta.url).pathname;
const modele = fs.readFileSync(D + 'modele/homeoffice.pdf');
const police = fs.readFileSync('/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf');
const frDate = iso => iso.split('-').reverse().join('/');

const eleves = personnes.filter(p => p.statut === 'élève').map(p => ({ ...p, libelleNationalite: NATIONALITE_FR[p.nationalite] }));
const profs = personnes.filter(p => p.statut === 'prof').map(p => ({ ...p, libelleNationalite: NATIONALITE_FR[p.nationalite] }));
// répartition par section : A passeport UE, B carte d'identité UE, C passeport hors UE ; tri alphabétique
const tri = (a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenoms.localeCompare(b.prenoms, 'fr');
const parSection = {
  A: eleves.filter(p => p.piece === 'P' && UE.has(p.nationalite)).sort(tri),
  B: eleves.filter(p => p.piece === 'I').sort(tri),
  C: eleves.filter(p => p.piece === 'P' && !UE.has(p.nationalite)).sort(tri)
};
// découpage en plusieurs formulaires si une section dépasse sa capacité
const formulaires = [];
for (let k = 0; ; k++) {
  const f = {};
  let vide = true;
  for (const s of ['A', 'B', 'C']) { f[s] = parSection[s].slice(k * SECTIONS[s].lignes, (k + 1) * SECTIONS[s].lignes); if (f[s].length) vide = false; }
  if (vide) break;
  formulaires.push(f);
}
const entete = n => ({
  ecole: 'COLLÈGE FICTIF JEAN EXEMPLE', adresse: '1 rue de l\'Exemple', ville: 'Exempleville', cp: '00000', region: 'Département fictif', pays: 'FRANCE',
  arrivee: frDate(VOYAGE.depart), depart: frDate(VOYAGE.retour),
  destAdresse: 'Familles d\'accueil — c/o Example Travel Agency, 10 High Street', destVille: 'Exampletown', destCp: 'EX1 0XX', destRegion: 'Kent', destPays: 'UNITED KINGDOM',
  totalEleves: String(n), chef: 'M. ou Mme EXEMPLE (fictif)'
});
for (const [i, f] of formulaires.entries()) {
  const n = f.A.length + f.B.length + f.C.length;
  // les accompagnateurs figurent sur le premier formulaire
  const octets = await remplir(modele, entete(n), f, i === 0 ? profs : [], { police });
  fs.writeFileSync(`${D}sortie/HomeOffice-formulaire-${i + 1}-sur-${formulaires.length}.pdf`, octets);
  console.log(`formulaire ${i + 1} : A=${f.A.length} B=${f.B.length} C=${f.C.length} élèves (${n}), adultes=${i === 0 ? profs.length : 0}`);
}
fs.writeFileSync(D + 'sortie/donnees.json', JSON.stringify({ parSection: Object.fromEntries(Object.entries(parSection).map(([k, v]) => [k, v.length])), personnes }, null, 1));
