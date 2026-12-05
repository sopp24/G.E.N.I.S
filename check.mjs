// Vérification statique : tous les JavaScript du dépôt sont analysés comme modules ES (acorn), les manifestes JSON sont validés. `npm run check`.
import { parse } from 'acorn';
import { readFileSync, readdirSync } from 'node:fs';

const THIRD_PARTY = /^(vendor-|tesseract-core-)/; // bibliothèques auto-hébergées : vérifiées par empreinte, pas par analyse
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  if (entry.isDirectory()) return ['.git', 'node_modules'].includes(entry.name) ? [] : walk(`${dir}/${entry.name}`);
  return entry.isFile() ? [`${dir}/${entry.name}`] : [];
});
let bad = 0;
for (const file of walk('.').filter(f => /\\.m?js$/i.test(f) && !THIRD_PARTY.test(f.split('/').pop()))) {
  try { parse(readFileSync(file, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' }); }
  catch (e) { bad++; console.error(`✗ ${file}:${e.loc?.line}:${e.loc?.column} ${e.message}`); }
}
for (const file of ['manifest.webmanifest', 'package.json', 'package-lock.json', 'vendor-manifest.json', 'MANIFEST.json', 'chrome-extension/manifest.json']) {
  try { JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { bad++; console.error(`✗ ${file}: ${e.message}`); }
}
if (bad) process.exit(1);
console.log('✓ syntaxe JavaScript et manifestes JSON valides');
