// Embarquement — appli de préparation du voyage : dossiers, pièces, imports (interface).
import { Base, VOYAGE_DEFAUT } from './base.js';
import * as C from './coffre.js';
import * as L from './lecture.js';
import * as P from './pronote.js';
import { bilan, cle, fr, premierPrenom, pire, TYPES_PIECE, PARENTS, LIBELLE_PARENT, signataire, empreinteDossier, etatVerification, nomsPiece, nomsSignataire, sansPrefixeUsage } from './regles.js';
import * as Pi from './pieces.js';
import { SORTES } from './pieces.js';
import * as K from './courrier.js';
import * as D from './documents.js';
import * as Session from './session.js';
import * as A from './aide.js';
import * as Ch from './chartes.js';
import * as ENT from './fichesent.js';
import * as Tr from './trombi.js';
import * as HO from './homeoffice.js';
import * as Mo from './moteurs.js';
import * as TL from './testlecture.js';
import * as XL from './tableur.js';
import * as AP from './astprep.js';

const $ = s => document.querySelector(s);
let base = null;
let vueCourante = null;

// ---------- petit constructeur d'éléments ----------
function h(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = !!v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of enfants.flat(Infinity)) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
// Element.append écrirait « null » en texte : on filtre les absents
const ap = (e, ...x) => e.append(...x.flat(Infinity).filter(v => v !== null && v !== undefined && v !== false));
const pt = etat => h('span', { class: 'pt ' + (etat || 'gris'), title: { vert: 'bon', orange: 'à surveiller', rouge: 'manquant ou à corriger' }[etat] || '' });
// ---------- champ de date en chiffres (jj/mm/aaaa), identique sur tous les appareils ----------
// Le sélecteur natif d'iPhone affiche la date en toutes lettres : on le remplace par une saisie numérique.
// La propriété value lit et écrit la date au format ISO (aaaa-mm-jj), comme un champ de date classique.
const VALEUR_NATIVE = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
function isoDepuisTexte(t) {
  const m = String(t).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return '';
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  return d.getUTCDate() === +m[1] && d.getUTCMonth() === +m[2] - 1 && +m[3] > 1900 && +m[3] < 2100 ? `${m[3]}-${m[2]}-${m[1]}` : '';
}
function champDate(iso, attrs = {}) {
  const i = h('input', { type: 'text', inputmode: 'numeric', class: 'date', placeholder: 'jj/mm/aaaa', maxlength: '10', autocomplete: 'off', ...attrs });
  const brut = { get: () => VALEUR_NATIVE.get.call(i), set: v => VALEUR_NATIVE.set.call(i, v) };
  Object.defineProperty(i, 'value', { configurable: true,
    get: () => isoDepuisTexte(brut.get()),
    set: v => brut.set(/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v.split('-').reverse().join('/') : (v || '')) });
  i.value = iso || '';
  i.addEventListener('input', () => {
    const c = brut.get().replace(/\D/g, '').slice(0, 8);
    const t = c.length > 4 ? `${c.slice(0, 2)}/${c.slice(2, 4)}/${c.slice(4)}` : c.length > 2 ? `${c.slice(0, 2)}/${c.slice(2)}` : c;
    brut.set(t);
    i.classList.toggle('invalide', t.length === 10 && !isoDepuisTexte(t));
  });
  i.addEventListener('blur', () => { const t = brut.get(); i.classList.toggle('invalide', !!t && !isoDepuisTexte(t)); i.title = i.classList.contains('invalide') ? 'Date incomplète ou inexistante (jj/mm/aaaa)' : ''; });
  return i;
}
function champTexte(libelle, attrs = {}) {
  const i = h('input', { type: 'text', ...attrs });
  return { bloc: h('div', {}, h('label', {}, libelle), i), entree: i };
}

// ---------- messages et attente ----------
let minuteur = null;
function message(texte, erreur = false) {
  const m = $('#message');
  m.textContent = texte; m.className = erreur ? 'erreur' : '';
  clearTimeout(minuteur); minuteur = setTimeout(() => m.classList.add('hidden'), erreur ? 9000 : 4000);
}
// écran gardé allumé pendant une attente (lecture longue sur téléphone) ; navigateur qui ne le permet pas : rien ne change
let verrouEcran = null;
async function garderEcran(oui) {
  try {
    if (oui && !verrouEcran && navigator.wakeLock && document.visibilityState === 'visible') {
      verrouEcran = navigator.wakeLock.request('screen');
      const v = await verrouEcran; verrouEcran = v; v.addEventListener('release', () => { if (verrouEcran === v) verrouEcran = null; });
    } else if (!oui && verrouEcran) { const v = await verrouEcran; verrouEcran = null; await v.release(); }
  } catch { verrouEcran = null; }
}
// la page revient au premier plan pendant une attente : le navigateur a relâché le verrou, on le redemande
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !$('#attente').classList.contains('hidden')) garderEcran(true); });
function attente(texte, valeur, max) {
  const a = $('#attente');
  if (texte === null) { a.classList.add('hidden'); garderEcran(false); return; }
  if (a.classList.contains('hidden')) garderEcran(true);
  a.classList.remove('hidden'); $('#attenteTexte').textContent = texte;
  const b = $('#attenteBarre');
  if (max) { b.classList.remove('hidden'); b.max = max; b.value = valeur; } else b.classList.add('hidden');
}
/** Exécute une action avec écran d'attente ; les erreurs sont affichées sans planter l'appli. */
async function agir(texte, f) {
  attente(texte);
  try { return await f(); }
  catch (e) {
    console.error(e);
    message(e.code === 'conflit' ? 'Un collègue a modifié ce dossier entre-temps : les données ont été rechargées, refaites la modification.' : (e.message || String(e)), true);
    if (e.code === 'conflit' && vueCourante) afficher(vueCourante.nom, vueCourante.params);
    return undefined;
  } finally { attente(null); }
}

// ---------- navigation ----------
const VUES = {};
// écran → onglet du bandeau
const ONGLET = { tableau: 'tableau', lot: 'tableau', testLecture: 'tableau', voyageurs: 'voyageurs', classes: 'voyageurs', imports: 'voyageurs', fiche: 'voyageurs', saisie: 'voyageurs', ast: 'voyageurs', astPrep: 'voyageurs', astLot: 'voyageurs', ceam: 'voyageurs',
  envois: 'envois', courrier: 'envois', homeoffice: 'envois', verification: 'voyageurs', reglages: 'reglages', motDePasse: 'reglages', aide: null };
const largeEcran = () => window.matchMedia('(min-width: 1100px)').matches;

// ---------- aide : « ? » de chaque écran, page « Je veux… » ----------
function ajouterBoutonAide(c, nom) {
  const t = A.ECRANS[nom], titre = c.querySelector('h1');
  if (!t || !titre) return;
  titre.classList.add('avec-aide');
  titre.append(h('button', { class: 'aide-ecran', title: 'Aide sur cet écran', 'aria-label': 'Aide sur cet écran', onclick: () => ouvrirAide(t) }, '?'));
}
function ouvrirAide(t) {
  const fermer = () => fond.remove();
  const fond = h('div', { id: 'panneauAide', onclick: e => { if (e.target === fond) fermer(); } },
    h('div', { class: 'panneau', role: 'dialog', 'aria-label': 'Aide' },
      h('div', { class: 'tete' }, h('h2', {}, t.titre), h('button', { class: 'petit secondaire', onclick: fermer }, 'Fermer')),
      h('ul', {}, t.lignes.map(l => h('li', {}, l))),
      t.piege ? h('div', { class: 'bandeau orange' }, h('b', {}, 'À éviter : '), t.piege) : null,
      h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => { fermer(); afficher('aide', { retour: vueCourante }); } }, 'Toutes les aides : « Je veux… »'))));
  document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { fermer(); document.removeEventListener('keydown', esc); } });
  document.body.append(fond);
}
VUES.aide = (c, { retour } = {}) => {
  const filtre = h('input', { type: 'search', placeholder: 'Chercher dans l\'aide…', autocomplete: 'off' });
  const liste = h('div');
  const remplir = () => {
    const q = cle(filtre.value);
    liste.replaceChildren(...A.TACHES.filter(t => !q || cle(t.titre + t.etapes.join(' ')).includes(q)).map(t => h('details', { class: 'rubrique carte' },
      h('summary', {}, h('span', {}, t.titre)),
      h('ol', {}, t.etapes.map(e => h('li', {}, e))),
      t.aller && base ? h('div', { class: 'boutons serres' }, h('button', { onclick: () => afficher(t.aller[0], t.aller[1] || {}) }, 'Y aller')) : null)));
  };
  filtre.addEventListener('input', remplir);
  ap(c, retour && retour.nom !== 'aide' ? h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher(retour.nom, retour.params); } }, '← Retour')) : null,
    h('h1', {}, 'Aide : je veux…'),
    h('section', {}, filtre, h('p', { class: 'hint' }, 'Chaque écran a aussi son bouton « ? », et chaque alerte d\'un dossier son « Que faire ? ».')),
    liste,
    h('section', {}, h('h2', {}, 'Les points de couleur'), h('ul', { class: 'liste-bilan' }, A.COULEURS.map(([e, t]) => h('li', {}, pt(e), h('span', {}, t))))),
    h('section', {}, h('h2', {}, 'Lexique'), h('dl', { class: 'lexique' }, A.LEXIQUE.flatMap(([m, d]) => [h('dt', {}, m), h('dd', {}, d)]))));
  remplir();
};
function afficher(nom, params = {}) {
  if (nom !== 'lot' || params.nouveau) journalVague = [];
  vueCourante = { nom, params };
  saisieEnCours = false;
  document.querySelectorAll('header nav button').forEach(b => b.classList.toggle('actif', b.dataset.vue === ONGLET[nom]));
  $('#menuMoi').classList.add('hidden');
  const main = $('#contenu');
  main.replaceChildren();
  const deux = nom === 'fiche' && largeEcran() && base && base.personnes.has(params.id);
  main.classList.toggle('large', deux);
  main.classList.toggle('pleine', nom === 'verification');   // tableau de vérification : toute la largeur de l'écran
  let c = main;
  if (deux) {
    c = h('div');
    main.append(h('div', { class: 'deux-colonnes' }, listeLaterale(params.id), c));
  }
  VUES[nom](c, params);
  ajouterBoutonAide(c, nom);
  window.scrollTo(0, 0);
}
document.querySelectorAll('header nav button').forEach(b => b.addEventListener('click', () => afficher(b.dataset.vue)));
$('#btnAide').addEventListener('click', () => afficher('aide', { retour: vueCourante }));
$('#btnMoi').addEventListener('click', e => {
  e.stopPropagation(); const m = $('#menuMoi'); m.classList.toggle('hidden'); $('#btnMoi').setAttribute('aria-expanded', String(!m.classList.contains('hidden')));
  if (!m.classList.contains('hidden')) majMenuMoi();
});
document.addEventListener('click', e => { if (!e.target.closest('.moi')) $('#menuMoi').classList.add('hidden'); });
/** Menu de la pastille : heure du dernier chargement des données, case des moteurs de lecture (même réglage que dans Réglages). */
function majMenuMoi() {
  $('#menuHeure').textContent = base && base.chargeLe ? `dernière : ${quandCharge()}` : '';
  const lab = $('#menuMoteurs'), k = lab.querySelector('input');
  Mo.etat().then(e => { lab.classList.toggle('hidden', !e); if (e) k.checked = !!e.garde; }, () => lab.classList.add('hidden'));
}
$('#menuMoteurs input').addEventListener('change', async e => {
  const k = e.target;
  $('#menuMoi').classList.add('hidden');
  if (k.checked) { if (await agir('Téléchargement des moteurs de lecture (≈ 32 Mo)…', () => Mo.garder())) message('Moteurs de lecture gardés sur cet appareil.'); else k.checked = false; }
  else if (await agir('Suppression…', () => Mo.oublier())) message('Moteurs de lecture supprimés de cet appareil.');
  if (vueCourante && vueCourante.nom === 'reglages') afficher('reglages', vueCourante.params);
});
$('#menuMoi').addEventListener('click', async e => {
  if (!e.target.closest('button')) return;   // la case des moteurs garde le menu ouvert jusqu'au changement
  const a = e.target.closest('button').dataset.action;
  $('#menuMoi').classList.add('hidden');
  if (a === 'compte') afficher('reglages', { ancre: 'compte' });
  if (a === 'actualiser') rechargerDonnees();
  if (a === 'quitter') { base = null; await Session.oublier(); location.hash = ''; location.reload(); }
});

// ---------- recharger les données (travail des collègues) ----------
const heureCharge = () => base && base.chargeLe ? base.chargeLe.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '?';
/** « aujourd'hui à 14:32 », « hier à 18:05 » ou « le 12/12 à 09:10 ». */
function quandCharge() {
  const d = base && base.chargeLe; if (!d) return '?';
  const jour = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), ecart = Math.round((jour(new Date()) - jour(d)) / 864e5);
  return `${ecart === 0 ? 'aujourd\'hui' : ecart === 1 ? 'hier' : 'le ' + d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} à ${heureCharge()}`;
}
async function rechargerDonnees(silencieux = false) {
  const ok = silencieux
    ? await base.recharger().then(() => true, e => { console.warn('Rechargement automatique impossible', e); return false; })
    : await agir('Rechargement des données…', async () => { await base.recharger(); return true; });
  if (!ok) return;
  afficher(vueCourante.nom, vueCourante.params);
  message(silencieux ? `Données rechargées automatiquement (${heureCharge()}).` : 'Données à jour.');
}
/** Bouton « Recharger les données » avec l'heure du dernier chargement. */
const boutonRecharger = () => h('div', { class: 'boutons serres recharger' },
  h('button', { class: 'secondaire', onclick: () => rechargerDonnees() }, '⟳ Recharger les données'),
  h('span', { class: 'muted' }, `Chargées à ${heureCharge()} : rechargez pour voir le travail des collègues.`));
// Retour dans l'appli après quelques minutes : rechargement automatique, sauf pendant une saisie.
const RECHARGE_AUTO_MS = 5 * 60e3, VUES_SAISIE = new Set(['saisie', 'ast', 'ceam', 'lot', 'testLecture', 'imports', 'motDePasse', 'courrier', 'homeoffice', 'astPrep', 'astLot', 'connexion', 'installation', 'creerVoyage']);
let saisieEnCours = false;
document.addEventListener('input', () => { saisieEnCours = true; }, true);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !base || !base.chargeLe || enDemo() || !vueCourante) return;
  if (Date.now() - base.chargeLe < RECHARGE_AUTO_MS || saisieEnCours || VUES_SAISIE.has(vueCourante.nom)) return;
  if (!$('#attente').classList.contains('hidden')) return;   // une action est en cours
  rechargerDonnees(true);
});

// adresse du relais : réglage local, ou lien d'invitation …/app/#relais=<adresse>
const RELAIS_CLE = 'voyage-uk.relais', ID_CLE = 'voyage-uk.id';
function lireLocal(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }
function ecrireLocal(k, v) { try { localStorage.setItem(k, v); } catch { /* navigation privée */ } }
{
  const m = location.hash.match(/relais=([^&]+)/);
  if (m) { ecrireLocal(RELAIS_CLE, decodeURIComponent(m[1])); history.replaceState(null, '', location.pathname); }
}
const lienInvitation = () => `${location.origin}${location.pathname}#relais=${encodeURIComponent(base.url)}`;

const nomComplet = p => `${p.nom || '?'} ${p.prenom || ''}`.trim();
const tri = (a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr') || (a.prenom || '').localeCompare(b.prenom || '', 'fr');
// voyageurs = dossiers actifs ; un élève désisté garde son dossier, mis de côté
const dossiers = () => [...base.personnes.values()].sort(tri);
const voyageurs = () => dossiers().filter(p => !p.desiste);
const aDesPieces = p => !!(p.identite || p.ast || PARENTS.some(t => p[t]) || p.livret || p.ceam || Object.keys(p.docs || {}).length);
const piecesDe = p => [p.identite && 'pièce d\'identité', p.ast && 'AST', PARENTS.some(t => p[t]) && 'pièce d\'un parent', p.livret && 'livret de famille', p.ceam && 'CEAM', Object.keys(p.docs || {}).length && 'autres documents'].filter(Boolean);
const entreeAnnuaire = id => base.annuaire.eleves.find(e => e.id === id);
/** Le nom de la pièce d'identité validée devient le nom du dossier (il fait foi). */
function adopterIdentite(p) {
  const id = p.identite;
  if (!id) return;
  p.nom = id.nom; p.prenom = premierPrenom(id.prenoms); p.naissance = id.naissance || p.naissance; p.sexe = id.sexe || p.sexe;
  delete p.provisoire;
}
const estAdmin = () => base && base.role === 'admin';

// =====================================================================
// Connexion, installation
// =====================================================================
/** Après connexion (mot de passe, session reprise ou démonstration) : en-tête et premier écran. */
function entrer(r) {
  majMoi();
  const k = monCompte();
  Ch.appliquer(k && k.charte, (k && k.mode) || 'systeme');
  if (r === 'a_creer') return afficher('creerVoyage');
  $('#barre').classList.remove('hidden');
  if (r === 'provisoire') return afficher('motDePasse', { force: true });
  if (base.illisibles && base.illisibles.length) message(`${base.illisibles.length} fichier(s) illisible(s) ignoré(s).`, true);
  afficher('tableau');
}
VUES.connexion = c => {
  $('#barre').classList.add('hidden');
  const url = h('input', { type: 'url', value: lireLocal(RELAIS_CLE), placeholder: 'https://script.google.com/macros/s/…/exec' });
  const id = h('input', { type: 'text', value: lireLocal(ID_CLE), autocomplete: 'username', autocapitalize: 'none' });
  const mdp = h('input', { type: 'password', autocomplete: 'current-password' });
  const rester = h('input', { type: 'checkbox' });
  const go = async e => {
    e.preventDefault();
    if (!url.value.trim() || !id.value.trim() || !mdp.value) return message('Renseignez l\'adresse du relais, l\'identifiant et le mot de passe.', true);
    ecrireLocal(RELAIS_CLE, url.value.trim()); ecrireLocal(ID_CLE, id.value.trim().toLowerCase());
    const b = new Base(url.value.trim());
    const r = await agir('Connexion et déchiffrement…', () => b.connecter(id.value, mdp.value));
    if (!r) return;
    if (r === 'sans_cle') return message('Votre accès existe mais aucune clé n\'a été préparée pour vous : demandez à un administrateur de réinitialiser votre mot de passe.', true);
    base = b; brancher(base);
    if (rester.checked && r === 'ok') await Session.memoriser({ url: base.url, id: base.id, role: base.role, jeton: base.jeton, cle: base.cle }).catch(() => message('Impossible de rester connecté sur ce navigateur.', true));
    entrer(r);
  };
  const reprise = h('div');
  Session.lire().then(sess => {
    if (!sess) return;
    const fin = new Date(sess.expire).toTimeString().slice(0, 5);
    reprise.replaceChildren(h('section', {}, h('h2', {}, 'Session gardée sur cet appareil'),
      h('p', {}, `${sess.id} — jusqu'à ${fin}, sans retaper le mot de passe.`),
      h('div', { class: 'boutons serres' },
        h('button', { onclick: async () => {
          const ok = await agir('Reprise de la session…', async () => { const o = await Session.ouvrirSession(sess); const b = new Base(o.url); await b.reprendre(o); base = b; brancher(base); return true; });
          if (ok) entrer('ok'); else { await Session.oublier(); afficher('connexion'); }
        } }, 'Reprendre la session'),
        h('button', { class: 'secondaire', onclick: async () => { await Session.oublier(); afficher('connexion'); } }, 'Oublier cette session'))));
  });
  ap(c,
    h('div', { class: 'entete-logo' }, h('img', { class: 'logo-charte', 'data-taille': '256', src: Ch.logo(Ch.actuelle().id, 256), alt: '' }), h('h1', {}, 'Embarquement'), h('p', { class: 'muted' }, 'Dossiers, pièces et imports du voyage')),
    reprise,
    h('section', {},
      h('form', { onsubmit: go },
        h('label', {}, 'Adresse du relais'), url,
        h('p', { class: 'hint' }, 'Fournie par l\'administrateur (lien d\'invitation). Elle est retenue sur cet appareil.'),
        h('label', {}, 'Identifiant'), id,
        h('label', {}, 'Mot de passe'), mdp,
        h('label', { class: 'case' }, rester, 'Rester connecté 8 h sur cet appareil (appareil personnel uniquement)'),
        h('div', { class: 'boutons' }, h('button', { type: 'submit' }, 'Se connecter')))),
    h('section', {}, h('h2', {}, 'Découvrir l\'appli'),
      h('p', { class: 'hint' }, 'Un voyage complet sur des données entièrement fictives, pour présenter l\'appli. Tout reste dans ce navigateur : rien n\'est envoyé, vos vraies données ne sont jamais touchées. Recharger la page efface la démonstration.'),
      h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: async () => {
        const Demo = await import('./demo.js');
        const b = await agir('Préparation de la démonstration…', () => Demo.demarrerDemo(t => attente(t)));
        if (!b) return;
        base = b; brancher(base); modeDemo(true); entrer('ok');
      } }, 'Essayer avec des données fictives'))),
    h('section', {},
      h('h2', {}, 'Confidentialité'),
      h('p', { class: 'hint' }, 'Les données sont chiffrées sur cet appareil avant tout envoi : le relais Google ne stocke que des fichiers illisibles. ' +
        'Les photos des pièces sont lues sur l\'appareil puis oubliées ; elles ne sont jamais enregistrées. Se déconnecter ou fermer la page efface tout de la mémoire.')),
    h('p', { class: 'hint' }, 'Première mise en service : ', h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('installation'); } }, 'préparer le premier compte administrateur')));
};

// ---------- mode démonstration : repères visuels ----------
const enDemo = () => base && base.url === 'demo:';
function modeDemo(actif) {
  document.body.classList.toggle('demo', actif);
  majTitre();
  let b = $('#bandeauDemo');
  if (actif && !b) {
    b = h('div', { id: 'bandeauDemo', role: 'status' }, h('span', {}, 'MODE DÉMONSTRATION — données fictives, rien n\'est enregistré'),
      h('button', { class: 'petit', onclick: () => location.reload() }, 'Quitter la démonstration'));
    document.body.prepend(b);
  }
  if (!actif && b) b.remove();
}

// ---------- utilisateur connecté : prénom et pastille ----------
const COULEURS = ['#2f5fb3', '#1e7a3c', '#9a6200', '#b3261e', '#8e3fb0', '#00838f', '#c2185b', '#5d4037'];
const monCompte = () => base && base.voyage && base.voyage.comptes.find(k => k.id === base.id);
function couleurDe(k) { if (k && k.couleur) return k.couleur; let h0 = 0; for (const ch of (k ? k.id : '?')) h0 = (h0 * 31 + ch.charCodeAt(0)) >>> 0; return COULEURS[h0 % COULEURS.length]; }
function pastille(k, taille = 30) {
  const initiales = k ? ((k.prenom || '')[0] || '') + ((k.nom || '')[0] || '') : '?';
  if (k && k.photo) return h('img', { class: 'pastille', src: k.photo, alt: '', width: taille, height: taille, style: `width:${taille}px;height:${taille}px` });
  return h('span', { class: 'pastille', style: `background:${couleurDe(k)};width:${taille}px;height:${taille}px;font-size:${Math.round(taille * 0.4)}px` }, initiales.toUpperCase() || '?');
}
/** Nom de l'appli et nom du voyage (réglage) : onglet du navigateur et bandeau. */
function majTitre() {
  const t = base && base.voyage && base.voyage.titre;
  document.title = (enDemo() ? '[DÉMO] ' : '') + 'Embarquement' + (t ? ' — ' + t : '');
  const st = $('#sousTitre'); if (st) st.textContent = t ? ' · ' + t : '';
}
function majMoi() {
  majTitre();
  const k = monCompte();
  $('#moi').replaceChildren(pastille(k), h('span', {}, k ? `${k.prenom || k.id}` : base.id), h('span', { class: 'muted' }, base.role === 'admin' ? ' · administrateur' : ' · prof'));
}
/** Branche les besoins d'interface de la base (mot de passe redemandé pour une action sensible). */
function brancher(b) { b.demanderMotDePasse = () => demanderMotDePasse('Pour cette action, retapez votre mot de passe.'); }
function demanderMotDePasse(texte) {
  return new Promise(ok => {
    const champ = h('input', { type: 'password', autocomplete: 'current-password' });
    const fond = h('div', { id: 'choix' });
    const fin = v => { fond.remove(); ok(v); };
    ap(fond, h('div', { class: 'carte' }, h('h2', {}, 'Mot de passe'), h('p', {}, texte), champ,
      h('div', { class: 'boutons' }, h('button', { onclick: () => fin(champ.value) }, 'Valider'), h('button', { class: 'secondaire', onclick: () => fin(null) }, 'Annuler'))));
    document.body.append(fond); champ.focus();
    champ.addEventListener('keydown', e => { if (e.key === 'Enter') fin(champ.value); });
  });
}

VUES.installation = c => {
  const id = h('input', { type: 'text', autocapitalize: 'none', placeholder: 'ex. jdupont' });
  const m1 = h('input', { type: 'password', autocomplete: 'new-password' }), m2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const sortie = h('div');
  ap(c, h('h1', {}, 'Préparer le premier administrateur'),
    h('section', {},
      h('p', {}, 'Cette étape calcule l\'empreinte de votre futur mot de passe, à coller dans le script du relais (constante PREMIER_ADMIN). Le mot de passe lui-même n\'est jamais écrit nulle part.'),
      h('label', {}, 'Identifiant (minuscules, sans espace)'), id,
      h('label', {}, 'Mot de passe (12 caractères au moins)'), m1,
      h('label', {}, 'Mot de passe, à nouveau'), m2,
      h('div', { class: 'boutons' },
        h('button', { onclick: async () => {
          const ident = id.value.trim().toLowerCase();
          if (!/^[a-z0-9._-]{2,40}$/.test(ident)) return message('Identifiant : 2 à 40 caractères parmi a-z, 0-9, point, tiret.', true);
          if (m1.value.length < 12) return message('Mot de passe trop court (12 caractères au moins).', true);
          if (m1.value !== m2.value) return message('Les deux mots de passe diffèrent.', true);
          const e = await agir('Calcul…', async () => C.empreinte(await C.jeton(ident, m1.value)));
          if (!e) return;
          sortie.replaceChildren(h('section', {},
            h('h2', {}, 'À coller dans le script du relais'),
            h('div', { class: 'code' }, `const PREMIER_ADMIN = {\n  id: '${ident}',\n  empreinte: '${e}'\n};`.split('\n').flatMap((l, i) => i ? [h('br'), l] : [l])),
            h('p', { class: 'hint' }, 'Remplacez les deux lignes « COLLER_ICI… » du fichier Code.gs, enregistrez, déployez, puis revenez à l\'écran de connexion avec l\'adresse du relais. Voir le mode d\'emploi (app/LISEZMOI.md).')));
        } }, 'Calculer l\'empreinte'),
        h('button', { class: 'secondaire', onclick: () => afficher('connexion') }, 'Retour'))),
    sortie);
};

VUES.creerVoyage = c => {
  const f = formVoyage({ ...VOYAGE_DEFAUT });
  const nom = champTexte('Votre nom'), prenom = champTexte('Votre prénom');
  const fichier = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async e => {
    const t = await e.target.files[0].text();
    const ok = await agir('Restauration…', async () => { await base.restaurer(t); return true; });
    if (ok) { message('Sauvegarde restaurée : reconnectez-vous.'); setTimeout(() => location.reload(), 1500); }
  } });
  ap(c, h('h1', {}, 'Créer le voyage'),
    h('section', {}, h('p', {}, 'Première connexion de l\'administrateur : le relais est vide. Créez le voyage (la clé de chiffrement est générée sur cet appareil).'),
      h('div', { class: 'grille' }, nom.bloc, prenom.bloc), f.bloc,
      h('div', { class: 'boutons' }, h('button', { onclick: async () => {
        const ok = await agir('Création du voyage…', async () => { await base.creerVoyage(f.lire(), { nom: nom.entree.value.trim().toUpperCase(), prenom: prenom.entree.value.trim() }); return true; });
        if (ok) entrer('ok');
      } }, 'Créer le voyage'))),
    h('section', {}, h('h2', {}, 'Ou : transfert vers un nouveau relais'),
      h('p', { class: 'hint' }, 'Restaurer une sauvegarde chiffrée de l\'appli (même identifiant et même mot de passe qu\'au moment de la sauvegarde).'),
      fichier, h('div', { class: 'boutons' }, h('button', { class: 'secondaire', onclick: () => fichier.click() }, 'Restaurer une sauvegarde…'))));
};

VUES.motDePasse = (c, { force }) => {
  const a = h('input', { type: 'password', autocomplete: 'current-password' });
  const m1 = h('input', { type: 'password', autocomplete: 'new-password' }), m2 = h('input', { type: 'password', autocomplete: 'new-password' });
  ap(c, h('h1', {}, force ? 'Choisissez votre mot de passe' : 'Changer mon mot de passe'),
    h('section', {},
      force ? h('p', {}, 'Vous vous êtes connecté avec un mot de passe provisoire. Choisissez maintenant le vôtre (12 caractères au moins) ; personne d\'autre ne le connaîtra.') : null,
      force ? null : [h('label', {}, 'Mot de passe actuel'), a],
      h('label', {}, 'Nouveau mot de passe'), m1, h('label', {}, 'Nouveau mot de passe, à nouveau'), m2,
      h('div', { class: 'boutons' }, h('button', { onclick: async () => {
        if (m1.value.length < 12) return message('Mot de passe trop court (12 caractères au moins).', true);
        if (m1.value !== m2.value) return message('Les deux mots de passe diffèrent.', true);
        const ancien = force ? base.mdp : a.value;
        const ok = await agir('Changement du mot de passe…', async () => {
          if (await C.jeton(base.id, ancien) !== base.jeton) throw new Error('Mot de passe actuel incorrect.');
          await base.changerMotDePasse(ancien, m1.value); return true;
        });
        if (ok) { message('Mot de passe changé.'); afficher('tableau'); }
      } }, 'Enregistrer'))));
};

// =====================================================================
// Tableau de bord
// =====================================================================
VUES.tableau = c => {
  const v = base.voyage, tous = voyageurs();
  const eleves = tous.filter(p => p.statut === 'eleve'), adultes = tous.filter(p => p.statut === 'adulte');
  const bilans = new Map(tous.map(p => [p.id, bilan(p, v)]));
  const compte = e => tous.filter(p => bilans.get(p.id).etat === e).length;
  const manque = {};
  for (const p of tous) for (const i of bilans.get(p.id).items) if (i.etat === 'rouge') manque[i.libelle] = (manque[i.libelle] || 0) + 1;
  const rienRecu = eleves.filter(p => !aDesPieces(p)).length, desistes = dossiers().filter(p => p.desiste).length;
  const jours = Math.ceil((new Date(v.depart) - new Date()) / 864e5);
  const resp = v.comptes.find(k => k.id === v.responsable);
  // alertes du moment
  const alertes = [];
  if (estAdmin() && !enDemo() && tous.length && (!v.derniereSauvegarde || Date.now() - new Date(v.derniereSauvegarde.le) > 7 * 864e5))
    alertes.push(h('div', { class: 'bandeau orange' }, v.derniereSauvegarde ? `Dernière sauvegarde le ${fr(v.derniereSauvegarde.le.slice(0, 10))} (${v.derniereSauvegarde.par}), il y a plus de 7 jours. ` : 'Aucune sauvegarde n\'a encore été téléchargée. ',
      h('button', { class: 'petit', onclick: () => afficher('reglages', { ancre: 'sauvegarde' }) }, 'Faire une sauvegarde')));
  for (const e of (v.echeances || []).filter(e => e.affichee && !e.faite)) {
    const t = etatEcheance(e, v);
    if (t.etat !== 'vert') alertes.push(h('div', { class: 'bandeau ' + t.etat }, `${e.libelle} : ${fr(dateEcheance(e, v))}, ${t.texte}.`));
  }
  const modifies = tous.filter(p => v.envoiLe && p.pieceModifieeLe && p.pieceModifieeLe > v.envoiLe);
  if (modifies.length) alertes.push(h('div', { class: 'bandeau orange' }, `${modifies.length} pièce(s) ajoutée(s) ou modifiée(s) depuis l'envoi des documents officiels. `,
    h('button', { class: 'petit', onclick: () => afficher('envois') }, 'Voir')));
  const chiffre = (n, texte, etat, filtre) => h('button', { class: 'chiffre', onclick: () => afficher('voyageurs', { filtre }) }, h('b', {}, n), etat ? pt(etat) : null, ' ', texte);
  ap(c, h('div', { class: 'entete-logo' }, h('img', { class: 'logo-charte', 'data-taille': '256', src: Ch.logo(Ch.actuelle().id, 256), alt: 'Logo du collège' }),
      h('h1', {}, v.titre || `Voyage ${v.etablissement ? '— ' + v.etablissement : ''}`)),
    h('p', { class: 'muted' }, `${v.titre && v.etablissement ? v.etablissement + ' · ' : ''}Du ${fr(v.depart)} au ${fr(v.retour)}${jours > 0 ? ` · départ dans ${jours} jour(s)` : ''}${resp ? ` · responsable : ${resp.prenom} ${resp.nom}` : ''}`),
    enDemo() ? null : boutonRecharger(),
    (() => { const z = h('div'); rappelMoteurs(v, z); return z; })(),
    h('section', {}, h('div', { class: 'grands-boutons' },
      h('button', { onclick: () => { derniereRecherche = ''; afficher('voyageurs'); } }, 'Un élève m\'apporte des documents', h('small', {}, 'Taper quelques lettres de son nom, puis photographier dans son dossier')),
      h('button', { class: 'secondaire', onclick: () => afficher('lot', { nouveau: true }) }, 'Nouvel élève : photographier sa pièce', h('small', {}, 'Le dossier est créé d\'après la pièce, la classe retrouvée dans les listes')),
      h('button', { class: 'secondaire', onclick: () => afficher('lot') }, 'Déposer un PDF de photocopies', h('small', {}, 'Plusieurs élèves d\'un coup, chaque pièce proposée pour le bon élève')),
      enDemo() ? h('button', { class: 'secondaire', onclick: () => afficher('testLecture') }, 'Mode test de lecture', h('small', {}, 'Lire en lot vos propres pièces sans rien enregistrer, puis exporter les diagnostics anonymes')) : null)),
    alertes.length ? h('section', {}, h('h2', {}, 'À faire maintenant'), alertes) : null,
    h('section', {}, h('h2', {}, 'En un coup d\'œil'), h('div', { class: 'chiffres' },
      chiffre(eleves.length, 'élèves', null, 'tous'), chiffre(adultes.length, 'adultes', null, 'adultes'),
      chiffre(compte('vert'), 'complets', 'vert', 'vert'), chiffre(compte('orange'), 'complets, à surveiller', 'orange', 'orange'),
      chiffre(compte('rouge'), 'incomplets', 'rouge', 'rouge'), chiffre(rienRecu, 'inscrits sans aucun document', null, 'rouge'),
      desistes ? chiffre(desistes, 'désistés (dossiers conservés)', null, 'desiste') : null,
      tous.length ? h('button', { class: 'chiffre', onclick: () => { filtreVerif = { classe: '', vue: 'a_verifier' }; afficher('verification'); } }, h('b', {}, tous.filter(p => etatVerification(p) !== 'ok').length), ' dossiers à vérifier') : null),
      Object.keys(manque).length ? h('details', {}, h('summary', {}, 'Ce qui manque, par document'),
        h('ul', { class: 'liste-bilan' }, Object.entries(manque).map(([k, n]) => h('li', {}, pt('rouge'), h('span', {}, `${k} : ${n}`))))) : null),
    (v.echeances || []).some(e => e.affichee) ? h('section', {}, h('details', {}, h('summary', {}, h('b', {}, 'Toutes les échéances')), sectionEcheances(v))) : null);
};

// =====================================================================
// Courriers & documents officiels
// =====================================================================
VUES.envois = c => {
  const v = base.voyage, tous = voyageurs();
  const modifies = tous.filter(p => v.envoiLe && p.pieceModifieeLe && p.pieceModifieeLe > v.envoiLe);
  const incomplets = tous.filter(p => p.statut === 'eleve' && manquePourFamille(p).length).length;
  ap(c, h('h1', {}, 'Courriers & documents officiels'),
    h('section', {}, h('h2', {}, 'Courriers aux familles (PDF)'),
      h('div', { class: 'grands-boutons' },
        h('button', { onclick: () => afficher('courrier', { modele: 'piece' }) }, 'Pièce à emporter', h('small', {}, 'Une page par élève : la pièce qu\'il doit présenter à la frontière')),
        h('button', { class: 'secondaire', onclick: () => afficher('courrier', { modele: 'relance' }) }, `Relance des documents manquants (${incomplets})`, h('small', {}, 'Une page par dossier incomplet, avec la liste de ce qui manque')))),
    h('section', {}, h('h2', {}, 'Documents officiels'),
      h('div', { class: 'grands-boutons' },
        h('button', { onclick: () => afficher('homeoffice') }, 'Formulaire Home Office', h('small', {}, 'France-UK School Trip Travel Information Form, rempli avec les pièces retenues, à faire signer puis viser par la préfecture'))),
      v.envoiLe ? h('p', {}, `Dernier envoi noté : le ${fr(v.envoiLe.slice(0, 10))} (${v.envoiPar}).`) : h('p', { class: 'muted' }, 'Aucun envoi noté pour le moment.'),
      modifies.length ? h('div', { class: 'bandeau orange' }, 'Pièce ajoutée ou modifiée depuis cet envoi, mise à jour à envoyer : ', modifies.map((p, k) => [k ? ', ' : '', h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('fiche', { id: p.id }); } }, nomComplet(p))])) : null,
      h('p', { class: 'hint' }, 'Notez chaque envoi (formulaire Home Office, liste du transporteur) : l\'appli signalera ensuite tout dossier dont la pièce change.'),
      h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: async () => {
        if (!confirm('Noter que les documents officiels ont été envoyés aujourd\'hui, avec les pièces actuellement retenues ?')) return;
        v.envoiLe = new Date().toISOString(); v.envoiPar = base.id;
        if (await agir('Enregistrement…', async () => { await base.enregistrerVoyage(); return true; })) { message('Envoi noté.'); afficher('envois'); }
      } }, 'Noter un envoi aujourd\'hui'))));
};

// ---------- formulaire Home Office ----------
const HO_DEFAUT = { adresse: '', cp: '', region: '', pays: 'FRANCE', chef: '', arrivee: '', depart: '', destAdresse: '', destVille: '', destCp: '', destRegion: '', destPays: 'UNITED KINGDOM' };
let modeleHO = null; // { octets, nom } : formulaire officiel choisi (gardé aussi sur l'appareil)
VUES.homeoffice = c => {
  const v = base.voyage, r = { ...HO_DEFAUT, ...(v.homeOffice || {}) };
  const prep = HO.preparer(voyageurs(), v);
  const { sections: S, problemes, formulaires } = prep;
  const nbEleves = S.A.length + S.B.length + S.C.length;
  const lien = p => h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('fiche', { id: p.id }); } }, nomComplet(p));
  // 1. bilan
  const exclus = problemes.filter(x => x.exclu), avert = problemes.filter(x => !x.exclu);
  const bilanHO = h('section', {}, h('h2', {}, 'Qui figure sur le formulaire'),
    h('ul', { class: 'liste-bilan' }, ['A', 'B', 'C', 'D'].map(k => h('li', {}, pt(S[k].length ? 'vert' : null), h('span', {}, `Section ${HO.SECTIONS[k].titre} : ${S[k].length}`)))),
    h('p', {}, `${nbEleves} élève(s) et ${S.D.length} adulte(s) · ${formulaires.length} formulaire(s)` + (formulaires.length > 1 ? ' (une section dépasse ses lignes : un formulaire de plus, les adultes figurent sur chacun)' : '')),
    exclus.length ? h('div', { class: 'bandeau rouge' }, h('b', {}, 'Absents du formulaire : '), exclus.map((x, k) => [k ? ' · ' : '', x.p ? lien(x.p) : null, x.p ? ' : ' : '', x.texte])) : null,
    avert.length ? h('div', { class: 'bandeau orange' }, h('b', {}, 'À vérifier : '), avert.map((x, k) => [k ? ' · ' : '', lien(x.p), ' : ', x.texte])) : null,
    h('p', { class: 'hint' }, 'Noms, prénoms, date de naissance, nationalité et numéro sont recopiés de la pièce retenue de chacun, tels qu\'écrits. La nationalité est écrite en français (FRANÇAISE…), celle de la pièce avec laquelle l\'élève voyage. Tri alphabétique dans chaque section.'));
  // 2. renseignements
  const t = (libelle, cleR, attrs = {}) => { const x = champTexte(libelle, { value: r[cleR] || '', ...attrs }); x.cle = cleR; return x; };
  const champs = [
    t('Adresse de l\'établissement', 'adresse'), t('Code postal', 'cp'), t('Département / région', 'region', { placeholder: 'ex. Calvados, Normandie' }), t('Pays', 'pays'),
    t('Chef d\'établissement (nom écrit sur le formulaire)', 'chef', { placeholder: 'ex. Mme Prénom NOM' }),
    t('Adresse de destination au Royaume-Uni', 'destAdresse', { placeholder: 'ex. familles d\'accueil, c/o organisme, adresse' }), t('Ville (destination)', 'destVille'), t('Code postal (destination)', 'destCp'),
    t('Comté (destination)', 'destRegion', { placeholder: 'ex. Kent' }), t('Pays (destination)', 'destPays')];
  const arr = champDate(r.arrivee || v.depart), dep = champDate(r.depart || v.retour);
  const lireR = () => {
    const o = Object.fromEntries(champs.map(x => [x.cle, x.entree.value.trim()]));
    if (!arr.value || !dep.value || dep.value < arr.value) throw new Error('Dates d\'arrivée et de départ du Royaume-Uni incorrectes.');
    return { ...o, arrivee: arr.value, depart: dep.value };
  };
  const enregistrerR = async () => {
    let o; try { o = lireR(); } catch (e) { message(e.message, true); return false; }
    v.homeOffice = o;
    return !!(await agir('Enregistrement…', async () => { await base.enregistrerVoyage(); return true; }));
  };
  const renseignements = h('section', {}, h('h2', {}, 'Renseignements de l\'en-tête'),
    h('p', { class: 'hint' }, `Établissement : ${v.etablissement || '(à saisir dans Réglages → Voyage)'}${v.ville ? ', ' + v.ville : ''}. Ces renseignements valent pour tous les profs.`),
    h('div', { class: 'grille' }, champs.slice(0, 5).map(x => x.bloc)),
    h('div', { class: 'grille' }, h('div', {}, h('label', {}, 'Arrivée au Royaume-Uni'), arr), h('div', {}, h('label', {}, 'Départ du Royaume-Uni'), dep)),
    h('div', { class: 'grille' }, champs.slice(5).map(x => x.bloc)),
    h('p', { class: 'hint' }, 'La date et la signature du chef d\'établissement, puis le cachet de la préfecture, se mettent à la main sur le formulaire imprimé.'),
    h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: async () => { if (await enregistrerR()) message('Renseignements enregistrés.'); } }, 'Enregistrer les renseignements')));
  // 3. modèle officiel et fabrication
  const etatModele = h('p', {});
  const majModele = () => etatModele.replaceChildren(modeleHO
    ? h('span', {}, pt('vert'), ` Formulaire officiel prêt : ${modeleHO.nom}. `, h('button', { class: 'petit secondaire', onclick: async () => { modeleHO = null; await HO.oublierModele(); majModele(); } }, 'Oublier sur cet appareil'))
    : h('span', { class: 'muted' }, 'Aucun formulaire officiel choisi sur cet appareil.'));
  const fichier = h('input', { type: 'file', accept: 'application/pdf,.pdf', class: 'hidden', onchange: async () => {
    const f = fichier.files[0]; fichier.value = '';
    if (!f) return;
    const octets = new Uint8Array(await f.arrayBuffer());
    const ok = await agir('Vérification du formulaire…', async () => { await HO.verifierModele(octets); return true; });
    if (!ok) return;
    modeleHO = { octets, nom: f.name };
    await HO.garderModele(octets, f.name);
    majModele(); message('Formulaire officiel reconnu.');
  } });
  const sorties = h('div', { class: 'boutons serres' });
  const fabriquer = async () => {
    if (!modeleHO) return message('Choisissez d\'abord le formulaire officiel (PDF).', true);
    if (!formulaires.length) return message('Personne à inscrire sur le formulaire.', true);
    if (!v.etablissement) return message('Nom de l\'établissement manquant : Réglages → Voyage.', true);
    if (!(await enregistrerR())) return;
    const ent = { ...v.homeOffice, ecole: v.etablissement, ville: v.ville || '' };
    const pdfs = await agir(`Remplissage de ${formulaires.length} formulaire(s)…`, async () => {
      const out = [];
      for (const f of formulaires) out.push(await HO.remplir(modeleHO.octets, ent, f, { filigrane: filigrane() }));
      return out;
    });
    if (!pdfs) return;
    sorties.replaceChildren(...pdfs.map((o, i) => {
      const nom = `HomeOffice-formulaire-${i + 1}-sur-${pdfs.length}.pdf`, f = formulaires[i];
      return h('a', { class: 'bouton', href: URL.createObjectURL(new Blob([o], { type: 'application/pdf' })), download: nom },
        `Formulaire ${i + 1} sur ${pdfs.length} (${f.A.length + f.B.length + f.C.length} élèves, ${f.D.length} adultes)`);
    }));
    sorties.querySelector('a').click();
    message(`${pdfs.length} formulaire(s) prêt(s). Ils contiennent des données personnelles : imprimez-les, puis supprimez les fichiers. Pensez à noter l'envoi.`);
  };
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('envois'); } }, '← Courriers & docs')),
    h('h1', {}, 'Formulaire Home Office'),
    bilanHO, renseignements,
    h('section', {}, h('h2', {}, 'Fabriquer le formulaire'),
      h('p', { class: 'hint' }, 'Le formulaire officiel n\'est pas dans l\'appli : téléchargez sur gov.uk le PDF « France-UK School Trip Travel Information Form » (version 12/2023), puis choisissez-le ici. Il est gardé sur cet appareil seulement. Le remplissage se fait sur l\'appareil : rien n\'est envoyé.'),
      etatModele, fichier,
      h('div', { class: 'boutons serres' },
        h('button', { class: 'secondaire', onclick: () => fichier.click() }, modeleHO ? 'Choisir un autre formulaire…' : 'Choisir le formulaire officiel (PDF)…'),
        h('button', { onclick: fabriquer }, 'Remplir et télécharger')),
      sorties,
      h('p', { class: 'hint' }, 'Deux exemplaires (l\'original et une copie) sont présentés à la police aux frontières britannique. Le PDF reste modifiable dans un lecteur de PDF pour une correction de dernière minute.')));
  majModele();
  if (!modeleHO) HO.modeleGarde().then(m => { if (m && !modeleHO) { modeleHO = { octets: m.octets, nom: m.nom }; majModele(); } });
};

// =====================================================================
// Liste des voyageurs
// =====================================================================
// ---------- échéancier ----------
function dateEcheance(e, v) {
  if (e.date) return e.date;
  const d = new Date(v.depart + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (e.jours || 0)); return d.toISOString().slice(0, 10);
}
function etatEcheance(e, v) {
  if (e.faite) return { etat: 'vert', texte: 'faite' };
  const j = Math.ceil((new Date(dateEcheance(e, v) + 'T00:00:00Z') - Date.now()) / 864e5);
  if (j < 0) return { etat: 'rouge', texte: `dépassée de ${-j} jour(s)` };
  if (j <= 3) return { etat: 'rouge', texte: j ? `dans ${j} jour(s)` : 'aujourd\'hui' };
  if (j <= 14) return { etat: 'orange', texte: `dans ${j} jours` };
  return { etat: 'vert', texte: `dans ${j} jours` };
}
function sectionEcheances(v) {
  const liste = (v.echeances || []).filter(e => e.affichee).sort((a, b) => dateEcheance(a, v).localeCompare(dateEcheance(b, v)));
  if (!liste.length) return null;
  return h('section', {}, h('h2', {}, 'Échéancier'),
    h('ul', { class: 'liste-bilan' }, liste.map(e => { const t = etatEcheance(e, v); return h('li', {}, pt(t.etat), h('div', { style: 'flex:1' }, h('b', {}, e.libelle), h('div', { class: 'muted' }, `${fr(dateEcheance(e, v))} · ${t.texte}`)),
      h('label', { class: 'case' }, h('input', { type: 'checkbox', checked: e.faite, onchange: async ev => {
        e.faite = ev.target.checked;
        if (await agir('Enregistrement…', async () => { await base.enregistrerVoyage(); return true; })) afficher('tableau');
      } }), 'faite')); })),
    h('p', { class: 'hint' }, 'Échéances réglables dans Réglages : ajouter, modifier, choisir celles qui s\'affichent.'));
}

let derniereRecherche = '';
const ongletsEleves = actif => h('div', { class: 'onglets' },
  h('button', { class: actif === 'voyageurs' ? '' : 'secondaire', onclick: () => afficher('voyageurs') }, 'Voyageurs'),
  h('button', { class: actif === 'imports' ? '' : 'secondaire', onclick: () => afficher('imports') }, 'Imports'),
  h('button', { class: actif === 'classes' ? '' : 'secondaire', onclick: () => afficher('classes') }, 'Inscriptions'),
  h('button', { class: actif === 'verification' ? '' : 'secondaire', onclick: () => afficher('verification') }, 'Vérification'));
/** Liste compacte à gauche de la fiche, sur ordinateur. */
function listeLaterale(idCourant) {
  const recherche = h('input', { type: 'search', placeholder: 'Rechercher…', value: derniereRecherche, autocomplete: 'off' });
  const liste = h('div');
  const remplir = () => {
    derniereRecherche = recherche.value;
    const q = cle(recherche.value);
    liste.replaceChildren(...voyageurs().filter(p => !q || cle(p.nom + p.prenom).includes(q) || cle(p.prenom + p.nom).includes(q)).map(p =>
      h('a', { href: '#', class: p.id === idCourant ? 'courant' : '', onclick: e => { e.preventDefault(); afficher('fiche', { id: p.id }); } },
        pt(bilan(p, base.voyage).etat), h('span', {}, h('b', {}, p.nom), ' ', p.prenom, p.classe ? h('span', { class: 'muted' }, ` · ${p.classe}`) : null))));
  };
  recherche.addEventListener('input', remplir);
  remplir();
  setTimeout(() => { const a = liste.querySelector('a.courant'); if (a) a.scrollIntoView({ block: 'center' }); }, 0);
  return h('aside', { 'aria-label': 'Liste des voyageurs' }, recherche, liste);
}
VUES.voyageurs = (c, { filtre = 'tous' } = {}) => {
  const v = base.voyage;
  const adultesSeuls = filtre === 'adultes'; if (adultesSeuls) filtre = 'tous';
  const recherche = h('input', { type: 'search', placeholder: 'Taper quelques lettres du nom ou du prénom…', value: derniereRecherche, autocomplete: 'off' });
  const classes = [...new Set(dossiers().map(p => p.classe).filter(Boolean))].sort();
  const choixClasse = h('select', {}, h('option', { value: '' }, 'Toutes les classes'), classes.map(k => h('option', { value: k }, k)), h('option', { value: '__adultes', selected: adultesSeuls }, 'Adultes'));
  const choixEtat = h('select', {}, [['tous', 'Tous les voyageurs'], ['rouge', 'Incomplets'], ['orange', 'À surveiller'], ['vert', 'Complets'], ['desiste', 'Désistés']].map(([k, t]) => h('option', { value: k, selected: k === filtre }, t)));
  const corps = h('tbody');
  const avecEtat = h('input', { type: 'checkbox' });
  const triListe = h('select', { 'aria-label': 'Tri de la liste' }, h('option', { value: 'classe' }, 'Par classe'), h('option', { value: 'alpha' }, 'Alphabétique'));
  const COLS = [['identite', 'Pièce'], ['ast', 'AST'], ['parent', 'Parent'], ['livret', 'Livret']];
  const remplir = () => {
    derniereRecherche = recherche.value;
    const q = cle(recherche.value);
    corps.replaceChildren();
    let n = 0;
    for (const p of (choixEtat.value === 'desiste' ? dossiers().filter(p => p.desiste) : voyageurs())) {
      if (q && !cle(p.nom + p.prenom).includes(q) && !cle(p.prenom + p.nom).includes(q) && !(p.identite && cle(p.identite.nom + p.identite.prenoms).includes(q))) continue;
      if (choixClasse.value === '__adultes' ? p.statut !== 'adulte' : (choixClasse.value && p.classe !== choixClasse.value)) continue;
      const b = bilan(p, v);
      if (!['tous', 'desiste'].includes(choixEtat.value) && b.etat !== choixEtat.value) continue;
      n++;
      const parCle = Object.fromEntries(b.items.map(i => [i.cle, i.etat]));
      corps.append(h('tr', { class: 'lien', onclick: () => afficher('fiche', { id: p.id }) },
        h('td', {}, pt(b.etat)),
        h('td', {}, h('b', {}, p.nom), ' ', p.prenom),
        h('td', {}, p.statut === 'adulte' ? 'adulte' : p.classe || ''),
        h('td', { class: 'points' }, COLS.map(([k, t]) => h('span', { title: t }, pt(parCle[k] || (k === 'livret' ? null : (p.statut === 'adulte' ? null : 'rouge'))))))));
    }
    if (!n) corps.append(h('tr', {}, h('td', { colspan: 4, class: 'muted' }, base.personnes.size ? 'Aucun voyageur ne correspond.' : 'Aucun voyageur : inscrivez des élèves (onglet Inscriptions) ou photographiez la pièce d\'un nouvel élève.')));
  };
  [recherche, choixClasse, choixEtat].forEach(e => e.addEventListener('input', remplir));
  recherche.addEventListener('keydown', e => { if (e.key === 'Enter') { const premier = corps.querySelector('tr.lien'); if (premier) premier.click(); } });
  ap(c, h('h1', {}, 'Élèves et adultes'), ongletsEleves('voyageurs'),
    h('section', {}, recherche, h('div', { class: 'grille' }, h('div', {}, choixClasse), h('div', {}, choixEtat)),
      h('p', { class: 'hint' }, 'Points : global · pièce d\'identité · AST · pièce du parent · livret (si exigé). Entrée ouvre le premier dossier.'),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Nom'), h('th', {}, 'Classe'), h('th', {}, 'Pièces'))), corps),
      h('div', { class: 'boutons serres', style: 'align-items:center' },
        h('label', {}, 'Liste des élèves : '), triListe,
        h('button', { class: 'secondaire', onclick: () => exporterListe(avecEtat.checked, triListe.value === 'classe', 'pdf') }, 'Exporter en PDF'),
        h('button', { class: 'secondaire', onclick: () => exporterListe(avecEtat.checked, triListe.value === 'classe', 'xlsx') }, 'Exporter en tableur (Excel)'),
        h('label', { class: 'case' }, avecEtat, 'avec l\'état des dossiers')),
      h('div', { class: 'boutons' },
        h('button', { onclick: () => afficher('lot', { nouveau: true }) }, 'Nouvel élève : photographier sa pièce'),
        h('button', { class: 'secondaire', onclick: () => nouvelAdulte() }, 'Ajouter un adulte'),
        h('button', { class: 'secondaire', onclick: () => nouvelEleve() }, 'Élève hors des classes : à la main'))));
  remplir();
  recherche.focus();
};
/** Liste des élèves (pas les adultes ni les désistés), par classe puis alphabétique ou alphabétique global, numérotée en continu :
 *  PDF sur une page, ou tableur .xlsx (N°, Classe, Nom, Prénom, et l'état des dossiers si demandé). */
async function exporterListe(avecEtat, parClasse = true, format = 'pdf') {
  const v = base.voyage;
  const eleves = voyageurs().filter(p => p.statut === 'eleve')
    .sort((a, b) => (parClasse ? (a.classe || '~').localeCompare(b.classe || '~', 'fr', { numeric: true }) : 0) || tri(a, b));
  if (!eleves.length) return message('Aucun élève inscrit pour le moment.', true);
  const AUTRES = ['envoi', 'refaire'];
  const lignes = eleves.map(p => {
    const items = bilan(p, v).items.filter(i => !AUTRES.includes(i.cle));
    return { classe: p.classe, nom: p.nom, prenom: p.prenom, etat: { ok: items.filter(i => i.etat !== 'rouge').length, attendus: items.length } };
  });
  const jour = new Date().toISOString().slice(0, 10), suffixe = parClasse ? 'par-classe' : 'alphabetique';
  let octets, type, nom;
  if (format === 'xlsx') {
    octets = XL.classeur({ feuille: 'Élèves',
      titres: ['N°', 'Classe', 'Nom', 'Prénom', ...(avecEtat ? ['Pièces en ordre', 'Pièces attendues'] : [])],
      lignes: lignes.map((l, i) => [i + 1, l.classe || '', l.nom || '', l.prenom || '', ...(avecEtat ? [l.etat.ok, l.etat.attendus] : [])]),
      largeurs: [6, 10, 26, 22, 16, 18] });
    type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; nom = `liste-eleves-${suffixe}-${jour}.xlsx`;
  } else {
    octets = await agir('Fabrication du PDF…', () => K.listeEleves(lignes, v, { etat: avecEtat, parClasse, filigrane: filigrane() }));
    if (!octets) return;
    type = 'application/pdf'; nom = `liste-eleves-${suffixe}-${jour}.pdf`;
  }
  const a = h('a', { href: URL.createObjectURL(new Blob([octets], { type })), download: nom });
  document.body.append(a); a.click(); a.remove();
  message(`Liste de ${eleves.length} élève(s) prête. Document interne : supprimez le fichier après ${format === 'xlsx' ? 'usage' : 'impression'}.`);
}
async function nouvelAdulte() {
  const p = { id: base.nouvelId(), statut: 'adulte', nom: '', prenom: '', naissance: '', sexe: '', classe: '' };
  afficher('fiche', { id: p.id, brouillon: p });
}
async function nouvelEleve() {
  const p = { id: base.nouvelId(), statut: 'eleve', nom: '', prenom: '', naissance: '', sexe: '', classe: '' };
  afficher('fiche', { id: p.id, brouillon: p });
}

// =====================================================================
// Classes : annuaire issu de Pronote, avec la case « inscrit au voyage »
// L'annuaire n'est pas la liste des voyageurs : il sert à retrouver la classe d'un élève
// et à inscrire. Cocher crée le dossier ; décocher un élève qui a des pièces le désiste (rien n'est effacé).
// =====================================================================
const aDuContenu = p => aDesPieces(p) || !!(p.notes || (p.aRefaire || []).length);

/** Inscrit ou désinscrit un élève de l'annuaire. Renvoie true si quelque chose a changé. */
async function basculerInscription(idEntree, coche) {
  const a = structuredClone(base.annuaire);
  const e = a.eleves.find(x => x.id === idEntree);
  const existant = e.dossier ? base.personnes.get(e.dossier) : null;
  if (coche) {
    let p, quoi;
    if (existant) { p = structuredClone(existant); delete p.desiste; quoi = 'réintégré au voyage'; }
    else {
      p = { id: base.nouvelId(), statut: 'eleve', nom: e.nom, prenom: e.prenom, naissance: e.naissance, sexe: '', classe: e.classe, annuaireId: e.id, provisoire: true };
      quoi = 'inscrit depuis la liste de classe';
    }
    e.inscrit = true; e.dossier = p.id;
    return agir('Inscription…', async () => { await base.enregistrer([p], quoi, a); return true; });
  }
  if (existant && aDuContenu(existant)) {
    const pieces = piecesDe(existant);
    if (!confirm(`Des pièces ont été enregistrées pour ${existant.nom} ${existant.prenom}${pieces.length ? ' : ' + pieces.join(', ') : ' (notes ou suivi)'}.\n\nCet élève se désiste-t-il du voyage ?\n\nSon dossier est conservé et pourra être réintégré en recochant la case.`)) return false;
    const p = structuredClone(existant);
    p.desiste = { le: new Date().toISOString(), par: base.id };
    e.inscrit = false;
    return agir('Désistement…', async () => { await base.enregistrer([p], 'désistement', a); return true; });
  }
  // aucun document : le dossier vide est simplement retiré
  e.inscrit = false; e.dossier = null;
  return agir('Désinscription…', async () => { await base.enregistrer([], null, a); if (existant) await base.supprimer(existant); return true; });
}
/** Réunit les responsables de deux lignes de l'annuaire (sans doublon, numéros mis en commun). */
function reunirContacts(l1 = [], l2 = []) {
  const out = l1.map(k => ({ ...k, mobile: [...(k.mobile || [])], domicile: [...(k.domicile || [])] }));
  for (const k of l2) {
    const m = out.find(x => cle(x.prenom + x.nom) === cle(k.prenom + k.nom) && (x.lien || '') === (k.lien || ''));
    if (!m) { out.push({ ...k, mobile: [...(k.mobile || [])], domicile: [...(k.domicile || [])] }); continue; }
    for (const t of ['mobile', 'domicile']) for (const n of k[t] || []) if (!m[t].includes(n)) m[t].push(n);
    m.civilite = m.civilite || k.civilite;
    m.email = m.email || k.email || '';
    if (!(m.adresse || []).length && (k.adresse || []).length) m.adresse = [...k.adresse];
  }
  return out;
}
/** Doublons probables de l'annuaire : même nom et même premier prénom (à l'orthographe près). */
function doublonsProbables(eleves) {
  const premier = x => String(x || '').split(/[\s,]+/)[0];
  const out = [];
  for (let i = 0; i < eleves.length; i++) for (let j = i + 1; j < eleves.length; j++) {
    const x = eleves[i], y = eleves[j];
    if (P.proche(x.nom, y.nom) && P.proche(premier(x.prenom), premier(y.prenom))) out.push([x, y]);
  }
  return out;
}
/**
 * Fusionne deux lignes de l'annuaire qui désignent le même élève.
 * choix : { nom, prenom, naissance, classe, photo ('a' | 'b' | '') } ; téléphones, photo, inscription et dossier réunis sur une ligne.
 */
async function fusionnerLignes(idA, idB, choix) {
  const b = structuredClone(base.annuaire);
  const A = b.eleves.find(x => x.id === idA), B = b.eleves.find(x => x.id === idB);
  if (!A || !B || A === B) return false;
  const dA = A.dossier ? base.personnes.get(A.dossier) : null, dB = B.dossier ? base.personnes.get(B.dossier) : null;
  let dossier = dA || dB, vide = null;
  if (dA && dB && dA.id !== dB.id) {
    const pA = aDuContenu(dA), pB = aDuContenu(dB);
    if (pA && pB) { message(`Les deux lignes ont chacune un dossier avec des documents (${piecesDe(dA).join(', ') || 'notes'} / ${piecesDe(dB).join(', ') || 'notes'}) : l'appli ne fusionne pas deux dossiers. Ouvrez-les et retirez les documents en double de l'un d'eux, puis recommencez.`, true); return false; }
    dossier = pA ? dA : pB ? dB : (!dA.desiste ? dA : dB);
    vide = dossier === dA ? dB : dA;
  }
  const garde = dossier && dossier === dB ? B : A, autre = garde === A ? B : A;
  Object.assign(garde, { nom: choix.nom, prenom: choix.prenom, naissance: choix.naissance, classe: choix.classe });
  garde.contacts = reunirContacts(garde.contacts, autre.contacts);
  if (!garde.contacts.length) delete garde.contacts;
  for (const k of ['contactsLe', 'contactsModifLe']) { const v = [garde[k], autre[k]].filter(Boolean).sort().pop(); if (v) garde[k] = v; }
  garde.dossier = dossier ? dossier.id : null;
  garde.inscrit = dossier ? !dossier.desiste : !!(A.inscrit || B.inscrit);
  b.eleves = b.eleves.filter(x => x !== autre);
  // photo : celle choisie, sinon celle qui existe
  let photosMaj = null;
  const phA = base.photos[A.id], phB = base.photos[B.id];
  if (phA || phB) {
    photosMaj = { ...base.photos };
    delete photosMaj[A.id]; delete photosMaj[B.id];
    photosMaj[garde.id] = choix.photo === 'b' ? (phB || phA) : choix.photo === 'a' ? (phA || phB) : (base.photos[garde.id] || base.photos[autre.id]);
  }
  const maj = [];
  if (dossier) {
    const q = structuredClone(dossier);
    q.annuaireId = garde.id; q.classe = choix.classe;
    if (q.provisoire) Object.assign(q, { nom: choix.nom, prenom: choix.prenom, naissance: choix.naissance });
    maj.push(q);
  }
  return agir('Fusion des deux lignes…', async () => {
    await base.enregistrer(maj, 'fusion de deux lignes de l\'annuaire', b, photosMaj);
    if (vide) await base.supprimer(vide);
    return true;
  });
}
/** Désistement ou réintégration depuis la fiche (avec ou sans entrée dans l'annuaire). */
async function changerParticipation(p, participe) {
  const e = p.annuaireId && entreeAnnuaire(p.annuaireId);
  if (e && e.dossier === p.id) return basculerInscription(e.id, participe);
  const q = structuredClone(p);
  if (participe) delete q.desiste;
  else {
    if (!confirm(`${p.nom} ${p.prenom} se désiste-t-il du voyage ?\n\nSon dossier est conservé et pourra être réintégré.`)) return false;
    q.desiste = { le: new Date().toISOString(), par: base.id };
  }
  return agir('Enregistrement…', async () => { await base.enregistrer([q], participe ? 'réintégré au voyage' : 'désistement'); return true; });
}

// =====================================================================
// Imports : listes de classe (Pronote, copier-coller), fiches de l'ENT, trombinoscopes
// Tout ce qui s'importe s'importe ici, une seule fois ; le Carnet de route ne fera que lire.
// =====================================================================
/** Élève de l'annuaire correspondant à un nom lu (date de naissance si connue) ; null si aucun ou plusieurs. */
function rattacherAnnuaire(f, eleves) {
  const avecDate = e => !f.naissance || e.naissance === f.naissance;
  if (f.naissance) { const exact = eleves.find(e => P.cleEleve(e) === P.cleEleve(f)); if (exact) return exact; }
  const complet = cle(f.prenom + f.nom), inverse = cle(f.nom + f.prenom);
  const memes = eleves.filter(e => avecDate(e) && [complet, inverse].includes(cle(e.prenom + e.nom)));
  if (memes.length === 1) return memes[0];
  if (memes.length > 1) return null;
  const premier = x => String(x || '').split(/[\s,]+/)[0];
  const c = eleves.filter(e => avecDate(e) && P.proche(e.nom, f.nom) && P.proche(premier(e.prenom), premier(f.prenom)));
  return c.length === 1 ? c[0] : null;
}
const libelleAnnuaire = e => `${e.nom} ${e.prenom}${e.naissance ? ' · ' + fr(e.naissance) : ''}${e.classe ? ' · ' + e.classe : ''}`;
/** Nom lu non rattaché : la raison, et les élèves de l'annuaire à proposer en premier. */
function candidatsAnnuaire(f, eleves) {
  const complet = cle(f.prenom + f.nom), inverse = cle(f.nom + f.prenom);
  const premier = x => String(x || '').split(/[\s,]+/)[0];
  const memes = eleves.filter(e => [complet, inverse].includes(cle(e.prenom + e.nom)));
  const proches = eleves.filter(e => !memes.includes(e) && P.proche(e.nom, f.nom) && P.proche(premier(e.prenom), premier(f.prenom)));
  const tous = [...memes, ...proches];
  const detail = l => l.map(e => `${e.classe || 'classe ?'}, né(e) le ${e.naissance ? fr(e.naissance) : '?'}`).join(' ; ');
  let raison;
  if (memes.length > 1) raison = `plusieurs élèves de ce nom dans l'annuaire (${detail(memes)}) : l'appli ne choisit pas`;
  else if (memes.length === 1) raison = f.naissance && memes[0].naissance && memes[0].naissance !== f.naissance
    ? `même nom, mais date de naissance différente dans l'annuaire (${detail(memes)})` : `même nom dans l'annuaire (${detail(memes)})`;
  else if (proches.length > 1) raison = `plusieurs noms proches dans l'annuaire (${proches.map(libelleAnnuaire).join(' ; ')}) : l'appli ne choisit pas`;
  else if (proches.length === 1) raison = `nom proche dans l'annuaire : ${libelleAnnuaire(proches[0])}`;
  else raison = 'aucun élève de ce nom dans l\'annuaire';
  return { tous, raison, propose: tous.length === 1 ? tous[0] : null };
}
/** Menu de rattachement à la main d'une fiche ou d'une photo : un élève de l'annuaire, « ajouter », « ignorer ». */
function menuRattachement(f, eleves, defautSansProposition) {
  const { tous, raison, propose } = candidatsAnnuaire(f, eleves);
  const reste = [...eleves].filter(e => !tous.includes(e)).sort(tri);
  const classes = [...new Set(reste.map(e => e.classe || ''))].sort();
  const sel = h('select', { 'aria-label': `Rattacher ${f.nom} ${f.prenom}` },
    h('option', { value: '-' }, 'Ignorer'),
    h('option', { value: '+' }, 'Ajouter à l\'annuaire (nouvel élève)'),
    tous.length ? h('optgroup', { label: 'Proposés' }, tous.map(e => h('option', { value: e.id }, libelleAnnuaire(e)))) : null,
    classes.map(k => h('optgroup', { label: k ? `Classe ${k}` : 'Sans classe' }, reste.filter(e => (e.classe || '') === k).map(e => h('option', { value: e.id }, libelleAnnuaire(e))))));
  sel.value = propose ? propose.id : defautSansProposition;
  return { sel, raison, propose };
}
/** Entrée de l'annuaire d'un dossier (lien direct, sinon même date de naissance et nom proche). */
const entreeDe = p => (p.annuaireId && entreeAnnuaire(p.annuaireId)) || base.annuaire.eleves.find(e => e.naissance === p.naissance && P.proche(e.nom, p.nom) && P.proche(String(e.prenom).split(/[\s,]+/)[0], String(p.prenom).split(/[\s,]+/)[0])) || null;
const photoDe = p => { const e = entreeDe(p); return e ? base.photos[e.id] || null : null; };

VUES.imports = c => {
  const a = base.annuaire, inscrits = a.eleves.filter(e => e.inscrit);
  const carte = (titre, etat, ouverte, ...corps) => {
    const d = h('details', { class: 'carte-import', open: ouverte }, h('summary', {}, h('b', {}, titre), h('span', { class: 'muted' }, ` — ${etat}`)), ...corps);
    return d;
  };
  const montrer = d => { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  // ---- listes de classe (Pronote) : copier-coller ou fichier texte
  const apercuPronote = h('div');
  const analyserPronote = texte => {
    const { eleves, erreurs } = P.lire(texte);
    const index = new Map(a.eleves.map(e => [P.cleEleve(e), e]));
    const nouveaux = eleves.filter(e => !index.has(P.cleEleve(e)));
    const changeClasse = eleves.filter(e => index.has(P.cleEleve(e)) && e.classe && index.get(P.cleEleve(e)).classe !== e.classe);
    const parClasse = {};
    for (const e of nouveaux) parClasse[e.classe || '?'] = (parClasse[e.classe || '?'] || 0) + 1;
    apercuPronote.replaceChildren(h('div', {},
      h('h3', {}, `${eleves.length} élève(s) lu(s)`),
      erreurs.map(t => h('div', { class: 'bandeau orange' }, t)),
      h('p', {}, `${nouveaux.length} à ajouter${Object.keys(parClasse).length ? ' (' + Object.entries(parClasse).map(([k, n]) => `${k} : ${n}`).join(', ') + ')' : ''} · ${eleves.length - nouveaux.length} déjà dans l'annuaire${changeClasse.length ? ` · ${changeClasse.length} changement(s) de classe` : ''}`),
      h('div', { class: 'boutons serres' }, h('button', { disabled: !nouveaux.length && !changeClasse.length, onclick: async () => {
        const b = structuredClone(a), idx = new Map(b.eleves.map(e => [P.cleEleve(e), e]));
        const dossiersMaj = [];
        for (const e of eleves) {
          const ex = idx.get(P.cleEleve(e));
          if (!ex) { const n = { id: base.nouvelId(), nom: e.nom, prenom: e.prenom, naissance: e.naissance, classe: e.classe, inscrit: false, dossier: null }; b.eleves.push(n); idx.set(P.cleEleve(e), n); }
          else if (e.classe && ex.classe !== e.classe) {
            ex.classe = e.classe;
            const d = ex.dossier && base.personnes.get(ex.dossier);
            if (d) { const q = structuredClone(d); q.classe = e.classe; dossiersMaj.push(q); }
          }
        }
        const ok = await agir('Enregistrement de l\'annuaire…', async () => { await base.enregistrer(dossiersMaj, 'classe mise à jour (Pronote)', b); return true; });
        if (ok) { message(`${nouveaux.length} élève(s) ajouté(s) à l'annuaire. Cochez les inscrits dans l'onglet Inscriptions.`); afficher('imports'); }
      } }, `Ajouter à l'annuaire`))));
  };

  // ---- fiches de l'ENT (responsables et téléphones)
  const apercuEnt = h('div');
  const analyserEnt = fiches => {
    const lisibles = fiches.filter(f => f.nom && f.naissance);
    const illisibles = fiches.filter(f => !(f.nom && f.naissance));
    const trouves = lisibles.map(f => ({ f, e: rattacherAnnuaire(f, a.eleves) }));
    const nouveaux = trouves.filter(x => !x.e);
    const voyageurs = trouves.filter(x => x.e && x.e.inscrit).length;
    // fiches non retrouvées : menu pour choisir l'élève, l'ajouter à l'annuaire ou l'ignorer
    for (const x of nouveaux) Object.assign(x, menuRattachement(x.f, a.eleves, '+'));
    const nbContacts = lisibles.reduce((n, f) => n + f.contacts.length, 0);
    const sansPortable = lisibles.filter(f => !f.contacts.some(k => k.mobile.length));
    const parClasse = {}; for (const x of nouveaux) parClasse[x.f.classe || '?'] = (parClasse[x.f.classe || '?'] || 0) + 1;
    apercuEnt.replaceChildren(h('div', {},
      h('h3', {}, `${fiches.length} fiche(s) lue(s)`),
      h('p', {}, `${trouves.length - nouveaux.length} élève(s) retrouvé(s) dans l'annuaire, dont ${voyageurs} inscrit(s) au voyage · ${nouveaux.length} non retrouvé(s)${Object.keys(parClasse).length ? ' (' + Object.entries(parClasse).map(([k, n]) => `${k} : ${n}`).join(', ') + ')' : ''} · ${nbContacts} responsable(s)`),
      nouveaux.length ? h('div', { class: 'rattacher' }, h('h4', {}, 'Fiches sans élève correspondant dans l\'annuaire'),
        h('p', { class: 'hint' }, 'Pour chaque fiche : choisissez l\'élève de l\'annuaire (par exemple quand la date de naissance diffère entre Pronote et l\'ENT), ajoutez-la à l\'annuaire comme nouvel élève, ou ignorez-la.'),
        nouveaux.map(x => h('div', { class: 'ligne-rattacher' }, h('div', {}, h('b', {}, x.f.nom), ` ${x.f.prenom} · ${fr(x.f.naissance)} · ${x.f.classe || 'classe ?'}`, h('div', { class: 'orange-texte' }, x.propose ? x.raison + ' : élève proposé, à vérifier' : x.raison)), x.sel))) : null,
      sansPortable.length ? h('div', { class: 'bandeau orange' }, `Sans aucun portable : ${sansPortable.map(f => `${f.nom} ${f.prenom}`).join(', ')}.`) : null,
      illisibles.length ? h('div', { class: 'bandeau orange' }, `Fiche(s) non lue(s) : ${illisibles.map(f => `${f.fichier} p. ${f.page}`).join(', ')}.`) : null,
      h('details', {}, h('summary', {}, 'Voir le détail des fiches'),
        h('ul', { class: 'liste-fiches-ent' }, lisibles.map(f => h('li', {}, h('b', {}, f.nom), ` ${f.prenom} · ${fr(f.naissance)} · ${f.classe || 'classe ?'} — `,
          f.contacts.map(k => `${ENT.LIBELLE_LIEN[k.lien]} : ${k.civilite} ${k.prenom} ${k.nom}${k.mobile.length ? ' · ' + k.mobile.join(', ') : ''}${k.domicile.length ? ' · domicile ' + k.domicile.join(', ') : ''}`).join(' ; ') || 'aucun responsable')))),
      h('div', { class: 'boutons serres' }, h('button', { disabled: !lisibles.length, onclick: async () => {
        const b = structuredClone(a);
        const le = new Date().toISOString();
        let n = 0;
        for (const x of trouves) {
          const { f } = x, choix = x.e ? x.e.id : x.sel.value;
          if (choix === '-') continue;
          let e = choix === '+' ? null : b.eleves.find(y => y.id === choix);
          if (!e) { e = { id: base.nouvelId(), nom: f.nom, prenom: f.prenom, naissance: f.naissance, classe: f.classe, inscrit: false, dossier: null }; b.eleves.push(e); }
          n++;
          e.contacts = f.contacts.map(({ civilite, nom, prenom, role, lien, mobile, domicile, email, adresse }) => ({ civilite, nom, prenom, role, lien, mobile, domicile, email: email || '', adresse: adresse || [] }));
          e.contactsLe = le;
          if (!e.classe && f.classe) e.classe = f.classe;
        }
        const ok = await agir('Enregistrement chiffré de l\'annuaire…', async () => { await base.enregistrer([], null, b); return true; });
        if (ok) { message(`Responsables et téléphones enregistrés pour ${n} élève(s).`); afficher('imports'); }
      } }, 'Enregistrer dans l\'annuaire'))));
  };

  // ---- trombinoscopes (photos)
  const apercuTrombi = h('div');
  const analyserTrombi = ({ photos, sansNom }) => {
    const lues = photos.map(ph => ({ ph, e: rattacherAnnuaire(ph, a.eleves) }));
    const ok = lues.filter(x => x.e), perdues = lues.filter(x => !x.e);
    const nbInscrits = ok.filter(x => x.e.inscrit).length;
    for (const x of perdues) Object.assign(x, menuRattachement(x.ph, a.eleves, '-'));
    apercuTrombi.replaceChildren(h('div', {},
      h('h3', {}, `${photos.length + sansNom} photo(s) lue(s)`),
      h('p', {}, `${ok.length} rattachée(s) à un élève de l'annuaire, dont ${nbInscrits} inscrit(s) au voyage${sansNom ? ` · ${sansNom} sans nom lisible` : ''}`),
      perdues.length ? h('div', { class: 'bandeau orange' }, `${perdues.length} photo(s) sans élève correspondant dans l'annuaire : à rattacher à la main ci-dessous (ou importez d'abord la liste de classe ou les fiches de l'ENT).`) : null,
      perdues.length ? h('div', { class: 'rattacher' }, h('h4', {}, 'Photos à rattacher à la main'),
        h('div', { class: 'grille-photos rattacher-photos' }, perdues.map(x => h('figure', {}, h('img', { src: x.ph.vignette, alt: '' }),
          h('figcaption', {}, h('b', {}, x.ph.texte), h('div', { class: 'orange-texte' }, x.propose ? x.raison + ' : élève proposé, à vérifier' : x.raison), x.sel))))) : null,
      ok.length ? h('details', { open: true }, h('summary', {}, 'Vérifier les photos'),
        h('p', { class: 'hint' }, 'Chaque photo avec l\'élève de l\'annuaire auquel elle sera rattachée.'),
        h('div', { class: 'grille-photos' }, ok.map(({ ph, e }) => h('figure', {}, h('img', { src: ph.vignette, alt: '' }), h('figcaption', {}, h('b', {}, e.nom), ' ', e.prenom, h('span', { class: 'muted' }, ` · ${e.classe || ''}`)))))) : null,
      h('div', { class: 'boutons serres' }, h('button', { disabled: !lues.length, onclick: async () => {
        const nouvelles = { ...base.photos };
        let b = null, n = 0;
        for (const { ph, e } of ok) { nouvelles[e.id] = ph.vignette; n++; }
        for (const { ph, sel } of perdues) {
          if (sel.value === '-') continue;
          let id = sel.value;
          if (id === '+') { b = b || structuredClone(a); id = base.nouvelId(); b.eleves.push({ id, nom: ph.nom, prenom: ph.prenom, naissance: '', classe: '', inscrit: false, dossier: null }); }
          nouvelles[id] = ph.vignette; n++;
        }
        if (!n) return message('Aucune photo à enregistrer.', true);
        const fait = await agir('Enregistrement chiffré des photos…', async () => { await base.enregistrer([], null, b, nouvelles); return true; });
        if (fait) { message(`${n} photo(s) enregistrée(s).`); afficher('imports'); }
      } }, 'Enregistrer les photos'))));
  };

  // ---- zone unique : coller ou déposer, l'appli reconnaît ce qu'elle reçoit
  const annonce = h('p', { class: 'annonce-import', role: 'status' });
  const zone = h('textarea', { placeholder: 'Collez ici la liste copiée dans Pronote (avec la ligne d\'en-tête : Nom, Prénom, Né(e) le, Classe)…' });
  const cartePronote = carte('Listes de classe (Pronote)', a.eleves.length ? `${a.eleves.length} élève(s) dans l'annuaire, ${new Set(a.eleves.map(e => e.classe).filter(Boolean)).size} classe(s)` : 'aucune liste importée', !a.eleves.length,
    h('p', { class: 'hint' }, 'Dans Pronote, copiez la liste des élèves (colonnes Nom, Prénom, Né(e) le, Classe) puis collez-la dans la zone ci-dessus ; un fichier CSV ou texte convient aussi. Les imports s\'ajoutent sans doublon et ne suppriment rien.'), apercuPronote);
  const avecTel = inscrits.filter(e => (e.contacts || []).some(k => k.mobile.length)).length;
  const carteEnt = carte('Fiches de l\'ENT (responsables et téléphones)', a.eleves.some(e => e.contacts) ? `${avecTel} inscrit(s) sur ${inscrits.length} avec au moins un portable` : 'aucune fiche importée', false,
    h('p', { class: 'hint' }, 'Le PDF des fiches élèves de l\'ENT (une fiche par élève) : responsables légaux, portable et téléphone du domicile au format international (+33), courriel et adresse postale (pour préparer et envoyer les AST). Pas le numéro professionnel. Un nouvel import remplace les responsables des élèves concernés. Le lien (mère, père) est proposé d\'après la civilité.'),
    apercuEnt);
  const avecPhoto = inscrits.filter(e => base.photos[e.id]).length;
  const carteTrombi = carte('Trombinoscopes (photos)', Object.keys(base.photos).length ? `${avecPhoto} inscrit(s) sur ${inscrits.length} avec photo` : 'aucune photo importée', false,
    h('p', { class: 'hint' }, 'Le trombinoscope de Pronote en PDF (une page par classe) : chaque photo est rattachée à l\'élève de l\'annuaire dont le nom est écrit dessous, puis réduite en vignette et chiffrée. Importez d\'abord les listes de classe ou les fiches de l\'ENT.'),
    apercuTrombi);
  const carteFamilles = carte('Familles d\'accueil (voyagiste)', 'à venir', false, h('p', { class: 'hint' }, 'L\'import de la liste du voyagiste sera ajouté quand son format sera connu.'));

  const traiterFichiers = async fichiers => {
    if (!fichiers.length) return;
    const pdfs = { ent: [], trombi: [], inconnu: [] };
    for (const f of fichiers) {
      const estPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      if (!estPdf) {
        zone.value = P.decoder(new Uint8Array(await f.arrayBuffer()));
        annonce.textContent = `Reconnu : liste de classe (${f.name}).`;
        analyserPronote(zone.value); montrer(cartePronote);
        continue;
      }
      annonce.textContent = `Lecture de ${f.name}…`;
      try { pdfs[await Tr.reconnaitre(f)].push(f); } catch { pdfs.inconnu.push(f); }
    }
    const dits = [];
    if (pdfs.ent.length) {
      dits.push(`fiches de l'ENT (${pdfs.ent.map(f => f.name).join(', ')})`);
      const etat = h('p', { class: 'hint' }, 'Lecture…'); apercuEnt.replaceChildren(etat); montrer(carteEnt);
      try { const fiches = []; for (const f of pdfs.ent) fiches.push(...await ENT.lire(f, t => { etat.textContent = t; })); analyserEnt(fiches); }
      catch (e) { apercuEnt.replaceChildren(h('div', { class: 'bandeau rouge' }, 'Lecture impossible : ' + (e.message || e))); }
    }
    if (pdfs.trombi.length) {
      dits.push(`trombinoscope (${pdfs.trombi.map(f => f.name).join(', ')})`);
      const etat = h('p', { class: 'hint' }, 'Lecture…'); apercuTrombi.replaceChildren(etat); montrer(carteTrombi);
      try { const res = { photos: [], sansNom: 0 }; for (const f of pdfs.trombi) { const r = await Tr.lire(f, t => { etat.textContent = t; }); res.photos.push(...r.photos); res.sansNom += r.sansNom; } analyserTrombi(res); }
      catch (e) { apercuTrombi.replaceChildren(h('div', { class: 'bandeau rouge' }, 'Lecture impossible : ' + (e.message || e))); }
    }
    const inconnus = pdfs.inconnu.map(f => f.name);
    if (dits.length || inconnus.length) annonce.textContent = (dits.length ? `Reconnu : ${dits.join(' ; ')}.` : '') +
      (inconnus.length ? ` Non reconnu : ${inconnus.join(', ')} — ni trombinoscope ni fiches de l'ENT, rien n'est enregistré (une pièce d'identité se dépose dans « Dépôt en lot » ou dans le dossier de l'élève).` : '');
  };
  const choix = h('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain,application/pdf,.pdf', multiple: true, hidden: true, onchange: ev => { const f = [...ev.target.files]; ev.target.value = ''; traiterFichiers(f); } });
  zone.addEventListener('input', () => { if (zone.value.trim()) { annonce.textContent = 'Reconnu : liste de classe (copier-coller).'; analyserPronote(zone.value); cartePronote.open = true; } });
  const depot = h('section', { class: 'zone-depot' }, h('h2', {}, 'Coller ou déposer'),
    h('p', { class: 'hint' }, 'Collez la liste copiée dans Pronote, ou choisissez (ou glissez ici) un ou plusieurs fichiers : liste de classe (CSV, texte), trombinoscope (PDF), fiches de l\'ENT (PDF). L\'appli reconnaît ce qu\'elle reçoit et montre un aperçu avant d\'enregistrer. Les fichiers sont lus sur cet appareil, ni envoyés ni conservés : supprimez-les ensuite de l\'ordinateur.'),
    zone, choix, h('div', { class: 'boutons serres' }, h('button', { onclick: () => choix.click() }, 'Choisir des fichiers…')), annonce);
  depot.addEventListener('dragover', ev => { ev.preventDefault(); depot.classList.add('survol'); });
  depot.addEventListener('dragleave', () => depot.classList.remove('survol'));
  depot.addEventListener('drop', ev => { ev.preventDefault(); depot.classList.remove('survol'); traiterFichiers([...ev.dataTransfer.files]); });

  ap(c, h('h1', {}, 'Élèves et adultes'), ongletsEleves('imports'), depot,
    h('section', {}, h('h2', {}, 'Imports'), cartePronote, carteEnt, carteTrombi, carteFamilles));
};

// ---------- santé et repas (saisis avant le départ ; servent à la répartition dans les familles) ----------
const REGIMES = [['', 'Aucun'], ['sans porc', 'Sans porc'], ['sans viande', 'Sans viande']];
function sectionSante(p, sauver) {
  const s0 = p.sante || {};
  const pai = h('input', { type: 'checkbox', checked: !!s0.pai }), paiT = h('input', { type: 'text', value: s0.paiTraitement || '', placeholder: 'Traitement du sac PAI (ex. Ventoline : asthme)' });
  const all = h('input', { type: 'checkbox', checked: !!s0.allergie }), allT = h('input', { type: 'text', value: s0.allergies || '', placeholder: 'Lesquelles (ex. arachides, fruits à coque)' });
  const regime = h('select', {}, REGIMES.map(([k, t]) => h('option', { value: k, selected: (s0.regime || '') === k }, t)));
  const options = (base.voyage.santeOptions || []).map(o => ({ o, c: h('input', { type: 'checkbox', checked: (s0.options || []).includes(o) }) }));
  const anciennes = (s0.options || []).filter(o => !(base.voyage.santeOptions || []).includes(o));
  return h('section', {}, h('h2', {}, 'Santé et repas'),
    h('p', { class: 'hint' }, 'D\'après la fiche sanitaire : seulement ce qui sert au voyage. Données sensibles, chiffrées, visibles des seuls adultes du voyage, effacées après le voyage. Seul le régime alimentaire est noté, jamais la religion.'),
    h('label', { class: 'case' }, pai, h('b', {}, 'PAI'), ' (projet d\'accueil individualisé)'), paiT,
    h('label', { class: 'case' }, all, h('b', {}, 'Allergie alimentaire')), allT,
    h('label', {}, 'Régime'), regime,
    options.length ? h('div', { class: 'options-sante' }, options.map(({ o, c }) => h('label', { class: 'case' }, c, o))) : null,
    anciennes.length ? h('p', { class: 'hint' }, `Aussi coché (élément retiré de la liste) : ${anciennes.join(', ')}.`) : null,
    estAdmin() ? h('p', { class: 'hint' }, 'D\'autres éléments à cocher (sans gluten, traitement pendant le voyage…) s\'ajoutent dans Réglages → Santé et repas.') : null,
    h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => {
      if (pai.checked && !paiT.value.trim()) return message('Indiquez le traitement du sac PAI.', true);
      if (all.checked && !allT.value.trim()) return message('Indiquez les allergies alimentaires.', true);
      p.sante = { pai: pai.checked, paiTraitement: pai.checked ? paiT.value.trim() : '', allergie: all.checked, allergies: all.checked ? allT.value.trim() : '',
        regime: regime.value, options: [...options.filter(x => x.c.checked).map(x => x.o), ...anciennes] };
      sauver('santé et repas');
    } }, 'Enregistrer')));
}
/** Pastilles santé et repas (fiche, listes). */
const pastillesSante = p => { const s0 = p.sante || {}; return [s0.pai ? 'PAI' : null, s0.allergie ? 'Allergie' : null, s0.regime ? s0.regime[0].toUpperCase() + s0.regime.slice(1) : null, ...(s0.options || [])].filter(Boolean); };

// ---------- responsables (annuaire, importés de l'ENT ou saisis), téléphone de l'élève, remarques ----------
const libelleTel = (n, t) => h('a', { class: 'bouton secondaire', href: ENT.lienTel(n) }, `☎ ${n}`, h('span', { class: 'muted' }, ` ${t}`));
function sectionContacts(p) {
  const ea = entreeDe(p);
  const contacts = (ea && ea.contacts) || [];
  const tel = h('input', { type: 'tel', value: p.telephone || '', placeholder: '06 12 34 56 78' });
  const rem = h('textarea', { rows: 2, placeholder: 'Ex. mal des transports : place à l\'avant du car' }); rem.value = p.remarques || '';
  // édition des responsables
  const lignes = [];
  const ligne = k => {
    const lien = h('select', {}, Object.entries(ENT.LIBELLE_LIEN).map(([x, t]) => h('option', { value: x, selected: (k.lien || 'mere') === x }, t)));
    const civ = h('select', {}, ['', 'Mme', 'M.'].map(x => h('option', { value: x, selected: (k.civilite || '') === x }, x || '—')));
    const pre = h('input', { type: 'text', value: k.prenom || '', placeholder: 'Prénom' }), nom = h('input', { type: 'text', value: k.nom || '', placeholder: 'NOM' });
    const mob = h('input', { type: 'tel', value: (k.mobile || []).join(', '), placeholder: 'Portable' }), dom = h('input', { type: 'tel', value: (k.domicile || []).join(', '), placeholder: 'Domicile' });
    const mail = h('input', { type: 'email', value: k.email || '', placeholder: 'Courriel' });
    const adr = h('textarea', { rows: 3, placeholder: 'Adresse, une ligne par ligne du courrier (n° et voie, puis code postal et commune)' }); adr.value = (k.adresse || []).join('\n');
    const suppr = h('input', { type: 'checkbox' });
    const l = { k, lien, civ, pre, nom, mob, dom, mail, adr, suppr };
    lignes.push(l);
    return h('div', { class: 'ligne-contact' }, h('div', { class: 'grille' }, h('div', {}, h('label', {}, 'Lien'), lien), h('div', {}, h('label', {}, 'Civilité'), civ), h('div', {}, h('label', {}, 'Prénom'), pre), h('div', {}, h('label', {}, 'Nom'), nom),
      h('div', {}, h('label', {}, 'Portable'), mob), h('div', {}, h('label', {}, 'Domicile'), dom), h('div', {}, h('label', {}, 'Courriel'), mail), h('div', {}, h('label', {}, 'Adresse postale'), adr)),
      k.nom || k.prenom ? h('label', { class: 'case' }, suppr, 'Retirer ce responsable') : null);
  };
  const numeros = (texte, quoi) => {
    const out = [];
    for (const x of texte.split(/[,;\/]/).map(t => t.trim()).filter(Boolean)) {
      const n = ENT.enInternational(x);
      if (!n) throw new Error(`Numéro illisible (${quoi}) : ${x}. Format attendu : 06 12 34 56 78, +33 6 12 34 56 78 ou +44 7700 900123.`);
      out.push(n);
    }
    return out;
  };
  const edition = h('details', {}, h('summary', {}, contacts.length ? 'Corriger ou compléter les responsables' : 'Saisir les responsables à la main'),
    h('p', { class: 'hint' }, 'Les numéros sont convertis au format international (+33, +44). Courriel et adresse servent à préparer et envoyer l\'AST. Un nouvel import des fiches de l\'ENT remplace cette saisie.'),
    contacts.map(ligne), ligne({}),
    h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: async () => {
      let nouveaux;
      try {
        nouveaux = lignes.filter(l => !l.suppr.checked && (l.nom.value.trim() || l.pre.value.trim() || l.mob.value.trim() || l.dom.value.trim() || l.mail.value.trim() || l.adr.value.trim())).map(l => {
          const email = l.mail.value.trim().toLowerCase();
          if (email && !/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(email)) throw new Error(`Courriel illisible : ${email}.`);
          return { civilite: l.civ.value, prenom: l.pre.value.trim(), nom: l.nom.value.trim().toUpperCase(), role: l.k.role || 'saisi à la main', lien: l.lien.value,
            mobile: numeros(l.mob.value, 'portable'), domicile: numeros(l.dom.value, 'domicile'), email, adresse: l.adr.value.split('\n').map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean) };
        });
      } catch (e) { return message(e.message, true); }
      const a = structuredClone(base.annuaire);
      let e = ea && a.eleves.find(x => x.id === ea.id);
      let q = null;
      if (!e) { e = { id: base.nouvelId(), nom: p.nom, prenom: p.prenom, naissance: p.naissance, classe: p.classe, inscrit: !p.desiste, dossier: p.id }; a.eleves.push(e); q = structuredClone(base.personnes.get(p.id)); q.annuaireId = e.id; }
      e.contacts = nouveaux; e.contactsLe = e.contactsLe || new Date().toISOString(); e.contactsModifLe = new Date().toISOString();
      const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer(q ? [q] : [], q ? 'rattaché à l\'annuaire' : null, a); return true; });
      if (ok) { message('Responsables enregistrés.'); afficher('fiche', { id: p.id }); }
    } }, 'Enregistrer les responsables')));
  return h('section', {}, h('h2', {}, 'Responsables, téléphones et remarques'),
    contacts.length
      ? [h('p', { class: 'hint' }, ea.contactsModifLe ? `Modifiés à la main le ${fr(ea.contactsModifLe.slice(0, 10))}.` : `Importés de l'ENT le ${fr(ea.contactsLe.slice(0, 10))}. Lien proposé d'après la civilité.`),
        contacts.map(k => h('div', { class: 'contact-ent' }, h('div', {}, h('b', {}, ENT.LIBELLE_LIEN[k.lien] || 'Contact'), ` : ${k.civilite} ${k.prenom} `, h('b', {}, k.nom), k.role && !/responsable|saisi/i.test(k.role) ? ` (${k.role})` : ''),
          h('div', { class: 'boutons serres' }, [...k.mobile.map(n => libelleTel(n, 'portable')), ...k.domicile.map(n => libelleTel(n, 'domicile'))]),
          k.email ? h('div', {}, '✉ ', h('a', { href: 'mailto:' + k.email }, k.email)) : null,
          (k.adresse || []).length ? h('div', { class: 'muted' }, k.adresse.join(', ')) : null))]
      : h('p', { class: 'muted' }, 'Aucun responsable : importez les fiches de l\'ENT (Élèves → Imports) ou saisissez-les ci-dessous.'),
    edition,
    h('div', { class: 'contact-ent' }, h('label', {}, `Téléphone de ${p.prenom || 'l\'élève'}`), tel, p.telephone ? h('div', { class: 'boutons serres' }, libelleTel(p.telephone, 'élève')) : null),
    h('label', {}, 'Remarques'), rem,
    h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: async () => {
      let t = '';
      if (tel.value.trim()) { t = ENT.enInternational(tel.value); if (!t) return message('Téléphone de l\'élève illisible. Format attendu : 06 12 34 56 78 ou +33 6 12 34 56 78.', true); }
      const q = structuredClone(base.personnes.get(p.id));
      q.telephone = t; q.remarques = rem.value.trim();
      const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer([q], 'téléphone et remarques'); return true; });
      if (ok) { message('Enregistré.'); afficher('fiche', { id: p.id }); }
    } }, 'Enregistrer le téléphone et les remarques')));
}

// =====================================================================
// Inscriptions : l'annuaire des classes avec les cases « inscrit »
// =====================================================================
let filtreClasses = { classe: '', vue: 'tous', q: '' };
VUES.classes = c => {
  const a = base.annuaire;
  // ---- annuaire
  const classes = [...new Set(a.eleves.map(e => e.classe).filter(Boolean))].sort();
  const recherche = h('input', { type: 'search', placeholder: 'Rechercher un élève…', value: filtreClasses.q, autocomplete: 'off' });
  const choixClasse = h('select', {}, h('option', { value: '' }, 'Toutes les classes'), classes.map(k => h('option', { value: k, selected: k === filtreClasses.classe }, k)));
  const choixVue = h('select', {}, [['tous', 'Tous les élèves'], ['inscrits', 'Inscrits'], ['non', 'Non inscrits']].map(([k, t]) => h('option', { value: k, selected: k === filtreClasses.vue }, t)));
  const corps = h('tbody'), resume = h('p', { class: 'hint' });
  const remplir = () => {
    filtreClasses = { classe: choixClasse.value, vue: choixVue.value, q: recherche.value };
    const q = cle(recherche.value);
    corps.replaceChildren();
    const liste = [...a.eleves].sort(tri).filter(e => (!choixClasse.value || e.classe === choixClasse.value)
      && (choixVue.value === 'tous' || (choixVue.value === 'inscrits') === !!e.inscrit)
      && (!q || cle(e.nom + e.prenom).includes(q) || cle(e.prenom + e.nom).includes(q)));
    for (const e of liste) {
      const d = e.dossier && base.personnes.get(e.dossier);
      const caseI = h('input', { type: 'checkbox', checked: e.inscrit, 'aria-label': `Inscrit : ${e.nom} ${e.prenom}`, onchange: async () => {
        const ok = await basculerInscription(e.id, caseI.checked);
        if (!ok) caseI.checked = !caseI.checked; else afficher('classes');
      } });
      const etat = !d ? h('span', { class: 'muted' }, '—')
        : d.desiste ? h('span', { class: 'muted' }, 'désisté (dossier conservé)')
          : h('a', { href: '#', onclick: ev => { ev.preventDefault(); afficher('fiche', { id: d.id }); } }, pt(bilan(d, base.voyage).etat), ' ', aDesPieces(d) ? piecesDe(d).join(', ') : 'aucun document');
      corps.append(h('tr', {}, h('td', {}, caseI), h('td', {}, h('b', {}, e.nom), ' ', e.prenom, e.contacts && e.contacts.length ? h('span', { class: 'muted', title: 'Responsables importés de l\'ENT' }, ` · ☎ ${e.contacts.length}`) : null, base.photos[e.id] ? h('span', { class: 'muted', title: 'Photo importée du trombinoscope' }, ' · 📷') : null), h('td', {}, fr(e.naissance)), h('td', {}, e.classe), h('td', {}, etat)));
    }
    if (!liste.length) corps.append(h('tr', {}, h('td', { colspan: 5, class: 'muted' }, a.eleves.length ? 'Aucun élève ne correspond.' : 'Annuaire vide : importez les listes de classe dans l\'onglet Imports.')));
    const parClasse = classes.map(k => { const l = a.eleves.filter(e => e.classe === k); return `${k} : ${l.filter(e => e.inscrit).length} inscrit(s) sur ${l.length}`; });
    resume.textContent = parClasse.join(' · ');
  };
  [recherche, choixClasse, choixVue].forEach(x => x.addEventListener('input', remplir));

  ap(c, h('h1', {}, 'Élèves et adultes'), ongletsEleves('classes'),
    h('section', {}, h('h2', {}, 'Annuaire des classes'),
      h('p', { class: 'hint' }, 'Ce n\'est pas la liste des voyageurs. Cochez « inscrit » pour les élèves qui partent : leur dossier est créé avec le nom de Pronote, provisoire jusqu\'à la lecture de leur pièce d\'identité, qui fait foi.'),
      recherche, h('div', { class: 'grille' }, h('div', {}, choixClasse), h('div', {}, choixVue)), resume,
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Inscrit'), h('th', {}, 'Nom (Pronote)'), h('th', {}, 'Né(e) le'), h('th', {}, 'Classe'), h('th', {}, 'Dossier'))), corps)),
    a.eleves.length > 1 ? sectionFusion(a) : null,
    a.eleves.length && estAdmin() ? h('section', {}, h('h2', {}, 'Fin de la collecte'),
      h('p', { class: 'hint' }, 'L\'annuaire contient des élèves qui ne partent pas (avec leurs responsables, téléphones et photos s\'ils ont été importés). Quand la liste des voyageurs ne bougera plus (au plus tard au départ), retirez les élèves non inscrits : les inscrits restent, avec leurs téléphones et photos, qui servent pendant le voyage. Après le voyage, effacez l\'annuaire : les dossiers ne sont pas touchés, la recherche de classe, les téléphones et les photos disparaissent.'),
      h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', disabled: !a.eleves.some(e => !e.inscrit), onclick: async () => {
        const n = a.eleves.filter(e => !e.inscrit).length;
        if (!confirm(`Retirer de l'annuaire les ${n} élève(s) non inscrit(s), avec leurs responsables, téléphones et photos ?\n\nLes inscrits restent, avec leurs téléphones.`)) return;
        const b = structuredClone(a); b.eleves = b.eleves.filter(e => e.inscrit);
        const gardees = Object.fromEntries(Object.entries(base.photos).filter(([id]) => b.eleves.some(e => e.id === id)));
        const photosMaj = Object.keys(gardees).length !== Object.keys(base.photos).length ? gardees : null;
        if (await agir('Enregistrement chiffré de l\'annuaire…', async () => { await base.enregistrer([], null, b, photosMaj); return true; })) { message(`${n} élève(s) non inscrit(s) retiré(s) de l'annuaire.`); afficher('classes'); }
      } }, 'Retirer les non-inscrits'), h('button', { class: 'danger', onclick: async () => {
        if (!confirm('Effacer tout l\'annuaire des classes, téléphones des responsables et photos compris ? Les dossiers ne sont pas touchés.')) return;
        if (await agir('Effacement…', async () => { await base.effacerAnnuaire(); return true; })) { message('Annuaire effacé.'); afficher('classes'); }
      } }, 'Effacer l\'annuaire'))) : null);
  remplir();
};

/** Inscriptions : fusionner deux lignes de l'annuaire qui désignent le même élève. */
function sectionFusion(a) {
  const tries = [...a.eleves].sort(tri);
  const menu = libelle => h('select', { 'aria-label': libelle }, h('option', { value: '' }, '— choisir —'), tries.map(e => h('option', { value: e.id }, libelleAnnuaire(e))));
  const selA = menu('Première ligne'), selB = menu('Seconde ligne');
  const detail = h('div');
  const doublons = doublonsProbables(a.eleves);
  const dossierDe = e => e.dossier && base.personnes.get(e.dossier);
  const resumeLigne = e => {
    const d = dossierDe(e);
    return [e.inscrit ? 'inscrit' : 'non inscrit', d ? (d.desiste ? 'dossier (désisté)' : aDesPieces(d) ? `dossier : ${piecesDe(d).join(', ')}` : 'dossier vide') : 'pas de dossier',
      e.contacts && e.contacts.length ? `☎ ${e.contacts.length} responsable(s)` : 'pas de responsable', base.photos[e.id] ? '📷 photo' : 'pas de photo'].join(' · ');
  };
  const montrer = () => {
    detail.replaceChildren();
    const A = a.eleves.find(e => e.id === selA.value), B = a.eleves.find(e => e.id === selB.value);
    if (!A || !B) return;
    if (A === B) return detail.append(h('p', { class: 'orange-texte' }, 'Choisissez deux lignes différentes.'));
    const radios = [];
    const choixDe = (cleC, titre, va, vb, aff = v => v || '(vide)') => {
      if ((va || '') === (vb || '')) return { valeur: () => va || '', noeud: null };
      const nom = 'fus-' + cleC;
      const ra = h('input', { type: 'radio', name: nom, value: 'a', checked: !!va || !vb }), rb = h('input', { type: 'radio', name: nom, value: 'b', checked: !va && !!vb });
      radios.push(ra, rb);
      return { valeur: () => rb.checked ? vb || '' : va || '', noeud: h('div', { class: 'choix-fusion' }, h('b', {}, titre), h('label', { class: 'case' }, ra, aff(va)), h('label', { class: 'case' }, rb, aff(vb))) };
    };
    const cN = choixDe('nom', 'Nom', A.nom, B.nom), cP = choixDe('prenom', 'Prénom(s)', A.prenom, B.prenom);
    const cD = choixDe('naissance', 'Date de naissance', A.naissance, B.naissance, v => v ? fr(v) : '(vide)'), cC = choixDe('classe', 'Classe', A.classe, B.classe);
    let cPh = { valeur: () => '', noeud: null };
    if (base.photos[A.id] && base.photos[B.id] && base.photos[A.id] !== base.photos[B.id]) {
      const ra = h('input', { type: 'radio', name: 'fus-photo', value: 'a', checked: true }), rb = h('input', { type: 'radio', name: 'fus-photo', value: 'b' });
      cPh = { valeur: () => rb.checked ? 'b' : 'a', noeud: h('div', { class: 'choix-fusion' }, h('b', {}, 'Photo'),
        h('label', { class: 'case' }, ra, h('img', { src: base.photos[A.id], alt: 'Photo de la première ligne', class: 'vignette-fusion' })),
        h('label', { class: 'case' }, rb, h('img', { src: base.photos[B.id], alt: 'Photo de la seconde ligne', class: 'vignette-fusion' }))) };
    }
    const dA = dossierDe(A), dB = dossierDe(B);
    const bloque = dA && dB && dA.id !== dB.id && aDuContenu(dA) && aDuContenu(dB);
    const choix = [cN, cP, cD, cC, cPh].map(x => x.noeud).filter(Boolean);
    detail.append(...[
      h('ul', { class: 'hint' }, h('li', {}, h('b', {}, '1re ligne : '), resumeLigne(A)), h('li', {}, h('b', {}, '2e ligne : '), resumeLigne(B))),
      choix.length ? h('p', {}, 'Ce qui diffère entre les deux lignes : cochez ce qu\'il faut garder.') : h('p', { class: 'hint' }, 'Nom, prénom, date de naissance et classe identiques.'),
      ...choix,
      h('p', { class: 'hint' }, 'Les responsables et leurs téléphones sont réunis (sans doublon), ainsi que la photo, l\'inscription et le dossier. ' + (dA && dB && dA.id !== dB.id && !bloque ? 'Le dossier vide est supprimé. ' : '') + 'L\'autre ligne est supprimée.'),
      bloque ? h('div', { class: 'bandeau orange' }, 'Les deux lignes ont chacune un dossier avec des documents : fusion impossible. Retirez d\'abord les documents en double de l\'un des deux dossiers.') : null,
      h('div', { class: 'boutons serres' }, h('button', { disabled: bloque, onclick: async () => {
        const c = { nom: cN.valeur(), prenom: cP.valeur(), naissance: cD.valeur(), classe: cC.valeur(), photo: cPh.valeur() };
        if (!confirm(`Fusionner les deux lignes en une seule :\n${c.nom} ${c.prenom}, né(e) le ${c.naissance ? fr(c.naissance) : '?'}, classe ${c.classe || '?'} ?\n\nL'autre ligne sera supprimée.`)) return;
        if (await fusionnerLignes(A.id, B.id, c)) { message('Lignes fusionnées.'); afficher('classes'); }
      } }, 'Fusionner les deux lignes'))].filter(Boolean));
  };
  [selA, selB].forEach(x => x.addEventListener('input', montrer));
  return h('section', {}, h('details', { open: doublons.length > 0 }, h('summary', {}, h('b', {}, 'Fusionner deux lignes (doublon)'), doublons.length ? h('span', { class: 'muted' }, ` — ${doublons.length} doublon(s) probable(s)`) : null),
    h('p', { class: 'hint' }, 'Quand un même élève figure deux fois dans l\'annuaire (date de naissance différente entre Pronote et l\'ENT, classe renommée d\'une année sur l\'autre, faute de saisie) : choisissez les deux lignes, gardez la bonne date de naissance et la bonne classe ; téléphones, photo, inscription et dossier sont réunis sur une seule ligne.'),
    doublons.length ? h('div', { class: 'boutons serres' }, doublons.map(([x, y]) => h('button', { class: 'secondaire', onclick: () => { selA.value = x.id; selB.value = y.id; montrer(); } }, `${x.nom} ${x.prenom} (${x.classe || '?'} / ${y.classe || '?'})`))) : null,
    h('div', { class: 'grille' }, h('div', {}, h('label', {}, 'Première ligne'), selA), h('div', {}, h('label', {}, 'Seconde ligne'), selB)),
    detail));
}

// =====================================================================
// Courrier aux familles (PDF) : la pièce que chaque élève doit emporter
// =====================================================================
const pourCourrier = p => ({ ...p, autresValables: Pi.autres(p, 'identite').filter(x => !x.invalide) });
/** Ce qui manque au dossier, formulé pour les familles (les éléments internes sont omis). */
function manquePourFamille(p) {
  const out = [];
  for (const i of bilan(p, base.voyage).items) {
    if (i.etat !== 'rouge') continue;
    if (i.cle === 'identite') out.push(/fournir/.test(i.texte) ? 'la pièce d\'identité de l\'élève (carte d\'identité ou passeport), valable jusqu\'au retour du voyage' : 'une pièce d\'identité de l\'élève valable jusqu\'au retour du voyage (celle reçue ne convient pas)');
    else if (i.cle === 'ast') out.push(/fournir/.test(i.texte) ? 'l\'autorisation de sortie du territoire (formulaire Cerfa 15646), remplie et signée' : `l'autorisation de sortie du territoire, à refaire (${i.texte})`);
    else if (i.cle === 'parent') out.push('la copie de la pièce d\'identité du parent signataire de l\'autorisation de sortie du territoire');
    else if (i.cle === 'livret') out.push('la copie du livret de famille (le parent signataire ne porte pas le même nom que l\'enfant)');
    else if (i.cle === 'ceam') out.push(/fournir/.test(i.texte) ? 'la carte européenne d\'assurance maladie (CEAM) de l\'élève, valable jusqu\'au retour' : `une carte européenne d'assurance maladie valable jusqu'au retour (${i.texte})`);
    else if (i.cle.startsWith('doc-')) out.push(i.libelle.charAt(0).toLowerCase() + i.libelle.slice(1));
    else if (i.cle === 'refaire') out.push(`document à refaire : ${i.texte}`);
  }
  return out;
}
const filigrane = () => enDemo() ? 'DÉMONSTRATION' : null;
async function telechargerPdf(liste, modele, nomFichier) {
  const octets = await agir(`Fabrication du PDF (${liste.length} page(s))…`, () => K.fabriquer(liste, base.voyage, modele, { filigrane: filigrane() }));
  if (!octets) return;
  const a = h('a', { href: URL.createObjectURL(new Blob([octets], { type: 'application/pdf' })), download: nomFichier });
  document.body.append(a); a.click(); a.remove();
  message(`PDF prêt (${liste.length} page(s)). Il contient des données personnelles : imprimez-le puis supprimez le fichier.`);
}
async function telechargerCourrier(liste, nomFichier) {
  const avec = liste.filter(p => p.identite);
  if (!avec.length) return message('Aucun élève de cette sélection n\'a de pièce retenue.', true);
  await telechargerPdf(avec.map(pourCourrier), { ...K.MODELE_DEFAUT, ...(base.voyage.courrier || {}) }, nomFichier);
}
async function telechargerRelance(liste, nomFichier) {
  const avec = liste.map(p => ({ ...p, manque: manquePourFamille(p) })).filter(p => p.manque.length);
  if (!avec.length) return message('Aucun document ne manque dans cette sélection.', true);
  await telechargerPdf(avec, { ...K.RELANCE_DEFAUT, ...(base.voyage.courrierRelance || {}) }, nomFichier);
}
VUES.courrier = (c, { modele = 'piece' } = {}) => {
  const relance = modele === 'relance';
  const defaut = relance ? K.RELANCE_DEFAUT : K.MODELE_DEFAUT, cleTexte = relance ? 'courrierRelance' : 'courrier';
  const m = { ...defaut, ...(base.voyage[cleTexte] || {}) };
  const titre = h('input', { type: 'text', value: m.titre });
  const corps = h('textarea', { value: m.corps, style: 'min-height:340px' });
  const signature = h('input', { type: 'text', value: m.signature });
  const eleves = voyageurs().filter(p => p.statut === 'eleve');
  const classes = [...new Set(eleves.map(p => p.classe).filter(Boolean))].sort();
  const choix = h('select', {}, h('option', { value: '' }, 'Tous les élèves'), classes.map(k => h('option', { value: k }, `Classe ${k}`)));
  const plusieurs = h('input', { type: 'checkbox' });
  const info = h('p', { class: 'hint' });
  const selection = () => eleves.filter(p => (!choix.value || p.classe === choix.value) && (relance || !plusieurs.checked || Pi.autres(p, 'identite').some(x => !x.invalide)));
  const majInfo = () => {
    const l = selection();
    if (relance) { const n = l.filter(p => manquePourFamille(p).length).length; info.textContent = `${n} courrier(s) de relance (dossiers auxquels il manque au moins un document)`; return; }
    const sans = l.filter(p => !p.identite);
    info.textContent = `${l.length - sans.length} courrier(s)` + (sans.length ? ` · sans pièce retenue, donc sans courrier : ${sans.map(nomComplet).join(', ')}` : '');
  };
  [choix, plusieurs].forEach(x => x.addEventListener('input', majInfo));
  const nomF = () => `${relance ? 'relance' : 'courrier-pieces'}-${choix.value ? choix.value.replace(/\W+/g, '') : 'tous'}.pdf`;
  ap(c, h('h1', {}, 'Courrier aux familles'),
    h('div', { class: 'boutons serres', style: 'margin-bottom:12px' },
      h('button', { class: relance ? 'secondaire' : '', onclick: () => afficher('courrier', { modele: 'piece' }) }, 'Pièce à emporter'),
      h('button', { class: relance ? '' : 'secondaire', onclick: () => afficher('courrier', { modele: 'relance' }) }, 'Relance : documents manquants')),
    h('section', {}, h('h2', {}, 'Fabriquer le PDF'),
      h('p', {}, relance ? 'Une page par élève dont le dossier est incomplet, avec la liste de ce qui manque, formulée pour les familles.' : 'Une page par élève : la pièce retenue, celle qu\'il doit emporter, et la liste des autres pièces reçues qui ne serviront pas.'),
      h('div', { class: 'grille' }, h('div', {}, choix), relance ? null : h('label', { class: 'case' }, plusieurs, 'Seulement les élèves qui ont fourni plusieurs pièces')), info,
      h('div', { class: 'boutons serres' }, h('button', { onclick: () => (relance ? telechargerRelance : telechargerCourrier)(selection(), nomF()) }, 'Télécharger le PDF'))),
    h('section', {}, h('h2', {}, 'Texte du courrier'),
      h('p', { class: 'hint' }, relance
        ? `Champs remplacés pour chaque élève : ${K.CHAMPS_RELANCE}. Le paragraphe {manque} devient la liste des documents manquants. Paragraphes séparés par une ligne vide.`
        : `Champs remplacés pour chaque élève : ${K.CHAMPS_MODELE}. Le paragraphe {piece} est remplacé par l'encadré de la pièce à emporter. Paragraphes séparés par une ligne vide.`),
      h('label', {}, 'Titre'), titre, h('label', {}, 'Texte'), corps, h('label', {}, 'Signature'), signature,
      h('div', { class: 'boutons serres' },
        h('button', { onclick: async () => {
          base.voyage[cleTexte] = { titre: titre.value.trim(), corps: corps.value, signature: signature.value.trim() };
          if (await agir('Enregistrement…', async () => { await base.enregistrerVoyage(); return true; })) message('Texte enregistré pour tous les profs.');
        } }, 'Enregistrer le texte'),
        h('button', { class: 'secondaire', onclick: () => { titre.value = defaut.titre; corps.value = defaut.corps; signature.value = defaut.signature; message('Texte proposé remis : enregistrez pour le garder.'); } }, 'Revenir au texte proposé'))));
  majInfo();
};

// =====================================================================
// Vérification des dossiers (écran pour ordinateur, tableau et fiches PDF)
// =====================================================================
const TYPE_COURT = { TD1: 'CNI', FRCNI: 'CNI anc.', TD3: 'Passeport', TD2: 'Titre', manuel: 'Pièce' };
let ordreVerif = 'classe', filtreVerif = { classe: '', vue: 'tous' };
/**
 * Ce qu'on contrôle pour un voyageur (écran et tableau PDF). Chaque case : { l1, l2 (seconde ligne, facultative),
 * alerte (null, 'orange' ou 'rouge') et info (le détail, au survol à l'écran) }. Les manques ne prennent pas de place :
 * un signe d'attention seul, le texte dans « info ».
 */
const CASES_CONTROLE = [['nom', 'Nom, prénoms (pièce)'], ['classe', 'Classe'], ['naissance', 'Né(e) le'], ['piece', 'Pièce'], ['numero', 'N° de la pièce'],
  ['expire', 'Expire, délivrée'], ['ast', 'AST : signataire, fin'], ['parent', 'Parent signataire'], ['livret', 'Livret'], ['ceam', 'CEAM'], ['docs', 'Autres']];
function ligneControle(p) {
  const v = base.voyage, b = bilan(p, v), id = p.identite, a = p.ast, sg = signataire(p);
  const item = k => b.items.find(i => i.cle === k);
  const alerteDe = k => { const i = item(k); return i && i.etat !== 'vert' ? i.etat : null; };
  const infoDe = k => { const i = item(k); return i ? `${i.libelle} : ${i.texte}` : ''; };
  const docsDemandes = (v.documents || []).filter(d => d.actif && (d.pour === 'tous' || (d.pour || 'eleves') === (p.statut === 'eleve' ? 'eleves' : 'adultes')));
  const eleve = p.statut === 'eleve', vide = { l1: '—', muet: true };
  const manque = k => ({ l1: '', alerte: alerteDe(k) || 'rouge', info: infoDe(k) || 'à fournir' });
  const c = {
    nom: id ? { l1: id.nom, l2: id.prenoms || '' } : { l1: p.nom, l2: `${p.prenom || ''} (provisoire)`, alerte: 'orange', info: 'Aucune pièce retenue : nom de la liste de classe' },
    classe: { l1: eleve ? (p.classe || '—') : 'adulte' },
    naissance: { l1: fr(id ? id.naissance : p.naissance) },
    piece: id ? { l1: TYPE_COURT[id.format] || (id.piece === 'P' ? 'Passeport' : 'CNI'), l2: id.nationalite && id.nationalite !== 'FRA' ? id.nationalite : '' } : manque('identite'),
    numero: id ? { l1: id.numero || '?', mono: true } : vide,
    expire: id ? (() => {
      // 2e ligne : date de délivrance (comme pour le parent) ; ⚠️ si elle n'est pas saisie
      const sansDeliv = !id.delivrance, alerte = alerteDe('identite') || (sansDeliv ? 'orange' : null);
      const info = [alerteDe('identite') ? infoDe('identite') : '', sansDeliv ? 'Date de délivrance de la pièce non saisie (« Corriger » la pièce)' : ''].filter(Boolean).join(' ; ');
      return { l1: fr(id.expiration), l2: sansDeliv ? 'dél. ?' : `dél. ${fr(id.delivrance)}`, alerte, info };
    })() : vide,
    ast: !eleve ? vide : a ? { l1: `${a.signataireNom || '?'} ${premierPrenom(a.signatairePrenoms)}`, l2: `fin ${fr(a.finValidite)}${a.signee ? '' : ' · NON SIGNÉE'}${a.pieceDelivrance ? ` · dél. ${fr(a.pieceDelivrance)}` : ''}`, alerte: alerteDe('ast'), info: alerteDe('ast') ? infoDe('ast') : '' } : manque('ast'),
    parent: !eleve ? vide : sg ? { l1: `${sg.piece.nom}${sg.piece.nomUsage ? ' ' + sg.piece.nomUsage : ''} ${premierPrenom(sg.piece.prenoms)} (${LIBELLE_PARENT[sg.type]})`, l2: `exp. ${fr(sg.piece.expiration)}${sg.piece.delivrance ? ` · dél. ${fr(sg.piece.delivrance)}` : ''}`, alerte: alerteDe('parent'), info: alerteDe('parent') ? infoDe('parent') : '' } : manque('parent'),
    livret: !eleve ? vide : item('livret') ? (p.livret && !alerteDe('livret') ? { l1: 'oui' } : { l1: p.livret ? 'reçu' : '', alerte: alerteDe('livret') || 'orange', info: infoDe('livret') }) : p.livret ? { l1: 'oui' } : vide,
    ceam: v.ceamExigee === false && !p.ceam ? vide : p.ceam ? { l1: fr(p.ceam.expiration), alerte: alerteDe('ceam'), info: alerteDe('ceam') ? infoDe('ceam') : '' } : manque('ceam'),
    docs: docsDemandes.length ? (() => { const n = docsDemandes.filter(d => (p.docs || {})[d.id]).length; return { l1: `${n}/${docsDemandes.length}`, alerte: n < docsDemandes.length ? 'orange' : null, info: n < docsDemandes.length ? 'Manque : ' + docsDemandes.filter(d => !(p.docs || {})[d.id]).map(d => d.nom).join(', ') : '' }; })() : vide
  };
  return {
    id: p.id, statut: p.statut, etat: b.etat, etatVerif: etatVerification(p), verification: p.verification || null,
    nomTri: `${cle(p.nom)} ${cle(p.prenom)}`,
    classeTitre: eleve ? (p.classe || 'Sans classe') : 'Adultes',
    cases: c, etatTexte: { vert: 'complet', orange: 'à surveiller', rouge: 'incomplet' }[b.etat]
  };
}
function trierControle(liste) {
  return liste.sort((x, y) => (ordreVerif === 'classe' ? (x.statut === 'adulte') - (y.statut === 'adulte') || x.classeTitre.localeCompare(y.classeTitre, 'fr', { numeric: true }) : 0) || x.nomTri.localeCompare(y.nomTri, 'fr'));
}
/** Fiche de contrôle d'un voyageur (PDF) : blocs à cocher. */
function ficheControle(p) {
  const v = base.voyage, b = bilan(p, v), id = p.identite, a = p.ast;
  const etatDe = k => (b.items.find(i => i.cle === k) || {}).etat;
  const blocs = [];
  blocs.push({ titre: 'Pièce d\'identité retenue (celle du voyage)', etat: etatDe('identite'), lignes: id
    ? [['Type', TYPES_PIECE[id.format] || (id.piece === 'P' ? 'Passeport' : 'Carte d\'identité')], ['Nom', id.nom], ['Prénoms', id.prenoms], ['Né(e) le', fr(id.naissance)], ['Sexe', id.sexe], ['Nationalité', id.nationalite], ['N° du document', id.numero], ['Délivrée le', id.delivrance ? fr(id.delivrance) : 'non saisie'], ['Expire le', fr(id.expiration)]]
    : [['', 'aucune pièce retenue']] });
  const autresId = Pi.autres(p, 'identite');
  if (autresId.length) blocs.push({ titre: 'Autres pièces d\'identité reçues (non retenues)', lignes: autresId.map(x => [x.invalide ? 'invalidée' : 'gardée', resume('identite', x)]) });
  if (p.statut === 'eleve') {
    blocs.push({ titre: 'Autorisation de sortie du territoire (AST)', etat: etatDe('ast'), lignes: a
      ? [['Enfant', `${a.enfantNom || ''} ${a.enfantPrenoms || ''}`], ['Signataire', `${a.signataireNom || ''}${a.signataireNomUsage ? ' (usage : ' + a.signataireNomUsage + ')' : ''} ${a.signatairePrenoms || ''}${a.qualite ? ' (' + a.qualite + ')' : ''}`], ['Valable jusqu\'au', fr(a.finValidite)], ['Signée', a.signee ? 'oui' : 'NON'], ['Pièce jointe (partie 5)', [{ cni: 'carte d\'identité', passeport: 'passeport', autre: 'autre' }[a.pieceType], a.pieceDelivrance ? 'délivrée le ' + fr(a.pieceDelivrance) : ''].filter(Boolean).join(', ') || '—'], ['Contact', [a.telephone, a.courriel].filter(Boolean).join(' · ')]]
      : [['', 'non reçue']] });
    for (const t of PARENTS) {
      const x = p[t]; if (!x && t === 'tuteur') continue;
      const sg = signataire(p);
      blocs.push({ titre: `Pièce ${t === 'pere' ? 'du père' : t === 'mere' ? 'de la mère' : 'de l\'autre responsable'}${sg && sg.type === t && a ? ' — signataire de l\'AST' : ''}`, etat: sg && sg.type === t ? etatDe('parent') : null,
        lignes: x ? [['Nom', `${x.nom} ${x.prenoms || ''}`], ...(x.nomUsage ? [['Nom d\'usage', x.nomUsage]] : []), ['Pièce', `${TYPES_PIECE[x.format] || 'pièce'} n° ${x.numero || '?'}`], ['Délivrée le', fr(x.delivrance)], ['Expire le', fr(x.expiration)]] : [['', 'non reçue']] });
    }
    if (b.items.some(i => i.cle === 'livret') || p.livret) blocs.push({ titre: 'Livret de famille', etat: etatDe('livret'), lignes: [['Reçu', p.livret ? 'oui' : 'non'], ['Filiation vérifiée', p.livret && p.livret.deuxNoms ? 'oui' : 'non']] });
  } else if (b.items.some(i => i.cle === 'eta')) blocs.push({ titre: 'ETA', etat: etatDe('eta'), lignes: [['Obtenue', p.eta && p.eta.obtenue ? 'oui' : 'non'], ['Pour la pièce n°', p.eta ? p.eta.numeroPiece : '']] });
  if (v.ceamExigee !== false || p.ceam) blocs.push({ titre: 'CEAM', etat: etatDe('ceam'), lignes: p.ceam ? [['Titulaire', `${p.ceam.nom || ''} ${p.ceam.prenoms || ''}`], ['Expire le', fr(p.ceam.expiration)], ['Type', p.ceam.provisoire ? 'certificat provisoire' : 'carte']] : [['', 'non reçue']] });
  const docs = (v.documents || []).filter(d => d.actif && (d.pour === 'tous' || (d.pour || 'eleves') === (p.statut === 'eleve' ? 'eleves' : 'adultes')));
  if (docs.length) blocs.push({ titre: 'Autres documents', lignes: docs.map(d => [d.nom, (p.docs || {})[d.id] ? 'reçu' : 'manque']) });
  const vf = p.verification;
  return { titre: `${p.nom} ${p.prenom || ''}`, sousTitre: `${p.statut === 'adulte' ? 'Adulte' : 'Classe ' + (p.classe || '—')}${vf && vf.nombre ? ` · vérifié ${vf.nombre} fois, dernière par ${vf.par} le ${fr(vf.le.slice(0, 10))}${etatVerification(p) === 'a_revoir' ? ' (dossier modifié depuis : à revérifier)' : ''}` : ' · jamais vérifié'}`,
    blocs, alertes: b.items.filter(i => i.etat !== 'vert').map(i => `${i.libelle} : ${i.texte}`) };
}
async function verifier(p) {
  const q = structuredClone(p);
  q.verification = { nombre: ((p.verification || {}).nombre || 0) + 1, par: base.id, le: new Date().toISOString(), empreinte: empreinteDossier(p) };
  return agir('Enregistrement…', async () => { await base.enregistrer([q], `dossier vérifié (${q.verification.nombre}e vérification)`); return true; });
}
const TEXTE_VERIF = { jamais: 'jamais vérifié', ok: 'vérifié', a_revoir: 'à revérifier' };
VUES.verification = c => {
  const tous = voyageurs();
  const classes = [...new Set(tous.filter(p => p.statut === 'eleve').map(p => p.classe).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  const choixClasse = h('select', {}, h('option', { value: '' }, 'Toutes les classes'), classes.map(k => h('option', { value: k, selected: filtreVerif.classe === k }, k)), h('option', { value: '__adultes', selected: filtreVerif.classe === '__adultes' }, 'Adultes'));
  const choixVue = h('select', {}, [['tous', 'Tous les dossiers'], ['a_verifier', 'À vérifier (jamais ou à revérifier)'], ['ok', 'Vérifiés'], ['ast', 'AST à corriger (absentes, à refaire, sans marge)']].map(([k, t]) => h('option', { value: k, selected: filtreVerif.vue === k }, t)));
  const ordre = h('button', { class: 'secondaire', onclick: () => { ordreVerif = ordreVerif === 'classe' ? 'alpha' : 'classe'; afficher('verification'); } }, ordreVerif === 'classe' ? 'Ordre : par classe puis alphabétique' : 'Ordre : alphabétique');
  const selection = () => trierControle(tous.filter(p => choixClasse.value === '__adultes' ? p.statut === 'adulte' : (!choixClasse.value || p.classe === choixClasse.value)).map(ligneControle))
    .filter(l => choixVue.value === 'tous' || (choixVue.value === 'ast' ? l.statut === 'eleve' && !!l.cases.ast.alerte : choixVue.value === 'ok' ? l.etatVerif === 'ok' : l.etatVerif !== 'ok'));
  const boutonLot = h('button', { onclick: () => afficher('astLot', { ids: selection().map(l => l.id) }) }, 'Préparer toutes ces AST');
  const corps = h('tbody'), resume0 = h('p', { class: 'hint' });
  const remplir = () => {
    filtreVerif = { classe: choixClasse.value, vue: choixVue.value };
    const l = selection();
    corps.replaceChildren(...l.map((x, k) => {
      const p = base.personnes.get(x.id), vf = x.verification;
      const cellule = (cle, z) => h('td', { class: [z.mono ? 'mono' : '', z.muet ? 'muted' : '', cle === 'nom' ? 'nom' : ''].filter(Boolean).join(' '), title: z.info || null },
        z.alerte ? h('span', { class: 'alerte ' + z.alerte, 'aria-label': z.info || 'à vérifier' }, '⚠️') : null,
        cle === 'nom' ? h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('fiche', { id: x.id }); } }, h('b', {}, z.l1)) : z.l1,
        z.l2 ? h('div', { class: 'l2' }, z.l2) : null,
        cle === 'ast' && AP.preparable(p) ? h('button', { class: 'edit-ast ' + (AP.astBonne(p, base.voyage) ? 'gris' : 'orange'), title: AP.astBonne(p, base.voyage) ? 'Éditer l\'AST préremplie (l\'AST retenue est déjà bonne)' : 'Éditer l\'AST préremplie (absente ou à corriger)', onclick: () => afficher('astPrep', { id: x.id }) }, '✎') : null);
      return h('tr', {},
        h('td', {}, k + 1), h('td', {}, pt(x.etat)),
        ...CASES_CONTROLE.map(([cle]) => cellule(cle, x.cases[cle])),
        h('td', { class: 'verif ' + x.etatVerif, title: vf && vf.nombre ? `${vf.nombre} fois · dernière par ${vf.par} le ${fr(vf.le.slice(0, 10))}` : null },
          x.etatVerif === 'ok' ? `✓ ${vf && vf.nombre > 1 ? vf.nombre + '×' : ''}` : x.etatVerif === 'a_revoir' ? 'à revoir' : 'jamais'),
        h('td', {}, h('button', { class: 'petit' + (x.etatVerif === 'ok' ? ' secondaire' : ''), onclick: async () => { if (await verifier(p)) afficher('verification'); } }, 'Vérifié')));
    }));
    const n = tous.length, aV = tous.filter(p => etatVerification(p) !== 'ok').length;
    resume0.textContent = `${l.length} dossier(s) affiché(s) · ${n - aV} vérifié(s) sur ${n} · ${aV} à vérifier`;
    boutonLot.classList.toggle('hidden', choixVue.value !== 'ast' || !l.length);
  };
  [choixClasse, choixVue].forEach(x => x.addEventListener('input', remplir));
  const telecharger = async (fab, nom) => {
    const l = selection(); if (!l.length) return message('Aucun dossier dans cette sélection.', true);
    const octets = await agir('Fabrication du PDF…', () => fab(l));
    if (!octets) return;
    const a = h('a', { href: URL.createObjectURL(new Blob([octets], { type: 'application/pdf' })), download: `${nom}-${new Date().toISOString().slice(0, 10)}.pdf` });
    document.body.append(a); a.click(); a.remove();
    message('PDF prêt. Document de contrôle interne : supprimez le fichier après usage.');
  };
  ap(c, h('h1', {}, 'Élèves et adultes'), ongletsEleves('verification'),
    h('section', {}, h('div', { class: 'grille' }, h('div', {}, choixClasse), h('div', {}, choixVue)),
      h('div', { class: 'boutons serres' }, ordre,
        h('button', { onclick: () => telecharger(l => K.tableauControle(l, base.voyage, { parClasse: ordreVerif === 'classe', filigrane: filigrane(), colonnes: CASES_CONTROLE }), 'controle-tableau') }, 'Tableau récapitulatif (PDF)'),
        boutonLot,
        h('button', { class: 'secondaire', onclick: () => telecharger(l => K.fichesControle(l.map(x => ficheControle(base.personnes.get(x.id))), base.voyage, { filigrane: filigrane() }), 'controle-fiches') }, 'Fiches de contrôle (PDF)')),
      resume0,
      h('p', { class: 'hint' }, '⚠️ : élément manquant ou à surveiller (détail en passant la souris dessus, ou dans le dossier). Comparez chaque ligne au dossier papier, puis « Vérifié ». Tout prof peut vérifier, même un dossier déjà vérifié : la dernière vérification est retenue et leur nombre est compté. Un dossier modifié depuis sa dernière vérification repasse « à revérifier ». Les PDF suivent la sélection et l\'ordre affichés.')),
    h('div', { class: 'tableau-large' }, h('table', { class: 'controle' }, h('thead', {}, h('tr', {}, ['N°', '', ...CASES_CONTROLE.map(([, t]) => t), 'Vérif.', ''].map(t => h('th', {}, t)))), corps)));
  remplir();
};

// =====================================================================
// Formulaires communs
// =====================================================================
function formVoyage(v) {
  const ti = champTexte('Nom du voyage (titre des listes)', { value: v.titre || '', placeholder: 'ex. Voyage Normandie-Londres' });
  const et = champTexte('Établissement', { value: v.etablissement }), vi = champTexte('Ville', { value: v.ville });
  const dep = champDate(v.depart), ret = champDate(v.retour);
  const marge = h('input', { type: 'text', inputmode: 'numeric', value: v.margeMois ?? 3 });
  return {
    bloc: h('div', { class: 'grille' }, ti.bloc, et.bloc, vi.bloc, h('div', {}, h('label', {}, 'Départ'), dep), h('div', {}, h('label', {}, 'Retour'), ret),
      h('div', {}, h('label', {}, 'Marge de validité après le retour (mois)'), marge)),
    lire: () => {
      if (!dep.value || !ret.value || ret.value < dep.value) throw new Error('Dates du voyage incorrectes.');
      return { titre: ti.entree.value.trim(), etablissement: et.entree.value.trim(), ville: vi.entree.value.trim(), depart: dep.value, retour: ret.value, margeMois: Math.max(0, parseInt(marge.value, 10) || 0) };
    }
  };
}

const CHAMPS_ID = [
  ['nom', 'Nom'], ['nomUsage', 'Nom d\'usage (s\'il est imprimé, ex. ép. DURAND)'], ['prenoms', 'Prénoms (tels qu\'écrits sur la pièce)'], ['sexe', 'Sexe (F/M)'], ['naissance', 'Date de naissance', 'date'],
  ['nationalite', 'Nationalité (code à 3 lettres, ex. FRA)'], ['emetteur', 'Pays émetteur (FRA…)'], ['numero', 'N° du document'],
  ['expiration', 'Date d\'expiration', 'date'], ['delivrance', 'Date de délivrance', 'date']
];
/** Formulaire d'une pièce d'identité. `lu` = proposition de lecture {format, piece, champs:{k:{valeur, etat, note, ligne}}} ou pièce déjà enregistrée. */
function formIdentite(lu) {
  const champs = lu.champs || Object.fromEntries(CHAMPS_ID.map(([k]) => [k, { valeur: lu[k] || '', etat: (lu.etats || {})[k] || (lu[k] ? 'vert' : null) }]));
  const format = h('select', {}, Object.entries(TYPES_PIECE).map(([k, t]) => h('option', { value: k, selected: k === (lu.format || 'manuel') }, t)));
  const piece = h('select', {}, h('option', { value: 'I', selected: lu.piece !== 'P' }, 'Carte d\'identité'), h('option', { value: 'P', selected: lu.piece === 'P' }, 'Passeport'));
  const entrees = {};
  const blocs = CHAMPS_ID.map(([k, lib, type]) => {
    const f = champs[k] || (k === 'delivrance'
      ? { valeur: '', etat: 'orange', note: 'Non lue : à saisir d\'après la pièce (comparée à la partie 5 de l\'AST quand c\'est la pièce du parent signataire)' }
      : { valeur: '', etat: null });
    const i = type === 'date' ? champDate(f.valeur) : h('input', { type: 'text', value: f.valeur || '' });
    if (k === 'sexe' || k === 'nationalite' || k === 'emetteur') i.addEventListener('input', () => { i.value = i.value.toUpperCase(); });
    const vide = k === 'delivrance' ? 'orange' : k === 'nomUsage' ? 'gris' : 'rouge';   // délivrance facultative mais utile pour l'AST ; nom d'usage seulement s'il existe
    const point = pt(f.etat || (f.valeur ? 'vert' : vide));
    i.addEventListener('input', () => { point.className = 'pt ' + (i.value.trim() ? 'vert' : vide); point.title = 'corrigé à la main'; i.dataset.modifie = '1'; });
    entrees[k] = i;
    const ex = f.ligne ? L.extraitLigne(f.ligne, f.portion) : null;
    if (ex) { ex.title = 'Toucher pour agrandir'; ex.classList.add('piece'); ex.addEventListener('click', () => ex.classList.toggle('grand')); }
    return h('div', { class: 'champ' }, point, h('div', {}, h('label', {}, lib), i, f.note ? h('div', { class: 'note' }, f.note) : null, ex));
  });
  return {
    /** Valeurs telles que saisies (sans contrôle) : servent à recalculer l'élève proposé pendant la correction. */
    valeurs: () => ({ format: format.value, piece: piece.value, ...Object.fromEntries(Object.entries(entrees).map(([k, i]) => [k, i.value.trim()])) }),
    bloc: h('div', {}, h('div', { class: 'grille' }, h('div', {}, h('label', {}, 'Type'), piece), h('div', {}, h('label', {}, 'Format'), format)), h('div', { class: 'grille' }, blocs)),
    /** Valeurs validées par le prof : un champ rempli devient vert, un champ vide reste rouge. L'état de lecture est gardé pour mémoire. */
    lire: () => {
      const out = { format: format.value, piece: piece.value, etats: {}, lecture: {} };
      for (const [k, i] of Object.entries(entrees)) {
        out[k] = i.value.trim();
        out.etats[k] = out[k] ? 'vert' : (k === 'delivrance' || k === 'nomUsage' ? 'vert' : 'rouge');
        out.lecture[k] = i.dataset.modifie ? 'saisi' : ((champs[k] || {}).etat || 'saisi');
      }
      if (!out.nom || !out.naissance) throw new Error('Le nom et la date de naissance sont obligatoires.');
      if (out.sexe && !/^[FMX]$/.test(out.sexe)) throw new Error('Sexe : F, M ou X.');
      return out;
    }
  };
}

function signature() { return { validePar: base.id, valideLe: new Date().toISOString() }; }

// =====================================================================
// Fiche d'un voyageur (avec dépôt par élève)
// =====================================================================
VUES.fiche = (c, { id, brouillon }) => {
  const original = base.personnes.get(id) || brouillon;
  if (!original) return afficher('voyageurs');
  const p = structuredClone(original);
  const neuf = !base.personnes.has(id);
  const v = base.voyage;
  const sauver = async (quoi, apres) => {
    const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer([p], quoi); return true; });
    if (ok) { message('Enregistré.'); afficher('fiche', { id: p.id }); if (apres) apres(); }
  };

  // en-tête et bilan
  const b = bilan(p, v);
  const photo = !neuf && p.statut === 'eleve' ? photoDe(p) : null;
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('voyageurs'); } }, '← Élèves')),
    photo ? h('img', { class: 'photo-dossier', src: photo, alt: `Photo de ${p.prenom} ${p.nom}` }) : null,
    h('h1', {}, pt(b.etat), ' ', neuf ? (p.statut === 'adulte' ? 'Nouvel adulte' : 'Nouvel élève') : `${p.nom} ${p.prenom}`, p.classe ? h('span', { class: 'muted' }, ` — ${p.classe}`) : null),
    pastillesSante(p).length ? h('p', { class: 'pastilles-sante' }, pastillesSante(p).map(t => h('span', { class: /^(PAI|Allergie)$/.test(t) ? 'ps ko' : 'ps warn' }, t))) : null);

  if (p.desiste) ap(c, h('div', { class: 'bandeau orange' }, `Désisté le ${fr(p.desiste.le.slice(0, 10))} (${p.desiste.par}). Le dossier est conservé mais n'apparaît plus parmi les voyageurs. `,
    h('button', { class: 'petit', onclick: async () => { if (await changerParticipation(p, true)) { message('Réintégré au voyage.'); afficher('fiche', { id: p.id }); } } }, 'Réintégrer au voyage')));
  if (p.provisoire && !p.identite) ap(c, h('div', { class: 'bandeau orange' }, 'Nom et prénom provisoires, repris de la liste de classe : ils seront remplacés par ceux de la pièce d\'identité, qui fait foi.'));

  // identité de référence, classe, statut, désistement, suppression (en bas de la fiche, sauf création)
  const sectionRef = (() => {
    const nom = champTexte('Nom', { value: p.nom }), prenom = champTexte('Prénom usuel', { value: p.prenom });
    const naiss = champDate(p.naissance);
    const sexe = h('select', {}, ['', 'F', 'M'].map(s => h('option', { value: s, selected: p.sexe === s }, s || '—')));
    const classe = champTexte('Classe', { value: p.classe || '' });
    const statut = h('select', {}, h('option', { value: 'eleve', selected: p.statut === 'eleve' }, 'Élève'), h('option', { value: 'adulte', selected: p.statut === 'adulte' }, 'Adulte (prof, accompagnateur)'));
    const details = h('details', { open: neuf }, h('summary', {}, h('b', {}, neuf ? 'Identité et classe' : 'Classe, statut, désistement')),
      neuf ? null : h('p', { class: 'hint' }, 'Le nom et le prénom suivent la pièce d\'identité dès qu\'elle est validée.'),
      h('div', { class: 'grille' }, nom.bloc, prenom.bloc, h('div', {}, h('label', {}, 'Né(e) le'), naiss), h('div', {}, h('label', {}, 'Sexe'), sexe), classe.bloc, h('div', {}, h('label', {}, 'Statut'), statut)),
      h('div', { class: 'boutons serres' },
        h('button', { onclick: () => {
          if (!nom.entree.value.trim()) return message('Le nom est obligatoire.', true);
          Object.assign(p, { nom: nom.entree.value.trim(), prenom: prenom.entree.value.trim(), naissance: naiss.value, sexe: sexe.value, classe: classe.entree.value.trim(), statut: statut.value });
          sauver(neuf ? 'création' : 'référence modifiée');
        } }, neuf ? 'Créer le dossier' : 'Enregistrer'),
        neuf || p.desiste ? null : h('button', { class: 'danger', onclick: async () => {
          if (await changerParticipation(p, false)) { message('Désistement enregistré : le dossier est conservé.'); afficher('voyageurs'); }
        } }, 'Se désiste du voyage'),
        neuf || aDuContenu(p) ? null : h('button', { class: 'danger', onclick: async () => {
          if (!confirm(`Supprimer le dossier vide de ${p.nom} ${p.prenom} ?`)) return;
          const e = p.annuaireId && entreeAnnuaire(p.annuaireId);
          let a = null;
          if (e) { a = structuredClone(base.annuaire); const x = a.eleves.find(y => y.id === e.id); x.inscrit = false; x.dossier = null; }
          const ok = await agir('Suppression…', async () => { if (a) await base.enregistrer([], null, a); await base.supprimer(p); return true; });
          if (ok) { message('Dossier supprimé.'); afficher('voyageurs'); }
        } }, 'Supprimer (dossier vide)'),
        !neuf && estAdmin() && aDuContenu(p) ? h('button', { class: 'danger', onclick: async () => {
          const t = prompt(`SUPPRESSION DÉFINITIVE du dossier de ${p.nom} ${p.prenom}, avec toutes ses pièces. Rien ne pourra être récupéré (sauf depuis une sauvegarde).\n\nPour confirmer, tapez le nom de famille : ${p.nom}`);
          if (t === null) return;
          if (cle(t) !== cle(p.nom)) return message('Nom différent : rien n\'a été supprimé.', true);
          const e = p.annuaireId && entreeAnnuaire(p.annuaireId);
          let a = null;
          if (e) { a = structuredClone(base.annuaire); const x = a.eleves.find(y => y.id === e.id); x.inscrit = false; x.dossier = null; }
          const ok = await agir('Suppression définitive…', async () => { if (a) await base.enregistrer([], null, a); await base.supprimer(p); return true; });
          if (ok) { message('Dossier supprimé définitivement.'); afficher('voyageurs'); }
        } }, 'Supprimer définitivement (administrateur)') : null));
    return h('section', { class: 'administration' }, details);
  })();
  if (neuf) { ap(c, sectionRef); return; }
  // ce qui manque, avec « Que faire ? »
  ap(c, sectionBilan(p, b));

  // dépôt de documents
  if (!neuf) {
    const resultats = h('div');
    ap(c, h('section', {}, h('h2', {}, 'Déposer des documents'),
      h('p', { class: 'hint' }, `Tout document saisi ici est proposé pour ${p.prenom || p.nom} : pièce d'identité, pièce du parent, AST, CEAM, livret. Une photo par document (recto, verso : deux photos).`),
      h('div', { class: 'boutons' },
        h('button', { onclick: () => capturer('photo', resultats, p) }, 'Prendre une photo'),
        h('button', { class: 'secondaire', onclick: () => capturer('fichiers', resultats, p) }, 'Importer photos ou PDF')),
      resultats));
    if (depots.has(p.id)) afficherCartes(resultats, p);
  }



  // pièce d'identité du voyageur
  if (p.statut === 'eleve' && (p.identite || manquePourFamille(p).length)) ap(c, h('div', { class: 'boutons serres', style: 'margin-bottom:14px' },
    p.identite ? h('button', { class: 'secondaire', onclick: () => telechargerCourrier([p], `courrier-piece-${cle(p.nom).toLowerCase()}.pdf`) }, 'Courrier pour la famille (PDF)') : null,
    manquePourFamille(p).length ? h('button', { class: 'secondaire', onclick: () => telechargerRelance([p], `relance-${cle(p.nom).toLowerCase()}.pdf`) }, 'Relance pour la famille (PDF)') : null));
  ap(c, sectionPieces(p, 'identite', p.statut === 'eleve' ? 'Pièce d\'identité pour le voyage' : 'Pièce d\'identité (passeport) pour le voyage', sauver,
    Pi.autres(p, 'identite').length ? 'Seule la pièce retenue figure sur les documents officiels : c\'est celle que le voyageur doit emporter.' : null));

  if (p.statut === 'eleve') {
    ap(c, sectionPieces(p, 'ast', 'Autorisation de sortie du territoire (AST)', sauver));
    const sg = signataire(p);
    for (const [t, titre] of [['pere', 'Pièce d\'identité du père'], ['mere', 'Pièce d\'identité de la mère'], ['tuteur', 'Pièce d\'identité d\'un autre responsable (tuteur…)']])
      ap(c, sectionPieces(p, t, titre, sauver, sg && sg.type === t && p.ast ? 'Signataire de l\'AST : c\'est sur cette pièce que portent les contrôles.' : null));
    // livret
    const deuxNoms = h('input', { type: 'checkbox', checked: p.livret && p.livret.deuxNoms });
    ap(c, h('section', {}, h('h2', {}, 'Livret de famille'),
      h('p', { class: 'hint' }, 'Exigé seulement quand le nom de l\'enfant ne se retrouve dans aucun nom du parent signataire : ni son nom de naissance, ni son nom d\'usage (pièce ou AST), ni une partie d\'un nom composé.'),
      p.livret ? h('p', {}, `Reçu, validé par ${p.livret.validePar} le ${fr(p.livret.valideLe.slice(0, 10))}`) : h('p', { class: 'muted' }, 'Non reçu.'),
      h('label', { class: 'case' }, deuxNoms, 'Le livret montre la filiation : le nom de l\'enfant et celui du parent signataire y figurent'),
      h('div', { class: 'boutons serres' },
        h('button', { class: 'secondaire', onclick: () => { p.livret = { deuxNoms: deuxNoms.checked, ...signature() }; sauver('livret de famille reçu'); } }, p.livret ? 'Mettre à jour' : 'Livret reçu'),
        p.livret ? h('button', { class: 'danger', onclick: () => { p.livret = null; sauver('livret retiré'); } }, 'Retirer') : null)));
    ap(c, sectionSante(p, sauver));
    ap(c, sectionContacts(p));
  } else {
    const eta = h('input', { type: 'checkbox', checked: p.eta && p.eta.obtenue });
    ap(c, h('section', {}, h('h2', {}, 'ETA (autorisation électronique britannique)'),
      h('p', { class: 'hint' }, 'Obtenue en ligne par chaque adulte non britannique, liée au passeport : à refaire en cas de nouveau passeport.'),
      h('label', { class: 'case' }, eta, 'ETA obtenue pour le passeport enregistré'),
      h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => { p.eta = { obtenue: eta.checked, numeroPiece: p.identite ? p.identite.numero : '', ...signature() }; sauver('ETA'); } }, 'Enregistrer'))));
  }

  // CEAM
  if (v.ceamExigee !== false || p.ceam) ap(c, sectionPieces(p, 'ceam', 'Carte européenne d\'assurance maladie (CEAM)', sauver,
    'Photographiez-la avec « Prendre une photo » en haut du dossier, ou saisissez-la à la main. Aucun numéro n\'est enregistré.'));
  // autres documents demandés (simple case « reçu »)
  const docs = (v.documents || []).filter(d => d.actif && (d.pour === 'tous' || (d.pour || 'eleves') === (p.statut === 'eleve' ? 'eleves' : 'adultes')));
  if (docs.length) ap(c, h('section', {}, h('h2', {}, 'Autres documents'),
    h('p', { class: 'hint' }, 'Seule la réception est notée, jamais le contenu.'),
    docs.map(d => { const r = (p.docs || {})[d.id]; return h('label', { class: 'case' }, h('input', { type: 'checkbox', checked: !!r, onchange: ev => {
      p.docs = p.docs || {};
      if (ev.target.checked) p.docs[d.id] = { le: new Date().toISOString(), par: base.id }; else delete p.docs[d.id];
      sauver(`${d.nom} : ${ev.target.checked ? 'reçu' : 'non reçu'}`);
    } }), d.nom, r ? h('span', { class: 'muted' }, ` — reçu le ${fr(r.le.slice(0, 10))} (${r.par})`) : null); })));

  // à refaire, notes
  const motif = champTexte('Document à refaire (motif)', { placeholder: 'ex. photocopie illisible, AST non signée…' });
  const notes = h('textarea', { value: p.notes || '' });
  ap(c, h('section', {}, h('h2', {}, 'Suivi'),
    (p.aRefaire || []).map((r, k) => h('div', { class: 'bandeau rouge' }, `À refaire : ${r.motif} (${r.par}, ${fr(r.le.slice(0, 10))}) `,
      h('button', { class: 'petit secondaire', onclick: () => { p.aRefaire.splice(k, 1); sauver('document refait'); } }, 'Réglé'))),
    motif.bloc, h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => {
      if (!motif.entree.value.trim()) return;
      p.aRefaire = p.aRefaire || []; p.aRefaire.push({ motif: motif.entree.value.trim(), par: base.id, le: new Date().toISOString() }); sauver('document à refaire');
    } }, 'Signaler')),
    h('label', {}, 'Notes (pratiques, sans donnée médicale)'), notes,
    h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => { p.notes = notes.value; sauver('notes'); } }, 'Enregistrer les notes')),
    (p.historique || []).length ? h('details', {}, h('summary', {}, 'Historique'),
      h('ul', {}, [...p.historique].reverse().slice(0, 50).map(x => h('li', { class: 'muted' }, `${fr(x.le.slice(0, 10))} ${x.le.slice(11, 16)} — ${x.par} — ${x.quoi}`)))) : null));
  ap(c, sectionRef);
  replierRubriques(c, p, b);
};

// =====================================================================
// Plusieurs pièces d'une même sorte : comparaison, pièce retenue, autres pièces reçues
// =====================================================================
/** Résumé d'une pièce sur une ligne. */
/** Bilan en tête de fiche : chaque alerte a son « Que faire ? » (textes dans aide.js). */
function sectionBilan(p, b) {
  const aFaire = b.items.filter(i => i.etat !== 'vert'), bon = b.items.filter(i => i.etat === 'vert');
  const ligne = i => { const qf = A.queFaire(i, p); return h('li', {}, pt(i.etat), h('div', { style: 'flex:1' }, h('b', {}, i.libelle), h('div', { class: 'muted' }, i.texte),
    qf ? h('details', { class: 'que-faire' }, h('summary', {}, 'Que faire ?'), h('p', {}, qf)) : null)); };
  return h('section', {}, h('h2', {}, aFaire.length ? 'Ce qui manque ou demande attention' : 'Dossier complet'),
    aFaire.length ? h('ul', { class: 'liste-bilan' }, aFaire.map(ligne)) : h('p', { class: 'muted' }, 'Tous les documents attendus sont là et valables.'),
    bon.length ? h('details', {}, h('summary', {}, `Déjà en ordre (${bon.length})`), h('ul', { class: 'liste-bilan' }, bon.map(ligne))) : null);
}
/** Rubriques de la fiche : repliées sur une ligne verte quand tout va bien, ouvertes sinon. */
function replierRubriques(c, p, b) {
  const etatDe = cles => { const e = b.items.filter(i => cles.some(k => i.cle === k || i.cle.startsWith(k))).map(i => i.etat); return e.length ? pire(e) : null; };
  const REGLES = [[/^Pièce d'identité (pour|\(passeport\))/, ['identite']], [/^Autorisation de sortie/, ['ast']], [/^Pièce d'identité du parent/, ['parent']],
    [/^Livret de famille/, ['livret']], [/^ETA/, ['eta']], [/^Carte européenne/, ['ceam']], [/^Autres documents/, ['doc-']], [/^Suivi/, ['refaire']]];
  for (const sec of c.querySelectorAll(':scope > section')) {
    const h2 = sec.querySelector(':scope > h2');
    if (!h2) continue;
    let r = REGLES.find(([re]) => re.test(h2.textContent)), etat;
    if (PARENTS.includes(sec.dataset.type)) {
      const sg = signataire(p), t = sec.dataset.type;
      etat = sg && sg.type === t ? etatDe(['parent']) : p[t] ? 'vert' : null;
      r = [null, [t]];
    } else {
      if (!r) continue;
      etat = etatDe(r[1]);
    }
    const ouvert = r[1][0] === 'refaire' ? etat === 'rouge' : etat !== 'vert' && etat !== null;
    const sgr = PARENTS.includes(r[1][0]) && signataire(p);
    const resumeEtat = PARENTS.includes(r[1][0]) && etat ? (sgr && sgr.type === r[1][0] && p.ast ? `signataire de l'AST · ${etat === 'vert' ? 'en ordre' : etat === 'orange' ? 'à surveiller' : 'à compléter'}` : 'reçue') :
      etat === null ? (r[1][0] === 'refaire' ? 'notes, historique' : PARENTS.includes(r[1][0]) ? 'pas de pièce' : 'non demandé') : etat === 'vert' ? 'en ordre' : etat === 'orange' ? 'à surveiller' : 'à compléter';
    const d = h('details', { class: 'rubrique', open: ouvert }, h('summary', {}, etat ? pt(etat) : pt(null), h('span', {}, h2.textContent), h('span', { class: 'etat-court' }, resumeEtat)));
    h2.remove();
    d.append(...sec.childNodes);
    sec.append(d);
  }
  const admin = c.querySelector('section.administration details');
  if (admin) admin.classList.add('rubrique');
}
function resume(type, x) {
  if (type === 'ceam') return `${x.provisoire ? 'Certificat provisoire' : 'CEAM'} de ${x.nom || '?'} ${x.prenoms || ''}, expire le ${fr(x.expiration)}`;
  if (type === 'ast') return `AST ${x.prepare && !x.signee ? 'préparée par l\'appli pour' : 'signée par'} ${x.signataireNom || '?'} ${x.signatairePrenoms || ''}, valable jusqu'au ${fr(x.finValidite)}${x.signee ? '' : x.prepare ? ' (à faire signer)' : ' (NON signée)'}`;
  return `${TYPES_PIECE[x.format] || (x.piece === 'P' ? 'Passeport' : 'Carte d\'identité')} n° ${x.numero || '?'} · ${x.nom} ${x.prenoms || ''} · ${x.nationalite || '?'} · expire le ${fr(x.expiration)}`;
}
const LIGNES_COMPARAISON0 = {
  identite: [['Type', x => x.piece === 'P' ? 'Passeport' : 'Carte d\'identité'], ['N°', x => x.numero], ['Nom', x => x.nom], ['Prénoms', x => x.prenoms], ['Nationalité', x => x.nationalite], ['Expiration', x => fr(x.expiration)]],
  parent: [['Type', x => x.piece === 'P' ? 'Passeport' : 'Carte d\'identité'], ['N°', x => x.numero], ['Nom', x => x.nom], ['Prénoms', x => x.prenoms], ['Nationalité', x => x.nationalite], ['Expiration', x => fr(x.expiration)]],
  ceam: [['Nom', x => x.nom], ['Prénoms', x => x.prenoms], ['Né(e) le', x => fr(x.naissance)], ['Expiration', x => fr(x.expiration)], ['Type', x => x.provisoire ? 'certificat provisoire' : 'carte']],
  ast: [['Signataire', x => `${x.signataireNom || ''} ${x.signatairePrenoms || ''}`], ['Qualité', x => x.qualite], ['Valable jusqu\'au', x => fr(x.finValidite)], ['Signée', x => x.signee ? 'oui' : 'NON'], ['Pièce jointe', x => [{ cni: 'CNI', passeport: 'passeport', autre: 'autre' }[x.pieceType], x.pieceDelivrance ? 'délivrée le ' + fr(x.pieceDelivrance) : ''].filter(Boolean).join(', ') || '—'], ['Saisie le', x => fr((x.valideLe || '').slice(0, 10))]]
};
const LIGNES_COMPARAISON = { ...LIGNES_COMPARAISON0, pere: LIGNES_COMPARAISON0.parent, mere: LIGNES_COMPARAISON0.parent, tuteur: LIGNES_COMPARAISON0.parent };
/** Fenêtre de choix entre la pièce retenue (a) et la nouvelle (b) → 'a', 'b' ou null (annuler). */
function comparer(type, a, b, reco) {
  return new Promise(ok => {
    const fond = h('div', { id: 'choix' });
    const fin = r => { fond.remove(); ok(r); };
    const col = (x, k) => h('td', { class: reco.choix === k ? 'recommande' : '' }, x);
    // deux pièces d'identité différentes peuvent être légitimes (double nationalité) ; pas deux AST ni deux CEAM
    const deuxPossibles = type === 'identite' || PARENTS.includes(type);
    ap(fond, h('div', { class: 'carte' },
      h('h2', {}, `Déjà ${type === 'ast' ? 'une AST' : type === 'ceam' ? 'une CEAM' : PARENTS.includes(type) ? 'une pièce pour ' + (type === 'tuteur' ? 'l\'autre responsable' : type === 'mere' ? 'la mère' : 'le père') : 'une ' + SORTES[type]} dans ce dossier`),
      h('p', { class: 'hint' }, 'Remplacer efface les données de l\'ancienne : seule la nouvelle est gardée.' + (deuxPossibles ? ' « Garder les deux » sert à une seconde nationalité (CNI française et passeport étranger, par exemple) : la retenue compte pour les documents officiels.' : '')),
      h('table', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Dans le dossier'), h('th', {}, 'Nouvelle')),
        LIGNES_COMPARAISON[type].map(([lib, f]) => h('tr', {}, h('td', {}, lib), col(f(a) || '—', 'a'), col(f(b) || '—', 'b')))),
      h('div', { class: 'bandeau vert' }, `Proposition de l'appli : ${reco.choix === 'b' ? 'remplacer par la nouvelle' : 'garder celle du dossier'} — ${reco.raison}.`),
      h('div', { class: 'boutons' },
        h('button', { class: reco.choix === 'b' ? '' : 'secondaire', onclick: () => fin('remplacer') }, 'Remplacer par la nouvelle', h('small', {}, 'l\'ancienne est effacée')),
        h('button', { class: reco.choix === 'a' ? '' : 'secondaire', onclick: () => fin('garder') }, 'Garder celle du dossier', h('small', {}, 'la nouvelle n\'est pas enregistrée')),
        deuxPossibles ? h('button', { class: 'secondaire', onclick: () => fin('deux') }, 'Garder les deux', h('small', {}, 'autre nationalité')) : null,
        h('button', { class: 'danger', onclick: () => fin(null) }, 'Annuler'))));
    document.body.append(fond);
  });
}
/** Dépose une pièce validée dans le dossier (copie p), en demandant laquelle retenir s'il y en a déjà une. Renvoie un texte, ou null si annulé. */
async function deposer(p, type, val) {
  const nouvelle = { ...val, ...signature() };
  const meme = [p[type], ...Pi.autres(p, type)].find(x => x && !x.invalide && Pi.memePiece(type, x, nouvelle));
  if (meme) {
    const diff = Pi.completer(meme, nouvelle);
    const libs = diff.map(k => (CHAMPS_ID.find(([c]) => c === k) || [k, k])[1].replace(/ \(.*\)$/, '').toLowerCase());
    return `déjà reçue (même numéro) : champs vides complétés${libs.length ? `, valeurs déjà validées conservées pour : ${libs.join(', ')} (« Corriger » si besoin)` : ''}`;
  }
  if (!p[type]) { Pi.ajouter(p, type, nouvelle); return 'enregistrée'; }
  const reco = Pi.recommander(type, p[type], nouvelle, p, base.voyage);
  const choix = await comparer(type, p[type], nouvelle, reco);
  if (!choix) return null;
  if (choix === 'garder') return 'non enregistrée (celle du dossier est gardée)';
  if (choix === 'remplacer') { Pi.remplacer(p, type, nouvelle); return 'enregistrée à la place de la précédente (effacée)'; }
  Pi.ajouter(p, type, nouvelle, reco.choix === 'b');
  return reco.choix === 'b' ? 'retenue, la précédente gardée aussi (autre nationalité)' : 'gardée en plus de la retenue (autre nationalité)';
}
/** Après le dépôt : le dossier suit la pièce d'identité retenue ; la pièce du parent suit le signataire de l'AST. */
function apresDepot(p, type) {
  if (type === 'identite') adopterIdentite(p);
  if (type === 'ast' || PARENTS.includes(type)) { const sg = signataire(p); if (sg && p.ast) return ` Signataire de l'AST : ${sg.piece.nom} ${premierPrenom(sg.piece.prenoms)} (${LIBELLE_PARENT[sg.type]}).`; }
  return '';
}

/** Section d'une sorte de pièce dans la fiche : la retenue, puis les autres reçues. */
function sectionPieces(p, type, titre, sauver, aide) {
  const x = p[type], liste = Pi.autres(p, type);
  const invalider = async (uidPiece, libelle) => {
    const motif = prompt(`Invalider ${libelle} ? Indiquez le motif (perte, vol, erreur…). Elle reste visible dans le dossier.`, 'perte');
    if (motif === null) return;
    Pi.invalider(p, type, uidPiece, motif.trim() || 'invalidée', base.id);
    sauver(`${SORTES[type]} invalidée (${motif.trim() || 'sans motif'})`);
  };
  const detail = type === 'ceam'
    ? y => h('table', {}, [['nom', 'Nom'], ['prenoms', 'Prénoms'], ['naissance', 'Né(e) le', 'date'], ['expiration', 'Expire le', 'date']].filter(([k]) => y[k]).map(([k, lib, t]) => h('tr', {}, h('td', { style: 'width:18px' }, pt((y.etats || {})[k])), h('td', {}, lib), h('td', {}, h('b', {}, t ? fr(y[k]) : y[k])))))
    : type === 'ast'
    ? y => h('div', {}, h('p', {}, `Enfant : ${y.enfantNom || '—'} ${y.enfantPrenoms || ''} · Signataire : ${y.signataireNom || '—'} ${y.signatairePrenoms || ''}${y.qualite ? ' (' + y.qualite + ')' : ''}`),
      h('p', {}, `Valable jusqu'au ${fr(y.finValidite)} · ${y.signee ? 'signée' : y.prepare ? `préparée par l'appli, à faire signer${y.envoyeeLe ? ` (envoyée le ${fr(y.envoyeeLe.slice(0, 10))})` : ''}` : 'NON signée'}`),
      y.telephone || y.courriel ? h('p', {}, `Contact du parent : ${[y.telephone, y.courriel].filter(Boolean).join(' · ')}`) : null)
    : y => h('table', {}, CHAMPS_ID.filter(([k]) => y[k]).map(([k, lib, t]) => h('tr', {}, h('td', { style: 'width:18px' }, pt((y.etats || {})[k])), h('td', {}, lib.replace(/ \(.*\)$/, '')), h('td', {}, h('b', {}, t === 'date' ? fr(y[k]) : y[k])))));
  const vue = type === 'ast' ? 'ast' : type === 'ceam' ? 'ceam' : 'saisie';
  return h('section', { 'data-type': type }, h('h2', {}, titre), aide ? h('p', { class: 'hint' }, aide) : null,
    x ? h('div', {}, liste.length ? h('p', {}, h('b', {}, '★ Pièce retenue')) : null, detail(x),
      h('p', { class: 'hint' }, `${type === 'ast' || type === 'ceam' ? '' : (TYPES_PIECE[x.format] || '') + ' · '}validée par ${x.validePar} le ${fr((x.valideLe || '').slice(0, 10))}`))
      : h('p', { class: 'muted' }, liste.some(y => !y.invalide) ? 'Aucune pièce retenue : choisissez parmi les pièces reçues ci-dessous.' : 'Pas encore reçue.'),
    h('div', { class: 'boutons serres' },
      x ? h('button', { class: 'secondaire', onclick: () => afficher(vue, { id: p.id, cible: type, mode: 'corriger' }) }, 'Corriger') : null,
      h('button', { class: 'secondaire', onclick: () => afficher(vue, { id: p.id, cible: type, mode: 'nouvelle' }) }, x ? (type === 'ast' ? 'Nouvelle AST (refaite)' : type === 'ceam' ? 'Autre CEAM, à la main' : 'Autre pièce, à la main') : (type === 'ast' ? 'Saisir l\'AST reçue' : 'Saisir à la main')),
      x ? h('button', { class: 'danger', onclick: () => invalider(x.uid, 'cette pièce') }, 'Invalider (perte, vol, erreur)') : null,
      type === 'ast' && AP.preparable(p) ? h('button', { class: 'secondaire', title: 'Cerfa 15646 prérempli d\'après les pièces de l\'enfant et du parent', onclick: () => afficher('astPrep', { id: p.id }) }, pt(AP.astBonne(p, base.voyage) ? 'gris' : 'orange'), ' Éditer l\'AST préremplie') : null),
    liste.length ? h('details', { open: !x }, h('summary', {}, `Autres pièces reçues (${liste.length})`),
      h('ul', { class: 'liste-bilan' }, liste.map(y => h('li', {}, pt(y.invalide ? 'rouge' : 'gris'), h('div', {},
        h('div', {}, resume(type, y)),
        h('div', { class: 'muted' }, y.invalide ? `Invalidée le ${fr(y.invalide.le.slice(0, 10))} (${y.invalide.par}) : ${y.invalide.motif}` : `Reçue le ${fr((y.recuLe || y.valideLe || '').slice(0, 10))}, validée par ${y.validePar}`),
        y.invalide ? null : h('div', { class: 'boutons serres' },
          h('button', { class: 'petit', onclick: () => { Pi.retenir(p, type, y.uid); const t = apresDepot(p, type); sauver(`${SORTES[type]} retenue : ${resume(type, y)}`); if (t) message(t.trim()); } }, 'Retenir celle-ci'),
          h('button', { class: 'petit danger', onclick: () => invalider(y.uid, 'cette pièce') }, 'Invalider'))))))) : null);
}

// saisie ou correction d'une pièce (sans photo, ou depuis une lecture)
const blocImages = images => images && images.length ? h('section', {}, h('div', { class: 'vignettes' }, images.map(cv => { cv.addEventListener('click', () => cv.classList.toggle('grand')); return cv; })),
  h('p', { class: 'hint' }, 'Image affichée pour la saisie seulement : elle n\'est pas enregistrée.')) : null;
VUES.saisie = (c, { id, cible, lu, images, mode = 'nouvelle' }) => {
  const p = structuredClone(base.personnes.get(id));
  const corriger = mode === 'corriger' && p[cible];
  const f = formIdentite(lu || (corriger ? p[cible] : {}));
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('fiche', { id }); } }, '← Retour au dossier')),
    h('h1', {}, `${corriger ? 'Corriger : ' : ''}${PARENTS.includes(cible) ? SORTES[cible] : 'pièce d\'identité'} — ${p.nom} ${p.prenom}`), blocImages(images),
    h('section', {}, f.bloc, h('div', { class: 'boutons' }, h('button', { onclick: async () => {
      let val; try { val = f.lire(); } catch (e) { return message(e.message, true); }
      let quoi;
      if (corriger) { Pi.corriger(p, cible, { ...val, ...signature() }); quoi = 'corrigée'; }
      else { quoi = await deposer(p, cible, val); if (!quoi) return; }
      const suite = apresDepot(p, cible);
      const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer([p], `${SORTES[cible]} ${quoi}`); return true; });
      if (ok) { message(`${SORTES[cible]} ${quoi}.${suite}`); afficher('fiche', { id }); }
    } }, 'Valider et enregistrer'))));
};

/**
 * Saisie de l'AST. `lecture` (facultatif) = résultat de D.lireAst sur la photo :
 *  - imprimée (remplie en ligne) : champs préremplis d'après la lecture, comparés aux pièces du dossier ;
 *  - manuscrite : l'écriture n'est pas lue ; champs préremplis d'après les pièces déjà saisies.
 */
/** Extraits de la photo de l'AST, case par case (calculés avant que la photo soit libérée). */
const extraitsAst = lecture => {
  if (!lecture || !lecture.zones) return null;
  const z = lecture.zones;
  // signature : sous la ligne « DATE … Signature du titulaire »
  const out = Object.fromEntries([...Object.entries(z).map(([k, l]) => [k, L.extraitZone(l)]),
    ['signee', L.extraitZone(z.dateSignature || z.signee, { haut: 0.6, bas: 3 })]].filter(([, x]) => x));
  return Object.keys(out).length ? out : null;
};
// un extrait (canvas) ne peut être affiché qu'à un seul endroit : copie pour un second emplacement
const copieCanvas = x => { if (!x) return null; const c = document.createElement('canvas'); c.className = x.className; c.width = x.width; c.height = x.height; c.getContext('2d').drawImage(x, 0, 0); return c; };

VUES.ast = (c, { id, images, mode = 'nouvelle', lecture = null, extraits = null }) => {
  const p = structuredClone(base.personnes.get(id));
  const corriger = mode === 'corriger' && p.ast;
  const sgAst = signataire(p);
  const enfant = p.identite || {}, par = (sgAst && sgAst.piece) || p.mere || p.pere || p.tuteur || {};
  const lu = lecture && lecture.imprimee ? lecture.champs : null;
  // l'AST lue est comparée à la pièce du parent dont le nom correspond (père, mère ou autre responsable)
  const parLu = lu ? (PARENTS.map(t => p[t]).find(x => x && nomsPiece(x).some(n => cle(n) === cle(lu.signataireNom) || cle(n) === cle(sansPrefixeUsage(lu.signataireNomUsage)))) || par) : par;
  const cmp = lu ? D.comparerAst(lu, p.identite, parLu.nom ? parLu : null) : { etats: {}, notes: {} };
  // valeur proposée : correction > lecture de l'AST imprimée > pièces du dossier
  const a = corriger ? p.ast : {};
  const val0 = (k, depuisPieces) => a[k] ?? (lu && lu[k] ? (cmp.etats[k] === 'vert' && depuisPieces ? depuisPieces : lu[k]) : depuisPieces) ?? '';
  const typePar = PARENTS.find(t => p[t] === (lu ? parLu : par));
  const qualiteProposee = a.qualite ? '' : typePar === 'mere' ? 'mère' : typePar === 'pere' ? 'père' : typePar === 'tuteur' ? 'tuteur ou tutrice' : '';
  const champ = (lib, k, depuisPieces, attrs = {}) => {
    const i = h('input', { type: 'text', value: val0(k, depuisPieces), ...attrs });
    const e = cmp.etats[k], n = cmp.notes[k];
    return { entree: i, bloc: h('div', { class: lu ? 'champ' : '' }, lu ? pt(e || 'orange') : null, h('div', {}, h('label', {}, lib), i, n ? h('div', { class: 'note' }, n) : null, ...extrait(k))) };
  };
  // sous chaque case : l'extrait de la photo à comparer (AST manuscrite comme imprimée)
  const ex = extraits || {};
  const extrait = (...cles) => cles.map(k => copieCanvas(ex[k])).filter(Boolean);
  const eN = champ('Nom de l\'enfant', 'enfantNom', enfant.nom || p.nom), eP = champ('Prénoms de l\'enfant', 'enfantPrenoms', enfant.prenoms || p.prenom);
  const sN = champ('Nom du parent signataire', 'signataireNom', par.nom), sP = champ('Prénoms du parent signataire', 'signatairePrenoms', par.prenoms);
  // case « Nom d'usage » (ex. nom d'épouse), juste sous le nom sur le Cerfa ; proposée d'après la pièce du parent si elle l'imprime
  const sNU = champ('Nom d\'usage du parent (s\'il est rempli)', 'signataireNomUsage', sansPrefixeUsage(par.nomUsage) || '');
  const qual = h('select', {}, ['', 'mère', 'père', 'tuteur ou tutrice', 'autre titulaire de l\'autorité parentale'].map(q => h('option', { value: q, selected: (a.qualite || qualiteProposee) === q }, q || '—')));
  const tel = champ('Téléphone du parent (contact d\'urgence)', 'telephone', '', { type: 'tel' }), mail = champ('Courriel du parent', 'courriel', '', { type: 'email' });
  const fin = champDate(a.finValidite || (lu && lu.finValidite));
  const dsig = champDate(a.dateSignature || (lu && lu.dateSignature));
  const signee = h('input', { type: 'checkbox', checked: a.signee });
  // partie 5 : pièce jointe par le signataire (type coché, date de délivrance), comparée à la pièce reçue
  const pType = h('select', {}, [['', '—'], ['cni', 'Carte nationale d\'identité'], ['passeport', 'Passeport'], ['autre', 'Autre']].map(([v, t]) => h('option', { value: v, selected: (a.pieceType || '') === v }, t)));
  const pDeliv = champDate(a.pieceDelivrance || (lu && lu.pieceDelivrance));
  const parRecue = (lu ? parLu : par) || {};
  const notePiece = parRecue.nom ? `Pièce reçue du parent : ${parRecue.piece === 'P' ? 'passeport' : parRecue.piece === 'I' ? 'carte d\'identité' : 'pièce'}${parRecue.delivrance ? `, délivrée le ${fr(parRecue.delivrance)}` : ', date de délivrance non saisie'}` : 'Pièce du parent pas encore reçue';
  const bandeau = lecture && !corriger
    ? (lecture.imprimee
      ? h('div', { class: 'bandeau vert' }, `AST remplie en ligne : ${lecture.plausibles} champ(s) clé(s) lus sur ${lecture.total}, comparés aux pièces du dossier. Vérifiez sur l'image, en particulier la date de fin et la case cochée (qualité).`)
      : h('div', { class: 'bandeau orange' }, 'AST manuscrite : l\'écriture n\'est pas lue (trop incertaine). Les champs sont préremplis d\'après les pièces déjà saisies ; vérifiez sur l\'image et complétez.'))
    : null;
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('fiche', { id }); } }, '← Retour au dossier')),
    h('h1', {}, `${corriger ? 'Corriger l\'AST' : p.ast ? 'Nouvelle AST (refaite)' : 'AST'} — ${p.nom} ${p.prenom}`), blocImages(images),
    h('section', {}, bandeau, h('p', { class: 'hint' }, 'Formulaire Cerfa 15646. Le signataire est retrouvé parmi les pièces des parents par son nom ou son nom d\'usage. Le livret de famille n\'est exigé que si le nom de l\'enfant ne se retrouve dans aucun nom du parent (naissance ou usage, sur sa pièce ou sur l\'AST ; une partie d\'un nom composé suffit).'),
      h('div', { class: extraits ? 'ast-extraits' : 'grille' }, eN.bloc, eP.bloc, sN.bloc, sNU.bloc, sP.bloc,
        h('div', {}, h('label', {}, 'Qualité du signataire (case cochée)'), qual, qualiteProposee && !a.qualite ? h('div', { class: 'note' }, 'proposée d\'après la pièce du parent : vérifiez la case cochée') : null, ...extrait('qualite')),
        tel.bloc, mail.bloc,
        h('div', {}, h('label', {}, 'Sortie autorisée jusqu\'au'), fin, ...extrait('finValidite')), h('div', {}, h('label', {}, 'Date de signature'), dsig, ...extrait('dateSignature'))),
      h('label', { class: 'case' }, signee, 'Le formulaire est signé'), ...extrait('signee'),
      h('h3', {}, 'Partie 5 : pièce d\'identité jointe par le signataire'),
      h('div', { class: extraits ? 'ast-extraits' : 'grille' },
        h('div', {}, h('label', {}, 'Type de document (case cochée)'), pType, ...extrait('pieceType')),
        h('div', {}, h('label', {}, 'Délivré(e) le'), pDeliv, h('div', { class: 'note' }, notePiece), ...extrait('pieceDelivrance'))),
      h('div', { class: 'boutons' }, h('button', { onclick: async () => {
        const val = { enfantNom: eN.entree.value.trim(), enfantPrenoms: eP.entree.value.trim(), signataireNom: sN.entree.value.trim(), signataireNomUsage: sNU.entree.value.trim(),
          signatairePrenoms: sP.entree.value.trim(), qualite: qual.value, telephone: tel.entree.value.trim(), courriel: mail.entree.value.trim(),
          finValidite: fin.value, dateSignature: dsig.value, signee: signee.checked, pieceType: pType.value, pieceDelivrance: pDeliv.value, ...(lu ? { lue: lecture.imprimee ? 'imprimée' : 'manuscrite' } : {}) };
        if (val.dateSignature && val.finValidite) {
          const max = new Date(val.dateSignature + 'T00:00:00Z'); max.setUTCFullYear(max.getUTCFullYear() + 1);
          if (val.finValidite > max.toISOString().slice(0, 10) && !confirm('La durée dépasse un an après la signature, ce que le Cerfa interdit. Enregistrer quand même ?')) return;
        }
        let quoi;
        if (corriger) { Pi.corriger(p, 'ast', { ...val, ...signature() }); quoi = 'corrigée'; }
        else { quoi = await deposer(p, 'ast', val); if (!quoi) return; }
        const suite = apresDepot(p, 'ast');
        const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer([p], `AST ${quoi}`); return true; });
        if (ok) { message(`AST ${quoi}.${suite}`); afficher('fiche', { id }); }
      } }, 'Valider et enregistrer'))));
};

// =====================================================================
// AST préparée par l'appli : Cerfa 15646 prérempli, PDF, courriel, lot
// =====================================================================
let modeleCerfa = null;
async function chargerCerfa() {
  if (!modeleCerfa) { const m = await AP.modeleGarde(); if (m) modeleCerfa = { octets: m.octets, nom: m.nom }; }
  return modeleCerfa;
}
/** Le formulaire officiel, choisi une fois et gardé sur l'appareil (jamais dans le dépôt, jamais envoyé). */
function blocModeleCerfa() {
  const zone = h('div');
  const fichier = h('input', { type: 'file', accept: 'application/pdf,.pdf', onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    const octets = new Uint8Array(await f.arrayBuffer());
    const ok = await agir('Vérification du formulaire…', async () => { await AP.verifierModele(octets); return true; });
    if (!ok) return;
    await AP.garderModele(octets, f.name);
    modeleCerfa = { octets, nom: f.name }; maj();
  } });
  const maj = () => zone.replaceChildren(modeleCerfa
    ? h('p', { class: 'hint' }, pt('vert'), ` Formulaire officiel prêt : ${modeleCerfa.nom}. `, h('button', { class: 'petit secondaire', onclick: async () => { modeleCerfa = null; await AP.oublierModele(); maj(); } }, 'Oublier sur cet appareil'))
    : h('div', { class: 'bandeau orange' }, h('p', {}, 'Choisissez une fois le formulaire officiel Cerfa 15646 « Autorisation de sortie du territoire » (PDF à remplir, téléchargé sur service-public.gouv.fr). Il est gardé sur cet appareil, jamais envoyé.'), fichier));
  maj(); chargerCerfa().then(maj);
  return zone;
}
const modeleMessageAst = () => ({ ...K.AST_DEFAUT, ...(base.voyage.courrierAst || {}) });
/** Ce qu'on écrit à la famille : l'AST jointe, puis ce qui manque encore au dossier (mêmes phrases que la relance). */
function manqueAst(p) {
  const i = bilan(p, base.voyage).items.find(x => x.cle === 'ast');
  const recue = p.ast && !p.ast.prepare && i && i.etat !== 'vert' ? ` (celle reçue ne convient pas : ${i.texte})` : '';
  return [`l'autorisation de sortie du territoire ci-jointe, préremplie : à vérifier, compléter, dater et signer${recue}`,
    ...manquePourFamille(p).filter(m => !/^l'autorisation de sortie/.test(m))];
}
function enregistrerFichier(octets, nom, type = 'application/pdf') {
  const a = h('a', { href: URL.createObjectURL(new Blob([octets], { type })), download: nom });
  document.body.append(a); a.click(); a.remove();
}
/** PDF d'une famille : page de garde (le message) puis le Cerfa rempli. */
async function pdfAst(p, val, { aplatir = false } = {}) {
  if (!(await chargerCerfa())) throw new Error('Choisissez d\'abord le formulaire officiel Cerfa 15646.');
  const couverture = await K.fabriquer([{ ...p, manque: manqueAst(p) }], base.voyage, modeleMessageAst(), { filigrane: filigrane() });
  return AP.remplir(modeleCerfa.octets, val, { couverture, aplatir, filigrane: filigrane() });
}
const valeursDe = C => Object.fromEntries(Object.entries(C).map(([k, x]) => [k, x.v]));
/** Garde l'AST préparée dans le dossier (« à faire signer »), sauf si l'AST retenue est déjà bonne. Une AST signée n'est jamais remplacée. */
function noterPreparee(p, val, place, extra = {}) {
  if (AP.astBonne(p, base.voyage)) return false;
  const x = { ...AP.versDossier(val, place), ...extra, ...signature() };
  const deja = AP.astPreparee(p);
  if (deja === p.ast) Pi.corriger(p, 'ast', x);
  else if (deja) Object.assign(deja, x);                  // préparée gardée à côté d'une AST signée : mise à jour
  // une AST signée encore acceptable (valable au retour, même sans marge) reste la retenue ; une AST signée périmée avant le retour passe dans les autres pièces
  else Pi.ajouter(p, 'ast', x, !(p.ast && p.ast.signee && p.ast.finValidite && p.ast.finValidite >= base.voyage.retour));
  return true;
}
/** Courriel depuis la boîte du prof : feuille de partage (PDF joint) si l'appareil la propose, sinon PDF téléchargé + courriel prérempli. */
async function envoyerAst(p, octets, courriel) {
  const nom = AP.nomFichier(p), t = K.texteMessage(modeleMessageAst(), { ...p, manque: manqueAst(p) }, base.voyage);
  const f = new File([octets], nom, { type: 'application/pdf' });
  if (courriel) { try { await navigator.clipboard.writeText(courriel); } catch { /* presse-papiers refusé */ } }
  if (navigator.canShare && navigator.share) {
    let peut = false; try { peut = navigator.canShare({ files: [f] }); } catch { /* non */ }
    if (peut) {
      try { await navigator.share({ files: [f], title: t.sujet, text: t.corps }); return 'partage'; }
      catch (e) { if (e && e.name === 'AbortError') return null; }
    }
  }
  enregistrerFichier(octets, nom);
  const a = h('a', { href: `mailto:${encodeURIComponent(courriel || '')}?subject=${encodeURIComponent(t.sujet)}&body=${encodeURIComponent(`${t.corps}\n\n[Pièce jointe à ajouter : ${nom}, enregistré dans vos téléchargements]`)}` });
  document.body.append(a); a.click(); a.remove();
  return 'courriel';
}
const messageEnvoi = (mode, courriel) => mode === 'partage'
  ? `PDF transmis à l'appli de messagerie choisie.${courriel ? ` Adresse du parent copiée : ${courriel} (à coller dans « À »).` : ' Adresse du parent inconnue : à saisir.'}`
  : `PDF enregistré dans vos téléchargements et courriel prérempli ouvert : joignez le PDF avant d'envoyer.${courriel ? '' : ' Adresse du parent inconnue : à saisir.'}`;

VUES.astPrep = (c, { id, place = null }) => {
  const p = structuredClone(base.personnes.get(id)), v = base.voyage;
  const retour = h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('fiche', { id }); } }, '← Retour au dossier'));
  if (!AP.preparable(p)) return ap(c, retour, h('h1', {}, 'AST préremplie'), h('p', {}, 'Il faut la pièce d\'identité de l\'enfant et celle d\'au moins un parent.'));
  const { presents, propose } = AP.parentsPossibles(p);
  if (!presents.includes(place)) place = propose;
  const C = AP.preparer(p, place, v, { contacts: (entreeDe(p) || {}).contacts || [] });
  const bonne = AP.astBonne(p, v);
  const entrees = {};
  const bloc = ([k, lib, sorte]) => {
    const x = C[k];
    const sel = (opts) => h('select', {}, opts.map(([o, t]) => h('option', { value: o, selected: x.v === o }, t)));
    const e = sorte === 'date' ? champDate(x.v)
      : sorte === 'qualite' ? sel([['pere', 'Père'], ['mere', 'Mère'], ['autre', 'Autre']])
      : sorte === 'type' ? sel([['', '—'], ['cni', 'Carte nationale d\'identité'], ['passeport', 'Passeport'], ['autre', 'Autre']])
      : sorte === 'voie' ? h('input', { type: 'text', value: x.v, list: 'types-voie' })
      : h('input', { type: k === 'courriel' ? 'email' : k === 'telephone' ? 'tel' : 'text', value: x.v });
    entrees[k] = e;
    return h('div', { class: 'champ' }, pt(x.etat), h('div', {}, h('label', {}, lib), e, h('div', { class: 'note' }, x.source)));
  };
  const lire = () => Object.fromEntries(Object.entries(entrees).map(([k, e]) => [k, String(e.value || '').trim()]));
  const choixParent = presents.length > 1
    ? h('div', {}, h('label', {}, 'Parent signataire'), h('select', { onchange: e => afficher('astPrep', { id, place: e.target.value }) }, presents.map(t => h('option', { value: t, selected: t === place }, LIBELLE_PARENT[t] + (t === propose ? ' (proposé)' : '')))))
    : h('p', { class: 'hint' }, `Parent signataire : ${LIBELLE_PARENT[place]} (seule pièce de parent reçue).`);
  const groupes = [['1. Enfant', 0, 5], ['2. Parent signataire', 5, 14], ['Adresse et contact', 14, 23], ['3. Durée', 23, 24], ['5. Pièce jointe par le parent', 24, 28]];
  const apres = async (val, extra = {}) => {
    const q = structuredClone(base.personnes.get(id));
    if (!noterPreparee(q, val, place, extra)) return false;
    return agir('Enregistrement chiffré…', async () => { await base.enregistrer([q], 'AST préparée par l\'appli (à faire signer)'); return true; });
  };
  ap(c, retour, h('h1', {}, `AST préremplie — ${p.nom} ${p.prenom}`), blocModeleCerfa(),
    h('datalist', { id: 'types-voie' }, AP.TYPES_VOIE.map(t => h('option', { value: t }))),
    h('section', {}, choixParent,
      h('p', { class: 'hint' }, 'Formulaire Cerfa 15646 prérempli d\'après les pièces de l\'enfant et du parent, les téléphones de l\'ENT et les dates du voyage. ', pt('vert'), ' tiré d\'une pièce, de l\'ENT ou du voyage ; ', pt('orange'), ' à compléter, ou repris d\'une AST déjà validée (sans vérification sur une pièce). Signature et date de signature restent vierges : la famille date et signe. Une valeur contestée de l\'AST reçue n\'est jamais reprise.'),
      ...groupes.map(([t, a, b]) => h('div', {}, h('h3', {}, t), h('div', { class: 'grille' }, CASES_AST_PREP().slice(a, b).map(bloc)))),
      h('p', { class: 'hint' }, bonne
        ? 'L\'AST retenue est déjà bonne (signée, valable plus d\'une semaine après le retour) : le PDF est fabriqué, le dossier n\'est pas modifié.'
        : 'À l\'enregistrement du PDF ou à l\'envoi, l\'AST préparée est gardée dans le dossier « à faire signer » jusqu\'au retour de l\'exemplaire signé. Une AST signée encore valable au retour reste la retenue ; sinon l\'AST reçue passe dans les autres pièces (rien n\'est effacé).'),
      h('p', { class: 'hint' }, 'Courriel et adresse viennent des fiches de l\'ENT (adresse découpée par l\'appli : à relire), sinon d\'une AST déjà validée, sinon saisissez-les.'),
      h('div', { class: 'boutons' },
        h('button', { onclick: async () => {
          const val = lire(), o = await agir('Fabrication du PDF…', () => pdfAst(p, val)); if (!o) return;
          enregistrerFichier(o, AP.nomFichier(p));
          const ok = await apres(val);
          message(`PDF prêt${ok ? ' ; AST gardée dans le dossier, à faire signer' : ''}. Il contient des données personnelles : supprimez le fichier après usage.`);
          if (ok) afficher('fiche', { id });
        } }, 'PDF'),
        h('button', { class: 'secondaire', onclick: async () => {
          const val = lire(), o = await agir('Fabrication du PDF…', () => pdfAst(p, val)); if (!o) return;
          const mode = await envoyerAst(p, o, val.courriel); if (!mode) return;
          await apres(val, { envoyeeLe: new Date().toISOString() });
          message(messageEnvoi(mode, val.courriel));
        } }, 'Envoyer par courriel'))));
};
const CASES_AST_PREP = () => AP.CASES;

VUES.astLot = (c, { ids = [] }) => {
  const v = base.voyage;
  const liste = ids.map(i => base.personnes.get(i)).filter(p => p && p.statut === 'eleve');
  const ok = liste.filter(AP.preparable), sans = liste.filter(p => !AP.preparable(p));
  const coches = new Map(ok.map(p => [p.id, h('input', { type: 'checkbox', checked: true })]));
  const choisis = () => ok.filter(p => coches.get(p.id).checked);
  const etat = id => { const a = AP.astPreparee(base.personnes.get(id)); return a && a.envoyeeLe ? ['vert', `envoyée le ${fr(a.envoyeeLe.slice(0, 10))}`] : ['orange', 'à envoyer']; };
  const cellulesEtat = new Map();
  const majEtat = id => { const [e, t] = etat(id); cellulesEtat.get(id).replaceChildren(pt(e), ` ${t}`); };
  /** Prépare un dossier avec le parent proposé ; garde l'AST « à faire signer » s'il n'en a pas de bonne. */
  const un = async (id, opts = {}, extra) => {
    const q = structuredClone(base.personnes.get(id)), place = AP.parentsPossibles(q).propose;
    const val = valeursDe(AP.preparer(q, place, v, { contacts: (entreeDe(q) || {}).contacts || [] }));
    const octets = await pdfAst(q, val, opts);
    const modifie = extra !== false && noterPreparee(q, val, place, extra || {});
    return { q, val, octets, modifie };
  };
  const tous = async (opts) => {
    const sel = choisis(); if (!sel.length) throw new Error('Aucun dossier coché.');
    const out = [];
    for (const p of sel) out.push(await un(p.id, opts));
    const modifies = out.filter(o => o.modifie).map(o => o.q);
    if (modifies.length) await base.enregistrer(modifies, `${modifies.length} AST préparée(s) par l'appli (à faire signer)`);
    return out;
  };
  const corps = h('tbody', {}, ok.map(p => {
    const place = AP.parentsPossibles(p).propose, cel = h('td');
    cellulesEtat.set(p.id, cel);
    return h('tr', {}, h('td', {}, coches.get(p.id)), h('td', {}, h('b', {}, `${p.nom} ${p.prenom}`), h('div', { class: 'muted' }, p.classe || '')),
      h('td', {}, LIBELLE_PARENT[place]), cel,
      h('td', {}, h('div', { class: 'boutons serres' },
        h('button', { class: 'petit', onclick: async () => {
          const r = await agir('Fabrication du PDF…', () => un(p.id, {}, false)); if (!r) return;
          const mode = await envoyerAst(r.q, r.octets, r.val.courriel); if (!mode) return;
          const q = structuredClone(base.personnes.get(p.id));
          if (noterPreparee(q, r.val, AP.parentsPossibles(q).propose, { envoyeeLe: new Date().toISOString() }))
            await agir('Enregistrement chiffré…', async () => { await base.enregistrer([q], 'AST préparée envoyée à la famille'); return true; });
          majEtat(p.id); message(messageEnvoi(mode, r.val.courriel));
        } }, 'Envoyer'),
        h('button', { class: 'petit secondaire', onclick: () => afficher('astPrep', { id: p.id }) }, 'Éditer'))));
  }));
  ok.forEach(p => majEtat(p.id));
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('verification'); } }, '← Retour à la vérification')),
    h('h1', {}, 'AST à corriger : préparation en lot'), blocModeleCerfa(),
    h('section', {},
      h('p', { class: 'hint' }, 'Chaque AST est préremplie avec le parent proposé (le signataire de l\'AST reçue, sinon la mère, puis le père) ; pour en changer ou compléter une case, « Éditer ». Seuls les dossiers cochés sont préparés, gardés « à faire signer » et envoyés. Chaque PDF commence par le message à la famille (ce qui manque ou est à corriger), puis le Cerfa.'),
      h('div', { class: 'boutons serres' },
        h('button', { class: 'petit secondaire', onclick: () => coches.forEach(x => { x.checked = true; }) }, 'Tout cocher'),
        h('button', { class: 'petit secondaire', onclick: () => coches.forEach(x => { x.checked = false; }) }, 'Tout décocher')),
      h('div', { class: 'tableau-large' }, h('table', { class: 'lot-ast' }, h('thead', {}, h('tr', {}, ['', 'Élève', 'Parent', 'Envoi', ''].map(t => h('th', {}, t)))), corps)),
      sans.length ? h('p', { class: 'hint' }, `Non préparables (il manque la pièce de l'enfant ou celle d'un parent) : ${sans.map(p => `${p.nom} ${p.prenom}`).join(', ')}.`) : null,
      h('div', { class: 'boutons' },
        h('button', { onclick: async () => {
          const out = await agir('Fabrication des PDF…', () => tous({})); if (!out) return;
          enregistrerFichier(XL.zip(out.map(o => ({ nom: AP.nomFichier(o.q), octets: o.octets }))), `ast-a-faire-signer-${new Date().toISOString().slice(0, 10)}.zip`, 'application/zip');
          ok.forEach(p => majEtat(p.id));
          message(`${out.length} PDF dans le fichier .zip (un par famille). Données personnelles : supprimez le fichier après usage.`);
        } }, 'Télécharger les PDF (.zip)'),
        h('button', { class: 'secondaire', onclick: async () => {
          const out = await agir('Fabrication du PDF…', async () => { const r = await tous({ aplatir: true }); return AP.reunir(r.map(o => o.octets)); }); if (!out) return;
          enregistrerFichier(out, `ast-a-imprimer-${new Date().toISOString().slice(0, 10)}.pdf`);
          ok.forEach(p => majEtat(p.id));
          message('PDF prêt : toutes les AST cochées à la suite, chacune précédée de son message. Données personnelles : supprimez le fichier après usage.');
        } }, 'Un seul PDF à imprimer'))));
};

/** Saisie ou correction d'une CEAM ; `lecture` = résultat de D.lireCeam sur la photo. */
VUES.ceam = (c, { id, images, mode = 'nouvelle', lecture = null }) => {
  const p = structuredClone(base.personnes.get(id));
  const corriger = mode === 'corriger' && p.ceam;
  const a = corriger ? p.ceam : { ...(lecture || {}) };
  const cmp = D.comparerCeam(a, p.identite);
  // champ non lu sur la carte : repris de la pièce d'identité retenue, en orange, à vérifier
  if (lecture && !corriger && p.identite) for (const [k, depuis] of [['nom', p.identite.nom], ['prenoms', p.identite.prenoms], ['naissance', p.identite.naissance]]) {
    if (!a[k] && depuis) { a[k] = depuis; cmp.etats[k] = 'orange'; cmp.notes[k] = 'non lu sur la carte : repris de la pièce d\'identité, à vérifier'; }
  }
  const champ = (lib, k, type = 'text') => {
    const i = type === 'date' ? champDate(a[k]) : h('input', { type, value: a[k] || '' });
    const point = pt(lecture || corriger ? cmp.etats[k] : null);
    i.addEventListener('input', () => { point.className = 'pt ' + (i.value.trim() ? 'vert' : 'rouge'); });
    return { entree: i, bloc: h('div', { class: 'champ' }, point, h('div', {}, h('label', {}, lib), i, lecture ? h('div', { class: 'note' }, cmp.notes[k]) : null)) };
  };
  const nom = champ('Nom (case 3)', 'nom'), prenoms = champ('Prénoms (case 4)', 'prenoms'), naiss = champ('Date de naissance (case 5)', 'naissance', 'date'), exp = champ('Date d\'expiration (case 9)', 'expiration', 'date');
  const prov = h('input', { type: 'checkbox', checked: a.provisoire });
  if (!lecture && !corriger && p.identite) { nom.entree.value = p.identite.nom; prenoms.entree.value = p.identite.prenoms || ''; naiss.entree.value = p.identite.naissance || ''; }
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('fiche', { id }); } }, '← Retour au dossier')),
    h('h1', {}, `${corriger ? 'Corriger la CEAM' : 'CEAM'} — ${p.nom} ${p.prenom}`), blocImages(images),
    h('section', {}, lecture ? h('div', { class: 'bandeau vert' }, 'Carte lue : nom, prénoms et date de naissance comparés à la pièce d\'identité retenue. Vérifiez sur l\'image.') : null,
      h('p', { class: 'hint' }, 'Les numéros (sécurité sociale, organisme, carte) ne sont jamais enregistrés.'),
      h('div', { class: 'grille' }, nom.bloc, prenoms.bloc, naiss.bloc, exp.bloc),
      h('label', { class: 'case' }, prov, 'Certificat provisoire de remplacement (CPR) au lieu de la carte'),
      h('div', { class: 'boutons' }, h('button', { onclick: async () => {
        const val = { nom: nom.entree.value.trim(), prenoms: prenoms.entree.value.trim(), naissance: naiss.entree.value, expiration: exp.entree.value, provisoire: prov.checked };
        if (!val.expiration) return message('La date d\'expiration est obligatoire.', true);
        val.etats = D.comparerCeam(val, p.identite).etats;
        let quoi;
        if (corriger) { Pi.corriger(p, 'ceam', { ...val, ...signature() }); quoi = 'corrigée'; }
        else { quoi = await deposer(p, 'ceam', val); if (!quoi) return; }
        const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer([p], `CEAM ${quoi}`); return true; });
        if (ok) { message(`CEAM ${quoi}.`); afficher('fiche', { id }); }
      } }, 'Valider et enregistrer'))));
};

// =====================================================================
// Capture et lecture (dépôt par élève et en lot)
// =====================================================================
let attenteFichiers = null;
const depots = new Map();   // élève (ou 'lot') → images lues en attente de validation ; jamais enregistrées
const cleDepot = eleve => eleve ? eleve.id : 'lot';
$('#entreePhoto').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (attenteFichiers) attenteFichiers(f, 'appareil photo'); });
$('#entreeFichiers').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (attenteFichiers) attenteFichiers(f, 'import'); });

/** Ouvre l'appareil photo ou le choix de fichiers, lit les documents et affiche une carte par document trouvé. */
function capturer(mode, zone, eleve, rendu = afficherCartes) {
  attenteFichiers = async (fichiers, source) => {
    if (!fichiers.length) return;
    const unites = await agir('Préparation des images…', () => L.unitesDepuis(fichiers, source, t => attente(t)));
    if (!unites) return;
    depots.set(cleDepot(eleve), (depots.get(cleDepot(eleve)) || []).concat(unites));
    const ok = await agir('Lecture…', async () => {
      for (const [i, u] of unites.entries()) {
        const t0 = performance.now();
        const quoi = `${u.source === 'PDF' ? 'Page' : 'Photo'} ${i + 1}/${unites.length}`;
        await L.analyser(u, (t, part = 0) => attente(/^Chargement/.test(t) ? `${t} (avant la ${quoi.toLowerCase()})` : `${quoi} : ${t}`, i + part, unites.length));
        u.duree = Math.round(performance.now() - t0);   // temps de lecture (mode test de lecture)
      }
      return true;
    });
    if (!ok) return;
    rendu(zone, eleve);
    const photos = unites.some(u => u.source !== 'PDF');
    message(photos && source === 'import' ? 'Pensez à supprimer ces photos de la galerie (et de « Supprimés récemment »).' : 'Lecture terminée : vérifiez puis validez chaque document.');
  };
  $(mode === 'photo' ? '#entreePhoto' : '#entreeFichiers').click();
}

function afficherCartes(zone, eleve) {
  const reste = (depots.get(cleDepot(eleve)) || []).filter(u => !u.traitee);
  if (reste.length) depots.set(cleDepot(eleve), reste); else depots.delete(cleDepot(eleve));
  const pieces = L.regrouper(reste);
  zone.replaceChildren(...pieces.map(piece => carte(piece, zone, eleve)));
  if (pieces.length) zone.prepend(h('p', { class: 'hint' }, `${pieces.length} document(s) à valider. Les images restent sur cet appareil et disparaissent une fois traitées.`));
}

/** Dossier existant (actif ou désisté) correspondant à une pièce lue : même date de naissance et nom proche. */
function proposerVoyageur(lu) {
  const n = lu.champs.nom.valeur, d = lu.champs.naissance.valeur;
  const c = dossiers().filter(p => (p.identite ? p.identite.naissance : p.naissance) === d && (P.proche(p.nom, n) || (p.identite && P.proche(p.identite.nom, n))));
  return c.length === 1 ? c[0] : null;
}
const estAdulteNe = iso => iso && (new Date(base.voyage.depart) - new Date(iso)) / 3.156e10 >= 18;

/** Liste de choix du voyageur : dossiers, puis élèves de l'annuaire sans dossier actif (candidats en tête), puis création. */
function listeVoyageurs(lu, valeur) {
  let cands = [];
  if (lu) cands = P.candidats(base.annuaire, lu.champs.nom.valeur, lu.champs.prenoms.valeur, lu.champs.naissance.valeur);
  const actif = e => { const d = e.dossier && base.personnes.get(e.dossier); return d && !d.desiste; };
  const libre = base.annuaire.eleves.filter(e => !actif(e));
  const autres = libre.filter(e => !cands.includes(e)).sort(tri);
  const opt = (v, t) => h('option', { value: v, selected: v === valeur }, t);
  return h('select', {}, opt('', '— choisir l\'élève ou l\'adulte concerné —'),
    h('optgroup', { label: 'Dossiers' }, dossiers().map(p => opt(p.id, `${p.nom} ${p.prenom}${p.classe ? ' (' + p.classe + ')' : p.statut === 'adulte' ? ' (adulte)' : ''}${p.desiste ? ' — désisté' : ''}`))),
    cands.filter(e => !actif(e)).length ? h('optgroup', { label: 'Annuaire : correspondances possibles' }, cands.filter(e => !actif(e)).map(e => opt('a:' + e.id, `★ ${e.nom} ${e.prenom} (${e.classe}) — à inscrire`))) : null,
    autres.length ? h('optgroup', { label: 'Annuaire des classes : à inscrire' }, autres.map(e => opt('a:' + e.id, `${e.nom} ${e.prenom} (${e.classe})`))) : null,
    lu ? h('optgroup', { label: 'Créer' }, opt('__eleve', '➕ Nouvel élève hors des classes importées'), opt('__adulte', '➕ Nouvel adulte (prof, accompagnateur)')) : null);
}

/** Traduit le choix en dossier à enregistrer (copie), avec l'annuaire modifié s'il faut inscrire ou réintégrer. */
function resoudre(valeur, lecture) {
  if (!valeur) { message('Choisissez l\'élève ou l\'adulte concerné.', true); return null; }
  const reintegrer = p => {
    if (!p.desiste) return true;
    if (!confirm(`${p.nom} ${p.prenom} s'était désisté. Le réintégrer au voyage ?`)) return false;
    delete p.desiste; return true;
  };
  if (valeur.startsWith('a:')) {
    const a = structuredClone(base.annuaire), e = a.eleves.find(x => x.id === valeur.slice(2));
    const ex = e.dossier && base.personnes.get(e.dossier);
    const p = ex ? structuredClone(ex) : { id: base.nouvelId(), statut: 'eleve', nom: e.nom, prenom: e.prenom, naissance: e.naissance, sexe: '', classe: e.classe, annuaireId: e.id, provisoire: true };
    if (!reintegrer(p)) return null;
    e.inscrit = true; e.dossier = p.id;
    return { p, annuaire: a };
  }
  if (valeur === '__eleve' || valeur === '__adulte') {
    let classe = '';
    if (valeur === '__eleve') { classe = prompt('Classe de cet élève (hors des classes importées) :', ''); if (classe === null) return null; }
    return { p: { id: base.nouvelId(), statut: valeur === '__eleve' ? 'eleve' : 'adulte', nom: lecture.nom, prenom: premierPrenom(lecture.prenoms), naissance: lecture.naissance, sexe: lecture.sexe, classe: classe.trim() }, annuaire: null };
  }
  const ex = base.personnes.get(valeur);
  if (!ex) return null;
  const p = structuredClone(ex);
  let annuaire = null;
  if (p.desiste) {
    if (!reintegrer(p)) return null;
    const e = p.annuaireId && entreeAnnuaire(p.annuaireId);
    if (e) { annuaire = structuredClone(base.annuaire); const x = annuaire.eleves.find(y => y.id === e.id); x.inscrit = true; x.dossier = p.id; }
  }
  return { p, annuaire };
}

// ---------- cartes de dépôt : une carte par document (dossier, lot, mode test) ----------
// Chaque document reste une carte de la liste, avec ses cases, l'extrait de la photo sous chaque case,
// la destination proposée (vert : sûre ; orange : à confirmer ; rouge : à choisir) et un seul bouton « Valider ».
const LIBELLE_PLACE = { identite: 'sa propre pièce', mere: 'pièce de la mère', pere: 'pièce du père', tuteur: 'pièce de l\'autre responsable' };
const PLACE_COURTE = { identite: 'sa pièce', mere: 'mère', pere: 'père', tuteur: 'autre responsable' };
const naissanceDe = p => (p.identite ? p.identite.naissance : p.naissance) || '';
const nomsDossier = p => [p.nom, p.identite && p.identite.nom, p.identite && sansPrefixeUsage(p.identite.nomUsage)].filter(Boolean).map(cle);
const prenomDossier = p => cle(p.identite ? premierPrenom(p.identite.prenoms) : premierPrenom(p.prenom));
const libelleDossier = p => `${p.nom} ${p.prenom}${p.classe ? ' · ' + p.classe : p.statut === 'adulte' ? ' · adulte' : ''}${naissanceDe(p) ? ' · né(e) le ' + fr(naissanceDe(p)) : ''}`;
const libelleAnnuaireCourt = e => `${e.nom} ${e.prenom} · ${e.classe} · à inscrire`;
const placeDeQualite = q => /m.re/i.test(q || '') ? 'mere' : /p.re/i.test(q || '') ? 'pere' : q ? 'tuteur' : null;
const placeDeSexe = sx => sx === 'F' ? 'mere' : sx === 'M' ? 'pere' : null;

/** Dossiers (et élèves de l'annuaire) d'une personne d'après nom, prénoms, naissance : { surs, proches, annuaire }. */
function correspondances(nom, prenoms, naissance, { eleves = false } = {}) {
  const n = cle(sansPrefixeUsage(nom)), pr = cle(premierPrenom(prenoms));
  if (!n) return { surs: [], proches: [], annuaire: [] };
  const base0 = (eleves ? voyageurs().filter(p => p.statut === 'eleve') : dossiers());
  const memeNaiss = p => naissance && naissanceDe(p) === naissance;
  const surs = base0.filter(p => memeNaiss(p) && nomsDossier(p).includes(n) && (!pr || prenomDossier(p) === pr));
  const proches = surs.length ? [] : base0.filter(p => (memeNaiss(p) || !naissance) && (nomsDossier(p).some(x => P.proche(x, n))) && (!pr || P.proche(prenomDossier(p), pr)));
  const actif = e => { const d = e.dossier && base.personnes.get(e.dossier); return d && !d.desiste; };
  const annuaire = surs.length || proches.length ? [] : P.candidats(base.annuaire, nom, prenoms, naissance).filter(e => !actif(e) && P.proche(e.nom, nom));
  return { surs, proches, annuaire };
}

/** Parents : l'adulte de la pièce parmi les responsables de l'ENT, puis parmi les signataires d'AST. [{ p, place, source }] */
function parentsDe(v) {
  const noms = nomsPiece(v).map(cle), pr = cle(premierPrenom(v.prenoms));
  if (!noms.length || !pr) return [];
  const res = new Map();
  for (const p of voyageurs().filter(x => x.statut === 'eleve')) {
    const e = entreeDe(p);
    for (const k of (e && e.contacts) || []) {
      if ((noms.includes(cle(k.nom)) || noms.includes(cle(sansPrefixeUsage(k.nom)))) && cle(premierPrenom(k.prenom)) === pr)
        res.set(p.id, { p, place: ['mere', 'pere', 'tuteur'].includes(k.lien) ? k.lien : null, source: 'ENT', autre: k.lien === 'autre' });
    }
    for (const a of [p.ast, ...Pi.autres(p, 'ast')].filter(Boolean)) {
      if (nomsSignataire(a).some(x => noms.includes(cle(x))) && cle(premierPrenom(a.signatairePrenoms)) === pr) {
        const r = res.get(p.id);
        if (r) { r.ast = true; if (!r.place) r.place = placeDeQualite(a.qualite); }
        else res.set(p.id, { p, place: placeDeQualite(a.qualite), source: 'AST' });
      }
    }
  }
  return [...res.values()].map(r => ({ ...r, place: r.place || placeDeSexe(v.sexe) }));
}

/**
 * Destination proposée d'un document validé : { niveau, raison, cibles: [{ v, lib, place }], choix: [{ v, lib }], placeAChoisir, plusieurs }.
 * v = id d'un dossier, 'a:<id>' (élève de l'annuaire à inscrire) ; place = identite | mere | pere | tuteur (pièces) ou null.
 */
function destination(sorte, v, eleveFixe) {
  const d = { niveau: 'rouge', raison: '', cibles: [], choix: [], placeAChoisir: sorte === 'piece', plusieurs: false };
  const dossierChoix = p => ({ v: p.id, lib: libelleDossier(p) }), annChoix = e => ({ v: 'a:' + e.id, lib: libelleAnnuaireCourt(e) });
  if (sorte === 'piece') {
    const adulte = estAdulteNe(v.naissance);
    if (eleveFixe) {
      const ref = base.personnes.get(eleveFixe.id) || eleveFixe;
      const lib = libelleDossier(ref);
      const sienne = nomsPiece(v).map(cle).some(n => nomsDossier(ref).some(x => P.proche(x, n))) && (!naissanceDe(ref) || naissanceDe(ref) === v.naissance) && !(adulte && ref.statut === 'eleve');
      if (sienne || ref.statut === 'adulte') return { ...d, niveau: sienne ? 'vert' : 'orange', raison: sienne ? 'pièce de ce dossier' : 'nom ou date de naissance différents du dossier : vérifier', cibles: [{ v: ref.id, lib, place: 'identite' }] };
      const par = parentsDe(v).find(x => x.p.id === ref.id);
      const place = par ? par.place : placeDeSexe(v.sexe);
      const sur = par && par.place && !par.autre;
      return { ...d, niveau: sur ? 'vert' : place ? 'orange' : 'rouge', cibles: [{ v: ref.id, lib, place }],
        raison: sur ? `pièce d'un parent, retrouvé ${par.source === 'ENT' ? 'parmi les responsables de l\'ENT' : 'comme signataire de l\'AST'}` : place ? 'pièce d\'un adulte : place déduite du sexe, à confirmer' : 'pièce d\'un adulte : choisir mère, père ou autre responsable' };
    }
    const c = correspondances(v.nom, v.prenoms, v.naissance);
    if (c.surs.length === 1) return { ...d, niveau: 'vert', raison: 'même nom, même prénom, même date de naissance', cibles: [{ v: c.surs[0].id, lib: libelleDossier(c.surs[0]), place: 'identite' }] };
    if (!adulte || c.surs.length || c.proches.length) {
      const l = c.surs.length ? c.surs : c.proches;
      if (l.length) return { ...d, niveau: 'orange', raison: l.length > 1 ? 'plusieurs dossiers possibles' : 'nom ou prénom proche : vérifier', cibles: l.length === 1 ? [{ v: l[0].id, lib: libelleDossier(l[0]), place: 'identite' }] : [], choix: l.map(dossierChoix) };
      if (c.annuaire.length) return { ...d, niveau: 'orange', raison: c.annuaire.length > 1 ? 'élèves de l\'annuaire possibles, pas encore inscrits' : 'élève de l\'annuaire, pas encore inscrit : il sera inscrit', cibles: c.annuaire.length === 1 ? [{ v: 'a:' + c.annuaire[0].id, lib: libelleAnnuaireCourt(c.annuaire[0]), place: 'identite' }] : [], choix: c.annuaire.map(annChoix) };
      if (!adulte) return { ...d, raison: 'aucun dossier ni élève de l\'annuaire avec ce nom et cette date de naissance : choisir', choix: [] };
    }
    // adulte sans dossier à son nom : pièce d'un parent
    const pars = parentsDe(v);
    if (pars.length > 1) return { ...d, niveau: 'orange', plusieurs: true, raison: `parent de ${pars.length} élèves du voyage : la même pièce est rangée dans chaque dossier coché`, cibles: pars.map(x => ({ v: x.p.id, lib: libelleDossier(x.p), place: x.place })) };
    if (pars.length === 1) {
      const x = pars[0], sur = x.place && !x.autre;
      return { ...d, niveau: sur ? 'vert' : 'orange', cibles: [{ v: x.p.id, lib: libelleDossier(x.p), place: x.place }],
        raison: x.autre ? 'contact « autre » dans l\'ENT (grand-parent, proche…) : choisir la place' : sur ? `parent retrouvé ${x.source === 'ENT' ? 'parmi les responsables de l\'ENT' + (x.ast ? ' et signataire de l\'AST' : '') : 'comme signataire de l\'AST'}` : 'parent retrouvé, place inconnue : choisir' };
    }
    const n = nomsPiece(v).map(cle);
    const famille = voyageurs().filter(p => p.statut === 'eleve' && nomsDossier(p).some(x => n.includes(x)));
    if (famille.length) return { ...d, niveau: 'orange', raison: 'adulte du même nom de famille qu\'un élève (ni dans l\'ENT, ni signataire d\'AST) : vérifier que c\'est bien un parent', cibles: famille.length === 1 ? [{ v: famille[0].id, lib: libelleDossier(famille[0]), place: placeDeSexe(v.sexe) }] : [], choix: famille.map(dossierChoix) };
    return { ...d, raison: 'pièce d\'un adulte, introuvable dans l\'ENT et les AST : choisir l\'élève et la place', choix: [] };
  }
  // AST (l'enfant) et CEAM (le titulaire)
  if (eleveFixe) { const ref = base.personnes.get(eleveFixe.id) || eleveFixe; return { ...d, niveau: 'vert', raison: 'document de ce dossier', cibles: [{ v: ref.id, lib: libelleDossier(ref), place: null }], placeAChoisir: false }; }
  const c = correspondances(v.nom, v.prenoms, v.naissance, { eleves: sorte === 'ast' });
  const r = { ...d, placeAChoisir: false };
  if (c.surs.length === 1) return { ...r, niveau: 'vert', raison: 'même nom, même prénom, même date de naissance', cibles: [{ v: c.surs[0].id, lib: libelleDossier(c.surs[0]), place: null }] };
  const l = c.surs.length ? c.surs : c.proches;
  if (l.length) return { ...r, niveau: 'orange', raison: l.length > 1 ? 'plusieurs dossiers possibles' : (v.naissance ? 'nom ou prénom proche : vérifier' : 'date de naissance non saisie : vérifier'), cibles: l.length === 1 ? [{ v: l[0].id, lib: libelleDossier(l[0]), place: null }] : [], choix: l.map(dossierChoix) };
  if (c.annuaire.length) return { ...r, niveau: 'orange', raison: 'élève de l\'annuaire, pas encore inscrit : il sera inscrit', cibles: c.annuaire.length === 1 ? [{ v: 'a:' + c.annuaire[0].id, lib: libelleAnnuaireCourt(c.annuaire[0]), place: null }] : [], choix: c.annuaire.map(annChoix) };
  return { ...r, raison: v.nom ? 'aucun dossier avec ce nom et cette date de naissance : choisir' : 'saisir le nom et la date de naissance' + (sorte === 'ast' ? ' de l\'enfant' : '') + ', ou choisir l\'élève', choix: [] };
}

/** Bandeau : pourquoi les deux faces ont été réunies (vert, orange, rouge), avec « Ce n'est pas la même pièce ». */
function blocRattachement(piece, refaire) {
  const r = piece.rattachement;
  if (!r || piece.unites.length < 2) return { bloc: null, rouge: false };
  const preuves = r.preuves.map(k => L.LIBELLE_PREUVE[k]).join(', ');
  const texte = r.aussi && r.aussi.length ? `Ce verso correspond aussi à la carte de ${r.aussi.join(', ')} : vérifier sur la pièce que c'est la bonne.`
    : !r.preuves.length ? 'Recto et verso rattachés SANS preuve écrite (seulement parce que la photo suit le recto) : vérifier sur la pièce.'
    : r.niveau === 'orange' ? `Recto et verso rattachés par une seule preuve (${preuves}) : vérifier sur la pièce.`
    : `Recto et verso rattachés : ${preuves}.`;
  return { rouge: r.niveau === 'rouge', bloc: h('div', { class: 'preuve ' + r.niveau }, h('span', {}, texte),
    h('button', { class: 'petit secondaire', onclick: () => { separer(r.unite); refaire(); } }, 'Ce n\'est pas la même pièce')) };
}

/** Champs d'une AST dans sa carte, avec l'extrait de la photo sous chaque case. Manuscrite : rien n'est deviné. */
const CHAMPS_AST = [['enfantNom', 'Nom de l\'enfant'], ['enfantPrenoms', 'Prénoms de l\'enfant'], ['enfantNaissance', 'Enfant né(e) le', 'date'],
  ['signataireNom', 'Nom du parent signataire'], ['signataireNomUsage', 'Nom d\'usage du parent (s\'il est rempli)'], ['signatairePrenoms', 'Prénoms du parent signataire'], ['signataireNaissance', 'Parent né(e) le', 'date'],
  ['qualite', 'Qualité du signataire (case cochée)', 'qualite'], ['telephone', 'Téléphone du parent (contact d\'urgence)'], ['courriel', 'Courriel du parent'],
  ['finValidite', 'Sortie autorisée jusqu\'au', 'date'], ['dateSignature', 'Date de signature', 'date'], ['signee', 'Le formulaire est signé', 'case'],
  ['pieceType', 'Partie 5 : type de document (case cochée)', 'type'], ['pieceDelivrance', 'Partie 5 : délivré(e) le', 'date']];
const CHAMPS_CEAM = [['nom', 'Nom (case 3)'], ['prenoms', 'Prénoms (case 4)'], ['naissance', 'Date de naissance (case 5)', 'date'], ['expiration', 'Date d\'expiration (case 9)', 'date'], ['provisoire', 'Certificat provisoire de remplacement (CPR) au lieu de la carte', 'case']];
function formDocument(sorte, lecture) {
  const champs = sorte === 'ast' ? CHAMPS_AST : CHAMPS_CEAM;
  const lus = sorte === 'ast' ? (lecture && lecture.imprimee ? lecture.champs : {}) : (lecture || {});
  const ex = sorte === 'ast' ? (extraitsAst(lecture) || {}) : Object.fromEntries(Object.entries((lecture && lecture.zones) || {}).map(([k, l]) => [k, L.extraitLigne(l)]).filter(([, x]) => x));
  const entrees = {}, points = {}, notes = {};
  const blocs = champs.map(([k, lib, t]) => {
    let i;
    if (t === 'date') i = champDate(lus[k] || '');
    else if (t === 'case') i = h('input', { type: 'checkbox' });
    else if (t === 'qualite') i = h('select', {}, ['', 'mère', 'père', 'tuteur ou tutrice', 'autre titulaire de l\'autorité parentale'].map(q => h('option', { value: q }, q || '—')));
    else if (t === 'type') i = h('select', {}, [['', '—'], ['cni', 'Carte nationale d\'identité'], ['passeport', 'Passeport'], ['autre', 'Autre']].map(([v, x]) => h('option', { value: v }, x)));
    else i = h('input', { type: k === 'telephone' ? 'tel' : k === 'courriel' ? 'email' : 'text', value: lus[k] || '' });
    entrees[k] = i;
    points[k] = pt(lus[k] ? 'orange' : 'gris'); notes[k] = h('div', { class: 'note' });
    const extrait = ex[k] ? (() => { const cv = ex[k]; cv.title = 'Toucher pour agrandir'; cv.addEventListener('click', () => cv.classList.toggle('grand')); return cv; })() : null;
    if (t === 'case') return h('div', { class: 'champ' }, points[k], h('div', {}, h('label', { class: 'case' }, i, lib), extrait));
    return h('div', { class: 'champ' }, points[k], h('div', {}, h('label', {}, lib), i, notes[k], extrait));
  });
  const valeurs = () => Object.fromEntries(Object.entries(entrees).map(([k, i]) => [k, i.type === 'checkbox' ? i.checked : String(i.value || '').trim()]));
  const bandeau = sorte === 'ast' && lecture
    ? (lecture.imprimee ? h('div', { class: 'bandeau vert' }, `AST remplie en ligne : ${lecture.plausibles} champ(s) clé(s) lus sur ${lecture.total}. Vérifiez chaque case sur l'extrait, en particulier la date de fin et la case cochée.`)
      : h('div', { class: 'bandeau orange' }, 'AST manuscrite : l\'écriture n\'est pas lue. Recopiez chaque case d\'après l\'extrait de la photo affiché dessous.'))
    : sorte === 'ceam' && lecture ? h('div', { class: 'bandeau vert' }, 'CEAM lue : vérifiez chaque case sur l\'extrait. Aucun numéro n\'est gardé.') : null;
  return {
    bloc: h('div', {}, bandeau, h('div', { class: Object.keys(ex).length ? 'ast-extraits' + (sorte === 'ceam' ? ' ceam' : '') : 'grille' }, blocs)),
    valeurs, lus, entrees, extraitsTrouves: Object.keys(ex),
    /** Comparaison avec les pièces du dossier choisi : points et notes de chaque case. */
    comparer(p) {
      const v = valeurs();
      let cmp = { etats: {}, notes: {} };
      if (p && sorte === 'ast') {
        const noms = [v.signataireNom, sansPrefixeUsage(v.signataireNomUsage)].map(cle).filter(Boolean);
        const parLu = PARENTS.map(t => p[t]).find(x => x && nomsPiece(x).some(n => noms.includes(cle(n))));
        cmp = D.comparerAst(v, p.identite, parLu || null);
      } else if (p && sorte === 'ceam') cmp = D.comparerCeam(v, p.identite);
      for (const [k] of champs) {
        const plein = typeof v[k] === 'boolean' ? v[k] : !!v[k];
        points[k].className = 'pt ' + (cmp.etats[k] || (plein ? (entrees[k].dataset.modifie ? 'vert' : (lus[k] ? 'orange' : 'vert')) : 'gris'));
        notes[k].textContent = p ? (cmp.notes[k] || '') : '';
      }
      return cmp;
    },
    /** Cases vides complétées d'après les pièces du dossier (en orange, à vérifier sur l'extrait). */
    completer(p) {
      if (!p) return 0;
      const id = p.identite || {}, sg = signataire(p), par = (sg && sg.piece) || p.mere || p.pere || p.tuteur || {};
      const typePar = PARENTS.find(t => p[t] === par);
      const depuis = sorte === 'ast'
        ? { enfantNom: id.nom || p.nom, enfantPrenoms: id.prenoms || p.prenom, enfantNaissance: naissanceDe(p), signataireNom: par.nom, signatairePrenoms: par.prenoms, signataireNomUsage: sansPrefixeUsage(par.nomUsage),
          signataireNaissance: par.naissance, qualite: typePar === 'mere' ? 'mère' : typePar === 'pere' ? 'père' : typePar === 'tuteur' ? 'tuteur ou tutrice' : '' }
        : { nom: id.nom || p.nom, prenoms: id.prenoms || p.prenom, naissance: naissanceDe(p) };
      let n = 0;
      for (const [k, x] of Object.entries(depuis)) {
        const i = entrees[k];
        if (!i || !x || i.type === 'checkbox' || String(i.value || '').trim()) continue;
        i.value = x; n++;
        points[k].className = 'pt orange';
        notes[k].textContent = 'repris du dossier : vérifier sur l\'extrait';
      }
      return n;
    },
    lire() {
      const v = valeurs();
      if (sorte === 'ceam' && !v.expiration) throw new Error('La date d\'expiration de la CEAM est obligatoire.');
      if (sorte === 'ast' && v.dateSignature && v.finValidite) {
        const max = new Date(v.dateSignature + 'T00:00:00Z'); max.setUTCFullYear(max.getUTCFullYear() + 1);
        if (v.finValidite > max.toISOString().slice(0, 10) && !confirm('La durée dépasse un an après la signature, ce que le Cerfa interdit. Enregistrer quand même ?')) throw new Error('Enregistrement annulé.');
      }
      // cases facultatives vides : non enregistrées
      for (const k of ['enfantNaissance', 'signataireNaissance']) if (!v[k]) delete v[k];
      if (sorte === 'ast' && lecture) v.lue = lecture.imprimee ? 'imprimée' : 'manuscrite';
      return v;
    }
  };
}

/** Images dont les données sont gardées un moment après validation (pour « Annuler »), puis effacées de la mémoire. */
function oublierImages(piece, delai = 0) {
  setTimeout(() => piece.unites.forEach(u => { if (u.traitee) { u.canvas = null; u.lignes = null; } }), delai);
}

/**
 * Carte d'un document. eleveFixe : dossier ouvert (destination imposée). test : mode test de lecture (rien n'est enregistré).
 */
function carte(piece, zone, eleveFixe, { test = false } = {}) {
  const nouveau = zone.dataset.nouveau === '1';
  const refaire = () => (test ? afficherCartesTest(zone) : afficherCartes(zone, eleveFixe && base.personnes.get(eleveFixe.id)));
  const debut = Date.now();
  const resultat = resultatLecture(piece);
  const lu = piece.mrz ? L.lirePiece(piece) : null, lignes = piece.unites.flatMap(u => u.lignes || []);
  let sorte = lu ? 'piece' : D.estAst(lignes) ? 'ast' : D.estCeam(lignes) ? 'ceam' : 'inconnu';
  const reconnue = sorte;
  const lecture = sorte === 'ast' ? D.lireAst(lignes) : sorte === 'ceam' ? D.lireCeam(lignes) : null;
  const typeLib = () => lu ? (TYPES_PIECE[lu.format] || lu.format) : sorte === 'ast' ? `AST (Cerfa 15646)${lecture ? (lecture.imprimee ? ', remplie en ligne' : ', manuscrite') : ''}` : sorte === 'ceam' ? 'CEAM' : 'Document non reconnu';
  const images = () => piece.unites.map(u => L.vignette(u, 2000));
  const finir = () => { piece.unites.forEach(u => { u.traitee = true; }); oublierImages(piece, test ? 0 : 20000); refaire(); };
  const boutonDiag = () => h('div', { class: 'boutons serres', style: 'margin-top:6px' }, h('button', { class: 'petit secondaire', onclick: () => montrerDiagnostic(L.diagnostic(piece, resultat)) }, 'Diagnostic de lecture (sans donnée personnelle)'));
  const vign = h('div', { class: 'vignettes' }, piece.unites.map(u => { const cv = L.vignette(u); cv.title = 'Appuyer pour agrandir'; cv.addEventListener('click', () => cv.classList.toggle('grand')); return cv; }));
  const div = h('div', { class: 'carte' });
  const titre = h('h3', {}, typeLib());
  const ratt = blocRattachement(piece, refaire);
  const corps = h('div'), destZone = h('div', { class: 'destination' }), actions = h('div');
  ap(div, titre, vign, ratt.bloc, corps, destZone, actions, boutonDiag());

  // ----- formulaire selon la sorte -----
  let form = null;
  const monter = () => {
    titre.textContent = typeLib();
    if (sorte === 'piece') form = formIdentite(lu);
    else if (sorte === 'ast' || sorte === 'ceam') form = formDocument(sorte, sorte === reconnue ? lecture : null);
    else form = null;
    corps.replaceChildren(...(form ? [form.bloc] : [blocInconnu()]));
    majDestination();
  };
  // destination recalculée pendant la saisie (après une courte pause), pas en quittant la case : un clic n'est jamais perdu
  let pause = null;
  corps.addEventListener('input', e => {
    if (e.target.dataset) e.target.dataset.modifie = '1';
    clearTimeout(pause); pause = setTimeout(() => { if (form) majDestination(); }, 350);
  });
  corps.addEventListener('change', e => { if (form && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox')) majDestination(); });

  // ----- document non reconnu : dire ce que c'est -----
  function blocInconnu() {
    if (test) {
      const sorteT = h('select', {}, ['pièce d\'identité (MRZ non lue)', 'livret de famille', 'autre'].map(x => h('option', {}, x)));
      return h('div', {}, h('p', { class: 'hint' }, 'Document non reconnu. Indiquez ce que c\'était (cela aide au réglage), ou saisissez-le comme une AST ou une CEAM.'),
        h('label', {}, 'C\'était'), sorteT,
        h('div', { class: 'boutons' }, h('button', { onclick: () => noterTest({ reconnu: { quoi: ['non reconnu : ' + sorteT.value] } }, 'non reconnu') }, 'Noter'),
          h('button', { class: 'secondaire', onclick: () => { sorte = 'ast'; monter(); } }, 'C\'est une AST'),
          h('button', { class: 'secondaire', onclick: () => { sorte = 'ceam'; monter(); } }, 'C\'est une CEAM')));
    }
    const choix = listeVoyageurs(null, eleveFixe ? eleveFixe.id : '');
    const pourDossier = async suite => {
      const r = resoudre(choix.value, null);
      if (!r) return;
      if (r.annuaire || !base.personnes.has(r.p.id) || r.p.desiste !== base.personnes.get(r.p.id).desiste) {
        const ok = await agir('Inscription…', async () => { await base.enregistrer([r.p], 'inscrit', r.annuaire); return true; });
        if (!ok) return;
      }
      suite(r.p);
    };
    return h('div', {}, h('p', { class: 'hint' }, 'Pas de bande MRZ lisible ni de document reconnu : livret de famille, pièce mal cadrée… Indiquez ce que c\'est.'),
      eleveFixe ? null : [h('label', {}, 'Élève concerné'), choix],
      h('div', { class: 'boutons' },
        h('button', { class: 'secondaire', onclick: () => { sorte = 'ast'; monter(); } }, 'C\'est l\'AST : la saisir'),
        h('button', { class: 'secondaire', onclick: () => { sorte = 'ceam'; monter(); } }, 'C\'est la CEAM : la saisir'),
        h('button', { class: 'secondaire', onclick: () => pourDossier(async p => {
          const q = structuredClone(base.personnes.get(p.id)); q.livret = { deuxNoms: false, ...signature() };
          const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer([q], 'livret de famille reçu'); return true; });
          if (ok) { message('Livret noté comme reçu : cochez la filiation dans le dossier après vérification.'); finir(); if (eleveFixe || nouveau) afficher('fiche', { id: q.id }); }
        }) }, 'C\'est le livret de famille'),
        h('button', { class: 'secondaire', onclick: () => pourDossier(p => { const im = images(); finir(); afficher('saisie', { id: p.id, cible: 'identite', images: im }); }) }, 'Pièce d\'identité : saisie manuelle'),
        h('button', { class: 'danger', onclick: finir }, 'Ignorer')));
  }

  // ----- destination : proposée, puis choisie -----
  const sel = { v: null, place: null, coches: new Set(), manuel: false, ouvert: false, verifie: false };
  let dest = null;
  const valeursDest = () => {
    const v = form ? form.valeurs() : {};
    if (sorte === 'ast') return { nom: v.enfantNom, prenoms: v.enfantPrenoms, naissance: v.enfantNaissance };
    return v;
  };
  function majDestination() {
    if (!form) { destZone.replaceChildren(); actions.style.display = 'none'; return; }
    actions.style.display = '';
    dest = destination(sorte, valeursDest(), eleveFixe);
    if (!sel.manuel) {
      sel.v = dest.cibles.length === 1 ? dest.cibles[0].v : null;
      // place par défaut : celle de la proposition ; à défaut, sa propre pièce pour un mineur
      sel.place = dest.cibles.length === 1 ? dest.cibles[0].place : (sorte === 'piece' && !estAdulteNe(valeursDest().naissance) ? 'identite' : null);
      sel.coches = new Set(dest.plusieurs ? dest.cibles.map(c => c.v) : []);
    }
    if (form.comparer) form.comparer(sel.v && !sel.v.startsWith('a:') && !sel.v.startsWith('__') ? base.personnes.get(sel.v) : null);
    dessiner();
  }
  const nomCible = v => {
    if (!v) return '';
    if (v === '__eleve') return 'nouvel élève'; if (v === '__adulte') return 'nouvel adulte';
    if (v.startsWith('a:')) { const e = entreeAnnuaire(v.slice(2)); return e ? `${e.nom} ${e.prenom} (à inscrire)` : '?'; }
    const p = base.personnes.get(v); return p ? `${p.nom} ${p.prenom}` : '?';
  };
  const niveauFinal = () => {
    if (dest.plusieurs && !sel.manuel) return dest.niveau;
    if (sel.manuel) return sel.v && (!dest.placeAChoisir || sel.place) ? 'orange' : 'rouge';
    return dest.niveau;
  };
  const doitVerifier = () => ratt.rouge || (!test && dest.niveau === 'rouge');
  const complet = () => {
    if (test) return !ratt.rouge || sel.verifie;
    if (dest.plusieurs && !sel.manuel) return sel.coches.size > 0 && (!doitVerifier() || sel.verifie);
    return !!sel.v && (!dest.placeAChoisir || !!sel.place) && (!doitVerifier() || sel.verifie);
  };
  function dessiner() {
    if (test) { dessinerActions(); return; }
    const niv = niveauFinal();
    const ouvrir = !(niv === 'vert' && !sel.ouvert && !sel.manuel);
    const parts = [h('div', { class: 'preuve ' + niv }, h('span', {}, niv === 'vert' ? `Destination sûre : ${dest.raison}.` : `${niv === 'orange' ? 'À confirmer' : 'À choisir'} : ${dest.raison}.`),
      !ouvrir ? h('button', { class: 'petit secondaire', onclick: () => { sel.ouvert = true; dessiner(); } }, 'Changer') : null)];
    if (ouvrir && !eleveFixe) {
      if (dest.plusieurs && !sel.manuel) {
        parts.push(h('div', { class: 'choix-cibles' }, dest.cibles.map(c => {
          const k = h('input', { type: 'checkbox', checked: sel.coches.has(c.v) });
          k.addEventListener('change', () => { k.checked ? sel.coches.add(c.v) : sel.coches.delete(c.v); dessinerActions(); });
          return h('label', { class: 'case' }, k, `${c.lib} — ${c.place ? LIBELLE_PLACE[c.place] : 'place à choisir'}`);
        })));
      } else {
        const propositions = [...dest.cibles.map(c => ({ v: c.v, lib: c.lib })), ...dest.choix.filter(c => !dest.cibles.some(x => x.v === c.v))];
        parts.push(h('div', { class: 'choix-cibles' }, propositions.map(c => h('button', { class: 'cible' + (sel.v === c.v ? ' choisi ' + niv : ''), onclick: () => {
          sel.v = c.v; sel.manuel = true; const cc = dest.cibles.find(x => x.v === c.v); if (cc && cc.place && !sel.place) sel.place = cc.place; majComparaison(); dessiner();
        } }, c.lib))));
        const autre = listeVoyageurs(sorte === 'piece' ? lu : null, '');
        autre.addEventListener('change', () => { if (!autre.value) return; sel.v = autre.value; sel.manuel = true; if (autre.value.startsWith('__')) sel.place = 'identite'; majComparaison(); dessiner(); });
        parts.push(h('div', { class: 'grille' }, h('div', {}, h('label', {}, 'Autre élève ou adulte (taper les premières lettres)'), autre)));
      }
    }
    if (dest.placeAChoisir && (ouvrir || !sel.place) && !(dest.plusieurs && !sel.manuel && dest.cibles.every(c => c.place))) {
      parts.push(h('div', {}, h('label', {}, 'C\'est'), h('div', { class: 'choix-cibles' }, [['identite', 'Sa propre pièce'], ['mere', 'Mère'], ['pere', 'Père'], ['tuteur', 'Autre responsable']].map(([k, t]) =>
        h('button', { class: 'cible' + (sel.place === k ? ' choisi ' + niv : ''), onclick: () => { sel.place = k; if (dest.plusieurs && !sel.manuel) dest.cibles.forEach(c => { c.place = k; }); dessiner(); } }, t)))));
    }
    destZone.replaceChildren(...parts);
    dessinerActions();
  }
  function majComparaison() { if (form && form.comparer) form.comparer(sel.v && !sel.v.startsWith('a:') && !sel.v.startsWith('__') ? base.personnes.get(sel.v) : null); }
  // boutons créés une fois puis mis à jour sur place : un clic juste après une saisie (qui redessine la destination) n'est pas perdu
  const verif = h('input', { type: 'checkbox' });
  verif.addEventListener('change', () => { sel.verifie = verif.checked; dessinerActions(); });
  const verifLabel = h('label', { class: 'case verifie' }, verif, 'J\'ai vérifié sur la pièce');
  const valider = h('button', { class: 'valider', onclick: () => { if (!valider.disabled) (test ? validerTest() : validerDocument()); } });
  const completerBtn = h('button', { class: 'secondaire', onclick: () => {
    const p0 = cibleDossier(); if (!p0 || !form || !form.completer) return;
    const n = form.completer(p0); message(n ? `${n} case(s) complétée(s) d'après le dossier : vérifiez-les sur les extraits.` : 'Rien à compléter.'); majComparaison();
  } }, 'Compléter d\'après le dossier');
  const ignorer = h('button', { class: 'danger', onclick: () => (test ? noterTest(null, 'ignoré') : finir()) }, 'Ignorer');
  const cibleDossier = () => !test && sel.v && !sel.v.startsWith('a:') && !sel.v.startsWith('__') ? base.personnes.get(sel.v) : null;
  function dessinerActions() {
    const niv = test ? (ratt.rouge ? 'rouge' : 'vert') : niveauFinal();
    verif.checked = sel.verifie;
    verifLabel.style.display = doitVerifier() || (test && ratt.rouge) ? '' : 'none';
    const libDest = test ? '' : dest.plusieurs && !sel.manuel
      ? ` → ${sel.coches.size} dossier(s)`
      : sel.v ? ` → ${nomCible(sel.v)}${sorte === 'piece' && sel.place ? ' · ' + PLACE_COURTE[sel.place] : ''}` : '';
    valider.className = 'valider ' + niv;
    valider.disabled = !complet();
    valider.replaceChildren(test ? 'Valider la lecture' : 'Valider', ...(libDest ? [h('small', {}, libDest)] : []));
    completerBtn.style.display = cibleDossier() && form && form.completer ? '' : 'none';
    if (!actions.firstChild) actions.append(verifLabel, h('div', { class: 'boutons' }, valider, completerBtn, ignorer));
  }

  // ----- validation : rangement (dossier, lot) -----
  async function validerDocument() {
    let val;
    try { val = form.lire(); } catch (e) { return message(e.message, true); }
    // dépôt en lot réel : diagnostic anonyme de la carte, gardé en mémoire le temps de la vague
    let diagVague = null;
    if (!eleveFixe && !nouveau && sorte !== 'inconnu') { try { diagVague = entreeDiag(ecartsCourants(), 'validé', 0); } catch { diagVague = null; } }
    const cibles = dest.plusieurs && !sel.manuel ? dest.cibles.filter(c => sel.coches.has(c.v)) : [{ v: sel.v, place: sel.place }];
    const type = c => sorte === 'piece' ? (c.place || sel.place) : sorte;
    const avant = new Map(), crees = [];
    let annuaire = null;
    const ps = [], textes = [];
    for (const c of cibles) {
      const r = resoudre(c.v, val);
      if (!r) return;
      const p = r.p, t = type(c);
      if (!t) return message('Choisissez la place de la pièce (sa propre pièce, mère, père ou autre responsable).', true);
      if (PARENTS.includes(t) && p.statut !== 'eleve') return message('La pièce d\'un parent ne concerne que les élèves.', true);
      if (sorte === 'ast' && p.statut !== 'eleve') return message('Une AST ne concerne que les élèves.', true);
      if (r.annuaire) annuaire = r.annuaire;
      if (base.personnes.has(p.id)) avant.set(p.id, structuredClone(base.personnes.get(p.id))); else crees.push(p);
      const v2 = sorte === 'ceam' ? { ...val, etats: D.comparerCeam(val, p.identite).etats } : val;
      const etat = await deposer(p, t, v2);
      if (!etat) return;
      textes.push({ p, t, etat, suite: apresDepot(p, t) });
      ps.push(p);
    }
    if (textes.every(x => x.etat.startsWith('non enregistrée'))) {
      finir();
      message(`Rien n'est enregistré : la pièce déjà dans le dossier de ${textes.map(x => `${x.p.nom} ${x.p.prenom}`).join(', ')} est gardée.`);
      if (eleveFixe || nouveau) afficher('fiche', { id: ps[0].id });
      return;
    }
    const annuaireAvant = annuaire ? structuredClone(base.annuaire) : null;
    const quoi = textes.map(x => `${SORTES[x.t]} validée : ${x.etat}`).join(' ; ');
    const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer(ps, quoi, annuaire); return true; });
    if (!ok) return;
    if (diagVague) { journalVague.push({ ...diagVague, n: journalVague.length + 1 }); majDiagVague(); }
    finir();
    const resume = textes.map(x => `${x.p.nom} ${x.p.prenom} (${sorte === 'piece' ? PLACE_COURTE[x.t] || SORTES[x.t] : SORTES[x.t]})`).join(', ');
    messageAnnulable(`Rangée dans le dossier de ${resume} : ${textes[0].etat}.${textes.map(x => x.suite).join('')}`, async () => {
      const ok2 = await agir('Annulation…', async () => {
        for (const p of crees) await base.supprimer(p);
        if (avant.size || annuaireAvant) await base.enregistrer([...avant.values()], 'dépôt annulé', annuaireAvant);
        return true;
      });
      if (ok2) {
        piece.unites.forEach(u => { u.traitee = false; });
        const k = cleDepot(eleveFixe); depots.set(k, (depots.get(k) || []).concat(piece.unites.filter(u => u.canvas)));
        message('Rangement annulé : le document est de retour dans la liste.');
        if (vueCourante && (vueCourante.nom === 'lot' || vueCourante.nom === 'fiche')) afficher(vueCourante.nom, vueCourante.params); else refaire();
      }
    });
    if (eleveFixe || nouveau) afficher('fiche', { id: ps[0].id });
  }

  // ----- mode test : on note ce qui a été corrigé, sans aucune valeur -----
  function entreeDiag(ecarts, statut, n) {
    let diag; try { diag = JSON.parse(L.diagnostic(piece, resultat)); } catch { diag = null; }
    const d = form && sorte !== 'inconnu' ? destination(sorte, valeursDest(), null) : null;
    return { n, type: typeLib(), statut, dureeLecture: piece.unites.reduce((t, u) => t + (u.duree || 0), 0), dureeVerification: Math.round((Date.now() - debut) / 1000),
      images: piece.unites.length, rattachement: piece.rattachement ? { niveau: piece.rattachement.niveau, preuves: piece.rattachement.preuves, plusieursCartes: (piece.rattachement.aussi || []).length > 0 } : null,
      etats: resultat, extraits: form && form.extraitsTrouves ? form.extraitsTrouves : undefined, destination: d ? { niveau: d.niveau, candidats: d.cibles.length + d.choix.length } : null,
      ecarts, diagnostic: diag };
  }
  function noterTest(ecarts, statut) {
    journalTest.push(entreeDiag(ecarts, statut, journalTest.length + 1));
    piece.unites.forEach(u => { u.traitee = true; }); oublierImages(piece);
    afficherCartesTest(zone);
  }
  /** Corrections faites par le prof (décrites sans valeur) ; lève une erreur si le formulaire est incomplet. */
  function ecartsCourants() {
    if (sorte === 'piece') {
      const val = form.lire();
      const lus = Object.fromEntries(Object.entries(lu.champs).map(([k, x]) => [k, x.valeur || '']));
      return TL.ecarts(lus, val, CHAMPS_ID.map(([k]) => k));
    }
    const v = form.valeurs(), champs = sorte === 'ast' ? CHAMPS_AST : CHAMPS_CEAM;
    const lus = Object.fromEntries(champs.map(([k]) => [k, form.lus[k] === undefined ? '' : form.lus[k]]));
    const vv = Object.fromEntries(champs.map(([k]) => [k, typeof v[k] === 'boolean' ? (v[k] ? 'oui' : '') : v[k]]));
    return TL.ecarts(lus, vv, champs.filter(([, , t]) => t !== 'case' && t !== 'qualite' && t !== 'type').map(([k]) => k));
  }
  function validerTest() {
    let e; try { e = ecartsCourants(); } catch (err) { return message(err.message, true); }
    noterTest(e, 'validé');
  }

  monter();
  return div;
}

/** Message avec bouton « Annuler » pendant quelques secondes. */
function messageAnnulable(texte, annuler, duree = 10000) {
  const m = $('#message');
  let fait = false;
  m.replaceChildren(h('span', {}, texte + ' '), h('button', { class: 'petit', onclick: () => { if (fait) return; fait = true; m.classList.add('hidden'); annuler(); } }, 'Annuler'));
  m.className = '';
  clearTimeout(minuteur); minuteur = setTimeout(() => m.classList.add('hidden'), duree);
}

/** États des champs lus (jamais leurs valeurs) : sert au diagnostic et au mode test. */
function resultatLecture(piece) {
  const lu0 = piece.mrz ? L.lirePiece(piece) : null, lignes0 = piece.unites.flatMap(u => u.lignes || []);
  if (lu0) return Object.fromEntries(Object.entries(lu0.champs).map(([k, x]) => [k, x.valeur ? x.etat : 'non lu']));
  if (D.estAst(lignes0)) { const a = D.lireAst(lignes0); return { type: 'AST', ...Object.fromEntries(CHAMPS_AST.filter(([, , x]) => !x || x === 'date').map(([k]) => [k, a.champs[k] ? 'lu' : 'non lu'])), imprimee: a.imprimee }; }
  if (D.estCeam(lignes0)) { const c0 = D.lireCeam(lignes0); return { type: 'CEAM', ...Object.fromEntries(['nom', 'prenoms', 'naissance', 'expiration'].map(k => [k, c0[k] ? 'lu' : 'non lu'])) }; }
  return { type: 'non reconnu' };
}
function montrerDiagnostic(texte) {
  const zone = h('textarea', { readonly: true, style: 'min-height:220px;font:12px/1.4 ui-monospace,Menlo,Consolas,monospace' }); zone.value = texte;
  const fond = h('div', { id: 'choix' });
  ap(fond, h('div', { class: 'carte' }, h('h2', {}, 'Diagnostic de lecture'),
    h('p', { class: 'hint' }, 'Ce que le moteur a vu, rendu anonyme : chaque lettre est remplacée par A, chaque chiffre par 9 ; seuls les intitulés imprimés (« Nom », « Date d\'expiration »…) restent lisibles. Aucun nom, aucune date, aucun numéro. Copiez-le et envoyez-le pour améliorer la lecture.'),
    zone,
    h('div', { class: 'boutons' },
      h('button', { onclick: async () => { try { await navigator.clipboard.writeText(texte); message('Diagnostic copié.'); } catch { zone.select(); message('Sélectionnez le texte et copiez-le.'); } } }, 'Copier'),
      h('button', { class: 'secondaire', onclick: () => fond.remove() }, 'Fermer'))));
  document.body.append(fond);
}
function separer(u) { u.seule = true; }   // l'image devient un document à part

VUES.lot = (c, { nouveau } = {}) => {
  const resultats = h('div');
  if (nouveau) resultats.dataset.nouveau = '1';
  ap(c, h('h1', {}, nouveau ? 'Nouvel élève' : 'Dépôt en lot'),
    h('section', {}, nouveau
      ? h('p', {}, 'Photographiez la pièce d\'identité de l\'élève (recto et verso pour une carte). Le dossier est créé avec le nom de la pièce, qui fait foi ; la classe est retrouvée dans l\'annuaire (même date de naissance, nom proche). Vous continuez ensuite dans son dossier (AST, pièce du parent…).')
      : h('p', {}, 'Pour un PDF de photocopies scannées au copieur, ou une série de photos de plusieurs élèves. Une pièce par page ou par photo ; recto et verso à la suite.'),
      h('p', { class: 'hint' }, 'Chaque pièce est proposée pour l\'élève de même date de naissance et de nom proche, parmi les dossiers puis l\'annuaire des classes. Les pièces des parents et les AST sont à attribuer à la main.'),
      h('div', { class: 'boutons' },
        nouveau ? h('button', { onclick: () => capturer('photo', resultats, null) }, 'Prendre une photo') : null,
        h('button', { class: nouveau ? 'secondaire' : null, onclick: () => capturer('fichiers', resultats, null) }, 'Importer un PDF ou des photos'),
        nouveau ? null : h('button', { class: 'secondaire', onclick: () => capturer('photo', resultats, null) }, 'Prendre une photo'))),
    resultats,
    nouveau ? null : h('div', { id: 'diagVague' }),
    h('p', { class: 'hint' }, 'Supprimez le PDF du copieur et de votre ordinateur une fois le dépôt terminé.'));
  majDiagVague();
  if (depots.has('lot')) afficherCartes(resultats, null);
};

// =====================================================================
// Mode test de lecture (depuis la démonstration) : rien n'est enregistré
// =====================================================================
let journalTest = [];
// dépôt en lot réel : diagnostic anonyme de chaque carte validée, en mémoire seulement, effacé en quittant l'écran
let journalVague = [];
function majDiagVague() {
  const z = document.getElementById('diagVague');
  if (!z) return;
  z.replaceChildren(...(journalVague.length ? [h('section', {}, h('h2', {}, 'Diagnostics de cette vague'),
    h('p', { class: 'hint' }, `${journalVague.length} document(s) validé(s) dans cette vague. Le diagnostic anonyme (sans nom, date, numéro ni image) n'est gardé que sur cet écran : il est effacé dès que vous le quittez. Rien n'est envoyé.`),
    h('div', { class: 'boutons' }, h('button', { class: 'secondaire', onclick: () => exporterTest(journalVague, 'diagnostics-vague') }, 'Exporter les diagnostics de cette vague')))] : []));
}   // un élément par document validé ou ignoré ; seulement en mémoire, sans aucune valeur lue

VUES.testLecture = c => {
  if (!enDemo()) { afficher('tableau'); return; }
  const resultats = h('div'), bilanZone = h('div');
  const majBilan = () => {
    const n = journalTest.length, corriges = journalTest.filter(x => x.ecarts && Object.keys(x.ecarts).length).length;
    bilanZone.replaceChildren(h('p', {}, n ? `${n} document(s) noté(s), dont ${corriges} avec au moins une correction.` : 'Aucun document noté pour l\'instant.'),
      h('div', { class: 'boutons' },
        h('button', { disabled: !n, onclick: () => exporterTest() }, 'Exporter les diagnostics'),
        h('button', { class: 'secondaire', disabled: !n, onclick: () => { if (confirm('Effacer le journal de test ?')) { journalTest = []; majBilan(); } } }, 'Recommencer')));
  };
  resultats.addEventListener('journal', majBilan);
  ap(c, h('h1', {}, 'Mode test de lecture'),
    h('section', {}, h('div', { class: 'bandeau orange' }, 'Mode test : rien n\'est enregistré, aucun dossier n\'est créé. Les photos restent sur cet appareil le temps du test.'),
      h('p', {}, 'Déposez d\'un coup toutes les photos des pièces (CNI, passeports, AST, CEAM). Pour chaque document, corrigez la lecture comme d\'habitude, puis « Valider la lecture ». À la fin, « Exporter les diagnostics » : le fichier dit ce que le moteur a vu et ce que vous avez corrigé (casse, accent, lettre en trop…), sans aucun nom, date ni numéro, avec l\'appareil, le navigateur et le temps de lecture.'),
      h('div', { class: 'boutons' },
        h('button', { onclick: () => capturer('fichiers', resultats, { id: 'test' }, afficherCartesTest) }, 'Déposer les photos'),
        h('button', { class: 'secondaire', onclick: () => capturer('photo', resultats, { id: 'test' }, afficherCartesTest) }, 'Prendre une photo'))),
    resultats,
    h('section', {}, h('h2', {}, 'Diagnostics'), bilanZone),
    h('p', { class: 'hint' }, 'Supprimez ensuite les photos de la galerie (et de « Supprimés récemment »).'));
  majBilan();
  if (depots.has('test')) afficherCartesTest(resultats);
};

function afficherCartesTest(zone) {
  const reste = (depots.get('test') || []).filter(u => !u.traitee);
  if (reste.length) depots.set('test', reste); else depots.delete('test');
  const pieces = L.regrouper(reste);
  zone.replaceChildren(...pieces.map(piece => carte(piece, zone, null, { test: true })));
  if (pieces.length) zone.prepend(h('p', { class: 'hint' }, `${pieces.length} document(s) à vérifier.`));
  zone.dispatchEvent(new Event('journal'));
}

function exporterTest(journal = journalTest, prefixe = 'diagnostics-lecture') {
  const texte = JSON.stringify({ appli: 'voyage-uk', format: 'diagnostics-lecture', version: 1, le: new Date().toISOString().slice(0, 16), ...TL.navigateur(),
    ecran: `${screen.width}x${screen.height}@${window.devicePixelRatio || 1}`,
    note: 'dureeLecture en millisecondes (le premier document de la séance inclut le chargement des moteurs) ; dureeVerification en secondes', documents: journal });
  const zone = h('textarea', { readonly: true, style: 'min-height:220px;font:12px/1.4 ui-monospace,Menlo,Consolas,monospace' }); zone.value = texte;
  const fond = h('div', { id: 'choix' });
  ap(fond, h('div', { class: 'carte' }, h('h2', {}, 'Diagnostics de lecture'),
    h('p', { class: 'hint' }, `${journal.length} document(s). Aucun nom, aucune date, aucun numéro, aucune image : les lettres lues sont remplacées par A, les chiffres par 9, et les corrections sont décrites sans leur valeur. Téléchargez le fichier ou copiez le texte, puis envoyez-le.`),
    zone,
    h('div', { class: 'boutons' },
      h('button', { onclick: () => {
        const a = h('a', { href: URL.createObjectURL(new Blob([texte], { type: 'application/json' })), download: `${prefixe}-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.append(a); a.click(); a.remove();
      } }, 'Télécharger le fichier'),
      h('button', { class: 'secondaire', onclick: async () => { try { await navigator.clipboard.writeText(texte); message('Diagnostics copiés.'); } catch { zone.select(); message('Sélectionnez le texte et copiez-le.'); } } }, 'Copier'),
      h('button', { class: 'secondaire', onclick: () => fond.remove() }, 'Fermer'))));
  document.body.append(fond);
}

// =====================================================================
// Réglages
// =====================================================================
let remise = null;   // identifiants d'un compte tout juste créé, montrés une seule fois
VUES.reglages = (c, { ancre } = {}) => {
  if (ancre) setTimeout(() => { const s0 = document.getElementById(ancre); if (s0) s0.scrollIntoView({ block: 'start' }); }, 50);
  const v = base.voyage;
  ap(c, h('h1', {}, 'Réglages'), enDemo() ? null : boutonRecharger());
  // voyage
  if (estAdmin()) {
    const f = formVoyage(v);
    const resp = h('select', {}, h('option', { value: '' }, '— à choisir —'), v.comptes.map(k => h('option', { value: k.id, selected: v.responsable === k.id }, `${k.prenom} ${k.nom}`)));
    const ceam = h('input', { type: 'checkbox', checked: v.ceamExigee !== false });
    ap(c, h('section', {}, h('h2', {}, 'Voyage'), f.bloc,
      h('div', { class: 'grille' }, h('div', {}, h('label', {}, 'Responsable du voyage'), resp), h('label', { class: 'case', style: 'margin-top:28px' }, ceam, 'CEAM demandée à chaque voyageur')),
      h('p', { class: 'hint' }, 'Le responsable figurera sur les documents officiels (chef de groupe, contact).'),
      h('div', { class: 'boutons serres' }, h('button', { onclick: async () => {
      let r; try { r = f.lire(); } catch (e) { return message(e.message, true); }
      Object.assign(base.voyage, r, { responsable: resp.value, ceamExigee: ceam.checked });
      if (await agir('Enregistrement…', async () => { await base.enregistrerVoyage(); return true; })) message('Voyage enregistré.');
    } }, 'Enregistrer'))));
  } else ap(c, h('section', {}, h('h2', {}, 'Voyage'), h('p', {}, `${v.etablissement} — du ${fr(v.depart)} au ${fr(v.retour)}`), h('p', { class: 'hint' }, 'Modifiable par un administrateur.')));
  if (estAdmin()) { ap(c, reglageDocuments(v)); ap(c, reglageEcheances(v)); ap(c, reglageSante(v)); }

  // comptes
  if (estAdmin()) {
    const id = champTexte('Identifiant (ex. mdurand)', { autocapitalize: 'none' }), nom = champTexte('Nom'), prenom = champTexte('Prénom');
    const role = h('select', {}, h('option', { value: 'prof' }, 'Prof'), h('option', { value: 'admin' }, 'Administrateur'));
    const sortie = h('div');
    const remettre = (ident, mdp) => sortie.replaceChildren(h('div', { class: 'bandeau vert' },
      h('p', {}, `À transmettre à ${ident} de vive voix ou par un canal sûr (le mot de passe est provisoire, il devra le changer à la première connexion) :`),
      h('div', { class: 'code' }, `Lien : ${lienInvitation()}`, h('br'), `Identifiant : ${ident}`, h('br'), `Mot de passe provisoire : ${mdp}`),
      h('p', { class: 'hint' }, 'Ce message ne sera plus affiché ensuite.')));
    const tab = h('table', {}, base.voyage.comptes.map(k => h('tr', {},
      h('td', {}, h('b', {}, k.id)), h('td', {}, `${k.nom} ${k.prenom}`), h('td', {}, k.role === 'admin' ? 'administrateur' : 'prof'),
      h('td', {}, k.id === base.id ? h('span', { class: 'muted' }, 'vous') : [
        h('button', { class: 'petit secondaire', onclick: async () => {
          if (!confirm(`Réinitialiser le mot de passe de ${k.id} ?`)) return;
          const mdp = motDePasseProvisoire();
          if (await agir('Réinitialisation…', async () => { await base.reinitialiserCompte(k.id, mdp); return true; })) remettre(k.id, mdp);
        } }, 'Nouveau mot de passe'), ' ',
        h('button', { class: 'petit danger', onclick: async () => {
          if (!confirm(`Retirer l'accès de ${k.id} ?`)) return;
          if (await agir('Retrait…', async () => { await base.retirerCompte(k.id); return true; })) { message('Accès retiré.'); afficher('reglages'); }
        } }, 'Retirer')]))));
    ap(c, h('section', {}, h('h2', {}, 'Comptes des profs'), tab,
      h('h3', { style: 'margin-top:14px' }, 'Ajouter un compte'),
      h('div', { class: 'grille' }, id.bloc, nom.bloc, prenom.bloc, h('div', {}, h('label', {}, 'Rôle'), role)),
      h('div', { class: 'boutons serres' }, h('button', { onclick: async () => {
        const ident = id.entree.value.trim().toLowerCase();
        if (!/^[a-z0-9._-]{2,40}$/.test(ident)) return message('Identifiant : 2 à 40 caractères parmi a-z, 0-9, point, tiret.', true);
        const mdp = motDePasseProvisoire();
        const ok = await agir('Création du compte…', async () => { await base.ajouterCompte({ id: ident, nom: nom.entree.value.trim().toUpperCase(), prenom: prenom.entree.value.trim(), role: role.value }, mdp); return true; });
        if (ok) { remise = [ident, mdp]; afficher('reglages'); }
      } }, 'Créer le compte')), sortie));
    if (remise) { remettre(...remise); remise = null; sortie.scrollIntoView(); }
  }

  // mon compte
  ap(c, h('section', { id: 'compte' }, h('h2', {}, 'Mon compte'), h('p', {}, `Connecté : ${base.id}`), reglageApparence(), reglagePastille(), reglageMoteurs(),
    h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => afficher('motDePasse', {}) }, 'Changer mon mot de passe'),
      h('button', { class: 'secondaire', onclick: async () => { try { await navigator.clipboard.writeText(lienInvitation()); message('Lien copié.'); } catch { message(lienInvitation()); } } }, 'Copier le lien de l\'appli (avec le relais)'))));

  // sauvegarde
  const fichier = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async e => {
    const t = await e.target.files[0].text(); e.target.value = '';
    if (!confirm('Restaurer cette sauvegarde ? Les dossiers actuels de même identifiant seront remplacés par ceux de la sauvegarde.')) return;
    if (await agir('Restauration…', async () => { await base.restaurer(t); await base.recharger(); return true; })) { message('Sauvegarde restaurée.'); afficher('tableau'); }
  } });
  ap(c, h('section', { id: 'sauvegarde' }, h('h2', {}, 'Sauvegarde chiffrée'),
    h('p', { class: 'hint' }, 'Le fichier contient les données telles qu\'elles sont stockées : chiffrées, illisibles sans un mot de passe de prof valide au moment de la sauvegarde. À garder sur une clé USB ou un disque personnel.'),
    fichier,
    h('div', { class: 'boutons serres' },
      estAdmin() ? h('button', { class: 'secondaire', onclick: async () => {
        const t = await agir('Préparation de la sauvegarde…', () => base.exporter());
        if (!t) return;
        const a = h('a', { href: URL.createObjectURL(new Blob([t], { type: 'application/json' })), download: `voyage-uk-sauvegarde-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.append(a); a.click(); a.remove();
        base.voyage.derniereSauvegarde = { le: new Date().toISOString(), par: base.id };
        await agir('Enregistrement…', () => base.enregistrerVoyage());
        message('Sauvegarde téléchargée : rangez-la sur une clé USB ou un disque personnel.');
      } }, 'Télécharger une sauvegarde') : h('p', { class: 'hint' }, 'Sauvegarde et restauration sont réservées aux administrateurs.'),
      estAdmin() ? h('button', { class: 'secondaire', onclick: () => fichier.click() }, 'Restaurer une sauvegarde…') : null)));

  // fin du voyage
  if (estAdmin()) ap(c, h('section', { id: 'fin' }, h('h2', {}, 'Après le voyage'),
    h('p', { class: 'hint' }, 'Efface toutes les données du relais (mise à la corbeille du Drive, à vider ensuite). Faites d\'abord une sauvegarde si nécessaire.'),
    h('div', { class: 'boutons serres' }, h('button', { class: 'danger', onclick: async () => {
      if (prompt('Pour tout effacer, tapez PURGER') !== 'PURGER') return;
      const r = await agir('Effacement…', () => base.purger());
      if (r) { message(`${r.supprimes} fichier(s) effacé(s).`); setTimeout(() => location.reload(), 2000); }
    } }, 'Effacer toutes les données'))));
};
// ---------- réglages : documents demandés ----------
async function enregistrerVoyageEt(texte, vue = 'reglages') {
  if (await agir('Enregistrement…', async () => { await base.enregistrerVoyage(); return true; })) { message(texte); afficher(vue); }
}
function reglageSante(v) {
  const zone = h('textarea', { rows: 3, placeholder: 'Un élément par ligne, ex. :\nSans gluten\nTraitement à prendre pendant le voyage' });
  zone.value = (v.santeOptions || []).join('\n');
  return h('section', { id: 'sante' }, h('h2', {}, 'Santé et repas'),
    h('p', { class: 'hint' }, 'Toujours proposés dans le dossier de chaque élève : PAI (avec le traitement du sac PAI), allergie alimentaire (lesquelles), régime (aucun, sans porc, sans viande). Ajoutez ici d\'autres éléments à cocher, un par ligne. Retirer un élément ne décoche rien dans les dossiers.'),
    zone, h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => {
      v.santeOptions = [...new Set(zone.value.split('\n').map(t => t.trim()).filter(Boolean))].slice(0, 20);
      enregistrerVoyageEt('Éléments de santé et repas enregistrés.');
    } }, 'Enregistrer')));
}
function reglageDocuments(v) {
  const lignes = v.documents.map(d => {
    const actif = h('input', { type: 'checkbox', checked: d.actif }), nom = h('input', { type: 'text', value: d.nom });
    const pour = h('select', {}, [['eleves', 'élèves'], ['adultes', 'adultes'], ['tous', 'tous']].map(([k, t]) => h('option', { value: k, selected: (d.pour || 'eleves') === k }, t)));
    return { d, actif, nom, pour, tr: h('tr', {}, h('td', {}, actif), h('td', {}, nom), h('td', {}, pour),
      h('td', {}, h('button', { class: 'petit danger', onclick: () => { if (confirm(`Retirer « ${d.nom} » de la liste ? Les cases déjà cochées dans les dossiers sont gardées.`)) { v.documents = v.documents.filter(x => x !== d); enregistrerVoyageEt('Liste mise à jour.'); } } }, 'Retirer'))) };
  });
  const nouveau = h('input', { type: 'text', placeholder: 'ex. Attestation d\'assurance' });
  return h('section', {}, h('h2', {}, 'Autres documents demandés'),
    h('p', { class: 'hint' }, 'Simple case « reçu » dans chaque dossier : rien n\'est enregistré du contenu. Seuls les documents cochés « demandé » apparaissent dans les dossiers, le bilan et la relance.'),
    h('table', {}, h('tr', {}, h('th', {}, 'Demandé'), h('th', {}, 'Document'), h('th', {}, 'Pour'), h('th', {}, '')), lignes.map(l => l.tr)),
    h('div', { class: 'grille' }, h('div', {}, h('label', {}, 'Ajouter un document'), nouveau)),
    h('div', { class: 'boutons serres' }, h('button', { onclick: () => {
      lignes.forEach(l => Object.assign(l.d, { actif: l.actif.checked, nom: l.nom.value.trim() || l.d.nom, pour: l.pour.value }));
      if (nouveau.value.trim()) v.documents.push({ id: 'd' + Date.now().toString(36), nom: nouveau.value.trim(), pour: 'eleves', actif: true });
      enregistrerVoyageEt('Liste des documents enregistrée.');
    } }, 'Enregistrer')));
}
// ---------- réglages : échéancier ----------
function reglageEcheances(v) {
  const lignes = v.echeances.map(e => {
    const aff = h('input', { type: 'checkbox', checked: e.affichee }), lib = h('input', { type: 'text', value: e.libelle });
    const jours = h('input', { type: 'text', inputmode: 'numeric', value: e.date ? '' : (e.jours ?? ''), style: 'width:5em', title: 'jours avant le départ' });
    const date = champDate(e.date);
    return { e, aff, lib, jours, date, tr: h('tr', {}, h('td', {}, aff), h('td', {}, lib), h('td', {}, jours, ' j avant ou ', date),
      h('td', {}, h('button', { class: 'petit danger', onclick: () => { v.echeances = v.echeances.filter(x => x !== e); enregistrerVoyageEt('Échéance retirée.'); } }, 'Retirer'))) };
  });
  const nouv = h('input', { type: 'text', placeholder: 'ex. Réunion d\'information des familles' }), nj = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'jours avant le départ' }), nd = champDate('');
  return h('section', {}, h('h2', {}, 'Échéancier'),
    h('p', { class: 'hint' }, 'Chaque échéance est fixée en jours avant le départ (elle suit les dates du voyage) ou à une date précise. Seules les échéances cochées s\'affichent sur le tableau de bord : orange à 14 jours, rouge à 3 jours.'),
    h('table', {}, h('tr', {}, h('th', {}, 'Affichée'), h('th', {}, 'Échéance'), h('th', {}, 'Quand'), h('th', {}, '')), lignes.map(l => l.tr)),
    h('div', { class: 'grille' }, h('div', {}, h('label', {}, 'Nouvelle échéance'), nouv), h('div', {}, h('label', {}, 'Jours avant le départ'), nj), h('div', {}, h('label', {}, 'ou date précise'), nd)),
    h('div', { class: 'boutons serres' }, h('button', { onclick: () => {
      for (const l of lignes) {
        Object.assign(l.e, { affichee: l.aff.checked, libelle: l.lib.value.trim() || l.e.libelle });
        if (l.date.value) { l.e.date = l.date.value; delete l.e.jours; } else { delete l.e.date; l.e.jours = Math.max(0, parseInt(l.jours.value, 10) || 0); }
      }
      if (nouv.value.trim()) v.echeances.push({ id: 'e' + Date.now().toString(36), libelle: nouv.value.trim(), affichee: true, ...(nd.value ? { date: nd.value } : { jours: Math.max(0, parseInt(nj.value, 10) || 0) }) });
      enregistrerVoyageEt('Échéancier enregistré.');
    } }, 'Enregistrer')));
}
// ---------- réglages : charte graphique et mode clair / sombre (retenus dans le compte) ----------
function reglageApparence() {
  const k = monCompte();
  if (!k) return null;
  const choisie = Ch.charte(k.charte).id, mode = k.mode || 'systeme';
  const sauver = texte => { Ch.appliquer(k.charte, k.mode || 'systeme'); return enregistrerVoyageEt(texte).then(() => majMoi()); };
  const choixMode = h('select', { onchange: () => { k.mode = choixMode.value; sauver('Mode enregistré.'); } },
    [['systeme', 'Comme l\'appareil'], ['clair', 'Clair'], ['sombre', 'Sombre']].map(([v, t]) => h('option', { value: v, selected: mode === v }, t)));
  const sombre = document.documentElement.dataset.mode === 'sombre';
  return h('div', {}, h('label', {}, 'Ma charte graphique'),
    h('p', { class: 'hint' }, 'Couleurs et logo de l\'appli, pour vous seul : votre choix vous suit sur tous vos appareils. La charte Neutre est celle de départ.'),
    h('div', { class: 'galerie-chartes' }, Ch.CHARTES.map(ch => {
      const pal = ch[sombre ? 'sombre' : 'clair'];
      return h('button', { class: ch.id === choisie ? 'choisie' : '', title: ch.desc, 'aria-pressed': String(ch.id === choisie),
        onclick: () => { k.charte = ch.id; sauver(`Charte « ${ch.nom} » enregistrée.`); } },
        h('img', { src: Ch.logo(ch.id, 96), alt: '', loading: 'lazy', width: 64, height: 64 }), h('span', {}, ch.nom),
        h('span', { class: 'bande' }, [pal.head, pal.accent, pal.or, pal.bg].map(col => h('i', { style: `background:${col}` }))));
    })),
    h('div', { class: 'grille' }, h('div', {}, h('label', {}, 'Mode'), choixMode)));
}
// ---------- réglages : ma pastille ----------
function reglagePastille() {
  const k = monCompte();
  if (!k) return null;
  const sauver = texte => enregistrerVoyageEt(texte).then(() => majMoi());
  const fichier = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const img = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => null);
    if (!img) return message('Image illisible.', true);
    const cote = Math.min(img.width, img.height), cv = document.createElement('canvas'); cv.width = cv.height = 96;
    cv.getContext('2d').drawImage(img, (img.width - cote) / 2, (img.height - cote) / 2, cote, cote, 0, 0, 96, 96);
    k.photo = cv.toDataURL('image/jpeg', 0.8);
    sauver('Photo enregistrée.');
  } });
  return h('div', {}, h('label', {}, 'Ma pastille dans le bandeau'),
    h('div', { style: 'display:flex;align-items:center;gap:10px;margin:6px 0' }, pastille(k, 48), h('span', { class: 'muted' }, k.photo ? 'photo' : 'initiales')),
    h('div', { class: 'nuancier' }, COULEURS.map(col => h('button', { class: (k.couleur || couleurDe(k)) === col && !k.photo ? 'choisi' : '', style: `background:${col}`, title: 'Choisir cette couleur', onclick: () => { k.couleur = col; delete k.photo; sauver('Couleur enregistrée.'); } }))),
    fichier,
    h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => fichier.click() }, 'Importer une photo'),
      k.photo ? h('button', { class: 'secondaire', onclick: () => { delete k.photo; sauver('Photo retirée.'); } }, 'Revenir aux initiales') : null),
    h('p', { class: 'hint' }, 'La photo est recadrée et réduite (quelques Ko), puis chiffrée avec les autres données.'));
}
/** Moteurs de lecture (≈ 32 Mo) gardés sur cet appareil, ou retéléchargés à chaque ouverture (par défaut). */
function reglageMoteurs() {
  const zone = h('div', {}, h('label', {}, 'Moteurs de lecture des pièces'), h('p', { class: 'muted' }, 'Vérification…'));
  const remplir = async () => {
    const e = await Mo.etat();
    if (!e) return zone.replaceChildren(h('label', {}, 'Moteurs de lecture des pièces'),
      h('p', { class: 'hint' }, 'Cet appareil ou ce mode de navigation (navigation privée) ne permet pas de garder les moteurs : ils sont téléchargés à chaque ouverture de l\'appli (≈ 32 Mo).'));
    const caseG = h('input', { type: 'checkbox', checked: e.garde });
    caseG.addEventListener('change', async () => {
      if (caseG.checked) { if (await agir('Téléchargement des moteurs de lecture (≈ 32 Mo)…', () => Mo.garder())) message('Moteurs gardés sur cet appareil.'); }
      else if (await agir('Suppression…', () => Mo.oublier())) message('Moteurs supprimés de cet appareil.');
      remplir();
    });
    zone.replaceChildren(h('label', {}, 'Moteurs de lecture des pièces'),
      h('label', { class: 'case' }, caseG, 'Garder les moteurs de lecture sur cet appareil (32 Mo)'),
      h('p', { class: 'hint' }, e.garde
        ? `Gardés sur cet appareil : ${Mo.mo(e.taille)}${e.complet ? '' : ` (${e.fichiers}/${e.total} fichiers, le reste arrivera à la prochaine lecture)`}. Ils ne sont retéléchargés que lorsqu'une version de l'appli les change. Aucune donnée d'élève n'y figure.`
        : 'Sans ce réglage, les moteurs (≈ 32 Mo) sont téléchargés à chaque ouverture de l\'appli. Avec, la lecture démarre bien plus vite. À supprimer à la fin du voyage.'),
      e.garde || e.taille ? h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: async () => {
        if (await agir('Suppression…', () => Mo.oublier())) message('Moteurs supprimés de cet appareil.'); remplir();
      } }, 'Supprimer les moteurs de cet appareil')) : null);
  };
  remplir();
  return zone;
}
/** Après le voyage : rappel de supprimer les moteurs gardés sur l'appareil (bandeau ajouté au tableau de bord). */
function rappelMoteurs(v, zone) {
  if (!v.retour || new Date() <= new Date(v.retour + 'T23:59')) return;
  Mo.etat().then(e => {
    if (!e || !(e.garde || e.taille)) return;
    zone.replaceChildren(h('div', { class: 'bandeau orange' }, `Le voyage est terminé : les moteurs de lecture (${Mo.mo(e.taille)}) sont encore gardés sur cet appareil. `,
      h('button', { class: 'petit', onclick: async () => { if (await agir('Suppression…', () => Mo.oublier())) { message('Moteurs supprimés de cet appareil.'); zone.replaceChildren(); } } }, 'Les supprimer')));
  });
}
function motDePasseProvisoire() {
  const A = 'abcdefghjkmnpqrstuvwxyz23456789';
  const t = crypto.getRandomValues(new Uint8Array(15));
  return [...t].map(x => A[x % A.length]).join('').replace(/(.{5})(?=.)/g, '$1-');
}

// ---------- verrouillage après inactivité ----------
let derniereActivite = Date.now();
['click', 'keydown', 'touchstart'].forEach(e => document.addEventListener(e, () => { derniereActivite = Date.now(); }, { passive: true }));
setInterval(() => { if (base && Date.now() - derniereActivite > 30 * 60 * 1000) { base = null; location.reload(); } }, 60000);

{ const loc = Ch.derniereLocale(); Ch.appliquer(loc && loc.id, loc && loc.mode); }
Mo.installer();
afficher('connexion');
