/* G.E.N.I.S — fenêtre « Page web » : prépare une navigation dans un onglet du navigateur courant (et donc son profil Chrome si G.E.N.I.S y est ouvert) ou lit le texte en mode lecture.
   Aucun site tiers n'est intégré dans une iframe : la page s'ouvre dans le navigateur, où sa propre session Google/cookies peut fonctionner indépendamment de G.E.N.I.S.
   Les adresses restent validées (https public seulement) ; une adresse de la même origine que G.E.N.I.S n'est jamais ouverte. Les fenêtres web ne se restaurent pas au lancement. */
import { h, icon, toast, bus } from './util.js';
import { safeWebUrl, looksLikeUrl, searchTarget, prettyUrl } from './web-url.js';
import { readPage } from './web-read.js';
import { addFindings } from './findings.js';
import { openWindow } from './windows.js';

export function mountWeb(body, props = {}, api = {}) {
  const st = { url: '', mode: 'page', n: 0, title: '' }, here = globalThis.location?.origin || '';
  const addr = h('input', { type: 'text', class: 'web-addr', 'aria-label': 'Adresse ou mots à chercher', placeholder: 'https://… ou mots à chercher sur Wikipédia', spellcheck: 'false', autocomplete: 'off', inputmode: 'url', enterkeyhint: 'go' });
  const mk = (label, ic, fn, extra = {}) => h('button', { type: 'button', class: 'm3d-btn', title: label, 'aria-label': label, onclick: fn, ...extra }, icon(ic));
  const reloadBtn = mk('Réouvrir la page dans Chrome (profil courant)', 'refresh', () => st.url && (st.mode === 'reader' ? go(st.url, { mode: 'reader' }) : openInChrome())), modeBtn = mk('Mode lecture (texte seul)', 'doc', () => st.url && go(st.url, { mode: st.mode === 'reader' ? 'page' : 'reader', activate: st.mode === 'reader' }), { 'aria-pressed': 'false' });
  const tabBtn = mk('Ouvrir dans Chrome avec le profil actuellement utilisé', 'external', () => openInChrome()), noteBtn = mk('Ajouter un constat sur cette page', 'pin', () => toggleNote(), { 'aria-pressed': 'false' });
  const go1 = h('button', { type: 'submit', class: 'm3d-btn', title: 'Ouvrir', 'aria-label': 'Ouvrir' }, icon('send'));
  const bar = h('form', { class: 'web-bar', onsubmit: e => { e.preventDefault(); go(addr.value, { activate: true }); } }, reloadBtn, addr, go1, modeBtn, noteBtn, tabBtn);
  const hint = h('p', { class: 'web-hint', role: 'note' }, 'La page s’ouvre dans un onglet de ce navigateur. Si G.E.N.I.S est ouvert dans Chrome, l’onglet utilise le profil Chrome courant et sa connexion Google. ', h('button', { type: 'button', class: 'lnk', onclick: () => st.url && go(st.url, { mode: 'reader' }) }, 'Lire dans G.E.N.I.S'), ' · ', h('button', { type: 'button', class: 'lnk', onclick: () => openInChrome() }, 'Ouvrir dans Chrome'), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Masquer l’aide', onclick: () => { hint.hidden = true; hideHint = true; } }, icon('x')));
  let hideHint = false; hint.hidden = true;
  const noteTitle = h('input', { type: 'text', 'aria-label': 'Titre du constat', placeholder: 'Constat (ex. « Prix en hausse »)', maxlength: '140' }), noteText = h('textarea', { 'aria-label': 'Détail du constat', placeholder: 'Ce que vous constatez, avec les chiffres ou la phrase exacte si possible.', rows: '3', maxlength: '1500' });
  const sev = h('select', { 'aria-label': 'Gravité' }, [['info', 'Information'], ['attention', 'À surveiller'], ['critique', 'Critique']].map(([v, l]) => h('option', { value: v }, l)));
  const noteBox = h('form', { class: 'web-note', hidden: true, onsubmit: e => { e.preventDefault(); const r = addFindings({ title: noteTitle.value, detail: noteText.value, severity: sev.value, source_url: st.url }); if (r.added.length) { toast('Constat ajouté au rapport.', 'info'); noteTitle.value = noteText.value = ''; toggleNote(false); openWindow({ kind: 'report' }).catch(() => {}); } else toast('Constat vide ou déjà présent.', 'warn'); } },
    noteTitle, noteText, h('div', { class: 'btn-row' }, sev, h('button', { type: 'submit', class: 'btn primary' }, 'Ajouter au rapport'), h('button', { type: 'button', class: 'btn ghost', onclick: () => toggleNote(false) }, 'Annuler')));
  const view = h('div', { class: 'web-view' }); body.classList.add('web'); body.append(bar, hint, noteBox, view);
  function toggleNote(on = noteBox.hidden) { if (on && !st.url) return toast('Ouvrez d’abord une page.', 'info'); noteBox.hidden = !on; noteBtn.setAttribute('aria-pressed', String(on)); if (on) { noteTitle.value ||= st.title || prettyUrl(st.url); noteText.focus(); } }
  const message = (title, text, extra) => view.replaceChildren(h('div', { class: 'web-msg', role: 'status' }, h('b', {}, title), h('p', {}, text), extra || null));
  function openInChrome() {
    if (!st.url) return false;
    try { globalThis.open(st.url, '_blank', 'noopener,noreferrer'); return true; }
    catch { toast('Le navigateur a bloqué l’ouverture. Utilisez le bouton d’ouverture de la page.', 'warn'); return false; }
  }
  function chromeReady() {
    hint.hidden = hideHint;
    message('Page prête à ouvrir dans Chrome', 'Ouvrez-la dans un nouvel onglet du navigateur. Si G.E.N.I.S tourne dans Chrome, la page utilisera le profil courant et sa session Google.', h('button', { type: 'button', class: 'btn primary', onclick: () => openInChrome() }, icon('external'), ' Activer dans Chrome'));
  }
  function resolve(input) { const s = String(input || '').trim(); if (!s) return { ok: false, reason: 'Entrez une adresse ou des mots à chercher.' }; return safeWebUrl(looksLikeUrl(s) || /^https?:\/\//i.test(s) ? s : searchTarget(s).url, { origin: here }); }
  async function go(input, { mode, activate = false } = {}) {
    const v = resolve(input); if (!v.ok) { toast(v.reason, 'warn'); return false; }
    if (v.sameOrigin) { toast('Cette adresse appartient à G.E.N.I.S. : elle n’est jamais ouverte dans une fenêtre web.', 'warn'); return false; }
    st.url = v.url; st.title = ''; st.mode = mode || (v.blocked ? 'reader' : 'page'); addr.value = v.url; api.setTitle?.(prettyUrl(v.url)); api.setMeta?.(v.host); modeBtn.setAttribute('aria-pressed', String(st.mode === 'reader'));
    const my = ++st.n;
    if (st.mode === 'page') {
      chromeReady();
      if (activate) openInChrome();
      return true;
    }
    hint.hidden = true; message('Lecture en cours…', `${v.host}`);
    try {
      const r = await readPage(v.url, { maxChars: 20000 }); if (my !== st.n) return true; st.title = r.title; api.setTitle?.((r.title || prettyUrl(v.url)).slice(0, 60));
      const heads = new Map(r.headings.map(x => [x.text, x.level])), lines = r.text.split('\n').slice(0, 500);
      view.replaceChildren(h('article', { class: 'web-read' }, h('h2', {}, r.title || v.host), r.description ? h('p', { class: 'web-desc' }, r.description) : null,
        h('p', { class: 'web-src' }, `${r.via === 'wikipedia' ? 'Lu par l’API Wikipédia' : 'Lu par la passerelle'} · ${v.host} · texte seul${r.truncated ? ' · extrait' : ''}`),
        lines.map(l => (heads.has(l) ? h(`h${Math.min(4, heads.get(l) + 1)}`, {}, l) : h('p', {}, l))),
        r.links.length ? h('details', { class: 'web-links' }, h('summary', {}, `Liens de la page (${r.links.length})`), h('ul', {}, r.links.map(l => h('li', {}, h('button', { type: 'button', class: 'lnk', title: l.url, onclick: () => go(l.url, { activate: true }) }, l.text || prettyUrl(l.url)), h('small', {}, prettyUrl(l.url)))))) : null));
      view.scrollTop = 0; return true;
    } catch (e) {
      if (my !== st.n) return true;
      message('Lecture impossible', e.message || 'Cette page ne peut pas être lue.', h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn', onclick: () => openInChrome() }, 'Ouvrir dans Chrome')));
      return false;
    }
  }
  if (props.url) go(props.url, { mode: props.reader ? 'reader' : undefined }); else { message('Page web', 'Entrez une adresse ou une recherche Wikipédia : la page s’ouvrira dans un nouvel onglet Chrome avec le profil du navigateur courant.'); addr.focus(); }
  return {
    navigate: (u, o) => go(u, o), info: () => ({ url: st.url, mode: st.mode, title: st.title }),
    sense: { drag(dx, dy) { view.scrollTop -= dy; } },
    destroy() { st.n++; view.replaceChildren(); } // coupe la page : plus aucune activité du site après la fermeture
  };
}
