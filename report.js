/* G.E.N.I.S — fenêtre « Constats » : le rapport où s'accumulent les observations (pages web, modèles 3D, saisie manuelle).
   Modifiable à la main, exportable en Markdown. Les textes viennent parfois de l'IA ou d'une page : ils sont affichés en texte brut (jamais en HTML). */
import { h, icon, toast, bus, download } from './util.js';
import { getReport, addFindings, updateFinding, removeFinding, clearReport, setReportTitle, reportMarkdown, countBy, SEVERITIES, SEVERITY_LABEL, LIMITS } from './findings.js';
import { confirmSimple } from './modals.js';
import { openWindow } from './windows.js';
import { prettyUrl } from './web-url.js';

export function mountReport(body, props = {}, api = {}) {
  body.classList.add('report');
  const title = h('input', { type: 'text', class: 'rep-title', 'aria-label': 'Titre du rapport', maxlength: '80' }), sum = h('p', { class: 'rep-sum', role: 'status' }), list = h('ol', { class: 'rep-list' });
  const mk = (label, ic, fn) => h('button', { type: 'button', class: 'm3d-btn', title: label, 'aria-label': label, onclick: fn }, icon(ic));
  const sevSel = cur => h('select', { 'aria-label': 'Gravité' }, SEVERITIES.map(s => h('option', { value: s, selected: s === cur }, SEVERITY_LABEL[s])));
  const form = (init, onSave, onCancel, label = 'Enregistrer') => {
    const t = h('input', { type: 'text', 'aria-label': 'Titre du constat', placeholder: 'Titre du constat', maxlength: String(LIMITS.title) }), d = h('textarea', { 'aria-label': 'Détail', rows: '3', placeholder: 'Détail : ce que vous constatez, chiffres, source…', maxlength: String(LIMITS.detail) }), s = sevSel(init.severity || 'info');
    t.value = init.title || ''; d.value = init.detail || '';
    return h('form', { class: 'rep-form', onsubmit: e => { e.preventDefault(); onSave({ title: t.value, detail: d.value, severity: s.value }); } }, t, d, h('div', { class: 'btn-row' }, s, h('button', { type: 'submit', class: 'btn primary' }, label), h('button', { type: 'button', class: 'btn ghost', onclick: onCancel }, 'Annuler')));
  };
  const addBox = h('div', { class: 'rep-add', hidden: true });
  const toggleAdd = (on = addBox.hidden) => { addBox.hidden = !on; addBox.replaceChildren(); if (on) { const f = form({}, v => { const r = addFindings({ ...v, source: { type: 'manual' } }); if (r.added.length) toggleAdd(false); else toast('Constat vide ou déjà présent.', 'warn'); }, () => toggleAdd(false), 'Ajouter'); addBox.append(f); f.querySelector('input').focus(); } };
  const tools = h('div', { class: 'm3d-tools' }, mk('Ajouter un constat', 'plus', () => toggleAdd()), mk('Copier le rapport (Markdown)', 'copy', async () => { try { await navigator.clipboard.writeText(reportMarkdown()); toast('Rapport copié (Markdown).', 'info'); } catch { toast('Copie impossible : utilisez le téléchargement.', 'warn'); } }),
    mk('Télécharger le rapport (.md)', 'download', () => { const r = getReport(); download(`${(r.title || 'constats').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'constats'}.md`, reportMarkdown(), 'text/markdown'); }),
    mk('Tout effacer', 'trash', async () => { if (getReport().items.length && await confirmSimple({ title: 'Effacer tous les constats ?', text: 'Le rapport sera vidé de cet appareil. Pensez à l’exporter avant.', confirmLabel: 'Tout effacer', danger: true })) clearReport(); }));
  body.append(h('div', { class: 'rep-head' }, title, sum), tools, addBox, list);
  title.addEventListener('change', () => setReportTitle(title.value));
  let editing = '';
  function source(f) {
    if (f.source?.type === 'web' && f.source.url) return h('p', { class: 'rep-src' }, icon('link'), h('button', { type: 'button', class: 'lnk', title: f.source.url, onclick: () => openWindow({ kind: 'web', title: prettyUrl(f.source.url), props: { url: f.source.url } }).catch(e => toast(e.message, 'error')) }, prettyUrl(f.source.url)));
    if (f.source?.type === 'model' && f.source.part) return h('p', { class: 'rep-src' }, icon('cube'), `Pièce : « ${f.source.part} »`);
    return null;
  }
  function render() {
    const r = getReport(), items = [...r.items].sort((a, b) => SEVERITIES.indexOf(b.severity) - SEVERITIES.indexOf(a.severity) || b.at - a.at), c = countBy(items);
    if (document.activeElement !== title) title.value = r.title; api.setMeta?.(`${items.length} constat${items.length > 1 ? 's' : ''}`);
    sum.textContent = items.length ? `${items.length} constat${items.length > 1 ? 's' : ''} · ${c.critique} critique${c.critique > 1 ? 's' : ''} · ${c.attention} à surveiller · ${c.info} information${c.info > 1 ? 's' : ''}` : 'Aucun constat pour l’instant. Demandez : « fais un constat sur cette page » ou « analyse le modèle ».';
    list.replaceChildren(...items.map(f => h('li', { class: 'rep-item', dataset: { sev: f.severity } },
      editing === f.id ? form(f, v => { editing = ''; if (!updateFinding(f.id, v)) { toast('Constat vide : rien enregistré.', 'warn'); render(); } }, () => { editing = ''; render(); }) : [
        h('div', { class: 'rep-top' }, h('span', { class: 'rep-sev' }, SEVERITY_LABEL[f.severity]), h('h3', {}, f.title), h('span', { class: 'rep-btns' }, h('button', { type: 'button', class: 'icon-btn', title: 'Modifier', 'aria-label': `Modifier : ${f.title}`, onclick: () => { editing = f.id; render(); } }, icon('edit')), h('button', { type: 'button', class: 'icon-btn', title: 'Supprimer', 'aria-label': `Supprimer : ${f.title}`, onclick: () => removeFinding(f.id) }, icon('trash')))),
        f.detail ? h('p', { class: 'rep-detail' }, f.detail) : null, source(f)])));
  }
  render(); const off = bus.on('findings', render);
  return { update: () => { render(); }, sense: { drag(dx, dy) { body.scrollTop -= dy; } }, destroy: off, info: () => ({ items: getReport().items.length }) };
}
