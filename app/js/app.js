// Voyage UK — appli de collecte des pièces (interface).
import { Base, VOYAGE_DEFAUT } from './base.js';
import * as C from './coffre.js';
import * as L from './lecture.js';
import * as P from './pronote.js';
import { bilan, cle, fr, premierPrenom, pire, TYPES_PIECE } from './regles.js';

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
function attente(texte, valeur, max) {
  const a = $('#attente');
  if (texte === null) { a.classList.add('hidden'); return; }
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
function afficher(nom, params = {}) {
  vueCourante = { nom, params };
  document.querySelectorAll('header nav button').forEach(b => b.classList.toggle('actif', b.dataset.vue === nom || (nom === 'fiche' && b.dataset.vue === 'voyageurs') || (nom === 'import' && b.dataset.vue === 'voyageurs')));
  const c = $('#contenu');
  c.replaceChildren();
  VUES[nom](c, params);
  window.scrollTo(0, 0);
}
document.querySelectorAll('header nav button').forEach(b => b.addEventListener('click', () => afficher(b.dataset.vue)));
$('#btnQuitter').addEventListener('click', () => { base = null; location.hash = ''; location.reload(); });
$('#btnActualiser').addEventListener('click', () => agir('Actualisation…', async () => { await base.recharger(); afficher(vueCourante.nom, vueCourante.params); message('Données à jour.'); }));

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
const voyageurs = () => [...base.personnes.values()].sort(tri);
const estAdmin = () => base && base.role === 'admin';

// =====================================================================
// Connexion, installation
// =====================================================================
VUES.connexion = c => {
  $('#barre').classList.add('hidden');
  const url = h('input', { type: 'url', value: lireLocal(RELAIS_CLE), placeholder: 'https://script.google.com/macros/s/…/exec' });
  const id = h('input', { type: 'text', value: lireLocal(ID_CLE), autocomplete: 'username', autocapitalize: 'none' });
  const mdp = h('input', { type: 'password', autocomplete: 'current-password' });
  const go = async e => {
    e.preventDefault();
    if (!url.value.trim() || !id.value.trim() || !mdp.value) return message('Renseignez l\'adresse du relais, l\'identifiant et le mot de passe.', true);
    ecrireLocal(RELAIS_CLE, url.value.trim()); ecrireLocal(ID_CLE, id.value.trim().toLowerCase());
    const b = new Base(url.value.trim());
    const r = await agir('Connexion et déchiffrement…', () => b.connecter(id.value, mdp.value));
    if (!r) return;
    base = b;
    $('#moi').textContent = `${base.id} (${base.role === 'admin' ? 'administrateur' : 'prof'})`;
    if (r === 'a_creer') return afficher('creerVoyage');
    if (r === 'sans_cle') { base = null; return message('Votre accès existe mais aucune clé n\'a été préparée pour vous : demandez à un administrateur de réinitialiser votre mot de passe.', true); }
    $('#barre').classList.remove('hidden');
    if (r === 'provisoire') return afficher('motDePasse', { force: true });
    if (base.illisibles.length) message(`${base.illisibles.length} fichier(s) illisible(s) ignoré(s).`, true);
    afficher('tableau');
  };
  ap(c, 
    h('h1', {}, 'Voyage UK — collecte des pièces'),
    h('section', {},
      h('form', { onsubmit: go },
        h('label', {}, 'Adresse du relais'), url,
        h('p', { class: 'hint' }, 'Fournie par l\'administrateur (lien d\'invitation). Elle est retenue sur cet appareil.'),
        h('label', {}, 'Identifiant'), id,
        h('label', {}, 'Mot de passe'), mdp,
        h('div', { class: 'boutons' }, h('button', { type: 'submit' }, 'Se connecter')))),
    h('section', {},
      h('h2', {}, 'Confidentialité'),
      h('p', { class: 'hint' }, 'Les données sont chiffrées sur cet appareil avant tout envoi : le relais Google ne stocke que des fichiers illisibles. ' +
        'Les photos des pièces sont lues sur l\'appareil puis oubliées ; elles ne sont jamais enregistrées. Se déconnecter ou fermer la page efface tout de la mémoire.')),
    h('p', { class: 'hint' }, 'Première mise en service : ', h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('installation'); } }, 'préparer le premier compte administrateur')));
};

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
        if (ok) { $('#barre').classList.remove('hidden'); afficher('tableau'); }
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
  const compte = (liste, e) => liste.filter(p => bilans.get(p.id).etat === e).length;
  const manque = {};
  for (const p of tous) for (const i of bilans.get(p.id).items) if (i.etat === 'rouge') manque[i.libelle] = (manque[i.libelle] || 0) + 1;
  const jours = Math.ceil((new Date(v.depart) - new Date()) / 864e5);
  ap(c, h('h1', {}, `Voyage ${v.etablissement ? '— ' + v.etablissement : ''}`),
    h('p', { class: 'muted' }, `Du ${fr(v.depart)} au ${fr(v.retour)}${jours > 0 ? ` · départ dans ${jours} jour(s)` : ''}`),
    h('section', {}, h('div', { class: 'chiffres' },
      h('div', { class: 'chiffre' }, h('b', {}, eleves.length), 'élèves'),
      h('div', { class: 'chiffre' }, h('b', {}, adultes.length), 'adultes'),
      h('div', { class: 'chiffre' }, h('b', {}, compte(tous, 'vert')), pt('vert'), ' dossiers complets'),
      h('div', { class: 'chiffre' }, h('b', {}, compte(tous, 'orange')), pt('orange'), ' complets, à surveiller'),
      h('div', { class: 'chiffre' }, h('b', {}, compte(tous, 'rouge')), pt('rouge'), ' incomplets'))),
    h('section', {}, h('h2', {}, 'Ce qui manque'),
      Object.keys(manque).length ? h('ul', { class: 'liste-bilan' }, Object.entries(manque).map(([k, n]) => h('li', {}, pt('rouge'), h('span', {}, `${k} : ${n}`))))
        : h('p', { class: 'muted' }, tous.length ? 'Rien : tous les dossiers sont complets.' : 'Aucun voyageur pour le moment.'),
      h('div', { class: 'boutons' }, h('button', { onclick: () => afficher('voyageurs', { filtre: 'rouge' }) }, 'Voir les dossiers incomplets'))),
    h('section', {}, h('h2', {}, 'Commencer'),
      h('div', { class: 'boutons' },
        h('button', { onclick: () => afficher('voyageurs') }, 'Dépôt par élève'),
        h('button', { class: 'secondaire', onclick: () => afficher('lot') }, 'Dépôt en lot (PDF de photocopies)'),
        h('button', { class: 'secondaire', onclick: () => afficher('import') }, 'Importer la liste Pronote'),
        h('button', { class: 'secondaire', onclick: () => nouvelAdulte() }, 'Ajouter un adulte (prof)'))));
};

// =====================================================================
// Liste des voyageurs
// =====================================================================
let derniereRecherche = '';
VUES.voyageurs = (c, { filtre = 'tous' } = {}) => {
  const v = base.voyage;
  const recherche = h('input', { type: 'search', placeholder: 'Taper quelques lettres du nom ou du prénom…', value: derniereRecherche, autocomplete: 'off' });
  const classes = [...new Set(voyageurs().map(p => p.classe).filter(Boolean))].sort();
  const choixClasse = h('select', {}, h('option', { value: '' }, 'Toutes les classes'), classes.map(k => h('option', { value: k }, k)), h('option', { value: '__adultes' }, 'Adultes'));
  const choixEtat = h('select', {}, [['tous', 'Tous les dossiers'], ['rouge', 'Incomplets'], ['orange', 'À surveiller'], ['vert', 'Complets']].map(([k, t]) => h('option', { value: k, selected: k === filtre }, t)));
  const corps = h('tbody');
  const COLS = [['identite', 'Pièce'], ['ast', 'AST'], ['parent', 'Parent'], ['livret', 'Livret']];
  const remplir = () => {
    derniereRecherche = recherche.value;
    const q = cle(recherche.value);
    corps.replaceChildren();
    let n = 0;
    for (const p of voyageurs()) {
      if (q && !cle(p.nom + p.prenom).includes(q) && !cle(p.prenom + p.nom).includes(q) && !(p.identite && cle(p.identite.nom + p.identite.prenoms).includes(q))) continue;
      if (choixClasse.value === '__adultes' ? p.statut !== 'adulte' : (choixClasse.value && p.classe !== choixClasse.value)) continue;
      const b = bilan(p, v);
      if (choixEtat.value !== 'tous' && b.etat !== choixEtat.value) continue;
      n++;
      const parCle = Object.fromEntries(b.items.map(i => [i.cle, i.etat]));
      corps.append(h('tr', { class: 'lien', onclick: () => afficher('fiche', { id: p.id }) },
        h('td', {}, pt(b.etat)),
        h('td', {}, h('b', {}, p.nom), ' ', p.prenom),
        h('td', {}, p.statut === 'adulte' ? 'adulte' : p.classe || ''),
        h('td', { class: 'points' }, COLS.map(([k, t]) => h('span', { title: t }, pt(parCle[k] || (k === 'livret' ? null : (p.statut === 'adulte' ? null : 'rouge'))))))));
    }
    if (!n) corps.append(h('tr', {}, h('td', { colspan: 4, class: 'muted' }, base.personnes.size ? 'Aucun voyageur ne correspond.' : 'Aucun voyageur : importez la liste Pronote.')));
  };
  [recherche, choixClasse, choixEtat].forEach(e => e.addEventListener('input', remplir));
  recherche.addEventListener('keydown', e => { if (e.key === 'Enter') { const premier = corps.querySelector('tr.lien'); if (premier) premier.click(); } });
  ap(c, h('h1', {}, 'Voyageurs'),
    h('section', {}, recherche, h('div', { class: 'grille' }, h('div', {}, choixClasse), h('div', {}, choixEtat)),
      h('p', { class: 'hint' }, 'Points : global · pièce d\'identité · AST · pièce du parent · livret (si exigé). Entrée ouvre le premier dossier.'),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Nom'), h('th', {}, 'Classe'), h('th', {}, 'Pièces'))), corps),
      h('div', { class: 'boutons' },
        h('button', { class: 'secondaire', onclick: () => afficher('import') }, 'Importer la liste Pronote'),
        h('button', { class: 'secondaire', onclick: () => nouvelAdulte() }, 'Ajouter un adulte'),
        h('button', { class: 'secondaire', onclick: () => nouvelEleve() }, 'Ajouter un élève à la main'))));
  remplir();
  recherche.focus();
};
async function nouvelAdulte() {
  const p = { id: base.nouvelId(), statut: 'adulte', nom: '', prenom: '', naissance: '', sexe: '', classe: '' };
  afficher('fiche', { id: p.id, brouillon: p });
}
async function nouvelEleve() {
  const p = { id: base.nouvelId(), statut: 'eleve', nom: '', prenom: '', naissance: '', sexe: '', classe: '' };
  afficher('fiche', { id: p.id, brouillon: p });
}

// =====================================================================
// Import Pronote
// =====================================================================
VUES.import = c => {
  const zone = h('textarea', { placeholder: 'Ou collez ici les lignes copiées depuis Pronote (avec la ligne d\'en-tête).' });
  const apercu = h('div');
  const fichier = h('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain', hidden: true, onchange: async e => {
    zone.value = P.decoder(new Uint8Array(await e.target.files[0].arrayBuffer())); e.target.value = ''; analyser();
  } });
  const analyser = () => {
    const { eleves, erreurs } = P.lire(zone.value);
    const existants = new Map(voyageurs().filter(p => p.statut === 'eleve').map(p => [P.cleEleve(p), p]));
    const nouveaux = eleves.filter(e => !existants.has(P.cleEleve(e)));
    const presents = eleves.filter(e => existants.has(P.cleEleve(e)));
    const changeClasse = presents.filter(e => e.classe && existants.get(P.cleEleve(e)).classe !== e.classe);
    const vus = new Set(eleves.map(P.cleEleve));
    const absents = [...existants.entries()].filter(([k]) => !vus.has(k)).map(([, p]) => p);
    apercu.replaceChildren(h('section', {},
      h('h2', {}, `${eleves.length} élève(s) lu(s)`),
      erreurs.map(t => h('div', { class: 'bandeau orange' }, t)),
      h('p', {}, `${nouveaux.length} à ajouter · ${presents.length} déjà présent(s)${changeClasse.length ? ` (dont ${changeClasse.length} changement(s) de classe)` : ''}`),
      absents.length ? h('div', { class: 'bandeau orange' }, `${absents.length} élève(s) de l'appli absent(s) de ce fichier : ${absents.map(nomComplet).join(', ')}. Ils ne sont pas supprimés.`) : null,
      nouveaux.length ? h('table', {}, nouveaux.slice(0, 200).map(e => h('tr', {}, h('td', {}, h('b', {}, e.nom), ' ', e.prenom), h('td', {}, fr(e.naissance)), h('td', {}, e.sexe), h('td', {}, e.classe)))) : null,
      h('div', { class: 'boutons' }, h('button', { disabled: !nouveaux.length && !changeClasse.length, onclick: async () => {
        const lot = nouveaux.map(e => ({ id: base.nouvelId(), statut: 'eleve', ...e, source: 'Pronote' }));
        for (const e of changeClasse) { const p = structuredClone(existants.get(P.cleEleve(e))); p.classe = e.classe; lot.push(p); }
        const ok = await agir(`Enregistrement de ${lot.length} dossier(s)…`, async () => { await base.enregistrer(lot, 'import Pronote'); return true; });
        if (ok) { message(`${nouveaux.length} élève(s) ajouté(s).`); afficher('voyageurs'); }
      } }, `Importer ${nouveaux.length} élève(s)`))));
  };
  zone.addEventListener('input', analyser);
  ap(c, h('h1', {}, 'Importer la liste Pronote'),
    h('section', {}, h('p', {}, 'Colonnes attendues (dans n\'importe quel ordre) : Nom, Prénom, Né(e) le, Sexe, Classe. Fichier CSV ou texte, séparateur point-virgule, virgule ou tabulation.'),
      fichier, h('div', { class: 'boutons' }, h('button', { onclick: () => fichier.click() }, 'Choisir le fichier exporté…')),
      h('label', {}, 'Copier-coller'), zone,
      h('p', { class: 'hint' }, 'Un élève déjà présent (même nom, prénom et date de naissance) n\'est pas dupliqué ; sa classe est mise à jour. Supprimez le fichier exporté après l\'import.')),
    apercu);
};

// =====================================================================
// Formulaires communs
// =====================================================================
function formVoyage(v) {
  const et = champTexte('Établissement', { value: v.etablissement }), vi = champTexte('Ville', { value: v.ville });
  const dep = h('input', { type: 'date', value: v.depart }), ret = h('input', { type: 'date', value: v.retour });
  const marge = h('input', { type: 'text', inputmode: 'numeric', value: v.margeMois ?? 3 });
  return {
    bloc: h('div', { class: 'grille' }, et.bloc, vi.bloc, h('div', {}, h('label', {}, 'Départ'), dep), h('div', {}, h('label', {}, 'Retour'), ret),
      h('div', {}, h('label', {}, 'Marge de validité après le retour (mois)'), marge)),
    lire: () => {
      if (!dep.value || !ret.value || ret.value < dep.value) throw new Error('Dates du voyage incorrectes.');
      return { etablissement: et.entree.value.trim(), ville: vi.entree.value.trim(), depart: dep.value, retour: ret.value, margeMois: Math.max(0, parseInt(marge.value, 10) || 0) };
    }
  };
}

const CHAMPS_ID = [
  ['nom', 'Nom'], ['prenoms', 'Prénoms (dans l\'ordre, séparés par des virgules)'], ['sexe', 'Sexe (F/M)'], ['naissance', 'Date de naissance', 'date'],
  ['nationalite', 'Nationalité (code à 3 lettres, ex. FRA)'], ['emetteur', 'Pays émetteur (FRA…)'], ['numero', 'N° du document'],
  ['expiration', 'Date d\'expiration', 'date'], ['delivrance', 'Date de délivrance (ancienne CNI)', 'date']
];
/** Formulaire d'une pièce d'identité. `lu` = proposition de lecture {format, piece, champs:{k:{valeur, etat, note, ligne}}} ou pièce déjà enregistrée. */
function formIdentite(lu) {
  const champs = lu.champs || Object.fromEntries(CHAMPS_ID.map(([k]) => [k, { valeur: lu[k] || '', etat: (lu.etats || {})[k] || (lu[k] ? 'vert' : null) }]));
  const format = h('select', {}, Object.entries(TYPES_PIECE).map(([k, t]) => h('option', { value: k, selected: k === (lu.format || 'manuel') }, t)));
  const piece = h('select', {}, h('option', { value: 'I', selected: lu.piece !== 'P' }, 'Carte d\'identité'), h('option', { value: 'P', selected: lu.piece === 'P' }, 'Passeport'));
  const entrees = {};
  const blocs = CHAMPS_ID.map(([k, lib, type]) => {
    const f = champs[k] || { valeur: '', etat: null };
    if (k === 'delivrance' && !f.valeur && lu.format !== 'FRCNI') return null;
    const i = h('input', { type: type || 'text', value: f.valeur || '' });
    if (k === 'sexe' || k === 'nationalite' || k === 'emetteur') i.addEventListener('input', () => { i.value = i.value.toUpperCase(); });
    const point = pt(f.etat || (f.valeur ? 'vert' : 'rouge'));
    i.addEventListener('input', () => { point.className = 'pt ' + (i.value.trim() ? 'vert' : 'rouge'); point.title = 'corrigé à la main'; i.dataset.modifie = '1'; });
    entrees[k] = i;
    const ex = f.ligne ? L.extraitLigne(f.ligne) : null;
    return h('div', { class: 'champ' }, point, h('div', {}, h('label', {}, lib), i, f.note ? h('div', { class: 'note' }, f.note) : null, ex));
  });
  return {
    bloc: h('div', {}, h('div', { class: 'grille' }, h('div', {}, h('label', {}, 'Type'), piece), h('div', {}, h('label', {}, 'Format'), format)), h('div', { class: 'grille' }, blocs)),
    /** Valeurs validées par le prof : un champ rempli devient vert, un champ vide reste rouge. L'état de lecture est gardé pour mémoire. */
    lire: () => {
      const out = { format: format.value, piece: piece.value, etats: {}, lecture: {} };
      for (const [k, i] of Object.entries(entrees)) {
        out[k] = i.value.trim();
        if (k === 'nom') out[k] = out[k].toUpperCase();
        out.etats[k] = out[k] ? 'vert' : (k === 'delivrance' ? 'vert' : 'rouge');
        out.lecture[k] = i.dataset.modifie ? 'saisi' : ((champs[k] || {}).etat || 'saisi');
      }
      if (!out.nom || !out.naissance) throw new Error('Le nom et la date de naissance sont obligatoires.');
      if (out.sexe && !/^[FMX]$/.test(out.sexe)) throw new Error('Sexe : F, M ou X.');
      return out;
    }
  };
}

function signature() { return { validePar: base.id, valideLe: new Date().toISOString() }; }
function archiver(p, cleDoc) {
  if (!p[cleDoc]) return;
  p.archives = p.archives || [];
  p.archives.push({ type: cleDoc, le: new Date().toISOString(), par: base.id, donnees: p[cleDoc] });
}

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
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('voyageurs'); } }, '← Voyageurs')),
    h('h1', {}, pt(b.etat), ' ', neuf ? (p.statut === 'adulte' ? 'Nouvel adulte' : 'Nouvel élève') : `${p.nom} ${p.prenom}`, p.classe ? h('span', { class: 'muted' }, ` — ${p.classe}`) : null));

  // dépôt (en premier : c'est l'action principale)
  if (!neuf) {
    const resultats = h('div');
    ap(c, h('section', {}, h('h2', {}, 'Déposer des documents'),
      h('p', { class: 'hint' }, `Tout document saisi ici est proposé pour ${p.prenom || p.nom} : pièce d'identité, pièce du parent, AST, livret. Une photo par document (recto, verso : deux photos).`),
      h('div', { class: 'boutons' },
        h('button', { onclick: () => capturer('photo', resultats, p) }, 'Prendre une photo'),
        h('button', { class: 'secondaire', onclick: () => capturer('fichiers', resultats, p) }, 'Importer photos ou PDF')),
      resultats));
    if (depots.has(p.id)) afficherCartes(resultats, p);
  }

  ap(c, h('section', {}, h('h2', {}, 'État du dossier'),
    h('ul', { class: 'liste-bilan' }, b.items.map(i => h('li', {}, pt(i.etat), h('div', {}, h('b', {}, i.libelle), h('div', { class: 'muted' }, i.texte)))))));

  // référence (liste Pronote ou saisie)
  {
    const nom = champTexte('Nom (liste)', { value: p.nom }), prenom = champTexte('Prénom (liste)', { value: p.prenom });
    const naiss = h('input', { type: 'date', value: p.naissance || '' });
    const sexe = h('select', {}, ['', 'F', 'M'].map(s => h('option', { value: s, selected: p.sexe === s }, s || '—')));
    const classe = champTexte('Classe', { value: p.classe || '' });
    const statut = h('select', {}, h('option', { value: 'eleve', selected: p.statut === 'eleve' }, 'Élève'), h('option', { value: 'adulte', selected: p.statut === 'adulte' }, 'Adulte (prof, accompagnateur)'));
    const details = h('details', { open: neuf }, h('summary', {}, h('b', {}, 'Référence (liste de la classe)')),
      h('div', { class: 'grille' }, nom.bloc, prenom.bloc, h('div', {}, h('label', {}, 'Né(e) le'), naiss), h('div', {}, h('label', {}, 'Sexe'), sexe), classe.bloc, h('div', {}, h('label', {}, 'Statut'), statut)),
      h('div', { class: 'boutons serres' },
        h('button', { onclick: () => {
          if (!nom.entree.value.trim()) return message('Le nom est obligatoire.', true);
          Object.assign(p, { nom: nom.entree.value.trim().toUpperCase(), prenom: prenom.entree.value.trim(), naissance: naiss.value, sexe: sexe.value, classe: classe.entree.value.trim(), statut: statut.value });
          sauver(neuf ? 'création' : 'référence modifiée');
        } }, neuf ? 'Créer le dossier' : 'Enregistrer'),
        neuf ? null : h('button', { class: 'danger', onclick: async () => {
          if (!confirm(`Supprimer définitivement le dossier de ${p.nom} ${p.prenom} ?`)) return;
          const ok = await agir('Suppression…', async () => { await base.supprimer(p); return true; });
          if (ok) { message('Dossier supprimé.'); afficher('voyageurs'); }
        } }, 'Supprimer ce dossier')));
    ap(c, h('section', {}, details));
    if (neuf) return;
  }

  // pièce d'identité du voyageur
  ap(c, sectionPiece('Pièce d\'identité', p.identite, () => afficher('saisie', { id: p.id, cible: 'identite' }),
    p.identite ? async () => { if (confirm('Retirer cette pièce (elle reste dans l\'historique) ?')) { archiver(p, 'identite'); p.identite = null; sauver('pièce retirée'); } } : null));

  if (p.statut === 'eleve') {
    // AST
    ap(c, h('section', {}, h('h2', {}, 'Autorisation de sortie du territoire (AST)'),
      p.ast ? h('div', {}, h('p', {}, `Enfant : ${p.ast.enfantNom || '—'} ${p.ast.enfantPrenoms || ''} · Signataire : ${p.ast.signataireNom || '—'} ${p.ast.signatairePrenoms || ''}${p.ast.qualite ? ' (' + p.ast.qualite + ')' : ''}`),
        h('p', {}, `Valable jusqu'au ${fr(p.ast.finValidite)} · ${p.ast.signee ? 'signée' : 'NON signée'}`),
        p.ast.telephone || p.ast.courriel ? h('p', {}, `Contact du parent : ${[p.ast.telephone, p.ast.courriel].filter(Boolean).join(' · ')}`) : null,
        h('p', { class: 'hint' }, `Validée par ${p.ast.validePar} le ${fr(p.ast.valideLe.slice(0, 10))}`))
        : h('p', { class: 'muted' }, 'Pas encore reçue.'),
      h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => afficher('ast', { id: p.id }) }, p.ast ? 'Modifier' : 'Saisir l\'AST reçue'))));
    // pièce du parent
    ap(c, sectionPiece('Pièce d\'identité du parent signataire', p.parent, () => afficher('saisie', { id: p.id, cible: 'parent' }),
      p.parent ? async () => { if (confirm('Retirer cette pièce ?')) { archiver(p, 'parent'); p.parent = null; sauver('pièce du parent retirée'); } } : null));
    // livret
    const deuxNoms = h('input', { type: 'checkbox', checked: p.livret && p.livret.deuxNoms });
    ap(c, h('section', {}, h('h2', {}, 'Livret de famille'),
      h('p', { class: 'hint' }, 'Exigé quand le parent signataire ne porte pas exactement le nom de l\'enfant (nom composé et nom d\'usage compris).'),
      p.livret ? h('p', {}, `Reçu, validé par ${p.livret.validePar} le ${fr(p.livret.valideLe.slice(0, 10))}`) : h('p', { class: 'muted' }, 'Non reçu.'),
      h('label', { class: 'case' }, deuxNoms, 'Le livret montre la filiation : le nom de l\'enfant et celui du parent signataire y figurent'),
      h('div', { class: 'boutons serres' },
        h('button', { class: 'secondaire', onclick: () => { p.livret = { deuxNoms: deuxNoms.checked, ...signature() }; sauver('livret de famille reçu'); } }, p.livret ? 'Mettre à jour' : 'Livret reçu'),
        p.livret ? h('button', { class: 'danger', onclick: () => { archiver(p, 'livret'); p.livret = null; sauver('livret retiré'); } }, 'Retirer') : null)));
  } else {
    const eta = h('input', { type: 'checkbox', checked: p.eta && p.eta.obtenue });
    ap(c, h('section', {}, h('h2', {}, 'ETA (autorisation électronique britannique)'),
      h('p', { class: 'hint' }, 'Obtenue en ligne par chaque adulte non britannique, liée au passeport : à refaire en cas de nouveau passeport.'),
      h('label', { class: 'case' }, eta, 'ETA obtenue pour le passeport enregistré'),
      h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => { p.eta = { obtenue: eta.checked, numeroPiece: p.identite ? p.identite.numero : '', ...signature() }; sauver('ETA'); } }, 'Enregistrer'))));
  }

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
};

function sectionPiece(titre, id, modifier, retirer) {
  return h('section', {}, h('h2', {}, titre),
    id ? h('div', {},
      h('table', {}, CHAMPS_ID.filter(([k]) => id[k]).map(([k, lib, type]) => h('tr', {}, h('td', { style: 'width:18px' }, pt((id.etats || {})[k])), h('td', {}, lib.replace(/ \(.*\)$/, '')), h('td', {}, h('b', {}, type === 'date' ? fr(id[k]) : id[k]))))),
      h('p', { class: 'hint' }, `${TYPES_PIECE[id.format] || ''} · validée par ${id.validePar} le ${fr((id.valideLe || '').slice(0, 10))}`))
      : h('p', { class: 'muted' }, 'Pas encore reçue.'),
    h('div', { class: 'boutons serres' },
      h('button', { class: 'secondaire', onclick: modifier }, id ? 'Corriger' : 'Saisir à la main'),
      retirer ? h('button', { class: 'danger', onclick: retirer }, 'Retirer') : null));
}

// saisie ou correction d'une pièce (sans photo, ou depuis une lecture)
const blocImages = images => images && images.length ? h('section', {}, h('div', { class: 'vignettes' }, images.map(cv => { cv.addEventListener('click', () => cv.classList.toggle('grand')); return cv; })),
  h('p', { class: 'hint' }, 'Image affichée pour la saisie seulement : elle n\'est pas enregistrée.')) : null;
VUES.saisie = (c, { id, cible, lu, images }) => {
  const p = structuredClone(base.personnes.get(id));
  const f = formIdentite(lu || p[cible] || {});
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('fiche', { id }); } }, '← Retour au dossier')),
    h('h1', {}, `${cible === 'parent' ? 'Pièce du parent signataire' : 'Pièce d\'identité'} — ${p.nom} ${p.prenom}`), blocImages(images),
    h('section', {}, f.bloc, h('div', { class: 'boutons' }, h('button', { onclick: async () => {
      let val; try { val = f.lire(); } catch (e) { return message(e.message, true); }
      archiver(p, cible); p[cible] = { ...val, ...signature() };
      const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer([p], cible === 'parent' ? 'pièce du parent saisie' : 'pièce saisie'); return true; });
      if (ok) { message('Enregistré.'); afficher('fiche', { id }); }
    } }, 'Valider et enregistrer'))));
};

VUES.ast = (c, { id, images }) => {
  const p = structuredClone(base.personnes.get(id));
  const a = p.ast || {};
  const enfant = p.identite || {};
  const par = p.parent || {};
  const ch = (lib, k, defaut, attrs = {}) => champTexte(lib, { value: a[k] ?? defaut ?? '', ...attrs });
  const eN = ch('Nom de l\'enfant', 'enfantNom', enfant.nom || p.nom), eP = ch('Prénoms de l\'enfant', 'enfantPrenoms', enfant.prenoms || p.prenom);
  const sN = ch('Nom du parent signataire', 'signataireNom', par.nom), sP = ch('Prénoms du parent signataire', 'signatairePrenoms', par.prenoms);
  const qual = h('select', {}, ['', 'mère', 'père', 'tuteur ou tutrice', 'autre titulaire de l\'autorité parentale'].map(q => h('option', { value: q, selected: a.qualite === q }, q || '—')));
  const tel = ch('Téléphone du parent (contact d\'urgence)', 'telephone', '', { type: 'tel' }), mail = ch('Courriel du parent', 'courriel', '', { type: 'email' });
  const fin = h('input', { type: 'date', value: a.finValidite || '' });
  const signee = h('input', { type: 'checkbox', checked: a.signee });
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('fiche', { id }); } }, '← Retour au dossier')),
    h('h1', {}, `AST — ${p.nom} ${p.prenom}`), blocImages(images),
    h('section', {}, h('p', { class: 'hint' }, 'Recopiez depuis le formulaire Cerfa 15646 reçu. Les noms sont comparés avec les pièces d\'identité de l\'enfant et du parent.'),
      h('div', { class: 'grille' }, eN.bloc, eP.bloc, sN.bloc, sP.bloc, h('div', {}, h('label', {}, 'Qualité du signataire'), qual), tel.bloc, mail.bloc,
        h('div', {}, h('label', {}, 'Sortie autorisée jusqu\'au'), fin)),
      h('label', { class: 'case' }, signee, 'Le formulaire est signé'),
      h('div', { class: 'boutons' }, h('button', { onclick: async () => {
        archiver(p, 'ast');
        p.ast = { enfantNom: eN.entree.value.trim().toUpperCase(), enfantPrenoms: eP.entree.value.trim(), signataireNom: sN.entree.value.trim().toUpperCase(),
          signatairePrenoms: sP.entree.value.trim(), qualite: qual.value, telephone: tel.entree.value.trim(), courriel: mail.entree.value.trim(),
          finValidite: fin.value, signee: signee.checked, ...signature() };
        const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer([p], 'AST saisie'); return true; });
        if (ok) { message('Enregistré.'); afficher('fiche', { id }); }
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
function capturer(mode, zone, eleve) {
  attenteFichiers = async (fichiers, source) => {
    if (!fichiers.length) return;
    const unites = await agir('Préparation des images…', () => L.unitesDepuis(fichiers, source, t => attente(t)));
    if (!unites) return;
    depots.set(cleDepot(eleve), (depots.get(cleDepot(eleve)) || []).concat(unites));
    const ok = await agir('Lecture…', async () => {
      for (const [i, u] of unites.entries()) {
        await L.analyser(u, t => attente(`${t}`, i, unites.length));
      }
      return true;
    });
    if (!ok) return;
    afficherCartes(zone, eleve);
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

/** Meilleur voyageur pour une pièce lue (même nom et même date de naissance). */
function proposerVoyageur(lu) {
  const n = cle(lu.champs.nom.valeur), d = lu.champs.naissance.valeur;
  const candidats = voyageurs().filter(p => cle(p.nom) === n || (p.identite && cle(p.identite.nom) === n));
  return candidats.find(p => p.naissance === d || (p.identite && p.identite.naissance === d)) || null;
}
const estAdulteNe = iso => iso && (new Date(base.voyage.depart) - new Date(iso)) / 3.156e10 >= 18;

function carte(piece, zone, eleveFixe) {
  const images = () => piece.unites.map(u => L.vignette(u, 2000));
  const finir = () => { piece.unites.forEach(u => { u.traitee = true; u.canvas = null; u.lignes = null; }); afficherCartes(zone, eleveFixe && base.personnes.get(eleveFixe.id)); };
  const vign = h('div', { class: 'vignettes' }, piece.unites.map(u => {
    const cv = L.vignette(u); cv.title = 'Appuyer pour agrandir'; cv.addEventListener('click', () => cv.classList.toggle('grand')); return cv;
  }));
  const div = h('div', { class: 'carte' });
  if (piece.douteuse) ap(div, h('div', { class: 'bandeau orange' }, 'Une image a été jointe à cette pièce sans preuve (ni numéro, ni nom, ni date) : est-ce bien son autre face ? ',
    h('button', { class: 'petit secondaire', onclick: () => { piece.douteuse.separee = true; separer(piece.douteuse); afficherCartes(zone, eleveFixe); } }, 'Non, c\'est un autre document')));

  // choix du voyageur concerné
  const lu = piece.mrz ? L.lirePiece(piece) : null;
  let cible = eleveFixe;
  if (!cible && lu) cible = proposerVoyageur(lu);
  const choix = h('select', {}, h('option', { value: '' }, '— choisir le voyageur concerné —'),
    voyageurs().map(p => h('option', { value: p.id, selected: cible && cible.id === p.id }, `${p.nom} ${p.prenom}${p.classe ? ' (' + p.classe + ')' : ''}`)),
    lu ? h('option', { value: '__adulte' }, '➕ Nouvel adulte, d\'après cette pièce') : null);
  const voyageur = () => {
    if (choix.value === '__adulte') return { creer: true };
    return base.personnes.get(choix.value) || null;
  };

  if (!lu) {
    ap(div, h('h3', {}, 'Document sans MRZ'), vign,
      h('p', { class: 'hint' }, 'Pas de bande MRZ lisible : AST, livret de famille, ou pièce mal cadrée. Indiquez ce que c\'est.'),
      eleveFixe ? null : [h('label', {}, 'Voyageur concerné'), choix],
      h('div', { class: 'boutons' },
        h('button', { onclick: () => { const p = voyageur(); if (!p || p.creer) return message('Choisissez le voyageur.', true); const im = images(); finir(); afficher('ast', { id: p.id, images: im }); } }, 'C\'est l\'AST : la saisir'),
        h('button', { class: 'secondaire', onclick: async () => {
          const p = voyageur(); if (!p || p.creer) return message('Choisissez le voyageur.', true);
          const q = structuredClone(p); archiver(q, 'livret'); q.livret = { deuxNoms: false, ...signature() };
          const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer([q], 'livret de famille reçu'); return true; });
          if (ok) { message('Livret noté comme reçu : cochez la filiation dans le dossier après vérification.'); finir(); if (eleveFixe) afficher('fiche', { id: p.id }); }
        } }, 'C\'est le livret de famille'),
        h('button', { class: 'secondaire', onclick: () => { const p = voyageur(); if (!p || p.creer) return message('Choisissez le voyageur.', true); const im = images(); finir(); afficher('saisie', { id: p.id, cible: 'identite', images: im }); } }, 'Pièce d\'identité : saisie manuelle'),
        h('button', { class: 'danger', onclick: finir }, 'Ignorer')));
    return div;
  }

  // pièce avec MRZ : formulaire prérempli + destination
  const f = formIdentite(lu);
  const rouges = Object.entries(lu.champs).filter(([, x]) => x.etat === 'rouge').length, oranges = Object.entries(lu.champs).filter(([, x]) => x.etat === 'orange').length;
  const ref = cible;
  let suggestion = 'identite', alerte = null;
  if (ref && !ref.creer) {
    const memeNom = cle(lu.champs.nom.valeur) === cle(ref.nom), memeNaiss = !ref.naissance || lu.champs.naissance.valeur === ref.naissance;
    if (!(memeNom && memeNaiss)) {
      if (ref.statut === 'eleve' && estAdulteNe(lu.champs.naissance.valeur)) suggestion = 'parent';
      else alerte = `Cette pièce ne semble pas être celle de ${ref.nom} ${ref.prenom} (${memeNom ? 'date de naissance différente' : 'nom différent'}).`;
    }
  }
  const enregistrer = async quoi => {
    let val; try { val = f.lire(); } catch (e) { return message(e.message, true); }
    let p = voyageur();
    if (!p) return message('Choisissez le voyageur concerné.', true);
    if (p.creer) p = { id: base.nouvelId(), statut: 'adulte', nom: val.nom, prenom: premierPrenom(val.prenoms), naissance: val.naissance, sexe: val.sexe, classe: '' };
    else p = structuredClone(p);
    if (quoi === 'parent' && p.statut !== 'eleve') return message('La pièce d\'un parent ne concerne que les élèves.', true);
    archiver(p, quoi); p[quoi] = { ...val, ...signature() };
    const ok = await agir('Enregistrement chiffré…', async () => { await base.enregistrer([p], quoi === 'parent' ? 'pièce du parent lue et validée' : 'pièce lue et validée'); return true; });
    if (ok) { message(`Enregistré pour ${p.nom} ${p.prenom}.`); finir(); if (eleveFixe) afficher('fiche', { id: p.id }); }
  };
  const bElv = h('button', { class: suggestion === 'identite' ? 'suggere' : 'secondaire', onclick: () => enregistrer('identite') }, 'Valider : pièce du voyageur');
  const bPar = h('button', { class: suggestion === 'parent' ? 'suggere' : 'secondaire', onclick: () => enregistrer('parent') }, 'Valider : pièce du parent signataire');
  ap(div, h('h3', {}, `${TYPES_PIECE[lu.format] || lu.format} — ${lu.champs.nom.valeur} ${premierPrenom(lu.champs.prenoms.valeur)}`), vign,
    lu.valide ? null : h('div', { class: 'bandeau rouge' }, 'Les chiffres de contrôle de la MRZ ne concordent pas : vérifiez chaque champ sur la pièce.'),
    rouges || oranges ? h('div', { class: 'bandeau ' + (rouges ? 'rouge' : 'orange') }, `${rouges ? rouges + ' champ(s) rouge(s) à saisir ou corriger' : ''}${rouges && oranges ? ' · ' : ''}${oranges ? oranges + ' champ(s) orange à vérifier d\'un coup d\'œil' : ''}. Comparez avec les extraits de la pièce.`)
      : h('div', { class: 'bandeau vert' }, 'Lecture confirmée par la MRZ et le texte imprimé.'),
    alerte ? h('div', { class: 'bandeau orange' }, alerte) : null,
    h('label', {}, 'Voyageur concerné'), choix,
    f.bloc,
    h('div', { class: 'boutons' }, bElv, bPar, h('button', { class: 'danger', onclick: finir }, 'Ignorer')));
  return div;
}
function separer(u) { u.seule = true; }   // l'image devient un document à part

VUES.lot = c => {
  const resultats = h('div');
  ap(c, h('h1', {}, 'Dépôt en lot'),
    h('section', {}, h('p', {}, 'Pour un PDF de photocopies scannées au copieur, ou une série de photos de plusieurs élèves. Une pièce par page ou par photo ; recto et verso à la suite.'),
      h('p', { class: 'hint' }, 'Chaque pièce lue est proposée pour l\'élève de même nom et même date de naissance. Les pièces des parents et les AST sont à attribuer à la main.'),
      h('div', { class: 'boutons' },
        h('button', { onclick: () => capturer('fichiers', resultats, null) }, 'Importer un PDF ou des photos'),
        h('button', { class: 'secondaire', onclick: () => capturer('photo', resultats, null) }, 'Prendre une photo'))),
    resultats,
    h('p', { class: 'hint' }, 'Supprimez le PDF du copieur et de votre ordinateur une fois le dépôt terminé.'));
  if (depots.has('lot')) afficherCartes(resultats, null);
};

// =====================================================================
// Réglages
// =====================================================================
let remise = null;   // identifiants d'un compte tout juste créé, montrés une seule fois
VUES.reglages = c => {
  const v = base.voyage;
  ap(c, h('h1', {}, 'Réglages'));
  // voyage
  if (estAdmin()) {
    const f = formVoyage(v);
    ap(c, h('section', {}, h('h2', {}, 'Voyage'), f.bloc, h('div', { class: 'boutons serres' }, h('button', { onclick: async () => {
      let r; try { r = f.lire(); } catch (e) { return message(e.message, true); }
      Object.assign(base.voyage, r);
      if (await agir('Enregistrement…', async () => { await base.enregistrerVoyage(); return true; })) message('Voyage enregistré.');
    } }, 'Enregistrer'))));
  } else ap(c, h('section', {}, h('h2', {}, 'Voyage'), h('p', {}, `${v.etablissement} — du ${fr(v.depart)} au ${fr(v.retour)}`), h('p', { class: 'hint' }, 'Modifiable par un administrateur.')));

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
  ap(c, h('section', {}, h('h2', {}, 'Mon compte'), h('p', {}, `Connecté : ${base.id}`),
    h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => afficher('motDePasse', {}) }, 'Changer mon mot de passe'),
      h('button', { class: 'secondaire', onclick: async () => { try { await navigator.clipboard.writeText(lienInvitation()); message('Lien copié.'); } catch { message(lienInvitation()); } } }, 'Copier le lien de l\'appli (avec le relais)'))));

  // sauvegarde
  const fichier = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async e => {
    const t = await e.target.files[0].text(); e.target.value = '';
    if (!confirm('Restaurer cette sauvegarde ? Les dossiers actuels de même identifiant seront remplacés par ceux de la sauvegarde.')) return;
    if (await agir('Restauration…', async () => { await base.restaurer(t); await base.recharger(); return true; })) { message('Sauvegarde restaurée.'); afficher('tableau'); }
  } });
  ap(c, h('section', {}, h('h2', {}, 'Sauvegarde chiffrée'),
    h('p', { class: 'hint' }, 'Le fichier contient les données telles qu\'elles sont stockées : chiffrées, illisibles sans un mot de passe de prof valide au moment de la sauvegarde. À garder sur une clé USB ou un disque personnel.'),
    fichier,
    h('div', { class: 'boutons serres' },
      h('button', { class: 'secondaire', onclick: async () => {
        const t = await agir('Préparation de la sauvegarde…', () => base.exporter());
        if (!t) return;
        const a = h('a', { href: URL.createObjectURL(new Blob([t], { type: 'application/json' })), download: `voyage-uk-sauvegarde-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.append(a); a.click(); a.remove();
      } }, 'Télécharger une sauvegarde'),
      estAdmin() ? h('button', { class: 'secondaire', onclick: () => fichier.click() }, 'Restaurer une sauvegarde…') : null)));

  // fin du voyage
  if (estAdmin()) ap(c, h('section', {}, h('h2', {}, 'Après le voyage'),
    h('p', { class: 'hint' }, 'Efface toutes les données du relais (mise à la corbeille du Drive, à vider ensuite). Faites d\'abord une sauvegarde si nécessaire.'),
    h('div', { class: 'boutons serres' }, h('button', { class: 'danger', onclick: async () => {
      if (prompt('Pour tout effacer, tapez PURGER') !== 'PURGER') return;
      const r = await agir('Effacement…', () => base.purger());
      if (r) { message(`${r.supprimes} fichier(s) effacé(s).`); setTimeout(() => location.reload(), 2000); }
    } }, 'Effacer toutes les données'))));
};
function motDePasseProvisoire() {
  const A = 'abcdefghjkmnpqrstuvwxyz23456789';
  const t = crypto.getRandomValues(new Uint8Array(15));
  return [...t].map(x => A[x % A.length]).join('').replace(/(.{5})(?=.)/g, '$1-');
}

// ---------- verrouillage après inactivité ----------
let derniereActivite = Date.now();
['click', 'keydown', 'touchstart'].forEach(e => document.addEventListener(e, () => { derniereActivite = Date.now(); }, { passive: true }));
setInterval(() => { if (base && Date.now() - derniereActivite > 30 * 60 * 1000) { base = null; location.reload(); } }, 60000);

afficher('connexion');
