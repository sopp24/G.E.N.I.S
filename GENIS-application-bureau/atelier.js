/* G.E.N.I.S — Atelier : types de fenêtres (visionneuse 3D, graphique, note, carte détachée, diagnostic, lanceur) et raccourcis d'ouverture.
   three.js et le traceur ne sont chargés qu'à la première ouverture d'une fenêtre qui en a besoin. */
import { h, icon, toast } from './util.js';
import { registerKind, openWindow, listWindows, getWindow, focusWindow } from './windows.js';
import { confirmSimple } from './modals.js';
import { renderCard } from './cards.js';
import { presetList, PRESETS } from './model-spec.js';
import { collectDiagnostics, renderDiagnostics } from './hud.js';

let registered = false;
export function registerAtelier() {
  if (registered) return; registered = true;
  registerKind('model3d', { title: 'Modèle 3D', icon: 'cube', w: 720, h: 560, load: async () => { const m = await import('./modeler.js'); return { mount: m.mountModel }; } });
  // Application de bureau (desktop/) : vrai navigateur à onglets dans la fenêtre ; navigateur classique : ouverture dans Chrome (webview.js).
  const desktop = !!globalThis.genisDesktop?.webview;
  registerKind('web', { title: 'Page web', icon: 'link', w: desktop ? 980 : 720, h: desktop ? 680 : 520, load: async () => { const m = desktop ? await import('./webview-desktop.js') : await import('./webview.js'); return { mount: m.mountWeb }; } });
  if (desktop) globalThis.genisDesktop.onOpenUrl?.(url => { openWebTab(url); });
  registerKind('report', { title: 'Constats', icon: 'pin', w: 480, h: 520, singleton: true, load: async () => { const m = await import('./report.js'); return { mount: m.mountReport }; } });
  registerKind('plot', { title: 'Graphique', icon: 'chart', w: 600, h: 420, load: async () => { const m = await import('./plotter.js'); return { mount: m.mountPlot }; } });
  registerKind('note', { title: 'Note', icon: 'edit', w: 420, h: 340, mount(body, props, api) {
    const ta = h('textarea', { class: 'note-ta', 'aria-label': 'Contenu de la note', placeholder: 'Écrivez ici… (enregistré sur cet appareil)', spellcheck: 'true' }); ta.value = String(props.text || '').slice(0, 20000);
    let t = 0; ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { props.text = ta.value.slice(0, 20000); api.persist(); }, 400); });
    body.classList.add('note'); body.append(ta); return { serialize: () => ({ text: ta.value.slice(0, 20000) }), unsaved: () => !!ta.value.trim(), beforeClose: () => (ta.value.trim() ? confirmSimple({ title: 'Fermer la note ?', text: 'Son contenu sera supprimé de cet appareil.', confirmLabel: 'Fermer et supprimer', danger: true }) : true), update: p => { if (p.text != null) { ta.value = String(p.text).slice(0, 20000); props.text = ta.value; api.persist(); } }, sense: { drag(dx, dy) { ta.scrollTop -= dy; } } };
  } });
  registerKind('card', { title: 'Résultat', icon: 'pin', w: 440, h: 360, persist: true, mount(body, props) { body.classList.add('cardwin'); body.append(renderCard(props.card || { type: 'note', text: 'Carte vide.' }, {})); return { sense: { drag(dx, dy) { body.scrollTop -= dy; } } }; } });
  registerKind('diagnostics', { title: 'Diagnostic système', icon: 'shield', w: 520, h: 520, singleton: true, async mount(body, props, api) {
    body.classList.add('diagwin'); const run = async () => { body.replaceChildren(h('p', { class: 'diag-sum' }, 'Analyse en cours…')); const list = await collectDiagnostics(); body.replaceChildren(renderDiagnostics(list), h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn', onclick: run }, icon('refresh'), 'Relancer le diagnostic'))); api.setMeta(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })); };
    await run(); return { update: run, sense: { drag(dx, dy) { body.scrollTop -= dy; } } };
  } });
  registerKind('launcher', { title: 'Atelier', icon: 'spark', w: 460, h: 470, singleton: true, mount(body) {
    const fileIn = h('input', { type: 'file', accept: '.glb,.gltf,.obj,.stl', hidden: true, 'aria-label': 'Ouvrir un fichier 3D' });
    fileIn.addEventListener('change', async () => { const f = fileIn.files?.[0]; fileIn.value = ''; if (f) openModelFile(f); });
    const tile = (label, ic, fn) => h('button', { type: 'button', class: 'tile', onclick: fn }, h('span', { class: 'ic' }, icon(ic)), h('b', {}, label));
    body.classList.add('launcher');
    body.append(h('p', { class: 'why' }, 'Demandez aussi à voix haute : « modélise une molécule d’eau », « ouvre la page wikipedia.org/wiki/Paris », « fais un constat sur ce modèle », « déplace la base à droite ».'),
      h('div', { class: 'grid' }, tile('Ouvrir un fichier 3D', 'folder', () => fileIn.click()), tile('Tracer une fonction', 'chart', () => openPlot({ functions: ['sin(x)', 'cos(x)'], x_min: -6.3, x_max: 6.3 })), tile('Note', 'edit', () => openNote('')), tile('Page web', 'link', () => openWeb('')), tile('Constats', 'pin', () => openReport()), tile('Diagnostic système', 'shield', () => openDiagnostics())),
      h('h3', { class: 'sub' }, 'Modèles'), h('div', { class: 'chips wrap' }, presetList().map(p => h('button', { type: 'button', class: 'chip', onclick: () => openModel({ preset: p.id }) }, p.label))), fileIn);
    return {};
  } });
}
const fail = e => { toast(e.message || 'Ouverture impossible.', 'error'); throw e; };
export const openModel = (props = {}, title) => openWindow({ kind: 'model3d', title: title || props.scene?.title || PRESETS[props.preset]?.label || 'Modèle 3D', props }).catch(fail);
export async function openModelFile(file) { const w = await openWindow({ kind: 'model3d', title: file.name, props: { preset: 'icosahedron' } }).catch(fail); if (w?.inst) await w.inst.loadFile?.(file); return w; }
export const openPlot = (spec = {}) => openWindow({ kind: 'plot', title: spec.title || 'Graphique', props: spec }).catch(fail);
export const openNote = (text = '', title = 'Note') => openWindow({ kind: 'note', title, props: { text } }).catch(fail);
export const openWeb = (url = '', opts = {}) => openWindow({ kind: 'web', title: opts.title || 'Page web', props: { url, reader: !!opts.reader } }).catch(fail);
/** Ouvre une adresse dans un nouvel onglet de la fenêtre « Page web » active (application de bureau), sinon dans une nouvelle fenêtre « Page web ». */
export async function openWebTab(url) {
  const l = listWindows().filter(w => w.kind === 'web' && !w.minimized), f = l.find(w => w.focused) || l.at(-1), w = f ? getWindow(f.id) : null;
  if (w?.inst?.newTab) { focusWindow(w.id); w.inst.newTab(url); return w; }
  return openWeb(url);
}
export const openReport = () => openWindow({ kind: 'report' }).catch(fail);
export const openDiagnostics = () => openWindow({ kind: 'diagnostics' }).catch(fail);
export const openLauncher = () => openWindow({ kind: 'launcher' }).catch(fail);
export const detachCard = card => openWindow({ kind: 'card', title: card.title || 'Résultat', props: { card } }).catch(fail);
/** Dernière visionneuse 3D ouverte (pour « éclate le modèle », « mode filaire »…). */
export function lastModelWindow() { const l = listWindows().filter(w => w.kind === 'model3d'); const f = l.find(w => w.focused) || l.at(-1); return f ? getWindow(f.id) : null; }
