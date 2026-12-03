/* G.E.N.I.S — constats : un rapport local où s'accumulent les observations (sur une page web, un modèle 3D, ou saisies à la main).
   Elles viennent de l'utilisateur, de l'analyse automatique d'un modèle ou de l'IA : tout est donc validé et borné ici (longueurs, gravité, adresses https
   seulement) avant d'être stocké ou affiché. Stockage : l'appareil uniquement, rien n'est envoyé. */
import { store } from './storage.js';
import { bus, uid } from './util.js';
import { safeWebUrl } from './web-url.js';

export const SEVERITIES = ['info', 'attention', 'critique'];
export const SEVERITY_LABEL = { info: 'Information', attention: 'À surveiller', critique: 'Critique' };
export const LIMITS = { items: 200, title: 140, detail: 1500 };
const clean = (s, n) => String(s ?? '').replace(/<[^>]*>/g, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, n);
const DEFAULT = () => ({ title: 'Constats', items: [] });

export const getReport = () => { const r = store.get('report', null); return r && Array.isArray(r.items) ? r : DEFAULT(); };
const save = r => { store.set('report', r); bus.emit('findings', r); return r; };

/** Normalise un constat : gravité connue, textes courts, source (adresse https validée, nom de pièce). Retourne null s'il est vide. */
export function normalizeFinding(f) {
  const title = clean(f?.title, LIMITS.title), detail = clean(f?.detail, LIMITS.detail); if (!title && !detail) return null;
  const sev = SEVERITIES.includes(String(f?.severity).toLowerCase()) ? String(f.severity).toLowerCase() : 'info';
  const rawUrl = f?.source?.url ?? f?.url ?? f?.source_url, u = rawUrl ? safeWebUrl(rawUrl) : null, part = clean(f?.source?.part ?? f?.part, 60);
  const source = u?.ok ? { type: 'web', url: u.url } : part ? { type: 'model', part } : { type: clean(f?.source?.type, 12) === 'model' ? 'model' : 'manual' };
  return { id: uid('fnd'), title: title || detail.slice(0, 80), detail: title ? detail : '', severity: sev, source, at: Date.now() };
}
/** Ajoute un ou plusieurs constats (les doublons exacts sont ignorés). @returns {{added:object[], skipped:number, total:number}} */
export function addFindings(list) {
  const r = getReport(), added = []; let skipped = 0;
  for (const raw of [].concat(list || []).slice(0, 30)) {
    const f = normalizeFinding(raw); if (!f) { skipped++; continue; }
    if (r.items.some(x => x.title === f.title && x.detail === f.detail && x.source?.url === f.source?.url && x.source?.part === f.source?.part)) { skipped++; continue; }
    r.items.push(f); added.push(f);
  }
  if (r.items.length > LIMITS.items) { skipped += r.items.length - LIMITS.items; r.items = r.items.slice(-LIMITS.items); }
  if (added.length) save(r);
  return { added, skipped, total: r.items.length };
}
export function updateFinding(id, patch) {
  const r = getReport(), i = r.items.findIndex(x => x.id === id); if (i < 0) return null;
  const n = normalizeFinding({ ...r.items[i], ...patch, source: patch.source ?? r.items[i].source }); if (!n) return null;
  r.items[i] = { ...n, id, at: r.items[i].at }; save(r); return r.items[i];
}
export const removeFinding = id => { const r = getReport(), n = r.items.length; r.items = r.items.filter(x => x.id !== id); if (r.items.length !== n) save(r); return r.items.length !== n; };
export const clearReport = () => save({ ...getReport(), items: [] });
export const setReportTitle = t => save({ ...getReport(), title: clean(t, 80) || 'Constats' });
export const countBy = items => Object.fromEntries(SEVERITIES.map(s => [s, items.filter(x => x.severity === s).length]));

/** Rapport au format Markdown (copie, téléchargement), trié par gravité décroissante. */
export function reportMarkdown(report = getReport(), now = new Date()) {
  const items = [...report.items].sort((a, b) => SEVERITIES.indexOf(b.severity) - SEVERITIES.indexOf(a.severity) || a.at - b.at), c = countBy(items);
  const lines = [`# ${report.title}`, '', `_${now.toLocaleDateString('fr-FR', { dateStyle: 'long' })} · ${items.length} constat${items.length > 1 ? 's' : ''} (${c.critique} critique${c.critique > 1 ? 's' : ''}, ${c.attention} à surveiller, ${c.info} information${c.info > 1 ? 's' : ''})_`, ''];
  if (!items.length) lines.push('Aucun constat.');
  items.forEach((f, i) => {
    lines.push(`## ${i + 1}. ${f.title}`, `**${SEVERITY_LABEL[f.severity]}**${f.source?.url ? ` · source : <${f.source.url}>` : f.source?.part ? ` · pièce : « ${f.source.part} »` : ''}`, '');
    if (f.detail) lines.push(f.detail, '');
  });
  return lines.join('\n');
}
