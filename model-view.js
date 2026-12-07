/* G.E.N.I.S — navigation dans la vue 3D : calculs purs (aucun DOM, aucun three.js), donc testables.
   Ils servent la croix de navigation, le clavier, la molette (Alt/Maj), le double-clic « cadrer cette pièce » et le réajustement après un éclatement.
   Les vecteurs sont de simples tableaux [x, y, z]. */
const rad = d => d * Math.PI / 180;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Distance de la caméra pour qu'une sphère de rayon `radius` tienne dans le plus petit des deux champs de vision (écran en portrait compris). */
export function fitDistance(radius, fovDeg, aspect, pad = 1.1) {
  const vf = rad(fovDeg), hf = 2 * Math.atan(Math.tan(vf / 2) * Math.max(0.05, aspect));
  return Math.max(1e-6, radius) / Math.sin(Math.min(vf, hf) / 2) * pad;
}
/** Déplacement dans le plan de l'écran, en unités du monde, pour des fractions `fx` (droite +) et `fy` (haut +) de la demi-hauteur visible à cette distance. */
export function panAmounts(distance, fovDeg, fx, fy) { const half = Math.max(1e-9, distance) * Math.tan(rad(fovDeg) / 2); return [fx * half, fy * half]; }
/** Décalage à appliquer à `point` pour le ramener dans la boîte [min, max] élargie de `margin` ; [0, 0, 0] s'il y est déjà. */
export function keepInside(point, min, max, margin = 0) {
  return [0, 1, 2].map(k => { const lo = min[k] - margin, hi = max[k] + margin; return point[k] < lo ? lo - point[k] : point[k] > hi ? hi - point[k] : 0; });
}
/** Courbe d'accélération-décélération (0 → 1) des déplacements de caméra. */
export const easeInOut = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
/** Union de boîtes { min, max } ; null s'il n'y en a aucune. */
export function unionBoxes(boxes) {
  const list = boxes.filter(b => b && b.min && b.max && [...b.min, ...b.max].every(Number.isFinite)); if (!list.length) return null;
  return { min: [0, 1, 2].map(k => Math.min(...list.map(b => b.min[k]))), max: [0, 1, 2].map(k => Math.max(...list.map(b => b.max[k]))) };
}
/** Sphère englobante d'une boîte : centre et rayon. */
export function boxSphere(b) { const c = [0, 1, 2].map(k => (b.min[k] + b.max[k]) / 2); return { center: c, radius: Math.hypot(...[0, 1, 2].map(k => (b.max[k] - b.min[k]) / 2)) }; }
/** Coins (8 points) d'une boîte { min, max }. */
export const boxCorners = b => { const o = []; for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) o.push([x, y, z]); return o; };
/** Plan de cadrage exact : nouvelle cible et position de caméra pour voir TOUT ce qui compte, sans changer l'angle de vue (`dir` = de la cible vers la caméra).
    On cherche la plus petite distance pour laquelle tous les points restent dans le champ (largeur et hauteur, selon le ratio de la fenêtre), avec une marge `pad`.
    Sans `points`, on prend les huit coins de la boîte ; avec les coins des boîtes de CHAQUE pièce (`points`), le cadrage est bien plus serré (une boîte globale a des
    coins vides, surtout après un éclatement) et la cible est recentrée sur le milieu de ce qui est réellement visible. */
export function focusPlan(box, dir, { fovDeg = 45, aspect = 1.5, pad = 1.2, up = [0, 1, 0], points = null } = {}) {
  const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let center = [0, 1, 2].map(k => (box.min[k] + box.max[k]) / 2); const pts = (points?.length ? points : boxCorners(box)).filter(p => p.every(Number.isFinite));
  const back = norm(dir); let right = cross(up, back); if (Math.hypot(...right) < 1e-6) right = cross([0, 0, 1], back); right = norm(right); const upv = cross(back, right);
  if (points?.length) { // recentrer sur le milieu de l'étendue visible (largeur et hauteur de l'écran)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of pts) { const r = [p[0] - center[0], p[1] - center[1], p[2] - center[2]], x = dot(r, right), y = dot(r, upv); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; center = center.map((c, k) => c + right[k] * mx + upv[k] * my);
  }
  const tanV = Math.tan(rad(fovDeg) / 2), tanH = tanV * Math.max(0.05, aspect); let d = 1e-4;
  for (const p of pts) { const r = [p[0] - center[0], p[1] - center[1], p[2] - center[2]], w = dot(r, back); d = Math.max(d, w + Math.abs(dot(r, right)) * pad / tanH, w + Math.abs(dot(r, upv)) * pad / tanV); }
  return { target: center, position: center.map((c, k) => c + back[k] * d), distance: d };
}
