/* G.E.N.I.S — fenêtre « Page web » : ouvre les sites dans de VRAIES fenêtres Chrome (barre d’onglets, plusieurs fenêtres) grâce à l’extension G.E.N.I.S Chrome Bridge,
   ou, sans extension, dans un nouvel onglet du navigateur courant. Dans les deux cas c’est le profil Chrome de l’utilisateur qui s’ouvre : une connexion à un compte
   Google y est mémorisée par Chrome lui-même (cookies du profil), sans que G.E.N.I.S ne voie ni mot de passe ni cookie. Le mode lecture affiche le texte d’une page.
   Aucun site tiers n'est intégré dans une iframe. Les adresses restent validées (https public seulement) ; une adresse de la même origine que G.E.N.I.S n'est jamais
   ouverte. Les fenêtres web ne se restaurent pas au lancement ; fermer la fenêtre G.E.N.I.S ne ferme pas les fenêtres Chrome. */
import { h, icon, toast } from './util.js';
import { safeWebUrl, looksLikeUrl, searchTarget, prettyUrl } from './web-url.js';
import { readPage } from './web-read.js';
import { addFindings } from './findings.js';
import { openWindow } from './windows.js';

/** Mots à chercher : la page s'ouvre dans Chrome (pas dans un cadre), on peut donc chercher sur Google. Requête bornée après encodage. */
const googleSearch = q => { let s = String(q).trim().slice(0, 120); while (encodeURIComponent(s).length > 150) s = s.slice(0, -1); return `https://www.google.com/search?q=${encodeURIComponent(s)}`; };

export function mountWeb(body, props = {}, api = {}) {
  const st = { url: '', mode: 'page', n: 0, title: '', win: null, windows: [] }, here = globalThis.location?.origin || '';
  const addr = h('input', { type: 'text', class: 'web-addr', 'aria-label': 'Adresse ou mots à chercher', placeholder: 'https://… ou mots à chercher sur Google', spellcheck: 'false', autocomplete: 'off', inputmode: 'url', enterkeyhint: 'go' });
  const mk = (label, ic, fn, extra = {}) => h('button', { type: 'button', class: 'm3d-btn', title: label, 'aria-label': label, onclick: fn, ...extra }, icon(ic));
  const chromeState = { ready: false, connected: false, windows: false, version: '' };
  const bridge = (action, payload = {}) => { if (here) globalThis.postMessage({ source: 'GENIS_WEBVIEW', action, payload }, here); };
  /* Requêtes à l'extension avec réponse (fenêtres et onglets Chrome). */
  const pending = new Map(); let reqN = 0;
  const call = (action, payload = {}) => new Promise((resolve, reject) => {
    if (!here || !chromeState.windows) return reject(new Error('Extension G.E.N.I.S Chrome Bridge non détectée.'));
    const id = `w${++reqN}-${Math.random().toString(36).slice(2, 8)}`;
    const t = setTimeout(() => { pending.delete(id); reject(new Error('L’extension Chrome ne répond pas.')); }, 8000);
    pending.set(id, { resolve, reject, t }); globalThis.postMessage({ source: 'GENIS_WEBVIEW', action, payload, id }, here);
  });
  let readyResolve; const readyOnce = new Promise(r => { readyResolve = r; });
  const waitReady = ms => (chromeState.ready || !here ? Promise.resolve() : Promise.race([readyOnce, new Promise(r => setTimeout(r, ms))]));

  const reloadBtn = mk('Actualiser', 'refresh', () => st.url && (chromeState.connected ? bridge('reload') : (st.mode === 'reader' ? go(st.url, { mode: 'reader' }) : go(st.url, { activate: true }))));
  const backBtn = mk('Page précédente dans Chrome', 'chevron-left', () => bridge('back'), { disabled: true });
  const forwardBtn = mk('Page suivante dans Chrome', 'chevron', () => bridge('forward'), { disabled: true });
  const modeBtn = mk('Mode lecture (texte seul)', 'doc', () => st.url && go(st.url, { mode: st.mode === 'reader' ? 'page' : 'reader', activate: st.mode === 'reader' }), { 'aria-pressed': 'false' });
  const newTabBtn = mk('Nouvel onglet Chrome', 'plus', () => newTab());
  const newWinBtn = mk('Nouvelle fenêtre Chrome', 'tiles', () => newWindow());
  const connectBtn = mk('Afficher un aperçu en direct d’un onglet Chrome dans GENIS', 'link', () => showConnectGuide());
  const focusBtn = mk('Basculer vers l’onglet source dans Chrome', 'window', () => bridge('focus'), { disabled: true });
  const noteBtn = mk('Ajouter un constat sur cette page', 'pin', () => toggleNote(), { 'aria-pressed': 'false' });
  const go1 = h('button', { type: 'submit', class: 'm3d-btn', title: 'Ouvrir dans Chrome', 'aria-label': 'Ouvrir' }, icon('send'));
  const bar = h('form', { class: 'web-bar', onsubmit: e => { e.preventDefault(); go(addr.value, { activate: true }); } }, backBtn, forwardBtn, reloadBtn, addr, go1, newTabBtn, newWinBtn, modeBtn, noteBtn, connectBtn, focusBtn);
  const strip = h('div', { class: 'web-tabs', role: 'toolbar', 'aria-label': 'Fenêtres et onglets Chrome ouverts depuis G.E.N.I.S' }); strip.hidden = true;
  const hint = h('p', { class: 'web-hint', role: 'note' }, 'Pour ouvrir de vraies fenêtres Chrome à onglets depuis GENIS, installe l’extension G.E.N.I.S Chrome Bridge (dossier chrome-extension du dépôt). ', h('button', { type: 'button', class: 'lnk', onclick: () => st.url && go(st.url, { mode: 'reader' }) }, 'Lire dans G.E.N.I.S'), ' · ', h('button', { type: 'button', class: 'lnk', onclick: () => openInChrome() }, 'Ouvrir dans un onglet'), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Masquer l’aide', onclick: () => { hint.hidden = true; hideHint = true; } }, icon('x')));
  let hideHint = false; hint.hidden = true;
  const noteTitle = h('input', { type: 'text', 'aria-label': 'Titre du constat', placeholder: 'Constat (ex. « Prix en hausse »)', maxlength: '140' }), noteText = h('textarea', { 'aria-label': 'Détail du constat', placeholder: 'Ce que vous constatez, avec les chiffres ou la phrase exacte si possible.', rows: '3', maxlength: '1500' });
  const sev = h('select', { 'aria-label': 'Gravité' }, [['info', 'Information'], ['attention', 'À surveiller'], ['critique', 'Critique']].map(([v, l]) => h('option', { value: v }, l)));
  const noteBox = h('form', { class: 'web-note', hidden: true, onsubmit: e => { e.preventDefault(); const r = addFindings({ title: noteTitle.value, detail: noteText.value, severity: sev.value, source_url: st.url }); if (r.added.length) { toast('Constat ajouté au rapport.', 'info'); noteTitle.value = noteText.value = ''; toggleNote(false); openWindow({ kind: 'report' }).catch(() => {}); } else toast('Constat vide ou déjà présent.', 'warn'); } },
    noteTitle, noteText, h('div', { class: 'btn-row' }, sev, h('button', { type: 'submit', class: 'btn primary' }, 'Ajouter au rapport'), h('button', { type: 'button', class: 'btn ghost', onclick: () => toggleNote(false) }, 'Annuler')));
  const view = h('div', { class: 'web-view', dataset: { genisChromeActive: '1' } }); body.classList.add('web'); body.append(bar, strip, hint, noteBox, view);
  const activateChromeSurface = () => {
    document.querySelectorAll('.web-view[data-genis-chrome-active="1"]').forEach(el => { delete el.dataset.genisChromeActive; });
    view.dataset.genisChromeActive = '1';
  };
  activateChromeSurface();
  body.addEventListener('pointerdown', activateChromeSurface, true);

  const onBridgeMessage = event => {
    if (event.source !== globalThis || event.origin !== here || event.data?.source !== 'GENIS_CHROME_BRIDGE') return;
    const data = event.data;
    if (data.type === 'reply') { const p = pending.get(data.id); if (!p) return; pending.delete(data.id); clearTimeout(p.t); if (data.ok) p.resolve(data.result || {}); else p.reject(new Error(data.error || 'Commande impossible.')); return; }
    if (data.type === 'ready') {
      const first = !chromeState.ready; chromeState.ready = true; chromeState.version = String(data.version || ''); chromeState.windows = Array.isArray(data.features) && data.features.includes('windows');
      readyResolve(); if (first) { if (chromeState.windows) refreshTabs(); if (!st.url && !chromeState.connected) idle(); }
      return;
    }
    if (data.type === 'windows-changed') { refreshTabs(); return; }
    if (data.type === 'connected') {
      chromeState.connected = true; st.url = data.url || st.url; st.title = data.title || st.title; st.mode = 'page'; addr.value = st.url;
      api.setTitle?.((st.title || prettyUrl(st.url)).slice(0, 60)); api.setMeta?.('Chrome · aperçu en direct');
      hint.hidden = true; view.querySelector('.web-msg')?.remove(); backBtn.disabled = forwardBtn.disabled = focusBtn.disabled = false; return;
    }
    if (data.type === 'disconnected' || data.type === 'error') {
      chromeState.connected = false; backBtn.disabled = forwardBtn.disabled = focusBtn.disabled = true; api.setMeta?.('');
      message(data.type === 'error' ? 'Connexion impossible' : 'Onglet Chrome déconnecté', data.message || 'L’aperçu en direct est terminé. Les fenêtres Chrome restent ouvertes.');
    }
  };
  globalThis.addEventListener('message', onBridgeMessage);
  if (here) bridge('ping');

  /* ---------- Bande des fenêtres et onglets Chrome ---------- */
  let refreshN = 0;
  async function refreshTabs() {
    if (!chromeState.windows) return; const my = ++refreshN;
    try { const r = await call('chrome-list'); if (my === refreshN) renderTabs(Array.isArray(r.windows) ? r.windows : []); } catch {}
  }
  const tabLabel = t => (t.title || prettyUrl(t.url) || 'Nouvel onglet').slice(0, 80);
  function renderTabs(list) {
    st.windows = list;
    if (!list.some(w => w.id === st.win)) st.win = (list.find(w => w.focused) || list.at(-1))?.id ?? null;
    const mini = (label, ic, fn) => h('button', { type: 'button', class: 'mini', title: label, 'aria-label': label, onclick: fn }, icon(ic));
    const act = (p, okMsg) => p.then(r => { if (r?.windowId != null) st.win = r.windowId; if (okMsg) toast(okMsg, 'info'); refreshTabs(); }).catch(e => toast(e.message, 'warn'));
    strip.replaceChildren(...list.map((w, i) => h('div', { class: 'web-wgroup', dataset: { current: w.id === st.win ? '1' : '' } },
      h('button', { type: 'button', class: 'web-wlabel', title: 'Afficher cette fenêtre Chrome (les nouveaux onglets s’y ouvriront)', onclick: () => { st.win = w.id; act(call('chrome-focus-window', { windowId: w.id })); } }, `Fenêtre ${i + 1}`),
      w.tabs.map(t => h('div', { class: 'web-tab', dataset: { active: t.active ? '1' : '', loading: t.loading ? '1' : '' } },
        h('button', { type: 'button', title: `${tabLabel(t)}\n${t.url}`, onclick: () => { st.win = w.id; st.url = t.url || st.url; if (t.url && /^https?:/i.test(t.url)) addr.value = t.url; act(call('chrome-focus-tab', { tabId: t.id })); } }, tabLabel(t)),
        mini('Fermer cet onglet', 'x', () => act(call('chrome-close-tab', { tabId: t.id }))))),
      mini('Nouvel onglet dans cette fenêtre', 'plus', () => { st.win = w.id; act(call('chrome-open-tab', { windowId: w.id })); }),
      mini('Fermer cette fenêtre Chrome', 'trash', () => act(call('chrome-close-window', { windowId: w.id })))) ),
      h('button', { type: 'button', class: 'web-newwin', onclick: () => newWindow() }, icon('plus'), list.length ? 'Fenêtre' : 'Nouvelle fenêtre Chrome'));
    strip.hidden = false;
    api.setMeta?.(chromeState.connected ? 'Chrome · aperçu en direct' : list.length ? `Chrome · ${list.length} fenêtre${list.length > 1 ? 's' : ''} · ${list.reduce((n, w) => n + w.tabs.length, 0)} onglet${list.reduce((n, w) => n + w.tabs.length, 0) > 1 ? 's' : ''}` : '');
  }
  async function openInChromeWindow(url, { newWin = false } = {}) {
    const r = newWin || st.win == null ? await call('chrome-open-window', { urls: url ? [url] : [] }) : await call('chrome-open-tab', { url, windowId: st.win });
    if (r?.windowId != null) st.win = r.windowId; refreshTabs(); return r;
  }
  async function newTab(url = '') {
    await waitReady(600);
    if (chromeState.windows) return openInChromeWindow(url).catch(e => toast(e.message, 'warn'));
    if (chromeState.ready) return toast('Mets à jour l’extension Chrome Bridge (chrome://extensions › Actualiser), puis recharge GENIS.', 'warn');
    try { globalThis.open(url || 'https://www.google.com/', '_blank', 'noopener,noreferrer'); } catch { toast('Le navigateur a bloqué l’ouverture.', 'warn'); }
  }
  async function newWindow(url = '') {
    await waitReady(600);
    if (chromeState.windows) return openInChromeWindow(url, { newWin: true }).catch(e => toast(e.message, 'warn'));
    showConnectGuide();
  }

  function toggleNote(on = noteBox.hidden) { if (on && !st.url) return toast('Ouvrez d’abord une page.', 'info'); noteBox.hidden = !on; noteBtn.setAttribute('aria-pressed', String(on)); if (on) { noteTitle.value ||= st.title || prettyUrl(st.url); noteText.focus(); } }
  const message = (title, text, extra) => view.replaceChildren(h('div', { class: 'web-msg', role: 'status' }, h('b', {}, title), h('p', {}, text), extra || null));
  /** Sans extension : nouvel onglet du navigateur courant (donc du profil Chrome et de sa session Google). */
  function openInChrome() {
    if (!st.url) return false;
    try { globalThis.open(st.url, '_blank', 'noopener,noreferrer'); return true; }
    catch { toast('Le navigateur a bloqué l’ouverture. Utilisez le bouton d’ouverture de la page.', 'warn'); return false; }
  }
  const GOOGLE_NOTE = 'Connecte-toi une seule fois à ton compte Google dans une de ces fenêtres : Chrome s’en souviendra pour les suivantes (pas de navigation privée).';
  function idle() {
    if (chromeState.windows) {
      hint.hidden = true;
      message('Navigateur Chrome', `Les pages s’ouvrent dans de vraies fenêtres Chrome, avec onglets. Tape une adresse ou des mots à chercher, ou ouvre plusieurs fenêtres. ${GOOGLE_NOTE}`, h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => newWindow() }, icon('tiles'), ' Nouvelle fenêtre Chrome'),
        h('button', { type: 'button', class: 'btn', onclick: () => newTab('https://accounts.google.com/') }, icon('key'), ' Se connecter à Google')));
    } else if (chromeState.ready) {
      message('Extension à mettre à jour', 'L’extension Chrome Bridge installée est ancienne : ouvre chrome://extensions, clique sur « Actualiser » sous G.E.N.I.S — Chrome Bridge, puis recharge GENIS pour ouvrir des fenêtres Chrome à onglets.');
    } else {
      message('Page web', 'Entre une adresse ou des mots à chercher : la page s’ouvre dans un onglet de ton navigateur. Pour ouvrir et piloter de vraies fenêtres Chrome à onglets depuis GENIS, installe l’extension Chrome Bridge.', h('button', { type: 'button', class: 'btn primary', onclick: showConnectGuide }, icon('link'), ' Installer l’extension Chrome'));
    }
  }
  function chromeReady() {
    hint.hidden = hideHint;
    message('Page web prête', 'Sans l’extension Chrome Bridge, la page s’ouvre dans un nouvel onglet de ton navigateur.', h('div', { class: 'btn-row' },
      h('button', { type: 'button', class: 'btn primary', onclick: () => openInChrome() }, icon('external'), ' Ouvrir dans un onglet'),
      h('button', { type: 'button', class: 'btn', onclick: showConnectGuide }, icon('link'), ' Installer l’extension Chrome')));
  }
  function showConnectGuide() {
    hint.hidden = false;
    message(chromeState.ready ? 'Extension Chrome détectée' : 'Extension Chrome requise',
      chromeState.ready
        ? 'Aperçu en direct : ouvre le site souhaité dans un onglet Chrome, clique sur l’icône G.E.N.I.S — Chrome Bridge, choisis cet onglet GENIS, puis lance l’affichage. Les fenêtres et onglets se pilotent depuis la bande au-dessus.'
        : 'Télécharge le dépôt G.E.N.I.S, ouvre chrome://extensions, active le mode développeur et charge le dossier chrome-extension. Recharge ensuite GENIS dans un onglet Chrome classique.',
      h('a', { class: 'btn primary', href: 'https://github.com/sopp24/G.E.N.I.S/tree/main/chrome-extension', target: '_blank', rel: 'noopener noreferrer' }, 'Instructions et extension Chrome'));
  }
  function resolve(input, mode) { const s = String(input || '').trim(); if (!s) return { ok: false, reason: 'Entrez une adresse ou des mots à chercher.' }; return safeWebUrl(looksLikeUrl(s) || /^https?:\/\//i.test(s) ? s : mode === 'reader' ? searchTarget(s).url : googleSearch(s), { origin: here }); }
  async function go(input, { mode, activate = false } = {}) {
    const v = resolve(input, mode); if (!v.ok) { toast(v.reason, 'warn'); return false; }
    if (v.sameOrigin) { toast('Cette adresse appartient à G.E.N.I.S. : elle n’est jamais ouverte dans une fenêtre web.', 'warn'); return false; }
    st.url = v.url; st.title = ''; st.mode = mode || 'page'; addr.value = v.url; api.setTitle?.(prettyUrl(v.url)); modeBtn.setAttribute('aria-pressed', String(st.mode === 'reader'));
    const my = ++st.n;
    if (st.mode === 'page') {
      await waitReady(600); if (my !== st.n) return true;
      if (chromeState.connected) {
        bridge('show');
        bridge('navigate', { url: st.url });
        view.querySelector('.web-msg')?.remove();
      } else if (chromeState.windows) {
        try { await openInChromeWindow(st.url); hint.hidden = true; message('Ouvert dans Chrome', `${v.host} — ${GOOGLE_NOTE}`); }
        catch (e) { message('Ouverture impossible', e.message, h('button', { type: 'button', class: 'btn', onclick: () => openInChrome() }, icon('external'), ' Ouvrir dans un onglet')); return false; }
      } else {
        api.setMeta?.(v.host); chromeReady();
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
      message('Lecture impossible', e.message || 'Cette page ne peut pas être lue.', h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn', onclick: () => go(st.url, { activate: true }) }, 'Ouvrir dans Chrome')));
      return false;
    }
  }
  if (props.url) go(props.url, { mode: props.reader ? 'reader' : undefined }); else { idle(); addr.focus(); }
  return {
    navigate: (u, o) => go(u, o), info: () => ({ url: st.url, mode: st.mode, title: st.title, chromeWindows: st.windows.length }),
    newTab: u => newTab(u), newWindow: u => newWindow(u),
    sense: { drag(dx, dy) { view.scrollTop -= dy; } },
    destroy() { st.n++; bridge('stop'); for (const p of pending.values()) clearTimeout(p.t); pending.clear(); body.removeEventListener('pointerdown', activateChromeSurface, true); globalThis.removeEventListener('message', onBridgeMessage); view.replaceChildren(); } // coupe l'aperçu en direct ; les fenêtres Chrome restent ouvertes
  };
}
