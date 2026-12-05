/* G.E.N.I.S Desktop — processus principal Electron.
   Charge G.E.N.I.S en ligne (le verrou SOPP Agents reste actif) et lui donne un vrai navigateur intégré : les fenêtres « Page web » de l'Atelier
   affichent les sites dans des balises <webview> (moteur Chromium complet, sans les interdictions d'affichage dans un cadre).
   Les sites tournent dans une session séparée et PERSISTANTE (`persist:genis-web`) : une connexion à un compte Google y reste mémorisée d'un lancement
   à l'autre, sans jamais partager le stockage de G.E.N.I.S. Les pages web n'ont ni Node.js ni accès au préchargement de G.E.N.I.S. */
import { app, BrowserWindow, Menu, session, shell, clipboard, ipcMain } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const START_URL = process.env.GENIS_URL || 'https://sopp24.github.io/G.E.N.I.S/';
const WEB_PARTITION = 'persist:genis-web';
const isMac = process.platform === 'darwin';
// Fenêtres de connexion (OAuth) ouvertes par G.E.N.I.S : elles doivent rester de vraies fenêtres liées à G.E.N.I.S (window.opener).
const POPUP_HOSTS = /(^|\.)(accounts\.google\.com|workers\.dev|login\.microsoftonline\.com|connect\.deezer\.com)$/i;
const startOrigin = (() => { try { return new URL(START_URL).origin; } catch { return ''; } })();
const isLocalStart = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(startOrigin);

/** Pages de confiance pour la fenêtre principale : G.E.N.I.S et SOPP Agents (déverrouillage), ou le serveur local de développement. */
function isTrusted(raw) {
  try {
    const u = new URL(raw);
    if (u.origin === 'https://sopp24.github.io' && /^\/(G\.E\.N\.I\.S|SOPP-agents)(\/|$)/i.test(u.pathname)) return true;
    return isLocalStart && u.origin === startOrigin;
  } catch { return false; }
}
const isWeb = u => /^https?:\/\//i.test(String(u || ''));
const isGenisPage = wc => !!wc && !wc.isDestroyed() && isTrusted(wc.getURL());
function openOutside(url) { if (/^(https?:|mailto:|tel:)/i.test(String(url || ''))) shell.openExternal(url).catch(() => {}); }

let mainWin = null;

/* ---------- Sessions et autorisations ---------- */
const GENIS_PERMS = new Set(['media', 'notifications', 'geolocation', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'speaker-selection', 'display-capture']);
const WEB_PERMS = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock']); // micro, caméra, position… refusés aux sites
function wireSessions() {
  // Agent utilisateur Chrome standard (sans « Electron ») : certains sites, dont la connexion Google, refusent sinon les navigateurs intégrés.
  const ua = app.userAgentFallback.replace(/\s(?:Electron|genis-desktop|G\.E\.N\.I\.S)\/\S+/gi, '');
  app.userAgentFallback = ua;
  const genis = session.defaultSession, web = session.fromPartition(WEB_PARTITION);
  web.setUserAgent(ua);
  genis.setPermissionRequestHandler((wc, perm, cb, d) => cb(GENIS_PERMS.has(perm) && isTrusted(d?.requestingUrl || wc?.getURL())));
  genis.setPermissionCheckHandler((wc, perm, origin) => GENIS_PERMS.has(perm) && isTrusted(origin || wc?.getURL()));
  web.setPermissionRequestHandler((wc, perm, cb) => cb(WEB_PERMS.has(perm)));
  web.setPermissionCheckHandler((wc, perm) => WEB_PERMS.has(perm));
  for (const s of [genis, web]) s.setDevicePermissionHandler(() => false);
}

/* ---------- Pages web intégrées (<webview>) ---------- */
function wireGuest(wc) {
  const host = () => (wc.hostWebContents && !wc.hostWebContents.isDestroyed() ? wc.hostWebContents : null);
  const toHost = (channel, data) => host()?.send(channel, { ...data, from: wc.id });
  wc.setWindowOpenHandler(({ url, disposition }) => {
    if (!isWeb(url)) { openOutside(url); return { action: 'deny' }; }
    // Fenêtre surgissante demandée par le site (connexion « avec Google », paiement…) : vraie petite fenêtre, liée à la page qui l'a ouverte.
    if (disposition === 'new-window') return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 700, autoHideMenuBar: true, parent: mainWin || undefined, backgroundColor: '#ffffff', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } } };
    toHost('genis-web:popup', { url, background: disposition === 'background-tab' }); // lien « nouvel onglet » : onglet dans la même fenêtre G.E.N.I.S
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => { if (!isWeb(url) && !/^about:/i.test(url)) { e.preventDefault(); openOutside(url); } });
  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const mod = isMac ? input.meta : input.control, k = String(input.key || '').toLowerCase(), nh = wc.navigationHistory;
    if (mod && !input.shift && !input.alt && ['t', 'w', 'l'].includes(k)) { e.preventDefault(); toHost('genis-web:shortcut', { key: k }); }
    else if ((mod && !input.shift && k === 'r') || input.key === 'F5') { e.preventDefault(); wc.reload(); }
    else if (input.alt && !mod && input.key === 'ArrowLeft') { e.preventDefault(); if (nh.canGoBack()) nh.goBack(); }
    else if (input.alt && !mod && input.key === 'ArrowRight') { e.preventDefault(); if (nh.canGoForward()) nh.goForward(); }
  });
  wc.on('context-menu', (_, p) => {
    const nh = wc.navigationHistory, t = [], sep = { type: 'separator' };
    if (isWeb(p.linkURL)) t.push({ label: 'Ouvrir le lien dans un nouvel onglet', click: () => toHost('genis-web:popup', { url: p.linkURL, background: true }) }, { label: 'Copier l’adresse du lien', click: () => clipboard.writeText(p.linkURL) }, sep);
    if (p.mediaType === 'image' && isWeb(p.srcURL)) t.push({ label: 'Ouvrir l’image dans un nouvel onglet', click: () => toHost('genis-web:popup', { url: p.srcURL, background: true }) }, { label: 'Copier l’image', click: () => wc.copyImageAt(p.x, p.y) }, sep);
    if (p.isEditable) t.push({ role: 'undo', label: 'Annuler' }, { role: 'redo', label: 'Rétablir' }, sep, { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' }, sep);
    else if (p.selectionText?.trim()) { const q = p.selectionText.trim().slice(0, 120); t.push({ role: 'copy', label: 'Copier' }, { label: `Rechercher « ${q.length > 30 ? q.slice(0, 30) + '…' : q} » sur Google`, click: () => toHost('genis-web:popup', { url: `https://www.google.com/search?q=${encodeURIComponent(q)}`, background: false }) }, sep); }
    t.push({ label: 'Précédent', enabled: nh.canGoBack(), click: () => nh.goBack() }, { label: 'Suivant', enabled: nh.canGoForward(), click: () => nh.goForward() }, { label: 'Actualiser', click: () => wc.reload() });
    if (!app.isPackaged) t.push(sep, { label: 'Inspecter l’élément', click: () => wc.inspectElement(p.x, p.y) });
    Menu.buildFromTemplate(t).popup();
  });
}

/* ---------- Fenêtre principale ---------- */
function createWindow() {
  mainWin = new BrowserWindow({
    width: 1440, height: 900, minWidth: 820, minHeight: 560, title: 'G.E.N.I.S', backgroundColor: '#05090c', autoHideMenuBar: true, show: false,
    icon: path.join(HERE, 'icon.png'),
    webPreferences: { preload: path.join(HERE, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: true, spellcheck: true, additionalArguments: [`--genis-desktop=${app.getVersion()}`] }
  });
  const wc = mainWin.webContents;
  mainWin.once('ready-to-show', () => mainWin.show());
  mainWin.on('closed', () => { mainWin = null; });
  wc.on('will-navigate', (e, url) => { if (!isTrusted(url)) { e.preventDefault(); if (isWeb(url)) wc.send('genis-web:new-tab', { url }); else openOutside(url); } });
  wc.setWindowOpenHandler(({ url }) => {
    if (isTrusted(url)) { mainWin.loadURL(url); return { action: 'deny' }; }
    if (!isWeb(url)) { openOutside(url); return { action: 'deny' }; }
    let host = ''; try { host = new URL(url).hostname; } catch {}
    if (POPUP_HOSTS.test(host)) return { action: 'allow', overrideBrowserWindowOptions: { width: 560, height: 720, autoHideMenuBar: true, parent: mainWin, backgroundColor: '#ffffff', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } } };
    wc.send('genis-web:new-tab', { url }); // toute autre page : onglet du navigateur intégré de G.E.N.I.S
    return { action: 'deny' };
  });
  // Seule une page G.E.N.I.S peut créer une <webview>, toujours sans Node, sans préchargement, dans la session web séparée.
  wc.on('will-attach-webview', (e, prefs, params) => {
    const src = params.src || 'about:blank';
    if (!isGenisPage(wc) || !(isWeb(src) || src === 'about:blank')) { e.preventDefault(); return; }
    delete prefs.preload; delete prefs.preloadURL;
    Object.assign(prefs, { nodeIntegration: false, nodeIntegrationInSubFrames: false, contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false, partition: WEB_PARTITION });
    params.partition = WEB_PARTITION;
  });
  mainWin.loadURL(START_URL);
}

function buildMenu() {
  const sep = { type: 'separator' };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'Fichier', submenu: [isMac ? { role: 'hide', label: 'Masquer G.E.N.I.S' } : { role: 'quit', label: 'Quitter' }] },
    { label: 'Édition', submenu: [{ role: 'undo', label: 'Annuler' }, { role: 'redo', label: 'Rétablir' }, sep, { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' }] },
    { label: 'Affichage', submenu: [{ label: 'Recharger G.E.N.I.S', accelerator: 'CmdOrCtrl+Shift+R', click: () => mainWin?.webContents.reload() }, { role: 'toggleDevTools', label: 'Outils de développement' }, sep, { role: 'resetZoom', label: 'Taille réelle' }, { role: 'zoomIn', label: 'Zoom avant' }, { role: 'zoomOut', label: 'Zoom arrière' }, sep, { role: 'togglefullscreen', label: 'Plein écran' }] },
    { label: 'Fenêtre', submenu: [{ role: 'minimize', label: 'Réduire' }, ...(isMac ? [{ role: 'zoom', label: 'Zoom' }, { role: 'front', label: 'Tout ramener au premier plan' }] : [])] }
  ]));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (mainWin) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); } });
  app.on('web-contents-created', (_, contents) => { if (contents.getType() === 'webview') wireGuest(contents); });
  ipcMain.on('genis-web:external', (e, url) => { if (isGenisPage(e.sender) && isWeb(url)) openOutside(url); });
  app.whenReady().then(() => {
    wireSessions(); buildMenu(); createWindow();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
  });
  app.on('window-all-closed', () => { if (!isMac) app.quit(); });
}
