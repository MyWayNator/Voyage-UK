/*
 * Décodage des MRZ : passeport (TD3, 2 × 44), CNI nouveau modèle (TD1, 3 × 30),
 * CNI française ancien modèle (2 × 36). Aucune dépendance, aucun accès réseau.
 * Expose window.MRZ (ou globalThis.MRZ).
 */
(function (g) {
  'use strict';

  // ---------- Chiffre de contrôle (pondération 7-3-1) ----------
  function valeur(c) {
    if (c === '<') return 0;
    if (c >= '0' && c <= '9') return c.charCodeAt(0) - 48;
    if (c >= 'A' && c <= 'Z') return c.charCodeAt(0) - 55;
    return 0;
  }
  function cle(s) {
    const poids = [7, 3, 1];
    let t = 0;
    for (let i = 0; i < s.length; i++) t += valeur(s[i]) * poids[i % 3];
    return t % 10;
  }
  function controle(libelle, donnees, chiffre) {
    const attendu = cle(donnees);
    const lu = chiffre === '<' ? 0 : Number(chiffre);
    return { libelle, ok: lu === attendu, lu: chiffre, attendu: String(attendu) };
  }

  // ---------- Nettoyage et correction selon la position ----------
  const VERS_CHIFFRE = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6' };
  const VERS_LETTRE = { '0': 'O', '1': 'I', '2': 'Z', '5': 'S', '8': 'B', '6': 'G' };

  function nettoyer(ligne) {
    return ligne.toUpperCase()
      .replace(/[«‹(\[{]/g, '<')
      .replace(/\s+/g, '')
      .replace(/[^A-Z0-9<]/g, '');
  }

  // Ramène une ligne à la longueur attendue : ajoute des < à la fin, ou retire
  // des < dans la plus longue série (l'OCR compte mal les longues séries de <).
  function ajuster(l, n) {
    if (l.length < n) return l + '<'.repeat(n - l.length);
    let s = l;
    while (s.length > n) {
      const series = s.match(/<{2,}/g);
      if (!series) return s.slice(0, n);
      const plusLongue = series.reduce((a, b) => (b.length > a.length ? b : a));
      const i = s.lastIndexOf(plusLongue);
      s = s.slice(0, i) + s.slice(i + 1);
    }
    return s;
  }

  function motif(n, zones) {
    const m = Array(n).fill('*');
    zones.forEach(([a, b, t]) => { for (let i = a; i <= b; i++) m[i] = t; });
    return m;
  }

  function corriger(l, m, compteur) {
    let out = '';
    for (let i = 0; i < l.length; i++) {
      let c = l[i];
      if (m[i] === 'n' && VERS_CHIFFRE[c]) { c = VERS_CHIFFRE[c]; compteur.n++; }
      else if (m[i] === 'a' && VERS_LETTRE[c]) { c = VERS_LETTRE[c]; compteur.n++; }
      out += c;
    }
    return out;
  }

  // ---------- Champs ----------
  function dateIso(aammjj, sorte) {
    if (!/^\d{6}$/.test(aammjj)) return null;
    const aa = +aammjj.slice(0, 2), mm = +aammjj.slice(2, 4), jj = +aammjj.slice(4, 6);
    if (mm < 1 || mm > 12 || jj < 1 || jj > 31) return null;
    const siecle = new Date().getFullYear() % 100;
    const annee = sorte === 'naissance' ? (aa > siecle ? 1900 + aa : 2000 + aa) : 2000 + aa;
    return `${annee}-${String(mm).padStart(2, '0')}-${String(jj).padStart(2, '0')}`;
  }
  const texte = s => s.replace(/<+/g, ' ').trim();
  function nomsIcao(champ) {
    const i = champ.indexOf('<<');
    if (i < 0) return { nom: texte(champ), prenoms: '' };
    return { nom: texte(champ.slice(0, i)), prenoms: texte(champ.slice(i + 2)) };
  }

  // ---------- Formats ----------
  const FORMATS = {
    TD3: {
      libelle: 'Passeport (TD3, 2 lignes × 44)',
      lignes: 2, longueur: 44,
      motifs: [
        motif(44, [[0, 0, 'a'], [2, 4, 'a'], [5, 43, 'a']]),
        motif(44, [[9, 9, 'n'], [10, 12, 'a'], [13, 19, 'n'], [20, 20, 'a'], [21, 27, 'n'], [42, 43, 'n']])
      ],
      decoder([l1, l2]) {
        const n = nomsIcao(l1.slice(5));
        return {
          champs: {
            type: l1.slice(0, 2).replace(/</g, ''), emetteur: l1.slice(2, 5),
            nom: n.nom, prenoms: n.prenoms,
            numero: l2.slice(0, 9).replace(/</g, ''), nationalite: l2.slice(10, 13).replace(/</g, ''),
            naissance: dateIso(l2.slice(13, 19), 'naissance'), sexe: l2[20],
            expiration: dateIso(l2.slice(21, 27), 'expiration')
          },
          controles: [
            controle('Numéro', l2.slice(0, 9), l2[9]),
            controle('Date de naissance', l2.slice(13, 19), l2[19]),
            controle("Date d'expiration", l2.slice(21, 27), l2[27]),
            controle('Données facultatives', l2.slice(28, 42), l2[42]),
            controle('Contrôle global', l2.slice(0, 10) + l2.slice(13, 20) + l2.slice(21, 43), l2[43])
          ]
        };
      }
    },
    TD1: {
      libelle: 'CNI nouveau modèle (TD1, 3 lignes × 30)',
      lignes: 3, longueur: 30,
      motifs: [
        motif(30, [[0, 1, 'a'], [2, 4, 'a'], [14, 14, 'n']]),
        motif(30, [[0, 6, 'n'], [7, 7, 'a'], [8, 14, 'n'], [15, 17, 'a'], [29, 29, 'n']]),
        motif(30, [[0, 29, 'a']])
      ],
      decoder([l1, l2, l3]) {
        const n = nomsIcao(l3);
        return {
          champs: {
            type: l1.slice(0, 2).replace(/</g, ''), emetteur: l1.slice(2, 5),
            nom: n.nom, prenoms: n.prenoms,
            numero: l1.slice(5, 14).replace(/</g, ''), nationalite: l2.slice(15, 18).replace(/</g, ''),
            naissance: dateIso(l2.slice(0, 6), 'naissance'), sexe: l2[7],
            expiration: dateIso(l2.slice(8, 14), 'expiration')
          },
          controles: [
            controle('Numéro', l1.slice(5, 14), l1[14]),
            controle('Date de naissance', l2.slice(0, 6), l2[6]),
            controle("Date d'expiration", l2.slice(8, 14), l2[14]),
            controle('Contrôle global', l1.slice(5, 30) + l2.slice(0, 7) + l2.slice(8, 15) + l2.slice(18, 29), l2[29])
          ]
        };
      }
    },
    CNI_ANCIENNE: {
      libelle: 'CNI ancien modèle (2 lignes × 36, format français)',
      lignes: 2, longueur: 36,
      motifs: [
        motif(36, [[0, 1, 'a'], [2, 4, 'a'], [5, 29, 'a']]),
        motif(36, [[0, 3, 'n'], [7, 12, 'n'], [13, 26, 'a'], [27, 33, 'n'], [34, 34, 'a'], [35, 35, 'n']])
      ],
      decoder([l1, l2]) {
        const aa = l2.slice(0, 2), mm = l2.slice(2, 4);
        return {
          champs: {
            type: l1.slice(0, 2), emetteur: l1.slice(2, 5),
            nom: texte(l1.slice(5, 30)), prenoms: texte(l2.slice(13, 27)),
            numero: l2.slice(0, 12), nationalite: 'FRA (implicite)',
            naissance: dateIso(l2.slice(27, 33), 'naissance'), sexe: l2[34],
            delivrance: /^\d{4}$/.test(aa + mm) ? `${+aa > 80 ? 19 : 20}${aa}-${mm} (mois, déduit du numéro)` : null,
            expiration: null
          },
          controles: [
            controle('Numéro', l2.slice(0, 12), l2[12]),
            controle('Date de naissance', l2.slice(27, 33), l2[33]),
            controle('Contrôle global', l1 + l2.slice(0, 35), l2[35])
          ],
          remarque: "Pas de date d'expiration dans cette MRZ : elle doit être lue au verso (« Carte valable jusqu'au »)."
        };
      }
    }
  };

  // ---------- Repérage et alignement ----------
  // L'OCR perd souvent des caractères en début ou en fin de ligne (pièce inclinée, bord flou,
  // longues séries de <). On repère dans la ligne de données le bloc
  // « naissance(6) clé sexe expiration(6) clé » (ou « naissance clé sexe clé » en fin de ligne
  // pour l'ancienne CNI), dont la position est fixe dans chaque format : il donne à la fois le
  // format et le décalage à appliquer.
  const enChiffres = l => l.replace(/[A-Z]/g, c => (VERS_CHIFFRE[c] && !'MFX'.includes(c) ? VERS_CHIFFRE[c] : c));
  function decaler(l, d, n) {
    const s = d >= 0 ? '<'.repeat(d) + l : l.slice(-d);
    return ajuster(s, n);
  }
  // Recherche l'émetteur (3 lettres) dans les premiers caractères pour aligner une ligne 1.
  function decalageEmetteur(l, code3, defaut) {
    if (!code3 || /</.test(code3)) return defaut;
    const i = l.slice(0, 8).indexOf(code3);
    return i >= 0 ? 2 - i : defaut;
  }
  // Le moteur lit parfois un < comme une lettre (K, C, L, E…) dans les séries de remplissage.
  // Une lettre isolée au milieu de < (au moins deux de chaque côté) est donc ramenée à <.
  function nettoyerNoms(segment) {
    return segment.replace(/(?<=<<)[A-Z](?=<<)/g, '<').replace(/(?<=<<)[A-Z]{1,2}<*$/g, m => '<'.repeat(m.length));
  }
  // Champ facultatif presque vide : on le considère comme entièrement vide.
  function nettoyerFacultatif(l, debut, fin, posCle) {
    const champ = l.slice(debut, fin + 1);
    if ((champ.match(/</g) || []).length < champ.length * 0.6) return l;
    let r = l.slice(0, debut) + '<'.repeat(champ.length) + l.slice(fin + 1);
    if (!/[0-9]/.test(r[posCle])) r = r.slice(0, posCle) + '<' + r.slice(posCle + 1);
    return r;
  }
  function nettoyerRemplissage(code, l) {
    const x = l.slice();
    if (code === 'TD3') { x[0] = x[0].slice(0, 5) + nettoyerNoms(x[0].slice(5)); x[1] = nettoyerFacultatif(x[1], 28, 41, 42); }
    if (code === 'TD1') { x[2] = nettoyerNoms(x[2]); x[0] = nettoyerFacultatif(x[0], 15, 29, 29).slice(0, 30); }
    if (code === 'CNI_ANCIENNE') { x[0] = x[0].slice(0, 5) + nettoyerNoms(x[0].slice(5, 30)) + x[0].slice(30); x[1] = x[1].slice(0, 13) + nettoyerNoms(x[1].slice(13, 27)) + x[1].slice(27); }
    return x;
  }
  function evaluer(code, lignes) {
    const f = FORMATS[code], compteur = { n: 0 };
    const corr = nettoyerRemplissage(code, lignes.map((l, i) => corriger(l, f.motifs[i], compteur)));
    if (code === 'TD3' && corr[0][0] === '<') corr[0] = 'P' + corr[0].slice(1);
    if (code === 'TD1' && corr[0][0] === '<') corr[0] = 'I' + corr[0].slice(1);
    if (code === 'CNI_ANCIENNE' && /^[<I1][<D]/.test(corr[0])) corr[0] = 'ID' + corr[0].slice(2);
    const r = f.decoder(corr);
    // Un contrôle ne compte que si les données contrôlées sont plausibles.
    const c = r.champs;
    r.controles.forEach(k => {
      if (k.libelle === 'Date de naissance' && !c.naissance) k.ok = false;
      if (k.libelle === "Date d'expiration" && !c.expiration) k.ok = false;
      if (k.libelle === 'Numéro') {
        const forme = code === 'CNI_ANCIENNE' ? /^\d{4}[0-9A-Z]{3}\d{5}$/ : /^[0-9A-Z]{6,9}$/;
        const brut = code === 'TD1' ? corr[0].slice(5, 14) : code === 'TD3' ? corr[1].slice(0, 9) : corr[1].slice(0, 12);
        if (!forme.test(brut.replace(/<+$/, '')) || brut[0] === '<') k.ok = false;
      }
    });
    const ok = r.controles.filter(k => k.ok).length;
    const essentiels = r.controles.filter(k => ['Numéro', 'Date de naissance', "Date d'expiration"].includes(k.libelle));
    r.essentielsOk = essentiels.every(k => k.ok);
    return Object.assign({ lignes: corr, corrections: compteur.n, ok }, r);
  }
  // Essaie le décalage repéré et ses voisins (±1) ; garde le meilleur nombre de contrôles,
  // à égalité celui qui est le plus proche du décalage repéré.
  function affiner(code, brutes, decalages) {
    const f = FORMATS[code];
    let meilleur = null;
    const essais = decalages.map(d => d === null ? [0] : [d, d - 1, d + 1]);
    const parcourir = (i, choix, ecart) => {
      if (i === brutes.length) {
        const r = evaluer(code, brutes.map((l, k) => decaler(l, choix[k], f.longueur)));
        const score = r.ok * 10 - ecart;
        if (!meilleur || score > meilleur.score) meilleur = Object.assign(r, { score, decalages: choix });
        return;
      }
      essais[i].forEach((d, j) => parcourir(i + 1, choix.concat([d]), ecart + (j ? 1 : 0)));
    };
    parcourir(0, [], 0);
    return meilleur;
  }

  function chercher(texteOcr) {
    const lignes = texteOcr.split(/\n+/).map(nettoyer).filter(l => l.length >= 15);
    const candidats = [];
    lignes.forEach((l, i) => {
      const x = enChiffres(l);
      let m;
      const enLettres = t => t.replace(/[0-9]/g, c => VERS_LETTRE[c] || c);
      const ajouter = (code, pos, idx) => {
        const n = FORMATS[code].longueur, d2 = pos - idx;
        if (code === 'TD1' && i >= 1 && i + 1 < lignes.length) {
          const l2 = decaler(l, d2, n);
          candidats.push(['TD1', [lignes[i - 1], l, lignes[i + 1]], [decalageEmetteur(lignes[i - 1], l2.slice(15, 18), 0), d2, null]]);
        }
        if (code === 'TD3' && i >= 1) {
          const l2 = decaler(l, d2, n);
          candidats.push(['TD3', [lignes[i - 1], l], [decalageEmetteur(lignes[i - 1], l2.slice(10, 13), 0), d2]]);
        }
      };
      // Bloc complet « naissance clé sexe expiration clé » :
      // TD1 → position 0 de la ligne 2 (suivi de la nationalité) ; TD3 → position 13 (précédé de la nationalité).
      const re = /(\d{6})([0-9<])([MFX<])(\d{6})([0-9<])/g;
      while ((m = re.exec(x))) {
        const apres = enLettres(l.slice(m.index + 15, m.index + 18)), avant = enLettres(l.slice(Math.max(0, m.index - 3), m.index));
        if (/^[A-Z<]{3}$/.test(apres) && m.index <= 6) ajouter('TD1', 0, m.index);
        if (/^[A-Z<]{1,3}$/.test(avant) && m.index >= 8) ajouter('TD3', 13, m.index);
      }
      // Repères de secours quand la date de naissance est tronquée ou mal lue.
      const td1b = /([MFX<])(\d{6})([0-9<])([A-Z]{3})/.exec(x);
      if (td1b && td1b.index <= 8) ajouter('TD1', 7, td1b.index);
      const td3b = /([A-Z<]{3})(\d{6})([0-9<])([MFX<])/.exec(x);
      if (td3b && td3b.index >= 6) ajouter('TD3', 10, td3b.index);
      // CNI ancienne : « naissance clé sexe clé-globale » en fin de ligne 2 (positions 27 à 35).
      const fin = /(\d{6})(\d)([MF])(\d)<*$/.exec(x);
      if (fin && i >= 1) {
        const d2 = 27 - fin.index;
        const d1 = decalageEmetteur(lignes[i - 1].replace(/^1D/, 'ID'), 'FRA', 0);
        candidats.push(['CNI_ANCIENNE', [lignes[i - 1], l], [d1, d2]]);
      }
    });
    let meilleur = null;
    for (const [code, brutes, decalages] of candidats) {
      const r = affiner(code, brutes, decalages);
      const res = Object.assign({ format: code, libelle: FORMATS[code].libelle, brutes }, r);
      res.score = r.ok / r.controles.length;
      if (!meilleur || res.score > meilleur.score) meilleur = res;
    }
    return meilleur;
  }

  g.MRZ = { cle, chercher, nettoyer, FORMATS };
})(typeof window !== 'undefined' ? window : globalThis);
