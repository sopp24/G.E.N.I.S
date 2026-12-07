/* G.E.N.I.S — l'onde centrale : une matière ferrofluide.
   Simulation (ici, sans DOM) : contour du cœur = N points reliés par des ressorts amortis, déformés par le spectre audio réel (micro ou voix de synthèse)
   ou par une enveloppe simulée ; autour, NN gouttelettes de la même matière, attirées comme par un aimant, qui forment selon l'état :
   veille → une orbite discrète · écoute / réponse → un égaliseur de gouttes (une bande de fréquences chacune) · compréhension → elles sont absorbées ·
   réflexion → un réseau neuronal liquide (filaments, impulsions qui circulent ; chaque action réellement en cours allume un nœud) ·
   confirmation → un anneau liquide fermé · erreur → elles se dispersent.
   Rendu : WebGL2 (ferrofluid.js, reflets métalliques et pics de Rosensweig) ; repli Canvas 2D si WebGL2 est indisponible. Qualité adaptative sur mobile. */
import { FerroRenderer, TINT } from './ferrofluid.js';
import { HoloRenderer } from './holo.js';
import { MagicRenderer, PAL_DOOM } from './magic.js';

const N = 112, TAU = Math.PI * 2, NN = 16, TILT = 0.36;
const PROFILE = { idle: { gain: 0, k: 70, d: 9, breathe: 0.022, swirl: 0 }, listening: { gain: 1, k: 170, d: 12, breathe: 0.016, swirl: 0 }, understanding: { gain: 0.6, k: 200, d: 14, breathe: 0.01, swirl: 0 }, thinking: { gain: 0, k: 110, d: 10, breathe: 0.012, swirl: 1 }, speaking: { gain: 1.2, k: 150, d: 10.5, breathe: 0.016, swirl: 0 }, error: { gain: 0, k: 220, d: 8, breathe: 0, swirl: 0 }, confirm: { gain: 0, k: 90, d: 8, breathe: 0.03, swirl: 0 } };
const hash = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

const themeOfDom = () => { const t = globalThis.document?.documentElement?.dataset?.theme; return t === 'light' || t === 'jarvis' ? t : 'doom'; };
export class Waveform {
  /** `compact` : petite scène centrée (séquence de démarrage), sans zone réservée sous l'onde. */
  constructor(canvas, { compact = false } = {}) {
    this.c = canvas; this.compact = compact; this.theme = themeOfDom(); this.state = 'idle'; this.micOn = false; this.source = null; this.intensity = 1; this.reduced = false;
    this.r = new Float32Array(N); this.v = new Float32Array(N); this.t = new Float32Array(N); this.spec = new Uint8Array(64);
    this.time = 0; this.rot = 0; this.rotNow = 0; this.enter = 0; this.level = 0; this.bass = 0; this.hi = 0; this.kick = 0; this.running = false; this.low = false; this.frames = 0; this.acc = 0; this.last = 0;
    this.dpr = 1; this.w = 0; this.h = 0; this.geo = null;
    // gouttelettes : position (en rayons du cœur, relative au centre), vitesse, rayon, activité (0–1), phase propre
    this.nx = new Float32Array(NN); this.ny = new Float32Array(NN); this.nvx = new Float32Array(NN); this.nvy = new Float32Array(NN);
    this.nr = new Float32Array(NN); this.nact = new Float32Array(NN); this.tx = new Float32Array(NN); this.ty = new Float32Array(NN); this.tr = new Float32Array(NN); this.ta = new Float32Array(NN);
    this.edges = []; this.tasks = new Map(); this.spread = { sx: 1, sy: 1, up: 1, down: 1 };
    this.loop = this.loop.bind(this);
    this.gl = null;
    try { this.gl = FerroRenderer.create(canvas); } catch { this.gl = null; }
    if (!this.gl && this.c.__glTried && this.c.cloneNode && this.c.replaceWith) { const fresh = this.c.cloneNode(false); this.c.replaceWith(fresh); this.c = fresh; } // un canvas WebGL ne peut plus fournir de contexte 2D
    if (!this.gl) this.x = this.c.getContext('2d');
    this.ro = globalThis.ResizeObserver ? new ResizeObserver(() => this.resize()) : null; this.ro?.observe(this.c.parentElement || this.c);
    this.onVis = () => (document.hidden ? this.stop() : this.start());
    globalThis.document?.addEventListener('visibilitychange', this.onVis);
    this.resize();
  }
  get renderer() { return this.gl ? 'webgl2' : 'canvas2d'; }
  setState(s) { if (s !== this.state && PROFILE[s]) { this.state = s; this.enter = this.time; if (s === 'error') this.kick = 1; } }
  setMic(on) { this.micOn = !!on; }
  setSource(fn) { this.source = fn; }
  setIntensity(v) { this.intensity = Math.max(0.3, Math.min(1.6, v)); }
  setReduced(v) { this.reduced = !!v; }
  /** 'doom' (défaut), 'light' ou 'jarvis' : la matière s'adapte au thème (magie verte de Fatalis, mercure clair, hologramme de particules). */
  setTheme(t) { this.theme = t === 'light' || t === 'jarvis' ? t : 'doom'; }
  pulse(a = 1) { this.kick = Math.max(this.kick, a); }
  /** Actions réellement en cours (événements « step » de l'exécuteur) : chacune allume un nœud du réseau ; terminée, son résultat revient au cœur. */
  setTask(id, status) {
    if (!id) return; const live = ['running', 'waiting', 'pending'].includes(status);
    const t = this.tasks.get(id) || { slot: this.freeSlot(), since: this.time }; t.status = status; t.live = live; t.at = this.time; this.tasks.set(id, t);
    if (!live) setTimeout(() => { if (this.tasks.get(id) === t && !t.live) this.tasks.delete(id); }, 2600);
  }
  clearTasks() { this.tasks.clear(); }
  freeSlot() { const used = new Set([...this.tasks.values()].map(t => t.slot)); for (let i = 0; i < 8; i++) { const s = (i * 3) % 8; if (!used.has(s)) return s; } return this.tasks.size % 8; }
  destroy() { this.stop(); this.ro?.disconnect(); globalThis.document?.removeEventListener('visibilitychange', this.onVis); this.gl?.dispose(); }
  resize() {
    const p = this.c.parentElement || this.c, w = Math.max(1, p.clientWidth), h = Math.max(1, p.clientHeight);
    this.dpr = this.low ? 1 : Math.min(globalThis.devicePixelRatio || 1, 2); this.w = w; this.h = h;
    const s = this.gl ? (this.low ? 0.75 : Math.min(this.dpr, 1.5)) : this.dpr; this.scale = s; // le shader coûte par pixel : on plafonne la résolution
    this.c.width = Math.round(w * s); this.c.height = Math.round(h * s); if (this.c.style) { this.c.style.width = w + 'px'; this.c.style.height = h + 'px'; }
  }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.loop); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  bands() {
    const s = this.spec, avg = (a, b) => { let t = 0; for (let i = a; i < b; i++) t += s[i]; return t / ((b - a) * 255); };
    this.bass = avg(0, 6); this.hi = avg(24, 64); this.level = this.bass * 0.5 + avg(6, 24) * 0.35 + this.hi * 0.15;
  }
  /** Géométrie de la scène (px CSS) : centre et rayon de base du cœur. La zone basse est réservée à la légende et au micro. */
  geom() {
    const { w, h } = this;
    if (this.compact) { const base = Math.min(w, h) * 0.2; return { cx: w / 2, cy: h / 2, base, geo: base }; }
    const reserve = this.reservePx != null ? Math.min(this.reservePx, h * 0.62) : h < 330 ? 36 : w < 520 ? 340 : 250, free = Math.max(120, h - reserve), geo = Math.min(Math.min(w, h) * 0.27, free * 0.4, 200);
    const shrink = this.state === 'thinking' ? 0.86 : 1;
    const base = geo * (this.micOn || this.state !== 'idle' ? 1 : 0.9) * (1 + this.bass * 0.06) * shrink, cx = w / 2, cy = Math.max(geo * 1.3, free / 2 + (reserve > 100 ? 8 : 0));
    return { cx, cy, base, geo };
  }
  step(dt) {
    const P = PROFILE[this.state], t = this.time, amp = (this.reduced ? 0.35 : 1) * this.intensity, cold = !this.micOn && this.state === 'idle';
    if (this.source && P.gain) this.source(this.spec); else for (let i = 0; i < 64; i++) this.spec[i] *= 0.85;
    this.bands(); this.kick *= Math.pow(0.04, dt);
    const age = t - this.enter, rot = this.reduced ? 0 : (this.rot += dt * (P.swirl ? 0.5 : 0.06)), shift = Math.floor(t * 5) % N;
    for (let i = 0; i < N; i++) {
      const th = i / N * TAU, folded = (i + shift) % N, idx = Math.min(63, Math.floor((folded < N / 2 ? folded : N - folded) / (N / 2) * 46));
      let tg = Math.pow(this.spec[idx] / 255, 1.45) * 0.62 * P.gain * amp;
      tg += (0.03 * Math.sin(3 * th + t * 0.7) + 0.02 * Math.sin(5 * th - t * 1.1) + 0.014 * Math.sin(2 * th + t * 0.4)) * amp * (cold ? 0.5 : 1);
      tg += P.breathe * Math.sin(t * (this.state === 'confirm' ? 3 : 0.9)) * amp;
      if (P.swirl) tg += (Math.pow(Math.max(0, Math.cos(th - t * 2.2)), 5) * 0.17 + Math.pow(Math.max(0, Math.cos(th - t * 2.2 + Math.PI)), 5) * 0.09) * amp;
      if (this.state === 'understanding') tg -= 0.1 * Math.max(0, 1 - age * 2.2) * amp;
      if (this.state === 'error') tg += (Math.random() - 0.5) * 0.11 * Math.max(0, 1 - age * 1.6) * amp;
      tg += this.kick * 0.05 * Math.sin(th * 9 + t * 12);
      this.t[i] = tg;
    }
    const sub = dt > 0.034 ? 2 : 1, h = dt / sub;
    for (let s = 0; s < sub; s++) for (let i = 0; i < N; i++) { const a = (this.t[i] - this.r[i]) * P.k - this.v[i] * P.d; this.v[i] += a * h; this.r[i] += this.v[i] * h; }
    const d = 0.1 + 0.14 * (1 - Math.min(1, this.hi * 3)), tmp = this.t; // diffusion : lisse les aiguilles quand les aigus sont faibles
    for (let i = 0; i < N; i++) tmp[i] = this.r[i] * (1 - 2 * d) + (this.r[(i + N - 1) % N] + this.r[(i + 1) % N]) * d;
    this.r.set(tmp); this.rotNow = rot;
    this.layout(dt); this.moveNodes(dt);
  }
  /* ---------- Chorégraphie des gouttelettes (cibles + filaments) ---------- */
  band(i, n) { const a = Math.floor(i / n * 40), b = Math.max(a + 1, Math.floor((i + 1) / n * 40)); let s = 0; for (let k = a; k < b; k++) s += this.spec[k]; return s / ((b - a) * 255); }
  layout() {
    const st = this.state, t = this.time, age = t - this.enter, R = this.reduced, spin = R ? 0 : t, { sx, sy, up, down } = this.spread, E = this.edges; E.length = 0;
    const put = (i, x, y, r, a = 0, net = false) => { this.tx[i] = x; this.ty[i] = !net ? y * TILT : y < 0 ? y * up : y * down; this.tr[i] = r; this.ta[i] = a; }; // orbites : anneau incliné (vu en perspective) ; réseau : adapté au cadre
    const absorb = i => put(i, 0, 0, 0);
    if (st === 'thinking') {
      // réseau neuronal : 5 nœuds internes, 8 externes ; les impulsions vont du cœur vers l'extérieur
      const I = 5, O = 8, live = [...this.tasks.values()], busy = new Map(live.map(x => [x.slot, x]));
      for (let k = 0; k < I; k++) { const a = k / I * TAU - Math.PI / 2 + spin * 0.12; put(k, Math.cos(a) * 1.6 * sx, Math.sin(a) * 1.42 * sy, 0.08, 0, true); E.push([-1, k, 0.05, 0]); }
      for (let k = 0; k < O; k++) {
        const i = I + k, a = (k + 0.5) / O * TAU - Math.PI / 2 + spin * 0.07, task = busy.get(k), on = task ? (task.live ? 1 : Math.max(0, 1 - (t - task.at) * 0.6)) : 0;
        put(i, Math.cos(a) * 2.35 * sx, Math.sin(a) * 1.9 * sy, 0.058 + on * 0.05, on, true);
        const near = Math.round((k + 0.5) / O * I) % I; E.push([near, i, 0.032, on, task && !task.live ? -1 : 1]); E.push([(near + I - 1) % I, i, 0.022, on * 0.5]);
      }
      for (let k = 0; k < I; k++) E.push([k, (k + 1) % I, 0.018, 0]);
      for (let i = I + O; i < NN; i++) absorb(i);
      return;
    }
    if (st === 'understanding') { for (let i = 0; i < NN; i++) { if (age < 0.5) { const a = i / NN * TAU + spin * 0.4; put(i, Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0.05); } else absorb(i); } return; }
    if (st === 'confirm') { // anneau liquide fermé, qui respire
      const n = 14, br = R ? 0 : 0.04 * Math.sin(t * 3);
      for (let i = 0; i < NN; i++) { if (i >= n) { absorb(i); continue; } const a = i / n * TAU + spin * 0.15; put(i, Math.cos(a) * (1.62 + br), Math.sin(a) * (1.62 + br), 0.052); E.push([i, (i + 1) % n, 0.03, 0.4]); }
      return;
    }
    if (st === 'error') { for (let i = 0; i < NN; i++) { const a = hash(i) * TAU, d = 1.7 + hash(i + 9) * 0.6 + Math.min(1, age) * 0.25; i < 10 ? put(i, Math.cos(a) * d, Math.sin(a) * d + Math.min(1, age * 0.6), 0.03) : absorb(i); } return; }
    if (st === 'listening' || st === 'speaking') { // égaliseur : chaque goutte porte une bande de fréquences
      const n = 12, base = st === 'speaking' ? 1.62 : 1.5;
      for (let i = 0; i < NN; i++) {
        if (i >= n) { absorb(i); continue; }
        const b = this.band(i, n), a = i / n * TAU - Math.PI / 2 + spin * (st === 'speaking' ? 0.1 : 0.18), d = base + this.level * 0.22 + b * 0.35;
        put(i, Math.cos(a) * d, Math.sin(a) * d, 0.045 + b * 0.075, b);
        if (st === 'speaking' && b > 0.12) E.push([-1, i, 0.012 + b * 0.05, b]); // la voix tire des filaments hors du cœur
      }
      return;
    }
    // veille : orbite discrète (plus lente et plus petite quand le micro est coupé)
    const n = 8;
    for (let i = 0; i < NN; i++) { if (i >= n) { absorb(i); continue; } const a = i / n * TAU + spin * (this.micOn ? 0.12 : 0.05); put(i, Math.cos(a) * 1.78, Math.sin(a) * 1.78, this.micOn ? 0.05 : 0.04); }
  }
  moveNodes(dt) {
    const k = this.state === 'thinking' ? 38 : 55, damp = 2 * Math.sqrt(k) * 0.82, sub = dt > 0.034 ? 2 : 1, h = dt / sub;
    for (let s = 0; s < sub; s++) for (let i = 0; i < NN; i++) {
      const ax = (this.tx[i] - this.nx[i]) * k - this.nvx[i] * damp, ay = (this.ty[i] - this.ny[i]) * k - this.nvy[i] * damp;
      this.nvx[i] += ax * h; this.nvy[i] += ay * h; this.nx[i] += this.nvx[i] * h; this.ny[i] += this.nvy[i] * h;
    }
    const lr = 1 - Math.pow(0.002, dt), la = 1 - Math.pow(0.02, dt);
    for (let i = 0; i < NN; i++) {
      // une goutte absorbée ne disparaît qu'une fois rentrée dans le cœur ; une goutte qui sort grossit en s'éloignant
      const far = Math.hypot(this.nx[i], this.ny[i]), tr = this.tr[i] ? this.tr[i] * Math.min(1, 0.35 + far * 0.6) : far > 0.9 ? this.nr[i] : 0;
      this.nr[i] += (tr - this.nr[i]) * lr; this.nact[i] += (this.ta[i] - this.nact[i]) * la;
      if (!Number.isFinite(this.nx[i] + this.ny[i] + this.nr[i])) { this.nx[i] = this.ny[i] = this.nvx[i] = this.nvy[i] = this.nr[i] = 0; }
    }
  }
  /** Bornes du réseau (en rayons) pour qu'il reste dans la scène et ne recouvre pas la légende. */
  fit(g) {
    const R = Math.max(1, g.base), mx = Math.max(1.2, (this.w / 2 - 24) / R), upR = Math.max(1, (g.cy - 18) / R), downR = Math.max(1, (this.h - g.cy - (this.compact ? 18 : 12)) / R);
    const sx = Math.min(1.25, mx / 2.5), sy = 1, up = Math.min(1, upR / 2.15), down = Math.min(this.compact ? 1 : 0.5, downR / 2.15);
    this.spread = { sx: Math.max(0.55, sx), sy, up: Math.max(0.45, up), down: Math.max(0.4, down) };
  }
  draw() {
    const g = this.geom(); this.fit(g);
    if (this.onGeom && (Math.abs(g.geo - (this.geo?.r || 0)) > 0.5 || Math.abs(g.cx - (this.geo?.cx || 0)) > 0.5 || Math.abs(g.cy - (this.geo?.cy || 0)) > 0.5)) { this.geo = { cx: g.cx, cy: g.cy, r: g.geo }; this.onGeom(this.geo); }
    const alpha = !this.micOn && this.state === 'idle' && !this.compact ? (this.theme === 'light' ? 0.55 : 0.74) : 1; // micro coupé : matière atténuée (reste distincte de l'écoute)
    if (this.theme === 'jarvis') {
      if (this.gl) { this.holo ||= HoloRenderer.create(this.gl.g, this.c) || false; if (this.holo) { this.holo.render(this, g, alpha); return; } } // si l'hologramme est refusé, retombe sur le rendu métallique
      else { this.drawJarvis2d(g, alpha); return; }
    }
    if (this.theme === 'doom') {
      if (this.gl) { this.magic ||= MagicRenderer.create(this.gl.g, this.c) || false; if (this.magic) { this.magic.render(this, g, alpha); return; } } // si la magie est refusée, retombe sur le rendu métallique
      else { this.drawDoom2d(g, alpha); return; }
    }
    if (this.gl) { this.gl.render(this, g, alpha); return; }
    this.draw2d(g, alpha);
  }
  /** Repli Canvas 2D du thème Doom : sphère de plasma vert, cercles de runes (traits en tirets), tentacules, éclairs entre les nœuds et feux follets (sans WebGL). */
  drawDoom2d({ cx, cy, base }, alpha) {
    const { x, w, h, dpr } = this, t = this.time, st = this.state, mot = this.reduced ? 0 : 1, lvl = Math.min(1, this.level * 1.6);
    const pal = st === 'error' ? PAL_DOOM.error : st === 'confirm' ? PAL_DOOM.confirm : PAL_DOOM.base, rgb = c => c.map(v => Math.round(v * 255)).join(','), [D, B, H] = pal.map(rgb);
    const act = st === 'speaking' || st === 'listening' ? 0.35 + lvl : st === 'thinking' || st === 'understanding' ? 0.6 : this.micOn ? 0.15 : 0.05, spin = this.rot * 4 + t * 0.25 * mot;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); x.globalAlpha = alpha; x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    const halo = x.createRadialGradient(cx, cy, 0, cx, cy, base * 2.1); halo.addColorStop(0, `rgba(${D},${0.55 + 0.2 * act})`); halo.addColorStop(0.5, `rgba(${B},.06)`); halo.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = halo; x.fillRect(0, 0, w, h);
    // cercles de runes : anneaux en tirets (la « hampe » des runes) qui tournent en sens inverse, et hexagramme
    for (const [r, wd, dir] of [[1.28, 0.15, 1], [1.62, 0.11, -1]]) { x.strokeStyle = `rgba(${B},${0.4 + 0.3 * act})`; x.lineWidth = Math.max(1, base * wd * 0.7); x.setLineDash([base * wd * 0.35, base * wd * 0.75]); x.lineDashOffset = -spin * base * 0.5 * dir; x.beginPath(); x.arc(cx, cy, base * r, 0, TAU); x.stroke(); }
    x.setLineDash([]); x.lineWidth = 1.2; x.strokeStyle = `rgba(${B},${0.3 + 0.3 * act})`; x.beginPath(); x.arc(cx, cy, base * 1.96, 0, TAU); x.stroke(); x.beginPath(); x.arc(cx, cy, base * 1.02, 0, TAU); x.stroke();
    for (let k = 0; k < 2; k++) { x.beginPath(); for (let i = 0; i <= 3; i++) { const a = spin * 0.12 + k * Math.PI / 3 + i * TAU / 3; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * base * 1.02, cy + Math.sin(a) * base * 1.02); } x.stroke(); }
    // tentacules d'énergie
    for (let i = 0; i < 7; i++) {
      const a0 = i / 7 * TAU + Math.sin(t * 0.3 + i * 2.1) * 0.35 * mot + spin * 0.18, len = base * (0.9 + act * 1.5 + Math.max(0, this.r[Math.floor(i / 7 * N)]) * 1.4);
      x.strokeStyle = `rgba(${B},${0.25 + act * 0.5})`; x.lineWidth = Math.max(1.2, base * 0.045); x.beginPath(); x.moveTo(cx + Math.cos(a0) * base * 0.72, cy + Math.sin(a0) * base * 0.72);
      for (let s = 1; s <= 12; s++) { const l = base * 0.72 + len * s / 12, a = a0 + Math.sin(s * 0.55 - t * 1.9 * mot + i * 1.7) * 0.2 * s / 12; x.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); }
      x.stroke();
    }
    // sphère de plasma : bords animés par le spectre
    const R0 = base * 0.72 * (1 + lvl * 0.14), pts = 48; x.beginPath();
    for (let i = 0; i <= pts; i++) { const a = i / pts * TAU, rr = R0 * (1 + 0.09 * Math.sin(a * 5 + t * 1.6 * mot) + Math.max(0, this.r[Math.floor(i / pts * N) % N]) * 0.9 * (0.45 + act)); x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    x.closePath(); const g = x.createRadialGradient(cx, cy, 0, cx, cy, R0 * 1.4); g.addColorStop(0, `rgba(${H},1)`); g.addColorStop(0.4, `rgba(${B},.85)`); g.addColorStop(1, `rgba(${D},.15)`); x.fillStyle = g; x.fill();
    // éclairs entre les nœuds et feux follets
    const P = i => [cx + this.nx[i] * base, cy + this.ny[i] * base]; x.lineWidth = 1.3;
    for (const [a, b, wd, ac = 0] of this.edges) { if ((a >= 0 && this.nr[a] * base < 0.5) || this.nr[b] * base < 0.5) continue; const A = a < 0 ? [cx, cy] : P(a), B2 = P(b), seed = (a + 2) * 0.37 + b * 0.61; x.strokeStyle = `rgba(${B},${0.45 + ac * 0.45})`; x.beginPath(); x.moveTo(A[0], A[1]); for (let s = 1; s < 7; s++) { const f = s / 7, j = (hash(seed * 31 + s + Math.floor(t * 8)) - 0.5) * (6 + ac * 10) * Math.sin(Math.PI * f); x.lineTo(A[0] + (B2[0] - A[0]) * f - (B2[1] - A[1]) * j / (Math.hypot(B2[0] - A[0], B2[1] - A[1]) || 1), A[1] + (B2[1] - A[1]) * f + (B2[0] - A[0]) * j / (Math.hypot(B2[0] - A[0], B2[1] - A[1]) || 1)); } x.lineTo(B2[0], B2[1]); x.stroke(); }
    for (let i = 0; i < NN; i++) { const r = this.nr[i] * base; if (r < 0.5) continue; const [px, py] = P(i); x.fillStyle = `rgba(${this.nact[i] > 0.3 ? H : B},.9)`; x.beginPath(); x.arc(px, py, r + 1.5, 0, TAU); x.fill(); }
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  }
  /** Repli Canvas 2D du thème JARVIS : lueur, anneaux en arcs, particules de la sphère, filaments et nœuds (sans WebGL). */
  drawJarvis2d({ cx, cy, base }, alpha) {
    const { x, w, h, dpr } = this, t = this.time, st = this.state, mot = this.reduced ? 0 : 1, lvl = Math.min(1, this.level * 1.6), err = st === 'error', warm = st === 'confirm';
    const O = err ? '255,80,60' : warm ? '255,190,60' : '255,143,41', C = err ? '255,110,80' : warm ? '255,225,130' : '77,209,255', act = st === 'speaking' || st === 'listening' ? 0.4 + lvl : st === 'thinking' ? 0.6 : 0.15;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); x.globalAlpha = alpha; x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, base * 1.9); g.addColorStop(0, `rgba(${O},${0.3 + 0.15 * act})`); g.addColorStop(0.5, `rgba(${C},.07)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const R = [0.46, 0.62, 0.78, 0.92, 1.08, 1.24], rot = this.rot * 4 + t * 0.2 * mot; x.lineWidth = 1.4;
    R.forEach((r, i) => { x.strokeStyle = `rgba(${i % 2 ? C : O},${0.55 + 0.3 * act})`; x.setLineDash([base * r * 0.9, base * r * 0.5]); x.lineDashOffset = -rot * base * r * (i % 2 ? -1 : 1); x.beginPath(); x.arc(cx, cy, base * r * (1 + lvl * 0.04 * i), 0, TAU); x.stroke(); }); x.setLineDash([]);
    const n = this.low ? 260 : 520, sp = t * (0.25 + act * 0.6) * mot;
    for (let i = 0; i < n; i++) { const a = (Math.sin(i * 12.9898) * 43758.5453) % 1, b = (Math.sin(i * 78.233) * 12345.6789) % 1, z = 1 - 2 * Math.abs(a), th = TAU * Math.abs(b) + sp, sr = Math.sqrt(1 - z * z), px = sr * Math.cos(th), pz = sr * Math.sin(th), d = this.r[Math.floor((Math.atan2(z, px) / TAU + 1) % 1 * N) % N] || 0, rr = base * 0.97 * (1 + d * 0.5 * Math.abs(px)), dep = 0.35 + 0.65 * (pz + 1) / 2;
      x.fillStyle = `rgba(${i % 11 === 0 ? C : O},${dep * 0.85})`; x.fillRect(cx + px * rr, cy + z * rr, 1.6 + dep, 1.6 + dep); }
    const P = i => [cx + this.nx[i] * base, cy + this.ny[i] * base]; x.lineWidth = 1.2;
    for (const [a, b, wd, ac = 0] of this.edges) { if ((a >= 0 && this.nr[a] * base < 0.5) || this.nr[b] * base < 0.5) continue; const A = a < 0 ? [cx, cy] : P(a), B = P(b); x.strokeStyle = `rgba(${ac > 0.3 ? O : C},${0.45 + ac * 0.4})`; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); }
    for (let i = 0; i < NN; i++) { const r = this.nr[i] * base; if (r < 0.5) continue; const [px, py] = P(i); x.fillStyle = `rgba(${this.nact[i] > 0.3 ? O : C},.9)`; x.beginPath(); x.arc(px, py, r + 1.5, 0, TAU); x.fill(); }
    x.fillStyle = 'rgba(255,240,215,.95)'; x.beginPath(); x.arc(cx, cy, base * 0.07 * (1 + lvl * 0.6), 0, TAU); x.fill(); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  }
  /** Repli Canvas 2D : même chorégraphie, rendu simplifié (dégradé argenté, filaments en traits). */
  draw2d({ cx, cy, base }, alpha) {
    const { x, w, h, dpr } = this;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
    const pts = new Array(N);
    for (let i = 0; i < N; i++) { const a = i / N * TAU + this.rotNow, rr = base * (1 + this.r[i]); pts[i] = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; }
    const path = new Path2D(), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m0 = mid(pts[N - 1], pts[0]);
    path.moveTo(m0[0], m0[1]);
    for (let i = 0; i < N; i++) { const p = pts[i], m = mid(p, pts[(i + 1) % N]); path.quadraticCurveTo(p[0], p[1], m[0], m[1]); }
    path.closePath();
    const tint = TINT[this.state] || (this.micOn && this.state === 'idle' ? TINT.listening : null), light = this.theme === 'light', rgb = tint ? tint.map(v => Math.round(v * (light ? 170 : 255))).join(',') : light ? '70,80,88' : '235,240,243';
    const P = i => [cx + this.nx[i] * base, cy + this.ny[i] * base];
    x.globalAlpha = alpha; x.lineCap = 'round';
    for (const [a, b, wd, act] of this.edges) { const A = a < 0 ? [cx, cy] : P(a), B = P(b); x.strokeStyle = `rgba(${rgb},${0.35 + act * 0.5})`; x.lineWidth = Math.max(1, wd * base); x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); }
    if (!this.low) for (const [s, a] of [[1.16, 0.035], [1.08, 0.06]]) { x.save(); x.translate(cx, cy); x.scale(s, s); x.translate(-cx, -cy); x.globalAlpha = a * alpha; x.fillStyle = light ? '#5b666f' : '#fff'; x.fill(path); x.restore(); }
    const g = x.createRadialGradient(cx - base * 0.25, cy - base * 0.32, base * 0.05, cx, cy, base * 1.45);
    if (light) { g.addColorStop(0, '#f7f9fa'); g.addColorStop(0.5, '#b7c0c6'); g.addColorStop(1, '#4b545c'); } else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#e9eef1'); g.addColorStop(1, '#8f99a1'); }
    x.globalAlpha = alpha; x.fillStyle = g; x.fill(path);
    for (let i = 0; i < NN; i++) { const r = this.nr[i] * base; if (r < 0.6) continue; const [px, py] = P(i); x.fillStyle = this.nact[i] > 0.3 ? `rgb(${rgb})` : light ? '#6b757e' : '#dfe5e8'; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); }
    if (this.state === 'error') { x.strokeStyle = 'rgba(242,118,109,.7)'; x.lineWidth = 2; x.stroke(path); }
    x.globalAlpha = 1;
  }
  loop(now) {
    if (!this.running) return;
    // L'horodatage de la première image peut précéder performance.now() pris au démarrage : un dt négatif ferait diverger les ressorts (NaN).
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000) || 0.016); this.last = Math.max(now, this.last); this.time += dt;
    this.step(dt); if (!Number.isFinite(this.r[0])) { this.r.fill(0); this.v.fill(0); } this.draw();
    this.acc += dt; this.frames++;
    if (this.frames === 90) { if (this.acc / 90 > 0.026 && !this.low) { this.low = true; this.resize(); this.onLow?.(); } this.frames = 0; this.acc = 0; }
    this.raf = requestAnimationFrame(this.loop);
  }
}
export { TINT };
