/* G.E.N.I.S — fenêtre « Page web » dans l'application de bureau (G.E.N.I.S Desktop, dossier desktop/) : un vrai navigateur à onglets DANS la fenêtre G.E.N.I.S.
   Chaque onglet est une balise <webview> d'Electron (moteur Chromium complet) : les sites qui refusent l'affichage dans un cadre (Google, YouTube, Gmail…)
   s'y affichent normalement. Les sites tournent dans une session séparée et persistante (`persist:genis-web`, imposée par le processus principal) :
   une connexion à un compte Google est mémorisée d'un lancement à l'autre, sans jamais partager le stockage de G.E.N.I.S. Plusieurs fenêtres « Page web »
   peuvent être ouvertes en même temps ; leurs onglets sont restaurés au lancement suivant. Hors application de bureau, c'est webview.js qui est utilisé. */
import { h, icon, toast } from './util.js';
import { safeWebUrl, looksLikeUrl, searchTarget, prettyUrl } from './web-url.js';
import { readPage } from './web-read.js';
import { addFindings } from './findings.js';
import { openWindow } from './windows.js';

const MAX_TABS = 16;
const googleSearch = q => { let s = String(q).trim().slice(0, 120); while (encodeURIComponent(s).length > 150) s = s.slice(0, -1); return `https://www.google.com/search?q=${encodeURIComponent(s)}`; };
const SHORTCUTS = [['Google', 'https://www.google.com/'], ['Gmail', 'https://mail.google.com/'], ['YouTube', 'https://www.youtube.com/'], ['Google Drive', 'https://drive.google.com/'], ['Wikipédia', 'https://fr.wikipedia.org/']];

export function mountWeb(body, props = {}, api = {}) {
  const desk = globalThis.genisDesktop, here = globalThis.location?.origin || '';
  const st = { tabs: [], active: null, n: 0, reader: false, readN: 0 };
  const cur = () => st.tabs.find(t => t.id === st.active) || null;

  const addr = h('input', { type: 'text', class: 'web-addr', 'aria-label': 'Adresse ou mots à chercher', placeholder: 'Adresse ou mots à chercher sur Google', spellcheck: 'false', autocomplete: 'off', inputmode: 'url', enterkeyhint: 'go' });
  const mk = (label, ic, fn, extra = {}) => h('button', { type: 'button', class: 'm3d-btn', title: label, 'aria-label': label, onclick: fn, ...extra }, icon(ic));
  const backBtn = mk('Page précédente (Alt+←)', 'chevron-left', () => nav('back'));
  const fwdBtn = mk('Page suivante (Alt+→)', 'chevron', () => nav('forward'));
  const reloadBtn = mk('Actualiser (Ctrl+R)', 'refresh', () => nav('reload'));
  const go1 = h('button', { type: 'submit', class: 'm3d-btn', title: 'Ouvrir', 'aria-label': 'Ouvrir' }, icon('send'));
  const newWinBtn = mk('Nouvelle fenêtre de navigation', 'tiles', () => openWindow({ kind: 'web', title: 'Page web', props: {} }).catch(e => toast(e.message, 'warn')));
  const modeBtn = mk('Mode lecture (texte seul)', 'doc', () => setReader(!st.reader), { 'aria-pressed': 'false' });
  const noteBtn = mk('Ajouter un constat sur cette page', 'pin', () => toggleNote(), { 'aria-pressed': 'false' });
  const extBtn = mk('Ouvrir dans le navigateur de l’ordinateur', 'external', () => { const t = cur(); if (t?.url) desk?.openExternal?.(t.url); });
  const bar = h('form', { class: 'web-bar', onsubmit: e => { e.preventDefault(); go(addr.value); } }, backBtn, fwdBtn, reloadBtn, addr, go1, newWinBtn, modeBtn, noteBtn, extBtn);
  const strip = h('div', { class: 'web-tabs desk', role: 'tablist', 'aria-label': 'Onglets' });
  const noteTitle = h('input', { type: 'text', 'aria-label': 'Titre du constat', placeholder: 'Constat (ex. « Prix en hausse »)', maxlength: '140' }), noteText = h('textarea', { 'aria-label': 'Détail du constat', placeholder: 'Ce que vous constatez, avec les chiffres ou la phrase exacte si possible.', rows: '3', maxlength: '1500' });
  const sev = h('select', { 'aria-label': 'Gravité' }, [['info', 'Information'], ['attention', 'À surveiller'], ['critique', 'Critique']].map(([v, l]) => h('option', { value: v }, l)));
  const noteBox = h('form', { class: 'web-note', hidden: true, onsubmit: e => { e.preventDefault(); const t = cur(); const r = addFindings({ title: noteTitle.value, detail: noteText.value, severity: sev.value, source_url: t?.url || '' }); if (r.added.length) { toast('Constat ajouté au rapport.', 'info'); noteTitle.value = noteText.value = ''; toggleNote(false); openWindow({ kind: 'report' }).catch(() => {}); } else toast('Constat vide ou déjà présent.', 'warn'); } },
    noteTitle, noteText, h('div', { class: 'btn-row' }, sev, h('button', { type: 'submit', class: 'btn primary' }, 'Ajouter au rapport'), h('button', { type: 'button', class: 'btn ghost', onclick: () => toggleNote(false) }, 'Annuler')));
  const area = h('div', { class: 'web-view web-desk' });
  const overlay = h('div', { class: 'web-over' }); overlay.hidden = true; area.append(overlay);
  body.classList.add('web'); body.append(bar, strip, noteBox, area);

  function resolve(input, reader = false) { const s = String(input || '').trim(); if (!s) return { ok: false, reason: 'Entrez une adresse ou des mots à chercher.' }; return safeWebUrl(looksLikeUrl(s) || /^https?:\/\//i.test(s) ? s : reader ? searchTarget(s).url : googleSearch(s), { origin: here }); }

  /* ---------- Onglets ---------- */
  function makeView(t, url) {
    const wv = document.createElement('webview');
    wv.className = 'web-gview'; wv.setAttribute('partition', desk?.partition || 'persist:genis-web'); wv.setAttribute('allowpopups', '');
    wv.setAttribute('src', url); t.el = wv; t.url = url; t.loading = true;
    const upd = () => { if (t.id === st.active) syncBar(); renderTabs(); };
    wv.addEventListener('dom-ready', () => { t.ready = true; try { t.wcId = wv.getWebContentsId(); } catch {} upd(); });
    wv.addEventListener('did-start-loading', () => { t.loading = true; t.error = ''; upd(); });
    wv.addEventListener('did-stop-loading', () => { t.loading = false; upd(); api.persist?.(); });
    wv.addEventListener('page-title-updated', e => { t.title = String(e.title || '').slice(0, 200); upd(); });
    wv.addEventListener('page-favicon-updated', e => { const f = (e.favicons || []).find(x => /^https:\/\//i.test(x)); t.favicon = f || ''; renderTabs(); });
    const moved = e => { if (e.isMainFrame === false) return; t.url = e.url || t.url; t.error = ''; if (st.reader && t.id === st.active) setReader(false); upd(); api.persist?.(); };
    wv.addEventListener('did-navigate', moved); wv.addEventListener('did-navigate-in-page', moved);
    wv.addEventListener('did-fail-load', e => { if (!e.isMainFrame || e.errorCode === -3) return; t.error = `${e.errorDescription || 'Erreur'} (${e.errorCode})`; t.loading = false; upd(); });
    wv.addEventListener('render-process-gone', () => { t.error = 'La page s’est arrêtée.'; t.ready = false; upd(); });
    area.insertBefore(wv, overlay);
  }
  const blank = (title = '') => ({ id: `t${++st.n}`, url: '', title, favicon: '', loading: false, ready: false, error: '', el: null, wcId: null, pending: '' });
  function openTab(url = '', { background = false, title = '' } = {}) {
    if (st.tabs.length >= MAX_TABS) { toast(`${MAX_TABS} onglets au maximum par fenêtre : ouvrez une nouvelle fenêtre de navigation.`, 'warn'); return null; }
    const t = blank(title);
    const at = st.tabs.findIndex(x => x.id === st.active); st.tabs.splice(at < 0 ? st.tabs.length : at + 1, 0, t);
    if (url) { if (background) { t.pending = url; t.url = url; } else makeView(t, url); }
    if (!background || !st.active) activate(t.id); else renderTabs();
    api.persist?.(); return t;
  }
  function activate(id) {
    const t = st.tabs.find(x => x.id === id); if (!t) return;
    st.active = id; if (t.pending && !t.el) { const u = t.pending; t.pending = ''; makeView(t, u); }
    for (const x of st.tabs) x.el?.classList.toggle('on', x.id === id);
    if (st.reader) setReader(false); syncBar(); renderTabs(); api.persist?.();
    if (!t.url) addr.focus();
  }
  function closeTab(id) {
    const i = st.tabs.findIndex(x => x.id === id); if (i < 0) return;
    const [t] = st.tabs.splice(i, 1); t.el?.remove();
    if (!st.tabs.length) { openTab(''); return; }
    if (st.active === id) activate(st.tabs[Math.min(i, st.tabs.length - 1)].id); else renderTabs();
    api.persist?.();
  }
  const label = t => (t.title || (t.url ? prettyUrl(t.url) : 'Nouvel onglet')).slice(0, 80);
  function renderTabs() {
    strip.replaceChildren(...st.tabs.map(t => h('div', { class: 'web-tab', role: 'tab', 'aria-selected': String(t.id === st.active), dataset: { active: t.id === st.active ? '1' : '', loading: t.loading ? '1' : '' }, onauxclick: e => { if (e.button === 1) { e.preventDefault(); closeTab(t.id); } } },
      h('button', { type: 'button', title: t.url ? `${label(t)}\n${t.url}` : 'Nouvel onglet', onclick: () => activate(t.id) }, t.favicon ? h('img', { src: t.favicon, alt: '', width: '14', height: '14', referrerpolicy: 'no-referrer', onerror: e => e.currentTarget.remove() }) : null, h('span', {}, label(t))),
      h('button', { type: 'button', class: 'mini', title: 'Fermer l’onglet (Ctrl+W)', 'aria-label': `Fermer ${label(t)}`, onclick: () => closeTab(t.id) }, icon('x')))),
      h('button', { type: 'button', class: 'mini add', title: 'Nouvel onglet (Ctrl+T)', 'aria-label': 'Nouvel onglet', onclick: () => openTab('') }, icon('plus')));
    const t = cur(); api.setTitle?.(t?.url ? label(t).slice(0, 60) : 'Page web');
    api.setMeta?.(`${st.tabs.length} onglet${st.tabs.length > 1 ? 's' : ''}`);
  }
  function syncBar() {
    const t = cur(), wv = t?.el;
    if (document.activeElement !== addr) addr.value = t?.url || '';
    const can = f => { try { return !!(wv && t.ready && f()); } catch { return false; } };
    backBtn.disabled = !can(() => wv.canGoBack()); fwdBtn.disabled = !can(() => wv.canGoForward()); reloadBtn.disabled = !wv;
    reloadBtn.title = t?.loading ? 'Arrêter le chargement' : 'Actualiser (Ctrl+R)'; reloadBtn.replaceChildren(icon(t?.loading ? 'x' : 'refresh'));
    if (st.reader) return;
    if (!t?.url) showStart(); else if (t.error) showError(t); else overlay.hidden = true;
  }
  function nav(what) {
    const t = cur(), wv = t?.el; if (!wv || !t.ready) return;
    try { if (what === 'back' && wv.canGoBack()) wv.goBack(); else if (what === 'forward' && wv.canGoForward()) wv.goForward(); else if (what === 'reload') (t.loading ? wv.stop() : wv.reload()); } catch {}
  }

  /* ---------- Pages internes : nouvel onglet, erreur, lecture ---------- */
  function showStart() {
    overlay.hidden = false;
    overlay.replaceChildren(h('div', { class: 'web-msg web-start' }, h('b', {}, 'Nouvel onglet'),
      h('p', {}, 'Tape une adresse ou des mots à chercher dans la barre ci-dessus. Connecte-toi une seule fois à ton compte Google : l’application s’en souvient pour tous les onglets et toutes les fenêtres, même après redémarrage.'),
      h('div', { class: 'chips wrap' }, SHORTCUTS.map(([l, u]) => h('button', { type: 'button', class: 'chip', onclick: () => go(u) }, l))),
      h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn primary', onclick: () => go('https://accounts.google.com/') }, icon('key'), ' Se connecter à Google'))));
  }
  function showError(t) {
    overlay.hidden = false;
    overlay.replaceChildren(h('div', { class: 'web-msg', role: 'status' }, h('b', {}, 'Page inaccessible'), h('p', {}, `${prettyUrl(t.url)} — ${t.error}`),
      h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn primary', onclick: () => { t.error = ''; try { t.el?.reload(); } catch {} syncBar(); } }, icon('refresh'), ' Réessayer'))));
  }
  async function setReader(on) {
    const t = cur(); if (on && !t?.url) return toast('Ouvrez d’abord une page.', 'info');
    st.reader = !!on; modeBtn.setAttribute('aria-pressed', String(st.reader)); const my = ++st.readN;
    if (!st.reader) { overlay.classList.remove('read'); return syncBar(); }
    overlay.hidden = false; overlay.classList.add('read'); overlay.replaceChildren(h('div', { class: 'web-msg', role: 'status' }, h('b', {}, 'Lecture en cours…'), h('p', {}, prettyUrl(t.url))));
    try {
      const r = await readPage(t.url, { maxChars: 20000 }); if (my !== st.readN || !st.reader) return;
      const heads = new Map(r.headings.map(x => [x.text, x.level])), lines = r.text.split('\n').slice(0, 500);
      overlay.replaceChildren(h('article', { class: 'web-read' }, h('h2', {}, r.title || prettyUrl(t.url)), r.description ? h('p', { class: 'web-desc' }, r.description) : null,
        h('p', { class: 'web-src' }, `${r.via === 'wikipedia' ? 'Lu par l’API Wikipédia' : 'Lu par la passerelle'} · texte seul${r.truncated ? ' · extrait' : ''}`),
        lines.map(l => (heads.has(l) ? h(`h${Math.min(4, heads.get(l) + 1)}`, {}, l) : h('p', {}, l)))));
      overlay.scrollTop = 0;
    } catch (e) { if (my === st.readN && st.reader) overlay.replaceChildren(h('div', { class: 'web-msg' }, h('b', {}, 'Lecture impossible'), h('p', {}, e.message || 'Cette page ne peut pas être lue.'), h('button', { type: 'button', class: 'btn', onclick: () => setReader(false) }, 'Revenir à la page'))); }
  }
  function toggleNote(on = noteBox.hidden) { const t = cur(); if (on && !t?.url) return toast('Ouvrez d’abord une page.', 'info'); noteBox.hidden = !on; noteBtn.setAttribute('aria-pressed', String(on)); if (on) { noteTitle.value ||= t.title || prettyUrl(t.url); noteText.focus(); } }

  /** Ouvre une adresse (ou une recherche) dans l'onglet actif ; `newTab` : dans un nouvel onglet. */
  function go(input, { newTab = false, reader = false } = {}) {
    const v = resolve(input, reader); if (!v.ok) { toast(v.reason, 'warn'); return false; }
    if (v.sameOrigin) { toast('Cette adresse appartient à G.E.N.I.S. : elle n’est jamais ouverte dans une fenêtre web.', 'warn'); return false; }
    let t = cur();
    if (newTab || !t) t = openTab(v.url); else if (t.el && t.ready) { t.error = ''; t.url = v.url; t.el.loadURL(v.url).catch(() => {}); } else if (t.el) { t.el.setAttribute('src', v.url); t.url = v.url; } else makeView(t, v.url);
    if (!t) return false;
    activate(t.id); addr.blur(); addr.value = v.url;
    if (reader) setReader(true);
    return true;
  }

  /* ---------- Événements de l'application de bureau ---------- */
  const mine = from => st.tabs.some(t => t.wcId === from);
  const offs = [
    desk?.onPopup?.(({ url, from, background }) => { if (mine(from)) { const v = resolve(url); if (v.ok && !v.sameOrigin) openTab(v.url, { background }); else toast(v.reason || 'Adresse refusée.', 'warn'); } }),
    desk?.onShortcut?.(({ key, from }) => { if (!mine(from)) return; if (key === 't') openTab(''); else if (key === 'w') closeTab(st.active); else if (key === 'l') { addr.focus(); addr.select(); } })
  ];
  body.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); if (!mod || e.shiftKey || e.altKey) return;
    if (k === 't') { e.preventDefault(); openTab(''); } else if (k === 'w') { e.preventDefault(); closeTab(st.active); } else if (k === 'l') { e.preventDefault(); addr.focus(); addr.select(); }
  });
  addr.addEventListener('focus', () => addr.select());

  /* ---------- Démarrage : onglets restaurés, adresse demandée, ou nouvel onglet ---------- */
  const saved = Array.isArray(props.tabs) ? props.tabs.filter(u => resolve(u).ok).slice(0, MAX_TABS) : [];
  if (saved.length) { for (const u of saved) st.tabs.push({ ...blank(), url: u, pending: u }); activate(st.tabs[Math.min(Math.max(0, +props.active || 0), saved.length - 1)].id); }
  if (props.url) go(props.url, { newTab: !!saved.length, reader: !!props.reader });
  else if (!saved.length) openTab('');

  return {
    navigate: (u, o = {}) => go(u, { reader: o.mode === 'reader' }),
    newTab: u => (u ? go(u, { newTab: true }) : !!openTab('')),
    info: () => ({ url: cur()?.url || '', title: cur()?.title || '', mode: st.reader ? 'reader' : 'page', tabs: st.tabs.length }),
    serialize: () => { const list = st.tabs.filter(t => t.url); return list.length ? { tabs: list.map(t => t.url).slice(0, MAX_TABS), active: Math.max(0, list.findIndex(t => t.id === st.active)) } : null; },
    sense: { drag(dx, dy) { const t = cur(); if (st.reader || !t?.el || !t.ready) { overlay.scrollTop -= dy; return; } t.el.executeJavaScript(`scrollBy(0, ${Math.round(-dy)})`).catch(() => {}); } },
    destroy() { for (const off of offs) try { off?.(); } catch {} st.readN++; for (const t of st.tabs) t.el?.remove(); st.tabs = []; }
  };
}
