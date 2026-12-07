/* G.E.N.I.S — Atelier 2D : tracé de fonctions et de séries de données sur canvas (aucune dépendance).
   Panoramique (glisser), zoom (molette, pincement tactile, gestes SENSE), réticule avec lecture des valeurs, export PNG. Les données viennent de model-spec.validatePlot. */
import { h, icon, clamp, toast } from './util.js';
import { validatePlot, compileExpr } from './model-spec.js';
const DOOM = ['#e8d9a0', '#52f08c', '#d9a441', '#8fc7a3', '#e0533f', '#b9a0d6'], DARK = DOOM, LIGHT = ['#15191d', '#2b6fa8', '#9a5b00', '#1c7a45', '#c03a32', '#6a4fb3'];
const themeNow = () => globalThis.document?.documentElement?.dataset?.theme, isLight = () => themeNow() === 'light', isJarvis = () => themeNow() === 'jarvis', isDoom = () => themeNow() === 'doom', JARVIS = ['#5fd8ff', '#ff9f43', '#eaf7ff', '#55e6b0', '#ff6b5e', '#b9a5ff'];
/** Couleurs des courbes et encre des axes selon le thème (Doom par défaut : or patiné, vert Fatalis). */
const COLORS = new Proxy([], { get: (_, k) => (isJarvis() ? JARVIS : isLight() ? LIGHT : isDoom() ? DOOM : DARK)[k] });
const ink = a => `rgba(${isLight() ? '22,28,36' : isJarvis() ? '150,215,255' : isDoom() ? '178,208,188' : '223,229,232'},${a})`;
const nice = span => { const p = Math.pow(10, Math.floor(Math.log10(span))), m = span / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p; };
const fmtN = (v, step = 0) => { if (step && Math.abs(v) < step * 1e-6) v = 0; return (Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(1) : +v.toFixed(4)).toString().replace('.', ','); };

export function mountPlot(body, props = {}, api = {}) {
  const spec = validatePlot(props); let fns = spec.functions.map(e => compileExpr(e, ['x']));
  const cv = h('canvas', { class: 'plot-cv', role: 'img', 'aria-label': spec.title }), read = h('p', { class: 'm3d-info', role: 'status' }), legend = h('div', { class: 'plot-legend' });
  const curveList = h('div', { class: 'plot-expression-list' });
  const curveEditor = h('section', { class: 'plot-editor', 'aria-label': 'Édition des fonctions' }, h('div', { class: 'plot-editor-head' }, h('span', {}, 'FONCTIONS'), h('span', { class: 'plot-editor-hint' }, 'Modifiez et comparez les courbes')), curveList,
    h('button', { type: 'button', class: 'plot-add', onclick: addCurve, disabled: spec.functions.length >= 6 }, icon('plus'), ' Ajouter une courbe'));
  const tools = h('div', { class: 'm3d-tools' }, h('button', { type: 'button', class: 'm3d-btn', title: 'Recentrer', 'aria-label': 'Recentrer', onclick: () => { fit(); draw(); } }, icon('search')), h('button', { type: 'button', class: 'm3d-btn', title: 'Capture PNG', 'aria-label': 'Capture PNG', onclick: () => capture() }, icon('download')));
  body.classList.add('plot'); if (spec.kind === 'line') body.append(curveEditor); body.append(h('div', { class: 'm3d-stage' }, cv), legend, tools, read);
  const x = cv.getContext('2d'), v = { x0: spec.xMin, x1: spec.xMax, y0: -1, y1: 1 }; let W = 300, H = 200, dpr = 1, cross = null;
  function renderLegend() {
    legend.replaceChildren();
    [...spec.functions.map((f, i) => `y${i + 1} = ${f}`), ...spec.series.map(s => s.name)].forEach((n, i) => legend.append(h('span', {}, h('i', { style: { background: COLORS[i % COLORS.length] } }), n)));
  }
  function applyExpressions(expressions) {
    const next = validatePlot({ title: spec.title, functions: expressions, series: spec.series, x_min: spec.xMin, x_max: spec.xMax, kind: spec.kind, x_label: spec.xLabel, y_label: spec.yLabel });
    spec.functions = next.functions; fns = spec.functions.map(e => compileExpr(e, ['x']));
    renderCurveEditor(); renderLegend(); fit(); draw(); if (cross) readout(cross.px);
    api.setMeta?.(spec.functions.length ? `${spec.functions.length} fonction(s)` : `${spec.series.length} série(s)`);
  }
  function applyCurve(index, input, error) {
    const expression = input.value.trim();
    if (!expression) { error.textContent = 'Saisissez une expression, par exemple cos(x).'; error.hidden = false; input.setAttribute('aria-invalid', 'true'); return; }
    try {
      const next = [...spec.functions]; next[index] = expression; applyExpressions(next);
      toast(`Courbe y${index + 1} actualisée.`, 'info');
    } catch (e) {
      error.textContent = e.message || 'Expression invalide.'; error.hidden = false; input.setAttribute('aria-invalid', 'true');
    }
  }
  function removeCurve(index) {
    if (spec.functions.length <= 1 && !spec.series.length) return toast('Conservez au moins une fonction dans le graphique.', 'info');
    const next = spec.functions.filter((_, i) => i !== index); applyExpressions(next);
  }
  function addCurve() {
    if (spec.functions.length >= 6) return toast('Six courbes maximum par graphique.', 'info');
    const next = [...spec.functions, 'cos(x)']; applyExpressions(next);
    toast('Courbe ajoutée : vous pouvez modifier son expression.', 'info');
  }
  function renderCurveEditor() {
    if (spec.kind !== 'line') return;
    curveList.replaceChildren();
    spec.functions.forEach((expression, index) => {
      const input = h('input', { class: 'plot-expression-input', type: 'text', value: expression, maxlength: '200', spellcheck: false, 'aria-label': `Expression de la courbe y${index + 1}`, placeholder: 'Ex. sin(x) + x/2',
        onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); applyCurve(index, input, error); } } });
      const error = h('span', { class: 'plot-expression-error', hidden: true, role: 'status' });
      const row = h('div', { class: 'plot-expression-row' },
        h('label', { class: 'plot-expression-name' }, `y${index + 1}`), input,
        h('button', { type: 'button', class: 'plot-expression-apply', title: 'Appliquer cette expression', onclick: () => applyCurve(index, input, error) }, 'Appliquer'),
        h('button', { type: 'button', class: 'plot-expression-remove', title: 'Retirer cette courbe', 'aria-label': `Retirer la courbe y${index + 1}`, disabled: spec.functions.length <= 1 && !spec.series.length, onclick: () => removeCurve(index) }, icon('x')),
        error);
      curveList.append(row);
    });
    const add = curveEditor.querySelector('.plot-add'); if (add) add.disabled = spec.functions.length >= 6;
  }
  function fit() {
    v.x0 = spec.xMin; v.x1 = spec.xMax; let lo = Infinity, hi = -Infinity;
    for (const f of fns) for (let i = 0; i <= 300; i++) { const y = f(v.x0 + (v.x1 - v.x0) * i / 300); if (Number.isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }
    for (const s of spec.series) for (const p of s.points) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    if (!Number.isFinite(lo)) { lo = -1; hi = 1; } if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.12; v.y0 = lo - pad; v.y1 = hi + pad; if (spec.kind === 'bar') v.y0 = Math.min(0, v.y0);
  }
  const X = t => (t - v.x0) / (v.x1 - v.x0) * W, Y = t => H - (t - v.y0) / (v.y1 - v.y0) * H, IX = px => v.x0 + px / W * (v.x1 - v.x0), IY = py => v.y0 + (H - py) / H * (v.y1 - v.y0);
  function draw() {
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); x.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const gx = nice((v.x1 - v.x0) / Math.max(3, Math.min(8, W / 110))), gy = nice((v.y1 - v.y0) / Math.max(3, Math.min(6, H / 70)));
    x.strokeStyle = ink(isLight() ? 0.08 : 0.07); x.lineWidth = 1; x.fillStyle = ink(isLight() ? 0.62 : 0.7);
    for (let k = Math.ceil(v.x0 / gx); k * gx <= v.x1; k++) { const t = k * gx, px = Math.round(X(t)) + 0.5; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, H); x.stroke(); x.fillText(fmtN(t, gx), px + 3, H - 4); }
    for (let k = Math.ceil(v.y0 / gy); k * gy <= v.y1; k++) { const t = k * gy, py = Math.round(Y(t)) + 0.5; x.beginPath(); x.moveTo(0, py); x.lineTo(W, py); x.stroke(); x.fillText(fmtN(t, gy), 4, py - 3); }
    x.strokeStyle = ink(0.35); if (v.y0 < 0 && v.y1 > 0) { x.beginPath(); x.moveTo(0, Y(0)); x.lineTo(W, Y(0)); x.stroke(); } if (v.x0 < 0 && v.x1 > 0) { x.beginPath(); x.moveTo(X(0), 0); x.lineTo(X(0), H); x.stroke(); }
    fns.forEach((f, i) => {
      x.strokeStyle = COLORS[i % COLORS.length]; x.lineWidth = 2; x.shadowColor = x.strokeStyle; x.shadowBlur = isLight() ? 0 : 6; x.beginPath(); let pen = false, last = null;
      for (let px = 0; px <= W; px += 1) { const y = f(IX(px)); if (!Number.isFinite(y) || (last != null && Math.abs(y - last) > (v.y1 - v.y0) * 4)) { pen = false; last = null; continue; } const py = Y(y); if (pen) x.lineTo(px, py); else { x.moveTo(px, py); pen = true; } last = y; }
      x.stroke(); x.shadowBlur = 0;
    });
    spec.series.forEach((s, k) => {
      const c = COLORS[(fns.length + k) % COLORS.length]; x.strokeStyle = x.fillStyle = c; x.lineWidth = 2;
      if (spec.kind === 'bar') { const bw = Math.max(2, W / Math.max(8, s.points.length * spec.series.length * 1.6)); s.points.forEach(p => x.fillRect(X(p[0]) - bw / 2 + k * bw, Math.min(Y(0), Y(p[1])), bw * 0.9, Math.abs(Y(p[1]) - Y(0)))); }
      else if (spec.kind === 'scatter') s.points.forEach(p => { x.beginPath(); x.arc(X(p[0]), Y(p[1]), 2.6, 0, Math.PI * 2); x.fill(); });
      else { x.beginPath(); s.points.slice().sort((a, b) => a[0] - b[0]).forEach((p, i) => (i ? x.lineTo(X(p[0]), Y(p[1])) : x.moveTo(X(p[0]), Y(p[1])))); x.stroke(); }
    });
    if (cross) { x.strokeStyle = ink(0.5); x.setLineDash([4, 4]); x.beginPath(); x.moveTo(cross.px, 0); x.lineTo(cross.px, H); x.stroke(); x.setLineDash([]); fns.forEach((f, i) => { const y = f(IX(cross.px)); if (Number.isFinite(y)) { x.fillStyle = COLORS[i % COLORS.length]; x.beginPath(); x.arc(cross.px, Y(y), 4, 0, Math.PI * 2); x.fill(); } }); }
  }
  function readout(px) { const xv = IX(px); read.textContent = `x = ${fmtN(xv)}` + fns.map((f, i) => ` · y${fns.length > 1 ? i + 1 : ''} = ${Number.isFinite(f(xv)) ? fmtN(f(xv)) : 'indéfini'}`).join(''); }
  function resize() { const r = cv.parentElement.getBoundingClientRect(); W = Math.max(120, r.width); H = Math.max(100, r.height); dpr = Math.min(globalThis.devicePixelRatio || 1, 2); cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; draw(); }
  function zoomAt(f, px = W / 2, py = H / 2) { const cx = IX(px), cy = IY(py), k = 1 / clamp(f, 0.2, 5); v.x0 = cx + (v.x0 - cx) * k; v.x1 = cx + (v.x1 - cx) * k; v.y0 = cy + (v.y0 - cy) * k; v.y1 = cy + (v.y1 - cy) * k; draw(); }
  function pan(dx, dy) { const sx = (v.x1 - v.x0) / W * dx, sy = (v.y1 - v.y0) / H * dy; v.x0 -= sx; v.x1 -= sx; v.y0 += sy; v.y1 += sy; draw(); }
  function capture() { cv.toBlob(b => { if (!b) return toast('Capture impossible.', 'warn'); const u = URL.createObjectURL(b), a = Object.assign(document.createElement('a'), { href: u, download: `genis-graphique-${Date.now()}.png` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, 'image/png'); }
  const pts = new Map(); let pinch0 = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); } });
  cv.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); cross = { px: e.offsetX }; readout(e.offsetX);
    if (p) { if (pts.size === 2) { pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) zoomAt(d / pinch0, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch0 = d; } else { pan(e.offsetX - p.x, e.offsetY - p.y); pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); } } else draw();
  });
  const up = e => { pts.delete(e.pointerId); pinch0 = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { cross = null; draw(); });
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); }, { passive: false });
  const ro = globalThis.ResizeObserver ? new ResizeObserver(resize) : null; ro?.observe(cv.parentElement);
  renderCurveEditor(); renderLegend(); fit(); requestAnimationFrame(resize); api.setMeta?.(spec.kind === 'bar' ? 'histogramme' : spec.functions.length ? `${spec.functions.length} fonction(s)` : `${spec.series.length} série(s)`);
  read.textContent = 'Glissez pour déplacer, molette ou pincement pour zoomer.';
  const local = (cx, cy) => { const r = cv.getBoundingClientRect(); return { px: cx - r.left, py: cy - r.top }; };
  return {
    resize, destroy() { ro?.disconnect(); },
    serialize: () => ({ ...props, title: spec.title, functions: [...spec.functions], x_min: spec.xMin, x_max: spec.xMax, kind: spec.kind, x_label: spec.xLabel, y_label: spec.yLabel }),
    sense: { drag(dx, dy) { pan(dx, dy); }, zoom(f, cx, cy) { const p = local(cx, cy); zoomAt(f, p.px, p.py); }, click(cx, cy) { const p = local(cx, cy); cross = { px: p.px }; readout(p.px); draw(); } },
    info: () => ({ title: spec.title, functions: [...spec.functions], series: spec.series.length, x: [v.x0, v.x1], y: [v.y0, v.y1] })
  };
}
