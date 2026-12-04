/* G.E.N.I.S — Atelier : langage de modélisation déclaratif, sûr et testable (aucun DOM, aucune exécution de code).
   - compileExpr : expressions mathématiques (x, y, t…) compilées en fonctions SANS aucune évaluation dynamique de code (descente récursive, liste blanche).
   - validateScene : une « scène » JSON (produite par l'IA ou par un préréglage) est nettoyée, bornée et normalisée avant tout rendu 3D.
   - presetScene : modèles procéduraux prêts à l'emploi (formes, molécules, atome, ADN, système solaire, engrenage, maison, fusée…).
   - validatePlot : graphiques 2D (fonctions et séries de données). */
import { norm } from './util.js';

/* ---------- Expressions ---------- */
const FN1 = { sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10, log2: Math.log2, floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign, cbrt: Math.cbrt };
const FN2 = { min: Math.min, max: Math.max, pow: Math.pow, atan2: Math.atan2, hypot: Math.hypot, mod: (a, b) => ((a % b) + b) % b };
const CONST = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2 };
export const EXPR_HELP = 'Opérations + − × ÷ ^, parenthèses, fonctions sin cos tan asin acos atan sinh cosh tanh sqrt abs exp ln log log2 floor ceil round sign cbrt min max pow atan2 hypot mod, constantes pi e tau phi.';
/** Normalise l'écriture humaine : « y = 2x² », « f(x)=sin x », « z = x·y ». */
export function cleanExpr(raw, vars = ['x']) {
  let s = String(raw ?? '').trim().toLowerCase().replace(/[²]/g, '^2').replace(/[³]/g, '^3').replace(/[×·∙]/g, '*').replace(/÷/g, '/').replace(/[−–—]/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt');
  s = s.replace(/^\s*(?:[a-z](?:\s*\([a-z,\s]*\))?\s*=)\s*/, ''); // « y = », « f(x) = », « z(x,y) = »
  if (!/\b(?:min|max|pow|atan2|hypot|mod)\b/.test(s)) s = s.replace(/(\d),(\d)/g, '$1.$2');
  for (const f of Object.keys(FN1)) s = s.replace(new RegExp(`(^|[^a-z])${f}\\s+(${vars.join('|')}|\\d+(?:\\.\\d+)?)(?![a-z0-9.])`, 'g'), `$1${f}($2)`); // « sin x », « 3sin x » → « sin(x) »
  return s.trim();
}
/** Compile une expression en fonction (vars → nombre). Lève une Error lisible si l'expression est invalide. */
export function compileExpr(raw, vars = ['x']) {
  const src = cleanExpr(raw, vars);
  if (!src || src.length > 200) throw new Error('Expression vide ou trop longue.');
  if (!/^[\d\s+\-*/^().,%a-z_]+$/.test(src)) throw new Error('Caractères non autorisés dans l’expression.');
  const T = src.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|[a-z_][a-z0-9_]*|[-+*/^%(),]/g) || [];
  if (T.join('').length !== src.replace(/\s+/g, '').length || T.length > 300) throw new Error('Expression non comprise.');
  // multiplication implicite : 2x, 2(x+1), (x)(y), x y, 3sin(x)
  const toks = [];
  for (const t of T) {
    const prev = toks[toks.length - 1], valueEnd = prev && (/^[\d.]/.test(prev) || prev === ')' || (/^[a-z_]/.test(prev) && !FN1[prev] && !FN2[prev]));
    const valueStart = /^[\d.]/.test(t) || t === '(' || /^[a-z_]/.test(t);
    if (valueEnd && valueStart && !(t === '(' && /^[a-z_]/.test(prev) && (FN1[prev] || FN2[prev]))) toks.push('*');
    toks.push(t);
  }
  let i = 0, depth = 0;
  const eat = x => (toks[i] === x ? (i++, true) : false), need = x => { if (!eat(x)) throw new Error('Expression non comprise (parenthèse ou virgule manquante).'); };
  const guard = () => { if (++depth > 60) throw new Error('Expression trop imbriquée.'); };
  function expr() { guard(); let a = term(); for (;;) { if (eat('+')) { const l = a, r = term(); a = v => l(v) + r(v); } else if (eat('-')) { const l = a, r = term(); a = v => l(v) - r(v); } else { depth--; return a; } } }
  function term() { let a = unary(); for (;;) { if (eat('*')) { const l = a, r = unary(); a = v => l(v) * r(v); } else if (eat('/')) { const l = a, r = unary(); a = v => l(v) / r(v); } else if (eat('%')) { const l = a, r = unary(); a = v => l(v) % r(v); } else return a; } }
  function unary() { if (eat('-')) { const f = unary(); return v => -f(v); } if (eat('+')) return unary(); return power(); }
  function power() { const b = primary(); if (eat('^')) { const e = unary(); return v => Math.pow(b(v), e(v)); } return b; }
  function primary() {
    const t = toks[i++]; if (t == null) throw new Error('Expression incomplète.');
    if (/^[\d.]/.test(t)) { const n = Number(t); if (!Number.isFinite(n)) throw new Error('Nombre invalide.'); return () => n; }
    if (t === '(') { const f = expr(); need(')'); return f; }
    if (Object.hasOwn(CONST, t)) { const c = CONST[t]; return () => c; }
    const vi = vars.indexOf(t); if (vi >= 0) return v => v[vi];
    if (Object.hasOwn(FN1, t)) { need('('); const a = expr(); need(')'); const f = FN1[t]; return v => f(a(v)); }
    if (Object.hasOwn(FN2, t)) { need('('); const args = [expr()]; while (eat(',')) args.push(expr()); need(')'); if (args.length < 2 && t !== 'hypot') throw new Error(`${t} attend deux valeurs.`); const f = FN2[t]; return v => f(...args.map(g => g(v))); }
    throw new Error(`« ${t} » n’est pas reconnu. Variables : ${vars.join(', ')}.`);
  }
  const f = expr(); if (i < toks.length) throw new Error('Expression non comprise.');
  const fn = (...a) => { const r = f(a); return Number.isFinite(r) ? r : NaN; };
  fn.source = src; return fn;
}

/* ---------- Bornes ---------- */
const num = (v, d, lo, hi) => { const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const vec = (v, d = [0, 0, 0], lo = -1e4, hi = 1e4) => (Array.isArray(v) ? [0, 1, 2].map(k => num(v[k], d[k], lo, hi)) : typeof v === 'number' ? [num(v, d[0], lo, hi), num(v, d[0], lo, hi), num(v, d[0], lo, hi)] : d.slice());
const color = (c, d) => { const s = String(c ?? '').trim().toLowerCase(); if (/^#[0-9a-f]{6}$/.test(s)) return s; if (/^#[0-9a-f]{3}$/.test(s)) return '#' + s.slice(1).split('').map(x => x + x).join(''); return NAMED[norm(s)] || d; };
export const parseColor = c => color(c, '');
const text = (s, n = 60) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
export const NAMED = { blanc: '#f4f6f7', white: '#f4f6f7', noir: '#1b1f23', black: '#1b1f23', gris: '#8d979e', gray: '#8d979e', grey: '#8d979e', rouge: '#f2766d', red: '#f2766d', vert: '#86dba6', green: '#86dba6', bleu: '#5aa9ff', blue: '#5aa9ff', jaune: '#f2d46d', yellow: '#f2d46d', orange: '#f2a65a', violet: '#b48cf2', purple: '#b48cf2', rose: '#f29ac4', pink: '#f29ac4', turquoise: '#4ff0e2', cyan: '#4ff0e2', ambre: '#f2c46d', amber: '#f2c46d', glace: '#9bd7ff', ice: '#9bd7ff', or: '#e8c15a', gold: '#e8c15a', argent: '#c9d1d6', silver: '#c9d1d6', marron: '#a0704a', brown: '#a0704a', menthe: '#86dba6' };
export const SHAPES = ['box', 'sphere', 'cylinder', 'cone', 'pyramid', 'torus', 'torusKnot', 'capsule', 'plane', 'ring', 'tetrahedron', 'octahedron', 'dodecahedron', 'icosahedron', 'line', 'tube', 'label', 'gear', 'surface'];
export const LIMITS = { objects: 300, points: 1000, totalPoints: 20000, surfaceRes: 120 };
const ALIAS = { cube: 'box', boite: 'box', boîte: 'box', pave: 'box', sphere: 'sphere', boule: 'sphere', cylindre: 'cylinder', cone: 'cone', pyramide: 'pyramid', tore: 'torus', donut: 'torus', noeud: 'torusKnot', knot: 'torusKnot', torusknot: 'torusKnot', gelule: 'capsule', plan: 'plane', anneau: 'ring', tetraedre: 'tetrahedron', octaedre: 'octahedron', dodecaedre: 'dodecahedron', icosaedre: 'icosahedron', ligne: 'line', tube: 'tube', texte: 'label', text: 'label', etiquette: 'label', engrenage: 'gear', surface: 'surface' };
const points = (p, budget) => (Array.isArray(p) ? p.slice(0, Math.min(LIMITS.points, budget)).map(q => vec(q)) : []);

/** Nettoie une scène : formes connues uniquement, nombres bornés, couleurs validées, textes courts. Retourne { scene, warnings }. */
export function validateScene(input) {
  const src = typeof input === 'string' ? (() => { try { return JSON.parse(input); } catch { throw new Error('La scène doit être un objet JSON valide.'); } })() : input;
  if (!src || typeof src !== 'object') throw new Error('Scène vide.');
  const list = Array.isArray(src.objects) ? src.objects : Array.isArray(src) ? src : [];
  const warnings = []; let budget = LIMITS.totalPoints;
  if (list.length > LIMITS.objects) warnings.push(`Scène limitée à ${LIMITS.objects} objets (${list.length} demandés).`);
  const objects = [];
  for (const [k, o] of list.slice(0, LIMITS.objects).entries()) {
    if (!o || typeof o !== 'object') continue;
    const raw = String(o.shape || o.type || '').trim(), shape = SHAPES.includes(raw) ? raw : ALIAS[norm(raw).replace(/\s+/g, '')] || '';
    if (!shape) { warnings.push(`Forme inconnue ignorée : « ${text(raw, 24) || '?'} ».`); continue; }
    const out = { name: text(o.name || o.label || `${shape} ${k + 1}`), shape, position: vec(o.position), rotation: vec(o.rotation, [0, 0, 0], -3600, 3600), scale: vec(o.scale ?? 1, [1, 1, 1], 0.001, 1000), color: color(o.color, '#dfe7ea'), opacity: num(o.opacity, 1, 0.05, 1), wireframe: !!o.wireframe, emissive: !!o.emissive };
    if (o.size != null) out.size = vec(o.size, [1, 1, 1], 0.001, 1e4);
    for (const key of ['radius', 'radius_top', 'radius_bottom', 'height', 'tube', 'inner', 'outer', 'length', 'thickness']) if (o[key] != null) out[key] = num(o[key], 1, 0.0005, 1e4);
    for (const key of ['p', 'q', 'teeth', 'segments']) if (o[key] != null) out[key] = Math.round(num(o[key], 3, 1, 128));
    if (Array.isArray(o.from) && Array.isArray(o.to)) { out.from = vec(o.from); out.to = vec(o.to); }
    if (shape === 'line' || shape === 'tube') { out.points = points(o.points, budget); budget -= out.points.length; if (out.points.length < 2) { warnings.push(`« ${out.name} » : au moins deux points sont nécessaires.`); continue; } }
    if (shape === 'label') { out.text = text(o.text || o.name, 40); if (!out.text) continue; out.size = vec(o.size ?? 0.4, [0.4, 0.4, 0.4], 0.01, 100); }
    if (shape === 'surface') {
      try { compileExpr(o.expression || 'sin(x)*cos(y)', ['x', 'y']); } catch (e) { warnings.push(`« ${out.name} » : ${e.message}`); continue; }
      out.expression = cleanExpr(o.expression || 'sin(x)*cos(y)', ['x', 'y']); out.range = [num(o.range?.[0] ?? o.x_min, -3, -1e3, 1e3), num(o.range?.[1] ?? o.x_max, 3, -1e3, 1e3), num(o.range?.[2] ?? o.y_min, -3, -1e3, 1e3), num(o.range?.[3] ?? o.y_max, 3, -1e3, 1e3)];
      if (out.range[0] >= out.range[1] || out.range[2] >= out.range[3]) { warnings.push(`« ${out.name} » : domaine invalide.`); continue; }
      out.resolution = Math.round(num(o.resolution, 72, 8, LIMITS.surfaceRes));
    }
    const sp = o.spin ?? o.animate?.spin; if (sp != null) out.spin = vec(sp, [0, 0, 0], -720, 720);
    const ob = o.orbit ?? o.animate?.orbit; if (ob && typeof ob === 'object') out.orbit = { radius: num(ob.radius, 2, 0, 1e4), speed: num(ob.speed, 30, -720, 720), phase: num(ob.phase, 0, -360, 360), tilt: num(ob.tilt, 0, -90, 90) };
    objects.push(out);
  }
  if (!objects.length) throw new Error('Aucun objet affichable dans la scène.');
  const cam = src.camera && typeof src.camera === 'object' ? { position: src.camera.position ? vec(src.camera.position) : null, target: src.camera.target ? vec(src.camera.target) : null } : null;
  return { scene: { title: text(src.title || 'Modèle', 80), objects, camera: cam, units: text(src.units, 16), notes: text(src.notes, 400), background: src.background === 'grid' || src.background === 'none' ? src.background : 'grid' }, warnings };
}

/* ---------- Préréglages procéduraux ---------- */
const O = (shape, extra = {}) => ({ shape, ...extra });
const CPK = { H: '#f4f6f7', C: '#6d767c', O: '#f2766d', N: '#5aa9ff', S: '#f2d46d' }, RAD = { H: 0.25, C: 0.38, O: 0.36, N: 0.36, S: 0.45 };
function molecule(title, atoms, bonds) {
  const objs = atoms.map(([el, x, y, z], i) => O('sphere', { name: `${el}${i + 1}`, radius: RAD[el], position: [x, y, z], color: CPK[el] }));
  bonds.forEach(([a, b], i) => objs.push(O('cylinder', { name: `liaison ${i + 1}`, radius: 0.08, from: atoms[a].slice(1), to: atoms[b].slice(1), color: '#c9d1d6' })));
  return { title, objects: objs, units: 'Å', camera: { position: [0, 1.6, 5.2] } };
}
const ring6 = r => [...Array(6)].map((_, i) => [r * Math.cos(i * Math.PI / 3), 0, r * Math.sin(i * Math.PI / 3)]);
export const PRESETS = {
  cube: { label: 'Cube', words: ['cube', 'boite', 'pave'], build: () => ({ title: 'Cube', objects: [O('box', { size: [2, 2, 2] })] }) },
  sphere: { label: 'Sphère', words: ['sphere', 'boule', 'balle'], build: () => ({ title: 'Sphère', objects: [O('sphere', { radius: 1.4 })] }) },
  cylinder: { label: 'Cylindre', words: ['cylindre'], build: () => ({ title: 'Cylindre', objects: [O('cylinder', { radius: 1, height: 2.4 })] }) },
  cone: { label: 'Cône', words: ['cone'], build: () => ({ title: 'Cône', objects: [O('cone', { radius: 1.2, height: 2.4 })] }) },
  pyramid: { label: 'Pyramide', words: ['pyramide'], build: () => ({ title: 'Pyramide', objects: [O('pyramid', { radius: 1.5, height: 2 })] }) },
  torus: { label: 'Tore', words: ['tore', 'donut', 'beignet'], build: () => ({ title: 'Tore', objects: [O('torus', { radius: 1.3, tube: 0.42, spin: [0, 25, 0] })] }) },
  knot: { label: 'Nœud torique', words: ['noeud', 'noeud torique', 'knot'], build: () => ({ title: 'Nœud torique', objects: [O('torusKnot', { radius: 1.1, tube: 0.32, p: 2, q: 3, spin: [0, 20, 0] })] }) },
  icosahedron: { label: 'Icosaèdre', words: ['icosaedre'], build: () => ({ title: 'Icosaèdre', objects: [O('icosahedron', { radius: 1.5 })] }) },
  octahedron: { label: 'Octaèdre', words: ['octaedre', 'diamant'], build: () => ({ title: 'Octaèdre', objects: [O('octahedron', { radius: 1.5 })] }) },
  dodecahedron: { label: 'Dodécaèdre', words: ['dodecaedre'], build: () => ({ title: 'Dodécaèdre', objects: [O('dodecahedron', { radius: 1.5 })] }) },
  water: { label: 'Molécule d’eau (H₂O)', words: ['eau', 'h2o', 'molecule d eau'], build: () => molecule('Molécule d’eau — H₂O', [['O', 0, 0, 0], ['H', 0.757, 0.586, 0], ['H', -0.757, 0.586, 0]], [[0, 1], [0, 2]]) },
  co2: { label: 'Dioxyde de carbone (CO₂)', words: ['co2', 'dioxyde de carbone', 'gaz carbonique'], build: () => molecule('Dioxyde de carbone — CO₂', [['C', 0, 0, 0], ['O', 1.16, 0, 0], ['O', -1.16, 0, 0]], [[0, 1], [0, 2]]) },
  methane: { label: 'Méthane (CH₄)', words: ['methane', 'ch4'], build: () => molecule('Méthane — CH₄', [['C', 0, 0, 0], ['H', 0.629, 0.629, 0.629], ['H', -0.629, -0.629, 0.629], ['H', -0.629, 0.629, -0.629], ['H', 0.629, -0.629, -0.629]], [[0, 1], [0, 2], [0, 3], [0, 4]]) },
  ammonia: { label: 'Ammoniac (NH₃)', words: ['ammoniac', 'nh3'], build: () => molecule('Ammoniac — NH₃', [['N', 0, 0.12, 0], ['H', 0.94, -0.26, 0], ['H', -0.47, -0.26, 0.814], ['H', -0.47, -0.26, -0.814]], [[0, 1], [0, 2], [0, 3]]) },
  benzene: { label: 'Benzène (C₆H₆)', words: ['benzene', 'c6h6'], build: () => { const c = ring6(1.39), hh = ring6(2.48); return molecule('Benzène — C₆H₆', [...c.map(p => ['C', ...p]), ...hh.map(p => ['H', ...p])], [...[0, 1, 2, 3, 4, 5].map(i => [i, (i + 1) % 6]), ...[0, 1, 2, 3, 4, 5].map(i => [i, i + 6])]); } },
  atom: { label: 'Atome', words: ['atome', 'atom'], build: () => ({ title: 'Atome (modèle de Bohr)', objects: [
    ...[[0.18, 0.1, 0], [-0.15, 0.12, 0.1], [0, -0.16, 0.12], [0.05, 0.05, -0.18]].map((p, i) => O('sphere', { name: i % 2 ? 'neutron' : 'proton', radius: 0.2, position: p, color: i % 2 ? '#c9d1d6' : '#f2766d' })),
    ...[0, 60, -60].map((t, i) => O('torus', { name: `orbite ${i + 1}`, radius: 2 + i * 0.35, tube: 0.012, rotation: [90 + t, t, 0], color: '#dfe5e8', opacity: 0.6, emissive: true })),
    ...[0, 60, -60].map((t, i) => O('sphere', { name: `électron ${i + 1}`, radius: 0.12, color: '#ffffff', emissive: true, orbit: { radius: 2 + i * 0.35, speed: 70 + i * 25, phase: i * 120, tilt: t } }))] }) },
  dna: { label: 'ADN', words: ['adn', 'dna', 'adn holographique', 'dna holographique'], file: 'models/DNA (2).glb' },
  dna2: { label: 'ADN (2)', words: ['adn 2', 'dna 2', 'double helice', 'helice', 'double helice adn', 'adn classique'], build: () => {
    const objs = [], n = 26, rise = 0.34, r = 1;
    for (let i = 0; i < n; i++) { const a = i * 0.6, y = (i - n / 2) * rise, p1 = [r * Math.cos(a), y, r * Math.sin(a)], p2 = [r * Math.cos(a + Math.PI), y, r * Math.sin(a + Math.PI)];
      objs.push(O('sphere', { name: `brin A ${i + 1}`, radius: 0.13, position: p1, color: '#9bd7ff', emissive: true }), O('sphere', { name: `brin B ${i + 1}`, radius: 0.13, position: p2, color: '#f4f6f7' }));
      if (i % 2 === 0) objs.push(O('cylinder', { name: `paire de bases ${i / 2 + 1}`, radius: 0.045, from: p1, to: p2, color: ['#f2766d', '#86dba6', '#f2d46d', '#5aa9ff'][i % 4] })); }
    return { title: 'Double hélice d’ADN', objects: objs, camera: { position: [0, 0, 9.5] } }; } },
  solar: { label: 'Système solaire', words: ['systeme solaire', 'planetes', 'planete', 'solar'], build: () => {
    const P = [['Mercure', 0.12, 2.2, '#c9d1d6', 80], ['Vénus', 0.2, 2.9, '#f2d46d', 60], ['Terre', 0.22, 3.7, '#5aa9ff', 50], ['Mars', 0.16, 4.4, '#f2766d', 42], ['Jupiter', 0.5, 5.7, '#e0b089', 22], ['Saturne', 0.42, 7.0, '#e8c15a', 17], ['Uranus', 0.3, 8.1, '#9bd7ff', 12], ['Neptune', 0.3, 9.0, '#5a7dff', 10]];
    return { title: 'Système solaire (échelles non respectées)', camera: { position: [0, 7, 14] }, objects: [O('sphere', { name: 'Soleil', radius: 1.1, color: '#f2c46d', emissive: true }),
      ...P.map(([n, r, d], i) => O('torus', { name: `orbite ${n}`, radius: d, tube: 0.008, rotation: [90, 0, 0], color: '#dfe5e8', opacity: 0.35, emissive: true })),
      ...P.map(([n, r, d, c, s], i) => O('sphere', { name: n, radius: r, color: c, orbit: { radius: d, speed: s, phase: i * 47 } }))] }; } },
  earth: { label: 'Globe terrestre', words: ['terre', 'globe', 'planete terre'], build: () => ({ title: 'Globe', objects: [O('sphere', { name: 'globe', radius: 1.6, color: '#5aa9ff', opacity: 0.35, spin: [0, 12, 0] }), O('sphere', { name: 'méridiens', radius: 1.62, color: '#dfe5e8', wireframe: true, emissive: true, spin: [0, 12, 0] }), O('torus', { name: 'équateur', radius: 1.64, tube: 0.012, rotation: [90, 0, 0], color: '#f4f6f7', emissive: true })] }) },
  gear: { label: 'Engrenage', words: ['engrenage', 'roue dentee', 'gear'], build: () => ({ title: 'Engrenages', objects: [O('gear', { name: 'roue A', radius: 1.4, teeth: 18, thickness: 0.4, spin: [0, 0, 30], color: '#c9d1d6' }), O('gear', { name: 'roue B', radius: 0.9, teeth: 12, thickness: 0.4, position: [2.36, 0, 0], rotation: [0, 0, 7.5], spin: [0, 0, -45], color: '#dfe5e8' })] }) },
  house: { label: 'Maison', words: ['maison', 'house', 'batiment'], build: () => ({ title: 'Maison', objects: [O('box', { name: 'murs', size: [3, 2, 2.4], position: [0, 1, 0], color: '#dfe7ea' }), O('pyramid', { name: 'toit', radius: 2.35, height: 1.3, position: [0, 2.65, 0], rotation: [0, 45, 0], color: '#f2766d' }), O('box', { name: 'porte', size: [0.6, 1.1, 0.06], position: [0, 0.55, 1.22], color: '#a0704a' }), O('box', { name: 'fenêtre gauche', size: [0.6, 0.5, 0.06], position: [-0.95, 1.2, 1.22], color: '#9bd7ff' }), O('box', { name: 'fenêtre droite', size: [0.6, 0.5, 0.06], position: [0.95, 1.2, 1.22], color: '#9bd7ff' }), O('plane', { name: 'sol', size: [7, 7, 1], rotation: [-90, 0, 0], color: '#2a3238', opacity: 0.6 })], camera: { position: [5, 4, 6], target: [0, 1, 0] } }) },
  rocket: { label: 'Fusée', words: ['fusee', 'rocket', 'lanceur'], build: () => ({ title: 'Fusée', objects: [O('cylinder', { name: 'corps', radius: 0.5, height: 3, position: [0, 1.5, 0], color: '#f4f6f7' }), O('cone', { name: 'coiffe', radius: 0.5, height: 1, position: [0, 3.5, 0], color: '#f2766d' }), ...[0, 120, 240].map((a, i) => O('box', { name: `aileron ${i + 1}`, size: [0.06, 0.8, 0.6], position: [0.62 * Math.sin(a * Math.PI / 180), 0.35, 0.62 * Math.cos(a * Math.PI / 180)], rotation: [0, a, 0], color: '#dfe5e8' })), O('cone', { name: 'flamme', radius: 0.32, height: 0.8, position: [0, -0.4, 0], rotation: [180, 0, 0], color: '#f2c46d', emissive: true, opacity: 0.8 })], camera: { position: [4, 3, 5], target: [0, 1.6, 0] } }) },
  reactor: { label: 'Réacteur torique', words: ['reacteur', 'reacteur torique', 'tokamak'], build: () => ({ title: 'Réacteur torique', objects: [O('torus', { name: 'chambre', radius: 1.6, tube: 0.42, color: '#c9d1d6', opacity: 0.55 }), O('torus', { name: 'plasma', radius: 1.6, tube: 0.16, color: '#dfe5e8', emissive: true, spin: [0, 0, 90] }), ...[...Array(12)].map((_, i) => { const a = i * 30 * Math.PI / 180; return O('torus', { name: `bobine ${i + 1}`, radius: 0.62, tube: 0.06, position: [1.6 * Math.cos(a), 1.6 * Math.sin(a), 0], rotation: [0, 90, i * 30], color: '#f2c46d' }); })], camera: { position: [0, -2.5, 5.5] } }) },
  spring: { label: 'Ressort', words: ['ressort', 'spirale', 'spring'], build: () => ({ title: 'Ressort', objects: [O('tube', { name: 'ressort', radius: 0.07, color: '#c9d1d6', points: [...Array(240)].map((_, i) => [Math.cos(i * 0.16), i * 0.014 - 1.7, Math.sin(i * 0.16)]) })] }) },
  crystal: { label: 'Cristal', words: ['cristal', 'crystal'], build: () => ({ title: 'Cristal', objects: [O('octahedron', { name: 'cristal', radius: 1.3, scale: [0.8, 1.6, 0.8], color: '#9bd7ff', opacity: 0.55, spin: [0, 18, 0] }), O('octahedron', { name: 'arêtes', radius: 1.31, scale: [0.8, 1.6, 0.8], color: '#dfe5e8', wireframe: true, emissive: true, spin: [0, 18, 0] })] }) },
  surface: { label: 'Surface mathématique', words: ['surface', 'surface mathematique'], build: () => ({ title: 'z = sin(x)·cos(y)', objects: [O('surface', { expression: 'sin(x)*cos(y)', range: [-3.2, 3.2, -3.2, 3.2] })] }) },
  terrain: { label: 'Terrain', words: ['terrain', 'relief', 'montagne', 'paysage'], build: () => ({ title: 'Terrain procédural', objects: [O('surface', { name: 'terrain', expression: '0.6*sin(0.8x)*cos(0.6y)+0.3*sin(2.1x+1.3y)+0.15*cos(3.7y-1.1x)', range: [-5, 5, -5, 5], resolution: 110 })] }) },
  ironManMark85: { label: 'Armure Mark LXXXV', words: ['mark 85', 'mark lxxxv', 'armure iron man', 'armure mark 85', 'iron man endgame', 'armure iron man endgame'], file: 'models/Armure Mark LXXXV.glb' },
  brainHologram: { label: 'Cerveau', words: ['cerveau', 'brain'], file: 'models/Cerveau.glb' },
  heartHologram: { label: 'Cœur', words: ['coeur', 'heart'], file: 'models/Cœur.glb' },
  arcReactor: { label: 'Réacteur ARC', words: ['reacteur arc', 'arc reactor'], file: 'models/Réacteur ARC.glb' },
  edithHologram: { label: 'E.D.I.T.H. holographique', words: ['edith', 'lunettes edith', 'edith holographique', 'lunettes holographiques edith'], file: 'models/E.D.I.T.H. holographique.glb' }
};
/** Retrouve un préréglage à partir d'un mot (« molécule d'eau », « ADN », « système solaire »…). */
export function findPreset(words) {
  const t = ` ${norm(words).replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9]+/g, ' ').trim()} `;
  let best = null, len = 0;
  for (const [id, p] of Object.entries(PRESETS)) for (const w of [id, ...p.words]) if (t.includes(` ${w} `) && w.length > len) { best = id; len = w.length; }
  return best;
}
export function presetFile(id) { return PRESETS[id]?.file || null; }
export function presetScene(id) { const p = PRESETS[id]; if (!p) throw new Error('Modèle inconnu.'); if (p.file) throw new Error('Ce modèle est chargé depuis un fichier GLB.'); return validateScene(p.build()).scene; }
export const presetList = () => Object.entries(PRESETS).map(([id, p]) => ({ id, label: p.label, ...(p.file ? { file: p.file } : {}) })).sort((a, b) => a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' }) || a.id.localeCompare(b.id));

/* ---------- Graphiques 2D ---------- */
export function validatePlot(input = {}) {
  const fns = (Array.isArray(input.functions) ? input.functions : input.functions ? [input.functions] : input.expression ? [input.expression] : []).slice(0, 6).map(String);
  const compiled = fns.map(e => ({ expr: cleanExpr(e), fn: compileExpr(e, ['x']) }));
  const series = (Array.isArray(input.series) ? input.series : []).slice(0, 6).map((s, i) => ({ name: text(s?.name || `Série ${i + 1}`, 40), points: (Array.isArray(s?.points) ? s.points : []).slice(0, 5000).map(p => (Array.isArray(p) ? [num(p[0], NaN, -1e12, 1e12), num(p[1], NaN, -1e12, 1e12)] : [num(p?.x, NaN, -1e12, 1e12), num(p?.y, NaN, -1e12, 1e12)])).filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1])) })).filter(s => s.points.length);
  if (!compiled.length && !series.length) throw new Error('Indiquez au moins une fonction (ex. sin(x)) ou une série de points.');
  let xMin = num(input.x_min, NaN, -1e9, 1e9), xMax = num(input.x_max, NaN, -1e9, 1e9);
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMin >= xMax) {
    const xs = series.flatMap(s => s.points.map(p => p[0]));
    [xMin, xMax] = xs.length ? [Math.min(...xs), Math.max(...xs)] : [-10, 10]; if (xMin === xMax) { xMin -= 1; xMax += 1; }
  }
  return { title: text(input.title || (fns.length ? fns.map(f => `y = ${cleanExpr(f)}`).join(' ; ') : 'Graphique'), 80), functions: compiled.map(c => c.expr), series, xMin, xMax, kind: ['line', 'scatter', 'bar'].includes(input.kind) ? input.kind : 'line', xLabel: text(input.x_label, 30), yLabel: text(input.y_label, 30) };
}
/** Échantillonne une fonction (pour l'affichage et les tests) en coupant les discontinuités. */
export function sample(fn, xMin, xMax, n = 400) {
  const pts = []; for (let i = 0; i <= n; i++) { const x = xMin + (xMax - xMin) * i / n, y = fn(x); pts.push([x, Number.isFinite(y) ? y : NaN]); } return pts;
}
