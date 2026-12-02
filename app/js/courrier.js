// Courrier aux familles (publipostage PDF) : la pièce que l'élève doit emporter, une page par élève.
// PDF fabriqué sur l'appareil (pdf-lib) ; le texte est modifiable dans l'appli.
import { fr, premierPrenom } from './regles.js';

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
  const sur = (police, t) => [...String(t ?? '')].map(ch => { try { police.encodeText(ch); return ch; } catch { const b = ch.normalize('NFD').replace(/[̀-ͯ]/g, ''); try { police.encodeText(b); return b; } catch { return '?'; } } }).join('');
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
