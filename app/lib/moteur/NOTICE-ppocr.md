# Composants tiers (version 3)

| Fichier | Composant | Licence |
| --- | --- | --- |
| `ppocr_det.onnx`, `ppocr_rec.onnx`, `ppocr_dict.txt` | Modèles PP-OCR v6 « tiny » (PaddleOCR, © PaddlePaddle Authors), au format ONNX tel que distribué par onnxocr 4.0.0 | Apache 2.0 — voir `LICENSE-onnxocr` |
| `../ppocr.js` | Portage JavaScript de la chaîne de traitement d'onnxocr 4.0.0 (détection DB, découpe, décodage CTC), modifié : exécution via OpenCV.js et ONNX Runtime Web, probabilité et alternative de chaque caractère | Apache 2.0 — voir `LICENSE-onnxocr` |
| `pdf.min.mjs`, `pdf.worker.min.mjs` | PDF.js 4.10.38 (Mozilla), version « legacy » | Apache 2.0 — https://github.com/mozilla/pdf.js/blob/master/LICENSE |
| `../fastmrz.js` | Portage de fastmrz 3.1.1 (voir `../../test-lecture-v2/lib/NOTICE.md`) | Apache 2.0 |

OpenCV.js, ONNX Runtime Web et le modèle MRZ sont partagés avec la version 2 (`../../test-lecture-v2/lib/`).
