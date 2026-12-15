/*
 * Lecture de MRZ dans le navigateur.
 *
 * Portage en JavaScript (OpenCV.js) de fastmrz 3.1.1 de Sivakumar Mahalingam,
 * licence Apache 2.0 — https://github.com/sivakumar-mahalingam/fastmrz
 * Le modèle de reconnaissance lib/mrz_rec.onnx provient du même projet.
 *
 * Ajout propre à ce projet : le format de la CNI française ancien modèle
 * (2 lignes × 36, type « FRCNI »), que fastmrz ne gère pas.
 *
 * Utilisation :
 *   const session = await ort.InferenceSession.create(octetsDuModele);
 *   const lecteur = new FastMRZ(cv, ort, session);
 *   const r = await lecteur.lire(matGris);   // null si aucune MRZ
 *   r.type, r.lignes, r.champs, r.controles, r.confiance, r.quads
 */
(function (racine) {
  'use strict';

  // =====================================================================
  //  Outils
  // =====================================================================
  const PI = Math.PI;
  const rad = d => d * PI / 180;
  const deg = r => r * 180 / PI;
  const pmod = (x, m) => ((x % m) + m) % m;              // modulo « Python » (toujours positif)
  const moyenne = a => a.reduce((s, x) => s + x, 0) / a.length;
  const norme = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  // arrondi « Python » (au pair le plus proche pour les .5)
  function pyRound(x) {
    const f = Math.floor(x), d = x - f;
    if (d > 0.5) return f + 1;
    if (d < 0.5) return f;
    return f % 2 === 0 ? f : f + 1;
  }
  const f32 = Math.fround;
  const angleDiff = (a, b) => Math.abs(pmod(a - b + PI / 2, PI) - PI / 2);

  // =====================================================================
  //  Détecteur (detector.py)
  // =====================================================================
  class Detecteur {
    constructor(cv) { this.cv = cv; }

    _redim(gray, cote) {
      const cv = this.cv, h = gray.rows, w = gray.cols;
      const echelle = cote / Math.max(h, w);
      const interp = echelle < 1 ? cv.INTER_AREA : cv.INTER_CUBIC;
      const petit = new cv.Mat();
      cv.resize(gray, petit, new cv.Size(Math.max(1, pyRound(w * echelle)), Math.max(1, pyRound(h * echelle))), 0, 0, interp);
      return [petit, echelle];
    }

    _morpho(src, op, forme, kw, kh) {
      const cv = this.cv, k = cv.getStructuringElement(forme, new cv.Size(kw, kh)), dst = new cv.Mat();
      cv.morphologyEx(src, dst, op, k, new cv.Point(-1, -1), 1, cv.BORDER_CONSTANT, cv.morphologyDefaultBorderValue());
      k.delete();
      return dst;
    }

    _flou(src, kw, kh) {
      const cv = this.cv, dst = new cv.Mat();
      cv.blur(src, dst, new cv.Size(kw, kh), new cv.Point(-1, -1), cv.BORDER_DEFAULT);
      return dst;
    }

    _otsu(mat) {
      const cv = this.cv, tmp = new cv.Mat();
      const t = cv.threshold(mat, tmp, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
      tmp.delete();
      return t;
    }

    /** Boîtes orientées [cx, cy, longueur, hauteur, angle_rad] des lignes de texte. */
    lignesTexte(gray, smear, iso = false) {
      const cv = this.cv;
      const g = new cv.Mat();
      cv.GaussianBlur(gray, g, new cv.Size(3, 3), 0, 0, cv.BORDER_DEFAULT);
      const bh = this._morpho(g, cv.MORPH_BLACKHAT, cv.MORPH_RECT, 19, 19);
      g.delete();
      // normalisation locale du contraste
      const loc = this._flou(bh, 61, 61);
      const b = bh.data, l = loc.data;
      for (let i = 0; i < b.length; i++) {
        const v = f32(f32(b[i]) * 48.0) / f32(l[i] + 12.0);
        b[i] = v >= 255 ? 255 : (v <= 0 ? 0 : Math.trunc(v));
      }
      loc.delete();
      let sm;
      if (iso) {
        const c = this._morpho(bh, cv.MORPH_CLOSE, cv.MORPH_ELLIPSE, smear, smear);
        sm = this._flou(c, 3, 3); c.delete();
      } else {
        const c = this._morpho(bh, cv.MORPH_CLOSE, cv.MORPH_RECT, smear, 1);
        sm = this._flou(c, Math.max(3, Math.floor(smear / 2)) | 1, 1); c.delete();
      }
      bh.delete();
      const s = sm.data;
      let seuil;
      if (iso) {
        const vals = [];
        for (let i = 0; i < s.length; i++) if (s[i] > 8) vals.push(s[i]);
        if (vals.length < 100) { sm.delete(); return []; }
        const m = cv.matFromArray(vals.length, 1, cv.CV_8UC1, vals);
        seuil = this._otsu(m) * 1.15; m.delete();
      } else {
        seuil = this._otsu(sm) * 0.8;
      }
      const bw0 = new cv.Mat(sm.rows, sm.cols, cv.CV_8UC1), d = bw0.data;
      for (let i = 0; i < s.length; i++) d[i] = s[i] > seuil ? 1 : 0;
      sm.delete();
      const bw = iso ? this._morpho(bw0, cv.MORPH_OPEN, cv.MORPH_ELLIPSE, 3, 3)
                     : this._morpho(bw0, cv.MORPH_OPEN, cv.MORPH_RECT, smear, 3);
      bw0.delete();
      const contours = new cv.MatVector(), hier = new cv.Mat();
      cv.findContours(bw, contours, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
      bw.delete(); hier.delete();
      const boites = [];
      for (let i = 0; i < contours.size(); i++) {
        const c = contours.get(i);
        if (c.rows >= 5) {
          const r = cv.minAreaRect(c);
          let bw_ = r.size.width, bh_ = r.size.height, ang = r.angle;
          if (bw_ < bh_) { [bw_, bh_] = [bh_, bw_]; ang += 90.0; }
          ang = pmod(ang + 90.0, 180.0) - 90.0;
          const ok = !(bh_ < 4 || bh_ > 70 || bw_ < 30 || bw_ < 2.5 * bh_) && (iso || Math.abs(ang) <= 30);
          if (ok) boites.push([r.center.x, r.center.y, bw_, bh_, rad(ang)]);
        }
        c.delete();
      }
      contours.delete();
      return this._fusionner(boites).filter(b => b[2] >= 110 && b[2] >= 7.0 * b[3]);
    }

    _pointsBoite(cx, cy, w, h, angDeg) {
      const cv = this.cv;
      return cv.RotatedRect.points({ center: { x: cx, y: cy }, size: { width: w, height: h }, angle: angDeg });
    }

    /** Réunit les morceaux d'une même ligne de texte. */
    _fusionner(boites) {
      const cv = this.cv, n = boites.length;
      if (n < 2 || n > 400) return boites;
      const parent = [...Array(n).keys()];
      const trouver = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
      for (let i = 0; i < n; i++) {
        const [cx, cy, L, H, a] = boites[i], ux = Math.cos(a), uy = Math.sin(a);
        for (let j = i + 1; j < n; j++) {
          const [cx2, cy2, L2, H2, a2] = boites[j], hm = Math.max(H, H2);
          if (Math.min(H, H2) < 0.5 * hm) continue;
          const dx = cx2 - cx, dy = cy2 - cy;
          let le, pe;
          if (L >= L2) { le = dx * ux + dy * uy; pe = -dx * uy + dy * ux; }
          else { const u2x = Math.cos(a2), u2y = Math.sin(a2); le = dx * u2x + dy * u2y; pe = -dx * u2y + dy * u2x; }
          if (Math.abs(pe) > 0.45 * hm + 0.03 * Math.abs(le)) continue;
          if (Math.abs(le) - 0.5 * (L + L2) > 2.5 * hm) continue;
          if (Math.min(L, L2) > 6 * hm && angleDiff(a, a2) > rad(6)) continue;
          parent[trouver(i)] = trouver(j);
        }
      }
      const groupes = new Map();
      for (let i = 0; i < n; i++) {
        const r = trouver(i);
        if (!groupes.has(r)) groupes.set(r, []);
        groupes.get(r).push(i);
      }
      const out = [];
      for (const idx of groupes.values()) {
        if (idx.length === 1) { out.push(boites[idx[0]]); continue; }
        const pts = [];
        for (const i of idx) {
          for (const p of this._pointsBoite(boites[i][0], boites[i][1], boites[i][2], boites[i][3], deg(boites[i][4]))) pts.push(f32(p.x), f32(p.y));
        }
        const m = cv.matFromArray(pts.length / 2, 1, cv.CV_32FC2, pts);
        const r = cv.minAreaRect(m); m.delete();
        let w_ = r.size.width, h_ = r.size.height, ang = r.angle;
        if (w_ < h_) { [w_, h_] = [h_, w_]; ang += 90.0; }
        ang = pmod(ang + 90.0, 180.0) - 90.0;
        out.push([r.center.x, r.center.y, w_, h_, rad(ang)]);
      }
      return out;
    }

    /** Groupes de 2 ou 3 lignes parallèles de même longueur. */
    _grouper(boites) {
      const n = boites.length, liens = new Map();
      for (let i = 0; i < n; i++) {
        const [cx, cy, L, H, a] = boites[i], ux = Math.cos(a), uy = Math.sin(a);
        let best = null;
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          const [cx2, cy2, L2, H2, a2] = boites[j];
          if (angleDiff(a, a2) > rad(5)) continue;
          if (Math.min(L, L2) / Math.max(L, L2) < 0.72 || Math.min(H, H2) / Math.max(H, H2) < 0.5) continue;
          const dx = cx2 - cx, dy = cy2 - cy, le = dx * ux + dy * uy, pe = -dx * uy + dy * ux, hm = 0.5 * (H + H2);
          if (pe < 1.1 * hm || pe > 5.0 * hm) continue;
          if (Math.abs(le) > 0.16 * Math.max(L, L2)) continue;
          if (best === null || pe < best[0]) best = [pe, j];
        }
        if (best) liens.set(i, best[1]);
      }
      const groupes = [], utilises = new Set(), cibles = new Set(liens.values());
      for (let i = 0; i < n; i++) {
        if (utilises.has(i) || !liens.has(i) || cibles.has(i)) continue;
        const chaine = [i];
        while (liens.has(chaine.at(-1)) && !chaine.includes(liens.get(chaine.at(-1)))) chaine.push(liens.get(chaine.at(-1)));
        chaine.forEach(x => utilises.add(x));
        if (chaine.length <= 3) {
          groupes.push(chaine);
          if (chaine.length === 3) { groupes.push(chaine.slice(1)); groupes.push(chaine.slice(0, 2)); }
        } else {
          for (let k = chaine.length - 1; k > 0; k--) {
            if (k >= 2) groupes.push(chaine.slice(k - 2, k + 1));
            groupes.push(chaine.slice(k - 1, k + 1));
          }
        }
      }
      return groupes.map(g => {
        const ref = boites[g[0]][4];
        return g.map(i => {
          let [cx, cy, L, H, a] = boites[i];
          while (a - ref > PI / 2) a -= PI;
          while (a - ref < -PI / 2) a += PI;
          return [cx, cy, L, H, a];
        });
      });
    }

    /** Un quadrilatère (HG, HD, BD, BG) par ligne, tous de même étendue. */
    _quads(groupe, echelle, versSource) {
      const ang = moyenne(groupe.map(b => b[4])), ux = Math.cos(ang), uy = Math.sin(ang);
      const hm = moyenne(groupe.map(b => b[3]));
      const lo = Math.min(...groupe.map(b => (b[0] * ux + b[1] * uy) - b[2] / 2)) - 0.9 * hm;
      const hi = Math.max(...groupe.map(b => (b[0] * ux + b[1] * uy) + b[2] / 2)) + 0.9 * hm;
      return groupe.map(([cx, cy, L, H, a]) => {
        const lx = Math.cos(a), ly = Math.sin(a), nx = -ly, ny = lx;
        const u0 = cx * ux + cy * uy, proj = Math.max(1e-6, lx * ux + ly * uy);
        const demi = 0.5 * 1.55 * Math.max(H + 3.0, hm) + 1.0;
        const pts = [[lo, -1], [hi, -1], [hi, 1], [lo, 1]].map(([t, cote]) => {
          const d = (t - u0) / proj;
          return [f32((cx + d * lx + cote * demi * nx) / echelle), f32((cy + d * ly + cote * demi * ny) / echelle)];
        });
        return versSource(pts);
      });
    }

    _detecter(gray, cote, smear, iso) {
      const [petit, echelle] = this._redim(gray, cote);
      const out = [];
      for (const g of this._grouper(this.lignesTexte(petit, smear, iso))) {
        const longueur = moyenne(g.map(b => b[2]));
        out.push({ score: longueur * (1.0 + 0.15 * g.length) / cote, n: g.length, groupe: g, echelle });
      }
      petit.delete();
      return out;
    }

    candidats(gray, { cotes = [1024], rotations = [0, 90], smear = 25, iso = false, max = 8 } = {}) {
      const cv = this.cv;
      if (iso) rotations = [0];
      const h = gray.rows, w = gray.cols, cands = [];
      for (const rot of rotations) {
        let img, versSource, aLiberer = false;
        if (rot === 0) { img = gray; versSource = p => p; }
        else if (rot === 90) {
          img = new cv.Mat(); cv.rotate(gray, img, cv.ROTATE_90_CLOCKWISE); aLiberer = true;
          versSource = p => p.map(([x, y]) => [f32(y), f32(h - 1 - x)]);
        } else {
          const M = cv.getRotationMatrix2D(new cv.Point(w / 2.0, h / 2.0), rot, 1.0);
          const m = M.data64F, cos = Math.abs(m[0]), sin = Math.abs(m[1]);
          const nw = Math.trunc(h * sin + w * cos), nh = Math.trunc(h * cos + w * sin);
          m[2] += nw / 2.0 - w / 2.0; m[5] += nh / 2.0 - h / 2.0;
          img = new cv.Mat(); aLiberer = true;
          cv.warpAffine(gray, img, M, new cv.Size(nw, nh), cv.INTER_LINEAR, cv.BORDER_REPLICATE, new cv.Scalar());
          // inverse de la transformation affine 2x3 (invertAffineTransform absent d'OpenCV.js)
          const [a, b, c, d, e, f] = m, det = a * e - b * d;
          const ia = e / det, ib = -b / det, id = -d / det, ie = a / det;
          const q = [ia, ib, -(ia * c + ib * f), id, ie, -(id * c + ie * f)];
          M.delete();
          versSource = p => p.map(([x, y]) => [f32(q[0] * x + q[1] * y + q[2]), f32(q[3] * x + q[4] * y + q[5])]);
        }
        for (const cote of cotes) {
          for (const c of this._detecter(img, cote, smear, iso)) {
            c.quads = this._quads(c.groupe, c.echelle, versSource);
            c.rot = rot;
            cands.push(c);
          }
        }
        if (aLiberer) img.delete();
      }
      cands.sort((a, b) => b.score - a.score);
      return cands.slice(0, max);
    }

    // ---- transformations de perspective ----
    _perspective(src, dst) {
      const cv = this.cv;
      const a = cv.matFromArray(4, 1, cv.CV_32FC2, src.flat().map(f32));
      const b = cv.matFromArray(4, 1, cv.CV_32FC2, dst.flat().map(f32));
      const M = cv.getPerspectiveTransform(a, b);
      a.delete(); b.delete();
      const m = Array.from(M.data64F); M.delete();
      return m;   // 3x3, par lignes
    }
    _warp(gray, m, W, H, interp) {
      const cv = this.cv, M = cv.matFromArray(3, 3, cv.CV_64F, m), out = new cv.Mat();
      cv.warpPerspective(gray, out, M, new cv.Size(W, H), interp, cv.BORDER_REPLICATE, new cv.Scalar());
      M.delete();
      return out;
    }
    static mul33(a, b) {
      const r = new Array(9).fill(0);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[3 * i + j] += a[3 * i + k] * b[3 * k + j];
      return r;
    }
    static inv33(m) {
      const [a, b, c, d, e, f, g, h, i] = m;
      const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
      const det = a * A + b * B + c * C;
      return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det,
              B / det, (a * i - c * g) / det, -(a * f - c * d) / det,
              C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
    }
    static appliquer(m, pts) {
      return pts.map(([x, y]) => {
        const w = m[6] * x + m[7] * y + m[8];
        return [f32((m[0] * x + m[1] * y + m[2]) / w), f32((m[3] * x + m[4] * y + m[5]) / w)];
      });
    }

    /** Re-détecte les lignes d'un candidat à une résolution adaptée à la taille des caractères. */
    affiner(gray, cand, hauteurCar = 16.0, largeurMax = 1800) {
      const cv = this.cv, quads = cand.quads, haut = quads[0], bas = quads.at(-1);
      const hLigne = norme(haut[3], haut[0]), largeur = norme(haut[1], haut[0]);
      if (hLigne < 2 || largeur < 20) return cand;
      const ex = [(haut[1][0] - haut[0][0]) / largeur, (haut[1][1] - haut[0][1]) / largeur];
      const ey = [(haut[3][0] - haut[0][0]) / hLigne, (haut[3][1] - haut[0][1]) / hLigne];
      const mx = 0.6 * hLigne, my = 0.8 * hLigne;
      const src = [
        [haut[0][0] - ex[0] * mx - ey[0] * my, haut[0][1] - ex[1] * mx - ey[1] * my],
        [haut[1][0] + ex[0] * mx - ey[0] * my, haut[1][1] + ex[1] * mx - ey[1] * my],
        [bas[2][0] + ex[0] * mx + ey[0] * my, bas[2][1] + ex[1] * mx + ey[1] * my],
        [bas[3][0] - ex[0] * mx + ey[0] * my, bas[3][1] - ex[1] * mx + ey[1] * my]
      ].map(p => p.map(f32));
      const bw = norme(src[1], src[0]), bh = norme(src[3], src[0]);
      let echelle = hauteurCar / (hLigne / 1.55);
      echelle = Math.min(echelle, largeurMax / bw);
      const W = pyRound(bw * echelle), H = pyRound(bh * echelle);
      if (W < 120 || H < 24) return cand;
      const M = this._perspective(src, [[0, 0], [W, 0], [W, H], [0, H]]);
      let bloc;
      if (echelle < 0.7) {
        const k = Math.trunc(Math.min(4, Math.ceil(1.0 / echelle)));
        const grand = this._warp(gray, Detecteur.mul33([k, 0, 0, 0, k, 0, 0, 0, 1], M), W * k, H * k, cv.INTER_LINEAR);
        bloc = new cv.Mat(); cv.resize(grand, bloc, new cv.Size(W, H), 0, 0, cv.INTER_AREA); grand.delete();
      } else {
        bloc = this._warp(gray, M, W, H, cv.INTER_CUBIC);
      }
      let boites = this.lignesTexte(bloc, 25).filter(b => b[2] > 0.6 * W && Math.abs(b[4]) < rad(8));
      bloc.delete();
      const n = quads.length;
      if (boites.length < n) return cand;
      boites.sort((a, b) => a[1] - b[1]);
      if (boites.length > n) {
        const attendu = quads.map(q => moyenne(Detecteur.appliquer(M, q).map(p => p[1])));
        const choisis = [];
        for (const y of attendu) {
          const restants = boites.filter(b => !choisis.includes(b));
          choisis.push(restants.reduce((m, b) => (Math.abs(b[1] - y) < Math.abs(m[1] - y) ? b : m)));
        }
        boites = choisis.sort((a, b) => a[1] - b[1]);
      }
      const Mi = Detecteur.inv33(M);
      return Object.assign({}, cand, { quads: this._quads(boites, 1.0, p => Detecteur.appliquer(Mi, p)) });
    }

    /** Redresse une ligne de texte en bande de taille fixe. */
    redresserLigne(gray, quad, W = 640, H = 32, retourne = false) {
      const cv = this.cv;
      const src = retourne ? [quad[2], quad[3], quad[0], quad[1]] : quad;
      const M = this._perspective(src, [[0, 0], [W, 0], [W, H], [0, H]]);
      const f = Math.min(norme(src[3], src[0]) / H, norme(src[1], src[0]) / W);
      if (f > 1.5) {
        const k = Math.trunc(Math.min(4, Math.ceil(f)));
        const grand = this._warp(gray, Detecteur.mul33([k, 0, 0, 0, k, 0, 0, 0, 1], M), W * k, H * k, cv.INTER_LINEAR);
        const out = new cv.Mat(); cv.resize(grand, out, new cv.Size(W, H), 0, 0, cv.INTER_AREA); grand.delete();
        return out;
      }
      return this._warp(gray, M, W, H, cv.INTER_CUBIC);
    }
  }

  // =====================================================================
  //  Reconnaissance (recognizer.py)
  // =====================================================================
  const CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ<';
  const BLANC = CHARSET.length;
  const IDX = Object.fromEntries([...CHARSET].map((c, i) => [c, i]));

  function percentile(trie, p) {
    const pos = (p / 100) * (trie.length - 1), i = Math.floor(pos), f = pos - i;
    return i + 1 < trie.length ? trie[i] + (trie[i + 1] - trie[i]) * f : trie[i];
  }

  class Reconnaisseur {
    /** ort : module ONNX Runtime Web ; session : ort.InferenceSession du modèle mrz_rec.onnx */
    constructor(ort, session) { this.ort = ort; this.session = session; }
    /** bandes : Mat gris 32 × 640 → [{texte, probs, confiance}] (un seul passage du réseau pour tout le lot) */
    async lire(bandes) {
      if (!bandes.length) return [];
      const N = bandes.length, n = 32 * 640, entree = new Float32Array(N * n);
      bandes.forEach((bande, k) => {
        const d = bande.data;
        const trie = Float32Array.from(d).sort();
        const lo = percentile(trie, 2);
        let hi = percentile(trie, 98);
        if (hi - lo < 1) hi = lo + 1;
        for (let i = 0; i < n; i++) { const v = (d[i] - lo) / (hi - lo); entree[k * n + i] = v < 0 ? 0 : v > 1 ? 1 : v; }
      });
      const x = new this.ort.Tensor('float32', entree, [N, 1, 32, 640]);
      const sortie = (await this.session.run({ [this.session.inputNames[0]]: x }))[this.session.outputNames[0]];
      const [, C, , T] = sortie.dims, logits = sortie.data;
      const res = [];
      for (let k = 0; k < N; k++) {
        const base = k * C * T, p = new Float32Array(C * T);
        for (let t = 0; t < T; t++) {
          let max = -Infinity;
          for (let c = 0; c < C; c++) max = Math.max(max, logits[base + c * T + t]);
          let s = 0;
          for (let c = 0; c < C; c++) { const e = Math.exp(logits[base + c * T + t] - max); p[c * T + t] = e; s += e; }
          for (let c = 0; c < C; c++) p[c * T + t] /= s;
        }
        res.push(Reconnaisseur.decoder(p, C, T));
      }
      return res;
    }
    static decoder(p, C, T) {
      const meilleur = new Array(T);
      for (let t = 0; t < T; t++) {
        let bc = 0;
        for (let c = 1; c < C; c++) if (p[c * T + t] > p[bc * T + t]) bc = c;
        meilleur[t] = bc;
      }
      const texte = [], probs = [], conf = [];
      let t = 0;
      while (t < T) {
        const c = meilleur[t];
        let e = t;
        while (e + 1 < T && meilleur[e + 1] === c) e++;
        if (c !== BLANC) {
          let tc = t;
          for (let u = t; u <= e; u++) if (p[c * T + u] > p[c * T + tc]) tc = u;
          const pic = [];
          let s = 0;
          for (let k = 0; k < BLANC; k++) { pic.push(p[k * T + tc]); s += p[k * T + tc]; }
          s = Math.max(s, 1e-6);
          texte.push(CHARSET[c]);
          probs.push(pic.map(v => v / s));
          let mx = 0;
          for (let u = t; u <= e; u++) mx = Math.max(mx, p[c * T + u]);
          conf.push(mx);
        }
        t = e + 1;
      }
      return { texte: texte.join(''), probs, confiance: conf.length ? moyenne(conf) : 0 };
    }
  }

  // =====================================================================
  //  Analyse, contrôles et réparation (parser.py) + format CNI ancienne
  // =====================================================================
  const CHIFFRES = '0123456789', LETTRES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const CLASSES = { A: LETTRES, a: LETTRES + '<', N: CHIFFRES, n: CHIFFRES + '<', X: LETTRES + CHIFFRES + '<', S: 'MFX<' };
  // ordre d'itération identique à celui des ensembles Python n'étant pas garanti, on trie
  const autorises = cls => [...CLASSES[cls]].sort();
  const masque = spec => spec.map(([c, n]) => c.repeat(n)).join('');

  const MASQUES = {
    TD3: [masque([['A', 1], ['a', 4], ['a', 39]]),
          masque([['X', 9], ['n', 1], ['a', 3], ['n', 6], ['n', 1], ['S', 1], ['n', 6], ['n', 1], ['X', 14], ['n', 1], ['N', 1]])],
    MRVA: [masque([['A', 1], ['a', 4], ['a', 39]]),
           masque([['X', 9], ['n', 1], ['a', 3], ['n', 6], ['n', 1], ['S', 1], ['n', 6], ['n', 1], ['X', 16]])],
    TD2: [masque([['A', 1], ['a', 4], ['a', 31]]),
          masque([['X', 9], ['n', 1], ['a', 3], ['n', 6], ['n', 1], ['S', 1], ['n', 6], ['n', 1], ['X', 7], ['N', 1]])],
    MRVB: [masque([['A', 1], ['a', 4], ['a', 31]]),
           masque([['X', 9], ['n', 1], ['a', 3], ['n', 6], ['n', 1], ['S', 1], ['n', 6], ['n', 1], ['X', 8]])],
    TD1: [masque([['A', 1], ['a', 4], ['X', 9], ['n', 1], ['X', 15]]),
          masque([['n', 6], ['n', 1], ['S', 1], ['n', 6], ['n', 1], ['a', 3], ['X', 11], ['N', 1]]),
          masque([['a', 30]])],
    // CNI française ancien modèle : IDFRA + nom (25) + code (6) / n°(12) + clé + prénoms (14) + naissance + clé + sexe + clé globale
    FRCNI: [masque([['A', 2], ['A', 3], ['a', 25], ['X', 6]]),
            masque([['N', 4], ['X', 3], ['N', 5], ['N', 1], ['a', 14], ['N', 6], ['N', 1], ['S', 1], ['N', 1]])]
  };
  // [nom, ligne, début, fin, ligne clé, position clé]
  const CONTROLES = {
    TD3: [['document_number', 1, 0, 9, 1, 9], ['birth_date', 1, 13, 19, 1, 19], ['expiry_date', 1, 21, 27, 1, 27], ['optional_data', 1, 28, 42, 1, 42]],
    MRVA: [['document_number', 1, 0, 9, 1, 9], ['birth_date', 1, 13, 19, 1, 19], ['expiry_date', 1, 21, 27, 1, 27]],
    TD2: [['document_number', 1, 0, 9, 1, 9], ['birth_date', 1, 13, 19, 1, 19], ['expiry_date', 1, 21, 27, 1, 27]],
    MRVB: [['document_number', 1, 0, 9, 1, 9], ['birth_date', 1, 13, 19, 1, 19], ['expiry_date', 1, 21, 27, 1, 27]],
    TD1: [['document_number', 0, 5, 14, 0, 14], ['birth_date', 1, 0, 6, 1, 6], ['expiry_date', 1, 8, 14, 1, 14]],
    FRCNI: [['document_number', 1, 0, 12, 1, 12], ['birth_date', 1, 27, 33, 1, 33]]
  };
  const COMPOSITE = {
    TD3: [[[1, 0, 10], [1, 13, 20], [1, 21, 43]], [1, 43]],
    TD2: [[[1, 0, 10], [1, 13, 20], [1, 21, 35]], [1, 35]],
    TD1: [[[0, 5, 30], [1, 0, 7], [1, 8, 15], [1, 18, 29]], [1, 29]],
    FRCNI: [[[0, 0, 36], [1, 0, 35]], [1, 35]]
  };
  const POS_CODES = {
    TD3: [[0, 2], [1, 10]], MRVA: [[0, 2], [1, 10]], TD2: [[0, 2], [1, 10]], MRVB: [[0, 2], [1, 10]],
    TD1: [[0, 2], [1, 15]], FRCNI: [[0, 2]]
  };
  const PAYS = new Set((
    'ABW AFG AGO AIA ALA ALB AND ARE ARG ARM ASM ATA ATF ATG AUS AUT AZE BDI BEL BEN BES BFA BGD BGR BHR BHS BIH BLM BLR BLZ BMU BOL ' +
    'BRA BRB BRN BTN BVT BWA CAF CAN CCK CHE CHL CHN CIV CMR COD COG COK COL COM CPV CRI CUB CUW CXR CYM CYP CZE DEU DJI DMA DNK DOM ' +
    'DZA ECU EGY ERI ESH ESP EST ETH FIN FJI FLK FRA FRO FSM GAB GBR GEO GGY GHA GIB GIN GLP GMB GNB GNQ GRC GRD GRL GTM GUF GUM GUY ' +
    'HKG HMD HND HRV HTI HUN IDN IMN IND IOT IRL IRN IRQ ISL ISR ITA JAM JEY JOR JPN KAZ KEN KGZ KHM KIR KNA KOR KWT LAO LBN LBR LBY ' +
    'LCA LIE LKA LSO LTU LUX LVA MAC MAF MAR MCO MDA MDG MDV MEX MHL MKD MLI MLT MMR MNE MNG MNP MOZ MRT MSR MTQ MUS MWI MYS MYT NAM ' +
    'NCL NER NFK NGA NIC NIU NLD NOR NPL NRU NZL OMN PAK PAN PCN PER PHL PLW PNG POL PRI PRK PRT PRY PSE PYF QAT REU ROU RUS RWA SAU ' +
    'SDN SEN SGP SGS SHN SJM SLB SLE SLV SMR SOM SPM SRB SSD STP SUR SVK SVN SWE SWZ SXM SYC SYR TCA TCD TGO THA TJK TKL TKM TLS TON ' +
    'TTO TUN TUR TUV TWN TZA UGA UKR UMI URY USA UZB VAT VCT VEN VGB VIR VNM VUT WLF WSM YEM ZAF ZMB ZWE ' +
    'D GBD GBN GBO GBP GBS UNO UNA UNK XXA XXB XXC XXX EUE XBA XIM XCC XCE XCO XEC XPO XES XMP XOM XDC RKS ANT NTZ YUG SCG CSK DDR ZAR TMP BUR UTO'
  ).split(' '));

  function cleControle(texte) {
    let t = 0;
    for (let i = 0; i < texte.length; i++) {
      const ch = texte[i];
      const v = ch >= '0' && ch <= '9' ? ch.charCodeAt(0) - 48 : (ch >= 'A' && ch <= 'Z' ? ch.charCodeAt(0) - 55 : 0);
      t += v * [7, 3, 1][i % 3];
    }
    return String(t % 10);
  }

  function detecterType(l) {
    const n = l.length;
    if (n === 3 && l.every(x => x.length === 30)) return 'TD1';
    if (n === 2 && l[0].length === l[1].length) {
      const visa = l[0][0] === 'V';
      if (l[0].length === 44) return visa ? 'MRVA' : 'TD3';
      if (l[0].length === 36) {
        if (visa) return 'MRVB';
        // ajout : CNI française ancien modèle
        if (l[0].slice(2, 5) === 'FRA' && /^[I1][D0O]/.test(l[0])) return 'FRCNI';
        return 'TD2';
      }
    }
    return null;
  }

  const texteComposite = (type, l) => COMPOSITE[type][0].map(([ln, a, b]) => l[ln].slice(a, b)).join('');

  function numeroTD1Long(l) {
    if (l[0][14] !== '<') return null;
    const reste = l[0].slice(15).replace(/<+$/, '');
    if (reste.length < 2 || !/[0-9]/.test(reste.at(-1))) return null;
    return [l[0].slice(5, 14) + reste.slice(0, -1), reste.at(-1)];
  }

  function etatControles(type, l) {
    const res = {};
    for (const [nom, ln, a, b, cl, cp] of CONTROLES[type]) {
      const champ = l[ln].slice(a, b), donne = l[cl][cp];
      if (nom === 'document_number' && type === 'TD1') {
        const long = numeroTD1Long(l);
        if (long) { res[nom] = cleControle(long[0]) === long[1]; continue; }
      }
      if (nom === 'optional_data' && donne === '<') { res[nom] = champ.replace(/^<+|<+$/g, '') === ''; continue; }
      res[nom] = donne === cleControle(champ);
    }
    if (COMPOSITE[type]) {
      const [cl, cp] = COMPOSITE[type][1];
      res.final = l[cl][cp] === cleControle(texteComposite(type, l));
    }
    return res;
  }

  function formaterDate(brut, sorte, auj = new Date()) {
    if (brut.length !== 6 || !/^\d{6}$/.test(brut)) return null;
    const yy = +brut.slice(0, 2), mm = +brut.slice(2, 4), dd = +brut.slice(4);
    let annee = 2000 + yy;
    const A = auj.getFullYear(), M = auj.getMonth() + 1, D = auj.getDate();
    if (sorte === 'birth') { if (annee > A || (annee === A && (mm > M || (mm === M && dd > D)))) annee -= 100; }
    else if (annee > A + 50) annee -= 100;
    const iso = `${String(annee).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    if (mm === 0 || dd === 0) return mm <= 12 && dd <= 31 ? iso : null;
    const d = new Date(Date.UTC(annee, mm - 1, dd));
    return d.getUTCFullYear() === annee && d.getUTCMonth() === mm - 1 && d.getUTCDate() === dd ? iso : null;
  }

  function mauvaisCodes(type, l) {
    let n = 0;
    for (const [ln, a] of POS_CODES[type]) {
      const code = l[ln].slice(a, a + 3).replace(/^<+|<+$/g, '');
      if (code && !PAYS.has(code)) n++;
    }
    return n;
  }
  function mauvaisesDates(type, l) {
    let n = 0;
    for (const [nom, ln, a, b] of CONTROLES[type]) {
      if (nom === 'birth_date' || nom === 'expiry_date') n += formaterDate(l[ln].slice(a, b), nom.slice(0, -5)) === null ? 1 : 0;
    }
    return n;
  }

  // ---- réparation ----
  const probRemplissage = () => { const p = new Array(CHARSET.length).fill(0); p[IDX['<']] = 0.5; return p; };
  function plusLongueSerie(t) {
    let best = [0, 0], cur = 0, debut = 0;
    const s = t + '#';
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '<') { if (cur === 0) debut = i; cur++; }
      else { if (cur > best[1] - best[0] || (cur && cur === best[1] - best[0])) best = [debut, i]; cur = 0; }
    }
    return best;
  }
  function ajusterLongueur(texte, probs, cible, estNom) {
    const n = texte.length;
    if (n === cible) return [texte, probs];
    if (n < cible) {
      const k = cible - n;
      const pos = (estNom || !texte.includes('<')) ? n : plusLongueSerie(texte)[1];
      return [texte.slice(0, pos) + '<'.repeat(k) + texte.slice(pos),
              probs.slice(0, pos).concat(Array.from({ length: k }, probRemplissage), probs.slice(pos))];
    }
    const t = [...texte], p = probs.slice();
    while (t.length > cible) {
      const bouts = [[p[0][IDX[t[0]]], 0], [p[t.length - 1][IDX[t[t.length - 1]]], t.length - 1]];
      const [conf, i] = bouts[0][0] < bouts[1][0] || (bouts[0][0] === bouts[1][0] && bouts[0][1] < bouts[1][1]) ? bouts[0] : bouts[1];
      const [debut, fin] = plusLongueSerie(t.join(''));
      if (conf < 0.6 || fin - debut < 2) { t.splice(i, 1); p.splice(i, 1); }
      else { t.splice(fin - 1, 1); p.splice(fin - 1, 1); }
    }
    return [t.join(''), p];
  }

  const CONFUSION = {};
  for (const [a, d] of [['O', '0'], ['Q', '0'], ['D', '0'], ['I', '1'], ['L', '1'], ['Z', '2'], ['S', '5'], ['G', '6'], ['B', '8'], ['T', '7'], ['A', '4']]) {
    CONFUSION[a + 'N'] = CONFUSION[a + 'n'] = d;
  }
  for (const [d, a] of [['0', 'O'], ['1', 'I'], ['2', 'Z'], ['5', 'S'], ['6', 'G'], ['8', 'B'], ['4', 'A'], ['7', 'T']]) {
    CONFUSION[d + 'A'] = CONFUSION[d + 'a'] = a;
  }

  function appliquerMasques(type, lignes, probs) {
    return lignes.map((texte, ln) => {
      const m = MASQUES[type][ln], pr = probs[ln], cars = [...texte];
      for (let i = 0; i < cars.length; i++) {
        const ch = cars[i], permis = autorises(m[i]);
        if (permis.includes(ch)) continue;
        let best = permis.reduce((x, c) => (pr[i][IDX[c]] > pr[i][IDX[x]] ? c : x), permis[0]);
        if (pr[i][IDX[ch]] >= 0.9 && pr[i][IDX[best]] < 0.02) continue;
        if (pr[i][IDX[best]] <= 1e-4) {
          best = CONFUSION[ch + m[i]];
          if (best === undefined || !permis.includes(best)) continue;
        }
        cars[i] = best;
      }
      return cars.join('');
    });
  }

  const compTuple = (x, y) => { for (let i = 0; i < x.length; i++) { if (x[i] < y[i]) return -1; if (x[i] > y[i]) return 1; } return 0; };
  function combinaisons(arr, k) {
    const out = [];
    if (k === 1) return arr.map(x => [x]);
    for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) out.push([arr[i], arr[j]]);
    return out;
  }

  function alternatives(type, lignes, probs, positions, minP, maxP = 0.9) {
    const alts = [];
    for (const [ln, i] of positions) {
      const pr = probs[ln][i], cur = lignes[ln][i];
      const pCur = Math.max(pr[IDX[cur]], 1e-6);
      if (pCur >= maxP) continue;
      for (const c of autorises(MASQUES[type][ln][i])) {
        const p = pr[IDX[c]];
        if (c !== cur && p >= minP) alts.push([pCur / p, ln, i, c]);
      }
    }
    alts.sort(compTuple);
    return alts.slice(0, 10);
  }

  function corrigerControles(type, lignes, probs, minP = 0.05) {
    lignes = lignes.slice();
    const echecs = () => Object.entries(etatControles(type, lignes)).filter(([, ok]) => !ok).map(([k]) => k);
    const mauvais = echecs();
    if (!mauvais.length) return lignes;
    const portees = {};
    for (const [nom, ln, a, b, cl, cp] of CONTROLES[type]) {
      portees[nom] = [];
      for (let i = a; i < b; i++) portees[nom].push([ln, i]);
      portees[nom].push([cl, cp]);
    }
    if (type === 'TD1') for (let i = 15; i < 30; i++) portees.document_number.push([0, i]);
    if (COMPOSITE[type]) {
      const [parts, [cl, cp]] = COMPOSITE[type];
      portees.final = [];
      for (const [ln, a, b] of parts) for (let i = a; i < b; i++) portees.final.push([ln, i]);
      portees.final.push([cl, cp]);
    }
    const ordre = mauvais.filter(n => n !== 'final').concat(mauvais.includes('final') ? ['final'] : []);
    for (const nom of ordre) {
      const avant = echecs();
      if (!avant.includes(nom)) continue;
      const alts = alternatives(type, lignes, probs, portees[nom], minP);
      let best = null;
      for (const k of [1, 2]) {
        for (const combo of combinaisons(alts, k)) {
          if (new Set(combo.map(c => c[1] + ':' + c[2])).size < k) continue;
          const essai = lignes.map(x => [...x]);
          for (const [, ln, i, c] of combo) essai[ln][i] = c;
          const essaiL = essai.map(x => x.join(''));
          const maintenant = Object.entries(etatControles(type, essaiL)).filter(([, ok]) => !ok).map(([kk]) => kk);
          if (maintenant.includes(nom) || maintenant.length >= avant.length || maintenant.some(x => !avant.includes(x))) continue;
          const cout = combo.reduce((s, c) => s * c[0], 1.0);
          if (best === null || compTuple([maintenant.length, cout], best[0]) < 0) best = [[maintenant.length, cout], essaiL];
        }
        if (best) break;
      }
      if (best) lignes = best[1];
    }
    return lignes;
  }

  function corrigerClesSeules(type, lignes, probs, minP = 0.01) {
    const etat = etatControles(type, lignes);
    if (Object.values(etat).every(Boolean)) return lignes;
    const positions = new Map();
    for (const [nom, , , , cl, cp] of CONTROLES[type]) if (!etat[nom]) positions.set(cl + ':' + cp, [cl, cp, nom]);
    if (COMPOSITE[type]) { const [cl, cp] = COMPOSITE[type][1]; positions.set(cl + ':' + cp, [cl, cp, 'final']); }
    const alts = [];
    for (const [ln, i, nom] of positions.values()) {
      const pr = probs[ln][i], cur = lignes[ln][i], pCur = Math.max(pr[IDX[cur]], 1e-6);
      let force = '';
      if (nom === 'optional_data') {
        const ck = CONTROLES[type].find(c => c[0] === nom);
        if (lignes[ck[1]].slice(ck[2], ck[3]).replace(/^<+|<+$/g, '') === '') force = '0<';
      }
      for (const c of autorises(MASQUES[type][ln][i])) {
        if (c === cur) continue;
        let p = pr[IDX[c]];
        if (force.includes(c)) p = Math.max(p, (c === '0') === /[0-9]/.test(cur) ? 0.05 : 0.02);
        if (p >= minP) alts.push([pCur / p, ln, i, c]);
      }
    }
    let best = null;
    for (const k of [1, 2]) {
      for (const combo of combinaisons(alts, k)) {
        if (new Set(combo.map(c => c[1] + ':' + c[2])).size < k) continue;
        const essai = lignes.map(x => [...x]);
        for (const [, ln, i, c] of combo) essai[ln][i] = c;
        const essaiL = essai.map(x => x.join(''));
        if (!Object.values(etatControles(type, essaiL)).every(Boolean)) continue;
        const cout = combo.reduce((s, c) => s * c[0], 1.0);
        if (best === null || cout < best[0]) best = [cout, essaiL];
      }
      if (best) return best[1];
    }
    return lignes;
  }

  function aligneEmetteur(type, lignes, probs, minP = 0.03) {
    if (POS_CODES[type].length < 2) return lignes;
    const [[il, ia], [nl, na]] = POS_CODES[type];
    const em = lignes[il].slice(ia, ia + 3), nat = lignes[nl].slice(na, na + 3);
    if (em === nat || nat.includes('<') || !/^[A-Z]+$/.test(nat)) return lignes;
    const diff = [0, 1, 2].filter(i => em[i] !== nat[i]);
    if (diff.length > 2 || diff.some(i => probs[il][ia + i][IDX[nat[i]]] < minP)) return lignes;
    const out = lignes.slice();
    out[il] = out[il].slice(0, ia) + nat + out[il].slice(ia + 3);
    return out;
  }

  function reparer(lignes, probs) {
    const n = lignes.length;
    if (!(n === 2 || n === 3) || lignes.some(l => l.length < 10)) return [null, lignes, 0];
    let cible;
    if (n === 3) cible = 30;
    else cible = (lignes[0].length + lignes[1].length) / 2 > 40 ? 44 : 36;
    if (lignes.some(l => Math.abs(l.length - cible) > 4)) return [null, lignes, 0];
    const ligneNom = n === 3 ? 2 : 0;
    const ajust = [], aprobs = [];
    let corrections = 0;
    lignes.forEach((l, i) => {
      const [t, p] = ajusterLongueur(l, probs[i].slice(), cible, i === ligneNom);
      corrections += Math.abs(l.length - cible) * (i !== ligneNom ? 1 : 0.5);
      ajust.push(t); aprobs.push(p);
    });
    let type = detecterType(ajust);
    if (type === null) return [null, lignes, 0];
    let masques = appliquerMasques(type, ajust, aprobs);
    masques = aligneEmetteur(detecterType(masques) || type, masques, aprobs);
    const diff = (x, y) => x.reduce((s, l, k) => s + [...l].filter((c, j) => c !== y[k][j]).length, 0);
    corrections += diff(ajust, masques);
    type = detecterType(masques);
    if (type === null) return [null, lignes, 0];
    const corrige = corrigerClesSeules(type, corrigerControles(type, masques, aprobs), aprobs);
    corrections += 2 * diff(masques, corrige);
    return [type, corrige, corrections];
  }

  // ---- champs lisibles ----
  const nettoie = s => s.replace(/<+/g, ' ').trim().split(/\s+/).filter(Boolean).join(' ');
  function noms(champ) {
    const f = champ.replace(/^<+|<+$/g, '');
    const i = f.indexOf('<<');
    return i < 0 ? [nettoie(f), ''] : [nettoie(f.slice(0, i)), nettoie(f.slice(i + 2))];
  }
  const LIBELLES = { document_number: 'Numéro', birth_date: 'Date de naissance', expiry_date: "Date d'expiration", optional_data: 'Données facultatives', final: 'Contrôle global' };
  const LIBELLES_TYPES = {
    TD3: 'Passeport (TD3, 2 lignes × 44)', TD1: 'Carte au format TD1 (3 lignes × 30) — CNI nouveau modèle',
    FRCNI: 'CNI française ancien modèle (2 lignes × 36)', TD2: 'Document TD2 (2 lignes × 36)', MRVA: 'Visa A', MRVB: 'Visa B'
  };

  const remplissageFinal = z => z.length - z.replace(/<+$/, '').length;
  function champs(type, l) {
    const c = { type: l[0].slice(0, 2).replace(/<+/g, ''), emetteur: l[0].slice(2, 5).replace(/<+/g, '') };
    if (type === 'FRCNI') {
      Object.assign(c, {
        nom: nettoie(l[0].slice(5, 30)), prenoms: nettoie(l[1].slice(13, 27)), numero: l[1].slice(0, 12),
        nationalite: 'FRA', naissance: formaterDate(l[1].slice(27, 33), 'birth'), sexe: l[1][34], expiration: null
      });
      // zone des prénoms (14 caractères) ou du nom (25) pleine, ou terminée juste par le séparateur
      // « << » : la suite a probablement été coupée
      c.prenomsTronques = remplissageFinal(l[1].slice(13, 27)) <= 2;
      c.nomTronque = remplissageFinal(l[0].slice(5, 30)) === 0;
      const aa = l[1].slice(0, 2), mm = l[1].slice(2, 4);
      if (/^\d{4}$/.test(aa + mm) && +mm >= 1 && +mm <= 12) c.delivrance = `${+aa >= 80 ? 19 : 20}${aa}-${mm}`;
      return c;
    }
    if (type === 'TD1') {
      const long = numeroTD1Long(l);
      const [nom, prenoms] = noms(l[2]);
      c.prenomsTronques = remplissageFinal(l[2]) <= 1;
      return Object.assign(c, {
        nom, prenoms, numero: long ? long[0] : l[0].slice(5, 14).replace(/<+/g, ''),
        naissance: formaterDate(l[1].slice(0, 6), 'birth'), sexe: l[1][7],
        expiration: formaterDate(l[1].slice(8, 14), 'expiry'), nationalite: l[1].slice(15, 18).replace(/<+/g, '')
      });
    }
    const [nom, prenoms] = noms(l[0].slice(5));
    c.prenomsTronques = remplissageFinal(l[0]) <= 1;
    return Object.assign(c, {
      nom, prenoms, numero: l[1].slice(0, 9).replace(/<+/g, ''), nationalite: l[1].slice(10, 13).replace(/<+/g, ''),
      naissance: formaterDate(l[1].slice(13, 19), 'birth'), sexe: l[1][20], expiration: formaterDate(l[1].slice(21, 27), 'expiry')
    });
  }

  // =====================================================================
  //  Pipeline (fastmrz.py)
  // =====================================================================
  const MAX_CORRECTIONS = 6;

  class Lecture {
    constructor(type, lignes, confiance, quads, retourne, corrections) {
      Object.assign(this, { type, lignes, confiance, quads, retourne, corrections });
      const etat = etatControles(type, lignes);
      this.etat = etat;
      this.reussis = Object.values(etat).filter(Boolean).length;
      this.total = Object.keys(etat).length;
      this.datesInvalides = mauvaisesDates(type, lignes);
      this.codesInvalides = mauvaisCodes(type, lignes);
    }
    get valide() { return this.reussis === this.total; }
    get score() { return 1.5 * this.reussis / this.total + this.confiance - 0.25 * this.corrections - 1.0 * this.datesInvalides - 0.5 * this.codesInvalides; }
    get propre() { return this.confiance >= 0.9 && this.corrections <= 2 && !this.datesInvalides; }
    get plausible() { return this.valide || (this.confiance >= 0.8 && this.corrections <= 3); }
  }

  class FastMRZ {
    /** cv : OpenCV.js prêt ; ort : ONNX Runtime Web ; session : session du modèle mrz_rec.onnx */
    constructor(cv, ort, session) {
      this.cv = cv;
      this.detecteur = new Detecteur(cv);
      this.reconnaisseur = new Reconnaisseur(ort, session);
    }

    async _evaluer(gray, candidats) {
      const cands = candidats.map(c => this.detecteur.affiner(gray, c));
      const bandes = [], index = [];
      cands.forEach((c, ci) => {
        for (const retourne of [false, true]) {
          const quads = retourne ? c.quads.slice().reverse() : c.quads;
          for (const q of quads) bandes.push(this.detecteur.redresserLigne(gray, q, 640, 32, retourne));
          index.push([ci, retourne, quads.length]);
        }
      });
      const res = await this.reconnaisseur.lire(bandes);
      bandes.forEach(b => b.delete());
      const lectures = [];
      let pos = 0;
      for (const [ci, retourne, n] of index) {
        const morceau = res.slice(pos, pos + n);
        pos += n;
        const [type, lignes, corrections] = reparer(morceau.map(r => r.texte), morceau.map(r => r.probs));
        if (type === null || corrections > MAX_CORRECTIONS) continue;
        const conf = moyenne(morceau.map(r => r.confiance));
        const quads = cands[ci].quads;
        lectures.push(new Lecture(type, lignes, conf, retourne ? quads.slice().reverse() : quads, retourne, corrections));
      }
      return lectures;
    }

    *_etapes(gray) {
      const cote = Math.max(gray.rows, gray.cols);
      yield { cotes: [1024], rotations: [0, 90] };
      yield { cotes: [1024], iso: true, smear: 9 };
      yield { cotes: [1024], iso: true, smear: 17 };
      const extra = [640];
      if (cote > 1400) extra.push(1600);
      if (cote > 2400) extra.push(2400);
      yield { cotes: extra, rotations: [0, 90] };
      yield { cotes: extra, iso: true, smear: 11 };
      yield { cotes: [1024], rotations: [0, 90], smear: 41 };
      yield { cotes: [1024], rotations: [0, 90], smear: 15 };
      yield { cotes: [1024], iso: true, smear: 13 };
      yield { cotes: [1024], rotations: [45, -45] };
      yield { cotes: [1024], rotations: [30, -30, 60, -60] };
    }

    /** gray : cv.Mat 8 bits, 1 canal. Renvoie null ou le résultat décodé. */
    async lire(gray, { surEtape, etapesMax = Infinity } = {}) {
      let best = null, nbEtapes = 0;
      const accord = new Map();
      for (const etape of this._etapes(gray)) {
        if (nbEtapes >= etapesMax) break;
        nbEtapes++;
        if (surEtape) surEtape(nbEtapes);
        const candidats = this.detecteur.candidats(gray, etape);
        let bestEtape = null;
        const tranches = [[0, 1]];
        for (let i = 1; i < candidats.length; i += 3) tranches.push([i, i + 3]);
        for (const [a, b] of tranches) {
          if (this.pause) await this.pause();   // laisse la page respirer (affichage, clics) entre deux calculs
          for (const r of await this._evaluer(gray, candidats.slice(a, b))) {
            if (bestEtape === null || r.score > bestEtape.score) bestEtape = r;
            if (best === null || r.score > best.score) best = r;
          }
          if (best !== null && best.valide && best.corrections <= 1 && !best.datesInvalides) return this._resultat(best, nbEtapes);
        }
        if (best !== null && best.propre) break;
        if (bestEtape !== null && bestEtape.lignes.join('\n') === best.lignes.join('\n') && (
            (best.valide && !best.datesInvalides && !best.codesInvalides) ||
            (bestEtape.corrections === 0 && best.corrections === 0 && best.confiance >= 0.95))) {
          const cle = best.lignes.join('\n');
          accord.set(cle, (accord.get(cle) || 0) + 1);
          if (accord.get(cle) >= 2) break;
        }
      }
      return best !== null && best.plausible ? this._resultat(best, nbEtapes) : null;
    }

    _resultat(l, nbEtapes) {
      return {
        type: l.type, libelle: LIBELLES_TYPES[l.type] || l.type, lignes: l.lignes, champs: champs(l.type, l.lignes),
        controles: Object.entries(l.etat).map(([k, ok]) => ({ libelle: LIBELLES[k] || k, ok })),
        valide: l.valide, confiance: l.confiance, corrections: l.corrections, quads: l.quads, retourne: l.retourne, etapes: nbEtapes
      };
    }

    /** Image redressée des lignes MRZ (pour l'affichage). */
    imageMRZ(gray, resultat) {
      const cv = this.cv, bandes = resultat.quads.map(q => this.detecteur.redresserLigne(gray, q, 640, 32, resultat.retourne));
      const v = new cv.MatVector();
      bandes.forEach(b => v.push_back(b));
      const out = new cv.Mat();
      cv.vconcat(v, out);
      bandes.forEach(b => b.delete()); v.delete();
      return out;
    }
  }

  const api = { FastMRZ, Detecteur, Reconnaisseur, reparer, etatControles, cleControle, detecterType, champs, CHARSET };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.FastMRZ = api;
})(typeof window !== 'undefined' ? window : globalThis);
