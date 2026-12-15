// Mode démonstration : un voyage complet sur des données ENTIÈREMENT FICTIVES, dans le navigateur.
// Rien ne part sur le réseau ; recharger la page remet tout à zéro.
import { Base } from './base.js';
import * as C from './coffre.js';
import { relaisDemo } from './relaislocal.js';
import * as Pi from './pieces.js';

const NOMS = ['MARTIN', 'LE GALL-PÉRÈS', "N'DIAYE", 'BOURDÉ-LAVAL', 'FERRAND', 'DUPONT', 'LEFÈVRE', 'MOREAU', 'GIRARD', 'ROUSSEAU',
  'FOURNIER', 'MERCIER', 'BLANC', 'GUÉRIN', 'BOYER', 'GARNIER', 'CHEVALIER', 'FRANÇOIS', 'LEGRAND', 'GAUTHIER',
  'PERRIN', 'ROBIN', 'CLÉMENT', 'MOREL', 'NICOLAS', 'HENRY', 'ROUSSEL', 'MATHIEU', 'MASSON', 'MARCHAND',
  'DUVAL', 'DENIS', 'LEMAIRE', 'DUMONT', 'FONTAINE', 'BRUNET', 'SCHMITT', 'COLIN', 'VIDAL', 'CARON',
  'PICARD', 'ROGER', 'GAILLARD', 'HUET', "D'ALMEIDA", 'RENAUD', 'ARNAUD', 'MEYER', 'BARBIER', 'LEROY-CÔTÉ',
  'AUBERT', 'DA SILVA', 'BENAÏSSA', 'EL AMRANI', 'VERMEULEN', 'HOARAU', 'TESSIER', 'JOLY', 'LACROIX', 'PRÉVOST',
  'CARPENTIER', 'BOUCHER', 'ROY', 'LECLERC', 'PAYET', 'BRETON', 'GUILLOT', 'HUBERT', 'BERTIN', 'COLLET', 'LEBLANC', 'MAILLARD'];
const FILLES = ['Zoé, Anaïs', 'Léa', 'Chloé, Inès', 'Héloïse, Maëlle', 'Manon', 'Inès, Clémence', 'Lina', 'Éloïse', 'Jade, Océane', 'Camille',
  'Noémie, Gaëlle', 'Anaëlle', 'Maëlys', 'Rose', 'Juliette, Hélène', 'Marie-Hélène, Ophélie', 'Lou', 'Agathe', 'Mélissa', 'Sarah, Aïcha'];
const GARCONS = ['Noël, Jérôme', 'Lucas', 'Hugo, Théo', 'Gabriel', 'Raphaël', 'Mathéo', 'Noah', 'Jules, André', 'Léo', 'Adam',
  'Éthan', 'Timothée', 'Baptiste, Frédéric', 'Gaëtan', 'Mehdi', 'Yanis', 'Clément', 'Arthur', 'Loïc', 'Maël'];
const PRENOMS_PARENTS = { F: ['Claire', 'Sophie', 'Nadia', 'Isabelle', 'Aurélie', 'Céline', 'Fatou', 'Hélène'], M: ['Thomas', 'Karim', 'Julien', 'Nicolas', 'Laurent', 'Mamadou', 'Pierre', 'Éric'] };
const AUTRES_NOMS = ['DURAND', 'PETIT', 'BERNARD', 'SIMON', 'LAURENT', 'MICHEL', 'GARCIA', 'DAVID'];
const CLASSES = ['4e A', '4e B', '3e A'];

let graine = 11;
const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
const choix = s => s[Math.floor(alea() * s.length)];
const pad = n => String(n).padStart(2, '0');
const iso = (a, m, j) => `${a}-${pad(m)}-${pad(j)}`;
const ALNUM = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
const num = n => Array.from({ length: n }, () => choix(ALNUM)).join('');
const sansAccentMaj = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const ilYa = j => new Date(Date.now() - j * 864e5).toISOString();
const PROFS_DEMO = [['demo', 'DÉMO', 'Camille', 'admin'], ['mexemple', 'EXEMPLE', 'Marie', 'admin'], ['tfictif', 'FICTIF', 'Thomas', 'prof'], ['hmodele', 'MODÈLE', 'Hélène', 'prof']];

function signe(par, jours) { return { validePar: par, valideLe: ilYa(jours), recuLe: ilYa(jours), uid: crypto.randomUUID() }; }
function piece(o, par, jours) {
  const champs = ['nom', 'prenoms', 'sexe', 'naissance', 'nationalite', 'emetteur', 'numero', 'expiration'];
  return { format: o.format, piece: o.format === 'TD3' ? 'P' : 'I', nom: o.nom, prenoms: o.prenoms, sexe: o.sexe, naissance: o.naissance,
    nationalite: o.nat || 'FRA', emetteur: o.nat || 'FRA', numero: o.numero, expiration: o.expiration, ...(o.delivrance ? { delivrance: o.delivrance } : {}), ...(o.nomUsage ? { nomUsage: o.nomUsage } : {}),
    etats: Object.fromEntries(champs.map(k => [k, 'vert'])), lecture: Object.fromEntries(champs.map(k => [k, 'vert'])), ...signe(par, jours) };
}

/** Construit le voyage fictif : annuaire de 3 classes, ~50 inscrits avec des situations variées, 4 adultes. */
function jeu(v) {
  const annuaire = { eleves: [] }, personnes = [];
  const profs = PROFS_DEMO.map(x => x[0]);
  let n = 0;
  for (const classe of CLASSES) for (let k = 0; k < 24; k++, n++) {
    const fille = n % 2 === 0, nom = NOMS[n % NOMS.length];
    const prenoms = fille ? FILLES[(n >> 1) % FILLES.length] : GARCONS[(n >> 1) % GARCONS.length];
    const naissance = iso(classe.startsWith('3') ? 2011 : 2012, 1 + (n * 5) % 12, 1 + (n * 7) % 28);
    // l'orthographe de la liste de classe diffère parfois de la pièce (accents, tirets)
    const e = { id: crypto.randomUUID(), nom: n % 3 ? nom : sansAccentMaj(nom).replace(/-/g, ' '), prenom: n % 4 ? prenoms.split(', ')[0] : sansAccentMaj(prenoms.split(', ')[0]), naissance, classe, inscrit: false, dossier: null };
    annuaire.eleves.push(e);
    if (k >= 17) continue;          // 7 élèves par classe ne partent pas
    const s = personnes.length;       // scénario
    const par = profs[s % profs.length], jours = 2 + (s * 3) % 40;
    const p = { id: crypto.randomUUID(), statut: 'eleve', nom: e.nom, prenom: e.prenom, naissance, sexe: fille ? 'F' : 'M', classe, annuaireId: e.id, historique: [] };
    e.inscrit = true; e.dossier = p.id;
    personnes.push(p);
    if (s >= 46 && s <= 48) { p.provisoire = true; continue; }   // inscrits sans aucun document
    const td = s % 5 === 1 ? 'TD3' : s % 5 === 2 ? 'FRCNI' : 'TD1';
    const exp = td === 'FRCNI' ? iso(2028, 1 + s % 12, 15) : iso(2029 + s % 5, 1 + s % 12, 10);
    const numero = td === 'TD3' ? `${20 + s % 6}${choix('ABCDEFGH')}${choix('ABCDEFGH')}${String(10000 + s * 911).slice(-5)}` : td === 'FRCNI' ? `${18 + s % 4}${pad(1 + s % 12)}22${String(100000 + s * 137).slice(-6)}` : num(9);
    // délivrance : 10 ans avant l'expiration (15 pour l'ancienne CNI), le lendemain ; non saisie pour quelques élèves
    const delivEleve = s % 9 === 4 ? '' : iso(+exp.slice(0, 4) - (td === 'FRCNI' ? 15 : 10), +exp.slice(5, 7), +exp.slice(8) + 1);
    Pi.ajouter(p, 'identite', piece({ format: td, nom, prenoms, sexe: p.sexe, naissance, numero, expiration: exp, ...(delivEleve ? { delivrance: delivEleve } : {}) }, par, jours));
    p.nom = nom; p.prenom = prenoms.split(', ')[0];
    const autreNom = [30, 31, 32, 33, 34, 35].includes(s);
    const sexeParent = s % 3 ? 'F' : 'M';
    const parent = { nom: autreNom ? AUTRES_NOMS[s % AUTRES_NOMS.length] : nom, prenoms: choix(PRENOMS_PARENTS[sexeParent]), sexe: sexeParent, naissance: iso(1975 + s % 12, 1 + s % 12, 1 + s % 27) };
    // nom d'usage : maman née sous un autre nom, qui porte celui de l'enfant (livret non exigé)
    if (s === 34) parent.nomUsage = `ép. ${nom}`;                      // imprimé sur sa pièce
    const nomAst = s === 35 ? nom : parent.nom;                          // écrit dans la case « Nom » de l'AST, absent de sa pièce
    if (![36, 37, 38].includes(s)) {   // AST manquante pour 36 à 38
      const fin = [39, 40].includes(s) ? iso(2027, 2, 28) : iso(2027, 6, 30);
      Pi.ajouter(p, 'ast', { enfantNom: nom, enfantPrenoms: prenoms, signataireNom: nomAst, ...(s === 34 ? { signataireNomUsage: nom } : {}), signatairePrenoms: parent.prenoms, qualite: sexeParent === 'F' ? 'mère' : 'père',
        telephone: `06 ${pad(10 + s)} ${pad(20 + s % 70)} ${pad(30 + s % 60)} ${pad(40 + s % 50)}`, courriel: `parent${s}@example.org`, finValidite: fin, dateSignature: iso(2026, 11, 5), signee: true, ...signe(par, jours) });
      const expParent = s === 44 ? iso(2024, 9, 1) : iso(2030 + s % 4, 3, 3);
      // délivrée 10 ans avant, la veille de l'expiration ; partie 5 de l'AST : même date, sauf deux cas (autre pièce, date non saisie)
      const delivParent = iso(+expParent.slice(0, 4) - 10, +expParent.slice(5, 7), +expParent.slice(8) + 1);
      Object.assign(p.ast, { pieceType: 'cni', ...(s === 27 ? {} : { pieceDelivrance: s === 26 ? iso(2019, 6, 12) : delivParent }) });
      Pi.ajouter(p, sexeParent === 'F' ? 'mere' : 'pere', piece({ format: 'TD1', ...parent, numero: num(9), expiration: expParent, delivrance: delivParent }, par, jours));
    }
    if ([30, 31, 32, 33].includes(s)) p.livret = { deuxNoms: true, validePar: par, valideLe: ilYa(jours) };
    if (s % 6 !== 5) Pi.ajouter(p, 'ceam', { nom, prenoms: prenoms.split(', ').join(' '), naissance, expiration: iso(2028, 12, 31), etats: { nom: 'vert', prenoms: 'vert', naissance: 'vert', expiration: 'vert' }, ...signe(par, jours) });
    if (s % 7 !== 3) p.docs = { sanitaire: { le: ilYa(jours), par } };
    // situations particulières
    if (s === 41) {   // CNI périmée au retour, passeport valable reçu mais pas retenu
      p.identite.expiration = iso(2027, 3, 1);
      Pi.ajouter(p, 'identite', piece({ format: 'TD3', nom, prenoms, sexe: p.sexe, naissance, numero: `23CD${String(40000 + s).slice(-5)}`, expiration: iso(2032, 5, 5) }, par, 1), false);
    }
    if (s === 42 || s === 43) Pi.ajouter(p, 'identite', piece({ format: 'TD3', nom, prenoms, sexe: p.sexe, naissance, numero: `22AB${String(50000 + s).slice(-5)}`, expiration: iso(2033, 1, 1) }, par, 1), true);
    if (s === 45) Pi.ajouter(p, 'identite', piece({ format: 'TD3', nom, prenoms, sexe: p.sexe, naissance, nat: 'DZA', numero: '18' + String(3400000 + s * 77), expiration: iso(2032, 2, 14) }, par, 3), false);
    if (s === 29) {   // AST refaite par l'autre parent : la pièce du signataire est retenue d'office
      const autre = { nom, prenoms: choix(PRENOMS_PARENTS.M), sexe: 'M', naissance: iso(1978, 4, 4) };
      Pi.ajouter(p, 'pere', piece({ format: 'TD3', ...autre, numero: `21XY${String(70000 + s).slice(-5)}`, expiration: iso(2031, 1, 1), delivrance: iso(2021, 1, 2) }, par, 2));
      Pi.ajouter(p, 'ast', { ...p.ast, signataireNom: autre.nom, signatairePrenoms: autre.prenoms, qualite: 'père', finValidite: iso(2027, 7, 1), pieceType: 'passeport', pieceDelivrance: iso(2021, 1, 2), ...signe(par, 2) }, true);
    }
    if (s === 12) Pi.invalider(p, 'identite', p.identite.uid, 'perte (déclarée par la famille)', par) && Pi.ajouter(p, 'identite', piece({ format: 'TD1', nom, prenoms, sexe: p.sexe, naissance, numero: num(9), expiration: iso(2036, 1, 1) }, par, 1));
    if (s === 20) p.aRefaire = [{ motif: 'photocopie de la pièce du parent illisible', par, le: ilYa(4) }];
    if (s === 49) { p.desiste = { le: ilYa(6), par: 'mexemple' }; e.inscrit = false; }
    if (s === 50) p.pieceModifieeLe = ilYa(1);    // pièce changée après l'envoi des documents (voir plus bas)
    p.historique.push({ le: ilYa(jours), par, quoi: 'pièces lues et validées (démonstration)' });
  }
  // adultes
  [['DÉMO', 'Camille', 'F', '1980-04-12'], ['EXEMPLE', 'Marie', 'F', '1984-09-30'], ['FICTIF', 'Thomas', 'M', '1977-01-21'], ['MODÈLE', 'Hélène', 'F', '1990-06-08']].forEach(([nom, prenom, sexe, naissance], k) => {
    const p = { id: crypto.randomUUID(), statut: 'adulte', nom, prenom, naissance, sexe, classe: '', historique: [] };
    const numero = `2${k}EF${String(60000 + k * 321).slice(-5)}`;
    Pi.ajouter(p, 'identite', piece({ format: 'TD3', nom, prenoms: prenom, sexe, naissance, numero, expiration: iso(2031 + k, 5, 1) }, 'demo', 10));
    p.eta = { obtenue: k !== 3, numeroPiece: k === 2 ? '19ZZ00001' : numero, validePar: 'demo', valideLe: ilYa(9) };
    if (k !== 1) Pi.ajouter(p, 'ceam', { nom, prenoms: prenom, naissance, expiration: iso(2029, 6, 30), etats: { nom: 'vert', prenoms: 'vert', naissance: 'vert', expiration: 'vert' }, ...signe('demo', 10) });
    personnes.push(p);
  });
  // seule la pièce du scénario 50 a changé après l'envoi des documents officiels
  personnes.forEach((p, k) => { if (p.pieceModifieeLe && k !== 50) p.pieceModifieeLe = ilYa(10); });
  v.envoiLe = ilYa(3); v.envoiPar = 'mexemple';
  return { annuaire, personnes };
}

/** Prépare le relais en mémoire et renvoie une base connectée au voyage fictif. */
export async function demarrerDemo(etat = () => {}) {
  C.utiliserRelaisLocal(relaisDemo);
  const mdp = crypto.getRandomValues(new Uint32Array(4)).join('-');   // jamais affiché : la démo ne se rouvre pas
  const jeton = await C.jeton('demo', mdp);
  await relaisDemo.definir('demo', await C.empreinte(jeton), 'admin');
  const base = new Base('demo:');
  base.id = 'demo'; base.jeton = jeton; base.mdp = mdp; base.role = 'admin';
  etat('Création du voyage fictif…');
  const depart = new Date(Date.now() + 75 * 864e5).toISOString().slice(0, 10);
  const retour = new Date(Date.now() + 81 * 864e5).toISOString().slice(0, 10);
  await base.creerVoyage({ titre: 'Voyage scolaire en Angleterre (démonstration)', etablissement: 'Collège fictif Jean Exemple', ville: 'Exempleville', depart, retour, responsable: 'mexemple' }, { nom: 'DÉMO', prenom: 'Camille' });
  base.voyage.comptes = PROFS_DEMO.map(([id, nom, prenom, role], k) => ({ id, nom, prenom, role, couleur: ['#2f5fb3', '#1e7a3c', '#9a6200', '#8e3fb0'][k] }));
  base.voyage.documents = base.voyage.documents.map(d => ({ ...d, actif: d.id === 'sanitaire' }));
  etat('Création des dossiers fictifs…');
  const { annuaire, personnes } = jeu(base.voyage);
  await base.enregistrerVoyage();
  await base.enregistrer(personnes, null, annuaire);
  await base.recharger();
  return base;
}
