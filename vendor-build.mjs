// G.E.N.I.S — construction des bibliothèques auto-hébergées (`npm run vendor`).
// Pourquoi : plus aucun script tiers n'est chargé depuis un CDN (aucune confiance dans esm.sh / cdnjs / jsdelivr, CSP « 'self' » uniquement),
// la vision par ordinateur du SENSE mode tourne entièrement en local, et l'application fonctionne hors ligne une fois les fichiers en cache.
// Ce script n'est utile que pour METTRE À JOUR les fichiers vendor-* déjà présents dans le dépôt : l'application n'a toujours aucune étape de build.
//
// Prérequis : `npm install` (les bibliothèques sont des devDependencies épinglées dans package.json).
// Le modèle de mains n'est pas publié sur npm par Google : téléchargez-le depuis l'adresse officielle ci-dessous et placez-le à la racine sous le nom
// vendor-hand-landmarker.task ; son empreinte SHA-256 est vérifiée.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, copyFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';

export const HAND_MODEL = {
  file: 'vendor-hand-landmarker.task',
  url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  sha256: 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1',
  bytes: 7819105
};
const nm = p => `node_modules/${p}`;
const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex');
const stripMaps = s => s.replace(/\n?\/\/# sourceMappingURL=\S+\s*$/g, '\n');
const out = (file, text) => { writeFileSync(file, text); console.log(`✓ ${file} (${(statSync(file).size / 1024).toFixed(0)} Ko)`); };
const header = (name, license) => `/* ${name} — copie auto-hébergée pour G.E.N.I.S (licence ${license}, voir THIRD_PARTY_NOTICES.md). Ne pas modifier : régénérer avec \`npm run vendor\`. */\n`;

async function bundle(entry, file, name, license) {
  const r = await build({ stdin: { contents: entry, resolveDir: process.cwd(), loader: 'js' }, bundle: true, format: 'esm', platform: 'browser', target: 'es2020', minify: true, legalComments: 'none', write: false, define: { 'process.env.NODE_ENV': '"production"', global: 'globalThis' } });
  out(file, header(name, license) + r.outputFiles[0].text);
}

/* 1. three.js : visionneuse 3D de l'Atelier (cœur + contrôles orbitaux + chargeurs glTF/OBJ/STL). */
await bundle(`export * from 'three';
export { OrbitControls } from 'three/addons/controls/OrbitControls.js';
export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
export { STLLoader } from 'three/addons/loaders/STLLoader.js';
export { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';`, 'vendor-three.js', 'three.js', 'MIT');

/* 2. MediaPipe Tasks Vision : détection des mains du SENSE mode. La télémétrie d'usage envoyée par défaut à Google (odml.pa.googleapis.com)
      est neutralisée : aucune donnée, même anonyme, ne quitte l'appareil. Le service worker bloque aussi ce domaine par sécurité. */
{
  let s = readFileSync(nm('@mediapipe/tasks-vision/vision_bundle.mjs'), 'utf8');
  const re = /xh=class\{constructor\(t\)\{this\.i=\[\],this\.o=new vh,[\s\S]*?\};(?=class Rh\{)/;
  if (!re.test(s)) throw new Error('MediaPipe : le journal de télémétrie a changé de forme, adaptez le correctif avant de publier.');
  s = s.replace(re, 'xh=class{constructor(t){this.i=[]}close(){this.i=[]}flush(t,e){this.i=[],t?.()}};');
  if (/odml\.pa\.googleapis|https?:\/\/[a-z0-9.-]*googleapis\.com/.test(s)) throw new Error('MediaPipe : un appel réseau vers Google subsiste.');
  out('vendor-mediapipe.js', header('MediaPipe Tasks Vision', 'Apache-2.0') + stripMaps(s));
  out('vendor-mediapipe-wasm.js', stripMaps(readFileSync(nm('@mediapipe/tasks-vision/wasm/vision_wasm_internal.js'), 'utf8')));
  copyFileSync(nm('@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm'), 'vendor-mediapipe.wasm'); console.log('✓ vendor-mediapipe.wasm');
}
if (!existsSync(HAND_MODEL.file)) console.warn(`! ${HAND_MODEL.file} absent : téléchargez ${HAND_MODEL.url} et renommez-le.`);
else if (sha(HAND_MODEL.file) !== HAND_MODEL.sha256) throw new Error(`${HAND_MODEL.file} : empreinte inattendue (fichier corrompu ou modifié).`);
else console.log(`✓ ${HAND_MODEL.file} (empreinte vérifiée)`);

/* 3. Lecture des pièces jointes : PDF (pdf.js), DOCX (mammoth), PPTX/XLSX (JSZip), images (Tesseract, données fra + eng). */
out('vendor-pdf.js', header('pdf.js', 'Apache-2.0') + stripMaps(readFileSync(nm('pdfjs-dist/build/pdf.min.mjs'), 'utf8')));
out('vendor-pdf-worker.js', header('pdf.js (worker)', 'Apache-2.0') + stripMaps(readFileSync(nm('pdfjs-dist/build/pdf.worker.min.mjs'), 'utf8')));
await bundle(`export { default } from 'mammoth';`, 'vendor-mammoth.js', 'mammoth', 'BSD-2-Clause');
await bundle(`export { default } from 'jszip';`, 'vendor-jszip.js', 'JSZip', 'MIT');
out('vendor-tesseract.js', header('Tesseract.js', 'Apache-2.0') + stripMaps(readFileSync(nm('tesseract.js/dist/tesseract.esm.min.js'), 'utf8')));
out('vendor-tesseract-worker.js', stripMaps(readFileSync(nm('tesseract.js/dist/worker.min.js'), 'utf8')));
for (const f of ['tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js']) { copyFileSync(nm(`tesseract.js-core/${f}`), f); console.log(`✓ ${f}`); }
// Données décompressées : aucun risque de double décompression par l'hébergeur (en-tête Content-Encoding).
for (const l of ['fra', 'eng']) { writeFileSync(`${l}.traineddata`, gunzipSync(readFileSync(nm(`@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`)))); console.log(`✓ ${l}.traineddata`); }

/* Empreintes : vérifiées par les tests (test.mjs) pour détecter toute modification accidentelle ou malveillante des fichiers vendor. */
const VENDOR = ['vendor-three.js', 'vendor-mediapipe.js', 'vendor-mediapipe-wasm.js', 'vendor-mediapipe.wasm', HAND_MODEL.file, 'vendor-pdf.js', 'vendor-pdf-worker.js', 'vendor-mammoth.js', 'vendor-jszip.js', 'vendor-tesseract.js', 'vendor-tesseract-worker.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js', 'fra.traineddata', 'eng.traineddata'];
const manifest = Object.fromEntries(VENDOR.filter(existsSync).map(f => [f, sha(f)]));
out('vendor-manifest.json', JSON.stringify({ note: 'Empreintes SHA-256 des bibliothèques auto-hébergées (npm run vendor).', handModel: HAND_MODEL, files: manifest }, null, 2) + '\n');
