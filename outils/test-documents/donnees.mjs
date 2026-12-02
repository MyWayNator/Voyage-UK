// Jeu de données FICTIF : 58 élèves + 5 profs. Aucun nom réel.
const NOMS = ["MARTIN", "LE GALL-PÉRÈS", "N'DIAYE", "BOURDÉ-LAVAL", "FERRAND", "DUPONT", "LEFÈVRE", "MOREAU", "GIRARD", "ROUSSEAU",
  "FOURNIER", "MERCIER", "BLANC", "GUÉRIN", "BOYER", "GARNIER", "CHEVALIER", "FRANÇOIS", "LEGRAND", "GAUTHIER",
  "PERRIN", "ROBIN", "CLÉMENT", "MOREL", "NICOLAS", "HENRY", "ROUSSEL", "MATHIEU", "MASSON", "MARCHAND",
  "DUVAL", "DENIS", "LEMAIRE", "DUMONT", "FONTAINE", "BRUNET", "SCHMITT", "COLIN", "VIDAL", "CARON",
  "PICARD", "ROGER", "GAILLARD", "HUET", "D'ALMEIDA", "RENAUD", "ARNAUD", "MEYER", "BARBIER", "LEROY-CÔTÉ",
  "AUBERT", "DA SILVA", "BENAÏSSA", "EL AMRANI", "VERMEULEN", "HOARAU", "TESSIER", "JOLY"];
const FILLES = ["Zoé, Anaïs", "Léa", "Chloé, Inès", "Héloïse, Maëlle", "Manon", "Inès, Clémence", "Lina", "Éloïse", "Jade, Océane", "Camille",
  "Noémie, Gaëlle", "Anaëlle", "Maëlys", "Rose", "Juliette, Hélène", "Marie-Hélène, Ophélie, Anaïs", "Lou", "Agathe", "Mélissa", "Sarah, Aïcha",
  "Clara", "Louise, Bérénice", "Romane", "Ambre", "Yasmine", "Nora", "Elsa", "Margaux, Léonie", "Célia"];
const GARCONS = ["Noël, Jérôme", "Lucas", "Hugo, Théo", "Gabriel", "Raphaël", "Mathéo", "Noah", "Jules, André", "Léo", "Adam",
  "Éthan", "Timothée", "Baptiste, Frédéric", "Gaëtan", "Mehdi", "Yanis", "Clément", "Arthur", "Loïc", "Maël",
  "Rayan", "Valentin, Rémi", "Paul", "Nathan", "Sacha", "Aurélien", "Hamza", "Benoît", "Enzo"];

// Types de pièces des élèves : 30 CNI nouvelles, 14 CNI anciennes, 11 passeports FR, 1 CNI belge, 2 passeports hors UE
const types = [...Array(30).fill('TD1'), ...Array(14).fill('FRCNI'), ...Array(11).fill('PASS_FR'), 'CNI_BE', 'PASS_DZ', 'PASS_MA'];
const ALNUM = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
let graine = 7;
const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
const choix = s => s[Math.floor(alea() * s.length)];
const num9 = () => Array.from({ length: 9 }, () => choix(ALNUM)).join('');
const pad = n => String(n).padStart(2, '0');
const iso = (a, m, j) => `${a}-${pad(m)}-${pad(j)}`;

export const VOYAGE = { depart: '2027-03-21', retour: '2027-03-27' };

export const personnes = [];
types.forEach((t, i) => {
  const fille = i % 2 === 0;
  const naiss = iso(2012 + (i % 3 === 0 ? 1 : 0), 1 + (i * 5) % 12, 1 + (i * 7) % 28);
  const p = {
    statut: 'élève', nom: NOMS[i], prenoms: fille ? FILLES[Math.floor(i / 2) % FILLES.length] : GARCONS[Math.floor(i / 2) % GARCONS.length],
    sexe: fille ? 'F' : 'M', naissance: naiss, classe: ['4e A', '4e B', '3e A', '3e B'][i % 4]
  };
  if (t === 'TD1') Object.assign(p, { piece: 'I', numero: num9(), nationalite: 'FRA', emetteur: 'FRA', expiration: iso(2030 + (i % 5), 1 + i % 12, 10) });
  if (t === 'FRCNI') Object.assign(p, { piece: 'I', numero: `${17 + (i % 4)}${pad(1 + i % 12)}75${String(100000 + i * 137).slice(-6)}`.slice(0, 12), nationalite: 'FRA', emetteur: 'FRA', expiration: iso(2027 + (i % 4), 1 + i % 12, 15) });
  if (t === 'PASS_FR') Object.assign(p, { piece: 'P', numero: `${20 + (i % 6)}${choix('ABCDEFGH')}${choix('ABCDEFGH')}${String(10000 + i * 911).slice(-5)}`, nationalite: 'FRA', emetteur: 'FRA', expiration: iso(2029 + (i % 4), 1 + i % 12, 20) });
  if (t === 'CNI_BE') Object.assign(p, { piece: 'I', numero: 'BE' + String(5900000 + i * 1371), nationalite: 'BEL', emetteur: 'BEL', expiration: iso(2031, 6, 1) });
  if (t === 'PASS_DZ') Object.assign(p, { piece: 'P', numero: '18' + String(3400000 + i * 77), nationalite: 'DZA', emetteur: 'DZA', expiration: iso(2032, 2, 14) });
  if (t === 'PASS_MA') Object.assign(p, { piece: 'P', numero: 'TK' + String(780000 + i * 31), nationalite: 'MAR', emetteur: 'MAR', expiration: iso(2030, 9, 9) });
  // corrige l'expiration des anciennes CNI qui tomberaient avant le retour
  if (p.expiration < VOYAGE.retour) p.expiration = iso(2028, 1 + i % 12, 15);
  personnes.push(p);
});
const PROFS = [
  ['EXEMPLE', 'Jean-Marc', 'M', '1974-05-12'], ['FICTIF', 'Thomas, Éric', 'M', '1981-11-03'],
  ['MODÈLE', 'Hélène', 'F', '1978-02-27'], ['ESSAI-DUBOIS', 'Sophie, Anne', 'F', '1986-09-19'], ['TESTARD', 'Céline', 'F', '1990-12-08']];
PROFS.forEach(([nom, prenoms, sexe, naissance], k) => personnes.push({
  statut: 'prof', nom, prenoms, sexe, naissance, piece: 'P', numero: `${21 + k}CD${String(40000 + k * 1234).slice(-5)}`,
  nationalite: 'FRA', emetteur: 'FRA', expiration: iso(2031 + k % 3, 3 + k, 1), responsable: k === 0
}));

// Codes et libellés
export const ISO2 = { FRA: 'FR', BEL: 'BE', DZA: 'DZ', MAR: 'MA' };
export const NATIONALITE_FR = { FRA: 'FRANÇAISE', BEL: 'BELGE', DZA: 'ALGÉRIENNE', MAR: 'MAROCAINE' };
export const UE = new Set(['FRA', 'BEL']);
