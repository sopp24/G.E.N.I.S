/* G.E.N.I.S — SENSE mode : reconnaissance des gestes à partir des 21 points de la main (MediaPipe Hand Landmarker).
   Module PUR (aucun DOM, aucune caméra) : il reçoit des points, renvoie un curseur filtré et des événements. Il est donc testable avec des mains simulées.
   Gestes : pointer (index levé) · pincer (clic) · pincer-déplacer (glisser) · deux mains qui pincent et s'écartent/se rapprochent (zoom) ·
   main ouverte immobile (pause / menu rapide) · main ouverte balayée horizontalement (navigation).
   Anti-déclenchements : hystérésis du pincement, confirmations sur plusieurs images, période réfractaire, position de clic prise AVANT le mouvement de pincement,
   annulation si la main disparaît, aucun nouveau clic près des bords de l'image. */
export const L = { WRIST: 0, THUMB_IP: 3, THUMB_TIP: 4, INDEX_MCP: 5, INDEX_PIP: 6, INDEX_TIP: 8, MIDDLE_MCP: 9, MIDDLE_PIP: 10, MIDDLE_TIP: 12, RING_MCP: 13, RING_PIP: 14, RING_TIP: 16, PINKY_MCP: 17, PINKY_PIP: 18, PINKY_TIP: 20 };
const FINGERS = { index: [5, 6, 8], middle: [9, 10, 12], ring: [13, 14, 16], pinky: [17, 18, 20] };
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Filtre « One Euro » (Casiez et al.) : lisse fortement à l'arrêt, suit vite en mouvement. */
export class OneEuro {
  constructor({ minCutoff = 1.2, beta = 12, dCutoff = 1.2 } = {}) { Object.assign(this, { minCutoff, beta, dCutoff }); this.reset(); }
  reset() { this.x = null; this.dx = 0; this.t = 0; }
  static alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
  filter(x, tMs) {
    if (this.x == null || !Number.isFinite(this.t)) { this.x = x; this.t = tMs; return x; }
    const dt = Math.max(1e-3, (tMs - this.t) / 1000); this.t = tMs;
    const dx = (x - this.x) / dt; this.dx = lerp(this.dx, dx, OneEuro.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x = lerp(this.x, x, OneEuro.alpha(cutoff, dt)); return this.x;
  }
}

/** Réglages : `smoothing` 1 (réactif) … 10 (très lisse), `pinch` 1 (pincement franc) … 10 (léger), `speed` 0.6 … 1.6 (amplitude du curseur). */
export function tuning({ smoothing = 5, pinch = 5, speed = 1 } = {}) {
  const s = (clamp(smoothing, 1, 10) - 1) / 9, p = (clamp(pinch, 1, 10) - 1) / 9;
  // beta élevé : le filtre s'efface dès que la main bouge (réactivité) ; minCutoff bas : il lisse fortement à l'arrêt (précision)
  return { minCutoff: lerp(2.8, 0.5, s), beta: lerp(42, 9, s), pinchOn: lerp(0.2, 0.38, p), pinchOff: lerp(0.3, 0.5, p), speed: clamp(speed, 0.6, 2.2) };
}
export const DEFAULT_CALIBRATION = { x0: 0.14, y0: 0.1, x1: 0.86, y1: 0.74 };
/** Part de la zone calibrée réellement utilisée pour couvrir l'écran : < 1 = petite zone au centre de l'image, un petit geste traverse l'écran
    (et la main reste au centre de l'image, là où la détection est la plus fiable). */
export const DEFAULT_ZONE = 0.78;

/* ---------- Géométrie de la main ---------- */
export function analyzeHand(lm, aspect = 4 / 3) {
  const P = i => ({ x: lm[i].x * aspect, y: lm[i].y, z: (lm[i].z || 0) * aspect });
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 0.6);
  const w = P(0), palm = Math.max(d(w, P(9)), d(P(5), P(17)) * 1.25, 1e-4);
  const ext = {};
  for (const [name, [m, p, t]] of Object.entries(FINGERS)) {
    const M = P(m), Pp = P(p), T = P(t), v1 = { x: Pp.x - M.x, y: Pp.y - M.y, z: Pp.z - M.z }, v2 = { x: T.x - Pp.x, y: T.y - Pp.y, z: T.z - Pp.z };
    const cos = (v1.x * v2.x + v1.y * v2.y + v1.z * v2.z) / (Math.hypot(v1.x, v1.y, v1.z) * Math.hypot(v2.x, v2.y, v2.z) || 1);
    ext[name] = d(w, T) > d(w, Pp) * 1.12 && cos > 0.45;
  }
  const tt = P(4), ti = P(8);
  ext.thumb = d(tt, P(5)) > palm * 0.55 && d(tt, P(17)) > d(P(3), P(17));
  const pinchRatio = d(tt, ti) / palm, reach = d(w, ti) / palm; // poing fermé : le bout de l'index revient contre la paume (≠ pincement)
  const up = ['index', 'middle', 'ring', 'pinky'].filter(f => ext[f]).length;
  const pose = up === 4 ? 'open' : ext.index && !ext.middle && !ext.ring && !ext.pinky ? 'point' : up === 0 ? 'fist' : ext.index && ext.middle && !ext.ring && !ext.pinky ? 'two' : 'other';
  const inFrame = [0, 4, 8, 12, 20].every(i => lm[i].x > 0.015 && lm[i].x < 0.985 && lm[i].y > 0.015 && lm[i].y < 0.985);
  return { pose, ext, palm, pinchRatio: reach > 0.95 ? pinchRatio : 9, reach, tip: { x: lm[8].x, y: lm[8].y }, mid: { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 }, wrist: { x: lm[0].x, y: lm[0].y }, inFrame };
}

/* ---------- Moteur de gestes ---------- */
export class GestureEngine {
  constructor(opts = {}) {
    this.opts = { mirror: true, calibration: { ...DEFAULT_CALIBRATION }, zone: DEFAULT_ZONE, smoothing: 5, pinch: 5, speed: 1, swipe: true, twoHandZoom: true, pushPullZoom: false, handedness: 'auto', palmHoldMs: 900, clickSlop: 0.022, refractoryMs: 260, width: 1280, height: 800, ...opts };
    this.fx = new OneEuro(); this.fy = new OneEuro(); this.apply(this.opts); this.reset();
  }
  apply(o = {}) {
    Object.assign(this.opts, o); this.tune = tuning(this.opts);
    for (const f of [this.fx, this.fy]) { f.minCutoff = this.tune.minCutoff; f.beta = this.tune.beta; }
  }
  setViewport(width, height) { this.opts.width = Math.max(1, width); this.opts.height = Math.max(1, height); }
  reset() {
    this.fx.reset(); this.fy.reset();
    this.s = { stable: null, seen: false, lostAt: 0, pinching: false, onFrames: 0, offFrames: 0, press: null, lastClick: -1e9, hist: [], wristHist: [], palmStart: 0, palmArmed: true, swipeCool: 0, zoom: null, primary: null, cursor: null };
  }
  /** Zone de l'image (coordonnées déjà en miroir si `mirror`) qui couvre tout l'écran : calibration × amplitude × zone. */
  zoneRect() {
    const c = this.opts.calibration, k = clamp(this.opts.zone ?? 1, 0.4, 1) / this.tune.speed, cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2, hw = (c.x1 - c.x0) / 2 * k, hh = (c.y1 - c.y0) / 2 * k;
    return { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh, cx, cy, hw, hh };
  }
  /** Coordonnées image → écran (miroir, calibration, amplitude, zone). */
  map(p) {
    const { cx, cy, hw, hh } = this.zoneRect();
    const x = this.opts.mirror ? 1 - p.x : p.x;
    return { x: clamp((x - (cx - hw)) / (2 * hw), 0, 1) * this.opts.width, y: clamp((p.y - (cy - hh)) / (2 * hh), 0, 1) * this.opts.height };
  }
  pickPrimary(hands) {
    if (hands.length === 1) return hands[0];
    const want = this.opts.handedness;
    if (want === 'left' || want === 'right') { const h = hands.find(x => x.side === want); if (h) return h; }
    const prev = this.s.primary;
    if (prev) return hands.reduce((a, b) => (Math.hypot(a.a.wrist.x - prev.x, a.a.wrist.y - prev.y) <= Math.hypot(b.a.wrist.x - prev.x, b.a.wrist.y - prev.y) ? a : b));
    return hands.find(h => h.a.pose === 'point') || hands[0];
  }
  /**
   * @param {Array<{landmarks:Array<{x,y,z}>, handedness?:string, score?:number}>} raw  sortie de MediaPipe (image NON inversée)
   * @param {number} t  horodatage en ms
   * @returns {{ events: Array<object>, cursor: object|null, hands: number }}
   */
  update(raw = [], t = 0, aspect = 4 / 3) {
    const ev = [], s = this.s, o = this.opts, W = o.width, H = o.height, slop = o.clickSlop * Math.hypot(W, H);
    // MediaPipe suppose une image miroir pour « gauche/droite » : on lui donne l'image brute, donc on inverse l'étiquette.
    const hands = raw.filter(h => h?.landmarks?.length === 21).map(h => ({ ...h, a: analyzeHand(h.landmarks, aspect), side: /left/i.test(h.handedness || '') ? 'right' : /right/i.test(h.handedness || '') ? 'left' : '' })).filter(h => h.a.palm > 0.035);
    if (!hands.length) {
      if (s.seen && !s.lostAt) s.lostAt = t;
      if (s.seen && t - s.lostAt > 260) {
        if (s.press) ev.push({ type: s.press.dragging ? 'dragend' : 'cancel', x: s.cursor?.x, y: s.cursor?.y, reason: 'lost' });
        if (s.zoom) ev.push({ type: 'zoomend' });
        s.press = null; s.zoom = null; s.pinching = false; s.onFrames = s.offFrames = 0; s.seen = false; s.palmStart = 0; s.hist = []; s.wristHist = []; this.fx.reset(); this.fy.reset();
        ev.push({ type: 'lost' });
      }
      return { events: ev, cursor: s.seen ? s.cursor : null, hands: 0 };
    }
    s.lostAt = 0; if (!s.seen) { s.seen = true; ev.push({ type: 'found' }); }
    const h = this.pickPrimary(hands), a = h.a; s.primary = a.wrist;

    /* Zoom à deux mains : les deux pincent, l'écart entre les pinces règle le zoom. */
    const pinchOf = x => x.a.pinchRatio < (this.tune.pinchOn + this.tune.pinchOff) / 2;
    if (o.twoHandZoom && hands.length >= 2 && pinchOf(hands[0]) && pinchOf(hands[1])) {
      const m1 = this.map(hands[0].a.mid), m2 = this.map(hands[1].a.mid), dist = Math.hypot(m1.x - m2.x, m1.y - m2.y), c = { x: (m1.x + m2.x) / 2, y: (m1.y + m2.y) / 2 };
      if (!s.zoom) { if (s.press) ev.push({ type: s.press.dragging ? 'dragend' : 'cancel', x: s.cursor?.x, y: s.cursor?.y, reason: 'zoom' }); s.press = null; s.zoom = { last: dist, start: dist, at: t }; ev.push({ type: 'zoomstart', x: c.x, y: c.y }); }
      else if (dist > 20 && Math.abs(dist / s.zoom.last - 1) > 0.006) { ev.push({ type: 'zoom', factor: clamp(dist / s.zoom.last, 0.8, 1.25), total: dist / s.zoom.start, x: c.x, y: c.y }); s.zoom.last = dist; }
      s.cursor = { x: c.x, y: c.y, visible: true, pose: 'zoom', pinch: true, ratio: 0, hold: 0, palm: 0, hands: hands.length, inFrame: true };
      return { events: ev, cursor: s.cursor, hands: hands.length };
    }
    if (s.zoom) { ev.push({ type: 'zoomend' }); s.zoom = null; s.pinching = false; s.onFrames = s.offFrames = 0; }

    /* Pincement avec hystérésis et confirmation sur 2 images. */
    const r = a.pinchRatio;
    if (!s.pinching) { s.onFrames = r < this.tune.pinchOn ? s.onFrames + 1 : 0; if (s.onFrames >= 2) { s.pinching = true; s.offFrames = 0; } }
    else { s.offFrames = r > this.tune.pinchOff ? s.offFrames + 1 : 0; if (s.offFrames >= 2) { s.pinching = false; s.onFrames = 0; } }

    /* Curseur : bout de l'index (pendant un pincement : point milieu pouce-index, décalé pour rester continu). */
    let target = this.map(a.tip);
    if (s.press) { const m = this.map(a.mid); target = r > this.tune.pinchOff && s.cursor ? { x: s.cursor.x, y: s.cursor.y } : { x: m.x + s.press.offset.x, y: m.y + s.press.offset.y }; } // relâchement en cours : le curseur ne bouge plus
    let fx = this.fx.filter(target.x / W, t) * W, fy = this.fy.filter(target.y / H, t) * H;
    s.hist.push({ t, x: fx, y: fy }); while (s.hist.length && t - s.hist[0].t > 400) s.hist.shift();
    if (r > this.tune.pinchOff && !s.press) s.stable = { t, x: fx, y: fy }; // dernière position « doigts écartés » : là où l'on visait avant de pincer

    /* Appui / glisser / clic. */
    if (s.pinching && !s.press && t - s.lastClick > o.refractoryMs && a.inFrame) {
      const before = s.stable && t - s.stable.t < 450 ? s.stable : s.hist.find(p => t - p.t <= 140) || { x: fx, y: fy }, m = this.map(a.mid); // position d'avant le mouvement de pincement (indépendant de la cadence de la caméra)
      s.press = { t0: t, x: before.x, y: before.y, dragging: false, offset: { x: before.x - m.x, y: before.y - m.y }, palm0: a.palm, consumed: false };
      this.fx.x = before.x / W; this.fy.x = before.y / H; fx = before.x; fy = before.y; // le curseur reste où l'on visait
      ev.push({ type: 'press', x: before.x, y: before.y });
    } else if (s.press && s.pinching) {
      const p = s.press, dist = Math.hypot(fx - p.x, fy - p.y);
      if (!p.dragging && dist > slop) { p.dragging = true; ev.push({ type: 'dragstart', x: p.x, y: p.y }); p.lx = p.x; p.ly = p.y; }
      if (p.dragging) { ev.push({ type: 'drag', x: fx, y: fy, dx: fx - p.lx, dy: fy - p.ly }); p.lx = fx; p.ly = fy; }
      else {
        ev.push({ type: 'hold', x: p.x, y: p.y, ms: t - p.t0 });
        if (o.pushPullZoom && t - p.t0 > 350) { const k = a.palm / p.palm0; if (Math.abs(k - (p.lastK || 1)) > 0.025) { ev.push({ type: 'zoom', factor: clamp(k / (p.lastK || 1), 0.85, 1.18), x: p.x, y: p.y, pushPull: true }); p.lastK = k; p.zoomed = true; } }
      }
    } else if (s.press && !s.pinching) {
      const p = s.press; s.press = null;
      if (p.dragging) ev.push({ type: 'dragend', x: fx, y: fy });
      else if (!p.consumed && !p.zoomed) { ev.push({ type: 'click', x: p.x, y: p.y, ms: t - p.t0 }); s.lastClick = t; }
      else ev.push({ type: 'release', x: p.x, y: p.y });
    }

    /* Main ouverte : balayage (navigation) ou maintien immobile (pause / menu rapide). */
    const wn = { x: o.mirror ? 1 - a.wrist.x : a.wrist.x, y: a.wrist.y };
    s.wristHist.push({ t, ...wn }); while (s.wristHist.length && t - s.wristHist[0].t > 450) s.wristHist.shift();
    let palm = 0;
    if (a.pose === 'open' && !s.press && !s.pinching) {
      let sw = null;
      if (o.swipe && t > s.swipeCool) for (const p of s.wristHist) { const dx = wn.x - p.x, dy = wn.y - p.y, dtS = Math.max(0.05, (t - p.t) / 1000); if (Math.abs(dx) > 0.22 && Math.abs(dx) > 2.2 * Math.abs(dy) && Math.abs(dx) / dtS > 0.8 && (!sw || Math.abs(dx) > Math.abs(sw))) sw = dx; }
      if (sw) { ev.push({ type: 'swipe', dir: sw > 0 ? 'right' : 'left' }); s.swipeCool = t + 900; s.palmStart = 0; s.wristHist = []; }
      else {
        const prev = s.wristHist.find(p => t - p.t <= 220) || s.wristHist[0], speed = Math.hypot(wn.x - prev.x, wn.y - prev.y) / Math.max(0.05, (t - prev.t) / 1000);
        if (speed < 0.35 && s.palmArmed && t > s.swipeCool - 300) { s.palmStart ||= t; palm = clamp((t - s.palmStart) / o.palmHoldMs, 0, 1); if (palm >= 1) { ev.push({ type: 'palm', x: fx, y: fy }); s.palmArmed = false; s.palmStart = 0; palm = 0; } }
        else s.palmStart = 0;
      }
    } else { s.palmStart = 0; if (a.pose !== 'open') s.palmArmed = true; }

    // vitesse filtrée (px/s) et instant de la mesure : l'affichage peut anticiper la position pendant le temps de détection
    s.cursor = { x: fx, y: fy, vx: s.press ? 0 : this.fx.dx * W, vy: s.press ? 0 : this.fy.dx * H, at: t, visible: true, pose: s.pinching ? 'pinch' : a.pose, pinch: s.pinching, ratio: r, hold: s.press && !s.press.dragging ? t - s.press.t0 : 0, dragging: !!s.press?.dragging, palm, hands: hands.length, inFrame: a.inFrame, side: h.side };
    return { events: ev, cursor: s.cursor, hands: hands.length };
  }
  /** Marque l'appui courant comme consommé (ex. confirmation par maintien déjà déclenchée) : le relâchement ne produira pas de clic. */
  consumePress() { if (this.s.press) this.s.press.consumed = true; }
}

/* ---------- Clic au survol ---------- */
/** Mesure le temps passé par l'index immobile sur une même cible. Module PUR (aucun DOM) : la cible est une clé quelconque (un élément, un identifiant).
    - Il faut rester dans un petit rayon (`radius` px) : traverser un grand bouton ne clique pas.
    - Une perte de cible très brève (`grace` ms : tremblement, pose mal reconnue une image) ne remet pas le compteur à zéro.
    - Après un clic, la cible est verrouillée : on ne reclique pas tant qu'on n'a pas quitté l'élément (`releaseMs`), sinon un bouton à bascule
      s'ouvrirait et se refermerait indéfiniment. */
export class Dwell {
  constructor({ ms = 700, radius = 48, grace = 220, releaseMs = 350 } = {}) { Object.assign(this, { ms, radius, grace, releaseMs }); this.reset(); }
  reset() { this.key = null; this.ax = this.ay = 0; this.t0 = 0; this.okAt = 0; this.progress = 0; this.locked = null; this.offAt = 0; }
  /** Verrouille une cible sans la cliquer (ex. après un clic par pincement) : pas de second clic tant qu'on ne l'a pas quittée. */
  lock(key) { this.locked = key; this.offAt = 0; this.key = null; this.progress = 0; }
  /** @param key cible valable sous l'index (null = aucune) · x, y position du curseur · t horodatage en ms. @returns {{progress:number, fire:boolean}} */
  update(key, x, y, t) {
    if (this.locked != null) {
      if (key === this.locked) this.offAt = 0;
      else if (!this.offAt) this.offAt = t;
      else if (t - this.offAt > this.releaseMs) { this.locked = null; this.offAt = 0; }
    }
    if (key == null || key === this.locked) {
      if (this.key != null && t - this.okAt > this.grace) { this.key = null; this.progress = 0; }
      return { progress: this.key != null ? this.progress : 0, fire: false };
    }
    if (key !== this.key || Math.hypot(x - this.ax, y - this.ay) > this.radius) { this.key = key; this.ax = x; this.ay = y; this.t0 = t; }
    this.okAt = t; this.progress = clamp((t - this.t0) / this.ms, 0, 1);
    if (this.progress >= 1) { this.lock(key); return { progress: 1, fire: true }; }
    return { progress: this.progress, fire: false };
  }
}

/* ---------- Mains simulées (tests et démonstration de calibration) ---------- */
/** Fabrique 21 points plausibles : pose 'point' | 'open' | 'fist' | 'pinch', centrée en (cx, cy), taille `size` (fraction de l'image). */
export function synthHand(pose = 'point', cx = 0.5, cy = 0.5, size = 0.18) {
  const pts = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 })), s = size, set = (i, dx, dy) => { pts[i] = { x: cx + dx * s, y: cy + dy * s, z: 0 }; };
  set(0, 0, 0.55); // poignet sous la paume
  const bases = { index: [-0.22, 5], middle: [-0.06, 9], ring: [0.09, 13], pinky: [0.22, 17] };
  for (const [f, [x, i0]] of Object.entries(bases)) {
    const up = pose === 'open' || (pose === 'point' && f === 'index') || (pose === 'pinch' && f !== 'index');
    set(i0, x, 0); if (up) { set(i0 + 1, x * 1.05, -0.3); set(i0 + 2, x * 1.08, -0.5); set(i0 + 3, x * 1.1, -0.68); } else { set(i0 + 1, x, -0.18); set(i0 + 2, x * 0.9, -0.05); set(i0 + 3, x * 0.85, 0.06); }
  }
  set(1, -0.3, 0.42); set(2, -0.42, 0.3);
  if (pose === 'pinch') { set(5, -0.22, 0); set(6, -0.3, -0.3); set(7, -0.36, -0.42); set(8, -0.38, -0.5); set(3, -0.48, -0.1); set(4, -0.4, -0.44); }
  else if (pose === 'open') { set(3, -0.55, 0.15); set(4, -0.68, 0.02); }
  else { set(3, -0.36, 0.2); set(4, -0.18, 0.18); } // pouce replié contre la paume
  return pts;
}
