/*
 * Rapprochement entre la MRZ (sûre, contrôlée par les chiffres de contrôle, mais sans accents
 * et parfois tronquée) et le texte imprimé lu par PP-OCR (complet, avec accents, tirets et casse,
 * mais sans garantie).
 *
 * Règle : une valeur imprimée n'est retenue que si elle est compatible avec la MRZ.
 * Chaque champ reçoit un état :
 *   'vert'   : confirmé (MRZ contrôlée, et imprimé concordant le cas échéant)
 *   'orange' : à vérifier d'un coup d'œil (accent douteux, complément non contrôlable…)
 *   'rouge'  : manquant ou contradictoire, à saisir ou corriger
 */
(function (racine) {
  'use strict';

  // ---------- outils ----------
  const sansAccent = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const cle = s => sansAccent(s).toUpperCase().replace(/Œ/g, 'OE').replace(/Æ/g, 'AE').replace(/[^A-Z]/g, '');
  const ACCENTUEES = /[À-ÖØ-öø-ÿŒœ]/;

  function distance(a, b) {
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  }

  /** Lettres douteuses d'un extrait : faible confiance, ou alternative qui est la même lettre avec un autre accent. */
  function lettresDouteuses(caracteres) {
    const out = [];
    for (const k of caracteres || []) {
      if (!/\p{L}/u.test(k.c)) continue;
      const memeBase = k.alt && /\p{L}/u.test(k.alt) && cle(k.alt) === cle(k.c) && k.alt !== k.c;
      if (k.p < 0.85 || (memeBase && k.palt > 0.08)) out.push({ lettre: k.c, autre: memeBase ? k.alt : null, p: k.p });
    }
    return out;
  }

  // Une ligne OCR découpée en mots, en gardant la position de chaque mot (pour restituer
  // l'orthographe exacte entre le premier et le dernier mot retenus : tirets, espaces, apostrophes).
  function mots(ligne) {
    const out = [], re = /[\p{L}'’-]+/gu;
    let m;
    while ((m = re.exec(ligne.texte))) out.push({ t: m[0], debut: m.index, fin: m.index + m[0].length });
    return out;
  }
  const extrait = (ligne, debut, fin) => ({
    texte: ligne.texte.slice(debut, fin).replace(/^[\s,;:'’-]+|[\s,;:'’-]+$/g, ''),
    caracteres: (ligne.caracteres || []).slice(debut, fin)
  });

  /** Lignes OCR exploitables : on écarte les lignes de MRZ. */
  const lignesImprimees = lignes => lignes.filter(l => !/<{2,}/.test(l.texte) && !/^[A-Z0-9<]{25,}$/.test(l.texte.replace(/\s/g, '')));

  // ---------- nom ----------
  function chercherNom(lignes, nomMrz) {
    const cible = cle(nomMrz);
    if (!cible) return null;
    let exact = null, approche = null;
    for (const l of lignes) {
      const w = mots(l);
      for (let i = 0; i < w.length; i++) for (let j = i; j < Math.min(w.length, i + 6); j++) {
        const ex = extrait(l, w[i].debut, w[j].fin), k = cle(ex.texte);
        if (k === cible) {
          const doute = lettresDouteuses(ex.caracteres);
          if (!exact || doute.length < exact.doute.length || (doute.length === exact.doute.length && l.score > exact.score))
            exact = Object.assign(ex, { doute, score: l.score, ligne: l });
        } else if (cible.length >= 5) {
          const d = distance(k, cible);
          if (d <= Math.max(1, Math.floor(cible.length / 8)) && (!approche || d < approche.d)) approche = Object.assign(ex, { d, ligne: l });
        }
      }
    }
    return exact ? Object.assign(exact, { exact: true }) : approche ? Object.assign(approche, { exact: false }) : null;
  }

  // ---------- prénoms ----------
  // Cherche une suite de mots dont la clé égale (ou, si la MRZ est tronquée, commence par)
  // la clé des prénoms de la MRZ. En cas de troncature, on prend la ligne jusqu'au bout.
  function chercherPrenoms(lignes, prenomsMrz, tronques) {
    const cible = cle(prenomsMrz);
    if (!cible) return null;
    let best = null;
    for (const l of lignes) {
      const w = mots(l);
      for (let i = 0; i < w.length; i++) {
        for (let j = i; j < w.length; j++) {
          const ex = extrait(l, w[i].debut, w[j].fin), k = cle(ex.texte);
          // la MRZ de l'ancienne CNI ne garde que les prénoms qui tiennent en entier : l'imprimé peut en avoir plus,
          // même quand la zone n'a pas l'air pleine. Une suite qui commence par les prénoms de la MRZ et va
          // jusqu'au bout de la ligne est donc acceptée (complétée), après une correspondance exacte.
          const exact = k === cible && !tronques;
          const ok = exact || (k.startsWith(cible) && j === w.length - 1 && (tronques || k.length > cible.length));
          if (!ok) continue;
          const doute = lettresDouteuses(ex.caracteres);
          const cand = Object.assign(ex, { doute, complete: k.length > cible.length, score: l.score, ligne: l });
          // suite après les prénoms de la MRZ : d'autres prénoms (lettres, virgules, tirets) et pas un intitulé voisin
          const suite = ex.texte.replace(/^.*?$/s, t => { let n = 0, i = 0; const c = [...t]; while (i < c.length && n < cible.length) { n += cle(c[i]).length; i++; } return c.slice(i).join(''); });
          const autresPrenoms = /^[\s,]*[\p{L}'’-]+([\s,]+[\p{L}'’-]+)*$/u.test(suite) && !/\b(sexe|sex|n[ée]e?|nationalit\w*|date|lieu|taille|signature)\b/i.test(sansAccent(suite));
          cand.autresPrenoms = cand.complete && autresPrenoms;
          const rang = x => (x.complete ? (x.autresPrenoms || tronques ? -1 : 1) : 0);
          if (!best || rang(cand) < rang(best) || (rang(cand) === rang(best) && (doute.length < best.doute.length || (doute.length === best.doute.length && cand.texte.length > best.texte.length)))) best = cand;
        }
      }
    }
    return best;
  }

  /**
   * Prénoms lus collés (« LOUISEMANONELEONORE ») : la lecture a perdu les virgules et les espaces.
   * La MRZ donne la longueur de chaque prénom : une virgule est remise à chaque frontière où elle manque,
   * et après le dernier prénom de la MRZ si l'imprimé continue (prénoms coupés dans la MRZ).
   * Virgule suivie d'une espace ou non : comme les autres virgules lues dans le même texte ; sans autre virgule
   * pour le dire, virgule seule (cas des anciennes CNI imprimées « LOUISE,MANON »), à vérifier sur la pièce.
   * Renvoie { texte, rétablie } ; un trait d'union ou une espace déjà lus sont gardés.
   */
  function reseparer(texte, prenomsMrz) {
    const virgules = String(texte).match(/,\s?/g) || [];
    const sep = virgules.length && virgules.filter(v => v === ', ').length > virgules.length / 2 ? ', ' : ',';
    const longueurs = String(prenomsMrz || '').split(/\s+/).filter(Boolean).map(w => cle(w).length).filter(Boolean);
    if (!longueurs.length) return { texte, retablie: false };
    const bornes = new Set(); let t = 0;
    for (const l of longueurs) { t += l; bornes.add(t); }
    let out = '', n = 0, retablie = false;
    const car = [...texte];
    car.forEach((ch, i) => {
      out += ch;
      n += cle(ch).length;
      const suivant = car[i + 1];
      if (bornes.has(n) && suivant && cle(suivant).length && /\p{L}/u.test(ch)) { out += sep; retablie = true; bornes.delete(n); }
      else if (bornes.has(n)) bornes.delete(n);
    });
    return { texte: out, retablie };
  }

  // ---------- dates ----------
  const MOIS = { JAN: 1, JANV: 1, FEV: 2, FEVR: 2, FEB: 2, MAR: 3, MARS: 3, AVR: 4, APR: 4, MAI: 5, MAY: 5, JUN: 6, JUIN: 6,
    JUL: 7, JUIL: 7, AOU: 8, AOUT: 8, AUG: 8, SEP: 9, SEPT: 9, OCT: 10, NOV: 11, DEC: 12 };
  function datesDe(texte) {
    const out = [], ok = (j, m) => m >= 1 && m <= 12 && j >= 1 && j <= 31;
    let m;
    const re1 = /(?<!\d)(\d{2})\s*[.\/-]?\s*(\d{2})\s*[.\/-]?\s*((?:19|20)\d{2})(?!\d)/g;
    while ((m = re1.exec(texte))) if (ok(+m[1], +m[2])) out.push({ iso: `${m[3]}-${m[2]}-${m[1]}`, index: m.index });
    const re2 = /(?<!\d)(\d{1,2})\s+([A-Za-zÉÛéû]{3,5})[A-Za-z./]*\s+((?:19|20)\d{2})/g;
    while ((m = re2.exec(texte))) {
      const mo = MOIS[cle(m[2])];
      if (mo && ok(+m[1], mo)) out.push({ iso: `${m[3]}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}`, index: m.index });
    }
    return out.sort((a, b) => a.index - b.index);
  }
  /** Date située sur la ligne du libellé (après lui) ou sur la ligne suivante. */
  function dateApres(lignes, libelle) {
    for (let i = 0; i < lignes.length; i++) {
      const m = lignes[i].texte.match(libelle);
      if (!m) continue;
      const suite = datesDe(lignes[i].texte.slice(m.index));
      if (suite.length) return suite[0].iso;
      if (i + 1 < lignes.length) { const d = datesDe(lignes[i + 1].texte); if (d.length) return d[0].iso; }
    }
    return null;
  }
  const ajouterAns = (iso, n) => `${+iso.slice(0, 4) + n}${iso.slice(4)}`;
  const veille = iso => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
  /** Durée de validité (5, 10 ou 15 ans) qui relie une délivrance à une expiration (même jour ou veille), ou 0. */
  const dureeValidite = (deliv, exp) => [5, 10, 15].find(n => { const f = ajouterAns(deliv, n); return f === exp || veille(f) === exp; }) || 0;
  const LIBELLE_DELIVRANCE = /d[ée]l[il1]vr|date of issue|date de d[ée]l/i;
  /**
   * Date de délivrance (passeport, CNI nouveau modèle) : lue après son libellé, et contrôlée par l'expiration de la MRZ
   * (expiration = délivrance + 5, 10 ou 15 ans, même jour ou veille). Sans libellé lisible, la seule date imprimée
   * qui tombe juste est proposée.
   */
  function delivrancePiece(lignes, toutes, exp, naissance) {
    const lue = dateApres(lignes, LIBELLE_DELIVRANCE);
    if (!exp) return lue ? { valeur: lue, etat: 'orange', note: 'Lue sur la pièce, non contrôlable (expiration inconnue) : vérifier' } : null;
    if (lue && dureeValidite(lue, exp)) return { valeur: lue, etat: 'vert', note: `Cohérente avec l'expiration (${dureeValidite(lue, exp)} ans)` };
    const candidats = toutes.filter(d => d !== naissance && d < exp && dureeValidite(d, exp));
    if (candidats.length === 1) return { valeur: candidats[0], etat: lue ? 'orange' : 'vert', note: lue ? `Date lue près du libellé incohérente : retenue celle qui correspond à l'expiration (${dureeValidite(candidats[0], exp)} ans), à vérifier` : `Seule date imprimée cohérente avec l'expiration (${dureeValidite(candidats[0], exp)} ans)` };
    if (lue) return { valeur: lue, etat: 'orange', note: 'Incohérente avec la date d\'expiration : vérifier sur la pièce' };
    return null;
  }

  // ---------- nom d'usage ----------
  // Ligne « Nom d'usage » des CNI et passeports, éventuellement précédée d'une mention (mariage, divorce, veuvage).
  // Sources (recherche du 15/12/2026) : service-public.gouv.fr F868, référentiel d'identitovigilance (RNIV) ;
  // aucune liste officielle des abréviations : celles vues sur des titres sont reconnues, avec ou sans point ni espace.
  // Même liste que MENTION_USAGE de app/js/regles.js (ce fichier ne peut pas l'importer).
  const MENTION_USAGE = /^\s*(?:(?:[ÉE]POU(?:X|SE)|DIVORC[ÉE]E?)(?:\s+(?:DE|D['’])\s*|\.\s*|\s+)|(?:[ÉE]PSE|[ÉE]PS|[ÉE]P|DIV|VVE|VEUVE|VEUF|USAGE)(?:\.\s*|\s+))(?=\p{L})/iu;
  const LIBELLE_USAGE = /NOM\s*D\W?\s*USAGE|N0M\s*D\W?\s*USAGE/i;
  // mots de l'intitulé bilingue (« Usual name », « Alternate name »), même mal lus
  const MOTS_INTITULE = ['USUAL', 'NAME', 'NAMES', 'ALTERNATE', 'ALTERNATIVE', 'SURNAME', 'NOM', 'DUSAGE', 'USAGE'];
  const motIntitule = m => {
    const k = cle(m).replace(/RN/g, 'M').replace(/VV/g, 'W');   // « narne » → NAME
    if (k.length < 3) return false;
    if (MOTS_INTITULE.some(x => distance(k, x) <= (x.length >= 7 ? 2 : 1))) return true;
    // mots collés par l'OCR (« Alternatelname », « Usualname ») ; casse ignorée, comme le reste
    return /^(ALTERN|USUA)/.test(k) || (k.length > 5 && /N[A-Z]?ME?S?$/.test(k) && /^(ALT|USU|SUR)/.test(k));
  };
  const AUTRE_LIBELLE = /^(PR[ÉE]NOM|GIVEN|SEXE|SEX\b|N[ÉE]\(?E?\)?\s|DATE|LIEU|NATIONALIT|TAILLE|SIGNATURE|DOMICILE|ADRESSE|N°|NUM[ÉE]RO|CARTE|R[ÉE]PUBLIQUE)/i;
  const boiteDe = l => {
    if (!l.boite) return null;
    const xs = l.boite.map(q => q[0]), ys = l.boite.map(q => q[1]);
    return { x: Math.min(...xs), y: Math.min(...ys), h: Math.max(...ys) - Math.min(...ys) };
  };
  /**
   * Nom d'usage imprimé, gardé tel qu'il apparaît (casse, accents, tirets, mention « ép. » comprise).
   * Repéré par sa place : suite de la ligne « Nom d'usage », sinon ligne juste en dessous (alignée à gauche),
   * sinon une ligne qui commence par une mention (« ép. DURAND » sous le nom des anciennes CNI).
   * Non contrôlable par la MRZ : toujours à vérifier.
   */
  function nomUsagePiece(lignes, nomMrz) {
    const propre = t => String(t || '').replace(/^[\s:\/,.\-|]+|[\s:\/,|]+$/g, '').replace(/\s{2,}/g, ' ').trim();
    // retire les mots de l'intitulé (en tête et en fin) ; garde le reste tel quel
    const sansIntitule = t => {
      let mots = propre(t).split(/\s+/).filter(Boolean);
      const decoupe = m => m.split(/[\/|]/).filter(Boolean);
      mots = mots.flatMap(m => /[\/|]/.test(m) ? decoupe(m) : [m]);
      while (mots.length && (motIntitule(mots[0]) || /^\(?\d+\)?$/.test(mots[0]))) mots.shift();
      while (mots.length && motIntitule(mots[mots.length - 1])) mots.pop();
      return propre(mots.join(' '));
    };
    const valable = t => {
      if (!t || !/\p{L}{2}/u.test(t) || /\d{2}/.test(t) || AUTRE_LIBELLE.test(t) || LIBELLE_USAGE.test(t)) return false;
      const sans = t.replace(MENTION_USAGE, '');
      if (sans.split(/\s+/).every(motIntitule)) return false;
      return cle(sans) !== cle(nomMrz || '') && cle(sans).length >= 2;
    };
    for (let i = 0; i < lignes.length; i++) {
      const t = lignes[i].texte, m = t.match(LIBELLE_USAGE);
      if (!m) continue;
      // 1. même ligne, après l'intitulé
      const reste = sansIntitule(t.slice(m.index + m[0].length));
      if (valable(reste)) return { texte: reste, ligne: lignes[i] };
      // 2. ligne juste en dessous, alignée à gauche sur l'intitulé (positions connues), sinon la suivante
      const b = boiteDe(lignes[i]);
      let dessous = null;
      if (b) {
        dessous = lignes.filter(l => l !== lignes[i] && boiteDe(l)).map(l => ({ l, q: boiteDe(l) }))
          .filter(({ q }) => q.y > b.y + b.h * 0.5 && q.y < b.y + b.h * 4 && Math.abs(q.x - b.x) < Math.max(b.h * 3, 40))
          .sort((u, v) => u.q.y - v.q.y)[0];
        dessous = dessous && dessous.l;
      } else dessous = lignes[i + 1];
      if (dessous) { const v = sansIntitule(dessous.texte); if (valable(v)) return { texte: v, ligne: dessous }; }
    }
    // 3. ligne qui commence par une mention (« ép. DURAND », « Vve Petit »)
    for (const l of lignes) {
      const v = propre(l.texte);
      if (MENTION_USAGE.test(v) && valable(v)) return { texte: v, ligne: l };
    }
    return null;
  }

  // ---------- rapprochement ----------
  /**
   * mrz : résultat de FastMRZ (type, valide, controles, champs)
   * lignesOcr : lignes PP-OCR de toutes les faces de la même pièce
   * Renvoie { champs: {nom, prenoms, …: {valeur, etat, source, note}}, stats }
   */
  function rapprocher(mrz, lignesOcr) {
    const lignes = lignesImprimees(lignesOcr || []);
    const c = mrz.champs, ctl = {};
    for (const k of mrz.controles) ctl[k.libelle] = k.ok;
    const F = {}, stats = {};
    const champ = (nom, valeur, etat, source, note = '') => { F[nom] = { valeur, etat, source, note }; };

    // Nom
    const n = chercherNom(lignes, c.nom);
    if (n && n.exact) {
      champ('nom', n.texte, n.doute.length ? 'orange' : 'vert', 'MRZ + imprimé',
        n.doute.length ? `Lettre(s) à vérifier : ${n.doute.map(d => d.autre ? `${d.lettre} ou ${d.autre}` : d.lettre).join(', ')}` : '');
      stats.nom = n.doute.length ? 'exact, accent douteux' : 'exact';
    } else if (n) {
      champ('nom', c.nom, 'orange', 'MRZ', `Imprimé lu « ${n.texte} » (approchant) : vérifier accents et tirets`);
      stats.nom = 'approchant';
    } else {
      champ('nom', c.nom, 'orange', 'MRZ', 'Non retrouvé dans l\'imprimé : vérifier accents et tirets');
      stats.nom = 'non retrouvé';
    }
    // ligne de la pièce d'où vient la valeur (pour en afficher l'extrait agrandi)
    F.nom.ligne = n ? n.ligne : null;
    if (c.nomTronque) { F.nom.etat = 'orange'; F.nom.note = (F.nom.note ? F.nom.note + ' ; ' : '') + 'Nom possiblement coupé dans la MRZ'; }

    // Prénoms
    const p = chercherPrenoms(lignes, c.prenoms, !!c.prenomsTronques);
    if (p) {
      const notes = [];
      const r = reseparer(p.texte, c.prenoms);
      if (r.retablie) { p.texte = r.texte; notes.push('Prénoms lus collés : virgules rétablies d\'après la MRZ, à vérifier sur la pièce (virgule suivie d\'une espace ou non)'); }
      if (p.complete) notes.push('Prénoms en plus de ceux de la MRZ, complétés depuis l\'imprimé : la fin n\'est pas contrôlable par la MRZ, à vérifier sur la pièce');
      if (p.doute.length) notes.push(`Lettre(s) à vérifier : ${p.doute.map(d => d.autre ? `${d.lettre} ou ${d.autre}` : d.lettre).join(', ')}`);
      champ('prenoms', p.texte, notes.length ? 'orange' : 'vert', 'MRZ + imprimé', notes.join(' ; '));
      stats.prenoms = p.complete ? 'complétés' : (p.doute.length ? 'exacts, accent douteux' : 'exacts');
    } else {
      champ('prenoms', c.prenoms, c.prenomsTronques ? 'rouge' : 'orange', 'MRZ',
        c.prenomsTronques ? 'Prénoms coupés dans la MRZ et non retrouvés dans l\'imprimé : à compléter' : 'Non retrouvés dans l\'imprimé : vérifier accents');
      stats.prenoms = 'non retrouvés';
    }
    F.prenoms.ligne = p ? p.ligne : null;
    stats.accents = ACCENTUEES.test((F.nom.valeur || '') + (F.prenoms.valeur || ''));

    // Nom d'usage (épouse, veuve…) : imprimé seulement
    const u = nomUsagePiece(lignes, c.nom);
    if (u) { champ('nomUsage', u.texte, 'orange', 'Imprimé', 'Lu dans l\'imprimé, non contrôlé par la MRZ : à vérifier sur la pièce'); F.nomUsage.ligne = u.ligne; stats.nomUsage = 'lu'; }

    // Champs MRZ purs
    champ('sexe', c.sexe, 'vert', 'MRZ');
    champ('nationalite', c.nationalite, 'vert', 'MRZ');
    champ('numero', c.numero, ctl['Numéro'] ? 'vert' : 'rouge', 'MRZ', ctl['Numéro'] ? '' : 'Chiffre de contrôle faux : à corriger');

    // Dates imprimées
    const toutes = [...new Set(lignes.flatMap(l => datesDe(l.texte).map(d => d.iso)))];
    stats.datesImprimees = toutes.length;

    if (c.naissance) {
      const vu = toutes.includes(c.naissance);
      champ('naissance', c.naissance, ctl['Date de naissance'] ? 'vert' : 'rouge', vu ? 'MRZ + imprimé' : 'MRZ',
        ctl['Date de naissance'] ? '' : 'Chiffre de contrôle faux : à corriger');
      stats.naissance = vu ? 'confirmée' : 'MRZ seule';
    } else { champ('naissance', null, 'rouge', '—', 'Illisible'); stats.naissance = 'illisible'; }

    if (mrz.type === 'FRCNI') {
      // Ancienne CNI : l'expiration n'est pas dans la MRZ. On la lit au verso et on la contrôle.
      const deliv = dateApres(lignes, /d[ée]l[il1]vr[ée]e?\s*le/i);
      let exp = dateApres(lignes, /val[a-z1]{0,3}ble|jusqu/i);
      // Seconde voie (libellé mal lu) : une date imprimée exactement 10 ou 15 ans après la délivrance.
      if (!exp && deliv) exp = toutes.find(d => [10, 15].includes(dureeValidite(deliv, d))) || null;
      const notes = [];
      let etat = 'rouge';
      if (exp) {
        etat = 'orange';
        const ans = +exp.slice(0, 4) - (deliv ? +deliv.slice(0, 4) : NaN);
        const coherentDeliv = deliv && [10, 15].includes(dureeValidite(deliv, exp));
        const coherentNumero = deliv && c.delivrance && deliv.slice(0, 7) === c.delivrance;
        if (coherentDeliv && coherentNumero) { etat = 'vert'; notes.push(`Cohérente avec la délivrance (${ans} ans) et avec le numéro de carte`); }
        else if (coherentDeliv) { etat = 'vert'; notes.push(`Cohérente avec la date de délivrance (${ans} ans)`); }
        else notes.push(deliv ? 'Incohérente avec la date de délivrance lue : vérifier' : 'Date de délivrance non lue : vérifier');
        stats.expiration = etat === 'vert' ? 'verso, cohérente' : 'verso, à vérifier';
      } else {
        notes.push('Non lue : photographier le verso (« Carte valable jusqu\'au ») ou saisir');
        stats.expiration = 'non lue';
      }
      champ('expiration', exp, etat, exp ? 'Imprimé (verso)' : '—', notes.join(' ; '));
      if (deliv) {
        const okNum = c.delivrance && deliv.slice(0, 7) === c.delivrance, okExp = exp && [10, 15].includes(dureeValidite(deliv, exp));
        champ('delivrance', deliv, okNum || okExp ? 'vert' : 'orange', 'Imprimé (verso)',
          okNum || okExp ? [okExp ? 'cohérente avec l\'expiration' : '', okNum ? 'avec le numéro de carte' : ''].filter(Boolean).join(', ') : 'Non contrôlable : vérifier sur la pièce');
      }
    } else if (c.expiration) {
      const vu = toutes.includes(c.expiration);
      champ('expiration', c.expiration, ctl["Date d'expiration"] ? 'vert' : 'rouge', vu ? 'MRZ + imprimé' : 'MRZ',
        ctl["Date d'expiration"] ? '' : 'Chiffre de contrôle faux : à corriger');
      stats.expiration = vu ? 'confirmée' : 'MRZ seule';
      const d = delivrancePiece(lignes, toutes, c.expiration, c.naissance);
      if (d) champ('delivrance', d.valeur, d.etat, 'Imprimé', d.note);
      stats.delivrance = d ? d.etat : 'non lue';
    } else { champ('expiration', null, 'rouge', '—', 'Illisible'); stats.expiration = 'illisible'; }

    return { champs: F, stats };
  }

  /** Règle de validité du cahier des charges (3.3). */
  function validite(expirationIso, retourIso, margeMois = 3) {
    if (!expirationIso) return { etat: 'rouge', texte: 'Date d\'expiration inconnue' };
    if (!retourIso) return null;
    if (expirationIso < retourIso) return { etat: 'rouge', texte: 'Expire avant la date de retour' };
    const d = new Date(retourIso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + margeMois);
    if (expirationIso < d.toISOString().slice(0, 10)) return { etat: 'orange', texte: `Expire moins de ${margeMois} mois après le retour` };
    return { etat: 'vert', texte: 'Valable pendant tout le voyage' };
  }

  const api = { rapprocher, validite, datesDe, cle, reseparer, nomUsagePiece };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.Rapprochement = api;
})(typeof window !== 'undefined' ? window : globalThis);
