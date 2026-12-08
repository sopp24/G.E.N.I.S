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
/** Part de la zone calibrée réellement utilisée pour couvrir l'écran : < 1 garde une marge de précision tout en laissant les doigts bouger plus librement. */
export const DEFAULT_ZONE = 0.84;
/** Marge de sécurité interne au cadre physique de la webcam. */
export const FRAME_MARGIN = 0.015;
/** Sous cette hauteur du poignet dans l'image, les gestes sont neutralisés (main au niveau de la taille). */
export const WAIST_LIMIT = 0.78;

/* ---------- Géométrie de la main ---------- */
/** Petit doigt levé pendant le pincement (déplacement de la vue 3D) : l'annulaire et le majeur ne sont pas levés ensemble, ce qui exclut le « OK » à main ouverte. */
export const pinkyRaised = a => !!(a?.ext?.pinky && !(a.ext.middle && a.ext.ring));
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
  const palmCenter = [0, 5, 9, 13, 17].reduce((c, i) => ({ x: c.x + lm[i].x / 5, y: c.y + lm[i].y / 5 }), { x: 0, y: 0 });
  const inFrame = [4, 8, 12, 16, 20].every(i => lm[i].x > FRAME_MARGIN && lm[i].x < 1 - FRAME_MARGIN && lm[i].y > FRAME_MARGIN && lm[i].y < 1 - FRAME_MARGIN);
  return { pose, ext, palm, pinchRatio: reach > 0.95 ? pinchRatio : 9, reach, tip: { x: lm[8].x, y: lm[8].y }, mid: { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 }, wrist: { x: lm[0].x, y: lm[0].y }, palmCenter, inFrame };
}

/* ---------- Moteur de gestes ---------- */
export class GestureEngine {
  constructor(opts = {}) {
    this.opts = { mirror: true, calibration: { ...DEFAULT_CALIBRATION }, zone: DEFAULT_ZONE, smoothing: 5, pinch: 5, speed: 1, swipe: true, twoHandZoom: true, pushPullZoom: false, handedness: 'auto', palmHoldMs: 900, clickSlop: 0.022, refractoryMs: 260, width: 1280, height: 800, ...opts };
    this.fx = new OneEuro(); this.fy = new OneEuro();
    this.handFilters = { left: { x: new OneEuro(), y: new OneEuro() }, right: { x: new OneEuro(), y: new OneEuro() } };
    this.apply(this.opts); this.reset();
  }
  apply(o = {}) {
    Object.assign(this.opts, o); this.tune = tuning(this.opts);
    for (const f of [this.fx, this.fy, ...Object.values(this.handFilters).flatMap(v => [v.x, v.y])]) { f.minCutoff = this.tune.minCutoff; f.beta = this.tune.beta; }
  }
  setViewport(width, height) { this.opts.width = Math.max(1, width); this.opts.height = Math.max(1, height); }
  reset() {
    this.fx.reset(); this.fy.reset(); for (const f of Object.values(this.handFilters).flatMap(v => [v.x, v.y])) f.reset();
    this.s = { stable: null, seen: false, lostAt: 0, pinching: false, onFrames: 0, offFrames: 0, press: null, lastClick: -1e9, hist: [], wristHist: [], palmStart: 0, palmArmed: true, swipeCool: 0, explodeHands: { left: { start: 0, lastAt: 0, origin: null, active: false }, right: { start: 0, lastAt: 0, origin: null, active: false } }, zoom: null, leftPushPull: null, primary: null, cursor: null };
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
  /** Le pointeur système est réservé à la main droite. La gauche garde uniquement les gestes secondaires. */
  pickPrimary(hands) { return hands.find(hand => (hand.displaySide || hand.side) === 'right') || null; }
  /** La détection couvre toute l'image utile ; zoneRect() ne sert qu'à amplifier les mouvements du curseur. */
  insideZone(point) {
    if (!point) return false;
    const x = this.opts.mirror ? 1 - point.x : point.x;
    return x >= FRAME_MARGIN && x <= 1 - FRAME_MARGIN
      && point.y >= FRAME_MARGIN && point.y <= 1 - FRAME_MARGIN;
  }
  /** Les cinq bouts des doigts doivent rester dans le cadre physique de la webcam. */
  insideHandZone(hand) {
    const points = hand?.landmarks;
    if (points?.length !== 21) return false;
    return [4, 8, 12, 16, 20].every(i => {
      const p = points[i];
      return Number.isFinite(p?.x) && Number.isFinite(p?.y) && this.insideZone(p);
    });
  }
  /** Deux positions visuelles indépendantes, une par main, sans changer le pointeur qui pilote les actions. */
  handCursorMap(hands, t) {
    const out = {}, used = new Set(), W = this.opts.width, H = this.opts.height;
    const pinchAt = (this.tune.pinchOn + this.tune.pinchOff) / 2;
    for (const hand of hands) {
      const pinching = hand.a.pinchRatio < pinchAt, point = this.map(pinching ? hand.a.mid : hand.a.tip);
      let side = hand.side;
      if (side !== 'left' && side !== 'right' || used.has(side)) {
        const onScreenLeft = point.x < W / 2;
        side = onScreenLeft ? (this.opts.mirror ? 'right' : 'left') : (this.opts.mirror ? 'left' : 'right');
        if (used.has(side)) side = side === 'left' ? 'right' : 'left';
      }
      used.add(side); hand.displaySide = side;
      const f = this.handFilters[side], x = f.x.filter(point.x / W, t) * W, y = f.y.filter(point.y / H, t) * H;
      out[side] = { x, y, vx: f.x.dx * W, vy: f.y.dx * H, at: t, visible: true, pose: pinching ? 'pinch' : hand.a.pose, pinch: pinching, side };
    }
    return out;
  }
  /**
   * @param {Array<{landmarks:Array<{x,y,z}>, handedness?:string, score?:number}>} raw  sortie de MediaPipe (image NON inversée)
   * @param {number} t  horodatage en ms
   * @returns {{ events: Array<object>, cursor: object|null, hands: number }}
   */
  update(raw = [], t = 0, aspect = 4 / 3) {
    const ev = [], s = this.s, o = this.opts, W = o.width, H = o.height, slop = o.clickSlop * Math.hypot(W, H);
    const candidates = raw.filter(h => h?.landmarks?.length === 21)
      .map(h => ({ ...h, a: analyzeHand(h.landmarks, aspect), side: /left/i.test(h.handedness || '') ? 'left' : /right/i.test(h.handedness || '') ? 'right' : '' }))
      .filter(h => h.a.palm > 0.035);
    // Les doigts restent dans le cadre complet ; sous la limite du poignet, la main est détectée mais ne pilote plus rien.
    const hands = candidates.filter(h => this.insideHandZone(h) && h.a.wrist.y < WAIST_LIMIT);
    const outsideZone = candidates.length > 0 && hands.length === 0;
    if (!hands.length) {
      s.freeze = false; s.freezeCount = 0; s.freezeAt = null;
      // Une main sortie du cadre perd ses commandes immédiatement : aucun clic ne peut se terminer hors zone.
      if (outsideZone) {
        if (s.press) ev.push({ type: s.press.dragging ? 'dragend' : 'cancel', x: s.cursor?.x, y: s.cursor?.y, reason: 'outside-zone' });
        if (s.zoom) ev.push({ type: 'zoomend' });
        if (s.seen) ev.push({ type: 'lost', reason: 'outside-zone' });
        s.press = null; s.zoom = null; s.pinching = false; s.onFrames = s.offFrames = 0;
        s.seen = false; s.lostAt = 0; s.palmStart = 0; s.stable = null;
        s.explodeHands = { left: { start: 0, lastAt: 0, origin: null, active: false }, right: { start: 0, lastAt: 0, origin: null, active: false } };
        s.leftPushPull = null; s.hist = []; s.wristHist = []; s.primary = null; s.cursor = null;
        this.fx.reset(); this.fy.reset();
        for (const f of Object.values(this.handFilters).flatMap(v => [v.x, v.y])) f.reset();
        return { events: ev, cursor: null, hands: 0, handCursors: {}, detectedHands: [] };
      }
      if (s.seen && !s.lostAt) s.lostAt = t;
      if (s.seen && t - s.lostAt > 260) {
        if (s.press) ev.push({ type: s.press.dragging ? 'dragend' : 'cancel', x: s.cursor?.x, y: s.cursor?.y, reason: 'lost' });
        if (s.zoom) ev.push({ type: 'zoomend' });
        s.press = null; s.zoom = null; s.pinching = false; s.onFrames = s.offFrames = 0; s.seen = false; s.palmStart = 0;
        s.explodeHands = { left: { start: 0, lastAt: 0, origin: null, active: false }, right: { start: 0, lastAt: 0, origin: null, active: false } };
        s.leftPushPull = null; s.hist = []; s.wristHist = []; s.primary = null; s.cursor = null;
        this.fx.reset(); this.fy.reset();
        for (const f of Object.values(this.handFilters).flatMap(v => [v.x, v.y])) f.reset();
        ev.push({ type: 'lost' });
      }
      return { events: ev, cursor: s.seen ? s.cursor : null, hands: 0, handCursors: {}, detectedHands: [] };
    }

    s.lostAt = 0;
    if (!s.seen) { s.seen = true; ev.push({ type: 'found' }); }
    const handCursors = this.handCursorMap(hands, t);
    const sideOf = hand => hand.displaySide || hand.side;
    const left = hands.find(hand => sideOf(hand) === 'left') || null;
    const right = hands.find(hand => sideOf(hand) === 'right') || null;
    const pinchOf = hand => !!hand && hand.a.pinchRatio < (this.tune.pinchOn + this.tune.pinchOff) / 2;

    /* Gel du curseur : main GAUCHE pouce et index pincés + auriculaire levé → le curseur de la main droite reste immobile, pour cliquer sans dériver.
       Lissé (3 images pour figer, ~6 pour relâcher) ; le « OK » (majeur et annulaire levés) n'en est pas un. Suspend le zoom à deux mains pendant le gel. */
    const freezeNow = !!(left && pinchOf(left) && pinkyRaised(left.a) && this.insideZone(left.a.mid));
    s.freezeCount = freezeNow ? Math.min(8, (s.freezeCount || 0) + 1) : Math.max(0, (s.freezeCount || 0) - 1.5); if (s.freezeCount >= 3) s.freeze = true; else if (s.freezeCount <= 0) s.freeze = false;

    /* Zoom à deux mains : les deux mains pincent dans le cadre. */
    const twoHandZoom = !!(o.twoHandZoom && !freezeNow && !s.freeze && left && right && pinchOf(left) && pinchOf(right)
      && this.insideZone(left.a.mid) && this.insideZone(right.a.mid));
    if (twoHandZoom) {
      const m1 = this.map(left.a.mid), m2 = this.map(right.a.mid);
      const dist = Math.hypot(m1.x - m2.x, m1.y - m2.y), anchor = handCursors.right || this.map(right.a.mid);
      if (!s.zoom) {
        if (s.press) ev.push({ type: s.press.dragging ? 'dragend' : 'cancel', x: s.cursor?.x, y: s.cursor?.y, reason: 'zoom' });
        s.press = null; s.zoom = { last: dist, start: dist, at: t }; ev.push({ type: 'zoomstart', x: anchor.x, y: anchor.y });
      } else if (dist > 20 && Math.abs(dist / s.zoom.last - 1) > 0.006) {
        ev.push({ type: 'zoom', factor: clamp(dist / s.zoom.last, 0.8, 1.25), total: dist / s.zoom.start, x: anchor.x, y: anchor.y });
        s.zoom.last = dist;
      }
      s.leftPushPull = null;
      s.cursor = { x: anchor.x, y: anchor.y, visible: true, pose: 'zoom', pinch: true, ratio: 0, hold: 0, palm: 0, hands: hands.length, inFrame: true, side: 'right' };
      return { events: ev, cursor: s.cursor, hands: hands.length, handCursors, detectedHands: hands };
    }
    if (s.zoom) { ev.push({ type: 'zoomend' }); s.zoom = null; s.pinching = false; s.onFrames = s.offFrames = 0; }

    /* V indépendant sur chaque main : le geste gauche ne bloque plus un appui ou un clic droit. */
    const seenVHands = new Set();
    for (const hand of hands) {
      const side = sideOf(hand);
      if (side !== 'left' && side !== 'right') continue;
      seenVHands.add(side);
      const state = s.explodeHands[side], wrist = hand.a.wrist;
      if (hand.a.pose !== 'two' || pinchOf(hand)) {
        Object.assign(state, { start: 0, lastAt: 0, origin: null, active: false });
        continue;
      }
      if (!state.start) { state.start = t; state.lastAt = t; state.origin = { ...wrist }; }
      if (Math.hypot(wrist.x - state.origin.x, wrist.y - state.origin.y) > 0.05) {
        Object.assign(state, { start: t, lastAt: t, origin: { ...wrist }, active: false });
        continue;
      }
      if (t - state.start >= 700) {
        const elapsed = clamp((t - (state.lastAt || t)) / 1000, 0, 0.06);
        if (elapsed > 0) {
          const point = handCursors[side] || this.map(hand.a.tip);
          ev.push({ type: 'explode', side, delta: (side === 'right' ? 1 : -1) * elapsed, x: point.x, y: point.y, started: !state.active });
        }
        state.active = true;
      }
      state.lastAt = t;
    }
    for (const side of ['left', 'right']) if (!seenVHands.has(side)) {
      Object.assign(s.explodeHands[side], { start: 0, lastAt: 0, origin: null, active: false });
    }

    /* Le zoom pousser-tirer expérimental de la gauche reste une commande secondaire, jamais un clic. */
    if (left && o.pushPullZoom && !s.freeze && !freezeNow && pinchOf(left) && this.insideZone(left.a.mid)) {
      const state = s.leftPushPull ||= { start: t, palm: left.a.palm, lastK: 1 };
      if (t - state.start > 350) {
        const k = left.a.palm / state.palm;
        if (Math.abs(k - state.lastK) > 0.025) {
          ev.push({ type: 'zoom', factor: clamp(k / state.lastK, 0.85, 1.18), x: this.map(left.a.mid).x, y: this.map(left.a.mid).y, pushPull: true });
          state.lastK = k;
        }
      }
    } else s.leftPushPull = null;

    /* Sans main droite : pas de clic, glisser, dwell, menu ni navigation. La gauche garde son repère et ses gestes spéciaux. */
    if (!right) {
      if (s.press) ev.push({ type: s.press.dragging ? 'dragend' : 'cancel', x: s.cursor?.x, y: s.cursor?.y, reason: 'right-hand-absent' });
      s.press = null; s.pinching = false; s.onFrames = s.offFrames = 0;
      s.stable = null; s.hist = []; s.wristHist = []; s.palmStart = 0; s.primary = null;
      this.fx.reset(); this.fy.reset();
      const utility = left ? handCursors.left : Object.values(handCursors)[0];
      const utilitySide = left ? 'left' : utility?.side;
      s.cursor = utility ? { ...utility, pose: 'utility', pinch: false, dragging: false, hold: 0, palm: 0, hands: hands.length, side: utilitySide } : null;
      return { events: ev, cursor: s.cursor, hands: hands.length, handCursors, detectedHands: hands };
    }

    /* Pointeur principal : toujours la main droite, même lorsque la gauche est détectée. */
    const h = right, a = right.a;
    s.primary = a.wrist;
    const r = a.pinchRatio;
    /* Pincement avec hystérésis et confirmation sur 2 images, sur la main droite uniquement. */
    if (!s.pinching) { s.onFrames = r < this.tune.pinchOn ? s.onFrames + 1 : 0; if (s.onFrames >= 2) { s.pinching = true; s.offFrames = 0; } }
    else { s.offFrames = r > this.tune.pinchOff ? s.offFrames + 1 : 0; if (s.offFrames >= 2) { s.pinching = false; s.onFrames = 0; } }

    const activePoint = s.pinching ? a.mid : a.tip;
    const canPoint = a.inFrame && this.insideZone(activePoint);
    if (!canPoint && s.press) {
      ev.push({ type: s.press.dragging ? 'dragend' : 'cancel', x: s.cursor?.x, y: s.cursor?.y, reason: 'outside-zone' });
      s.press = null; s.pinching = false; s.onFrames = s.offFrames = 0;
    }

    /* Curseur principal : index droit. Aucun geste de clic n'est généré par la main gauche. */
    const target = this.map(s.press && canPoint ? a.palmCenter : a.tip);
    // Pendant le pincement, le centre de la paume reste stable lorsque les doigts se ferment : le curseur suit alors le déplacement réel de la main.
    if (s.press && s.pinching && s.press.offset) { target.x += s.press.offset.x; target.y += s.press.offset.y; }
    let fx = this.fx.filter(target.x / W, t) * W, fy = this.fy.filter(target.y / H, t) * H;
    if (s.freeze) { // curseur figé à sa dernière position (les filtres suivent, pour une reprise sans saut)
      if (!s.freezeAt) { const pv = s.hist[s.hist.length - 1] || s.cursor; s.freezeAt = { x: Number.isFinite(pv?.x) ? pv.x : fx, y: Number.isFinite(pv?.y) ? pv.y : fy }; }
      fx = s.freezeAt.x; fy = s.freezeAt.y; this.fx.x = fx / W; this.fy.x = fy / H; this.fx.dx = this.fy.dx = 0;
    } else s.freezeAt = null;
    s.hist.push({ t, x: fx, y: fy }); while (s.hist.length && t - s.hist[0].t > 400) s.hist.shift();
    if (r > this.tune.pinchOff && !s.press && canPoint) s.stable = { t, x: fx, y: fy };

    if (s.pinching && !s.press && canPoint && t - s.lastClick > o.refractoryMs) {
      const before = s.stable && t - s.stable.t < 450 ? s.stable : s.hist.find(p => t - p.t <= 140) || { x: fx, y: fy };
      const m = this.map(a.palmCenter);
      s.pan = false; s.panCount = 0;
      s.press = { t0: t, x: before.x, y: before.y, dragging: false, offset: { x: before.x - m.x, y: before.y - m.y }, palm0: a.palm, consumed: false };
      this.fx.x = before.x / W; this.fy.x = before.y / H; fx = before.x; fy = before.y;
      ev.push({ type: 'press', x: before.x, y: before.y, side: 'right' });
    } else if (s.press && s.pinching) {
      const p = s.press, dist = Math.hypot(fx - p.x, fy - p.y);
      /* Pincement + petit doigt levé = se déplacer (haut, bas, gauche, droite) au lieu de pivoter. Le geste est lissé : 3 images pour l'activer, il faut perdre le petit doigt ~6 images pour revenir à la rotation. Le pouce-index « OK » (majeur et annulaire levés) n'en est pas un. */
      s.panCount = pinkyRaised(a) ? Math.min(8, (s.panCount || 0) + 1) : Math.max(0, (s.panCount || 0) - 1.5); if (s.panCount >= 3) s.pan = true; else if (s.panCount <= 0) s.pan = false;
      if (!p.dragging && dist > slop) { p.dragging = true; ev.push({ type: 'dragstart', x: p.x, y: p.y, side: 'right', pan: !!s.pan }); p.lx = p.x; p.ly = p.y; }
      if (p.dragging) { ev.push({ type: 'drag', x: fx, y: fy, dx: fx - p.lx, dy: fy - p.ly, side: 'right', pan: !!s.pan }); p.lx = fx; p.ly = fy; }
      else {
        ev.push({ type: 'hold', x: p.x, y: p.y, ms: t - p.t0, side: 'right' });
        if (o.pushPullZoom && t - p.t0 > 350) {
          const k = a.palm / p.palm0;
          if (Math.abs(k - (p.lastK || 1)) > 0.025) { ev.push({ type: 'zoom', factor: clamp(k / (p.lastK || 1), 0.85, 1.18), x: p.x, y: p.y, pushPull: true, side: 'right' }); p.lastK = k; p.zoomed = true; }
        }
      }
    } else if (s.press && !s.pinching) {
      const p = s.press; s.press = null; s.pan = false; s.panCount = 0;
      if (p.dragging) ev.push({ type: 'dragend', x: fx, y: fy, side: 'right' });
      else if (!p.consumed && !p.zoomed) { ev.push({ type: 'click', x: p.x, y: p.y, ms: t - p.t0, side: 'right' }); s.lastClick = t; }
      else ev.push({ type: 'release', x: p.x, y: p.y, side: 'right' });
    }

    /* Main ouverte droite : balayage (navigation) ou maintien immobile (menu rapide). */
    const wn = { x: o.mirror ? 1 - a.wrist.x : a.wrist.x, y: a.wrist.y };
    s.wristHist.push({ t, ...wn }); while (s.wristHist.length && t - s.wristHist[0].t > 450) s.wristHist.shift();
    let palm = 0;
    if (a.pose === 'open' && !s.press && !s.pinching && canPoint) {
      let sw = null;
      if (o.swipe && t > s.swipeCool) for (const p of s.wristHist) {
        const dx = wn.x - p.x, dy = wn.y - p.y, dtS = Math.max(0.05, (t - p.t) / 1000);
        if (Math.abs(dx) > 0.22 && Math.abs(dx) > 2.2 * Math.abs(dy) && Math.abs(dx) / dtS > 0.8 && (!sw || Math.abs(dx) > Math.abs(sw))) sw = dx;
      }
      if (sw) { ev.push({ type: 'swipe', dir: sw > 0 ? 'right' : 'left', side: 'right' }); s.swipeCool = t + 900; s.palmStart = 0; s.wristHist = []; }
      else {
        const prev = s.wristHist.find(p => t - p.t <= 220) || s.wristHist[0], speed = Math.hypot(wn.x - prev.x, wn.y - prev.y) / Math.max(0.05, (t - prev.t) / 1000);
        if (speed < 0.35 && s.palmArmed && t > s.swipeCool - 300) {
          s.palmStart ||= t; palm = clamp((t - s.palmStart) / o.palmHoldMs, 0, 1);
          if (palm >= 1) { ev.push({ type: 'palm', x: fx, y: fy, side: 'right' }); s.palmArmed = false; s.palmStart = 0; palm = 0; }
        } else s.palmStart = 0;
      }
    } else { s.palmStart = 0; if (a.pose !== 'open') s.palmArmed = true; }

    s.cursor = { x: fx, y: fy, vx: canPoint && !s.press ? this.fx.dx * W : 0, vy: canPoint && !s.press ? this.fy.dx * H : 0, at: t, visible: canPoint, pose: canPoint ? (s.pinching ? 'pinch' : a.pose) : 'utility', pinch: canPoint && s.pinching, ratio: r, hold: s.press && !s.press.dragging ? t - s.press.t0 : 0, dragging: !!s.press?.dragging, palm, hands: hands.length, inFrame: canPoint, side: 'right', frozen: !!s.freeze };
    return { events: ev, cursor: s.cursor, hands: hands.length, handCursors, detectedHands: hands };
  }
  /** Marque l'appui courant comme consommé (ex. confirmation par maintien déjà déclenchée) : le relâchement ne produira pas de clic. */
  consumePress() { if (this.s.press) this.s.press.consumed = true; }
}

/* ---------- Suggestions locales pour le clavier glissé SENSE ---------- */
const SWIPE_WORDS_FR = `
à au aux avec ce cet cette ces dans de des du elle elles en et eux il ils je la le les leur lui ma mais me même mes moi mon ne nos notre nous on ou par pas peu peut plus pour pourquoi quand que qui sa sans se ses si son sont sous sur ta te tes toi ton tous tout très tu un une vos votre vous y
alors après avant assez aussi autre aucun aujourd hui autre beaucoup bien bon bonne bonjour calme car cela celle celles celui chaque chez chose comme comment comprendre compte contre côté dans dedans depuis deux doit donc donner dont droit encore entre est et être été faire fait faut fois fond fort français française franchement grand grande groupe haut heure ici idée il ils jamais jour juste là le laquelle leur les lieu loin long longtemps lorsque maintenant mais maison malin mal même mieux mien moins moment monde mot mouvement nécessaire nouveau nouvelle nuit objet occasion oui oublier page par parler parmi part partie parce parcourir parler pendant penser petit petite personne place plaisir plus plutôt pour pouvoir premier première problème projet proche quel quelle quelles quelque quelqu un quelques question qui quoi rapide rien rouge savoir semaine seulement simple si sien sienne simplement situation société soir soit souvent sous sur surtout tableau temps tenir terre test texte toi ton toujours tous tout toute toutes très trop trouver tu un une usage utiliser valeur vers vrai vraiment vie voir votre vos vous
accueil acheter aide aider aimer aller année appeler approche appareil apprendre après argent arriver article attendre aucun aucunement aujourd’hui avoir
bas besoin blanc bleu boire bon bureau café campagne carte cas cause cela centre certain certaine changer chaque charge chiffre choix chose ciel classe clavier client coeur collège commencer comprendre connexion conseil contact contenu continuer contrôle correct corriger couleur course créer croix date début décider demander dernier depuis descendre dessin deux devenir devoir devant dimanche dire discussion doigt domaine donner dormir droite début durée eau école écrire effet élément email emploi encore enfant énergie ensemble ensuite entendre entrée envoyer espace esprit essayer exemple expérience expliquer face facile façon février femme fenêtre ferme feuille fichier film fin finir fois forme fort français frère froid gagner gauche geste glisser grand gratuit groupe guerre habitude heure histoire hiver homme idéal image important importance impossible information intelligence interface internet janvier jardin jeu jeune joie jour juillet juin juste kilomètre langue lecture lendemain lettre libre ligne lire logiciel loi lundi main maison manger marche marché mardi matin matière meilleur meilleur mes message mettre milieu minute miroir mode moment monde montagne montrer mot mouvement musique naturel nécessaire neige niveau nom nombre nouveau novembre nuage octobre occasion ordinateur organisation oui opération orange ordre origine outil ouvrir page parent partir partenaire partout personne perspective petit photo pièce place plaisir point police positif position possible pouvoir pratique précis précision prendre présence présentation prix priorité problème produit professionnel projet propre prochain publier puis puisque question rapide recevoir recherche retrouver responsabilité résultat riche rien route semaine sécurité sélectionner sens sentir service seul septembre septembre série séance signe situation social solution sommeil soir sortie sous soutien source sourire star style suite suivi sûr système table tâche technique téléphone temps terminer territoire texte titre tous train travail traverser très triste trouver type utiliser valeur venir vérifier vertical vie victoire vidéo ville visuel vitesse voilà vous voyage vrai vraiment
`;
const SWIPE_WORDS_EN = `
a about after again all also am an and any are as at back be because been before being between big book both but by call can come could day did do does doing down each even every few find first for from get give go good great had has have he her here him his how i if in into is it its just know like little long look make man many may me more most much must my new no not now of off on one only or other our out over own part people place point right said same say see she should so some still such take than that the their them then there these they thing think this those through time to too try two up us use very want was way we well were what when where which who why will with work would year yes you your about access account action add address after again agent air all allow almost along already always amazing among amount answer anyone anything around ask away baby back bad bank base become been before began best better between black blue body book both bring build business call came campaign care case change check child children city class clear close code color come common company compare complete computer connect consider control correct cost could country course create data date day deal decide decision deep describe design detail develop different difficult do done down during each early earth easy education else email end enough even ever every example excellent experience explain eye face fact fair fall family far fast father feel few find finish fire first five follow form found four free friend from full game gave general get give glass global go god good got great green group grow guess guy hair half hand hard have head hear help her here high him his history home hope house how however human hundred idea if image important in include information interest into introduce is issue it job join just keep kind know land language large last late later learn leave left less let life light like line list little live local long look lot love low made main make man many market matter may mean meaning medical meet member memory message might mind minute mobile money month more morning mother move much music must name near need never new next night nine no none north note now number object of off offer office often old on once one only open operate order other our out over own page paper parent part party past pay people perfect person phone photo place plan play point policy possible power prepare present price problem product profile program project protect provide public question quick quite raise reach read ready real really reason receive record red reduce reference related remember report require research resource response result right risk role room run same save saw say school screen search season second section see seem self send service session set share she short show side sign simple since single site situation six size skill slide small social software some something sometimes soon source speak special specific spend sport start state stay still stop story street strong student study such support sure system table take talk task teach team technology tell ten text than thank that the their them then there these they thing think this those thought three through time to today together too took top total touch town track train travel tree true try turn two type under understand until up us use used using usual value version very video view voice wait walk want was watch water way we weblike well went were what when where whether which while white who whole why will with without word work world would write year yes yet you young your
`;
const normalizeSwipeWord = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z']/g, '');
function swipeEditDistance(a, b) {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0]; prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = prev[j], cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diagonal + cost); diagonal = above;
    }
  }
  return prev[b.length];
}
/** Renvoie les meilleures corrections locales d'un tracé QuickPath, sans envoyer le texte sur un serveur. */
export function swipeSuggestions(sequence, lang = 'fr', limit = 3) {
  const query = normalizeSwipeWord(sequence);
  if (query.length < 2 || query.length > 32) return [];
  const corpus = /^en/i.test(String(lang)) ? SWIPE_WORDS_EN : SWIPE_WORDS_FR;
  const seen = new Set(), out = [];
  for (const word of corpus.trim().split(/\s+/)) {
    const norm = normalizeSwipeWord(word);
    if (!norm || seen.has(norm) || Math.abs(norm.length - query.length) > Math.max(2, Math.floor(query.length * 0.34))) continue;
    seen.add(norm);
    const distance = swipeEditDistance(query, norm), max = Math.max(1, Math.floor(Math.max(query.length, norm.length) * 0.34));
    if (distance <= max) out.push({ word, distance, ratio: distance / Math.max(query.length, norm.length) });
  }
  return out.sort((a, b) => a.distance - b.distance || a.ratio - b.ratio || a.word.localeCompare(b.word, lang)).slice(0, Math.max(1, Math.min(6, limit)));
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
/** Fabrique 21 points plausibles : pose 'point' | 'two' (V) | 'open' | 'fist' | 'pinch', centrée en (cx, cy), taille `size` (fraction de l'image). */
export function synthHand(pose = 'point', cx = 0.5, cy = 0.5, size = 0.18) {
  const pts = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 })), s = size, set = (i, dx, dy) => { pts[i] = { x: cx + dx * s, y: cy + dy * s, z: 0 }; };
  set(0, 0, 0.55); // poignet sous la paume
  const bases = { index: [-0.22, 5], middle: [-0.06, 9], ring: [0.09, 13], pinky: [0.22, 17] };
  for (const [f, [x, i0]] of Object.entries(bases)) {
    const up = pose === 'open' || (pose === 'point' && f === 'index') || (pose === 'two' && ['index', 'middle'].includes(f)) || (pose === 'pinch' && f !== 'index') || (pose === 'pinchPinky' && f === 'pinky');
    set(i0, x, 0); if (up) { set(i0 + 1, x * 1.05, -0.3); set(i0 + 2, x * 1.08, -0.5); set(i0 + 3, x * 1.1, -0.68); } else { set(i0 + 1, x, -0.18); set(i0 + 2, x * 0.9, -0.05); set(i0 + 3, x * 0.85, 0.06); }
  }
  set(1, -0.3, 0.42); set(2, -0.42, 0.3);
  if (pose === 'pinch' || pose === 'pinchPinky') { set(5, -0.22, 0); set(6, -0.3, -0.3); set(7, -0.36, -0.42); set(8, -0.38, -0.5); set(3, -0.48, -0.1); set(4, -0.4, -0.44); }
  else if (pose === 'open') { set(3, -0.55, 0.15); set(4, -0.68, 0.02); }
  else { set(3, -0.36, 0.2); set(4, -0.18, 0.18); } // pouce replié contre la paume
  return pts;
}
