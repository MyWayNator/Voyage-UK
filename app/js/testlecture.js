// Mode test de lecture : ce que le prof a corrigé, décrit SANS aucune valeur (ni nom, ni date, ni numéro).
// Sert à régler la lecture sur de vraies pièces, depuis le mode démonstration ; rien n'est enregistré.

const sansAcc = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const PONCT = [['-', 'tiret'], [' ', 'espace'], [',', 'virgule'], ["'", 'apostrophe'], ['’', 'apostrophe'], ['.', 'point']];

function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const compte = (t, c) => t.split(c).length - 1;
const estDate = t => /^\d{4}-\d{2}-\d{2}$/.test(t);

/**
 * Nature de la correction entre la valeur lue et la valeur validée, sans les valeurs :
 * null si rien n'a changé, sinon une liste (« casse », « accent », « tiret en plus »…) et les longueurs.
 */
export function ecart(lu, valide) {
  lu = String(lu ?? '').trim(); valide = String(valide ?? '').trim();
  if (lu === valide) return null;
  if (!lu) return { quoi: ['non lu, saisi à la main'] };
  if (!valide) return { quoi: ['lu à tort, effacé'] };
  if (estDate(lu) && estDate(valide)) {
    const [a, b] = [lu.split('-'), valide.split('-')];
    return { quoi: ['date corrigée : ' + ['année', 'mois', 'jour'].filter((_, i) => a[i] !== b[i]).join(', ')] };
  }
  const quoi = [];
  if (lu.toLowerCase() === valide.toLowerCase()) return { quoi: ['casse'] };
  if (sansAcc(lu) === sansAcc(valide)) return { quoi: ['accent'] };
  if (sansAcc(lu).toLowerCase() === sansAcc(valide).toLowerCase()) return { quoi: ['casse', 'accent'] };
  for (const [c, nom] of PONCT) {
    const n = compte(valide, c) - compte(lu, c);
    if (n > 0) quoi.push(`manque : ${nom} (${n})`); else if (n < 0) quoi.push(`en trop : ${nom} (${-n})`);
  }
  const mots = t => sansAcc(t).toUpperCase().split(/[\s,]+/).filter(Boolean);
  const ml = mots(lu), mv = mots(valide);
  if (mv.length > ml.length && ml.every(m => mv.includes(m))) quoi.push(`mot(s) manquant(s) : ${mv.length - ml.length}${mv.indexOf(ml[0]) > 0 ? ' (au début)' : ' (à la fin)'}`);
  else if (ml.length > mv.length && mv.every(m => ml.includes(m))) quoi.push(`mot(s) en trop : ${ml.length - mv.length}${ml.indexOf(mv[0]) > 0 ? ' (au début)' : ' (à la fin)'}`);
  else {
    const nl = sansAcc(lu).toUpperCase().replace(/[^A-Z0-9]/g, ''), nv = sansAcc(valide).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (nl !== nv) {
      const d = distance(nl, nv);
      if (d > Math.max(nl.length, nv.length) / 2) quoi.push('valeur tout autre (autre ligne prise ?)');
      else {
        if (nv.length > nl.length) quoi.push(`lettre(s) en moins : ${nv.length - nl.length}`);
        if (nl.length > nv.length) quoi.push(`lettre(s) en trop : ${nl.length - nv.length}`);
        const sub = d - Math.abs(nv.length - nl.length);
        if (sub > 0) quoi.push(`lettre(s) différente(s) : ${sub}`);
      }
    }
  }
  const lettres = t => sansAcc(t).replace(/[^\p{L}]/gu, ''), accents = t => [...t].filter(c => sansAcc(c) !== c).length;
  if (lettres(lu) !== lettres(valide) && lettres(lu).toUpperCase() === lettres(valide).toUpperCase()) quoi.push('casse');
  if (accents(lu) !== accents(valide)) quoi.push('accent');
  if (!quoi.length) quoi.push('autre');
  return { quoi, longueurs: [lu.length, valide.length] };
}

/** Écarts champ par champ (seulement les champs corrigés). */
export function ecarts(lus, valides, cles) {
  const r = {};
  for (const k of cles) { const e = ecart(lus[k], valides[k]); if (e) r[k] = e; }
  return r;
}

/** Navigateur et appareil, d'après l'identification du navigateur (aucune donnée personnelle). */
export function navigateur(ua = navigator.userAgent) {
  const v = re => (ua.match(re) || [])[1] || '';
  const nav = /Edg(?:A|iOS)?\//.test(ua) ? `Edge ${v(/Edg(?:A|iOS)?\/(\d+)/)}`
    : /SamsungBrowser\//.test(ua) ? `Samsung Internet ${v(/SamsungBrowser\/(\d+)/)}`
    : /OPR\//.test(ua) ? `Opera ${v(/OPR\/(\d+)/)}`
    : /CriOS\//.test(ua) ? `Chrome (iOS) ${v(/CriOS\/(\d+)/)}`
    : /FxiOS\//.test(ua) ? `Firefox (iOS) ${v(/FxiOS\/(\d+)/)}`
    : /Firefox\//.test(ua) ? `Firefox ${v(/Firefox\/(\d+)/)}`
    : /Chrome\//.test(ua) ? `Chrome ${v(/Chrome\/(\d+)/)}`
    : /Safari\//.test(ua) ? `Safari ${v(/Version\/([\d.]+)/)}` : 'autre';
  const tactile = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1;
  const sys = /iPhone/.test(ua) ? `iPhone (iOS ${v(/OS (\d+[_\d]*)/).replace(/_/g, '.')})`
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && tactile) ? `iPad (iOS ${v(/OS (\d+[_\d]*)/).replace(/_/g, '.') || '?'})`
    : /Android/.test(ua) ? `Android ${v(/Android (\d+)/)}`
    : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '?';
  return { navigateur: nav.trim(), appareil: sys };
}
