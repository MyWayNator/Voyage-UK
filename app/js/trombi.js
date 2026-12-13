// Trombinoscopes PDF (Pronote) : chaque photo et le nom écrit à côté, comme le diagnostic outils/trombinoscope
// validé le 13/12/2026 (PDF natif, 30 photos par page, « NOM Prénom » sous la photo). Le PDF est lu sur l'appareil,
// ni envoyé ni conservé ; seules des vignettes (160 × 200 px au plus) sont gardées, chiffrées.
// Ce module reconnaît aussi la sorte d'un PDF déposé dans l'onglet Imports (trombinoscope ou fiches de l'ENT).
const LIB = new URL('../lib/moteur/', import.meta.url).href;
let pdfjs = null;
async function moteur() {
  if (!pdfjs) { pdfjs = await import(LIB + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = LIB + 'pdf.worker.min.mjs'; }
  return pdfjs;
}
const ouvrir = async fichier => (await moteur()).getDocument({ data: new Uint8Array(await fichier.arrayBuffer()), isEvalSupported: false }).promise;

const mul = (m1, m2) => [
  m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
  m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
  m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5]];
const appliquer = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
function boite(m) {
  const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => appliquer(m, x, y));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
const chevauche = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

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
      case OPS.paintImageXObject: case OPS.paintInlineImageXObject: images.push(boite(ctm)); break;
    }
  }
  const aire = vp.width * vp.height;
  return images.filter(i => i.w >= 25 && i.h >= 25 && i.w * i.h <= 0.4 * aire && i.h / i.w > 0.5 && i.h / i.w < 2.5);
}
async function segmentsDeLaPage(page, vp) {
  const tc = await page.getTextContent();
  const morceaux = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const t = mul(vp.transform, it.transform);
    morceaux.push({ s: it.str, x0: t[4], x1: t[4] + (it.width || 0) * vp.scale, y: t[5], h: Math.hypot(t[2], t[3]) || it.height || 8 });
  }
  morceaux.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const lignes = [];
  for (const m of morceaux) {
    const l = lignes.find(l => Math.abs(l.y - m.y) < 0.4 * Math.max(l.h, m.h));
    l ? l.m.push(m) : lignes.push({ y: m.y, h: m.h, m: [m] });
  }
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
function candidats(photo, segs) {
  const out = [], marge = 0.3 * photo.w;
  for (const s of segs) {
    const ok = chevauche(photo.x0 - marge, photo.x1 + marge, s.x0, s.x1) > 0.5 * Math.min(s.x1 - s.x0, photo.w + 2 * marge);
    if (ok && s.y0 >= photo.y1 - 0.5 * s.h && s.y0 - photo.y1 < 0.6 * photo.h) out.push({ s, pos: 'dessous', d: s.y0 - photo.y1 });
    if (ok && s.y1 <= photo.y0 + 0.5 * s.h && photo.y0 - s.y1 < 0.6 * photo.h) out.push({ s, pos: 'dessus', d: photo.y0 - s.y1 });
    if (chevauche(photo.y0, photo.y1, s.y0, s.y1) > 0.5 * s.h && s.x0 >= photo.x1 - 2 && s.x0 - photo.x1 < 1.2 * photo.w) out.push({ s, pos: 'droite', d: s.x0 - photo.x1 });
  }
  return out;
}
function rattacher(photos, segs, pos) {
  const pris = new Set(), paires = [];
  for (const p of photos) for (const c of candidats(p, segs)) if (!pos || c.pos === pos) paires.push({ p, ...c });
  paires.sort((a, b) => a.d - b.d);
  for (const x of paires) {
    if (x.p.texte || pris.has(x.s)) continue;
    pris.add(x.s);
    const lignes = [x.s];
    const ecart = s => x.pos === 'dessus' ? x.s.y0 - s.y1 : s.y0 - x.s.y1;
    const suite = segs.filter(s => !pris.has(s) && chevauche(x.s.x0 - x.s.h, x.s.x1 + x.s.h, s.x0, s.x1) > 0 && ecart(s) >= -0.3 * s.h && ecart(s) < 0.9 * x.s.h)
      .sort((a, b) => Math.abs(a.y0 - x.s.y0) - Math.abs(b.y0 - x.s.y0))[0];
    if (suite) { pris.add(suite); x.pos === 'dessus' ? lignes.unshift(suite) : lignes.push(suite); }
    x.p.texte = lignes.map(l => l.s).join(' ');
  }
  return pris;
}
function separerNom(txt) { // « NOM Prénom » : les mots en capitales forment le nom
  const mots = txt.split(/\s+/).filter(Boolean);
  const maj = w => /\p{Lu}/u.test(w) && w === w.toUpperCase();
  let nom = mots.filter(maj).join(' '), prenom = mots.filter(w => !maj(w)).join(' ');
  if (!prenom && mots.length > 1) { nom = mots.slice(0, -1).join(' '); prenom = mots[mots.length - 1]; }
  return { nom, prenom };
}
function vignette(rendu, echelle, p) {
  const sx = Math.max(0, p.x0 * echelle), sy = Math.max(0, p.y0 * echelle);
  const sw = Math.min(rendu.width - sx, p.w * echelle), sh = Math.min(rendu.height - sy, p.h * echelle);
  const r = Math.min(1, 200 / sh, 160 / sw);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * r)); c.height = Math.max(1, Math.round(sh * r));
  c.getContext('2d').drawImage(rendu, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const webp = c.toDataURL('image/webp', 0.75);
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', 0.8);
}

/** Sorte d'un PDF déposé : 'ent' (fiches de l'ENT), 'trombi' (trombinoscope) ou 'inconnu'. */
export async function reconnaitre(fichier) {
  const doc = await ouvrir(fichier);
  try {
    const page = await doc.getPage(1), vp = page.getViewport({ scale: 1 });
    const texte = (await page.getTextContent()).items.map(i => i.str).join(' ');
    if (/contacts?\s+l[ée]gaux/i.test(texte) || /responsable\s+l[ée]gal/i.test(texte)) return 'ent';
    const photos = await imagesDeLaPage(page, vp);
    return photos.length >= 3 && texte.trim() ? 'trombi' : 'inconnu';
  } finally { await doc.destroy(); }
}

/** Lit un trombinoscope : [{ nom, prenom, texte, vignette, page }] et le nombre de photos sans nom. */
export async function lire(fichier, etat = () => {}) {
  const doc = await ouvrir(fichier);
  const out = [];
  let sansNom = 0;
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      etat(`${fichier.name} : page ${n} sur ${doc.numPages}…`);
      const page = await doc.getPage(n), vp = page.getViewport({ scale: 1 });
      const [photos, segs] = await Promise.all([imagesDeLaPage(page, vp), segmentsDeLaPage(page, vp)]);
      if (!photos.length) continue;
      const votes = {};
      for (const p of photos) { const c = candidats(p, segs).sort((a, b) => a.d - b.d)[0]; if (c) votes[c.pos] = (votes[c.pos] || 0) + 1; }
      const pos = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      const pris = rattacher(photos, segs, pos);
      rattacher(photos.filter(p => !p.texte), segs.filter(s => !pris.has(s)), null);
      const echelle = 2.5, vpr = page.getViewport({ scale: echelle });
      const rendu = document.createElement('canvas');
      rendu.width = Math.ceil(vpr.width); rendu.height = Math.ceil(vpr.height);
      await page.render({ canvasContext: rendu.getContext('2d'), viewport: vpr }).promise;
      for (const p of photos.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)) {
        if (!p.texte) { sansNom++; continue; }
        out.push({ ...separerNom(p.texte), texte: p.texte, vignette: vignette(rendu, echelle, p), page: n, fichier: fichier.name });
      }
      rendu.width = rendu.height = 0;
    }
  } finally { await doc.destroy(); }
  return { photos: out, sansNom };
}
