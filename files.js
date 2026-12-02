/* G.E.N.I.S — lecture des fichiers fournis par l'utilisateur (pièces jointes). Toutes les bibliothèques d'extraction sont AUTO-HÉBERGÉES (vendor-*.js,
   construites par `npm run vendor`, empreintes vérifiées par les tests) et chargées à la demande : aucun script tiers venant d'un CDN, aucun envoi du fichier.
   Défenses : taille maximale, archives bornées (anti « zip bomb »), XML lu avec DOMParser (aucune entité externe), pdf.js sans évaluation de code. */
export const MAX_BYTES = 15 * 1048576, MAX_CHARS = 60000, MAX_UNZIPPED = 60 * 1048576;
const TEXT = /\.(txt|md|csv|tsv|json|html?|xml|log|ya?ml|js|ts|css|py|java|c|cpp|cs|sql|sh|ini|toml)$/i;
export const MODEL_EXT = /\.(glb|gltf|obj|stl)$/i;
const base = () => new URL('./', globalThis.location?.href || 'https://localhost/').href;

async function pdfText(file) {
  const pdfjs = await import('./vendor-pdf.js'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor-pdf-worker.js', base()).href;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, enableXfa: false, disableFontFace: true, useSystemFonts: false }).promise; let out = '';
  try { for (let i = 1; i <= Math.min(pdf.numPages, 80) && out.length < MAX_CHARS; i++) out += `\n[Page ${i}]\n` + (await (await pdf.getPage(i)).getTextContent()).items.map(x => x.str).join(' '); }
  finally { pdf.destroy?.(); }
  return out;
}
async function docxText(file) { const m = (await import('./vendor-mammoth.js')).default; return String((await m.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value || ''); }

/** Ouvre une archive Office avec des limites strictes (taille décompressée annoncée, nombre d'entrées). */
async function openZip(file) {
  const JSZip = (await import('./vendor-jszip.js')).default, zip = await JSZip.loadAsync(await file.arrayBuffer());
  const entries = Object.values(zip.files); if (entries.length > 4000) throw new Error('Archive trop complexe pour être lue en toute sécurité.');
  const total = entries.reduce((s, e) => s + (e._data?.uncompressedSize || 0), 0); if (total > MAX_UNZIPPED) throw new Error('Fichier trop volumineux une fois décompressé.');
  return zip;
}
const xml = s => { const d = new DOMParser().parseFromString(s, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new Error('Fichier Office endommagé.'); return d; };
const byLocal = (node, name) => [...node.getElementsByTagName('*')].filter(e => e.localName === name);
/** XLSX sans dépendance vulnérable : chaînes partagées + feuilles, converties en CSV. (L'ancien format binaire .xls n'est plus lu : exportez-le en .xlsx ou .csv.) */
export async function xlsxText(file) {
  const zip = await openZip(file), read = async p => (zip.file(p) ? zip.file(p).async('string') : '');
  const shared = byLocal(xml((await read('xl/sharedStrings.xml')) || '<sst/>'), 'si').map(si => byLocal(si, 't').map(t => t.textContent).join(''));
  const wb = xml(await read('xl/workbook.xml') || '<workbook/>'), rels = xml(await read('xl/_rels/workbook.xml.rels') || '<Relationships/>');
  const target = Object.fromEntries(byLocal(rels, 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const sheets = byLocal(wb, 'sheet').slice(0, 10).map(s => ({ name: s.getAttribute('name') || 'Feuille', path: 'xl/' + String(target[s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')] || '').replace(/^\/?xl\//, '').replace(/^\//, '') }));
  const col = ref => { let n = 0; for (const ch of String(ref).replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const csv = v => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v), out = [];
  for (const s of sheets) {
    const src = await read(s.path); if (!src) continue; const rows = [];
    for (const r of byLocal(xml(src), 'row').slice(0, 5000)) {
      const line = [];
      for (const c of byLocal(r, 'c')) {
        const t = c.getAttribute('t'), v = byLocal(c, 'v')[0]?.textContent ?? '', idx = Math.min(col(c.getAttribute('r') || 'A'), 200);
        line[idx] = t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? byLocal(c, 't').map(x => x.textContent).join('') : t === 'b' ? (v === '1' ? 'VRAI' : 'FAUX') : v;
      }
      rows.push(Array.from(line, x => csv(String(x ?? ''))).join(','));
    }
    out.push(`[Feuille : ${s.name}]\n${rows.join('\n')}`);
  }
  return out.join('\n\n');
}
async function pptxText(file) {
  const zip = await openZip(file), names = Object.keys(zip.files).filter(x => /^ppt\/slides\/slide\d+\.xml$/.test(x)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/))).slice(0, 200), out = [];
  for (const [i, n] of names.entries()) out.push(`[Diapositive ${i + 1}]\n` + byLocal(xml(await zip.files[n].async('string')), 't').map(t => t.textContent).join(' '));
  return out.join('\n\n');
}
async function ocrText(file) {
  const T = await import('./vendor-tesseract.js'), create = T.createWorker || T.default?.createWorker; if (!create) throw new Error('Moteur de reconnaissance de texte indisponible.');
  const w = await create('fra+eng', 1, { workerPath: new URL('vendor-tesseract-worker.js', base()).href, corePath: base(), langPath: base(), workerBlobURL: false, gzip: false, cacheMethod: 'none' });
  try { return (await w.recognize(file)).data.text; } finally { await w.terminate(); }
}
/** Retourne { name, size, text, truncated }. Lève une erreur lisible si le format n'est pas pris en charge. */
export async function extractFile(file) {
  if (file.size > MAX_BYTES) throw new Error(`« ${file.name} » dépasse ${MAX_BYTES / 1048576} Mo.`);
  const n = file.name, t = file.type || '', ext = (n.split('.').pop() || '').toLowerCase(); let text;
  if (TEXT.test(n) || t.startsWith('text/') || t === 'application/json') text = await file.text();
  else if (ext === 'pdf' || t === 'application/pdf') text = await pdfText(file);
  else if (ext === 'docx') text = await docxText(file);
  else if (ext === 'xlsx') text = await xlsxText(file);
  else if (ext === 'xls') throw new Error('L’ancien format .xls n’est pas lu (bibliothèque vulnérable retirée) : enregistrez le classeur en .xlsx ou .csv.');
  else if (ext === 'pptx') text = await pptxText(file);
  else if (t.startsWith('image/')) text = await ocrText(file);
  else throw new Error('Format non pris en charge. Formats acceptés : texte, CSV, JSON, HTML, PDF, DOCX, XLSX, PPTX et images (modèles 3D : GLB, glTF, OBJ, STL dans l’Atelier).');
  text = String(text).replace(/\u0000/g, '').trim();
  if (!text) throw new Error(`Aucun texte lisible dans « ${n} ».`);
  return { name: n, size: file.size, text: text.slice(0, MAX_CHARS), truncated: text.length > MAX_CHARS };
}
