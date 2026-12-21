// Formulaire Home Office « France-UK School Trip Travel Information Form » (version 12/2023).
// Le modèle officiel n'est jamais dans le dépôt : l'utilisateur le choisit (PDF téléchargé sur gov.uk),
// l'appli le remplit sur l'appareil avec les pièces retenues. Rien n'est envoyé.
// Les cases sont repérées par leur POSITION sur la page (les noms internes du PDF sont trompeurs).
import { UE, fr, versPolice, horsPolice } from './regles.js';

/** Espace économique européen et Suisse : sections A (passeport) et B (carte d'identité). */
export const EEE = new Set([...UE, 'ISL', 'LIE', 'NOR', 'CHE']);

/** Nationalités en français (formulaire signé par la préfecture), d'après le code à 3 lettres de la pièce. */
export const NATIONALITE_FR = {
  FRA: 'FRANÇAISE', D: 'ALLEMANDE', DEU: 'ALLEMANDE', AUT: 'AUTRICHIENNE', BEL: 'BELGE', BGR: 'BULGARE', HRV: 'CROATE', CYP: 'CHYPRIOTE',
  CZE: 'TCHÈQUE', DNK: 'DANOISE', EST: 'ESTONIENNE', FIN: 'FINLANDAISE', GRC: 'GRECQUE', HUN: 'HONGROISE', IRL: 'IRLANDAISE',
  ITA: 'ITALIENNE', LVA: 'LETTONE', LTU: 'LITUANIENNE', LUX: 'LUXEMBOURGEOISE', MLT: 'MALTAISE', NLD: 'NÉERLANDAISE', POL: 'POLONAISE',
  PRT: 'PORTUGAISE', ROU: 'ROUMAINE', SVK: 'SLOVAQUE', SVN: 'SLOVÈNE', ESP: 'ESPAGNOLE', SWE: 'SUÉDOISE', ISL: 'ISLANDAISE',
  LIE: 'LIECHTENSTEINOISE', NOR: 'NORVÉGIENNE', CHE: 'SUISSE', GBR: 'BRITANNIQUE', USA: 'AMÉRICAINE', CAN: 'CANADIENNE',
  DZA: 'ALGÉRIENNE', MAR: 'MAROCAINE', TUN: 'TUNISIENNE', TUR: 'TURQUE', SEN: 'SÉNÉGALAISE', MLI: 'MALIENNE', CIV: 'IVOIRIENNE',
  CMR: 'CAMEROUNAISE', COD: 'CONGOLAISE (RDC)', COG: 'CONGOLAISE', GIN: 'GUINÉENNE', MRT: 'MAURITANIENNE', MDG: 'MALGACHE',
  COM: 'COMORIENNE', HTI: 'HAÏTIENNE', BFA: 'BURKINABÉ', NER: 'NIGÉRIENNE', TCD: 'TCHADIENNE', BEN: 'BÉNINOISE', TGO: 'TOGOLAISE',
  GAB: 'GABONAISE', EGY: 'ÉGYPTIENNE', LBN: 'LIBANAISE', SYR: 'SYRIENNE', AFG: 'AFGHANE', IRN: 'IRANIENNE', IRQ: 'IRAKIENNE',
  RUS: 'RUSSE', UKR: 'UKRAINIENNE', GEO: 'GÉORGIENNE', ARM: 'ARMÉNIENNE', ALB: 'ALBANAISE', SRB: 'SERBE', XKX: 'KOSOVARE',
  BIH: 'BOSNIENNE', MKD: 'MACÉDONIENNE', MDA: 'MOLDAVE', CHN: 'CHINOISE', VNM: 'VIETNAMIENNE', KHM: 'CAMBODGIENNE', LAO: 'LAOTIENNE',
  IND: 'INDIENNE', PAK: 'PAKISTANAISE', BGD: 'BANGLADAISE', LKA: 'SRILANKAISE', JPN: 'JAPONAISE', KOR: 'SUD-CORÉENNE', PHL: 'PHILIPPINE',
  THA: 'THAÏLANDAISE', BRA: 'BRÉSILIENNE', ARG: 'ARGENTINE', COL: 'COLOMBIENNE', CHL: 'CHILIENNE', PER: 'PÉRUVIENNE', MEX: 'MEXICAINE',
  AUS: 'AUSTRALIENNE', NZL: 'NÉO-ZÉLANDAISE', ZAF: 'SUD-AFRICAINE', NGA: 'NIGÉRIANE', GHA: 'GHANÉENNE', ETH: 'ÉTHIOPIENNE',
  ERI: 'ÉRYTHRÉENNE', SDN: 'SOUDANAISE', SOM: 'SOMALIENNE', AGO: 'ANGOLAISE', CPV: 'CAP-VERDIENNE', ISR: 'ISRAÉLIENNE',
  SAU: 'SAOUDIENNE', XXA: 'APATRIDE', XXB: 'RÉFUGIÉE', XXC: 'RÉFUGIÉE'
};

// --- cases de l'en-tête (page 2) repérées par leur coin bas-gauche ---
const ENTETE = {
  ecole: [336, 756], adresse: [21, 678], ville: [21, 633], cp: [408, 633], region: [22, 597], pays: [408, 597],
  arrivee: [201, 558], depart: [493, 558],
  destAdresse: [22, 471], destVille: [21, 435], destCp: [408, 435], destRegion: [22, 399], destPays: [408, 399],
  totalEleves: [122, 216], date: [122, 180], chef: [391, 180]
};
/** Sections : pages (index 0), nombre de lignes, format des dates (celui écrit dans l'en-tête de chaque section). */
export const SECTIONS = {
  A: { pages: [3, 4], lignes: 32, titre: 'A — passeports UE/EEE/Suisse', date: '/' },
  B: { pages: [5, 6], lignes: 32, titre: 'B — cartes d\'identité UE/EEE/Suisse', date: ' ' },
  C: { pages: [7, 8], lignes: 32, titre: 'C — passeports hors UE/EEE/Suisse', date: '/' },
  D: { pages: [9], lignes: 18, titre: 'D — adultes accompagnateurs (passeport)', date: '/' }
};
const dateForm = (iso, sep = '/') => iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join(sep) : '';
const tri = (a, b) => (a.id.nom || '').localeCompare(b.id.nom || '', 'fr') || (a.id.prenoms || '').localeCompare(b.id.prenoms || '', 'fr');

/**
 * Répartit les voyageurs (non désistés) dans les sections, d'après leur pièce retenue.
 * Renvoie { sections: {A,B,C,D: [{p, id, nationalite}]}, problemes: [{p, texte, exclu}], formulaires: [{A,B,C,D}] }.
 */
export function preparer(voyageurs, v) {
  const sections = { A: [], B: [], C: [], D: [] }, problemes = [];
  const pb = (p, texte, exclu = false) => problemes.push({ p, texte, exclu });
  for (const p of voyageurs) {
    const id = p.identite, adulte = p.statut === 'adulte';
    if (!id) { pb(p, 'aucune pièce retenue : absent du formulaire', true); continue; }
    const manque = [['nom', 'nom'], ['prenoms', 'prénoms'], ['naissance', 'date de naissance'], ['nationalite', 'nationalité'], ['numero', 'numéro']].filter(([k]) => !String(id[k] || '').trim()).map(([, l]) => l);
    if (manque.length) pb(p, `pièce retenue incomplète (${manque.join(', ')}) : case vide sur le formulaire`);
    const hors = horsPolice(`${id.nom || ''}${id.prenoms || ''}`);
    if (hors.length) pb(p, `${hors.map(c => `« ${c} »`).join(', ')} : lettre${hors.length > 1 ? 's' : ''} absente${hors.length > 1 ? 's' : ''} de la police du formulaire, écrit « ${versPolice(id.nom)} ${versPolice(id.prenoms)} » (accent ôté, comme dans la bande MRZ de la pièce)`);
    if (id.expiration && v.retour && id.expiration < v.retour) pb(p, `pièce retenue périmée avant le retour (${fr(id.expiration)})`);
    const nat = String(id.nationalite || '').toUpperCase();
    const nationalite = NATIONALITE_FR[nat] || nat;
    if (nat && !NATIONALITE_FR[nat]) pb(p, `nationalité « ${nat} » : libellé français inconnu de l'appli, le code est écrit tel quel (à corriger à la main sur le PDF)`);
    const x = { p, id, nationalite };
    if (adulte) {
      if (id.piece !== 'P') { pb(p, 'un adulte doit voyager avec un passeport (section D) : retenir son passeport', true); continue; }
      sections.D.push(x);
    } else if (id.piece === 'P') sections[!nat || EEE.has(nat) ? 'A' : 'C'].push(x);
    else if (!nat || EEE.has(nat)) sections.B.push(x);
    else pb(p, `carte d'identité hors UE/EEE/Suisse (${nat}) : non acceptée, il faut un passeport`, true);
  }
  for (const s of Object.values(sections)) s.sort(tri);
  if (sections.D.length > SECTIONS.D.lignes) problemes.push({ p: null, texte: `${sections.D.length} adultes pour ${SECTIONS.D.lignes} lignes en section D`, exclu: true });
  // découpage : chaque section a sa capacité ; les adultes sont répétés sur chaque formulaire
  const formulaires = [];
  for (let k = 0; ; k++) {
    const f = { D: sections.D.slice(0, SECTIONS.D.lignes) };
    let vide = true;
    for (const s of ['A', 'B', 'C']) { f[s] = sections[s].slice(k * SECTIONS[s].lignes, (k + 1) * SECTIONS[s].lignes); if (f[s].length) vide = false; }
    if (vide) { if (!k && f.D.length) formulaires.push({ ...f, A: [], B: [], C: [] }); break; }
    formulaires.push(f);
  }
  return { sections, problemes, formulaires };
}

let lib = null;
async function pdfLib() {
  if (!lib) lib = await import(new URL('../lib/pdf-lib.esm.min.js', import.meta.url).href);
  return lib;
}

/** Cases texte du formulaire, avec leur page et leur position. */
function cases(pdf) {
  const pageDe = new Map(), out = [];
  pdf.getPages().forEach((p, i) => { const a = p.node.Annots(); if (a) for (let k = 0; k < a.size(); k++) pageDe.set(a.get(k).toString(), i); });
  for (const f of pdf.getForm().getFields()) {
    if (!f.setText) continue;
    for (const w of f.acroField.getWidgets()) {
      const ref = pdf.context.getObjectRef(w.dict), r = w.getRectangle();
      out.push({ champ: f, page: pageDe.get(ref && ref.toString()), x: r.x, y: r.y, l: r.width, h: r.height });
    }
  }
  return out;
}
/** Lignes d'une section : 5 cases par ligne, de haut en bas puis de gauche à droite. */
function lignesSection(C, s) {
  return SECTIONS[s].pages.flatMap(pg => {
    const cs = C.filter(c => c.page === pg).sort((a, b) => (b.y - a.y) || (a.x - b.x)), lignes = [];
    for (let i = 0; i + 5 <= cs.length; i += 5) lignes.push(cs.slice(i, i + 5).sort((a, b) => a.x - b.x));
    return lignes;
  });
}

/** Vérifie que le PDF choisi est bien le formulaire attendu (version 12/2023). Lève une erreur sinon. */
export async function verifierModele(octets) {
  const { PDFDocument } = await pdfLib();
  let pdf;
  try { pdf = await PDFDocument.load(octets, { ignoreEncryption: true }); } catch { throw new Error('Ce fichier n\'est pas un PDF lisible.'); }
  const n = pdf.getPageCount();
  let C = [];
  try { C = cases(pdf); } catch { /* pas de formulaire */ }
  const ok = n === 11 && Object.entries(SECTIONS).every(([s, d]) => lignesSection(C, s).length === d.lignes) && C.filter(c => c.page === 1).length >= 16;
  if (!ok) throw new Error('Ce PDF n\'est pas le formulaire attendu : « France-UK School Trip Travel Information Form », version 12/2023 (11 pages, à remplir).');
  return true;
}

/**
 * Remplit un formulaire. entete : {ecole, adresse, ville, cp, region, pays, arrivee, depart (iso), destAdresse, destVille, destCp, destRegion, destPays, chef, date (iso, facultatif)}.
 * f : {A, B, C, D} (sortie de preparer). options.filigrane : texte en travers de chaque page.
 */
export async function remplir(modele, entete, f, options = {}) {
  const { PDFDocument, PDFName, StandardFonts, rgb, degrees } = await pdfLib();
  const pdf = await PDFDocument.load(modele, { ignoreEncryption: true });
  const police = await pdf.embedFont(StandardFonts.Helvetica);
  // caractères hors de la police (WinAnsi) : lettre sans accent, comme dans la MRZ
  const sur = versPolice;
  const form = pdf.getForm();
  // formulaire « hybride » : la partie XFA est retirée, sinon Adobe afficherait le formulaire vide
  form.deleteXFA();
  // signature de droits étendus d'Adobe, que toute modification invalide
  pdf.catalog.delete(PDFName.of('Perms'));
  const C = cases(pdf);
  // un texte trop long pour sa case est écrit plus petit, puis sur deux lignes (coupé à une espace ou après un tiret) : jamais tronqué
  const ecrire = (c, v, t = 9, multi = false) => {
    const tf = c.champ, larg = Math.max(10, c.l - 6), lg = x => police.widthOfTextAtSize(x, 1) || 1;
    let texte = sur(v), taille = Math.min(t, larg / lg(texte));
    if (!multi && taille < 6 && c.h >= 18) {
      let meilleur = null;
      for (let i = 1; i < texte.length; i++) {
        if (texte[i] !== ' ' && texte[i - 1] !== '-') continue;
        const a = texte.slice(0, i).trimEnd(), b = texte.slice(i).trimStart(), m = Math.max(lg(a), lg(b));
        if (!meilleur || m < meilleur.m) meilleur = { a, b, m };
      }
      if (meilleur) { texte = meilleur.a + '\n' + meilleur.b; multi = true; taille = Math.min(t, (c.h - 4) / 2.3, larg / meilleur.m); }
    }
    if (multi) tf.enableMultiline(); else tf.disableMultiline();
    tf.setText(texte); tf.setFontSize(Math.max(4, Math.floor(taille * 10) / 10));
  };
  const valeurs = { ...entete, arrivee: dateForm(entete.arrivee), depart: dateForm(entete.depart), date: dateForm(entete.date, ' '), totalEleves: String(f.A.length + f.B.length + f.C.length) };
  for (const [cle, [x, y]] of Object.entries(ENTETE)) {
    if (!valeurs[cle]) continue;
    const c = C.filter(c => c.page === 1).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    ecrire(c, valeurs[cle], 10, cle === 'adresse' || cle === 'destAdresse');
  }
  for (const s of ['A', 'B', 'C', 'D']) {
    const L = lignesSection(C, s);
    (f[s] || []).forEach(({ id, nationalite }, i) => {
      const [nom, prenoms, naiss, nat, num] = L[i];
      ecrire(nom, id.nom); ecrire(prenoms, id.prenoms); ecrire(naiss, dateForm(id.naissance, SECTIONS[s].date));
      ecrire(nat, nationalite); ecrire(num, id.numero);
    });
  }
  form.updateFieldAppearances(police);
  if (options.filigrane) {
    const B = await pdf.embedFont(StandardFonts.HelveticaBold), t = sur(options.filigrane), tt = 64, l = B.widthOfTextAtSize(t, tt);
    for (const page of pdf.getPages()) {
      const { width: W, height: H } = page.getSize();
      page.drawText(t, { x: W / 2 - (l / 2) * Math.cos(Math.PI / 5), y: H / 2 - (l / 2) * Math.sin(Math.PI / 5), size: tt, font: B, color: rgb(0.85, 0.1, 0.1), opacity: 0.2, rotate: degrees(36) });
    }
  }
  pdf.setTitle('France-UK School Trip Travel Information Form');
  return pdf.save();
}

// ---------- modèle gardé sur cet appareil (formulaire officiel public, aucune donnée personnelle) ----------
const BASE_MODELES = 'embarquement-modeles';
const ouvrir = () => new Promise((ok, ko) => {
  const r = indexedDB.open(BASE_MODELES, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('modeles');
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
const operation = (mode, f) => ouvrir().then(db => new Promise((ok, ko) => {
  const t = db.transaction('modeles', mode), req = f(t.objectStore('modeles'));
  t.oncomplete = () => { db.close(); ok(req && req.result); }; t.onerror = () => { db.close(); ko(t.error); };
}));
export const modeleGarde = async (cle = 'homeoffice') => { try { return (await operation('readonly', s => s.get(cle))) || null; } catch { return null; } };
export const garderModele = async (octets, nom, cle = 'homeoffice') => { try { await operation('readwrite', s => s.put({ octets, nom, le: new Date().toISOString() }, cle)); return true; } catch { return false; } };
export const oublierModele = async (cle = 'homeoffice') => { try { await operation('readwrite', s => s.delete(cle)); } catch { /* rien */ } };
