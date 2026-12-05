/* G.E.N.I.S — fenêtres holographiques : gestionnaire de fenêtres flottantes (ouvrir, déplacer, redimensionner, réduire, agrandir, organiser, jeter).
   Les fenêtres affichent des contenus LOCAUX (modèles 3D, graphiques, notes, diagnostic, cartes de résultat) : elles n'exécutent aucune action extérieure.
   Souris, clavier (barre de titre : flèches = déplacer, Maj+flèches = redimensionner, Suppr = fermer), tactile et gestes SENSE (API sense*). */
import { bus, h, icon, uid, clamp } from './util.js';
import { store } from './storage.js';

const kinds = new Map(), wins = new Map();
let layer = null, tray = null, trash = null, z = 10, saveTimer = 0, cascade = 0, restoring = false;
export const MAX_WINDOWS = 12;
/** Déclare un type de fenêtre. def = { title, icon, w, h, singleton?, load?: () => Promise<def>, mount(body, props, api) → { destroy?, sense?, serialize?, title? } } */
export function registerKind(kind, def) { kinds.set(kind, def); }
export const hasKind = k => kinds.has(k);
export const available = () => !!layer;
export const listWindows = () => [...wins.values()].map(w => ({ id: w.id, kind: w.kind, title: w.title, minimized: w.min, maximized: w.max, focused: w.el.classList.contains('focused') }));
export const getWindow = id => wins.get(id) || null;
const compact = () => !!layer && layer.clientWidth < 700 && !globalThis.matchMedia?.('(max-width: 899px) and (orientation: landscape)').matches;

export function initWindows(el) {
  layer = el; if (!layer) return;
  tray = h('nav', { class: 'wtray', 'aria-label': 'Fenêtres ouvertes' }); trash = h('div', { class: 'wtrash', 'aria-hidden': 'true' }, icon('trash'), h('span', {}, 'Jeter'));
  layer.append(tray, trash);
  globalThis.ResizeObserver && new ResizeObserver(() => { layer.dataset.compact = compact() ? '1' : ''; for (const w of wins.values()) keepInside(w); }).observe(layer);
  layer.dataset.compact = compact() ? '1' : '';
}
function bounds() { const r = layer.getBoundingClientRect(); return { w: r.width || 1200, h: r.height || 700, left: r.left, top: r.top }; }
function place(w) { const s = w.el.style; s.left = w.x + 'px'; s.top = w.y + 'px'; s.width = w.w + 'px'; s.height = w.h + 'px'; }
function playOrbEntry(w) {
  clearTimeout(w.orbTimer); w.el.classList.remove('hwin-enter-orb'); void w.el.offsetWidth;
  w.el.classList.add('hwin-enter-orb');
  w.orbTimer = setTimeout(() => w.el?.classList.remove('hwin-enter-orb'), 820);
}
function keepInside(w) {
  const b = bounds(), small = compact();
  const minW = small ? Math.min(180, Math.max(140, b.w - 12)) : 240;
  const minH = small ? Math.min(140, Math.max(110, b.h - 54)) : 160;
  const maxW = Math.max(minW, small ? b.w - 12 : b.w - 8);
  const maxH = Math.max(minH, small ? b.h - 54 : b.h - 8);
  w.w = clamp(w.w, minW, maxW);
  w.h = clamp(w.h, minH, maxH);
  if (small) { w.x = 6; w.y = 6; }
  else { w.x = clamp(w.x, -w.w + 90, b.w - 90); w.y = clamp(w.y, 0, b.h - 44); }
  if (!w.max) place(w);
}
function renderTray() {
  if (!tray) return; tray.replaceChildren(...[...wins.values()].map(w => h('button', { type: 'button', class: 'wchip', dataset: { min: w.min ? '1' : '', focused: w.el.classList.contains('focused') ? '1' : '' }, title: w.title, 'aria-label': `${w.title}${w.min ? ' (réduite)' : ''}`, onclick: () => (w.min || !w.el.classList.contains('focused') ? focusWindow(w.id) : minimizeWindow(w.id)) }, icon(w.icon || 'tiles'), h('span', {}, w.title))));
  tray.hidden = !wins.size; layer.dataset.count = String(wins.size); bus.emit('windows', listWindows());
}
function persist() {
  if (restoring) return; clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const list = [];
    for (const w of wins.values()) { let props = null; try { props = w.inst?.serialize ? w.inst.serialize() : kinds.get(w.kind)?.persist ? w.props : null; } catch {} if (props == null) continue; const json = JSON.stringify(props); if (json.length < 200000) list.push({ kind: w.kind, title: w.title, props, x: w.x, y: w.y, w: w.w, h: w.h, min: w.min }); }
    store.set('windows', list);
  }, 400);
}
/** Ouvre une fenêtre et renvoie { id, … }. Lève une Error lisible si l'affichage est indisponible. */
export async function openWindow({ kind, title, icon: ic, props = {}, id, x, y, w, h: hh, min = false, max = false, focus = true } = {}) {
  if (!layer) throw Object.assign(new Error('Affichage des fenêtres indisponible ici.'), { code: 'UNSUPPORTED' });
  let def = kinds.get(kind); if (!def) throw new Error(`Type de fenêtre inconnu : ${kind}.`);
  if (def.load) { def = { ...def, ...(await def.load()) }; }
  if (def.singleton) { const ex = [...wins.values()].find(x => x.kind === kind); if (ex) { if (ex.inst?.update) ex.inst.update(props); if (max) setWindowMaximized(ex.id, true); else focusWindow(ex.id); return ex; } }
  if (wins.size >= MAX_WINDOWS) { const victim = [...wins.values()].find(x => x.min) || [...wins.values()][0]; closeWindow(victim.id, { silent: true }); }
  const b = bounds(), small = compact(), win = { id: id || uid('win'), kind, title: String(title || def.title || 'Fenêtre').slice(0, 80), icon: ic || def.icon || 'tiles', props, min: false, max: !!max, w: w || (small ? b.w - 12 : Math.min(def.w || 520, b.w - 24)), h: hh || (small ? b.h - 54 : Math.min(def.h || 400, b.h - 24)) };
  const side = b.w > 1100 ? b.w * 0.56 : (b.w - win.w) / 2; cascade = (cascade + 1) % 6;
  win.x = small ? 6 : (x ?? clamp(side + cascade * 26 - 60, 8, b.w - win.w - 8)); win.y = small ? 6 : (y ?? clamp(40 + cascade * 26, 8, b.h - win.h - 8));
  const body = h('div', { class: 'hwin-body' }), titleEl = h('h3', {}, win.title), meta = h('span', { class: 'hwin-meta' });
  const bar = h('header', { class: 'hwin-bar', tabindex: '0', title: 'Glisser pour déplacer · flèches : déplacer · Maj+flèches : redimensionner · Suppr : fermer' }, h('span', { class: 'hwin-ic' }, icon(win.icon)), titleEl, meta,
    h('button', { type: 'button', class: 'hwin-btn', 'aria-label': 'Réduire', title: 'Réduire', onclick: () => minimizeWindow(win.id) }, h('i', { class: 'g-min' })),
    h('button', { type: 'button', class: 'hwin-btn', 'aria-label': 'Agrandir', title: 'Agrandir / restaurer', onclick: () => toggleMax(win.id) }, h('i', { class: 'g-max' })),
    h('button', { type: 'button', class: 'hwin-btn close', 'aria-label': 'Fermer', title: 'Fermer', onclick: () => requestClose(win.id) }, icon('x')));
  const grip = h('div', { class: 'hwin-resize', role: 'separator', tabindex: '0', 'aria-label': 'Redimensionner la fenêtre', title: 'Glisser pour redimensionner · flèches pour ajuster au clavier' });
  win.el = h('section', { class: win.max ? 'hwin max' : 'hwin hwin-in', role: 'dialog', 'aria-modal': 'false', 'aria-label': win.title, dataset: { kind, id: win.id } }, h('i', { class: 'hwin-corner tl' }), h('i', { class: 'hwin-corner br' }), bar, body, grip);
  win.titleEl = titleEl; win.meta = meta; win.body = body; wins.set(win.id, win);
  layer.append(win.el); place(win); keepInside(win);
  wireDrag(win, bar, grip);
  win.el.addEventListener('pointerdown', () => focusWindow(win.id), { capture: true });
  const api = { id: win.id, setTitle: t => { win.title = String(t).slice(0, 80); titleEl.textContent = win.title; win.el.setAttribute('aria-label', win.title); renderTray(); persist(); }, setMeta: t => { meta.textContent = t || ''; }, close: () => closeWindow(win.id), persist, get el() { return win.el; } };
  try { win.inst = (await def.mount(body, props, api)) || {}; }
  catch (e) { body.replaceChildren(h('p', { class: 'hwin-err' }, icon('alert'), e?.message || 'Contenu indisponible.')); win.inst = {}; win.error = e?.message || 'Contenu indisponible.'; }
  if (win.max) playOrbEntry(win); else setTimeout(() => win.el.classList.remove('hwin-in'), 420);
  if (min) minimizeWindow(win.id); else if (focus) focusWindow(win.id);
  renderTray(); persist(); return win;
}
export function focusWindow(id) {
  const w = wins.get(id); if (!w) return;
  if (w.min) { w.min = false; w.el.hidden = false; w.inst?.resume?.(); }
  for (const x of wins.values()) { x.el.classList.toggle('focused', x === w); if (compact() && x !== w && !x.min) x.el.dataset.behind = '1'; else delete x.el.dataset.behind; }
  if (z > 9000) { z = 10; [...wins.values()].sort((a, b) => (+a.el.style.zIndex || 0) - (+b.el.style.zIndex || 0)).forEach(x => { x.el.style.zIndex = String(++z); }); }
  w.el.style.zIndex = String(++z); renderTray();
}
export function minimizeWindow(id) { const w = wins.get(id); if (!w) return; clearTimeout(w.orbTimer); w.el.classList.remove('hwin-enter-orb'); w.min = true; w.el.hidden = true; w.el.classList.remove('focused'); w.inst?.pause?.(); const next = [...wins.values()].reverse().find(x => !x.min); if (next) focusWindow(next.id); renderTray(); persist(); }
export function setWindowMaximized(id, maximized = true) {
  const w = wins.get(id); if (!w) return false;
  const next = !!maximized;
  if (next === w.max) { focusWindow(id); return true; }
  w.max = next;
  if (next) { w.el.classList.add('max'); playOrbEntry(w); }
  else { clearTimeout(w.orbTimer); w.el.classList.remove('max', 'hwin-enter-orb'); place(w); }
  w.inst?.resize?.(); focusWindow(id); persist(); return true;
}
export function toggleMax(id) { const w = wins.get(id); return w ? setWindowMaximized(id, !w.max) : false; }
export function closeWindow(id, { silent = false } = {}) {
  const w = wins.get(id); if (!w) return false; wins.delete(id);
  try { w.inst?.destroy?.(); } catch (e) { console.error('[G.E.N.I.S] fenêtre', e); }
  clearTimeout(w.orbTimer);
  if (silent || w.el.hidden) w.el.remove(); else { w.el.classList.add('hwin-out'); setTimeout(() => w.el.remove(), 180); }
  const next = [...wins.values()].reverse().find(x => !x.min); if (next) focusWindow(next.id);
  renderTray(); persist(); return true;
}
export function closeAll({ keepUnsaved = false } = {}) { let kept = 0; for (const [id, w] of [...wins]) { if (keepUnsaved && w.inst?.unsaved?.()) { kept++; continue; } closeWindow(id, { silent: true }); } return kept; }
/** Fermeture demandée par l'utilisateur (bouton, corbeille, touche Suppr) : le contenu peut demander confirmation (note non vide). */
export async function requestClose(id) { const w = wins.get(id); if (!w) return false; try { if (w.inst?.beforeClose && !(await w.inst.beforeClose())) return false; } catch {} return closeWindow(id); }
/** Organisation : « tile » (mosaïque), « cascade », « stack » (empile en colonne à droite). */
export function arrange(mode = 'tile') {
  const list = [...wins.values()].filter(w => !w.min); if (!list.length) return 0;
  const b = bounds(), g = 10;
  list.forEach((w, i) => {
    w.max = false; clearTimeout(w.orbTimer); w.el.classList.remove('max', 'hwin-enter-orb');
    if (mode === 'cascade') { w.w = Math.min(560, b.w - 40); w.h = Math.min(420, b.h - 40); w.x = 20 + i * 30; w.y = 14 + i * 30; }
    else if (mode === 'stack') { const hh = (b.h - g * (list.length + 1)) / list.length; w.w = Math.min(460, b.w - 2 * g); w.h = Math.max(160, hh); w.x = b.w - w.w - g; w.y = g + i * (w.h + g); }
    else { const cols = Math.ceil(Math.sqrt(list.length)), rows = Math.ceil(list.length / cols), cw = (b.w - g * (cols + 1)) / cols, rh = (b.h - g * (rows + 1)) / rows; w.w = Math.max(240, cw); w.h = Math.max(160, rh); w.x = g + (i % cols) * (cw + g); w.y = g + Math.floor(i / cols) * (rh + g); }
    keepInside(w); w.inst?.resize?.();
  });
  persist(); return list.length;
}
/* ---------- Déplacement / redimensionnement (souris, tactile, stylet) ---------- */
function overTrash(cx, cy) { const r = trash.getBoundingClientRect(); return Math.hypot(cx - (r.left + r.width / 2), cy - (r.top + r.height / 2)) < Math.max(48, r.width / 2 + 16); }
function wireDrag(w, bar, grip) {
  const start = (e, mode) => {
    if (e.button > 0 || (mode === 'move' && (e.target.closest('button') || compact())) || (mode === 'size' && w.max)) return;
    e.preventDefault(); focusWindow(w.id); const sx = e.clientX, sy = e.clientY, ox = w.x, oy = w.y, ow = w.w, oh = w.h;
    if (w.max) { w.max = false; clearTimeout(w.orbTimer); w.el.classList.remove('max', 'hwin-enter-orb'); }
    try { (e.currentTarget || bar).setPointerCapture(e.pointerId); } catch {}
    const target = e.currentTarget; layer.classList.add(mode === 'move' ? 'moving' : 'sizing');
    const mv = ev => { const dx = ev.clientX - sx, dy = ev.clientY - sy; if (mode === 'move') { w.x = ox + dx; w.y = oy + dy; trash.classList.toggle('hot', overTrash(ev.clientX, ev.clientY)); } else { w.w = ow + dx; w.h = oh + dy; } keepInside(w); w.inst?.resize?.(); };
    const up = ev => { target.removeEventListener('pointermove', mv); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up); layer.classList.remove('moving', 'sizing'); trash.classList.remove('hot'); if (mode === 'move' && ev.type === 'pointerup' && overTrash(ev.clientX, ev.clientY)) requestClose(w.id); else persist(); };
    target.addEventListener('pointermove', mv); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up);
  };
  bar.addEventListener('pointerdown', e => start(e, 'move'));
  grip.addEventListener('pointerdown', e => start(e, 'size'));
  grip.addEventListener('keydown', e => {
    const step = e.shiftKey ? 60 : 20;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'ArrowLeft') w.w -= step;
    else if (e.key === 'ArrowRight') w.w += step;
    else if (e.key === 'ArrowUp') w.h -= step;
    else w.h += step;
    keepInside(w); w.inst?.resize?.(); persist();
  });
  bar.addEventListener('dblclick', e => { if (!e.target.closest('button')) toggleMax(w.id); });
  bar.addEventListener('keydown', e => {
    const k = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
    if (k) { e.preventDefault(); if (e.shiftKey) { w.w += k[0]; w.h += k[1]; } else { w.x += k[0]; w.y += k[1]; } keepInside(w); w.inst?.resize?.(); persist(); }
    else if (e.key === 'Delete') { e.preventDefault(); requestClose(w.id); }
    else if (e.key === 'Enter' && e.target === bar) { e.preventDefault(); toggleMax(w.id); }
  });
}
/* ---------- API pour le SENSE mode (gestes) ---------- */
export function senseTarget(el) {
  const host = el?.closest?.('.hwin'); if (!host) return null; const w = wins.get(host.dataset.id); if (!w) return null;
  if (el.closest('.hwin-bar') && !el.closest('button')) return { kind: 'move', win: w };
  if (el.closest('.hwin-resize')) return { kind: 'size', win: w };
  return w.inst?.sense ? { kind: 'content', win: w, sense: w.inst.sense } : { kind: 'window', win: w };
}
export const senseMove = {
  start(w) { focusWindow(w.id); if (w.max) { w.max = false; clearTimeout(w.orbTimer); w.el.classList.remove('max', 'hwin-enter-orb'); } layer.classList.add('moving'); },
  by(w, dx, dy, cx, cy) { w.x += dx; w.y += dy; keepInside(w); trash.classList.toggle('hot', overTrash(cx, cy)); },
  end(w, cx, cy) { layer.classList.remove('moving'); trash.classList.remove('hot'); if (overTrash(cx, cy)) requestClose(w.id); else persist(); }
};
export const senseSize = { by(w, dx, dy) { w.w += dx; w.h += dy; keepInside(w); w.inst?.resize?.(); }, end() { persist(); } };
/** Restaure les fenêtres de la session précédente (types sérialisables uniquement). */
export async function restoreWindows() {
  const list = store.get('windows', []); if (!Array.isArray(list) || !list.length || !layer) return 0;
  restoring = true; let n = 0;
  for (const s of list.slice(0, MAX_WINDOWS)) { if (!kinds.has(s.kind)) continue; try { await openWindow({ ...s, focus: false }); n++; } catch {} }
  restoring = false; persist(); return n;
}
