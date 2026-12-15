// Lecture des pièces : MRZ (fastmrz), texte imprimé (PP-OCR), rapprochement.
// Les moteurs sont chargés au premier document puis restent en cache du navigateur.
// Les images ne quittent jamais l'appareil et ne sont pas conservées.
/* global FastMRZ, PPOCR, Rapprochement, ort */
import { texteDocument } from './regles.js';
import * as Documents from './documents.js';

// moteurs et modèles de lecture (OpenCV, ONNX Runtime, fastmrz, PP-OCR, pdf.js) : app/lib/moteur, avec leurs licences
const LIB2 = new URL('../lib/moteur/', import.meta.url).href;
const LIB3 = LIB2;
let moteur = null, pdfjs = null;
/**
 * Pause très courte (rendue au navigateur) si le calcul tourne depuis plus de 40 ms : sans elle, la lecture de
 * plusieurs photos bloque la page d'un seul tenant et Chrome affiche « la page ne répond pas ».
 */
let dernierePause = 0;
export async function souffle(force = false) {
  if (!force && performance.now() - dernierePause < 40) return;
  await new Promise(ok => setTimeout(ok, 0));
  dernierePause = performance.now();
}

function chargerScript(url) {
  return new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = url; s.async = true; s.onload = ok; s.onerror = () => ko(new Error('chargement impossible : ' + url));
    document.head.appendChild(s);
  });
}

export async function preparerMoteur(etat = () => {}) {
  if (moteur) return moteur;
  etat('Chargement du moteur d\'image (~10 Mo, une seule fois)…');
  await chargerScript(LIB2 + 'opencv.js');
  // cv est « thenable » : on le renvoie emballé pour que la promesse ne l'adopte pas.
  const { cv } = await new Promise(ok => {
    const pret = () => { try { new window.cv.Mat().delete(); return true; } catch (e) { return false; } };
    if (pret()) return ok({ cv: window.cv });
    const t = setInterval(() => { if (pret()) { clearInterval(t); ok({ cv: window.cv }); } }, 100);
  });
  etat('Chargement du moteur de calcul (~11 Mo)…');
  await chargerScript(LIB2 + 'ort.wasm.min.js');
  ort.env.wasm.wasmPaths = LIB2;
  ort.env.wasm.numThreads = 1;
  const session = async url => ort.InferenceSession.create(new Uint8Array(await (await fetch(url)).arrayBuffer()), { executionProviders: ['wasm'] });
  etat('Chargement des modèles de lecture (~9 Mo)…');
  // un modèle après l'autre, avec une pause entre deux : l'écran reste vivant
  const sMrz = await session(LIB2 + 'mrz_rec.onnx'); await souffle(true);
  etat('Chargement des modèles de lecture (~9 Mo) : 2/3…');
  const sDet = await session(LIB3 + 'ppocr_det.onnx'); await souffle(true);
  etat('Chargement des modèles de lecture (~9 Mo) : 3/3…');
  const sRec = await session(LIB3 + 'ppocr_rec.onnx'); await souffle(true);
  const dico = await fetch(LIB3 + 'ppocr_dict.txt').then(r => r.text());
  moteur = { cv, mrz: new FastMRZ.FastMRZ(cv, ort, sMrz), ocr: new PPOCR(cv, ort, sDet, sRec, dico) };
  moteur.mrz.pause = souffle; moteur.ocr.pause = souffle;
  return moteur;
}

// ---------- images ----------
function versCanvas(img, maxCote = 2400) {
  const w = img.width || img.videoWidth, h = img.height || img.videoHeight;
  const k = Math.min(1, maxCote / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
async function image(f) {
  try { return await createImageBitmap(f, { imageOrientation: 'from-image' }); }
  catch { return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('image illisible : ' + f.name)); i.src = URL.createObjectURL(f); }); }
}
async function pagesPdf(fichier, etat) {
  if (!pdfjs) { pdfjs = await import(LIB3 + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = LIB3 + 'pdf.worker.min.mjs'; }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise;
  const out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    etat(`PDF « ${fichier.name} » : page ${i} sur ${doc.numPages}…`);
    const page = await doc.getPage(i);
    const v0 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 2400 / Math.max(v0.width, v0.height) });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp }).promise;
    out.push({ canvas: c, source: 'PDF', libelle: `${fichier.name}, page ${i}` });
  }
  return out;
}
/** Fichiers (photos, PDF) → unités à analyser (une par photo ou par page). */
export async function unitesDepuis(fichiers, source, etat = () => {}) {
  const out = [];
  for (const f of fichiers) {
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) out.push(...await pagesPdf(f, etat));
    else out.push({ canvas: versCanvas(await image(f)), source, libelle: source === 'appareil photo' ? 'photo' : f.name });
  }
  return out;
}

// ---------- analyse ----------
function quartsPourRedresser(r) {
  const q = r.quads[0];
  const [a, b] = r.retourne ? [q[2], q[3]] : [q[0], q[1]];
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
  return ((4 - Math.round(angle / 90)) % 4 + 4) % 4;
}
function tourner(canvas, quarts) {
  if (!quarts) return canvas;
  const c = document.createElement('canvas');
  const impair = quarts % 2 === 1;
  c.width = impair ? canvas.height : canvas.width; c.height = impair ? canvas.width : canvas.height;
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2); g.rotate(quarts * Math.PI / 2);
  g.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  return c;
}
const qualite = lignes => lignes.reduce((t, l) => t + l.score * l.texte.replace(/\s/g, '').length, 0);
async function lireTexte(canvas) {
  const { cv, ocr } = moteur;
  const rgba = cv.imread(canvas), bgr = new cv.Mat();
  cv.cvtColor(rgba, bgr, cv.COLOR_RGBA2BGR); rgba.delete();
  try { return await ocr.lire(bgr); } finally { bgr.delete(); }
}
export async function analyser(u, etat = () => {}) {
  const { cv, mrz } = await preparerMoteur(etat);
  etat('recherche de la MRZ (bande de lignes en bas de la pièce)…', 0.1); await souffle(true);
  {
    const rgba = cv.imread(u.canvas), gris = new cv.Mat();
    cv.cvtColor(rgba, gris, cv.COLOR_RGBA2GRAY); rgba.delete();
    try { u.mrz = await mrz.lire(gris); } finally { gris.delete(); }
  }
  etat('lecture du texte imprimé…', 0.45); await souffle(true);
  const original = u.canvas;
  if (u.mrz) {
    u.quarts = quartsPourRedresser(u.mrz);
    u.canvas = tourner(original, u.quarts);
    u.lignes = await lireTexte(u.canvas);
  } else {
    let lignes = await lireTexte(original), quarts = 0;
    const estVerticale = l => {
      const xs = l.boite.map(p => p[0]), ys = l.boite.map(p => p[1]);
      return (Math.max(...ys) - Math.min(...ys)) > 1.5 * (Math.max(...xs) - Math.min(...xs));
    };
    const vert = lignes.filter(estVerticale);
    const scoreMoyen = lignes.length ? lignes.reduce((t, l) => t + l.score, 0) / lignes.length : 0;
    const couchee = vert.length > lignes.length / 2;
    let essais;
    if (couchee) {
      // Image couchée : elle est toujours tournée (la garder telle quelle fausse la lecture par position, comme le nom d'usage).
      // Le moteur a déjà lu chaque ligne verticale en la tournant d'un quart de tour à gauche : bien lue, le texte descend
      // (image à tourner à gauche, 3 quarts) ; illisible, il monte (à tourner à droite, 1 quart). Une seule relecture si c'est net.
      const sv = vert.reduce((t, l) => t + l.score, 0) / vert.length;
      essais = sv >= 0.85 ? [3] : sv <= 0.6 ? [1] : [3, 1];
      lignes = null;
    } else essais = scoreMoyen < 0.8 || lignes.length < 3 ? [2] : [];
    for (const q of essais) {
      etat('recherche du sens du document…', 0.75); await souffle(true);
      const l = await lireTexte(tourner(original, q));
      if (!lignes || qualite(l) > qualite(lignes)) { lignes = l; quarts = q; }
    }
    u.quarts = quarts;
    u.canvas = tourner(original, quarts);
    u.lignes = lignes;
  }
  u.lignes.forEach(l => { l.unite = u; });
  return u;
}

// ---------- regroupement des faces en pièces ----------
// Preuves qu'une face sans MRZ est l'autre face d'une carte : textes imprimés qui se retrouvent dans la MRZ.
// Renvoie null si la face ne peut pas appartenir à cette pièce (passeport : une seule page utile).
function preuves(u, mrz) {
  if (mrz.type === 'TD3') return null;
  const texte = Rapprochement.cle(u.lignes.map(l => l.texte).join(' '));
  const alnum = u.lignes.map(l => l.texte).join(' ').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const dates = u.lignes.flatMap(l => Rapprochement.datesDe(l.texte).map(d => d.iso));
  const liste = [];
  if (mrz.champs.numero && mrz.champs.numero.length >= 6 && alnum.includes(mrz.champs.numero)) liste.push('numero');
  const nom = Rapprochement.cle(mrz.champs.nom);
  if (nom.length >= 3 && texte.includes(nom)) liste.push('nom');
  if (mrz.champs.naissance && dates.includes(mrz.champs.naissance)) liste.push('naissance');
  if (mrz.type === 'FRCNI' && mrz.champs.delivrance && dates.some(d => d.slice(0, 7) === mrz.champs.delivrance)) liste.push('delivrance');
  return liste;
}
const POIDS = { numero: 5, nom: 3, naissance: 2, delivrance: 3 };
const scoreDe = l => l.reduce((t, k) => t + POIDS[k], 0);
/** Libellés des preuves, sans aucune valeur (affichés dans le bandeau et notés dans les diagnostics). */
export const LIBELLE_PREUVE = { numero: 'même numéro de carte', nom: 'même nom', naissance: 'même date de naissance', delivrance: 'même mois de délivrance' };
/** Vert : numéro de carte retrouvé, ou deux preuves ; orange : une seule preuve ; rouge : aucune preuve, ou face compatible avec plusieurs cartes. */
function niveauDe(liste, ambigu) {
  if (ambigu || !liste.length) return 'rouge';
  return liste.includes('numero') || liste.length >= 2 ? 'vert' : 'orange';
}
/** Une AST, une CEAM ou un passeport restent seuls : seules les cartes d'identité ont deux faces à réunir. */
const documentSeul = u => {
  try { return Documents.estAst(u.lignes || []) || Documents.estCeam(u.lignes || []); } catch { return false; }
};
/** Regroupe les faces (recto, verso) en pièces, sans dépendre de l'ordre. Les faces sans MRZ qu'aucune preuve ne rattache restent seules. */
export function regrouper(unites) {
  const pieces = [];
  unites.forEach((u, i) => { if (u.mrz) pieces.push({ unites: [u], mrz: u.mrz, indices: [i], douteuse: false }); });
  unites.forEach((u, i) => {
    if (u.mrz) return;
    if (u.seule || documentSeul(u)) { pieces.push({ unites: [u], mrz: null, indices: [i] }); return; }
    const distance = p => Math.min(...p.indices.map(j => Math.abs(j - i)));
    const classes = pieces.filter(p => p.mrz && p.unites.length === 1)   // une carte n'a qu'une autre face
      .map(p => ({ p, l: preuves(u, p.mrz) })).filter(x => x.l)
      .map(x => ({ ...x, s: scoreDe(x.l) }))
      .sort((x, y) => y.s - x.s || distance(x.p) - distance(y.p));
    const choix = classes[0];
    // une face sans preuve n'est rattachée que si c'est sans doute le verso (pièce juste avant, encore seule)
    if (!choix || (choix.s === 0 && distance(choix.p) !== 1)) { pieces.push({ unites: [u], mrz: null, indices: [i] }); return; }
    // autres cartes tout aussi compatibles (frères et sœurs aux cartes délivrées le même mois…)
    const egales = classes.slice(1).filter(x => x.s > 0 && x.s === choix.s);
    choix.p.unites.push(u); choix.p.indices.push(i);
    choix.p.rattachement = { niveau: niveauDe(choix.l, egales.length > 0), preuves: choix.l,
      aussi: egales.map(x => `${x.p.mrz.champs.nom || '?'} ${String(x.p.mrz.champs.prenoms || '').split(/[\s,]+/)[0]}`.trim()), unite: u };
    if (choix.s === 0) choix.p.douteuse = u;   // face rattachée sans preuve : à confirmer
  });
  pieces.forEach(p => p.unites.sort((x, y) => (y.mrz ? 1 : 0) - (x.mrz ? 1 : 0)));
  return pieces.sort((x, y) => Math.min(...x.indices) - Math.min(...y.indices));
}

const TYPE_PIECE = { TD3: 'P', TD1: 'I', FRCNI: 'I', TD2: 'I' };
/** Pièce avec MRZ → fiche d'identité proposée (valeurs + état de chaque champ). */
export function lirePiece(piece) {
  const r = Rapprochement.rapprocher(piece.mrz, piece.unites.flatMap(u => u.lignes));
  const ch = piece.mrz.champs;
  const champs = {};
  for (const [k, f] of Object.entries(r.champs)) champs[k] = { valeur: f.valeur ?? '', etat: f.etat, note: [f.source, f.note].filter(Boolean).join(' — '), ligne: f.ligne, portion: f.portion };
  // le texte retenu reproduit la pièce : casse et ponctuation corrigées des défauts de lecture
  for (const k of ['nom', 'prenoms']) if (champs[k] && champs[k].valeur) champs[k].valeur = texteDocument(champs[k].valeur);
  // casse du modèle de pièce française (ancienne CNI : tout en capitales ; nouvelle CNI et passeport : nom en capitales,
  // prénoms avec l'initiale en capitale) ; une valeur corrigée reste orange, à vérifier
  for (const k of ['nom', 'prenoms']) {
    const f = champs[k];
    if (!f || !f.valeur) continue;
    const v = casseModele(f.valeur, r.modele, k);
    if (v !== f.valeur) { f.valeur = v; if (f.etat === 'vert') f.etat = 'orange'; f.note = [f.note, 'Casse remise à la forme de la pièce, à vérifier'].filter(Boolean).join(' ; '); }
  }
  champs.emetteur = { valeur: ch.emetteur || '', etat: 'vert', note: 'MRZ' };
  return { format: piece.mrz.type, piece: TYPE_PIECE[piece.mrz.type] || (/^P/.test(ch.type) ? 'P' : 'I'), champs, valide: piece.mrz.valide };
}

/** Casse imprimée selon le modèle de pièce française ; pièce étrangère (modele null) : inchangée. */
export function casseModele(v, modele, quoi) {
  if (!modele || !v) return v;
  if (quoi === 'nom' || modele === 'ancienne') return v.toLocaleUpperCase('fr-FR');
  return v.toLocaleLowerCase('fr-FR').replace(/(^|[\s,-])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('fr-FR'));
}

// ---------- images d'affichage (jamais enregistrées) ----------
export function vignette(u, hauteur = 1400) {
  const pts = (u.lignes || []).flatMap(l => l.boite);
  let x0 = 0, y0 = 0, x1 = u.canvas.width, y1 = u.canvas.height;
  if (pts.length) {
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
    const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
    if (bw * bh < 0.35 * u.canvas.width * u.canvas.height) {
      const m = 0.25 * Math.max(bw, bh * 1.58);
      x0 = Math.max(0, Math.min(...xs) - m); y0 = Math.max(0, Math.min(...ys) - 0.6 * m);
      x1 = Math.min(u.canvas.width, Math.max(...xs) + m); y1 = Math.min(u.canvas.height, Math.max(...ys) + 0.6 * m);
    }
  }
  const c = document.createElement('canvas');
  const k = Math.min(1, hauteur / Math.max(x1 - x0, y1 - y0));
  c.width = Math.round((x1 - x0) * k); c.height = Math.round((y1 - y0) * k);
  c.getContext('2d').drawImage(u.canvas, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
  return c;
}
/** Extrait d'une ligne lue ; portion [début, fin] (0 à 1 le long de la ligne) : seulement la valeur, sans l'intitulé. */
export function extraitLigne(ligne, portion = null) {
  if (!ligne || !ligne.unite || !ligne.unite.canvas) return null;
  const src = ligne.unite.canvas, b = ligne.boite;
  const xs = b.map(p => p[0]), ys = b.map(p => p[1]);
  // marge verticale réduite : la ligne de l'intitulé, juste au-dessus, ne doit pas apparaître
  const h = Math.max(...ys) - Math.min(...ys), m = Math.max(4, 0.3 * h), mv = Math.max(2, 0.12 * h);
  let gx = Math.min(...xs), dx = Math.max(...xs);
  if (portion && portion[1] > portion[0]) { const w = dx - gx; [gx, dx] = [gx + portion[0] * w, gx + portion[1] * w]; }
  const x0 = Math.max(0, gx - m), y0 = Math.max(0, Math.min(...ys) - mv);
  const x1 = Math.min(src.width, dx + m), y1 = Math.min(src.height, Math.max(...ys) + mv);
  if (x1 - x0 < 4 || y1 - y0 < 4) return null;
  const k = Math.min(4, 128 / (y1 - y0));
  const c = document.createElement('canvas');
  c.className = 'extrait';
  c.width = Math.round((x1 - x0) * k); c.height = Math.round((y1 - y0) * k);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
  return c;
}

/**
 * Extrait de la photo pour une case de formulaire : la ligne de l'intitulé (imprimé) et tout ce qui est écrit à sa droite,
 * jusqu'au bord du texte de la page, découpé en suivant l'inclinaison de la ligne (photo de travers).
 * Sert à comparer d'un coup d'œil une case manuscrite et la valeur saisie.
 * options.haut / options.bas : marges au-dessus et au-dessous, en hauteurs de ligne (signature : plus bas).
 */
export function extraitZone(ligne, { haut = 0.35, bas = 0.35 } = {}) {
  if (!ligne || !ligne.unite || !ligne.unite.canvas) return null;
  const src = ligne.unite.canvas, [p0, p1, , p3] = ligne.boite;
  let a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
  if (Math.abs(a) > 0.5) a = 0;
  const cos = Math.cos(a), sin = Math.sin(a);
  const hl = Math.max(8, Math.abs((p3[1] - p0[1]) * cos - (p3[0] - p0[0]) * sin));
  const droite = Math.max(...(ligne.unite.lignes || [ligne]).flatMap(l => l.boite.map(q => q[0])));
  const m = 0.3 * hl;
  // repère de la ligne : origine un peu à gauche et au-dessus du coin haut-gauche de l'intitulé
  const ox = p0[0] - m * cos + haut * hl * sin, oy = p0[1] - m * sin - haut * hl * cos;
  const long = (droite - p0[0]) / cos + 2 * m, haut_ = hl * (1 + haut + bas);
  if (long < 4 || haut_ < 4) return null;
  const k = Math.min(4, (96 * (1 + haut + bas) / 1.7) / haut_);
  const c = document.createElement('canvas');
  c.className = 'extrait';
  c.width = Math.round(long * k); c.height = Math.round(haut_ * k);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.scale(k, k); g.rotate(-a); g.translate(-ox, -oy);
  g.drawImage(src, 0, 0);
  return c;
}

// ---------- diagnostic de lecture anonymisé ----------
// Ce que le moteur a vu, sans aucune donnée personnelle : chaque lettre devient A/a, chaque chiffre 9,
// sauf les intitulés imprimés connus (« Nom », « Date d'expiration »…). Sert à régler la lecture sur de vrais documents.
const MOTS_CONNUS = new Set(('nom noms usage prenom prenoms ne nee le la les de du des d l a au aux et ou en sur par pour date naissance lieu pays sexe nationalite francaise francais ' +
  'carte nationale identite identity card passeport passport republique valable jusqu jusquau delivree delivre delivrance expiration expiry numero numeros identification personnel institution ' +
  'europeenne european assurance maladie health insurance autorisation sortie territoire titulaire autorite parentale mineur mineure autorisee sortir accompagne ' +
  'signature signataire qualite pere mere autre preciser telephone recommande courriel adresse commune code postal voie type bis ter cerfa duree presente ' +
  'surname name names given birth nationality sex of the issue authority fr fra liberte egalite fraternite inclus document copie justifiant presentee appui').split(' '));
const sansAcc = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
export function anonymiser(t) {
  return String(t).replace(/[\p{L}\d]+/gu, m => {
    // mot d'intitulé connu gardé ; mais un mot court en majuscules (LE, DE, LA…) peut être une particule de nom : masqué
    if (/^\p{L}+$/u.test(m) && MOTS_CONNUS.has(sansAcc(m).toLowerCase()) && !(m === m.toUpperCase() && m.length < 4)) return m;
    return m.replace(/\p{Lu}/gu, 'A').replace(/\p{Ll}/gu, 'a').replace(/\d/g, '9');
  });
}
export function diagnostic(piece, resultat = {}) {
  return JSON.stringify({
    appli: 'voyage-uk', version: 1, appareil: ['iPhone', 'iPad', 'Android', 'Windows', 'Macintosh', 'Linux'].find(m => navigator.userAgent.includes(m)) || '?',
    mrz: piece.mrz ? { format: piece.mrz.type, controles: `${piece.mrz.controles.filter(k => k.ok).length}/${piece.mrz.controles.length}` } : null,
    resultat,   // seulement quels champs ont été trouvés et leur état, jamais leur valeur
    images: piece.unites.map(u => ({ source: u.source, largeur: u.canvas ? u.canvas.width : null, hauteur: u.canvas ? u.canvas.height : null, quarts: u.quarts,
      lignes: (u.lignes || []).map(l => { const xs = l.boite.map(q => q[0]), ys = l.boite.map(q => q[1]);
        return [Math.round(Math.min(...xs)), Math.round(Math.min(...ys)), Math.round(Math.max(...xs) - Math.min(...xs)), Math.round(Math.max(...ys) - Math.min(...ys)), +l.score.toFixed(2), anonymiser(l.texte)]; }) }))
  });
}
