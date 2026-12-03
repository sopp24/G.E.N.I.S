/* G.E.N.I.S — édition d'un modèle 3D : opérations sur une scène déclarative, historique annuler/rétablir et analyse automatique des pièces.
   Module PUR (aucun DOM, aucun three.js) : il travaille sur la « scène » validée par model-spec.js, donc il est testable et sûr.
   Les mêmes opérations servent l'éditeur à l'écran (inspecteur, glisser-déplacer, clavier) et l'IA (outil « model_update » › edits). */
import { validateScene, parseColor } from './model-spec.js';
import { norm } from './util.js';

const clone = o => JSON.parse(JSON.stringify(o));
const num = (v, d = 0) => { const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v); return Number.isFinite(n) ? n : d; };
const vec3 = (v, base = [0, 0, 0]) => (Array.isArray(v) ? [0, 1, 2].map(k => (v[k] == null || v[k] === '' ? base[k] : num(v[k], base[k]))) : base.slice()); // null/absent = axe inchangé
const r3 = v => Math.round(v * 1000) / 1000;
export const EDIT_OPS = ['move', 'rotate', 'scale', 'color', 'opacity', 'rename', 'delete', 'duplicate', 'add', 'set'];
const VERB = { move: 'déplacée', rotate: 'pivotée', scale: 'redimensionnée', color: 'recolorée', rename: 'renommée', set: 'modifiée' }; // « pièce » est féminin : accord en nombre ajouté à l'usage
export const isBond = o => !!(o.from && o.to), isOrbiting = o => !!o.orbit;

/** Indices des objets visés : « #3 », nom exact, sinon nom contenant le texte (sans accents ni casse) ; « tout » vise tous les objets. */
export function findTargets(objects, target) {
  const t = String(target ?? '').trim(); if (!t) return [];
  if (/^(tout|tous|toutes|all|\*)$/i.test(t)) return objects.map((_, i) => i);
  const m = t.match(/^#(\d+)$/); if (m) return +m[1] >= 1 && +m[1] <= objects.length ? [+m[1] - 1] : [];
  const n = norm(t), exact = objects.flatMap((o, i) => (norm(o.name) === n ? [i] : []));
  return exact.length ? exact : objects.flatMap((o, i) => (norm(o.name).includes(n) ? [i] : []));
}
/** Nom unique : « cube », « cube 2 », « cube 3 »… */
export function uniqueName(names, base) {
  const used = new Set([...names].map(norm)); let name = String(base || 'pièce').trim().slice(0, 60) || 'pièce', k = 2; const root = name.replace(/\s+\d+$/, '');
  while (used.has(norm(name))) name = `${root} ${k++}`.slice(0, 60);
  return name;
}

/**
 * Applique une liste d'opérations à une scène. Ne modifie pas l'entrée.
 * Chaque opération : { op, target, … } avec
 *   move   { to:[x,y,z] | by:[dx,dy,dz] }       (null/absent = axe inchangé)      rotate { to | by } en degrés
 *   scale  { factor: n | [fx,fy,fz] } ou { to:[sx,sy,sz] }
 *   color  { color }   opacity { value 0.05–1 }   rename { to }   delete   duplicate { offset:[dx,dy,dz], count }
 *   add    { object } ou { objects:[…] } (même format que model_scene)    set { key: valeur } (champs de forme : radius, height, size, text…)
 * @returns {{ scene:object, done:string[], errors:string[], changed:boolean }}
 */
export function applyEdits(scene, edits, { selected = '' } = {}) {
  const objs = clone(scene.objects), done = [], errors = [];
  const names = () => objs.map(o => o.name);
  for (const e of Array.isArray(edits) ? edits : []) {
    if (!e || typeof e !== 'object') continue;
    const op = String(e.op || '').toLowerCase();
    if (!EDIT_OPS.includes(op)) { errors.push(`Opération inconnue : « ${String(e.op).slice(0, 20)} ».`); continue; }
    if (op === 'add') {
      const list = [].concat(e.objects || e.object || []); if (!list.length) { errors.push('Ajout : aucun objet fourni.'); continue; }
      try { const v = validateScene({ objects: list }); for (const o of v.scene.objects) { o.name = uniqueName(names(), o.name); objs.push(o); } done.push(`${v.scene.objects.length} objet(s) ajouté(s)`); if (v.warnings.length) errors.push(...v.warnings.slice(0, 2)); } catch (err) { errors.push(err.message); }
      continue;
    }
    const idx = findTargets(objs, e.target ?? selected); if (!idx.length) { errors.push(`Aucune pièce ne correspond à « ${String(e.target ?? selected).slice(0, 40) || '(rien de sélectionné)'} ».`); continue; }
    const label = idx.length === 1 ? `« ${objs[idx[0]].name} »` : `${idx.length} pièces`;
    if (op === 'delete') {
      if (idx.length >= objs.length) { errors.push('Impossible de supprimer toutes les pièces : un modèle en garde au moins une.'); continue; }
      const set = new Set(idx); for (let i = objs.length - 1; i >= 0; i--) if (set.has(i)) objs.splice(i, 1); done.push(`${label} supprimé${idx.length > 1 ? 'es' : 'e'}`); continue;
    }
    if (op === 'duplicate') {
      const off = vec3(e.offset, [1, 0, 0]), count = Math.max(1, Math.min(20, Math.round(num(e.count, 1))));
      for (const i of idx) for (let c = 1; c <= count; c++) { const o = clone(objs[i]); o.name = uniqueName(names(), `copie de ${objs[i].name}`); if (isBond(o)) { o.from = o.from.map((v, k) => r3(v + off[k] * c)); o.to = o.to.map((v, k) => r3(v + off[k] * c)); } else o.position = o.position.map((v, k) => r3(v + off[k] * c)); delete o.orbit; objs.push(o); }
      done.push(`${label} dupliqué${idx.length > 1 ? 'es' : 'e'}${count > 1 ? ` ×${count}` : ''}`); continue;
    }
    let touched = 0;
    for (const i of idx) {
      const o = objs[i];
      if (op === 'rename') { if (idx.length > 1) { errors.push('Renommer : une seule pièce à la fois.'); break; } const n = String(e.to ?? e.name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60); if (!n) { errors.push('Renommer : nom vide.'); break; } o.name = uniqueName(names().filter((_, k) => k !== i), n); touched++; continue; }
      if (op === 'color') { const c = parseColor(e.color); if (!c) { errors.push(`Couleur « ${String(e.color).slice(0, 20)} » non reconnue.`); break; } o.color = c; touched++; continue; }
      if (op === 'opacity') { o.opacity = Math.min(1, Math.max(0.05, num(e.value ?? e.opacity, 1))); touched++; continue; }
      if (op === 'set') { for (const k of ['radius', 'radius_top', 'radius_bottom', 'height', 'tube', 'inner', 'outer', 'length', 'thickness', 'teeth', 'segments']) if (e[k] != null && Number.isFinite(num(e[k], NaN))) o[k] = Math.max(0.0005, num(e[k])); if (Array.isArray(e.size)) o.size = vec3(e.size, o.size || [1, 1, 1]).map(v => Math.max(0.001, v)); if (typeof e.text === 'string' && o.shape === 'label') o.text = e.text.replace(/[\u0000-\u001f<>]/g, '').slice(0, 40) || o.text; if (typeof e.wireframe === 'boolean') o.wireframe = e.wireframe; if (typeof e.emissive === 'boolean') o.emissive = e.emissive; touched++; continue; }
      // transformations : une liaison (cylindre entre deux points) ou une pièce en orbite ne se déplace pas à la main
      if (isOrbiting(o) && (op === 'move')) { errors.push(`« ${o.name} » est en orbite : son mouvement est automatique.`); continue; }
      if (isBond(o)) {
        if (op === 'move') { const by = e.by ? vec3(e.by) : null, to = e.to ? vec3(e.to) : null; const mid = o.from.map((v, k) => (v + o.to[k]) / 2), d = by || (to ? to.map((v, k) => (e.to[k] == null ? 0 : v - mid[k])) : [0, 0, 0]); o.from = o.from.map((v, k) => r3(v + d[k])); o.to = o.to.map((v, k) => r3(v + d[k])); touched++; } else errors.push(`« ${o.name} » est une liaison entre deux points : seuls déplacement, couleur et suppression s’appliquent.`);
        continue;
      }
      if (op === 'move') { o.position = e.by ? o.position.map((v, k) => r3(v + vec3(e.by)[k])) : vec3(e.to, o.position).map(r3); touched++; }
      else if (op === 'rotate') { o.rotation = e.by ? o.rotation.map((v, k) => r3(v + vec3(e.by)[k])) : vec3(e.to, o.rotation).map(r3); touched++; }
      else if (op === 'scale') {
        if (e.factor != null) { const f = Array.isArray(e.factor) ? vec3(e.factor, [1, 1, 1]) : [num(e.factor, 1), num(e.factor, 1), num(e.factor, 1)]; o.scale = o.scale.map((v, k) => r3(v * f[k])); touched++; }
        else if (e.to != null) { o.scale = vec3(e.to, o.scale).map(r3); touched++; }
        else errors.push('Mise à l’échelle : indiquez « factor » ou « to ».');
      }
    }
    if (touched) done.push(op === 'opacity' ? `opacité réglée (${label})` : `${label} ${VERB[op]}${idx.length > 1 ? 's' : ''}`);
  }
  if (!objs.length) { errors.push('Un modèle doit garder au moins une pièce.'); return { scene, done: [], errors, changed: false }; }
  let out; try { out = validateScene({ ...scene, objects: objs }).scene; } catch (err) { return { scene, done: [], errors: [...errors, err.message], changed: false }; }
  return { scene: out, done, errors, changed: JSON.stringify(out.objects) !== JSON.stringify(scene.objects) };
}

/** Historique annuler / rétablir par instantanés (chaînes JSON). */
export class History {
  constructor(limit = 60) { this.limit = limit; this.undos = []; this.redos = []; }
  /** À appeler AVANT chaque modification, avec l'état courant. */
  push(snap) { const s = typeof snap === 'string' ? snap : JSON.stringify(snap); if (this.undos.at(-1) === s) return; this.undos.push(s); if (this.undos.length > this.limit) this.undos.shift(); this.redos = []; }
  undo(current) { if (!this.undos.length) return null; this.redos.push(typeof current === 'string' ? current : JSON.stringify(current)); return JSON.parse(this.undos.pop()); }
  redo(current) { if (!this.redos.length) return null; this.undos.push(typeof current === 'string' ? current : JSON.stringify(current)); return JSON.parse(this.redos.pop()); }
  get canUndo() { return this.undos.length > 0; } get canRedo() { return this.redos.length > 0; }
  clear() { this.undos = []; this.redos = []; }
}

/* ---------- Analyse automatique : des constats chiffrés, vérifiables ---------- */
const sizeOf = p => [0, 1, 2].map(k => p.max[k] - p.min[k]), vol = s => Math.max(0, s[0]) * Math.max(0, s[1]) * Math.max(0, s[2]);
const diag = s => Math.hypot(s[0], s[1], s[2]);
function overlap(a, b) { const s = [0, 1, 2].map(k => Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k])); return s.every(v => v > 0) ? vol(s) : 0; }
function gap(a, b) { return Math.hypot(...[0, 1, 2].map(k => Math.max(0, Math.max(a.min[k], b.min[k]) - Math.min(a.max[k], b.max[k])))); }
/**
 * @param {Array<{name:string,min:number[],max:number[],tris?:number,shape?:string}>} parts  boîtes englobantes en coordonnées monde
 * @returns {{ stats:object, findings:Array<{title,detail,severity,part?}> }} constats déterministes (chevauchements, pièces isolées ou minuscules, doublons de noms, poids)
 */
export function analyzeParts(parts, { units = '' } = {}) {
  const P = parts.filter(p => p && p.min && p.max && [...p.min, ...p.max].every(Number.isFinite)), findings = [], u = units ? ' ' + units : '';
  if (!P.length) return { stats: { parts: 0 }, findings: [{ title: 'Modèle vide', detail: 'Aucune pièce mesurable.', severity: 'attention' }] };
  const all = { min: [0, 1, 2].map(k => Math.min(...P.map(p => p.min[k]))), max: [0, 1, 2].map(k => Math.max(...P.map(p => p.max[k]))) }, size = sizeOf(all), D = diag(size) || 1, tris = P.reduce((s, p) => s + (p.tris || 0), 0);
  const stats = { parts: P.length, size: size.map(r3), diagonal: r3(D), triangles: Math.round(tris), volumeBox: r3(vol(size)) };
  findings.push({ title: 'Dimensions du modèle', detail: `${P.length} pièce${P.length > 1 ? 's' : ''}, encombrement ${size.map(v => v.toFixed(2)).join(' × ')}${u} (l × h × p), ${Math.round(tris).toLocaleString('fr-FR')} triangles.`, severity: 'info' });
  const byName = new Map(); for (const p of P) byName.set(norm(p.name), (byName.get(norm(p.name)) || 0) + 1);
  const dup = [...byName].filter(([, n]) => n > 1); if (dup.length) findings.push({ title: 'Noms de pièces en double', detail: `${dup.length} nom${dup.length > 1 ? 's' : ''} utilisé${dup.length > 1 ? 's' : ''} plusieurs fois (ex. « ${P.find(p => norm(p.name) === dup[0][0]).name} » ×${dup[0][1]}) : les instructions « la pièce X » deviennent ambiguës.`, severity: 'info' });
  const tiny = P.filter(p => diag(sizeOf(p)) < D * 0.02 && P.length > 2); if (tiny.length) findings.push({ title: `${tiny.length} pièce${tiny.length > 1 ? 's' : ''} minuscule${tiny.length > 1 ? 's' : ''}`, detail: `Moins de 2 % de la taille du modèle, donc quasi invisible${tiny.length > 1 ? 's' : ''} : ${tiny.slice(0, 5).map(p => `« ${p.name} »`).join(', ')}${tiny.length > 5 ? '…' : ''}.`, severity: 'info', part: tiny[0].name });
  const ov = []; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const o = overlap(P[i], P[j]), small = Math.min(vol(sizeOf(P[i])), vol(sizeOf(P[j]))); if (o > 0 && small > 0 && o / small > 0.05) ov.push({ a: P[i], b: P[j], ratio: o / small }); }
  ov.sort((x, y) => y.ratio - x.ratio);
  for (const x of ov.slice(0, 6)) findings.push({ title: `Chevauchement : ${x.a.name} / ${x.b.name}`, detail: `Les boîtes englobantes de « ${x.a.name} » et « ${x.b.name} » se recoupent sur ${Math.round(Math.min(1, x.ratio) * 100)} % de la plus petite. Intentionnel (emboîtement) ou erreur de placement ? Mesure approchée par boîtes, pas par surfaces.`, severity: x.ratio > 0.5 ? 'attention' : 'info', part: x.a.name });
  if (ov.length > 6) findings.push({ title: `${ov.length - 6} autre${ov.length - 6 > 1 ? 's' : ''} chevauchement${ov.length - 6 > 1 ? 's' : ''}`, detail: 'Seuls les six plus importants sont détaillés.', severity: 'info' });
  if (P.length > 2) { const iso = P.filter((p, i) => P.every((q, j) => i === j || gap(p, q) > D * 0.06)); if (iso.length && iso.length < P.length) findings.push({ title: `${iso.length} pièce${iso.length > 1 ? 's' : ''} isolée${iso.length > 1 ? 's' : ''}`, detail: `Aucune autre pièce à moins de 6 % de la taille du modèle : ${iso.slice(0, 5).map(p => `« ${p.name} »`).join(', ')}. Pièce oubliée, ou assemblage incomplet ?`, severity: 'attention', part: iso[0].name }); }
  if (tris > 500000) findings.push({ title: 'Modèle lourd', detail: `${Math.round(tris).toLocaleString('fr-FR')} triangles : l'affichage peut ralentir sur téléphone.`, severity: 'attention' });
  stats.overlaps = ov.length; return { stats, findings };
}
