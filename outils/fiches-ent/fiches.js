// Diagnostic des fiches élèves de l'ENT (PDF) : lit le texte sur l'appareil et produit un bilan
// où seuls les intitulés restent en clair ; noms, adresses, numéros et courriels sont masqués.
const LIB = new URL('../../app/lib/moteur/', import.meta.url).href;
const VERSION = 1;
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
const INTITULES = new Set(`eleve eleves classe ne nee le la les l d de du des et a au aux en pour par sur avec sans ou
nom noms prenom prenoms usage naissance date lieu sexe civilite m mme mlle monsieur madame
responsable responsables legal legaux legale legales representant representants parent parents mere pere tuteur tutrice autre autres
lien parente autorite parentale garde alternee personne personnes contacter contact contacts urgence cas prevenir accident
adresse adresses domicile code postal ville commune pays residence
telephone telephones tel tel. portable portables mobile fixe professionnel professionnelle travail bureau personnel
courriel courriels mail mails e-mail email emails messagerie sms accepte accepter refuse communication communications
oui non fiche fiches renseignement renseignements information informations scolarite etablissement college annee scolaire
regime demi pensionnaire externe interne option options langue langues vivante anglais espagnol allemand italien latin
profession situation familiale famille foyer financier financiere payeur frere freres soeur soeurs fratrie
identifiant identite numero numeros page sur edite edition imprime le liste`.split(/\s+/));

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
  for (const pg of pages.slice(0, 2)) {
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
    $('bilan').textContent = bilan(res);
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
