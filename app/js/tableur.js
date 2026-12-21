// Fichier tableur .xlsx minimal, fabriqué dans le navigateur, sans bibliothèque :
// une feuille, la première ligne en gras, figée, avec filtre automatique.
// Un .xlsx est une archive zip de quelques fichiers XML ; ici, archive sans compression.

const enc = new TextEncoder();
const xml = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const colonne = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };

let tableCrc = null;
function crc32(o) {
  if (!tableCrc) tableCrc = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  let c = 0xFFFFFFFF;
  for (const b of o) c = tableCrc[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/** Archive zip sans compression : fichiers [{ nom, texte } ou { nom, octets }] → Uint8Array. */
export function zip(fichiers) {
  const morceaux = [], central = [];
  let pos = 0;
  for (const f of fichiers) {
    const nom = enc.encode(f.nom), data = f.octets ? new Uint8Array(f.octets) : enc.encode(f.texte), crc = crc32(data);
    const tete = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, 0, 2], [12, 0x21, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, nom.length, 2], [28, 0, 2]]
      .forEach(([o, v, n]) => n === 4 ? tete.setUint32(o, v, true) : tete.setUint16(o, v, true));
    const c = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, 0, 2], [14, 0x21, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4],
      [28, nom.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, pos, 4]]
      .forEach(([o, v, n]) => n === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
    morceaux.push(new Uint8Array(tete.buffer), nom, data);
    central.push(new Uint8Array(c.buffer), nom);
    pos += 30 + nom.length + data.length;
  }
  const taille = central.reduce((t, m) => t + m.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [8, fichiers.length, 2], [10, fichiers.length, 2], [12, taille, 4], [16, pos, 4]]
    .forEach(([o, v, n]) => n === 4 ? fin.setUint32(o, v, true) : fin.setUint16(o, v, true));
  const tout = [...morceaux, ...central, new Uint8Array(fin.buffer)];
  const sortie = new Uint8Array(tout.reduce((t, m) => t + m.length, 0));
  let k = 0; for (const m of tout) { sortie.set(m, k); k += m.length; }
  return sortie;
}

/**
 * Classeur d'une feuille. titres : ['N°', 'Nom'…] ; lignes : tableaux de valeurs (nombre → cellule numérique, sinon texte) ;
 * largeurs : largeur de chaque colonne (en caractères).
 */
export function classeur({ feuille = 'Feuille1', titres, lignes, largeurs = [] }) {
  const cellule = (v, l, c, style = 0) => {
    const ref = colonne(c) + (l + 1), s = style ? ` s="${style}"` : '';
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${s}><v>${v}</v></c>`;
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  };
  const rangs = [titres, ...lignes].map((r, l) => `<row r="${l + 1}">${r.map((v, c) => cellule(v, l, c, l === 0 ? 1 : 0)).join('')}</row>`).join('');
  const derniere = colonne(titres.length - 1) + (lignes.length + 1);
  const cols = titres.map((t, i) => `<col min="${i + 1}" max="${i + 1}" width="${largeurs[i] || Math.max(10, String(t).length + 2)}" customWidth="1"/>`).join('');
  const NS = 'http://schemas.openxmlformats.org';
  return zip([
    { nom: '[Content_Types].xml', texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { nom: '_rels/.rels', texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { nom: 'xl/workbook.xml', texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="${xml(feuille).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xml(feuille).slice(0, 31)}'!$A$1:$${colonne(titres.length - 1)}$${lignes.length + 1}</definedName></definedNames></workbook>` },
    { nom: 'xl/_rels/workbook.xml.rels', texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { nom: 'xl/styles.xml', texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
    { nom: 'xl/worksheets/sheet1.xml', texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rangs}</sheetData><autoFilter ref="A1:${derniere}"/></worksheet>` }
  ]);
}
