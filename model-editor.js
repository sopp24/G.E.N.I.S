/* G.E.N.I.S — éditeur de l'Atelier 3D : interface d'édition d'un modèle (panneau, glisser-déplacer, clavier).
   Le panneau est construit une fois ; `refresh()` ne fait que mettre à jour ses valeurs (la saisie en cours n'est jamais interrompue).
   Toute modification passe par `ctx.edit()` (opérations validées de model-edit.js, avec historique annuler/rétablir) : l'éditeur ne touche jamais
   directement à la scène déclarative. Pendant un glisser-déplacer, seule la position à l'écran bouge ; la modification est validée au relâchement.
   Raccourcis (vue active) : flèches = déplacer, Page haut/bas = hauteur, Maj = ×5, Ctrl+Z / Ctrl+Y = annuler / rétablir, Ctrl+D = dupliquer, Suppr = supprimer, Échap = désélectionner. */
const STEP = 0.25, NUDGE = 0.1;
const ADD = [['box', 'Cube'], ['sphere', 'Sphère'], ['cylinder', 'Cylindre'], ['cone', 'Cône'], ['pyramid', 'Pyramide'], ['torus', 'Tore'], ['capsule', 'Capsule'], ['plane', 'Plan'], ['ring', 'Anneau'], ['icosahedron', 'Icosaèdre'], ['label', 'Texte']];
const r3 = v => Math.round(v * 1000) / 1000, snapTo = v => Math.round(v / STEP) * STEP;

/** Objet par défaut d'une forme, à la taille du modèle et au point visé par la caméra. */
export function defaultObject(shape, size, at) {
  const s = Math.max(0.2, size), o = { shape, position: at.map(r3), name: ADD.find(a => a[0] === shape)?.[1] || shape };
  Object.assign(o, { box: { size: [s, s, s] }, sphere: { radius: s * 0.6 }, cylinder: { radius: s * 0.4, height: s }, cone: { radius: s * 0.5, height: s }, pyramid: { radius: s * 0.6, height: s }, torus: { radius: s * 0.6, tube: s * 0.15 }, capsule: { radius: s * 0.3, length: s * 0.8 }, plane: { size: [s * 1.5, s * 1.5], rotation: [-90, 0, 0] }, ring: { radius: s * 0.7, inner: s * 0.45 }, icosahedron: { radius: s * 0.6 }, label: { text: 'Texte', size: s * 0.4 } }[shape] || {});
  return o;
}

export function createEditor(c) {
  const { h, icon, toast, st, stage, T } = c, ed = { on: false, snap: false, axis: 'ground', part: null }, drag = { cur: null };
  const btn = (label, ic, fn, extra = {}) => h('button', { type: 'button', class: 'm3d-btn', title: label, 'aria-label': label, onclick: fn, ...extra }, icon(ic));
  const undoBtn = btn('Annuler (Ctrl+Z)', 'chevron-left', () => c.undo()), redoBtn = btn('Rétablir (Ctrl+Y)', 'chevron', () => c.redo());
  const dupBtn = btn('Dupliquer (Ctrl+D)', 'copy', () => act([{ op: 'duplicate', offset: [STEP * 2, 0, 0] }])), delBtn = btn('Supprimer (Suppr)', 'trash', () => act([{ op: 'delete' }]));
  const addSel = h('select', { class: 'm3d-sel', 'aria-label': 'Forme à ajouter' }, ADD.map(([v, l]) => h('option', { value: v }, l)));
  const addBtn = btn('Ajouter la forme', 'plus', () => { const o = defaultObject(addSel.value, c.size() * 0.25, c.target()); const r = c.edit([{ op: 'add', object: o }]); report(r); if (r.scene) c.selectByIndex(r.scene.objects.length - 1); });
  const snapIn = h('input', { type: 'checkbox', 'aria-label': 'Aimanter à la grille', onchange: () => { ed.snap = snapIn.checked; } }), axisSel = h('select', { class: 'm3d-sel', 'aria-label': 'Direction du glisser-déplacer', onchange: () => { ed.axis = axisSel.value; } }, [['ground', 'Glisser : au sol'], ['up', 'Glisser : en hauteur']].map(([v, l]) => h('option', { value: v }, l)));
  const outline = h('ul', { class: 'm3d-outline', 'aria-label': 'Pièces du modèle' });
  const name = h('input', { type: 'text', 'aria-label': 'Nom de la pièce', maxlength: '60', onchange: () => act([{ op: 'rename', to: name.value }]) });
  const trio = (label, get, apply, step) => { const ins = [0, 1, 2].map(k => h('input', { type: 'number', step: String(step), 'aria-label': `${label} ${'XYZ'[k]}`, onchange: () => apply(ins.map(i => (i.value === '' ? null : +i.value))) })); return { ins, row: h('div', { class: 'm3d-trio' }, h('span', {}, label), ...ins), get }; };
  const pos = trio('Position', p => p.pos, v => act([{ op: 'move', to: v }]), 0.1), rot = trio('Rotation °', p => p.rot, v => act([{ op: 'rotate', to: v }]), 5), scl = trio('Échelle', p => p.scl, v => act([{ op: 'scale', to: v }]), 0.1);
  const color = h('input', { type: 'color', 'aria-label': 'Couleur de la pièce', onchange: () => act([{ op: 'color', color: color.value }]) });
  const opa = h('input', { type: 'range', min: '0.1', max: '1', step: '0.05', 'aria-label': 'Opacité de la pièce', onchange: () => act([{ op: 'opacity', value: +opa.value }]) });
  const lockNote = h('p', { class: 'm3d-lock', role: 'note', hidden: true });
  const fmt = h('select', { class: 'm3d-sel', 'aria-label': 'Format d’export' }, [['stl', 'STL (impression 3D)'], ['obj', 'OBJ'], ['json', 'Scène JSON']].map(([v, l]) => h('option', { value: v }, l)));
  const inspector = h('div', { class: 'm3d-insp' }, h('label', { class: 'm3d-f' }, h('span', {}, 'Nom'), name), pos.row, rot.row, scl.row, h('label', { class: 'm3d-f' }, h('span', {}, 'Couleur'), color, h('span', {}, 'Opacité'), opa), lockNote);
  const empty = h('p', { class: 'm3d-empty' }, 'Cliquez une pièce (dans la vue ou la liste) pour la modifier. Glissez-la pour la déplacer.');
  const panel = h('aside', { class: 'm3d-edit', 'aria-label': 'Édition du modèle', hidden: true },
    h('div', { class: 'm3d-row' }, undoBtn, redoBtn, dupBtn, delBtn), h('div', { class: 'm3d-row' }, addSel, addBtn), h('div', { class: 'm3d-row' }, h('label', { class: 'check mini' }, snapIn, h('span', {}, 'Aimanter (0,25)')), axisSel),
    outline, empty, inspector,
    h('div', { class: 'm3d-row' }, fmt, btn('Exporter le modèle', 'download', () => c.exportAs(fmt.value)), btn('Analyser et noter les constats', 'target', () => c.analyze())));
  stage.append(panel);
  const report = r => { if (r.errors?.length) toast(r.errors[0], 'warn'); else if (!r.changed && !r.done?.length) toast('Rien à modifier.', 'info'); };
  /** Applique des opérations à la pièce sélectionnée. */
  function act(edits) { const p = c.picked(); if (!p) return toast('Sélectionnez d’abord une pièce.', 'info'); const t = c.targetOf(p); report(c.edit(edits.map(e => ({ target: t, ...e })))); }

  function refresh() {
    if (!ed.on) return; const parts = c.parts(), p = c.picked(); ed.part = p;
    outline.replaceChildren(...parts.slice(0, 300).map(q => h('li', {}, h('button', { type: 'button', class: 'm3d-pick-item', 'aria-current': String(q === p), onclick: () => c.select(q) }, q.name))));
    undoBtn.disabled = !c.canUndo(); redoBtn.disabled = !c.canRedo(); dupBtn.disabled = delBtn.disabled = !p;
    inspector.hidden = !p; empty.hidden = !!p; if (!p) return;
    const v = c.values(p), lock = c.lockReason(p); if (document.activeElement !== name) name.value = p.name;
    for (const [t, vals] of [[pos, v.pos], [rot, v.rot], [scl, v.scl]]) t.ins.forEach((i, k) => { if (document.activeElement !== i) i.value = String(r3(vals[k])); i.disabled = !!lock?.transform; });
    color.value = v.color; opa.value = String(v.opacity); color.disabled = opa.disabled = !v.editableLook; lockNote.hidden = !lock; lockNote.textContent = lock?.text || '';
  }
  function toggle(on = !ed.on) {
    ed.on = !!on; panel.hidden = !on; stage.classList.toggle('editing', on); stage.tabIndex = on ? 0 : -1;
    if (on) { c.prepare(); toast('Édition : cliquez une pièce, glissez pour la déplacer, flèches pour affiner.', 'info'); refresh(); stage.focus({ preventScroll: true }); }
    c.markDirty(); return ed.on;
  }

  /* ---------- glisser-déplacer dans la vue ---------- */
  const rayAt = e => { const r = c.renderer.domElement.getBoundingClientRect(); c.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); c.ray.setFromCamera(c.ndc, c.camera); return c.ray.ray; };
  stage.addEventListener('pointerdown', e => {
    if (!ed.on || e.button !== 0 || !e.isPrimary || e.target !== c.renderer.domElement) return;
    stage.focus({ preventScroll: true }); const p = c.hit(e.clientX, e.clientY); if (!p) return;
    c.select(p); if (c.lockReason(p)?.transform) return toast(c.lockReason(p).text, 'info'); // la vue pivote normalement
    c.controls.enabled = false; const start = p.mesh.position.clone(), plane = new T.Plane();
    if (ed.axis === 'up') { const d = c.camera.getWorldDirection(new T.Vector3()); d.y = 0; if (d.lengthSq() < 1e-6) d.set(0, 0, 1); plane.setFromNormalAndCoplanarPoint(d.normalize(), start); } else plane.set(new T.Vector3(0, 1, 0), -start.y);
    const hit = rayAt(e).intersectPlane(plane, new T.Vector3()); if (!hit) { c.controls.enabled = true; return; }
    drag.cur = { p, start, plane, hit, before: c.snapshot(), moved: false, id: e.pointerId }; try { stage.setPointerCapture(e.pointerId); } catch {}
  }, true);
  stage.addEventListener('pointermove', e => {
    const d = drag.cur; if (!d || e.pointerId !== d.id) return; const hit = rayAt(e).intersectPlane(d.plane, new T.Vector3()); if (!hit) return;
    const delta = hit.sub(d.hit), cap = Math.max(1, c.size()) * 20; if (!Number.isFinite(delta.x + delta.y + delta.z) || delta.length() > cap) return;
    if (ed.axis === 'up') { delta.x = 0; delta.z = 0; } else delta.y = 0;
    const next = d.start.clone().add(delta); if (ed.snap) { if (ed.axis === 'up') next.y = snapTo(next.y); else { next.x = snapTo(next.x); next.z = snapTo(next.z); } }
    if (!d.moved && delta.length() < 0.01 * Math.max(1, c.size())) return; d.moved = true; c.live(d.p, next); // seule la position affichée bouge
  });
  const end = e => {
    const d = drag.cur; if (!d || (e && e.pointerId !== d.id)) return; drag.cur = null; c.controls.enabled = true; try { stage.releasePointerCapture(d.id); } catch {}
    if (e?.type === 'pointercancel') { if (d.moved) { c.live(d.p, d.start); c.markDirty(); } return; }
    if (d.moved) c.commitMove(d.p, d.p.mesh.position.toArray().map(r3), d.before);
  };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);

  /* ---------- clavier ---------- */
  stage.addEventListener('keydown', e => {
    if (!ed.on || /^(input|textarea|select)$/i.test(e.target.tagName) || e.altKey) return; const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), p = c.picked();
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? c.redo() : c.undo(); } else if (mod && k === 'y') { e.preventDefault(); c.redo(); }
    else if (mod && k === 'd') { e.preventDefault(); if (p) act([{ op: 'duplicate', offset: [STEP * 2, 0, 0] }]); }
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); if (p) act([{ op: 'delete' }]); }
    else if (k === 'escape') { if (p) { e.preventDefault(); e.stopPropagation(); c.select(null); } }
    else if (p && !mod && ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'pageup', 'pagedown'].includes(k)) {
      e.preventDefault(); const s = (ed.snap ? STEP : NUDGE) * (e.shiftKey ? 5 : 1), by = { arrowleft: [-s, 0, 0], arrowright: [s, 0, 0], arrowup: [0, 0, -s], arrowdown: [0, 0, s], pageup: [0, s, 0], pagedown: [0, -s, 0] }[k]; act([{ op: 'move', by }]);
    }
  });
  return { toggle, refresh, get on() { return ed.on; }, dispose() { c.controls.enabled = true; panel.remove(); } };
}
