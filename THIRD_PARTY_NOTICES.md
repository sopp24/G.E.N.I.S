# Bibliothèques tierces auto-hébergées

G.E.N.I.S ne charge **aucun script depuis un CDN**. Les bibliothèques ci-dessous sont copiées dans le dépôt (fichiers `vendor-*`, `tesseract-core-*`, `*.traineddata`), régénérables avec `npm run vendor` (`vendor-build.mjs`) à partir des versions épinglées dans `package.json`. Leurs empreintes SHA-256 sont listées dans `vendor-manifest.json` et vérifiées par `npm test` : toute modification accidentelle ou malveillante fait échouer les tests.

| Fichier(s) | Projet | Version | Licence | Usage |
|---|---|---|---|---|
| `vendor-three.js` | three.js (+ OrbitControls, GLTFLoader, OBJLoader, STLLoader) | 0.187.0 | MIT | Atelier 3D |
| `vendor-mediapipe.js`, `vendor-mediapipe-wasm.js`, `vendor-mediapipe.wasm` | MediaPipe Tasks Vision (Google) | 1.2.3 | Apache-2.0 | SENSE mode (détection des mains). **Modifié** : la télémétrie d'usage (envoi de mesures vers `odml.pa.googleapis.com`) est neutralisée par `vendor-build.mjs`. |
| `vendor-hand-landmarker.task` | Modèle MediaPipe Hand Landmarker (float16, v1) | 2023-04 | Apache-2.0 | SENSE mode. Source officielle : `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task` — SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` (vérifiable : téléchargez-le et comparez avec `shasum -a 256`). |
| `vendor-pdf.js`, `vendor-pdf-worker.js` | pdf.js (Mozilla) | 4.10.38 | Apache-2.0 | Lecture des PDF joints (évaluation de code désactivée) |
| `vendor-mammoth.js` | mammoth (+ dépendances MIT/BSD regroupées) | 1.9.0 | BSD-2-Clause | Lecture des DOCX joints |
| `vendor-jszip.js` | JSZip | 3.10.1 | MIT (double licence MIT ou GPL-3.0, utilisée sous MIT) | Lecture des PPTX et XLSX joints |
| `vendor-tesseract.js`, `vendor-tesseract-worker.js` | Tesseract.js | 5.1.1 | Apache-2.0 | Reconnaissance de texte dans les images jointes |
| `tesseract-core-simd-lstm.wasm.js`, `tesseract-core-lstm.wasm.js` | tesseract.js-core (moteur Tesseract compilé en WebAssembly) | 5.1.1 | Apache-2.0 | idem |
| `fra.traineddata`, `eng.traineddata` | Données Tesseract « best_int » (via `@tesseract.js-data`) | 4.0.0 | Apache-2.0 (données), MIT (paquet) | idem |

La bibliothèque XLSX précédente (SheetJS 0.18.5, chargée depuis esm.sh) a été **retirée** : cette version comporte des vulnérabilités connues (pollution de prototype, déni de service) lors de la lecture de fichiers non fiables. Les classeurs `.xlsx` sont désormais lus par un extracteur interne (`files.js`) ; l'ancien format binaire `.xls` n'est plus pris en charge.

## Fenêtres redimensionnables

Le redimensionnement des fenêtres utilise les événements de pointeur, les styles CSS et les commandes clavier déjà fournis par le navigateur, ainsi que l'API SENSE existante. Aucune bibliothèque tierce ni dépendance supplémentaire n'est ajoutée pour cette fonction.

## Ressources 3D du catalogue

Les six ressources 3D du catalogue (cinq fichiers `.glb` et une archive `.glb.gz`) sont des **ressources statiques** rangées dans `models/`, pas des bibliothèques JavaScript ni des dépendances npm. Ils ne sont donc pas inclus dans `vendor-manifest.json` et ne sont pas régénérés par `npm run vendor`. Leur provenance et leurs droits d'utilisation doivent être documentés séparément avec les ressources avant toute redistribution ; la présente liste de bibliothèques ne vaut pas attribution de licence pour ces modèles. Ce dossier de ressources ne doit pas être confondu avec la rubrique **Atelier > Modèles** de l'interface.


Les textes complets des licences sont disponibles dans chaque paquet npm (`node_modules/<paquet>/LICENSE` après `npm install`) et sur les dépôts officiels des projets.
