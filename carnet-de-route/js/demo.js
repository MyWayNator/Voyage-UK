// Démonstration du Carnet de route : le voyage fictif d'Embarquement, complété de ce qui sert sur le terrain
// (santé et repas, téléphones, photos dessinées, deux familles déjà remplies). Tout reste en mémoire.
import { demarrerDemo } from '../../app/js/demo.js';
import * as C from '../../app/js/coffre.js';
import { Carnet } from './donnees.js';

function silhouette(k) {
  const cv = document.createElement('canvas'); cv.width = 120; cv.height = 150;
  const g = cv.getContext('2d');
  const teintes = ['#cfd8e3', '#e3d5c8', '#d6e3cf', '#e3cfdc', '#d9d4ea'], peaux = ['#f1c9a5', '#d9a77c', '#a8714a', '#f3d2b8', '#7a4b2e'];
  g.fillStyle = teintes[k % teintes.length]; g.fillRect(0, 0, 120, 150);
  g.fillStyle = ['#2f5fb3', '#1e7a3c', '#9a6200', '#8e3fb0', '#b3261e'][k % 5]; g.beginPath(); g.ellipse(60, 150, 52, 42, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = peaux[(k * 3) % peaux.length]; g.beginPath(); g.ellipse(60, 66, 26, 32, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = ['#2b1d12', '#6b4423', '#c9a25a', '#111', '#8a3b12'][(k * 7) % 5]; g.beginPath(); g.ellipse(60, 44, 28, 16, 0, Math.PI, 0); g.fill();
  return cv.toDataURL('image/webp', 0.7);
}

export async function carnetDemo(etat = () => {}) {
  const base = await demarrerDemo(etat);
  etat('Préparation du carnet fictif…');
  const eleves = [...base.personnes.values()].filter(p => p.statut === 'eleve' && !p.desiste);
  const modifies = [];
  const SANTE = [
    { pai: true, paiTraitement: 'Ventoline : asthme' }, { allergie: true, allergies: 'arachides, fruits à coque' }, { regime: 'sans porc' },
    { regime: 'sans viande' }, { pai: true, paiTraitement: 'stylo d\'adrénaline', allergie: true, allergies: 'œuf' }, { regime: 'sans porc', options: ['Sans gluten'] }];
  eleves.forEach((p, k) => {
    const q = structuredClone(p);
    if (k % 6 === 2) q.sante = { pai: false, allergie: false, regime: '', options: [], ...SANTE[(k / 6 | 0) % SANTE.length] };
    if (k % 3 === 0) q.telephone = `+33 7 ${String(10 + k).padStart(2, '0')} 22 33 ${String(10 + (k * 7) % 90).padStart(2, '0')}`;
    if (k === 4) q.remarques = 'Mal des transports : devant dans le bus.';
    if (k === 9) q.remarques = 'Appeler la mère en priorité.';
    if (q.sante || q.telephone || q.remarques) modifies.push(q);
  });
  const annuaire = structuredClone(base.annuaire), photos = {};
  annuaire.eleves.forEach((e, k) => {
    if (!e.inscrit) return;
    const s = k % 3;
    e.contacts = [
      { civilite: 'Mme', nom: e.nom, prenom: ['Claire', 'Nadia', 'Sophie'][s], role: 'Responsable légal', lien: 'mere', mobile: [`+33 6 ${String(10 + k % 90).padStart(2, '0')} 22 33 44`], domicile: k % 4 ? [] : ['+33 2 31 00 00 00'] },
      ...(k % 5 ? [{ civilite: 'M.', nom: e.nom, prenom: ['Marc', 'Karim', 'Julien'][s], role: 'Responsable légal', lien: 'pere', mobile: [`+33 7 80 ${String(10 + k % 90).padStart(2, '0')} 54 32`], domicile: [] }] : [])];
    if (k % 7 !== 3) photos[e.id] = silhouette(k);
  });
  await base.enregistrer(modifies, null, annuaire, photos);
  // deux familles déjà remplies, pour montrer l'écran ; les autres élèves restent à placer
  const filles = eleves.filter(p => p.sexe === 'F'), garcons = eleves.filter(p => p.sexe === 'M');
  const f1 = { id: crypto.randomUUID(), nom: 'Mrs Jane EXAMPLE', provisoire: false, places: 4, sexe: 'F', adresse: '12 Example Road, Exampletown EX1 0XX', telephone: '+44 7700 900123', remarques: 'Un chat à la maison. Ne cuisine pas de porc.' };
  const f2 = { id: crypto.randomUUID(), nom: 'Famille 1', provisoire: true, places: 3, sexe: '', adresse: '', telephone: '', remarques: '' };
  const rep = { v: 1, familles: [f1, f2], logement: {}, adultes: {} };
  filles.slice(0, 3).forEach(p => { rep.logement[p.id] = f1.id; });
  garcons.slice(0, 3).forEach(p => { rep.logement[p.id] = f2.id; });
  await base.ecrire([{ nom: 'repartition', contenu: await C.chiffrer(base.cle, 'repartition', rep) }]);
  const c = new Carnet();
  c.memoire = true; c.url = 'demo:'; c.id = base.id; c.jeton = base.jeton; c.cle = base.cle;
  await c.synchroniser();
  await c.dechiffrerTout();
  return c;
}
