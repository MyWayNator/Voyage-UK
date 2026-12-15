/*
 * Lecture du texte imprimé dans le navigateur : PP-OCR v6 « tiny » (PaddleOCR, Apache 2.0).
 *
 * Portage JavaScript (OpenCV.js + ONNX Runtime Web) de la chaîne de traitement d'onnxocr 4.0.0
 * (Apache 2.0) : détection des lignes (DB), découpe redressée, reconnaissance (CTC).
 * Ajout propre à ce projet : pour chaque caractère lu, sa probabilité et la meilleure
 * alternative, pour repérer les accents douteux.
 *
 *   const ocr = new PPOCR(cv, ort, sessionDetection, sessionReconnaissance, dictionnaire);
 *   const lignes = await ocr.lire(matBGR);   // [{texte, score, boite, caracteres}]
 */
(function (racine) {
  'use strict';

  const pyRound = x => { const f = Math.floor(x), d = x - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); };
  const norme = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

  class PPOCR {
    /**
     * dictionnaire : contenu du fichier ppocrv6_tiny_dict.txt (un caractère par ligne)
     * options : seuils de PaddleOCR pour le modèle tiny
     */
    constructor(cv, ort, detSession, recSession, dictionnaire, options = {}) {
      this.cv = cv; this.ort = ort; this.det = detSession; this.rec = recSession;
      const lignes = dictionnaire.split('\n').map(l => l.replace(/\r$/, ''));
      if (lignes.length && lignes.at(-1) === '') lignes.pop();
      this.caracteres = ['blank', ...lignes, ' '];          // use_space_char = True
      this.o = Object.assign({
        limiteCote: 736, typeLimite: 'min', coteMax: 1600,     // coteMax : ajout (vitesse sur les pages A4)
        seuil: 0.2, seuilBoite: 0.4, unclip: 1.4, maxCandidats: 3000,
        hauteurRec: 48, largeurRec: 320, lotRec: 6, seuilScore: 0.5
      }, options);
    }

    // ------------------------------------------------------------ détection
    _redimDetection(img) {
      const cv = this.cv, h = img.rows, w = img.cols, o = this.o;
      let ratio = 1;
      if (o.typeLimite === 'min' && Math.min(h, w) < o.limiteCote) ratio = o.limiteCote / (h < w ? h : w);
      if (o.typeLimite === 'max' && Math.max(h, w) > o.limiteCote) ratio = o.limiteCote / (h > w ? h : w);
      if (o.coteMax && Math.max(h, w) * ratio > o.coteMax) ratio = o.coteMax / Math.max(h, w);
      let rh = Math.trunc(h * ratio), rw = Math.trunc(w * ratio);
      rh = Math.max(pyRound(rh / 32) * 32, 32);
      rw = Math.max(pyRound(rw / 32) * 32, 32);
      const out = new cv.Mat();
      cv.resize(img, out, new cv.Size(rw, rh), 0, 0, cv.INTER_LINEAR);
      return out;
    }

    static minBoite(cv, rect) {
      const pts = cv.RotatedRect.points(rect).map(p => [p.x, p.y]).sort((a, b) => a[0] - b[0]);
      let i1, i2, i3, i4;
      if (pts[1][1] > pts[0][1]) { i1 = 0; i4 = 1; } else { i1 = 1; i4 = 0; }
      if (pts[3][1] > pts[2][1]) { i2 = 2; i3 = 3; } else { i2 = 3; i3 = 2; }
      return [[pts[i1], pts[i2], pts[i3], pts[i4]], Math.min(rect.size.width, rect.size.height)];
    }

    _scoreBoite(pred, H, W, boite) {
      const cv = this.cv;
      const xs = boite.map(p => p[0]), ys = boite.map(p => p[1]);
      const xmin = Math.min(Math.max(Math.floor(Math.min(...xs)), 0), W - 1), xmax = Math.min(Math.max(Math.ceil(Math.max(...xs)), 0), W - 1);
      const ymin = Math.min(Math.max(Math.floor(Math.min(...ys)), 0), H - 1), ymax = Math.min(Math.max(Math.ceil(Math.max(...ys)), 0), H - 1);
      const mw = xmax - xmin + 1, mh = ymax - ymin + 1;
      const masque = cv.Mat.zeros(mh, mw, cv.CV_8UC1);
      const poly = cv.matFromArray(4, 1, cv.CV_32SC2, boite.flatMap(p => [Math.trunc(p[0] - xmin), Math.trunc(p[1] - ymin)]));
      const v = new cv.MatVector(); v.push_back(poly);
      cv.fillPoly(masque, v, new cv.Scalar(1));
      poly.delete(); v.delete();
      let s = 0, n = 0;
      const m = masque.data;
      for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (m[y * mw + x]) { s += pred[(y + ymin) * W + x + xmin]; n++; }
      masque.delete();
      return n ? s / n : 0;
    }

    async detecter(imgBGR) {
      const cv = this.cv, o = this.o;
      const srcH = imgBGR.rows, srcW = imgBGR.cols;
      const r = this._redimDetection(imgBGR);
      const H = r.rows, W = r.cols, d = r.data;
      const moy = [0.485, 0.456, 0.406], ec = [0.229, 0.224, 0.225];
      const entree = new Float32Array(3 * H * W);
      for (let i = 0; i < H * W; i++) for (let c = 0; c < 3; c++) entree[c * H * W + i] = (Math.fround(d[i * 3 + c] * Math.fround(1 / 255)) - moy[c]) / ec[c];
      r.delete();
      const x = new this.ort.Tensor('float32', entree, [1, 3, H, W]);
      const sortie = (await this.det.run({ [this.det.inputNames[0]]: x }))[this.det.outputNames[0]];
      const pred = sortie.data;                       // [1, 1, H, W]
      const bitmap = new cv.Mat(H, W, cv.CV_8UC1), b = bitmap.data;
      for (let i = 0; i < H * W; i++) b[i] = pred[i] > o.seuil ? 255 : 0;
      const contours = new cv.MatVector(), hier = new cv.Mat();
      cv.findContours(bitmap, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
      bitmap.delete(); hier.delete();
      const boites = [];
      const n = Math.min(contours.size(), o.maxCandidats);
      for (let k = 0; k < n; k++) {
        const c = contours.get(k);
        const rect = cv.minAreaRect(c);
        c.delete();
        const [pts, petit] = PPOCR.minBoite(cv, rect);
        if (petit < 3) continue;
        const score = this._scoreBoite(pred, H, W, pts);
        if (o.seuilBoite > score) continue;
        // « unclip » : agrandissement de la boîte de area × ratio / périmètre de chaque côté
        const aire = Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % 4]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
        const perim = pts.reduce((s, p, i) => s + norme(p, pts[(i + 1) % 4]), 0);
        const dist = aire * o.unclip / perim;
        const grand = { center: rect.center, size: { width: rect.size.width + 2 * dist, height: rect.size.height + 2 * dist }, angle: rect.angle };
        const [pts2, petit2] = PPOCR.minBoite(cv, grand);
        if (petit2 < 3 + 2) continue;
        boites.push(pts2.map(([px, py]) => [
          Math.min(Math.max(pyRound(px / W * srcW), 0), srcW),
          Math.min(Math.max(pyRound(py / H * srcH), 0), srcH)
        ]));
      }
      contours.delete();
      // ordre horaire, rognage, élimination des boîtes minuscules
      const out = [];
      for (const bx of boites) {
        const s = bx.map(p => p[0] + p[1]);
        const iMin = s.indexOf(Math.min(...s)), iMax = s.indexOf(Math.max(...s));
        const reste = bx.filter((_, i) => i !== iMin && i !== iMax);
        const diff = reste.map(p => p[1] - p[0]);
        const box = [bx[iMin], reste[diff[0] <= diff[1] ? 0 : 1], bx[iMax], reste[diff[0] <= diff[1] ? 1 : 0]]
          .map(([px, py]) => [Math.trunc(Math.min(Math.max(px, 0), srcW - 1)), Math.trunc(Math.min(Math.max(py, 0), srcH - 1))]);
        if (Math.trunc(norme(box[0], box[1])) <= 3 || Math.trunc(norme(box[0], box[3])) <= 3) continue;
        out.push(box);
      }
      return PPOCR.trier(out);
    }

    static trier(boites) {
      const b = boites.slice().sort((p, q) => p[0][1] - q[0][1] || p[0][0] - q[0][0]);
      for (let i = 0; i < b.length - 1; i++) {
        for (let j = i; j >= 0; j--) {
          if (Math.abs(b[j + 1][0][1] - b[j][0][1]) < 10 && b[j + 1][0][0] < b[j][0][0]) { [b[j], b[j + 1]] = [b[j + 1], b[j]]; }
          else break;
        }
      }
      return b;
    }

    // ------------------------------------------------------------ reconnaissance
    _decouper(img, box) {
      const cv = this.cv;
      const w = Math.trunc(Math.max(norme(box[0], box[1]), norme(box[2], box[3])));
      const h = Math.trunc(Math.max(norme(box[0], box[3]), norme(box[1], box[2])));
      const src = cv.matFromArray(4, 1, cv.CV_32FC2, box.flat());
      const dst = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, w, 0, w, h, 0, h]);
      const M = cv.getPerspectiveTransform(src, dst);
      const out = new cv.Mat();
      cv.warpPerspective(img, out, M, new cv.Size(w, h), cv.INTER_CUBIC, cv.BORDER_REPLICATE, new cv.Scalar());
      src.delete(); dst.delete(); M.delete();
      if (out.rows / out.cols >= 1.5) {   // np.rot90 : quart de tour anti-horaire
        const t = new cv.Mat(); cv.rotate(out, t, cv.ROTATE_90_COUNTERCLOCKWISE); out.delete();
        return t;
      }
      return out;
    }

    async reconnaitre(decoupes) {
      const cv = this.cv, o = this.o, H = o.hauteurRec;
      const ratios = decoupes.map(m => m.cols / m.rows);
      const ordre = ratios.map((r, i) => [r, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[1]);
      const res = new Array(decoupes.length);
      for (let deb = 0; deb < ordre.length; deb += o.lotRec) {
        const lot = ordre.slice(deb, deb + o.lotRec);
        let maxRatio = o.largeurRec / H;
        for (const i of lot) maxRatio = Math.max(maxRatio, ratios[i]);
        const W = Math.trunc(H * maxRatio);
        const entree = new Float32Array(lot.length * 3 * H * W);   // zéros = remplissage
        const largeurs = [];
        lot.forEach((i, k) => {
          const m = decoupes[i];
          const rw = Math.ceil(H * ratios[i]) > W ? W : Math.ceil(H * ratios[i]);
          largeurs[k] = rw;
          const r = new cv.Mat();
          cv.resize(m, r, new cv.Size(rw, H), 0, 0, cv.INTER_LINEAR);
          const d = r.data, base = k * 3 * H * W;
          for (let y = 0; y < H; y++) for (let x = 0; x < rw; x++) for (let c = 0; c < 3; c++) {
            entree[base + c * H * W + y * W + x] = (d[(y * rw + x) * 3 + c] / 255 - 0.5) / 0.5;
          }
          r.delete();
        });
        if (this.pause) await this.pause();   // laisse la page respirer entre deux lots de lignes
        const t = new this.ort.Tensor('float32', entree, [lot.length, 3, H, W]);
        const sortie = (await this.rec.run({ [this.rec.inputNames[0]]: t }))[this.rec.outputNames[0]];
        const [, T, C] = sortie.dims, p = sortie.data;
        lot.forEach((i, k) => {
          res[i] = this._decoderCTC(p, k * T * C, T, C);
          // position de chaque caractère le long de la ligne (0 = bord gauche, 1 = bord droit) : sert à n'afficher que la valeur
          for (const ch of res[i].caracteres) ch.x = Math.min(1, ch.x * W / largeurs[k]);
        });
      }
      return res;
    }

    _decoderCTC(p, base, T, C) {
      const idx = new Array(T), prob = new Array(T), alt = new Array(T);
      for (let t = 0; t < T; t++) {
        let b1 = 0, b2 = -1;
        const o = base + t * C;
        for (let c = 1; c < C; c++) {
          if (p[o + c] > p[o + b1]) { b2 = b1; b1 = c; }
          else if (b2 < 0 || p[o + c] > p[o + b2]) b2 = c;
        }
        idx[t] = b1; prob[t] = p[o + b1]; alt[t] = b2;
      }
      const caracteres = [];
      for (let t = 0; t < T; t++) {
        if (idx[t] === 0) continue;
        if (t > 0 && idx[t] === idx[t - 1]) continue;
        caracteres.push({
          c: this.caracteres[idx[t]], p: prob[t], x: (t + 0.5) / T,
          alt: alt[t] > 0 ? this.caracteres[alt[t]] : null, palt: alt[t] >= 0 ? p[base + t * C + alt[t]] : 0
        });
      }
      const texte = caracteres.map(x => x.c).join('');
      const score = caracteres.length ? caracteres.reduce((s, x) => s + x.p, 0) / caracteres.length : 0;
      return { texte, score, caracteres };
    }

    /** imgBGR : cv.Mat 8 bits 3 canaux (ordre B, G, R). */
    async lire(imgBGR) {
      const t0 = performance.now();
      const boites = await this.detecter(imgBGR);
      const t1 = performance.now();
      if (this.pause) await this.pause();
      const decoupes = boites.map(b => this._decouper(imgBGR, b));
      const rec = decoupes.length ? await this.reconnaitre(decoupes) : [];
      decoupes.forEach(m => m.delete());
      const lignes = [];
      boites.forEach((b, i) => { if (rec[i].score >= this.o.seuilScore) lignes.push(Object.assign({ boite: b }, rec[i])); });
      this.derniersTemps = { detection: t1 - t0, reconnaissance: performance.now() - t1 };
      return lignes;
    }
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { PPOCR };
  else racine.PPOCR = PPOCR;
})(typeof window !== 'undefined' ? window : globalThis);
