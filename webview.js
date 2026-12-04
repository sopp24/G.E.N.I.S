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
  const chromeState = { ready: false, connected: false };
  const bridge = (action, payload = {}) => { if (here) globalThis.postMessage({ source: 'GENIS_WEBVIEW', action, payload }, here); };
  const reloadBtn = mk('Actualiser l’onglet Chrome intégré', 'refresh', () => st.url && (chromeState.connected ? bridge('reload') : (st.mode === 'reader' ? go(st.url, { mode: 'reader' }) : openInChrome())));
  const backBtn = mk('Page précédente dans Chrome', 'chevron-left', () => bridge('back'));
  const forwardBtn = mk('Page suivante dans Chrome', 'chevron-right', () => bridge('forward'));
  const modeBtn = mk('Mode lecture (texte seul)', 'doc', () => st.url && go(st.url, { mode: st.mode === 'reader' ? 'page' : 'reader', activate: st.mode === 'reader' }), { 'aria-pressed': 'false' });
  const tabBtn = mk('Ouvrir la page dans un onglet Chrome séparé', 'external', () => openInChrome());
  const connectBtn = mk('Afficher un onglet Chrome réel dans GENIS', 'monitor-play', () => showConnectGuide());
  const focusBtn = mk('Basculer vers l’onglet source dans Chrome', 'app-window', () => bridge('focus'), { disabled: true });
  const noteBtn = mk('Ajouter un constat sur cette page', 'pin', () => toggleNote(), { 'aria-pressed': 'false' });
  const go1 = h('button', { type: 'submit', class: 'm3d-btn', title: 'Ouvrir ou naviguer dans l’onglet intégré', 'aria-label': 'Ouvrir' }, icon('send'));
  const bar = h('form', { class: 'web-bar', onsubmit: e => { e.preventDefault(); go(addr.value, { activate: true }); } }, backBtn, forwardBtn, reloadBtn, addr, go1, modeBtn, noteBtn, connectBtn, focusBtn, tabBtn);
  const hint = h('p', { class: 'web-hint', role: 'note' }, 'Pour afficher une vraie page Chrome ici, installe l’extension G.E.N.I.S Chrome Bridge. Ouvre ensuite le site voulu et clique sur l’icône de l’extension pour le connecter à cette fenêtre GENIS. ', h('button', { type: 'button', class: 'lnk', onclick: () => st.url && go(st.url, { mode: 'reader' }) }, 'Lire dans G.E.N.I.S'), ' · ', h('button', { type: 'button', class: 'lnk', onclick: () => openInChrome() }, 'Ouvrir dans Chrome'), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Masquer l’aide', onclick: () => { hint.hidden = true; hideHint = true; } }, icon('x')));
  let hideHint = false; hint.hidden = true;
  const noteTitle = h('input', { type: 'text', 'aria-label': 'Titre du constat', placeholder: 'Constat (ex. « Prix en hausse »)', maxlength: '140' }), noteText = h('textarea', { 'aria-label': 'Détail du constat', placeholder: 'Ce que vous constatez, avec les chiffres ou la phrase exacte si possible.', rows: '3', maxlength: '1500' });
  const sev = h('select', { 'aria-label': 'Gravité' }, [['info', 'Information'], ['attention', 'À surveiller'], ['critique', 'Critique']].map(([v, l]) => h('option', { value: v }, l)));
  const noteBox = h('form', { class: 'web-note', hidden: true, onsubmit: e => { e.preventDefault(); const r = addFindings({ title: noteTitle.value, detail: noteText.value, severity: sev.value, source_url: st.url }); if (r.added.length) { toast('Constat ajouté au rapport.', 'info'); noteTitle.value = noteText.value = ''; toggleNote(false); openWindow({ kind: 'report' }).catch(() => {}); } else toast('Constat vide ou déjà présent.', 'warn'); } },
    noteTitle, noteText, h('div', { class: 'btn-row' }, sev, h('button', { type: 'submit', class: 'btn primary' }, 'Ajouter au rapport'), h('button', { type: 'button', class: 'btn ghost', onclick: () => toggleNote(false) }, 'Annuler')));
  const view = h('div', { class: 'web-view', dataset: { genisChromeActive: '1' } }); body.classList.add('web'); body.append(bar, hint, noteBox, view);
  const activateChromeSurface = () => {
    document.querySelectorAll('.web-view[data-genis-chrome-active="1"]').forEach(el => { delete el.dataset.genisChromeActive; });
    view.dataset.genisChromeActive = '1';
  };
  activateChromeSurface();
  body.addEventListener('pointerdown', activateChromeSurface, true);
  const onBridgeMessage = event => {
    if (event.source !== globalThis || event.origin !== here || event.data?.source !== 'GENIS_CHROME_BRIDGE') return;
    const data = event.data;
    if (data.type === 'ready') { chromeState.ready = true; return; }
    if (data.type === 'connected') {
      chromeState.connected = true; st.url = data.url || st.url; st.title = data.title || st.title; st.mode = 'page'; addr.value = st.url;
      api.setTitle?.((st.title || prettyUrl(st.url)).slice(0, 60)); api.setMeta?.('Chrome · aperçu en direct');
      hint.hidden = true; view.querySelector('.web-msg')?.remove(); backBtn.disabled = forwardBtn.disabled = focusBtn.disabled = false; return;
    }
    if (data.type === 'disconnected' || data.type === 'error') {
      chromeState.connected = false; backBtn.disabled = forwardBtn.disabled = focusBtn.disabled = true; api.setMeta?.('');
      message(data.type === 'error' ? 'Connexion impossible' : 'Onglet Chrome déconnecté', data.message || 'La capture Chrome est terminée. Reconnecte un onglet depuis son icône d’extension.');
    }
  };
  globalThis.addEventListener('message', onBridgeMessage);
  if (here) bridge('ping');
  function toggleNote(on = noteBox.hidden) { if (on && !st.url) return toast('Ouvrez d’abord une page.', 'info'); noteBox.hidden = !on; noteBtn.setAttribute('aria-pressed', String(on)); if (on) { noteTitle.value ||= st.title || prettyUrl(st.url); noteText.focus(); } }
  const message = (title, text, extra) => view.replaceChildren(h('div', { class: 'web-msg', role: 'status' }, h('b', {}, title), h('p', {}, text), extra || null));
  function openInChrome() {
    if (!st.url) return false;
    try { globalThis.open(st.url, '_blank', 'noopener,noreferrer'); return true; }
    catch { toast('Le navigateur a bloqué l’ouverture. Utilisez le bouton d’ouverture de la page.', 'warn'); return false; }
  }
  function chromeReady() {
    hint.hidden = hideHint;
    message('Page web prête', 'Pour l’afficher directement dans GENIS, installe l’extension Chrome Bridge, puis ouvre l’onglet voulu et clique sur son icône d’extension.', h('div', { class: 'btn-row' },
      h('button', { type: 'button', class: 'btn primary', onclick: showConnectGuide }, icon('monitor-play'), ' Connecter un onglet Chrome'),
      h('button', { type: 'button', class: 'btn', onclick: () => openInChrome() }, icon('external'), ' Ouvrir dans Chrome')));
  }
  function showConnectGuide() {
    hint.hidden = false;
    message(chromeState.ready ? 'Extension Chrome détectée' : 'Extension Chrome requise',
      chromeState.ready
        ? 'Ouvre le site souhaité dans un autre onglet Chrome. Depuis cet onglet, clique sur l’icône G.E.N.I.S — Chrome Bridge, choisis cet onglet GENIS, puis lance l’affichage.'
        : 'Télécharge le dépôt G.E.N.I.S, ouvre chrome://extensions, active le mode développeur et charge le dossier chrome-extension. Ouvre ensuite GENIS dans un onglet Chrome classique.',
      h('a', { class: 'btn primary', href: 'https://github.com/sopp24/G.E.N.I.S/tree/main/chrome-extension', target: '_blank', rel: 'noopener noreferrer' }, 'Instructions et extension Chrome'));
  }
  function resolve(input) { const s = String(input || '').trim(); if (!s) return { ok: false, reason: 'Entrez une adresse ou des mots à chercher.' }; return safeWebUrl(looksLikeUrl(s) || /^https?:\/\//i.test(s) ? s : searchTarget(s).url, { origin: here }); }
  async function go(input, { mode, activate = false } = {}) {
    const v = resolve(input); if (!v.ok) { toast(v.reason, 'warn'); return false; }
    if (v.sameOrigin) { toast('Cette adresse appartient à G.E.N.I.S. : elle n’est jamais ouverte dans une fenêtre web.', 'warn'); return false; }
    st.url = v.url; st.title = ''; st.mode = mode || (v.blocked ? 'reader' : 'page'); addr.value = v.url; api.setTitle?.(prettyUrl(v.url)); api.setMeta?.(v.host); modeBtn.setAttribute('aria-pressed', String(st.mode === 'reader'));
    const my = ++st.n;
    if (st.mode === 'page') {
      if (chromeState.connected) {
        bridge('show');
        bridge('navigate', { url: st.url });
        view.querySelector('.web-msg')?.remove();
      } else {
        chromeReady();
        if (activate) openInChrome();
      }
      return true;
    }
    bridge('hide');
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
  if (props.url) go(props.url, { mode: props.reader ? 'reader' : undefined }); else { message('Page web', 'Entre une adresse pour préparer la navigation, ou connecte un onglet Chrome réel pour afficher le site directement dans GENIS.', h('button', { type: 'button', class: 'btn primary', onclick: showConnectGuide }, icon('monitor-play'), ' Connecter un onglet Chrome')); addr.focus(); }
  return {
    navigate: (u, o) => go(u, o), info: () => ({ url: st.url, mode: st.mode, title: st.title }),
    sense: { drag(dx, dy) { view.scrollTop -= dy; } },
    destroy() { st.n++; bridge('stop'); body.removeEventListener('pointerdown', activateChromeSurface, true); globalThis.removeEventListener('message', onBridgeMessage); view.replaceChildren(); } // coupe la capture Chrome quand la fenêtre est fermée
  };
}
