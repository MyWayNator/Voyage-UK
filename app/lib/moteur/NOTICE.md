# Composants tiers

| Fichier | Composant | Licence |
| --- | --- | --- |
| `opencv.js` | OpenCV 4.10.0 (build JavaScript officielle, paquet @techstark/opencv-js) | Apache 2.0 — voir `LICENSE-opencv` |
| `ort.wasm.min.js`, `ort-wasm-simd-threaded.*` | ONNX Runtime Web 1.20.1, © Microsoft Corporation | MIT — https://github.com/microsoft/onnxruntime/blob/main/LICENSE |
| `mrz_rec.onnx` | Modèle de reconnaissance MRZ de fastmrz 3.1.1, © Sivakumar Mahalingam | Apache 2.0 — voir `LICENSE-fastmrz` |
| `../fastmrz.js` | Portage en JavaScript de fastmrz 3.1.1 (détecteur, reconnaissance, réparation), modifié : ajout du format CNI française ancien modèle, exécution via OpenCV.js et ONNX Runtime Web | Apache 2.0 — voir `LICENSE-fastmrz` |

Source de fastmrz : https://github.com/sivakumar-mahalingam/fastmrz
