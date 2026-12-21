// Courrier aux familles (publipostage PDF) : la pièce que l'élève doit emporter, une page par élève.
// PDF fabriqué sur l'appareil (pdf-lib) ; le texte est modifiable dans l'appli.
import { fr, premierPrenom, versPolice } from './regles.js';

export const MODELE_DEFAUT = {
  titre: 'Voyage scolaire au Royaume-Uni : pièce d\'identité à emporter',
  corps: `Madame, Monsieur,

Votre enfant {prenom} {nom}, élève de {classe}, participe au voyage scolaire au Royaume-Uni organisé du {depart} au {retour}.

La liste nominative des voyageurs, accompagnée du numéro de la pièce d'identité de chacun, est transmise à l'avance aux autorités britanniques et à la compagnie de transport. Lors du voyage, votre enfant devra donc présenter exactement la pièce indiquée ci-dessous. Une autre pièce, même en cours de validité, ne correspondrait pas à la liste transmise et pourrait entraîner des difficultés lors du contrôle à la frontière.

{piece}

Nous vous remercions de vérifier ces informations et de nous signaler sans délai toute erreur. En cas de perte, de vol ou de renouvellement de cette pièce avant le départ, merci de nous en informer immédiatement et de nous transmettre une copie de la nouvelle pièce.

Nous vous prions d'agréer, Madame, Monsieur, l'expression de nos salutations distinguées.`,
  signature: 'Les professeurs organisateurs du voyage'
};
export const CHAMPS_MODELE = '{prenom} {nom} {classe} {depart} {retour} {etablissement} {piece}';

export const RELANCE_DEFAUT = {
  titre: 'Voyage scolaire au Royaume-Uni : documents à fournir',
  corps: `Madame, Monsieur,

Votre enfant {prenom} {nom}, élève de {classe}, est inscrit au voyage scolaire au Royaume-Uni organisé du {depart} au {retour}.

Pour que son dossier soit complet, il nous manque à ce jour :

{manque}

Nous vous remercions de bien vouloir nous transmettre ces documents dans les meilleurs délais, par l'intermédiaire de votre enfant. Sans ces pièces, nous ne pourrons pas inscrire votre enfant sur les listes transmises aux autorités britanniques et à la compagnie de transport.

Nous restons à votre disposition pour toute question et vous prions d'agréer, Madame, Monsieur, l'expression de nos salutations distinguées.`,
  signature: 'Les professeurs organisateurs du voyage'
};
export const CHAMPS_RELANCE = '{prenom} {nom} {classe} {depart} {retour} {etablissement} {manque}';
/** Message joint à une AST préparée par l'appli (page de garde du PDF et texte du courriel). */
export const AST_DEFAUT = {
  titre: 'Voyage scolaire au Royaume-Uni : autorisation de sortie du territoire à compléter et signer',
  corps: `Madame, Monsieur,

Votre enfant {prenom} {nom}, élève de {classe}, est inscrit au voyage scolaire au Royaume-Uni organisé du {depart} au {retour}.

Vous trouverez avec ce message l'autorisation de sortie du territoire (formulaire Cerfa 15646), préremplie d'après les pièces d'identité que vous nous avez transmises. À ce jour, il nous manque ou il faut corriger :

{manque}

Merci de vérifier chaque case du formulaire, de compléter celles qui sont restées vides (lieux de naissance, adresse…), puis de le dater et de le signer. Rendez-le avec la copie de votre pièce d'identité, par l'intermédiaire de votre enfant.

Nous restons à votre disposition pour toute question et vous prions d'agréer, Madame, Monsieur, l'expression de nos salutations distinguées.`,
  signature: 'Les professeurs organisateurs du voyage'
};
/** Texte d'un courrier (titre, corps, signature) pour un élève, sans mise en page : pour un courriel. */
export function texteMessage(modele, e, voyage) {
  const x = e.identite || { nom: e.nom, prenoms: e.prenom };
  const valeurs = { prenom: premierPrenom(x.prenoms) || e.prenom, nom: x.nom, classe: e.classe || '—', depart: fr(voyage.depart), retour: fr(voyage.retour), etablissement: voyage.etablissement || '',
    manque: (e.manque || []).map(m => `– ${m}`).join('\n') };
  return { sujet: modele.titre, corps: `${modele.corps.replace(/\{(\w+)\}/g, (m, k) => valeurs[k] ?? m)}\n\n${modele.signature}` };
}

const PAYS = { FRA: 'France', BEL: 'Belgique', DEU: 'Allemagne', D: 'Allemagne', ESP: 'Espagne', ITA: 'Italie', PRT: 'Portugal', NLD: 'Pays-Bas', LUX: 'Luxembourg', CHE: 'Suisse', GBR: 'Royaume-Uni',
  DZA: 'Algérie', MAR: 'Maroc', TUN: 'Tunisie', TUR: 'Turquie', SEN: 'Sénégal', MLI: 'Mali', CIV: 'Côte d\'Ivoire', ROU: 'Roumanie', POL: 'Pologne' };
const pays = c => PAYS[c] ? `${PAYS[c]} (${c})` : (c || '—');
const typePiece = x => x.piece === 'P' ? 'Passeport' : 'Carte nationale d\'identité';

let lib = null;
/** eleves : dossiers (avec autresValables pour le courrier de pièce, manque pour la relance). options.filigrane : texte en travers de chaque page. */
export async function fabriquer(eleves, voyage, modele, options = {}) {
  if (!lib) lib = await import(new URL('../lib/pdf-lib.esm.min.js', import.meta.url).href);
  const { PDFDocument, StandardFonts, rgb, degrees } = lib;
  const pdf = await PDFDocument.create();
  pdf.setTitle('Courrier aux familles — pièce à emporter');
  const R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
  // caractères hors de l'alphabet de la police : remplacés par leur lettre de base
  const sur = (police, t) => versPolice(t);
  const W = 595.28, H = 841.89, M = 62, L = W - 2 * M;
  const couper = (t, police, taille, largeur) => {
    const out = [];
    for (const para of sur(police, t).split('\n')) {
      let ligne = '';
      for (const mot of para.split(' ')) {
        const essai = ligne ? ligne + ' ' + mot : mot;
        if (police.widthOfTextAtSize(essai, taille) > largeur && ligne) { out.push(ligne); ligne = mot; } else ligne = essai;
      }
      out.push(ligne);
    }
    return out;
  };
  const aujourdhui = fr(new Date().toISOString().slice(0, 10));
  for (const e of eleves) {
    const page = pdf.addPage([W, H]);
    let y = H - M;
    const ecrire = (t, { police = R, taille = 10.5, x = M, largeur = L, interligne = 1.38, couleur = rgb(0, 0, 0) } = {}) => {
      for (const l of couper(t, police, taille, largeur)) { page.drawText(l, { x, y: y - taille, size: taille, font: police, color: couleur }); y -= taille * interligne; }
    };
    // en-tête
    ecrire(voyage.etablissement || '', { police: B, taille: 11 });
    if (voyage.ville) ecrire(voyage.ville, { taille: 10 });
    const d = sur(R, `${voyage.ville ? voyage.ville + ', le ' : 'Le '}${aujourdhui}`);
    page.drawText(d, { x: W - M - R.widthOfTextAtSize(d, 10), y: H - M - 10, size: 10, font: R });
    y -= 24;
    ecrire(modele.titre, { police: B, taille: 13 });
    y -= 10;
    const x = e.identite || { nom: e.nom, prenoms: e.prenom };
    const valeurs = { prenom: premierPrenom(x.prenoms) || e.prenom, nom: x.nom, classe: e.classe || '—', depart: fr(voyage.depart), retour: fr(voyage.retour), etablissement: voyage.etablissement || '' };
    for (const bloc of modele.corps.split(/\n\s*\n/)) {
      if (bloc.trim() === '{manque}') {
        for (const m of e.manque || []) ecrire(`–  ${m}`, { x: M + 14, largeur: L - 14, police: B });
        y -= 7;
        continue;
      }
      if (bloc.trim() === '{piece}') {
        // encadré : la pièce à emporter
        const lignes = [['Élève', `${x.nom} ${x.prenoms || ''}`], ['Né(e) le', fr(x.naissance)], ['Pièce à emporter', typePiece(x)], ['Numéro', x.numero || '—'],
          ['Délivrée par', pays(x.emetteur || x.nationalite)], ['Valable jusqu\'au', fr(x.expiration)]];
        const h0 = lignes.length * 17 + 16;
        page.drawRectangle({ x: M, y: y - h0, width: L, height: h0, borderColor: rgb(0.2, 0.2, 0.2), borderWidth: 1, color: rgb(0.96, 0.96, 0.96) });
        let yy = y - 20;
        for (const [k, v] of lignes) {
          page.drawText(sur(R, k), { x: M + 14, y: yy, size: 10.5, font: R });
          page.drawText(sur(B, v), { x: M + 150, y: yy, size: k === 'Numéro' ? 12 : 10.5, font: B });
          yy -= 17;
        }
        y -= h0 + 10;
        const autres = (e.autresValables || []);
        if (autres.length) {
          ecrire('Autres pièces que vous nous avez transmises, qui ne seront pas utilisées pour ce voyage :', { taille: 9.5 });
          for (const a of autres) ecrire(`– ${typePiece(a)} n° ${a.numero || '?'}, valable jusqu'au ${fr(a.expiration)}`, { taille: 9.5, x: M + 12, largeur: L - 12 });
        }
        y -= 6;
        continue;
      }
      ecrire(bloc.trim().replace(/\{(\w+)\}/g, (m, k) => valeurs[k] ?? m));
      y -= 7;
    }
    y -= 14;
    const s = sur(R, modele.signature);
    for (const l of couper(s, R, 10.5, L / 2)) { page.drawText(l, { x: W - M - R.widthOfTextAtSize(l, 10.5), y: y - 10.5, size: 10.5, font: R }); y -= 14.5; }
    page.drawText(sur(R, 'Document établi à partir des pièces remises à l\'établissement. À conserver jusqu\'au retour du voyage.'), { x: M, y: 40, size: 8, font: R, color: rgb(0.35, 0.35, 0.35) });
    if (options.filigrane) {
      const t = sur(B, options.filigrane), taille = 64, l = B.widthOfTextAtSize(t, taille);
      page.drawText(t, { x: W / 2 - (l / 2) * Math.cos(Math.PI / 5), y: H / 2 - (l / 2) * Math.sin(Math.PI / 5), size: taille, font: B, color: rgb(0.85, 0.1, 0.1), opacity: 0.22, rotate: degrees(36) });
    }
  }
  return pdf.save();
}

/**
 * Liste des élèves du voyage sur UNE page : titre, dates, nombre d'élèves, date d'édition,
 * puis les élèves par classe (ou alphabétique), numérotés en continu ; deux colonnes et taille réduite si nécessaire.
 * lignes : [{ classe, nom, prenom, etat?: { ok, attendus } }] déjà triées.
 */
export async function listeEleves(lignes, voyage, options = {}) {
  if (!lib) lib = await import(new URL('../lib/pdf-lib.esm.min.js', import.meta.url).href);
  const { PDFDocument, StandardFonts, rgb, degrees } = lib;
  const pdf = await PDFDocument.create();
  pdf.setTitle('Liste des élèves du voyage');
  const R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
  const sur = (police, t) => versPolice(t);
  const W = 595.28, H = 841.89, M = 42;
  const page = pdf.addPage([W, H]);
  const gris = rgb(0.38, 0.38, 0.38);
  let y = H - M;
  const centre = (t, police, taille, couleur = rgb(0, 0, 0)) => { const s = sur(police, t); page.drawText(s, { x: W / 2 - police.widthOfTextAtSize(s, taille) / 2, y: y - taille, size: taille, font: police, color: couleur }); y -= taille * 1.35; };
  centre(voyage.titre || 'Voyage scolaire', B, 17);
  centre(`du ${fr(voyage.depart)} au ${fr(voyage.retour)}`, R, 11.5);
  centre(`${lignes.length} élève${lignes.length > 1 ? 's' : ''}`, B, 12.5);
  const now = new Date();
  centre(`Édité le ${fr(now.toISOString().slice(0, 10))} à ${now.toTimeString().slice(0, 5)}${options.etat ? ' · état des dossiers : pièces en ordre / pièces attendues' : ''}`, R, 8.5, gris);
  y -= 6;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: rgb(0.7, 0.7, 0.7) });
  y -= 10;
  // éléments à placer : titres de classe et élèves numérotés en continu
  const items = [];
  let derniere = null;
  lignes.forEach((l, k) => {
    if (options.parClasse && l.classe !== derniere) { derniere = l.classe; items.push({ titre: `${l.classe || 'Sans classe'} (${lignes.filter(x => x.classe === l.classe).length})` }); }
    items.push({ n: k + 1, ...l });
  });
  const hauteurDispo = y - M - 16;
  // une ou deux colonnes, taille du texte réduite jusqu'à tenir sur la page
  // plus grande taille (12 au plus) qui tient sur une page ; deux colonnes si une seule obligerait à écrire trop petit
  const tailleMax = cols => { for (let t = 12; t >= 6; t -= 0.25) if (Math.ceil(items.length / cols) * t * 1.42 <= hauteurDispo) return t; return 6; };
  let colonnes = 1, taille = tailleMax(1);
  if (taille < 9.5) { colonnes = 2; taille = tailleMax(2); }
  const lh = taille * 1.42, parColonne = Math.ceil(items.length / colonnes), largeur = (W - 2 * M - (colonnes - 1) * 18) / colonnes;
  items.forEach((it, i) => {
    const col = Math.floor(i / parColonne), x = M + col * (largeur + 18), yy = y - (i % parColonne) * lh - taille;
    if (it.titre) { page.drawText(sur(B, it.titre), { x, y: yy, size: taille, font: B, color: rgb(0.18, 0.3, 0.6) }); return; }
    const num = String(it.n).padStart(2, ' ') + '.';
    page.drawText(num, { x: x + 18 - R.widthOfTextAtSize(num, taille), y: yy, size: taille, font: R, color: gris });
    let reste = largeur - 24;
    let etatTxt = '';
    if (options.etat && it.etat) { etatTxt = `${it.etat.ok}/${it.etat.attendus}`; reste -= B.widthOfTextAtSize('00/00', taille) + 6; }
    if (!options.parClasse && it.classe) reste -= R.widthOfTextAtSize(it.classe, taille) + 6;
    const nom = sur(B, it.nom), espace = taille * 0.5;   // écart large : les lecteurs PDF remplacent Helvetica par des polices un peu plus larges
    let prenom = sur(R, it.prenom || '');
    while (B.widthOfTextAtSize(nom, taille) + espace + R.widthOfTextAtSize(prenom, taille) > reste && prenom.length > 2) prenom = prenom.slice(0, -2) + '…';
    page.drawText(nom, { x: x + 24, y: yy, size: taille, font: B });
    page.drawText(prenom, { x: x + 24 + B.widthOfTextAtSize(nom, taille) + espace, y: yy, size: taille, font: R });
    let xd = x + largeur;
    if (etatTxt) {
      const complet = it.etat.ok === it.etat.attendus;
      page.drawText(etatTxt, { x: xd - B.widthOfTextAtSize(etatTxt, taille), y: yy, size: taille, font: B, color: complet ? rgb(0.12, 0.48, 0.24) : rgb(0.7, 0.15, 0.12) });
      xd -= B.widthOfTextAtSize('00/00', taille) + 8;
    }
    if (!options.parClasse && it.classe) page.drawText(sur(R, it.classe), { x: xd - R.widthOfTextAtSize(sur(R, it.classe), taille), y: yy, size: taille, font: R, color: gris });
  });
  page.drawText(sur(R, `${voyage.etablissement || ''}${voyage.etablissement ? ' · ' : ''}Document interne : données personnelles, à ne pas diffuser.`), { x: M, y: 24, size: 7.5, font: R, color: gris });
  if (options.filigrane) {
    const t = sur(B, options.filigrane), tt = 64, l = B.widthOfTextAtSize(t, tt);
    page.drawText(t, { x: W / 2 - (l / 2) * Math.cos(Math.PI / 5), y: H / 2 - (l / 2) * Math.sin(Math.PI / 5), size: tt, font: B, color: rgb(0.85, 0.1, 0.1), opacity: 0.22, rotate: degrees(36) });
  }
  return pdf.save();
}

// ---------- documents de contrôle (vérification des dossiers) ----------
async function outilsPdf() {
  if (!lib) lib = await import(new URL('../lib/pdf-lib.esm.min.js', import.meta.url).href);
  const { PDFDocument, StandardFonts, rgb, degrees } = lib;
  const pdf = await PDFDocument.create();
  const R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
  const sur = (police, t) => versPolice(t);
  const couper = (police, t, taille, largeur) => { let s = sur(police, t); while (s.length > 1 && police.widthOfTextAtSize(s, taille) > largeur) s = s.slice(0, -2) + '…'; return s; };
  const filigrane = (page, texte, W, H) => { if (!texte) return; const t = sur(B, texte), tt = 64, l = B.widthOfTextAtSize(t, tt);
    page.drawText(t, { x: W / 2 - (l / 2) * Math.cos(Math.PI / 5), y: H / 2 - (l / 2) * Math.sin(Math.PI / 5), size: tt, font: B, color: rgb(0.85, 0.1, 0.1), opacity: 0.2, rotate: degrees(36) }); };
  return { pdf, R, B, rgb, sur, couper, filigrane };
}
const PIED_CONTROLE = 'Document de contrôle interne — données personnelles — à détruire après le voyage';
const edition = () => { const d = new Date(); return `Édité le ${fr(d.toISOString().slice(0, 10))} à ${d.toTimeString().slice(0, 5)}`; };

/**
 * Tableau récapitulatif, A4 paysage (obligatoire) : une ligne par voyageur, regroupés par classe (ou alphabétique),
 * case à cocher en bout de ligne. Chaque case du tableau sur deux lignes au plus (nom, puis prénoms dessous…) ;
 * un manque ou un point à surveiller est un triangle « ! » dessiné (la police des PDF n'a pas d'emoji), sans texte.
 * lignes : sortie de ligneControle (app.js), avec `cases` dans l'ordre de `colonnes` ([clé, intitulé]).
 */
export async function tableauControle(lignes, voyage, options = {}) {
  const { pdf, R, B, rgb, sur, couper, filigrane } = await outilsPdf();
  pdf.setTitle('Tableau de contrôle des dossiers');
  const W = 841.89, H = 595.28, M = 22, T = 8.2, T2 = 7.4, LH = 20;
  // largeurs relatives : la place va aux données à comparer au dossier papier
  const LARG = { nom: 130, classe: 34, naissance: 55, piece: 46, numero: 66, expire: 74, ast: 124, parent: 126, livret: 30, ceam: 56, docs: 36 };
  const colonnes = options.colonnes || Object.keys(LARG).map(k => [k, k]);
  const COLS = [['N°', 18, null], ...colonnes.map(([k, t]) => [t, LARG[k] || 40, k]), ['État', 42, null], ['Vu', 14, null]];
  const larg = COLS.reduce((s, c) => s + c[1], 0), k = (W - 2 * M) / larg;
  const gris = rgb(0.4, 0.4, 0.4), COUL = { rouge: rgb(0.75, 0.15, 0.12), orange: rgb(0.85, 0.5, 0) };
  const attention = (pg, x, y, alerte) => {
    pg.drawSvgPath('M 0 7.4 L 8.4 7.4 L 4.2 0 Z', { x, y: y + 7.2, color: COUL[alerte] || COUL.orange });
    pg.drawText('!', { x: x + 3.15, y: y + 0.5, size: 6.2, font: B, color: rgb(1, 1, 1) });
    return 10.5;
  };
  let page, y, n = 0;
  const pages = [];
  const nouvellePage = () => {
    page = pdf.addPage([W, H]); pages.push(page);
    y = H - M;
    page.drawText(sur(B, `${voyage.titre || 'Voyage scolaire'} — contrôle des dossiers`), { x: M, y: y - 12, size: 12, font: B });
    const t = `du ${fr(voyage.depart)} au ${fr(voyage.retour)} · ${lignes.filter(l => l.statut === 'eleve').length} élèves, ${lignes.filter(l => l.statut !== 'eleve').length} adultes · ${edition()}`;
    page.drawText(sur(R, t), { x: W - M - R.widthOfTextAtSize(sur(R, t), 8), y: y - 11, size: 8, font: R, color: gris });
    y -= 28;
    let x = M;
    page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 13, color: rgb(0.9, 0.92, 0.96) });
    for (const [lib, l] of COLS) { page.drawText(couper(B, lib, T, l * k - 3), { x: x + 2, y, size: T, font: B }); x += l * k; }
    page.drawText(sur(R, 'Triangle « ! » : manquant ou à surveiller (détail dans le dossier ou sur la fiche de contrôle).'), { x: M, y: 24, size: 7, font: R, color: gris });
    y -= 16;
  };
  nouvellePage();
  let classe = null;
  for (const l of lignes) {
    if (y < M + 30 + LH) nouvellePage();
    if (options.parClasse && l.classeTitre !== classe) {
      classe = l.classeTitre;
      if (y < M + 30 + 2 * LH) nouvellePage();
      page.drawText(sur(B, classe), { x: M + 2, y, size: 9, font: B, color: rgb(0.18, 0.3, 0.6) }); y -= 13;
    }
    n++;
    if (n % 2 === 0) page.drawRectangle({ x: M, y: y - LH + 9.5, width: W - 2 * M, height: LH, color: rgb(0.965, 0.965, 0.975) });
    let x = M;
    COLS.forEach(([, lc, cleCase], i) => {
      const w = lc * k;
      if (i === 0) page.drawText(String(n), { x: x + 2, y, size: T, font: R, color: gris });
      else if (i === COLS.length - 1) page.drawRectangle({ x: x + 3, y: y - 1.5, width: 8.5, height: 8.5, borderColor: rgb(0.2, 0.2, 0.2), borderWidth: 0.7 });
      else if (i === COLS.length - 2) page.drawText(sur(R, l.etatTexte), { x: x + 2, y, size: T2, font: R, color: COUL[l.etat] || rgb(0, 0.45, 0.2) });
      else {
        const z = l.cases[cleCase] || {};
        let dx = 2;
        if (z.alerte) dx += attention(page, x + 2, y - 1, z.alerte);
        const gras = cleCase === 'nom';
        if (z.l1) page.drawText(couper(gras ? B : R, z.l1, T, w - dx - 2), { x: x + dx, y, size: T, font: gras ? B : R, color: z.muet ? gris : rgb(0, 0, 0) });
        if (z.l2) page.drawText(couper(R, z.l2, cleCase === 'nom' ? T : T2, w - 4), { x: x + 2, y: y - 9, size: cleCase === 'nom' ? T : T2, font: R, color: cleCase === 'nom' ? rgb(0, 0, 0) : gris });
      }
      x += w;
    });
    page.drawLine({ start: { x: M, y: y - LH + 9.5 }, end: { x: W - M, y: y - LH + 9.5 }, thickness: 0.3, color: rgb(0.82, 0.82, 0.82) });
    y -= LH;
  }
  pages.forEach((pg, i) => {
    pg.drawText(sur(R, `${PIED_CONTROLE} · page ${i + 1}/${pages.length}`), { x: M, y: 12, size: 7, font: R, color: gris });
    filigrane(pg, options.filigrane, W, H);
  });
  return pdf.save();
}

/** Fiche de contrôle par voyageur (une page chacune) : blocs avec case ☐ et « Vérifié par … le … ». */
export async function fichesControle(fiches, voyage, options = {}) {
  const { pdf, R, B, rgb, sur, filigrane } = await outilsPdf();
  pdf.setTitle('Fiches de contrôle des dossiers');
  const W = 595.28, H = 841.89, M = 48, gris = rgb(0.4, 0.4, 0.4);
  for (const f of fiches) {
    const page = pdf.addPage([W, H]);
    let y = H - M;
    const txt = (t, { police = R, taille = 10, x = M, couleur = rgb(0, 0, 0) } = {}) => { page.drawText(sur(police, t), { x, y: y - taille, size: taille, font: police, color: couleur }); };
    txt(`${voyage.titre || 'Voyage scolaire'} — fiche de contrôle`, { police: B, taille: 9, couleur: gris });
    const ed = edition(); page.drawText(sur(R, ed), { x: W - M - R.widthOfTextAtSize(sur(R, ed), 8), y: y - 8, size: 8, font: R, color: gris });
    y -= 22;
    txt(f.titre, { police: B, taille: 15 }); y -= 20;
    txt(f.sousTitre, { taille: 10, couleur: gris }); y -= 22;
    for (const bloc of f.blocs) {
      const hauteur = 18 + bloc.lignes.length * 13.5 + 6;
      if (y - hauteur < M + 60) break;
      page.drawRectangle({ x: M, y: y - hauteur, width: W - 2 * M, height: hauteur, borderColor: rgb(0.75, 0.75, 0.75), borderWidth: 0.7 });
      page.drawRectangle({ x: W - M - 22, y: y - 20, width: 11, height: 11, borderColor: rgb(0.2, 0.2, 0.2), borderWidth: 0.8 });
      page.drawText(sur(B, bloc.titre), { x: M + 8, y: y - 16, size: 10.5, font: B, color: bloc.etat === 'rouge' ? rgb(0.7, 0.15, 0.12) : bloc.etat === 'orange' ? rgb(0.6, 0.38, 0) : rgb(0, 0, 0) });
      let yy = y - 32;
      for (const [k, v] of bloc.lignes) {
        page.drawText(sur(R, k), { x: M + 14, y: yy, size: 9.5, font: R, color: gris });
        page.drawText(sur(B, v || '—'), { x: M + 150, y: yy, size: 9.5, font: B });
        yy -= 13.5;
      }
      y -= hauteur + 8;
    }
    if (f.alertes.length) {
      txt('Alertes du dossier :', { police: B, taille: 9.5 }); y -= 14;
      for (const a of f.alertes.slice(0, 8)) { txt(`– ${a}`, { taille: 8.5, x: M + 8 }); y -= 12; }
    }
    page.drawText(sur(R, 'Vérifié par ____________________________   le ____ / ____ / ________'), { x: M, y: M + 18, size: 10, font: R });
    page.drawText(sur(R, PIED_CONTROLE), { x: M, y: 20, size: 7, font: R, color: gris });
    filigrane(page, options.filigrane, W, H);
  }
  return pdf.save();
}
