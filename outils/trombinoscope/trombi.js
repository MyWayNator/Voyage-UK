// Diagnostic du trombinoscope : retrouve dans un PDF chaque photo et le nom écrit à côté,
// comme le fera l'appli Embarquement. Tout reste dans le navigateur ; le bilan est anonymisé.
const LIB = new URL('../../app/lib/moteur/', import.meta.url).href;
const VERSION = 1;
let pdfjs = null;

const $ = id => document.getElementById(id);
const h = (tag, attrs = {}, ...enfants) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k === 'class' ? (e.className = v) : e.setAttribute(k, v);
  for (const x of enfants) if (x != null) e.append(x);
  return e;
};

// ---------- géométrie ----------
const mul = (m1, m2) => [ // même convention que pdfjs.Util.transform
  m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
  m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
  m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5]];
const appliquer = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
function boite(m) { // carré unité de l'image → rectangle à l'écran
  const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => appliquer(m, x, y));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
const chevauche = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

// ---------- images de la page (positions) ----------
async function imagesDeLaPage(page, vp) {
  const { OPS } = pdfjs;
  const ops = await page.getOperatorList();
  let ctm = vp.transform.slice();
  const pile = [], images = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i], a = ops.argsArray[i];
    switch (fn) {
      case OPS.save: case OPS.beginGroup: pile.push(ctm); break;
      case OPS.restore: case OPS.endGroup: ctm = pile.pop() || ctm; break;
      case OPS.transform: ctm = mul(ctm, a); break;
      case OPS.paintFormXObjectBegin: pile.push(ctm); if (Array.isArray(a[0]) && a[0].length === 6) ctm = mul(ctm, a[0]); break;
      case OPS.paintFormXObjectEnd: ctm = pile.pop() || ctm; break;
      case OPS.paintImageXObject: case OPS.paintInlineImageXObject: case OPS.paintImageMaskXObject: {
        const b = boite(ctm);
        const px = fn === OPS.paintImageXObject ? [a[1], a[2]] : a[0] && a[0].width ? [a[0].width, a[0].height] : [0, 0];
        images.push({ ...b, px, masque: fn === OPS.paintImageMaskXObject });
        break;
      }
    }
  }
  return images;
}

// ---------- textes de la page, regroupés en segments ----------
async function segmentsDeLaPage(page, vp) {
  const tc = await page.getTextContent();
  const morceaux = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const t = mul(vp.transform, it.transform);
    const haut = Math.hypot(t[2], t[3]) || it.height || 8;
    const larg = (it.width || 0) * vp.scale;
    morceaux.push({ s: it.str, x0: t[4], x1: t[4] + larg, y: t[5], h: haut });
  }
  morceaux.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  // lignes : même ligne de base (à 40 % de la hauteur près)
  const lignes = [];
  for (const m of morceaux) {
    const l = lignes.find(l => Math.abs(l.y - m.y) < 0.4 * Math.max(l.h, m.h));
    l ? l.m.push(m) : lignes.push({ y: m.y, h: m.h, m: [m] });
  }
  // segments : morceaux d'une même ligne séparés de moins de 1,5 hauteur
  const segs = [];
  for (const l of lignes) {
    l.m.sort((a, b) => a.x0 - b.x0);
    let cur = null;
    for (const m of l.m) {
      if (cur && m.x0 - cur.x1 < 1.5 * l.h) {
        const colle = m.x0 - cur.x1 < 0.15 * l.h && !/\s$/.test(cur.s) && !/^\s/.test(m.s);
        cur.s += (colle ? '' : ' ') + m.s; cur.x1 = Math.max(cur.x1, m.x1);
      } else { cur = { s: m.s, x0: m.x0, x1: m.x1, y1: l.y, y0: l.y - l.h, h: l.h }; segs.push(cur); }
    }
  }
  for (const s of segs) s.s = s.s.replace(/\s+/g, ' ').trim();
  return segs;
}

// ---------- rattachement photo ↔ nom ----------
function candidats(photo, segs) {
  const out = [];
  const marge = 0.3 * photo.w;
  for (const s of segs) {
    const ch = chevauche(photo.x0 - marge, photo.x1 + marge, s.x0, s.x1);
    const largeurOk = ch > 0.5 * Math.min(s.x1 - s.x0, photo.w + 2 * marge);
    if (largeurOk && s.y0 >= photo.y1 - 0.5 * s.h && s.y0 - photo.y1 < 0.6 * photo.h) out.push({ s, pos: 'dessous', d: s.y0 - photo.y1 });
    if (largeurOk && s.y1 <= photo.y0 + 0.5 * s.h && photo.y0 - s.y1 < 0.6 * photo.h) out.push({ s, pos: 'dessus', d: photo.y0 - s.y1 });
    const chv = chevauche(photo.y0, photo.y1, s.y0, s.y1);
    if (chv > 0.5 * s.h && s.x0 >= photo.x1 - 2 && s.x0 - photo.x1 < 1.2 * photo.w) out.push({ s, pos: 'à droite', d: s.x0 - photo.x1 });
  }
  return out;
}
function rattacher(photos, segs, posImposee) {
  const pris = new Set();
  const paires = [];
  for (const p of photos) for (const c of candidats(p, segs)) if (!posImposee || c.pos === posImposee) paires.push({ p, ...c });
  paires.sort((a, b) => a.d - b.d);
  for (const x of paires) {
    if (x.p.nom || pris.has(x.s)) continue;
    pris.add(x.s);
    const lignes = [x.s];
    // seconde ligne collée à la première (NOM puis Prénom), du même côté
    const suite = segs.filter(s => !pris.has(s) && chevauche(x.s.x0 - x.s.h, x.s.x1 + x.s.h, s.x0, s.x1) > 0 &&
      (x.pos === 'dessus' ? x.s.y0 - s.y1 : s.y0 - x.s.y1) >= -0.3 * s.h &&
      (x.pos === 'dessus' ? x.s.y0 - s.y1 : s.y0 - x.s.y1) < 0.9 * x.s.h)
      .sort((a, b) => Math.abs(a.y0 - x.s.y0) - Math.abs(b.y0 - x.s.y0))[0];
    if (suite) { pris.add(suite); x.pos === 'dessus' ? lignes.unshift(suite) : lignes.push(suite); }
    x.p.nom = lignes.map(l => l.s).join(' ');
    x.p.lignes = lignes.length; x.p.pos = x.pos; x.p.ecart = x.d;
  }
  return pris;
}

// ---------- anonymisation de la forme d'un nom ----------
const LETTRE = /\p{L}/u;
function forme(nom) {
  return nom.split(/(\s+|-)/).map(m => {
    if (/^\s+$/.test(m)) return ' ';
    if (m === '-') return '-';
    if (!LETTRE.test(m)) return /\d/.test(m) ? '9' : m.replace(/[^.'’()]/g, '?');
    const lettres = [...m].filter(c => LETTRE.test(c));
    if (lettres.every(c => c === c.toUpperCase() && c !== c.toLowerCase())) return lettres.length <= 1 ? 'I' : 'NOM';
    if (lettres[0] === lettres[0].toUpperCase() && lettres.slice(1).every(c => c === c.toLowerCase())) return lettres.length <= 1 ? 'I' : 'Prénom';
    if (lettres.every(c => c === c.toLowerCase())) return 'min';
    return 'MiXte';
  }).join('').replace(/\s+/g, ' ');
}
const illisible = s => /[�-]/.test(s);
const accentue = s => /[À-ÖØ-öø-ÿŒœ]/.test(s);

// ---------- vignette ----------
async function vignette(rendu, echelle, p) {
  const sx = Math.max(0, p.x0 * echelle), sy = Math.max(0, p.y0 * echelle);
  const sw = Math.min(rendu.width - sx, p.w * echelle), sh = Math.min(rendu.height - sy, p.h * echelle);
  const r = Math.min(1, 200 / sh, 160 / sw);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * r)); c.height = Math.max(1, Math.round(sh * r));
  c.getContext('2d').drawImage(rendu, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/webp', 0.75));
  return { url: URL.createObjectURL(blob), taille: blob ? blob.size : 0, w: c.width, h: c.height };
}

// ---------- analyse ----------
async function analyser(fichier) {
  const t0 = performance.now();
  if (!pdfjs) { pdfjs = await import(LIB + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = LIB + 'pdf.worker.min.mjs'; }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()), isEvalSupported: false }).promise;
  let meta = {};
  try { meta = (await doc.getMetadata()).info || {}; } catch { /* sans métadonnées */ }
  const pages = [];
  const zone = $('resultat'); zone.textContent = '';
  for (let n = 1; n <= doc.numPages; n++) {
    $('etat').textContent = `Lecture de la page ${n} sur ${doc.numPages}…`;
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const aire = vp.width * vp.height;
    const [images, segs] = await Promise.all([imagesDeLaPage(page, vp), segmentsDeLaPage(page, vp)]);
    const grandes = images.filter(i => i.w * i.h > 0.5 * aire);
    const photos = images.filter(i => !i.masque && i.w >= 25 && i.h >= 25 && i.w * i.h <= 0.4 * aire && i.h / i.w > 0.5 && i.h / i.w < 2.5);
    const autres = images.length - photos.length - grandes.length;
    pages.push({ n, vp, images, segs, photos, grandes, autres, page });
  }
  // position dominante du nom (dessous, dessus ou à droite), puis rattachement avec cette position
  const votes = {};
  for (const pg of pages) for (const p of pg.photos) {
    const c = candidats(p, pg.segs).sort((a, b) => a.d - b.d)[0];
    if (c) votes[c.pos] = (votes[c.pos] || 0) + 1;
  }
  const dominante = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  for (const pg of pages) {
    for (const p of pg.photos) delete p.nom;
    const pris = rattacher(pg.photos, pg.segs, dominante);
    rattacher(pg.photos.filter(p => !p.nom), pg.segs.filter(s => !pris.has(s)), null); // autres positions en secours
    pg.libres = pg.segs.filter(s => !pg.photos.some(p => p.nom && p.nom.includes(s.s)));
  }
  // vignettes (rendu de la page puis découpe), affichées pour la personne seulement
  const tailles = [];
  for (const pg of pages) {
    $('etat').textContent = `Découpe des photos, page ${pg.n} sur ${pages.length}…`;
    if (!pg.photos.length && !pg.grandes.length) continue;
    const echelle = 2.5;
    const vpr = pg.page.getViewport({ scale: echelle });
    const rendu = document.createElement('canvas');
    rendu.width = Math.ceil(vpr.width); rendu.height = Math.ceil(vpr.height);
    await pg.page.render({ canvasContext: rendu.getContext('2d'), viewport: vpr }).promise;
    zone.append(h('div', { class: 'page-titre' }, `Page ${pg.n} : ${pg.photos.length} photo(s)` + (pg.grandes.length ? ' — page scannée (une seule image)' : '')));
    const grille = h('div', { class: 'grille' });
    const ordre = pg.photos.slice().sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
    for (const p of ordre) {
      const v = await vignette(rendu, echelle, p);
      tailles.push(v.taille);
      grille.append(h('div', { class: 'carte' + (p.nom ? '' : ' sans') }, h('img', { src: v.url, alt: '' }), h('div', { class: 'nom' }, p.nom || 'nom non trouvé')));
    }
    zone.append(grille);
    rendu.width = rendu.height = 0;
  }
  return { doc, meta, pages, dominante, tailles, duree: performance.now() - t0 };
}

// ---------- bilan anonymisé ----------
function bilan({ doc, meta, pages, dominante, tailles, duree }) {
  const L = [];
  const r = x => Math.round(x);
  const outil = s => (s || '').replace(/[^\p{L}\d .,()/_-]/gu, '').slice(0, 60) || '—';
  L.push(`Diagnostic trombinoscope v${VERSION} — ${new Date().toLocaleDateString('fr-FR')}`);
  L.push(`Navigateur : ${/Firefox/.test(navigator.userAgent) ? 'Firefox' : /Edg\//.test(navigator.userAgent) ? 'Edge' : /Chrome/.test(navigator.userAgent) ? 'Chrome' : /Safari/.test(navigator.userAgent) ? 'Safari' : 'autre'}${/Mobi|Android|iPhone|iPad/.test(navigator.userAgent) ? ' (mobile)' : ''}`);
  L.push(`PDF : ${doc.numPages} page(s), ${r(pages[0].vp.width)} × ${r(pages[0].vp.height)} pt ; créé par : ${outil(meta.Creator)} ; producteur : ${outil(meta.Producer)}`);
  L.push('');
  const tout = pages.flatMap(p => p.photos);
  for (const pg of pages) {
    const ph = pg.photos;
    const tailles = [...new Set(ph.map(p => `${r(p.w)}×${r(p.h)}`))].slice(0, 3).join(', ');
    const px = [...new Set(ph.map(p => `${p.px[0]}×${p.px[1]}`))].slice(0, 2).join(', ');
    const avecNom = ph.filter(p => p.nom).length;
    const pos = {}; for (const p of ph) if (p.nom) pos[`${p.pos}, ${p.lignes} ligne(s)`] = (pos[`${p.pos}, ${p.lignes} ligne(s)`] || 0) + 1;
    const cols = new Set(ph.map(p => r(p.x0 / 5))).size, rangs = new Set(ph.map(p => r(p.y0 / 5))).size;
    L.push(`Page ${pg.n} : ${ph.length} photo(s)` + (ph.length ? ` en ${rangs} rang(s) × ${cols} colonne(s), ${tailles} pt, ${px || '?'} px` : '') +
      ` ; avec nom : ${avecNom}/${ph.length}` + (Object.keys(pos).length ? ` (${Object.entries(pos).map(([k, v]) => `${k} : ${v}`).join(' ; ')})` : '') +
      ` ; autres images : ${pg.autres}` + (pg.grandes.length ? ` ; IMAGE PLEINE PAGE (${pg.grandes.length}) : page scannée probable` : '') +
      ` ; textes : ${pg.segs.length}, non rattachés : ${pg.libres.length}`);
    const libres = pg.libres.slice(0, 4).map(s => `« ${forme(s.s)} »`);
    if (libres.length) L.push(`   textes non rattachés (forme) : ${libres.join(', ')}${pg.libres.length > 4 ? '…' : ''}`);
  }
  L.push('');
  const noms = tout.filter(p => p.nom).map(p => p.nom);
  const formes = {}; for (const n of noms) { const f = forme(n); formes[f] = (formes[f] || 0) + 1; }
  L.push(`Synthèse : ${tout.length} photo(s), ${noms.length} avec nom, ${tout.length - noms.length} sans nom ; position dominante du nom : ${dominante || '—'}`);
  const ecarts = tout.filter(p => p.nom).map(p => p.ecart);
  if (ecarts.length) L.push(`Écart photo–nom : ${r(Math.min(...ecarts))} à ${r(Math.max(...ecarts))} pt`);
  L.push(`Formes des noms : ${Object.entries(formes).sort((a, b) => b[1] - a[1]).map(([f, k]) => `« ${f} » ×${k}`).join(', ') || '—'}`);
  L.push(`Accents lus : ${noms.filter(accentue).length} nom(s) ; caractères illisibles : ${noms.filter(illisible).length} nom(s)`);
  const pagesScan = pages.filter(p => p.grandes.length).length;
  const sansTexte = pages.filter(p => !p.segs.length).length;
  if (pagesScan) L.push(`Pages scannées probables : ${pagesScan} (découpe de la grille nécessaire)`);
  if (sansTexte) L.push(`Pages sans texte lisible : ${sansTexte}`);
  if (tailles.length) L.push(`Vignettes : ${tailles.length}, ${(tailles.reduce((a, b) => a + b, 0) / tailles.length / 1024).toFixed(1)} Ko en moyenne (WebP, 160 × 200 px au plus)`);
  L.push(`Durée : ${(duree / 1000).toFixed(1)} s`);
  let verdict;
  if (tout.length && noms.length === tout.length && !pagesScan) verdict = 'VERDICT : extraction directe possible (photo et nom pour chaque élève).';
  else if (tout.length && noms.length >= 0.8 * tout.length) verdict = 'VERDICT : extraction directe possible, quelques noms à rattacher à la main.';
  else if (pagesScan) verdict = 'VERDICT : trombinoscope scanné, découpe et lecture du texte nécessaires.';
  else verdict = 'VERDICT : mise en page non reconnue, à étudier.';
  L.push(verdict);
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
