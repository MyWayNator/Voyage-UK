// Diagnostic des fiches élèves de l'ENT (PDF) : lit le texte sur l'appareil et produit un bilan
// où seuls les intitulés restent en clair ; noms, adresses, numéros et courriels sont masqués.
const LIB = new URL('../../app/lib/moteur/', import.meta.url).href;
const VERSION = 3;
let pdfjs = null;
const $ = id => document.getElementById(id);

// ---------- texte de la page, en lignes et segments ----------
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
  return { vp, lignes };
}

// ---------- masquage ----------
const sansAccent = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const INTITULES = new Set(`rue avenue av bd boulevard allee chemin impasse place route lieu dit lieudit residence res lotissement lot hameau quai cours square passage sentier voie zone za zi zac batiment bat appartement appt apt etage escalier esc porte bis ter quater cedex bp cs france belgique royaume uni
eleve eleves classe ne nee le la les l d de du des et a au aux en pour par sur avec sans ou
nom noms prenom prenoms usage naissance date lieu sexe civilite m mme mlle monsieur madame
responsable responsables legal legaux legale legales representant representants parent parents mere pere tuteur tutrice autre autres
lien parente autorite parentale garde alternee personne personnes contacter contact contacts urgence cas prevenir accident
adresse adresses domicile code postal ville commune pays residence
telephone telephones tel tel. portable portables mobile fixe professionnel professionnelle travail bureau personnel
courriel courriels mail mails e-mail email emails messagerie sms accepte accepter refuse communication communications
oui non fiche fiches renseignement renseignements information informations scolarite etablissement college annee scolaire
regime demi pensionnaire externe interne option options langue langues vivante anglais espagnol allemand italien latin
profession situation familiale famille foyer financier financiere payeur frere freres soeur soeurs fratrie
identifiant identite numero numeros page sur edite edition imprime le liste
beau belle grand grands oncle tante cousin cousine ami amie voisin voisine nourrice assistante assistant social sociale educateur educatrice accueil ase dans`.split(/\s+/));

function formeMot(mot) {
  const lettres = [...mot].filter(c => /\p{L}/u.test(c));
  if (!lettres.length) return mot.replace(/[^.,:;()/'’-]/g, '?');
  if (lettres.every(c => c === c.toUpperCase() && c !== c.toLowerCase())) return lettres.length === 1 ? 'I' : 'NOM';
  if (lettres[0] === lettres[0].toUpperCase() && lettres.slice(1).every(c => c === c.toLowerCase())) return lettres.length === 1 ? 'I' : 'Prénom';
  if (lettres.every(c => c === c.toLowerCase())) return 'mot';
  return 'MiXte';
}
function masquer(texte) {
  let s = ' ' + texte + ' ';
  s = s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, ' ⟨courriel⟩ ');
  const tel = (num) => {
    const d = num.replace(/\D/g, '');
    if (/^(0044|44)/.test(d) || /^\+\s*44/.test(num)) return ' ⟨tél-UK⟩ ';
    const fr = d.replace(/^(0033|33)0?/, '0');
    if (/^0[67]/.test(fr)) return ' ⟨tél-portable⟩ ';
    if (/^0[1-59]/.test(fr)) return ' ⟨tél-fixe⟩ ';
    if (/^08/.test(fr)) return ' ⟨tél-08⟩ ';
    return ' ⟨tél-autre⟩ ';
  };
  s = s.replace(/(?:\+|00)\s*33\s*(?:\(0\))?\s*[1-9](?:[\s.\-]*\d{2}){4}/g, tel);
  s = s.replace(/(?:\+|00)\s*44[\s\d]{9,14}\d/g, tel);
  s = s.replace(/(?<!\d)0[1-9](?:[\s.\-]*\d{2}){4}(?!\d)/g, tel);
  s = s.replace(/(?<![\p{L}\d])([3-6])(?:e|E|ème|ÈME|eme|EME)(?![\p{L}\d])/gu, ' ⟨classe⟩ ');
  s = s.replace(/(?<!\d)\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}(?!\d)/g, ' ⟨date⟩ ');
  s = s.replace(/(?<!\d)\d{5}(?!\d)/g, ' ⟨code-postal⟩ ');
  s = s.replace(/(?<!\d)\d+(?:[ .]\d+)*(?!\d)/g, m => /^\d$/.test(m) ? m : ' ⟨nombre⟩ ');
  return s.split(/\s+/).filter(Boolean).map(tok => {
    if (/^⟨.*⟩$/.test(tok) || /^\d$/.test(tok)) return tok;
    const m = tok.match(/^([(«"']*)(.*?)([):;,.!?»"]*)$/);
    const [, av, coeur, ap] = m;
    if (!coeur) return tok.replace(/[^:;,.()«»"'-]/g, '?');
    const parts = coeur.split(/([-'’()])/).map(p => {
      if (!p || /^[-'’()]$/.test(p)) return p;
      if (INTITULES.has(sansAccent(p)) || /^[3-6](e|eme|ème)$/i.test(p)) return p;
      return formeMot(p);
    });
    return av + parts.join('') + ap;
  }).join(' ');
}

// ---------- analyse ----------
async function analyser(fichier) {
  const t0 = performance.now();
  if (!pdfjs) { pdfjs = await import(LIB + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = LIB + 'pdf.worker.min.mjs'; }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()), isEvalSupported: false }).promise;
  let meta = {};
  try { meta = (await doc.getMetadata()).info || {}; } catch { /* sans métadonnées */ }
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    $('etat').textContent = `Lecture de la page ${n} sur ${doc.numPages}…`;
    const page = await doc.getPage(n);
    pages.push({ n, ...(await lignesDeLaPage(page)) });
  }
  return { doc, meta, pages, duree: performance.now() - t0 };
}

// ---------- extraction, comme le fera l'appli ----------
const CIVILITE = /^(M\.|Mr\.?|Mme|Mlle|Monsieur|Madame|Mademoiselle)\s+/;
const DATE = /(\d{1,2})\/(\d{1,2})\/(\d{4})/;
const ETIQUETTES = [
  [/^t[ée]l\.?\s*(mobile|portable)/i, 'mobile'], [/^t[ée]l\.?\s*(domicile|fixe)/i, 'domicile'],
  [/^t[ée]l\.?\s*(professionnel|travail|bureau)/i, 'pro'], [/^(e-?mail|courriel)/i, 'email'], [/^adresse/i, 'adresse']];
function enInternational(num) {
  let d = num.replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (/^\+33\(?0/.test(d)) d = '+33' + d.slice(4);
  if (/^0[1-9]\d{8}$/.test(d)) d = '+33' + d.slice(1);
  if (/^\+33[1-9]\d{8}$/.test(d)) return d.replace(/^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, '+33 $1 $2 $3 $4 $5');
  if (/^\+44\d{9,10}$/.test(d)) return d.replace(/^\+44(\d{4})(\d+)$/, '+44 $1 $2');
  return null;
}
function separerNom(txt) { // « Prénom NOM » ou « NOM Prénom » : les mots en capitales forment le nom
  const mots = txt.split(/\s+/);
  const maj = w => /\p{Lu}/u.test(w) && w === w.toUpperCase();
  return { nom: mots.filter(maj).join(' '), prenom: mots.filter(w => !maj(w)).join(' ') };
}
function extraireFiche(pg) {
  const W = pg.vp.width, mi = 0.45 * W;
  const lignes = pg.lignes.map(l => ({ g: l.segs.filter(s => s.x0 < mi), d: l.segs.filter(s => s.x0 >= mi) }));
  const f = { page: pg.n, eleve: null, naissance: null, classe: null, contacts: [], anomalies: [], intitules: [] };
  // colonne de gauche : l'élève en tête, sa date de naissance, sa classe
  const gauche = lignes.flatMap(l => l.g);
  const tete = gauche.find(s => s.x0 > 60 && /\p{L}/u.test(s.s) && !/^\d/.test(s.s));
  if (tete) f.eleve = { texte: tete.s, ...separerNom(tete.s.replace(CIVILITE, '')) };
  const dn = gauche.find(s => DATE.test(s.s) && /ans|n[ée]/i.test(s.s)) || gauche.find(s => DATE.test(s.s) && !/[ée]dit/i.test(s.s));
  if (dn) { const [, j, m, a] = dn.s.match(DATE); f.naissance = `${j.padStart(2, '0')}/${m.padStart(2, '0')}/${a}`; }
  for (const l of lignes) {
    const i = l.g.findIndex(s => /^classe\b/i.test(s.s));
    if (i >= 0) f.classe = l.g[i + 1] ? l.g[i + 1].s : l.g[i].s.replace(/^classe\s*:?\s*/i, '') || null;
  }
  // colonne de droite : un contact commence par « Civilité Prénom NOM (Rôle) »
  let cur = null, champ = null;
  const seuilValeur = mi + 0.12 * W;
  for (const l of lignes) {
    for (const s of l.d) {
      const role = s.s.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
      if (role && s.x0 < seuilValeur) {
        const civ = (role[1].match(CIVILITE) || [, ''])[1];
        cur = { texte: role[1], civilite: civ, ...separerNom(role[1].replace(CIVILITE, '')), role: role[2], mobile: [], domicile: [], pro: [], email: [], adresse: [] };
        f.contacts.push(cur); champ = null; continue;
      }
      if (/^contacts?\b/i.test(s.s) && s.x0 < seuilValeur) { champ = null; continue; }
      if (/^page\s+\d+\s+sur\s+\d+/i.test(s.s) || /^[ée]dit[ée]/i.test(s.s)) { champ = null; continue; }
      if (cur && s.x0 < seuilValeur) f.intitules.push(s.s.replace(/\s*:.*$/, '').trim());
      const et = s.x0 < seuilValeur && ETIQUETTES.find(([re]) => re.test(s.s));
      if (et) {
        champ = et[1];
        const reste = s.s.replace(et[0], '').replace(/^[^:]*:\s*/, '').trim();   // « Email : x@y » dans le même morceau
        if (reste && cur && (champ === 'email' || champ === 'adresse')) { cur[champ].push(reste); cur.memeMorceau = (cur.memeMorceau || 0) + 1; }
        continue;
      }
      if (cur && champ && s.x0 >= seuilValeur - 5) {
        if (['mobile', 'domicile', 'pro'].includes(champ)) {
          const n = enInternational(s.s);
          n ? cur[champ].push(n) : f.anomalies.push(`numéro illisible (${champ})`);
        } else cur[champ].push(s.s);
      }
    }
    if (!l.d.length) champ = champ === 'adresse' ? champ : champ; // l'adresse peut continuer sur plusieurs lignes
  }
  if (!f.eleve) f.anomalies.push('élève non trouvé');
  if (!f.naissance) f.anomalies.push('date de naissance non trouvée');
  if (!f.contacts.length) f.anomalies.push('aucun contact');
  for (const c of f.contacts) if (!c.mobile.length && !c.domicile.length && !c.pro.length) f.anomalies.push('contact sans téléphone');
  return f;
}
// lien proposé avec l'élève (comme pour les pièces : M. → père, Mme → mère ; le rôle écrit prime)
function lien(c) {
  const r = sansAccent(c.role);
  if (/beau|belle|grand|oncle|tante|frere|soeur/.test(r)) return 'autre contact';
  if (/\bmere\b/.test(r)) return 'mère';
  if (/\bpere\b/.test(r)) return 'père';
  if (/tuteur|tutrice/.test(r)) return 'tuteur';
  if (/responsable|legal/.test(r)) return /^m(me|lle|adame|ademoiselle)/i.test(c.civilite) ? 'mère (proposé)' : /^m/i.test(c.civilite) ? 'père (proposé)' : 'responsable';
  return 'autre contact';
}

function afficherFiches(fiches) {
  const zone = $('fiches'); zone.textContent = '';
  const el = (t, txt, cls) => { const e = document.createElement(t); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
  for (const f of fiches) {
    const carte = el('div', null, 'fiche');
    carte.append(el('div', `Page ${f.page} — ${f.eleve ? `${f.eleve.nom} ${f.eleve.prenom}` : 'élève ?'} · ${f.classe || 'classe ?'} · ${f.naissance || 'naissance ?'}`, 'fiche-titre'));
    for (const c of f.contacts) {
      const tels = [...c.mobile.map(n => `portable ${n}`), ...c.domicile.map(n => `domicile ${n}`), ...c.pro.map(n => `pro ${n}`)];
      carte.append(el('div', `${lien(c)} : ${c.civilite} ${c.nom} ${c.prenom} — ${tels.join(' · ') || 'aucun numéro'}`, 'fiche-ligne'));
    }
    if (f.anomalies.length) carte.append(el('div', '⚠ ' + f.anomalies.join(', '), 'alerte'));
    zone.append(carte);
  }
}

function bilanExtraction(fiches) {
  const L = ['', `— Test d'extraction (v${VERSION}) —`];
  const nb = fiches.length, cs = fiches.flatMap(f => f.contacts);
  L.push(`Fiches : ${nb} ; élève trouvé : ${fiches.filter(f => f.eleve).length} ; date de naissance : ${fiches.filter(f => f.naissance).length} ; classe : ${fiches.filter(f => f.classe).length}`);
  const parFiche = {}; for (const f of fiches) parFiche[f.contacts.length] = (parFiche[f.contacts.length] || 0) + 1;
  L.push(`Contacts par fiche : ${Object.entries(parFiche).map(([k, v]) => `${k} contact(s) : ${v} fiche(s)`).join(' ; ')}`);
  const roles = {}; for (const c of cs) { const k = masquer(c.role); roles[k] = (roles[k] || 0) + 1; }
  L.push(`Rôles écrits : ${Object.entries(roles).map(([k, v]) => `« ${k} » ×${v}`).join(', ') || '—'}`);
  const civ = {}; for (const c of cs) civ[c.civilite || '(aucune)'] = (civ[c.civilite || '(aucune)'] || 0) + 1;
  L.push(`Civilités : ${Object.entries(civ).map(([k, v]) => `${k} ×${v}`).join(', ')}`);
  const liens = {}; for (const c of cs) liens[lien(c)] = (liens[lien(c)] || 0) + 1;
  L.push(`Liens proposés : ${Object.entries(liens).map(([k, v]) => `${k} ×${v}`).join(', ')}`);
  L.push(`Numéros convertis au format international : ${cs.reduce((n, c) => n + c.mobile.length + c.domicile.length + c.pro.length, 0)} (portables ${cs.reduce((n, c) => n + c.mobile.length, 0)}, domicile ${cs.reduce((n, c) => n + c.domicile.length, 0)}, pro ${cs.reduce((n, c) => n + c.pro.length, 0)})`);
  L.push(`Contacts avec au moins un portable : ${cs.filter(c => c.mobile.length).length} sur ${cs.length} ; élèves sans aucun portable : ${fiches.filter(f => !f.contacts.some(c => c.mobile.length)).length}`);
  const formes = {}; for (const f of fiches) if (f.eleve) { const k = `${forme2(f.eleve.nom)} / ${forme2(f.eleve.prenom)}`; formes[k] = (formes[k] || 0) + 1; }
  L.push(`Noms d'élèves séparés (NOM / Prénom) : ${Object.entries(formes).map(([k, v]) => `« ${k} » ×${v}`).join(', ')}`);
  // intitulés de la colonne des contacts (les valeurs n'y figurent pas)
  const inti = {}; for (const f of fiches) for (const t of f.intitules) { const k = masquer(t); inti[k] = (inti[k] || 0) + 1; }
  L.push(`Intitulés dans les contacts : ${Object.entries(inti).sort((a, b) => b[1] - a[1]).map(([k, v]) => `« ${k} » ×${v}`).join(', ') || '—'}`);
  // courriels : combien, entiers ou coupés sur plusieurs lignes
  const COURRIEL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;
  const avecMail = cs.filter(c => c.email.length);
  const parContact = {}; for (const c of cs) parContact[c.email.length] = (parContact[c.email.length] || 0) + 1;
  const valeurs = cs.flatMap(c => c.email);
  const entiers = valeurs.filter(v => COURRIEL.test(v)).length;
  const recolles = avecMail.filter(c => !c.email.every(v => COURRIEL.test(v)) && COURRIEL.test(c.email.join(''))).length;
  const plusieurs = avecMail.filter(c => c.email.join(' ').match(/@/g)?.length > 1).length;
  L.push(`Courriels : ${avecMail.length} contact(s) sur ${cs.length} en ont ; lignes de valeur par contact : ${Object.entries(parContact).map(([k, v]) => `${k} : ${v}`).join(', ')} ; lignes qui sont un courriel entier : ${entiers} sur ${valeurs.length} ; coupés puis recollés : ${recolles} ; contacts avec plusieurs courriels : ${plusieurs}`);
  const autres = valeurs.filter(v => !COURRIEL.test(v)).map(v => v.replace(/[\p{L}\d]+/gu, 'x'));   // forme seule : « x.x-x@ », « x-x.x »
  if (autres.length) L.push(`Lignes de courriel qui ne sont pas un courriel entier (forme) : ${[...new Set(autres)].slice(0, 15).map(x => `« ${x} »`).join(', ')}`);
  // adresses : nombre de lignes et forme de chaque ligne, sans aucun nom ni numéro
  const avecAdr = cs.filter(c => c.adresse.length);
  const nbl = {}; for (const c of avecAdr) nbl[c.adresse.length] = (nbl[c.adresse.length] || 0) + 1;
  L.push(`Adresses : ${avecAdr.length} contact(s) sur ${cs.length} en ont ; lignes par adresse : ${Object.entries(nbl).map(([k, v]) => `${k} ligne(s) : ${v}`).join(', ') || '—'} ; intitulé et valeur dans le même morceau (courriel ou adresse) : ${cs.reduce((n, c) => n + (c.memeMorceau || 0), 0)}`);
  const formesAdr = {}; for (const c of avecAdr) { const k = c.adresse.map(masquer).join('  ⏎  '); formesAdr[k] = (formesAdr[k] || 0) + 1; }
  L.push('Formes des adresses (⏎ = ligne suivante) :');
  for (const [k, v] of Object.entries(formesAdr).sort((a, b) => b[1] - a[1]).slice(0, 25)) L.push(`  ×${v}  ${k}`);
  const memes = fiches.filter(f => { const a = f.contacts.filter(c => c.adresse.length).map(c => c.adresse.join(' ').toLowerCase().replace(/\s+/g, ' ')); return a.length > 1 && new Set(a).size < a.length; }).length;
  const diff = fiches.filter(f => { const a = f.contacts.filter(c => c.adresse.length).map(c => c.adresse.join(' ').toLowerCase().replace(/\s+/g, ' ')); return a.length > 1 && new Set(a).size === a.length; }).length;
  L.push(`Fiches où deux responsables ont la même adresse : ${memes} ; des adresses différentes : ${diff}`);
  const an = fiches.filter(f => f.anomalies.length);
  L.push(`Anomalies : ${an.length ? an.map(f => `p.${f.page} : ${f.anomalies.join(', ')}`).join(' ; ') : 'aucune'}`);
  return L.join('\n');
}
const forme2 = s => s ? s.split(/\s+/).map(w => w.split('-').map(formeMot).join('-')).join(' ') : '(vide)';

function afficherTexte({ pages }) {
  const zone = $('resultat'); zone.textContent = '';
  for (const pg of pages.slice(0, 5)) {
    const t = document.createElement('div'); t.className = 'page-titre'; t.textContent = `Page ${pg.n}`;
    const pre = document.createElement('pre');
    pre.textContent = pg.lignes.map(l => l.segs.map(s => s.s).join('   |   ')).join('\n') || '(aucun texte lisible)';
    zone.append(t, pre);
  }
  if (pages.length > 5) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = `… et ${pages.length - 5} autre(s) page(s).`; zone.append(p); }
}

function bilan({ doc, meta, pages, duree }) {
  const L = [], r = Math.round;
  const outil = s => (s || '').replace(/[^\p{L}\d .,()/_-]/gu, '').slice(0, 60) || '—';
  const ua = navigator.userAgent;
  L.push(`Diagnostic fiches ENT v${VERSION} — ${new Date().toLocaleDateString('fr-FR')}`);
  L.push(`Navigateur : ${/Firefox/.test(ua) ? 'Firefox' : /Edg\//.test(ua) ? 'Edge' : /Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'autre'}${/Mobi|Android|iPhone|iPad/.test(ua) ? ' (mobile)' : ''}`);
  L.push(`PDF : ${doc.numPages} page(s), ${r(pages[0].vp.width)} × ${r(pages[0].vp.height)} pt ; créé par : ${outil(meta.Creator)} ; producteur : ${outil(meta.Producer)}`);
  // comptages sur tout le document (sans rien montrer)
  const cpt = { portable: 0, fixe: 0, uk: 0, autre: 0, courriel: 0, lignesVides: 0 };
  const parPage = [];
  for (const pg of pages) {
    let tp = 0;
    for (const l of pg.lignes) for (const s of l.segs) {
      const m = masquer(s.s);
      const p = (m.match(/⟨tél-portable⟩/g) || []).length, f = (m.match(/⟨tél-fixe⟩/g) || []).length;
      cpt.portable += p; cpt.fixe += f; tp += p + f;
      cpt.uk += (m.match(/⟨tél-UK⟩/g) || []).length; cpt.autre += (m.match(/⟨tél-(08|autre)⟩/g) || []).length;
      cpt.courriel += (m.match(/⟨courriel⟩/g) || []).length;
    }
    parPage.push(tp);
    if (!pg.lignes.length) cpt.lignesVides++;
  }
  L.push(`Numéros trouvés : ${cpt.portable} portable(s), ${cpt.fixe} fixe(s), ${cpt.uk} britannique(s), ${cpt.autre} autre(s) ; courriels : ${cpt.courriel}`);
  L.push(`Numéros par page : ${[...new Set(parPage)].sort((a, b) => a - b).join(', ')}${cpt.lignesVides ? ` ; pages sans texte : ${cpt.lignesVides} (scan ?)` : ''}`);
  // mots-repères : combien de fois par page (pour compter les fiches)
  const reperes = ['eleve', 'responsable', 'representant', 'mere', 'pere', 'tuteur', 'telephone', 'portable', 'adresse', 'classe'];
  const occ = reperes.map(k => [k, pages.map(pg => pg.lignes.reduce((n, l) => n + l.segs.reduce((m, s) => m + sansAccent(s.s).split(/[^a-z]+/).filter(w => w === k || w === k + 's').length, 0), 0))]);
  L.push(`Mots-repères par page (min–max) : ${occ.filter(([, v]) => v.some(x => x)).map(([k, v]) => `${k} ${Math.min(...v)}–${Math.max(...v)}`).join(', ') || 'aucun'}`);
  L.push(`Durée : ${(duree / 1000).toFixed(1)} s`);
  // structure masquée des deux premières pages
  for (const pg of pages.slice(0, 1)) {
    L.push('', `— Page ${pg.n} (texte masqué ; x = position depuis la gauche, en pt) —`);
    for (const l of pg.lignes.slice(0, 90)) L.push(l.segs.map(s => `[x${r(s.x0)}] ${masquer(s.s)}`).join('  '));
    if (pg.lignes.length > 90) L.push(`… ${pg.lignes.length - 90} ligne(s) de plus`);
  }
  return L.join('\n');
}

$('fichier').addEventListener('change', async e => {
  const f = e.target.files[0];
  if (!f) return;
  $('bilan-zone').hidden = $('resultat-zone').hidden = true;
  $('copie').textContent = '';
  $('etat').textContent = 'Lecture en cours…';
  try {
    const res = await analyser(f);
    afficherTexte(res);
    const fiches = res.pages.filter(pg => pg.lignes.length).map(extraireFiche);
    afficherFiches(fiches);
    $('bilan').textContent = bilan(res) + '\n' + bilanExtraction(fiches);
    $('bilan-zone').hidden = $('resultat-zone').hidden = false;
    $('etat').textContent = 'Lecture terminée.';
  } catch (err) {
    $('etat').textContent = 'Lecture impossible : ' + (err && err.message ? err.message.slice(0, 200) : err);
  }
  e.target.value = '';
});
$('copier').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('bilan').textContent); $('copie').textContent = 'Bilan copié.'; }
  catch { const s = getSelection(), r = document.createRange(); r.selectNodeContents($('bilan')); s.removeAllRanges(); s.addRange(r); $('copie').textContent = 'Sélectionné : copiez avec Ctrl+C.'; }
});
