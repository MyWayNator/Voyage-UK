// Carnet de route : l'appli des adultes pendant le voyage. Lit les données d'Embarquement (mêmes comptes,
// même relais, même chiffrement), les garde chiffrées sur le téléphone pour un usage sans réseau,
// et permet la répartition (familles d'accueil, groupes des adultes) quand il y a du réseau.
import { Carnet, memoriserSession, sessionValide, oublierSession, VIDE_REPARTITION } from './donnees.js';
import * as R from './repartition.js';
import * as Ch from '../../app/js/chartes.js';
import { fr, cle, premierPrenom } from '../../app/js/regles.js';
import { proche } from '../../app/js/pronote.js';
import { enInternational, lienTel, LIBELLE_LIEN } from '../../app/js/fichesent.js';

// ---------- outils d'affichage ----------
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
const $ = s => document.querySelector(s);
// Element.append écrirait « null » en texte : on filtre les absents
const ap = (e, ...x) => e.append(...x.flat(Infinity).filter(v => v !== null && v !== undefined && v !== false));
let minuteur = null;
function message(texte, erreur = false) {
  const m = $('#message');
  m.textContent = texte; m.className = erreur ? 'erreur' : '';
  clearTimeout(minuteur); minuteur = setTimeout(() => m.classList.add('hidden'), erreur ? 9000 : 4000);
}
function attente(texte) { const a = $('#attente'); if (texte === null) return a.classList.add('hidden'); a.classList.remove('hidden'); $('#attenteTexte').textContent = texte; }
async function agir(texte, f) {
  attente(texte);
  try { return await f(); }
  catch (e) {
    console.error(e);
    message(e.code === 'reseau' ? 'Pas de réseau : réessayez quand le téléphone est connecté.' : (e.message || String(e)), true);
    return undefined;
  } finally { attente(null); }
}
const lireLocal = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const ecrireLocal = (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigation privée */ } };
const RELAIS_CLE = 'voyage-uk.relais', ID_CLE = 'voyage-uk.id';   // partagés avec Embarquement (même site)
const heure = iso => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const jourHeure = iso => `${fr(new Date(iso).toISOString().slice(0, 10))} à ${heure(iso)}`;
const enLigne = () => carnet && (carnet.memoire || navigator.onLine !== false);

// ---------- état ----------
let carnet = null, vue = { nom: 'eleves', params: {} };
const selection = new Set();
let modeAdultes = 'famille', filtreEleves = 'groupe', recherche = '';

const donnees = () => R.voyageurs(carnet.personnes);
const monCompte = () => carnet.voyage && (carnet.voyage.comptes || []).find(k => k.id === carnet.id);
const moi = () => R.adulteDuCompte(monCompte(), donnees().adultes);
const entree = p => (p.annuaireId && carnet.annuaire.eleves.find(e => e.id === p.annuaireId))
  || carnet.annuaire.eleves.find(e => e.naissance === p.naissance && proche(e.nom, p.nom) && proche(premierPrenom(e.prenom), premierPrenom(p.prenom))) || null;
const photo = p => { const e = entree(p); return e ? carnet.photos[e.id] || null : null; };
const nomDe = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : '';
const NOM = p => h('span', {}, h('b', {}, p.nom), ' ', p.prenom);
function age(iso) {
  if (!iso) return null;
  const n = new Date(iso + 'T00:00:00'), d = new Date();
  let a = d.getFullYear() - n.getFullYear();
  if (d.getMonth() < n.getMonth() || (d.getMonth() === n.getMonth() && d.getDate() < n.getDate())) a--;
  return a;
}
function vignette(p, taille = 44) {
  const src = photo(p);
  if (src) return h('img', { class: 'vignette', src, alt: '', width: taille, height: Math.round(taille * 1.25) });
  return h('span', { class: 'vignette vide', style: `width:${taille}px;height:${Math.round(taille * 1.25)}px` }, ((p.prenom || '?')[0] + (p.nom || '?')[0]).toUpperCase());
}
function pictos(p) {
  const s = p.sante || {}, out = [];
  if (s.pai) out.push(h('span', { class: 'ps ko', title: 'PAI' }, 'PAI'));
  if (s.allergie) out.push(h('span', { class: 'ps ko', title: 'Allergie alimentaire' }, 'Allergie'));
  if (s.regime) out.push(h('span', { class: 'ps warn' }, s.regime === 'sans porc' ? 'Sans porc' : s.regime === 'sans viande' ? 'Sans viande' : s.regime));
  for (const o of s.options || []) out.push(h('span', { class: 'ps warn' }, o));
  return out.length ? h('span', { class: 'pastilles-sante' }, out) : null;
}
const aSante = p => { const s = p.sante || {}; return !!(s.pai || s.allergie || s.regime || (s.options || []).length); };
const signeSexe = p => ({ F: '♀', M: '♂' })[R.sexeDe(p)] || '?';
const familleDe = p => R.famille(carnet.repartition, carnet.repartition.logement[p.id]);
const adulteDe = p => donnees().adultes.find(a => a.id === carnet.repartition.adultes[p.id]) || null;
const boutonTel = (num, libelle) => h('a', { class: 'bouton appel', href: lienTel(num) }, '☎ ', num, libelle ? h('small', {}, ' ' + libelle) : null);
const lienFiche = p => h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('fiche', { id: p.id }); } }, nomDe(p));

// ---------- bandeau : nom, état des données ----------
function majBandeau() {
  const t = carnet && carnet.voyage && carnet.voyage.titre;
  document.title = (carnet && carnet.memoire ? '[DÉMO] ' : '') + 'Carnet de route' + (t ? ' — ' + t : '');
  $('#sousTitre').textContent = t ? ' · ' + t : '';
  const e = $('#etat');
  if (!carnet) return e.replaceChildren();
  const d = carnet.derniereSynchro;
  e.className = 'etat ' + (enLigne() ? 'en-ligne' : 'hors-ligne');
  e.replaceChildren(enLigne() ? (d ? `À jour · ${heure(d)}` : 'En ligne') : `Hors ligne${d ? ' · copie du ' + jourHeure(d) : ''}`);
  document.querySelectorAll('header nav button').forEach(b => b.classList.toggle('actif', b.dataset.vue === ONGLET[vue.nom]));
}
const ONGLET = { eleves: 'eleves', fiche: 'eleves', familles: 'familles', famille: 'familles', preparation: 'preparation', placer: 'preparation', confier: 'preparation', compte: 'compte' };

async function actualiser(silencieux = false) {
  if (!carnet || carnet.memoire) return;
  if (!navigator.onLine) { if (!silencieux) message('Pas de réseau : la copie du téléphone reste utilisable.', true); majBandeau(); return; }
  try {
    const n = await carnet.synchroniser();
    if (!silencieux) message(n ? `${n} fichier(s) mis à jour.` : 'Déjà à jour.');
    if (n || !silencieux) afficher(vue.nom, vue.params, true);
  } catch (e) {
    if (e.code === 'refuse') message('Mise à jour refusée : votre mot de passe a changé. Mon compte → Se déconnecter, puis reconnectez-vous.', true);
    else if (!silencieux) message(e.code === 'reseau' ? 'Relais injoignable : la copie du téléphone reste utilisable.' : e.message, true);
  }
  majBandeau();
}

// ---------- navigation ----------
const VUES = {};
function afficher(nom, params = {}, garderDefilement = false) {
  const y = window.scrollY;
  vue = { nom, params };
  const c = $('#contenu'); c.replaceChildren();
  $('#barre').classList.toggle('hidden', nom === 'connexion');
  VUES[nom](c, params);
  majBandeau();
  if (garderDefilement) window.scrollTo(0, y); else window.scrollTo(0, 0);
}

// =====================================================================
// Connexion
// =====================================================================
VUES.connexion = async c => {
  const local = await Carnet.compteLocal();
  const url = h('input', { type: 'url', value: lireLocal(RELAIS_CLE) || (local && local.url) || '', placeholder: 'https://script.google.com/macros/s/…/exec' });
  const id = h('input', { type: 'text', value: lireLocal(ID_CLE) || (local && local.id) || '', autocomplete: 'username', autocapitalize: 'none' });
  const mdp = h('input', { type: 'password', autocomplete: 'current-password' });
  const rester = h('input', { type: 'checkbox', checked: true });
  const go = async e => {
    e.preventDefault();
    if (!id.value.trim() || !mdp.value) return message('Identifiant et mot de passe.', true);
    const c2 = new Carnet();
    const r = await agir('Ouverture du carnet…', () => c2.connecter(url.value.trim(), id.value, mdp.value));
    if (!r) return;
    ecrireLocal(RELAIS_CLE, c2.url || url.value.trim()); ecrireLocal(ID_CLE, c2.id);
    carnet = c2;
    if (rester.checked) await memoriserSession(carnet).catch(() => {});
    entrer(r === 'hors_ligne' || (r === 'local' && !navigator.onLine) ? 'Ouvert sans réseau, avec la copie du téléphone.' : null);
    if (r === 'local') actualiser(true);
  };
  ap(c, 
    h('div', { class: 'entete-logo' }, h('img', { class: 'logo-charte', 'data-taille': '256', src: Ch.logo(Ch.actuelle().id, 256), alt: '' }),
      h('h1', {}, 'Carnet de route'), h('p', { class: 'muted' }, 'Pendant le voyage : élèves, familles, groupes')),
    local ? h('div', { class: 'bandeau vert' }, `Copie du voyage sur ce téléphone pour « ${local.id} »${local.derniereSynchro ? `, mise à jour le ${jourHeure(local.derniereSynchro)}` : ''} : elle s'ouvre même sans réseau, avec votre mot de passe.`) : null,
    h('section', {}, h('form', { onsubmit: go },
      h('label', {}, 'Adresse du relais'), url,
      h('p', { class: 'hint' }, 'La même que pour Embarquement (déjà remplie si Embarquement a été ouvert sur ce téléphone).'),
      h('label', {}, 'Identifiant'), id, h('label', {}, 'Mot de passe'), mdp,
      h('label', { class: 'case' }, rester, 'Rester connecté 24 h sur ce téléphone (téléphone personnel uniquement)'),
      h('div', { class: 'boutons' }, h('button', { type: 'submit' }, 'Ouvrir le carnet')))),
    h('section', {}, h('h2', {}, 'Découvrir l\'appli'),
      h('p', { class: 'hint' }, 'Un voyage complet sur des données entièrement fictives. Rien n\'est envoyé ni gardé : recharger la page efface la démonstration.'),
      h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: demo }, 'Essayer avec des données fictives'))),
    h('section', {}, h('h2', {}, 'Confidentialité'),
      h('p', { class: 'hint' }, 'Les données restent chiffrées, sur le relais comme sur ce téléphone ; le mot de passe les ouvre, même sans réseau. Les modifications (répartition) ne se font qu\'avec du réseau.')));
  const im = c.querySelector('img.logo-charte'); if (im) im.src = Ch.logo(Ch.actuelle().id, 256);
};

async function demo() {
  const D = await import('./demo.js');
  const c2 = await agir('Préparation de la démonstration…', () => D.carnetDemo(t => attente(t)));
  if (!c2) return;
  carnet = c2;
  document.body.classList.add('demo');
  if (!$('#bandeauDemo')) document.body.prepend(h('div', { id: 'bandeauDemo', role: 'status' }, h('span', {}, 'MODE DÉMONSTRATION — données fictives, rien n\'est enregistré'),
    h('button', { class: 'petit', onclick: () => location.reload() }, 'Quitter la démonstration')));
  entrer();
}

function entrer(texte) {
  const k = monCompte();
  Ch.appliquer(k && k.charte, (k && k.mode) || 'systeme');
  afficher('eleves');
  if (texte) message(texte);
}

// =====================================================================
// Élèves
// =====================================================================
VUES.eleves = c => {
  const { eleves } = donnees(), m = moi();
  const monGroupe = m ? eleves.filter(e => carnet.repartition.adultes[e.id] === m.id) : [];
  if (filtreEleves === 'groupe' && !monGroupe.length) filtreEleves = 'tous';
  const listes = { groupe: monGroupe, tous: eleves, sante: eleves.filter(aSante) };
  const zone = h('div', { class: 'liste-eleves' });
  const champ = h('input', { type: 'search', value: recherche, placeholder: 'Rechercher un élève, une famille…', 'aria-label': 'Rechercher' });
  const remplir = () => {
    const q = cle(champ.value);
    recherche = champ.value;
    const l = listes[filtreEleves].filter(e => !q || cle(`${e.nom}${e.prenom}`).includes(q) || cle(`${e.prenom}${e.nom}`).includes(q) || (familleDe(e) && cle(familleDe(e).nom).includes(q)) || cle(e.classe).includes(q));
    zone.replaceChildren(...(l.length ? l.map(ligneEleve) : [h('p', { class: 'muted' }, 'Aucun élève.')]));
  };
  champ.addEventListener('input', remplir);
  const puce = (k, libelle, n) => h('button', { class: 'puce' + (filtreEleves === k ? ' actif' : ''), onclick: () => { filtreEleves = k; afficher('eleves'); } }, `${libelle} (${n})`);
  ap(c, h('h1', {}, 'Élèves'),
    h('div', { class: 'puces' }, monGroupe.length ? puce('groupe', 'Mon groupe', monGroupe.length) : null, puce('tous', 'Tous', eleves.length), puce('sante', 'Santé et repas', listes.sante.length)),
    champ, zone);
  remplir();
};
function ligneEleve(e) {
  const f = familleDe(e), a = adulteDe(e);
  return h('button', { class: 'ligne-eleve', onclick: () => afficher('fiche', { id: e.id }) }, vignette(e, 40),
    h('span', { class: 'corps' }, h('span', { class: 'nom' }, NOM(e)),
      h('span', { class: 'muted' }, [e.classe, f ? f.nom : null, a ? 'avec ' + a.prenom : null].filter(Boolean).join(' · ')), pictos(e)));
}

VUES.fiche = (c, { id }) => {
  const p = carnet.personnes.get(id);
  if (!p) return afficher('eleves');
  const rep = carnet.repartition, { eleves } = donnees();
  const f = familleDe(p), a = adulteDe(p), s = p.sante || {}, e = entree(p);
  const ag = age(p.naissance);
  const camarades = f ? R.membres(rep, f.id, eleves).filter(x => x.id !== p.id) : [];
  const encadre = (classe, titre, texte) => h('div', { class: 'encadre ' + classe }, h('b', {}, titre), texte ? h('div', {}, texte) : null);
  const contacts = (e && e.contacts) || [];
  ap(c, 
    h('p', {}, h('a', { href: '#', onclick: ev => { ev.preventDefault(); afficher('eleves', {}, false); } }, '← Élèves')),
    h('section', { class: 'identite' }, vignette(p, 96),
      h('div', {}, h('h1', {}, h('span', { class: 'majuscules' }, p.nom), ' ', p.prenom),
        h('p', { class: 'muted' }, [p.classe, p.naissance ? `né(e) le ${fr(p.naissance)}${ag !== null ? ` (${ag} ans)` : ''}` : null].filter(Boolean).join(' · ')), pictos(p))),
    h('section', {}, h('h2', {}, 'Famille d\'accueil'),
      f ? [h('p', {}, h('b', {}, f.nom), f.provisoire ? h('span', { class: 'muted' }, ' (provisoire)') : null),
        f.adresse ? h('p', {}, f.adresse) : null,
        f.telephone ? h('div', { class: 'appels' }, boutonTel(f.telephone, 'famille')) : null,
        camarades.length ? h('p', {}, 'Avec : ', camarades.map((x, k) => [k ? ', ' : '', lienFiche(x)])) : null]
        : h('p', { class: 'muted' }, 'Pas encore placé dans une famille.')),
    h('section', {}, h('h2', {}, 'Santé et repas'),
      s.pai ? encadre('rouge', 'PAI', s.paiTraitement ? 'Traitement : ' + s.paiTraitement : null) : null,
      s.allergie ? encadre('rouge', 'Allergie alimentaire', s.allergies || null) : null,
      s.regime ? encadre('orange', 'Régime : ' + s.regime) : null,
      (s.options || []).map(o => encadre('orange', o)),
      aSante(p) ? null : h('p', { class: 'muted' }, 'Rien de signalé.')),
    h('section', {}, h('h2', {}, 'Téléphones'),
      contacts.map(k => h('div', { class: 'contact' }, h('p', {}, h('b', {}, (LIBELLE_LIEN[k.lien] || 'Contact').replace(/^./, x => x.toUpperCase())), ` : ${[k.civilite, k.prenom, k.nom].filter(Boolean).join(' ')}`),
        h('div', { class: 'appels' }, (k.mobile || []).map(n => boutonTel(n, 'portable')), (k.domicile || []).map(n => boutonTel(n, 'domicile'))))),
      p.telephone ? h('div', { class: 'contact' }, h('p', {}, h('b', {}, 'Élève')), h('div', { class: 'appels' }, boutonTel(enInternational(p.telephone) || p.telephone, 'élève'))) : null,
      !contacts.length && !p.telephone ? h('p', { class: 'muted' }, 'Aucun numéro.') : null),
    h('section', {}, h('h2', {}, 'Adulte référent'), a ? h('p', {}, h('b', {}, nomDe(a))) : h('p', { class: 'muted' }, 'Pas encore confié à un adulte.')),
    p.remarques ? h('section', {}, h('h2', {}, 'Remarques'), h('p', { class: 'pre' }, p.remarques)) : null);
};

// =====================================================================
// Familles
// =====================================================================
VUES.familles = c => {
  const rep = carnet.repartition, { eleves } = donnees();
  const fams = [...rep.familles].sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
  ap(c, h('h1', {}, 'Familles d\'accueil'),
    h('p', { class: 'hint' }, `${fams.length} famille(s) · ${eleves.filter(e => familleDe(e)).length} élève(s) placé(s) sur ${eleves.length}. Les familles se créent en plaçant les élèves (Préparation → Logement) ; leurs coordonnées se complètent ici.`),
    fams.map(f => {
      const m = R.membres(rep, f.id, eleves), sx = R.sexeFamille(rep, f, eleves);
      return h('section', { class: 'carte-famille' },
        h('div', { class: 'titre-famille' }, h('h2', {}, f.nom, f.provisoire ? h('small', { class: 'muted' }, ' provisoire') : null),
          h('span', { class: 'muted' }, `${m.length}/${f.places || '?'} · ${sx ? R.LIBELLE_SEXE[sx] : '—'}`)),
        f.adresse ? h('p', {}, f.adresse) : null,
        f.telephone ? h('div', { class: 'appels' }, boutonTel(f.telephone, 'famille')) : null,
        f.remarques ? h('p', { class: 'muted pre' }, f.remarques) : null,
        m.length ? h('ul', { class: 'membres' }, m.map(e => h('li', {}, lienFiche(e), ' ', h('span', { class: 'muted' }, e.classe || ''), pictos(e)))) : h('p', { class: 'muted' }, 'Aucun élève.'),
        h('div', { class: 'boutons serres' }, h('button', { class: 'petit secondaire', onclick: () => afficher('famille', { id: f.id }) }, 'Modifier')));
    }),
    h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', onclick: () => afficher('famille', { id: null }) }, 'Ajouter une famille')));
};
VUES.famille = (c, { id }) => {
  const rep = carnet.repartition, f0 = id ? R.famille(rep, id) : null;
  const f = f0 ? { ...f0 } : { id: null, nom: '', provisoire: false, places: 3, sexe: '', adresse: '', telephone: '', remarques: '' };
  const nom = h('input', { type: 'text', value: f.nom, placeholder: 'ex. Mrs Jane SMITH' });
  const places = h('input', { type: 'number', min: '1', max: '12', value: f.places });
  const sexe = h('select', {}, [['', 'Non indiqué'], ['F', 'Filles'], ['M', 'Garçons']].map(([v, t]) => h('option', { value: v, selected: f.sexe === v }, t)));
  const adresse = h('textarea', { value: f.adresse, placeholder: 'Adresse au Royaume-Uni' });
  const tel = h('input', { type: 'tel', value: f.telephone, placeholder: 'ex. 07700 900123' });
  const rem = h('textarea', { value: f.remarques, placeholder: 'Animaux, régimes possibles…' });
  const nb = id ? R.membres(rep, id, donnees().eleves).length : 0;
  const enregistrer = async () => {
    if (!enLigne()) return message('Pas de réseau : modification impossible pour le moment.', true);
    const t = tel.value.trim(), ti = t ? enInternational(t) : '';
    if (t && !ti) return message('Numéro illisible : ex. 07700 900123, +44 7700 900123 ou 06 12 34 56 78.', true);
    const n = Math.max(1, parseInt(places.value, 10) || 1);
    if (n < nb) return message(`${nb} élève(s) déjà placé(s) : au moins ${nb} places.`, true);
    if (!nom.value.trim()) return message('Nom de la famille.', true);
    const r = structuredClone(rep);
    const val = { nom: nom.value.trim(), places: n, sexe: sexe.value, adresse: adresse.value.trim(), telephone: ti || '', remarques: rem.value.trim() };
    if (id) Object.assign(R.famille(r, id), val, { provisoire: f0.provisoire && val.nom === f0.nom });
    else r.familles.push({ id: crypto.randomUUID(), provisoire: false, ...val });
    if (await agir('Enregistrement…', async () => { await carnet.enregistrerRepartition(r); return true; })) { message('Famille enregistrée.'); afficher('familles'); }
  };
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('familles'); } }, '← Familles')),
    h('h1', {}, id ? f0.nom : 'Nouvelle famille'),
    !enLigne() ? h('div', { class: 'bandeau orange' }, 'Pas de réseau : consultation seulement.') : null,
    h('section', {},
      h('label', {}, 'Nom'), nom,
      f0 && f0.provisoire ? h('p', { class: 'hint' }, 'Famille provisoire : remplacez son nom par celui de la vraie famille quand vous le connaissez.') : null,
      h('div', { class: 'grille' }, h('div', {}, h('label', {}, 'Places'), places), h('div', {}, h('label', {}, 'Accueille (d\'après le voyagiste)'), sexe)),
      h('label', {}, 'Adresse'), adresse, h('label', {}, 'Téléphone'), tel, h('label', {}, 'Remarques'), rem,
      h('div', { class: 'boutons serres' }, h('button', { onclick: enregistrer, disabled: !enLigne() }, 'Enregistrer'),
        id && !nb ? h('button', { class: 'secondaire', disabled: !enLigne(), onclick: async () => {
          if (!confirm(`Supprimer ${f0.nom} ?`)) return;
          const r = structuredClone(rep); r.familles = r.familles.filter(x => x.id !== id);
          if (await agir('Enregistrement…', async () => { await carnet.enregistrerRepartition(r); return true; })) { message('Famille supprimée.'); afficher('familles'); }
        } }, 'Supprimer la famille') : null)));
};

// =====================================================================
// Préparation : logement et groupes des adultes
// =====================================================================
function barreReseau() { return enLigne() ? null : h('div', { class: 'bandeau orange' }, 'Pas de réseau : la répartition ne peut pas être modifiée maintenant (consultation seulement).'); }
async function sauver(rep, texte) {
  if (!enLigne()) { message('Pas de réseau : modification impossible pour le moment.', true); return false; }
  const ok = await agir('Enregistrement…', async () => { await carnet.enregistrerRepartition(rep); return true; });
  if (ok) message(texte);
  return !!ok;
}
function barreActions(...boutons) { return h('div', { class: 'barre-actions' }, boutons); }

VUES.preparation = (c, { onglet = 'logement' } = {}) => {
  const rep = carnet.repartition, { eleves, adultes } = donnees();
  const o = R.orphelins(rep, eleves, adultes);
  ap(c, h('h1', {}, 'Préparation'),
    h('div', { class: 'onglets' },
      h('button', { class: onglet === 'logement' ? '' : 'secondaire', onclick: () => { selection.clear(); afficher('preparation', { onglet: 'logement' }); } }, 'Logement'),
      h('button', { class: onglet === 'adultes' ? '' : 'secondaire', onclick: () => { selection.clear(); afficher('preparation', { onglet: 'adultes' }); } }, 'Groupes des adultes')),
    barreReseau(),
    o.logement.length || o.adultes.length ? h('div', { class: 'bandeau orange' }, `${o.logement.length + o.adultes.length} entrée(s) concernent un élève désisté ou retiré du voyage. `,
      h('button', { class: 'petit', disabled: !enLigne(), onclick: async () => { const r = structuredClone(rep); R.nettoyer(r, eleves, adultes); if (await sauver(r, 'Répartition nettoyée.')) afficher('preparation', { onglet }); } }, 'Retirer')) : null);
  (onglet === 'adultes' ? ongletAdultes : ongletLogement)(c, rep, eleves, adultes);
};

function ligneChoix(e, coche, suite) {
  return h('button', { class: 'ligne-choix' + (coche ? ' coche' : ''), 'aria-pressed': coche ? 'true' : 'false', onclick: suite },
    h('span', { class: 'coche-ico' }, coche ? '✓' : ''), h('span', { class: 'sexe' }, signeSexe(e)),
    h('span', { class: 'corps' }, h('span', { class: 'nom' }, NOM(e)), h('span', { class: 'muted' }, e.classe || ''), pictos(e)));
}

function ongletLogement(c, rep, eleves) {
  const nonPlaces = eleves.filter(e => !familleDe(e));
  for (const id of [...selection]) if (!nonPlaces.some(e => e.id === id)) selection.delete(id);
  const sel = nonPlaces.filter(e => selection.has(e.id));
  const sx = R.sexeSelection(sel);
  const visibles = sx && sx !== 'mixte' ? nonPlaces.filter(e => { const s = R.sexeDe(e); return !s || s === sx; }) : nonPlaces;
  const placees = rep.familles.filter(f => R.membres(rep, f.id, eleves).length);
  ap(c, 
    h('p', { class: 'hint' }, `${nonPlaces.length} élève(s) à placer · ${eleves.length - nonPlaces.length} placé(s) dans ${placees.length} famille(s).`),
    nonPlaces.length ? h('section', {}, h('h2', {}, 'Élèves à placer'),
      h('p', { class: 'hint' }, sel.length ? `Touchez les autres élèves du groupe${sx === 'F' ? ' (filles seulement)' : sx === 'M' ? ' (garçons seulement)' : ''}, puis « Placer dans une famille ».` : 'Touchez un premier élève : les élèves de l\'autre sexe sont alors masqués.'),
      h('div', { class: 'liste-choix' }, visibles.map(e => ligneChoix(e, selection.has(e.id), () => { selection.has(e.id) ? selection.delete(e.id) : selection.add(e.id); afficher('preparation', { onglet: 'logement' }, true); }))))
      : h('div', { class: 'bandeau vert' }, 'Tous les élèves sont placés.'),
    placees.length ? h('section', {}, h('h2', {}, 'Familles'),
      placees.map(f => h('div', { class: 'famille-placee' }, h('b', {}, f.nom), h('span', { class: 'muted' }, ` ${R.membres(rep, f.id, eleves).length}/${f.places}`),
        h('div', { class: 'membres-ligne' }, R.membres(rep, f.id, eleves).map(e => h('button', { class: 'petit secondaire', disabled: !enLigne(), onclick: async () => {
          if (!confirm(`Retirer ${nomDe(e)} de ${f.nom} ?`)) return;
          const r = structuredClone(rep); R.retirer(r, [e.id]);
          if (await sauver(r, `${nomDe(e)} retiré(e) de ${f.nom}.`)) afficher('preparation', { onglet: 'logement' }, true);
        } }, `${nomDe(e)} ✕`)))))) : null,
    sel.length ? barreActions(h('span', { class: 'compteur' }, `${sel.length} sélectionné(s)`),
      h('button', { class: 'secondaire', onclick: () => { selection.clear(); afficher('preparation', { onglet: 'logement' }, true); } }, 'Annuler la sélection'),
      h('button', { disabled: !enLigne(), onclick: () => afficher('placer') }, 'Placer dans une famille')) : null);
}

VUES.placer = c => {
  const rep = carnet.repartition, { eleves } = donnees();
  const sel = eleves.filter(e => selection.has(e.id));
  if (!sel.length) return afficher('preparation', { onglet: 'logement' });
  const n = sel.length, sx = R.sexeSelection(sel);
  const possibles = R.famillesPossibles(rep, sel, eleves);
  const al = R.alertesPlacement(sel, null);
  const placer = async idF => {
    const r = structuredClone(rep);
    try { R.placer(r, sel, idF, eleves); } catch (e) { return message(e.message, true); }
    if (await sauver(r, `${n} élève(s) placé(s) dans ${R.famille(r, idF).nom}.`)) { selection.clear(); afficher('preparation', { onglet: 'logement' }); }
  };
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('preparation', { onglet: 'logement' }); } }, '← Élèves à placer')),
    h('h1', {}, `Placer ${n} élève(s)`),
    h('p', {}, sel.map((e, k) => [k ? ', ' : '', nomDe(e)])),
    sx === 'mixte' ? h('div', { class: 'bandeau rouge' }, 'Filles et garçons mélangés : un groupe de logement ne mélange pas filles et garçons.') : null,
    sel.some(e => !R.sexeDe(e)) ? h('div', { class: 'bandeau orange' }, 'Sexe inconnu pour au moins un élève : vérifiez vous-même.') : null,
    al ? h('div', { class: 'bandeau orange' }, h('b', {}, 'Santé et repas à vérifier avec la famille : '), al.texte.join(' · ')) : null,
    barreReseau(),
    sx === 'mixte' ? null : h('section', {}, h('h2', {}, 'Familles avec assez de places'),
      possibles.length ? possibles.map(({ f, libres, sexe }) => h('button', { class: 'choix-famille', disabled: !enLigne(), onclick: () => placer(f.id) },
        h('b', {}, f.nom), f.provisoire ? h('small', { class: 'muted' }, ' provisoire') : null,
        h('span', { class: 'muted' }, ` · ${libres} place(s) libre(s) sur ${f.places}${libres === n ? ' · tombe juste' : ''}${sexe ? ' · ' + R.LIBELLE_SEXE[sexe] : ''}`),
        f.remarques ? h('span', { class: 'remarques' }, f.remarques) : null))
        : h('p', { class: 'muted' }, `Aucune famille avec ${n} place(s) libre(s).`),
      h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', disabled: !enLigne(), onclick: async () => {
        const r = structuredClone(rep); const f = R.nouvelleFamille(r, n);
        try { R.placer(r, sel, f.id, eleves); } catch (e) { return message(e.message, true); }
        if (await sauver(r, `${n} élève(s) placé(s) dans ${f.nom} (provisoire).`)) { selection.clear(); afficher('preparation', { onglet: 'logement' }); }
      } }, `Nouvelle famille provisoire (${n} place${n > 1 ? 's' : ''})`)),
      h('p', { class: 'hint' }, 'Sans la liste du voyagiste, les groupes vont dans des familles provisoires (« Famille 1 »…), à renommer et compléter ensuite dans l\'onglet Familles.')));
};

function ongletAdultes(c, rep, eleves, adultes) {
  const G = R.groupes(rep, eleves, adultes), sans = eleves.filter(e => !rep.adultes[e.id] || !adultes.some(a => a.id === rep.adultes[e.id]));
  const coupees = R.famillesCoupees(rep, eleves, adultes);
  const fams = rep.familles.filter(f => R.membres(rep, f.id, eleves).length);
  const unitesSel = () => modeAdultes === 'famille' ? eleves.filter(e => selection.has(rep.logement[e.id])) : eleves.filter(e => selection.has(e.id));
  const sel = unitesSel();
  const rafraichir = () => afficher('preparation', { onglet: 'adultes' }, true);
  const nomAdulte = id => { const a = adultes.find(x => x.id === id); return a ? a.prenom : '—'; };
  ap(c, 
    h('p', { class: 'hint' }, `${eleves.length} élèves pour ${adultes.length} adulte(s) · ${sans.length} sans adulte. Les familles restent entières autant que possible.`),
    h('section', {}, h('h2', {}, 'Groupes'),
      G.map(g => h('div', { class: 'groupe-adulte' }, h('b', {}, nomDe(g.adulte)), h('span', { class: 'muted' }, ` · ${g.eleves.length} élève(s)`),
        h('div', { class: 'muted petit-texte' }, g.eleves.map(nomDe).join(', ') || 'aucun élève'))),
      coupees.length ? h('div', { class: 'bandeau orange' }, h('b', {}, 'Familles coupées : '), coupees.map(({ f, detail }, k) => [k ? ' · ' : '', `${f.nom} : ${detail.map(d => `${d.n} ${d.adulte ? 'avec ' + d.adulte.prenom : 'sans adulte'}`).join(', ')}`])) : null,
      sans.length ? h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', disabled: !enLigne() || !adultes.length, onclick: async () => {
        if (!confirm(`Remplissage automatique : confier les ${sans.length} élève(s) sans adulte, familles entières, environ ${Math.ceil(eleves.length / Math.max(1, adultes.length))} élèves par adulte. Les élèves déjà confiés ne bougent pas. Continuer ?`)) return;
        const r = structuredClone(rep); const n = R.remplissageAuto(r, eleves, adultes);
        if (await sauver(r, `${n} élève(s) confié(s). Ajustez à la main si besoin.`)) rafraichir();
      } }, 'Remplissage automatique')) : null),
    h('section', {}, h('h2', {}, 'Confier à un adulte'),
      h('div', { class: 'onglets' },
        h('button', { class: 'petit ' + (modeAdultes === 'famille' ? '' : 'secondaire'), onclick: () => { modeAdultes = 'famille'; selection.clear(); rafraichir(); } }, 'Par famille'),
        h('button', { class: 'petit ' + (modeAdultes === 'eleve' ? '' : 'secondaire'), onclick: () => { modeAdultes = 'eleve'; selection.clear(); rafraichir(); } }, 'Par élève')),
      modeAdultes === 'famille'
        ? (fams.length ? h('div', { class: 'liste-choix' }, fams.map(f => {
          const m = R.membres(rep, f.id, eleves), qui = [...new Set(m.map(e => rep.adultes[e.id] || ''))];
          return h('button', { class: 'ligne-choix' + (selection.has(f.id) ? ' coche' : ''), 'aria-pressed': selection.has(f.id) ? 'true' : 'false', onclick: () => { selection.has(f.id) ? selection.delete(f.id) : selection.add(f.id); rafraichir(); } },
            h('span', { class: 'coche-ico' }, selection.has(f.id) ? '✓' : ''),
            h('span', { class: 'corps' }, h('span', { class: 'nom' }, h('b', {}, f.nom), ` · ${m.length} élève(s)`),
              h('span', { class: 'muted' }, qui.map(x => x ? 'avec ' + nomAdulte(x) : 'sans adulte').join(' / ')), h('span', { class: 'muted petit-texte' }, m.map(nomDe).join(', '))));
        })) : h('p', { class: 'muted' }, 'Aucune famille : placez d\'abord les élèves (Logement), ou confiez-les « par élève ».'))
        : h('div', { class: 'liste-choix' }, eleves.map(e => {
          const b = ligneChoix(e, selection.has(e.id), () => { selection.has(e.id) ? selection.delete(e.id) : selection.add(e.id); rafraichir(); });
          ap(b.querySelector('.corps'), h('span', { class: 'muted' }, [familleDe(e) ? familleDe(e).nom : 'sans famille', rep.adultes[e.id] ? 'avec ' + nomAdulte(rep.adultes[e.id]) : 'sans adulte'].join(' · ')));
          return b;
        }))),
    sel.length ? barreActions(h('span', { class: 'compteur' }, `${sel.length} élève(s)`),
      h('button', { class: 'secondaire', onclick: () => { selection.clear(); rafraichir(); } }, 'Annuler la sélection'),
      h('button', { disabled: !enLigne(), onclick: () => afficher('confier') }, 'Confier à…')) : null);
}

VUES.confier = c => {
  const rep = carnet.repartition, { eleves, adultes } = donnees();
  const sel = modeAdultes === 'famille' ? eleves.filter(e => selection.has(rep.logement[e.id])) : eleves.filter(e => selection.has(e.id));
  if (!sel.length) return afficher('preparation', { onglet: 'adultes' });
  const G = R.groupes(rep, eleves, adultes);
  const confier = async (idA, texte) => {
    const r = structuredClone(rep); R.confier(r, sel.map(e => e.id), idA);
    if (await sauver(r, texte)) { selection.clear(); afficher('preparation', { onglet: 'adultes' }); }
  };
  ap(c, h('p', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); afficher('preparation', { onglet: 'adultes' }); } }, '← Groupes des adultes')),
    h('h1', {}, `Confier ${sel.length} élève(s) à…`),
    h('p', { class: 'muted' }, sel.map(nomDe).join(', ')),
    barreReseau(),
    h('section', {}, G.map(g => h('button', { class: 'choix-famille', disabled: !enLigne(), onclick: () => confier(g.adulte.id, `${sel.length} élève(s) confié(s) à ${nomDe(g.adulte)}.`) },
      h('b', {}, nomDe(g.adulte)), h('span', { class: 'muted' }, ` · ${g.eleves.length} élève(s) → ${g.eleves.length + sel.filter(e => rep.adultes[e.id] !== g.adulte.id).length}`))),
      h('div', { class: 'boutons serres' }, h('button', { class: 'secondaire', disabled: !enLigne(), onclick: () => confier(null, `${sel.length} élève(s) retiré(s) de leur groupe.`) }, 'Retirer de leur groupe'))));
};

// =====================================================================
// Mon compte : prêt pour le départ, actualiser, déconnexion
// =====================================================================
VUES.compte = c => {
  const k = monCompte(), m = moi();
  const pret = h('div', {}, h('p', { class: 'muted' }, 'Vérification…'));
  carnet.pret().then(r => pret.replaceChildren(...[
    r.pret ? h('div', { class: 'bandeau vert' }, h('b', {}, '✓ Prêt pour le départ'), ` : tout est sur ce téléphone (mis à jour le ${jourHeure(carnet.derniereSynchro)}). Le carnet s'ouvre sans réseau avec votre mot de passe.`)
      : h('div', { class: 'bandeau orange' }, h('b', {}, '! Pas encore prêt : '), r.raisons.join(' ; '), '.'),
    r.persistant === false ? h('p', { class: 'hint' }, 'Le téléphone pourrait effacer la copie s\'il manque de place. ',
      h('button', { class: 'petit secondaire', onclick: async () => { const ok = navigator.storage && navigator.storage.persist && await navigator.storage.persist(); message(ok ? 'Copie protégée.' : 'Le navigateur n\'a pas accepté : installez l\'appli sur l\'écran d\'accueil.', !ok); afficher('compte'); } }, 'Protéger la copie')) : null].filter(Boolean)));
  ap(c, h('h1', {}, 'Mon compte'),
    h('section', {}, h('p', {}, h('b', {}, k ? `${k.prenom} ${k.nom}` : carnet.id), h('span', { class: 'muted' }, carnet.role === 'admin' ? ' · administrateur' : ' · prof')),
      h('p', { class: 'muted' }, carnet.voyage.titre || carnet.voyage.etablissement || ''),
      m ? null : h('p', { class: 'hint' }, 'Ce compte ne correspond à aucun adulte du voyage (même nom et prénom dans Embarquement) : pas de « Mon groupe ».')),
    h('section', {}, h('h2', {}, 'Prêt pour le départ'), pret,
      h('p', { class: 'hint' }, 'Avant chaque traversée, ouvrez le carnet avec du réseau et vérifiez ce bandeau. Sur le bateau, le carnet fonctionne sans réseau ; les modifications attendent le retour du réseau.'),
      h('div', { class: 'boutons serres' }, h('button', { onclick: () => agir('Mise à jour…', () => actualiser()) }, 'Actualiser maintenant'))),
    h('section', {}, h('h2', {}, 'Apparence'), h('p', { class: 'hint' }, 'La charte et le mode clair ou sombre sont ceux de votre compte, choisis dans Embarquement (Réglages → Mon compte).')),
    h('section', {}, h('h2', {}, 'Se déconnecter'),
      h('p', { class: 'hint' }, '« Se déconnecter » garde la copie chiffrée sur le téléphone (le mot de passe la rouvre, même sans réseau). « Effacer ce téléphone » supprime tout.'),
      h('div', { class: 'boutons serres' },
        h('button', { class: 'secondaire', onclick: async () => { await oublierSession(); location.reload(); } }, 'Se déconnecter'),
        h('button', { class: 'secondaire', onclick: async () => { if (!confirm('Effacer le carnet de ce téléphone ? Il faudra du réseau pour le rouvrir.')) return; await Carnet.effacer(); location.reload(); } }, 'Effacer ce téléphone'))),
    h('p', { class: 'hint' }, h('a', { href: '../app/' }, 'Ouvrir Embarquement'), ' (préparation des dossiers, sur ordinateur de préférence).'));
};

// ---------- démarrage ----------
document.querySelectorAll('header nav button').forEach(b => b.addEventListener('click', () => { selection.clear(); afficher(b.dataset.vue); }));
$('#btnActualiser').addEventListener('click', () => carnet && carnet.memoire ? message('Mode démonstration : rien à actualiser.') : agir('Mise à jour…', () => actualiser()));
window.addEventListener('online', () => { majBandeau(); actualiser(true); });
window.addEventListener('offline', () => { majBandeau(); if (vue.nom !== 'connexion') afficher(vue.nom, vue.params, true); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && carnet && !carnet.memoire && (!carnet.derniereSynchro || Date.now() - new Date(carnet.derniereSynchro) > 5 * 60000)) actualiser(true);
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* sans service worker : pas d'usage hors ligne */ });
{ const loc = Ch.derniereLocale(); Ch.appliquer(loc && loc.id, loc && loc.mode); }
(async () => {
  const s = await sessionValide().catch(() => null);
  if (s) {
    const c2 = new Carnet();
    const ok = await agir('Ouverture du carnet…', async () => { await c2.reprendre(s); return true; });
    if (ok) { carnet = c2; entrer(); actualiser(true); return; }
  }
  afficher('connexion');
})();
