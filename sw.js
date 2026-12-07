/* G.E.N.I.S — service worker : coque applicative hors ligne, mises à jour propres, notifications.
   Jamais de cache pour la passerelle ni pour les API : seuls les fichiers de l'application sont mis en cache. Les bibliothèques auto-hébergées (vendor-*, modèles GLB de models/,
   moteurs WebAssembly : plusieurs dizaines de Mo) ne sont PAS préchargées : elles sont mises en cache à leur première utilisation (Atelier 3D, SENSE, lecture de PDF…).
   Pare-feu : les requêtes de télémétrie connues (odml.pa.googleapis.com, utilisée par défaut par MediaPipe) sont bloquées ici en plus du correctif du fichier vendor.
   Hors ligne, fonctionnent : interface, historique, mémoire, automatisations, minuteurs, calculs. Ne fonctionnent pas : IA, météo, cartes, musique, actualités. */
const VERSION = 'genis-v4.17.0', LIB = 'genis-lib-2'; // LIB : à changer uniquement quand les fichiers vendor-* changent (npm run vendor)
const SHELL = ["./", "index.html", "styles.css", "manifest.webmanifest", "favicon.svg", "genis-192.png", "genis-512.png", "apple-touch-icon.png", "agents.js", "app.js", "atelier.js", "audio.js", "automations.js", "brain.js", "cards.js", "connector-booking.js", "connector-deezer.js", "connector-files.js", "connector-genis.js", "connector-google.js", "connector-knowledge.js", "connector-maps.js", "connector-media.js", "connector-shopping.js", "connector-sopp.js", "connector-studio.js", "connector-system.js", "connector-travel.js", "connector-weather.js", "connector-web.js", "connectors-prepared.js", "connectors.js", "datetime-fr.js", "executor.js", "ferrofluid.js", "files.js", "findings.js", "gateway.js", "geo.js", "gestures.js", "holo.js", "magic.js", "hud.js", "legacy.js", "memory.js", "modals.js", "model-edit.js", "model-editor.js", "model-spec.js", "model-view.js", "modeler.js", "nlu-local.js", "notifications.js", "panels.js", "permissions.js", "plotter.js", "report.js", "scheduler.js", "security.js", "sense.js", "services.js", "sopp-gate.js", "spaces.js", "storage.js", "strong-auth.js", "tts.js", "ui.js", "util.js", "vault.js", "voice.js", "waveform.js", "web-read.js", "web-url.js", "webview.js", "windows.js"];
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(VERSION);
  await Promise.all(SHELL.map(async u => { const r = await fetch(new Request(u, { cache: 'reload' })); if (!r.ok) throw new Error(u); await c.put(u, r); }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('genis-') && !k.startsWith(VERSION) && k !== LIB) await caches.delete(k);
  await self.clients.claim();
})()));
const BLOCKED = /(^|\.)odml\.pa\.googleapis\.com$/i;
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (BLOCKED.test(url.hostname)) { e.respondWith(new Response(null, { status: 204 })); return; }
  if (req.method !== 'GET') return;
  if (url.origin === location.origin) {
    if (req.mode === 'navigate') { e.respondWith(fetch(req).then(r => { if (r.ok) caches.open(VERSION).then(c => c.put('index.html', r.clone())); return r; }).catch(() => caches.match('index.html'))); return; }
    // Bibliothèques lourdes (fixées par version) : cache d'abord, sans retéléchargement en arrière-plan.
    if (/\/(vendor-[\w.-]+|tesseract-core-[\w.-]+|\w+\.traineddata)$/.test(url.pathname)) { e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok && r.status === 200) { const copy = r.clone(); e.waitUntil(caches.open(LIB).then(c => c.put(req, copy))); } return r; }))); return; }
    e.respondWith(caches.match(req).then(hit => { const net = fetch(req).then(r => { if (r.ok) caches.open(VERSION).then(c => c.put(req, r.clone())); return r; }).catch(() => hit); return hit || net; }));
    return;
  }
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => (cs.length ? cs[0].focus() : self.clients.openWindow('./')))); });
self.addEventListener('push', e => { let d = {}; try { d = e.data.json(); } catch {} e.waitUntil(self.registration.showNotification(d.title || 'G.E.N.I.S', { body: d.body || '', icon: 'genis-192.png', tag: d.tag })); });
