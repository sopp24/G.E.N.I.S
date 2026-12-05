/* G.E.N.I.S Desktop — préchargement de la fenêtre principale (isolé, sans Node pour la page).
   Expose à G.E.N.I.S un objet minimal `genisDesktop` : savoir qu'il tourne dans l'application de bureau (navigateur intégré disponible)
   et recevoir les demandes d'ouverture d'onglet (liens « nouvel onglet » des sites, pages ouvertes par G.E.N.I.S). Rien d'autre. */
const { contextBridge, ipcRenderer } = require('electron');

const arg = process.argv.find(a => a.startsWith('--genis-desktop='));
const version = arg ? arg.split('=')[1] : '';
const listeners = { open: new Set(), popup: new Set(), shortcut: new Set() };
const emit = (set, value) => { for (const fn of set) { try { fn(value); } catch (e) { console.error('[G.E.N.I.S Desktop]', e); } } };
const subscribe = set => fn => { if (typeof fn !== 'function') return () => {}; set.add(fn); return () => { set.delete(fn); }; };
function openUrl(url) {
  const u = String(url || '');
  if (!/^https?:\/\//i.test(u)) return false;
  if (listeners.open.size) emit(listeners.open, u); else ipcRenderer.send('genis-web:external', u);
  return true;
}

ipcRenderer.on('genis-web:new-tab', (_, d) => { openUrl(d?.url); });
ipcRenderer.on('genis-web:popup', (_, d) => emit(listeners.popup, { url: String(d?.url || ''), from: Number(d?.from), background: !!d?.background }));
ipcRenderer.on('genis-web:shortcut', (_, d) => emit(listeners.shortcut, { key: String(d?.key || ''), from: Number(d?.from) }));

contextBridge.exposeInMainWorld('genisDesktop', Object.freeze({
  version,
  webview: true,
  partition: 'persist:genis-web',
  openUrl,
  openExternal: url => { const u = String(url || ''); if (/^https?:\/\//i.test(u)) ipcRenderer.send('genis-web:external', u); },
  onOpenUrl: subscribe(listeners.open),
  onPopup: subscribe(listeners.popup),
  onShortcut: subscribe(listeners.shortcut)
}));
