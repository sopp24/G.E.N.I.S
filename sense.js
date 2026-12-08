/* G.E.N.I.S — SENSE mode : piloter l'interface avec les mains, par la webcam. Entièrement FACULTATIF : souris, clavier, tactile et voix fonctionnent toujours.
   Vie privée : la caméra ne s'allume JAMAIS sans un geste explicite (bouton, menu ou commande vocale suivie d'un clic), un indicateur reste visible tant
   qu'elle est active, les images ne sont NI enregistrées NI envoyées : elles sont analysées sur l'appareil par MediaPipe (WebAssembly auto-hébergé, télémétrie
   d'usage neutralisée). Seuls 21 points par main sont calculés, puis oubliés à l'image suivante. Quitter l'onglet coupe la caméra.
   Sécurité : un geste ne peut jamais valider une action sensible (niveau 4 = clavier ou écran réels) ; les confirmations importantes exigent un pincement
   maintenu 1,5 s, avec jauge visible. */
import { h, bus, toast, clamp, icon } from './util.js';
import { getSettings, patchSettings } from './storage.js';
import { GestureEngine, DEFAULT_CALIBRATION, DEFAULT_ZONE, Dwell, swipeSuggestions } from './gestures.js';
import { modal } from './modals.js';
import { playCue } from './audio.js';
import { senseTarget, senseMove, senseSize, listWindows, focusWindow, arrange } from './windows.js';
import { live } from './hud.js';

export const GUARD_MS = 1500;
const S = { gen: 0, detects: 0, delegate: '', tuned: false, state: 'off', stream: null, video: null, lm: null, engine: null, raf: 0, vfc: 0, lastTs: 0, cursor: null, secondaryCursor: null, disp: null, dispHands: {}, handCursors: null, press: null, menu: null, preview: null, previewCv: null, previewPosition: null, hover: null, magnet: null, aimCursor: null, keyboard: null, frame: 0, detectMs: 0, hands: 0, calib: null, overlay: null, startedAt: 0, hintZoom: false, cb: {} };
const base = () => new URL('./', location.href).href;
let lastState = 'off';
const emit = () => { live.sense = S.state; bus.emit('sense', { state: S.state, hands: S.hands }); if (S.state !== lastState) { lastState = S.state; bus.emit('sense:state', S.state); } };
export const senseState = () => S.state;
export const senseActive = () => S.state !== 'off' && S.state !== 'error';
export function initSense(callbacks = {}) {
  S.cb = callbacks;
  addEventListener('resize', () => {
    S.engine?.setViewport(innerWidth, innerHeight);
    if (S.preview && S.previewPosition) placePreview(S.previewPosition.left, S.previewPosition.top);
  });
  document.addEventListener('visibilitychange', onVisibility);
  addEventListener('pagehide', () => stopCamera());
}

/* ---------- Compatibilité : expliquer précisément, ne jamais simuler ---------- */
export function senseSupport() {
  if (!globalThis.isSecureContext) return { ok: false, why: 'La caméra n’est accessible qu’en HTTPS (ou sur localhost). Ouvrez G.E.N.I.S depuis son adresse https.' };
  if (!navigator.mediaDevices?.getUserMedia) return { ok: false, why: 'Ce navigateur ne donne pas accès à la caméra (getUserMedia absent).' };
  if (typeof WebAssembly !== 'object') return { ok: false, why: 'WebAssembly est indisponible : la détection des mains ne peut pas tourner sur cet appareil.' };
  const framed = (() => { try { return globalThis.top !== globalThis.self; } catch { return true; } })();
  const fp = document.permissionsPolicy || document.featurePolicy;
  if (framed && fp?.allowsFeature && !fp.allowsFeature('camera')) return { ok: false, why: 'G.E.N.I.S est affiché dans un cadre intégré qui interdit la caméra (cas des aperçus et de certains environnements d’« artefacts »). Ouvrez l’application directement dans le navigateur, ou installez-la : le SENSE mode y fonctionnera.' };
  return { ok: true, framed };
}
const CAM_ERR = { NotAllowedError: 'Accès à la caméra refusé. Autorisez-le dans les réglages du site (icône à gauche de l’adresse), puis réactivez SENSE.', PermissionDeniedError: 'Accès à la caméra refusé.', NotFoundError: 'Aucune caméra détectée sur cet appareil.', DevicesNotFoundError: 'Aucune caméra détectée.', OverconstrainedError: 'La caméra ne prend pas en charge le format demandé.', NotReadableError: 'La caméra est déjà utilisée par une autre application, ou bloquée par le système.', TrackStartError: 'La caméra n’a pas pu démarrer.', SecurityError: 'La caméra est bloquée par la politique de sécurité de cette page.', AbortError: 'Le démarrage de la caméra a été interrompu.' };

/* ---------- Consentement ---------- */
function consent() {
  return new Promise(resolve => {
    let m; const done = v => { resolve(v); m.close(); };
    const remember = h('input', { type: 'checkbox', id: 'sense_rm' });
    m = modal(() => h('div', { class: 'modal-body sense-consent' }, h('p', { class: 'modal-sub' }, 'SENSE mode · Caméra'), h('h2', {}, 'Piloter G.E.N.I.S avec vos mains'),
      h('p', { class: 'lead' }, 'La webcam suit votre main pour déplacer un curseur : index levé pour pointer (immobile 0,7 s sur un bouton, il clique), pouce et index pincés pour cliquer, pincer-glisser pour déplacer, deux mains pour zoomer, main ouverte immobile pour le menu.'),
      h('ul', { class: 'bul' }, h('li', {}, 'Les images restent sur cet appareil : analysées localement, jamais enregistrées ni envoyées (aucun serveur, aucune IA en ligne).'), h('li', {}, 'Un indicateur « Caméra active » reste visible tant qu’elle est allumée ; elle se coupe si vous quittez l’onglet.'), h('li', {}, 'Un geste ne peut jamais valider une action sensible ; les confirmations importantes demandent un pincement maintenu.'), h('li', {}, 'Souris, clavier, écran tactile et voix continuent de fonctionner.')),
      h('label', { class: 'check' }, remember, h('span', {}, 'Ne plus afficher cette explication (la caméra restera à activer vous-même à chaque fois)')),
      h('div', { class: 'modal-actions' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => done(false) }, 'Annuler'), h('button', { type: 'button', class: 'btn primary', autofocus: true, onclick: () => { if (remember.checked) patchSettings({ senseConsent: Date.now() }); done(true); } }, 'Activer la caméra'))), { label: 'Activer le SENSE mode', onClose: () => resolve(false) });
  });
}

/* ---------- Démarrage ---------- */
function bootOverlay() {
  const steps = { cam: h('li', {}, h('i'), 'Caméra'), model: h('li', {}, h('i'), 'Modèle de vision (local)'), calib: h('li', {}, h('i'), 'Calibration') }, pct = h('b', {}, '');
  const el = h('div', { class: 'sense-boot', role: 'status', 'aria-live': 'polite' }, h('div', { class: 'sense-boot-ring' }, h('span', {}, 'SENSE')), h('ol', {}, Object.values(steps)), pct);
  document.body.append(el);
  return { set(k, st, txt) { steps[k].dataset.s = st; if (txt) steps[k].lastChild.textContent = txt; }, progress(p) { pct.textContent = p == null ? '' : `${Math.round(p * 100)} %`; }, close() { el.classList.add('out'); setTimeout(() => el.remove(), 360); } };
}
/* Lit tout le flux, quelle que soit la taille annoncée : Content-Length peut être celle de la version compressée (gzip/br),
   plus petite que les données reçues. L'ancienne version s'arrêtait alors en cours de route et rendait un fichier tronqué. */
async function fetchBytes(url, onProgress, { reload = false } = {}) {
  const r = await fetch(url, reload ? { cache: 'reload' } : undefined); if (!r.ok) throw new Error(`Fichier ${url.split('/').pop()} introuvable (${r.status}).`);
  const total = +r.headers.get('content-length') || 0; if (!r.body) return new Uint8Array(await r.arrayBuffer());
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; if (total) onProgress?.(Math.min(1, n / total)); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
/* Le modèle MediaPipe (.task) est une archive zip : on vérifie la présence de sa fin de répertoire (EOCD) avant de le donner au moteur. */
function isZip(b) {
  if (!b || b.length < 22) return false;
  for (let i = b.length - 22, end = Math.max(0, b.length - 65557); i >= end; i--) if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 5 && b[i + 3] === 6) return true;
  return false;
}
/* Copie corrompue (cache du service worker, téléchargement interrompu…) : on la purge et on retélécharge une fois depuis le réseau. */
async function loadModel(url, onProgress) {
  const m = await fetchBytes(url, onProgress); if (isZip(m)) return m;
  console.warn(`[SENSE] modèle de vision invalide (${m.length} octets) : purge du cache et nouveau téléchargement`);
  try { for (const k of await caches.keys()) if (k.startsWith('genis-')) await (await caches.open(k)).delete(url); } catch {}
  const again = await fetchBytes(url, onProgress, { reload: true }); if (isZip(again)) return again;
  throw new Error(`le fichier du modèle (vendor-hand-landmarker.task) reçu est incomplet ou corrompu (${again.length} octets au lieu de 7 819 105). Rechargez la page ; si le problème persiste, vérifiez que ce fichier est bien publié tel quel sur le site.`);
}
async function createLandmarker(boot) {
  const { HandLandmarker } = await import('./vendor-mediapipe.js');
  const b = base(), wasm = new URL('vendor-mediapipe.wasm', b).href;
  let p1 = 0, p2 = 0; const prog = () => boot.progress(p1 * 0.65 + p2 * 0.35);
  const [model] = await Promise.all([loadModel(new URL('vendor-hand-landmarker.task', b).href, p => { p2 = p; prog(); }), fetchBytes(wasm, p => { p1 = p; prog(); }).catch(() => null)]); // pré-chargement du moteur (mis en cache), avec progression
  const opts = d => ({ baseOptions: { modelAssetBuffer: model, delegate: d }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.4 }); // suivi tenace : une main déjà trouvée est suivie plutôt que redétectée (plus rapide, moins de pertes)
  const fileset = { wasmLoaderPath: new URL('vendor-mediapipe-wasm.js', b).href, wasmBinaryPath: wasm };
  S.makeCpu = () => HandLandmarker.createFromOptions(fileset, opts('CPU')); // repli si le GPU s'avère lent (pilote logiciel, carte graphique faible)
  try { const lm = await HandLandmarker.createFromOptions(fileset, opts('GPU')); S.delegate = 'GPU'; return lm; } catch (e) { console.warn('[SENSE] GPU indisponible, repli sur le processeur', e); S.delegate = 'CPU'; return S.makeCpu(); }
}
/* Choix automatique du moteur : si le GPU met plus de 60 ms par image, on mesure le processeur et on garde le plus rapide. */
async function tuneDelegate() {
  if (S.delegate !== 'GPU' || S.tuned || !S.makeCpu) return; S.tuned = true;
  try {
    const cpu = await S.makeCpu(), v = S.video; let total = 0, n = 0;
    for (let i = 0; i < 8 && v?.readyState >= 2; i++) { await new Promise(r => setTimeout(r, 30)); let ts = performance.now(); if (ts <= S.lastTs) ts = S.lastTs + 1; S.lastTs = ts; const t0 = performance.now(); cpu.detectForVideo(v, ts); total += performance.now() - t0; n++; }
    const cpuMs = n ? total / n : Infinity;
    if (cpuMs < S.detectMs * 0.8 && senseActive()) { const old = S.lm; S.lm = cpu; S.delegate = 'CPU'; S.detectMs = cpuMs; try { old.close(); } catch {} console.info(`[SENSE] processeur retenu (${Math.round(cpuMs)} ms/image)`); }
    else cpu.close();
  } catch (e) { console.warn('[SENSE] comparaison des moteurs impossible', e); }
}
async function startCamera(gen = S.gen) {
  const touchDevice = globalThis.matchMedia?.('(pointer: coarse)').matches || false;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: touchDevice ? 30 : 60, max: 60 } } }); // cadence adaptée au mobile pour limiter chauffe et batterie ; 60 i/s restent possibles
  if (gen !== S.gen) { stream.getTracks().forEach(t => t.stop()); throw Object.assign(new Error('Annulé.'), { name: 'Cancelled' }); } // désactivé pendant la demande : la caméra est rendue aussitôt
  if (!S.video) { S.video = h('video', { class: 'sense-video', playsinline: true, muted: true, autoplay: true, 'aria-label': 'Aperçu de la caméra (local)', disablepictureinpicture: true }); S.video.muted = true; }
  S.video.srcObject = stream; S.stream = stream; await S.video.play().catch(() => {});
  stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (senseActive()) { toast('La caméra a été coupée par le système.', 'warn'); disableSense(); } });
  return stream;
}
function stopCamera() { cancelLoop(); S.stream?.getTracks().forEach(t => t.stop()); S.stream = null; if (S.video) S.video.srcObject = null; }
function onVisibility() { if (!senseActive()) return; if (document.hidden) { stopCamera(); S.suspended = true; } else if (S.suspended) { S.suspended = false; const gen = S.gen; startCamera(gen).then(() => { if (gen === S.gen) loop(); }).catch(e => { if (e?.name !== 'Cancelled') { toast(CAM_ERR[e?.name] || 'La caméra n’a pas pu redémarrer.', 'warn'); disableSense(); } }); } }

/** Active SENSE, toujours à la suite d'une action de l'utilisateur. `forceConsent` : demande déclenchée par la voix, l'IA ou un lien
    (jamais un clic direct) → la fenêtre de consentement s'affiche systématiquement et seul un vrai clic allume la caméra. */
export async function enableSense({ forceConsent = false } = {}) {
  if (senseActive() || S.state === 'starting') return;
  const sup = senseSupport(); if (!sup.ok) { S.state = 'error'; emit(); modalInfo('SENSE mode indisponible', sup.why); S.state = 'off'; emit(); return; }
  if ((forceConsent || !getSettings().senseConsent) && !(await consent())) return;
  S.state = 'starting'; emit(); const boot = bootOverlay(), gen = ++S.gen, cancelled = () => gen !== S.gen;
  try {
    boot.set('cam', 'run'); await startCamera(gen); boot.set('cam', 'ok', 'Caméra active (image analysée localement)');
    boot.set('model', 'run'); const lm = S.lm || await createLandmarker(boot);
    if (cancelled()) { try { lm.close(); } catch {} boot.close(); return; } // SENSE coupé pendant le chargement : on n'allume rien
    S.lm = lm; boot.progress(null); boot.set('model', 'ok', 'Modèle de vision chargé');
    S.engine = new GestureEngine(engineOpts()); S.engine.setViewport(innerWidth, innerHeight);
    buildCursor(); if (getSettings().sensePreview) showPreview(true);
    S.state = 'tracking'; S.startedAt = Date.now(); S.startedAtPerf = performance.now(); S.handHint = false; hideSystemCursor(true); document.documentElement.dataset.sense = 'on'; emit(); loop();
    if (!getSettings().senseCalibration) { boot.set('calib', 'run'); boot.close(); await calibrate(); } else { boot.set('calib', 'ok', 'Calibration enregistrée'); setTimeout(() => boot.close(), 500); }
    toast('SENSE actif : levez l’index pour pointer, pincez pour cliquer. Main ouverte immobile : menu.', 'info'); S.cb.onChange?.(S.state);
  } catch (e) {
    boot.close(); if (cancelled() || e?.name === 'Cancelled') return;
    console.error('[SENSE]', e); const why = (e?.name === 'NotAllowedError' && senseSupport().framed ? 'La caméra a été refusée, probablement parce que G.E.N.I.S est affichée dans un cadre intégré (aperçu, « artefact »…) qui ne transmet pas l’autorisation. Ouvrez-la directement dans le navigateur ou installez-la. ' : '') + (CAM_ERR[e?.name] || (/wasm|WebAssembly|fetch|introuvable/i.test(e?.message || '') ? `Le moteur de vision n’a pas pu se charger : ${e.message}` : e?.message || 'Démarrage impossible.'));
    disableSense({ silent: true }); S.state = 'error'; emit(); modalInfo('SENSE mode : démarrage impossible', why); S.state = 'off'; emit();
  }
}
/* ---------- Pointeur système : masqué pendant SENSE ; il réapparaît dès qu'on touche vraiment au pavé tactile ou à la souris ---------- */
let sysTimer = 0, sysLast = null;
function showSystemCursorBriefly() { document.documentElement.classList.remove('sense-nocursor'); clearTimeout(sysTimer); sysTimer = setTimeout(() => { if (senseActive()) document.documentElement.classList.add('sense-nocursor'); }, 2500); }
function onRealPointer(e) {
  if (!e.isTrusted || !senseActive() || (e.pointerType && e.pointerType === 'touch')) return; // jamais pour les clics simulés par SENSE, ni pour l'écran tactile
  if (e.type === 'pointermove') { if (sysLast && Math.abs(e.clientX - sysLast.x) + Math.abs(e.clientY - sysLast.y) < 3) return; sysLast = { x: e.clientX, y: e.clientY }; } // ignore les micro-mouvements parasites
  showSystemCursorBriefly();
}
function hideSystemCursor(on) {
  clearTimeout(sysTimer); document.documentElement.classList.toggle('sense-nocursor', !!on); if (!on) sysLast = null;
  if (on && !hideSystemCursor.wired) { hideSystemCursor.wired = true; for (const t of ['pointermove', 'pointerdown', 'wheel']) addEventListener(t, onRealPointer, { passive: true, capture: true }); }
}
export function disableSense({ silent = false } = {}) {
  const was = S.state; S.gen++; releaseMousePress(S.press); S.press = null; hideSystemCursor(false); stopCamera(); closeMenu(); closeSenseKeyboard(); endCalibration(); clearHover();
  try { S.lm?.close(); } catch {} S.lm = null; S.engine = null; S.detects = 0; S.tuned = false; S.detectMs = 0; S.cursor?.remove(); S.secondaryCursor?.remove(); S.cursor = S.secondaryCursor = null; S.dwell = null; S.magnet = null; S.aimCursor = null; S.disp = null; S.dispHands = {}; S.handCursors = null; showPreview(false);
  S.state = 'off'; delete document.documentElement.dataset.sense; emit(); S.cb.onChange?.(S.state);
  if (!silent && was !== 'off') toast('SENSE désactivé : caméra coupée.', 'info');
}
export const toggleSense = () => (senseActive() || S.state === 'starting' ? disableSense() : enableSense());
function modalInfo(title, text) { let m; m = modal(() => h('div', { class: 'modal-body' }, h('h2', {}, title), h('p', { class: 'lead' }, text), h('div', { class: 'modal-actions' }, h('button', { type: 'button', class: 'btn primary', autofocus: true, onclick: () => m.close() }, 'Compris'))), { label: title }); }
function engineOpts(s = getSettings()) { return { mirror: s.senseMirror !== false, calibration: s.senseCalibration || DEFAULT_CALIBRATION, zone: DEFAULT_ZONE, smoothing: s.senseSmoothing, pinch: s.sensePinch, speed: s.senseSpeed, swipe: !!s.senseSwipe, twoHandZoom: s.senseTwoHandZoom !== false, pushPullZoom: !!s.sensePushPull, handedness: 'right' }; }
export function applySenseSettings() { if (S.engine) S.engine.apply(engineOpts()); const hidden = getSettings().senseCursor === false && S.state !== 'calibrating'; if (S.cursor) S.cursor.hidden = hidden; if (S.secondaryCursor) S.secondaryCursor.hidden = hidden; showPreview(senseActive() && !!getSettings().sensePreview); }
bus.on('settings', () => applySenseSettings());

/* ---------- Boucle de détection ---------- */
function cancelLoop() { cancelAnimationFrame(S.raf); S.raf = 0; if (S.vfc && S.video?.cancelVideoFrameCallback) S.video.cancelVideoFrameCallback(S.vfc); S.vfc = 0; }
function loop() {
  cancelLoop(); const v = S.video; if (!v || !S.lm) return;
  const step = () => {
    if (!senseActive() || !S.stream) return;
    S.frame++; const paused = S.state === 'paused', now = performance.now();
    // Au plus ~50 % du temps du fil principal pour la détection : sur un appareil lent, on saute des images plutôt que de figer l'interface.
    if (v.readyState >= 2 && (!paused || S.frame % 4 === 0) && now - (S.lastEnd || 0) >= Math.min(250, S.detectMs) && !S.tuning) {
      let ts = performance.now(); if (ts <= S.lastTs) ts = S.lastTs + 1; S.lastTs = ts;
      const t0 = performance.now(); let res = null; try { res = S.lm.detectForVideo(v, ts); } catch (e) { console.error('[SENSE] détection', e); }
      S.detectMs = S.detects++ ? S.detectMs * 0.9 + (performance.now() - t0) * 0.1 : performance.now() - t0; S.lastEnd = performance.now();
      if (S.delegate === 'GPU' && !S.tuned && ((S.detects >= 4 && S.detectMs > 150) || (S.detects >= 15 && S.detectMs > 60))) { S.tuning = true; tuneDelegate().finally(() => { S.tuning = false; }); }
      const hands = (res?.landmarks || []).map((lm, i) => ({ landmarks: lm, handedness: (res.handedness || res.handednesses)?.[i]?.[0]?.categoryName || '', score: (res.handedness || res.handednesses)?.[i]?.[0]?.score || 0 })).filter(x => x.score === 0 || x.score > 0.5);
      const out = S.engine.update(hands, ts, (v.videoWidth || 4) / (v.videoHeight || 3));
      if (out.hands !== S.hands) { S.hands = out.hands; emit(); }
      if (out.hands) S.lastHandAt = now; else if (S.state === 'tracking' && !S.handHint && now - (S.lastHandAt || S.startedAtPerf || now) > 7000) { S.handHint = true; toast('Aucune main détectée : levez la main face à la caméra, paume visible, à 40–80 cm, dans un endroit bien éclairé.', 'info'); }
      handle(out, paused); drawPreview(out.detectedHands || []);
    }
    S.vfc = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(step) : 0; if (!S.vfc) S.raf = requestAnimationFrame(step);
  };
  S.vfc = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(step) : 0; if (!S.vfc) S.raf = requestAnimationFrame(step);
  renderCursorLoop();
}

/* ---------- Curseur ---------- */
function makeSenseCursor(id, hand) {
  return h('div', { class: 'sense-cursor', id, 'aria-hidden': 'true', dataset: { st: 'lost', hand } },
    h('i', { class: 'sc-halo' }), h('i', { class: 'sc-ring' }), h('i', { class: 'sc-core' }), h('span', { class: 'sc-tip' }));
}
function buildCursor() {
  if (S.cursor) return;
  S.cursor = makeSenseCursor('senseCursor', 'left');
  S.secondaryCursor = makeSenseCursor('senseCursorRight', 'right');
  const hidden = getSettings().senseCursor === false;
  S.cursor.hidden = hidden; S.secondaryCursor.hidden = true;
  document.body.append(S.cursor, S.secondaryCursor);
}
let cursorRaf = 0, lastFrame = 0;
function renderCursorLoop() {
  cancelAnimationFrame(cursorRaf);
  const tick = now => {
    if (!S.cursor || !senseActive()) return;
    const dt = Math.min(0.05, (now - (lastFrame || now)) / 1000); lastFrame = now;
    const tracked = S.handCursors || {}, sides = ['left', 'right'].filter(side => tracked[side]?.visible);
    const settingHidden = getSettings().senseCursor === false;
    const draw = (node, cursor, side, magnet = false) => {
      if (!node) return;
      if (!cursor?.visible || settingHidden) { node.hidden = true; return; }
      node.hidden = false; node.dataset.hand = side;
      // anticipation désactivée près d'un contrôle et pendant un pincement afin de garder la cible exacte
      const lead = cursor.pinch || (magnet && S.magnet?.active) ? 0 : clamp((now - (cursor.at || now)) / 1000 + 0.016, 0, 0.07);
      const px = clamp(cursor.x + (cursor.vx || 0) * lead * 0.85, 0, innerWidth);
      const py = clamp(cursor.y + (cursor.vy || 0) * lead * 0.85, 0, innerHeight);
      const disp = S.dispHands[side] ||= { x: px, y: py }, k = 1 - Math.exp(-dt * 40);
      disp.x += (px - disp.x) * k; disp.y += (py - disp.y) * k;
      node.style.transform = `translate3d(${disp.x.toFixed(1)}px, ${disp.y.toFixed(1)}px, 0)`;
    };
    if (sides.length >= 2) {
      // En suivi à deux mains, chaque repère reste au bout de son propre index.
      draw(S.cursor, tracked.left, 'left');
      draw(S.secondaryCursor, tracked.right, 'right');
    } else {
      const cursor = S.aimCursor || S.engine?.s.cursor;
      const side = cursor?.side || sides[0] || 'left';
      draw(side === 'right' ? S.secondaryCursor : S.cursor, cursor, side, true);
      if (side === 'right') { if (S.cursor) S.cursor.hidden = true; }
      else if (S.secondaryCursor) S.secondaryCursor.hidden = true;
    }
    cursorRaf = requestAnimationFrame(tick);
  };
  cursorRaf = requestAnimationFrame(tick);
}
function setCursor(st, p = 0, tip = '') {
  for (const node of [S.cursor, S.secondaryCursor]) {
    if (!node) continue;
    node.dataset.st = st; node.style.setProperty('--p', String(clamp(p, 0, 1)));
    const t = node.lastChild, side = node.dataset.hand;
    const label = tip || (side === 'right' ? 'MAIN DROITE' : 'MAIN GAUCHE');
    if (t.textContent !== label) t.textContent = label;
  }
}
function pulse(kind = 'click') {
  const node = S.aimCursor?.side === 'right' ? S.secondaryCursor : S.cursor;
  if (!node) return;
  node.classList.remove('fx-click', 'fx-ok', 'fx-no'); void node.offsetWidth; node.classList.add(`fx-${kind}`); tick(kind);
}
function tick(kind) { const s = getSettings(); if (!s.senseSound) return; playCue(kind === 'no' ? 'reject' : kind === 'ok' ? 'accept' : 'tap', s.volume); }

/* ---------- Cibles ---------- */
const INTERACTIVE = 'button, a[href], input, select, textarea, summary, label, [role="button"], [role="switch"], [role="tab"], [tabindex]:not([tabindex="-1"]), .hwin-bar, .hwin-resize, .m3d-stage canvas, .plot-cv';
function elementAt(x, y) { const el = document.elementFromPoint(x, y); return el && !el.closest('.sense-cursor, .sense-preview') ? el : null; }
function interactiveAt(x, y) { const el = elementAt(x, y); return el?.closest(INTERACTIVE) || null; }
function clearHover() { S.hover?.classList.remove('sense-hover'); S.hover = null; }
function setHover(el) { if (el === S.hover) return; clearHover(); if (el && getSettings().senseHighlight !== false) { el.classList.add('sense-hover'); S.hover = el; } }
/** Éléments dont l'activation par geste exige un pincement maintenu (confirmations, suppressions, effacement). */
export function isGuarded(el) { const b = el?.closest?.('button, a, [role="button"]'); return !!el?.closest?.('[data-sense-guard], .modal .btn.primary, .modal .btn.danger, .btn.danger') || !!b?.querySelector?.('use[href="#i-trash"]'); } // + toute icône « corbeille »
const isPad = el => !!el?.closest('.pad, .modal-body.strong');
/* Le pincement reproduit un appui souris : bouton enfoncé dès le pincement, relâché à l'ouverture des doigts. */
function dispatchMouseLike(el, phase, x, y, pointer = true) {
  if (!el?.dispatchEvent) return;
  const down = phase === 'down', up = phase === 'up', buttons = down || phase === 'move' ? 1 : 0;
  const init = { bubbles: true, cancelable: true, composed: true, view: globalThis, clientX: x, clientY: y, button: 0, buttons, detail: phase === 'move' ? 0 : 1 };
  if (pointer && typeof PointerEvent === 'function') el.dispatchEvent(new PointerEvent(`pointer${phase}`, { ...init, pointerId: 1, pointerType: 'mouse', isPrimary: true, pressure: buttons ? 0.5 : 0 }));
  el.dispatchEvent(new MouseEvent(down ? 'mousedown' : up ? 'mouseup' : 'mousemove', init));
}
function beginMousePress(p) {
  const el = p?.raw || p?.el;
  if (!el?.isConnected || p.mouseDown || isPad(el)) return;
  const pointer = !['move', 'size'].includes(p.wt?.kind) && !(p.wt?.kind === 'content' && el.closest('.m3d-stage canvas, .plot-cv'));
  dispatchMouseLike(el, 'down', p.x, p.y, pointer); p.mouseDown = true;
}
function moveMousePress(p, x, y) {
  const el = p?.raw || p?.el;
  if (el && p?.mouseDown) dispatchMouseLike(el, 'move', x, y, !['move', 'size'].includes(p.wt?.kind) && !(p.wt?.kind === 'content' && el.closest('.m3d-stage canvas, .plot-cv')));
}
function releaseMousePress(p, x = p?.x, y = p?.y) {
  const el = p?.raw || p?.el;
  if (!el || !p?.mouseDown) return;
  dispatchMouseLike(el, 'up', Number.isFinite(x) ? x : p.x, Number.isFinite(y) ? y : p.y, !['move', 'size'].includes(p.wt?.kind) && !(p.wt?.kind === 'content' && el.closest('.m3d-stage canvas, .plot-cv'))); p.mouseDown = false;
}
/** Clic au survol : seulement des commandes simples. Jamais un élément « gardé » (confirmations, suppressions), jamais le pavé de l'authentification forte,
    jamais un champ qui change de valeur tout seul (liste, curseur, saisie) : ceux-là restent au pincement. */
const DWELL = 'button, a[href], [role="button"], [role="tab"], [role="switch"], summary, input[type=checkbox], input[type=radio], .space-card, .tile';
function dwellTarget(x, y) {
  const el = elementAt(x, y), t = el?.closest(DWELL); if (!t || t.disabled || t.closest('[data-sense-nodwell], .sense-cursor, .sense-preview')) return null;
  if (isGuarded(el) || isGuarded(t) || isPad(el)) return null; return { el, t };
}

/* Accrochage magnétique des commandes : l'index est attiré vers le centre du bouton
   à proximité, puis les petites variations de la main sont fortement amorties. */
const MAGNET_RADIUS = 108, MAGNET_RELEASE = 148, MAGNET_PULL = 0.92;
function magnetCandidate(el, x, y) {
  if (!el?.isConnected || el.disabled || el.getAttribute('aria-disabled') === 'true') return null;
  if (el.closest('[data-sense-nodwell], .sense-cursor, .sense-preview') || isGuarded(el) || isPad(el)) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 18 || r.height < 16 || r.width > Math.min(innerWidth * 0.55, 420) || r.height > 140) return null;
  if (r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return null;
  const css = getComputedStyle(el);
  if (css.display === 'none' || css.visibility === 'hidden' || css.pointerEvents === 'none' || Number(css.opacity) < 0.08) return null;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2, top = elementAt(cx, cy);
  if (!top || (top !== el && !el.contains(top) && top.closest(DWELL) !== el)) return null;
  const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
  const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
  return { el, rect: r, distance: Math.hypot(dx, dy), area: r.width * r.height, cx, cy };
}
function magneticCursor(cursor) {
  const x = cursor.x, y = cursor.y, current = S.magnet?.el;
  let selected = null;
  if (current) {
    const held = magnetCandidate(current, x, y);
    if (held && held.distance <= MAGNET_RELEASE) selected = held;
  }
  let best = null;
  for (const el of document.querySelectorAll(DWELL)) {
    const candidate = magnetCandidate(el, x, y);
    if (!candidate || candidate.distance > MAGNET_RADIUS) continue;
    if (!best || candidate.distance < best.distance - 1 || (Math.abs(candidate.distance - best.distance) <= 1 && candidate.area < best.area)) best = candidate;
  }
  if (!selected || (best && best.el !== selected.el && best.distance + 26 < selected.distance)) selected = best;
  if (!selected) { S.magnet = null; S.aimCursor = cursor; return cursor; }

  const proximity = 1 - clamp(selected.distance / MAGNET_RADIUS, 0, 1);
  const smooth = proximity * proximity * (3 - 2 * proximity);
  const pull = MAGNET_PULL * smooth;
  const now = cursor.at || performance.now();
  const magnet = S.magnet?.el === selected.el
    ? S.magnet
    : { el: selected.el, x, y, at: now };
  const dt = clamp((now - (magnet.at || now)) / 1000, 0.012, 0.1);
  const alpha = 1 - Math.exp(-dt * (12 + pull * 8));
  const desiredX = x + (selected.cx - x) * pull, desiredY = y + (selected.cy - y) * pull;
  magnet.x += (desiredX - magnet.x) * alpha;
  magnet.y += (desiredY - magnet.y) * alpha;
  magnet.at = now; magnet.targetX = selected.cx; magnet.targetY = selected.cy; magnet.active = pull > 0.015;
  S.magnet = magnet;
  const adjusted = { ...cursor, x: magnet.x, y: magnet.y, vx: (cursor.vx || 0) * (1 - pull), vy: (cursor.vy || 0) * (1 - pull) };
  S.aimCursor = adjusted;
  return adjusted;
}
/* ---------- Clavier virtuel SENSE : saisie tapée ou tracée (QuickPath local) ---------- */
const TEXT_FIELDS = 'textarea,input:not([type]),input[type=text],input[type=search],input[type=email],input[type=url],input[type=tel],[contenteditable="true"]';
function textEntryTarget(el) {
  const t = el?.closest?.(TEXT_FIELDS);
  return t && !t.disabled && !t.readOnly ? t : null;
}
function keyboardWordRange(kb) {
  const t = kb?.target;
  if (!t) return null;
  if (typeof t.selectionStart === 'number') {
    const end = t.selectionStart, before = t.value.slice(0, end), match = before.match(/[\p{L}\p{M}'’\-]+$/u);
    return match ? { word: match[0], start: end - match[0].length, end } : null;
  }
  const sel = getSelection();
  if (sel?.rangeCount && t.contains(sel.focusNode) && sel.focusNode?.nodeType === 3) {
    const node = sel.focusNode, end = sel.focusOffset, before = node.data.slice(0, end), match = before.match(/[\p{L}\p{M}'’\-]+$/u);
    return match ? { word: match[0], node, start: end - match[0].length, end } : null;
  }
  return null;
}
function dispatchTextInput(target, text) {
  try { target.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text })); }
  catch { target.dispatchEvent(new Event('input', { bubbles: true })); }
}
function insertKeyboardText(kb, text) {
  const target = kb?.target; if (!target?.isConnected || target.disabled || target.readOnly) return null;
  target.focus({ preventScroll: true });
  if (typeof target.setRangeText === 'function') {
    const start = Number.isInteger(target.selectionStart) ? target.selectionStart : target.value.length;
    const end = Number.isInteger(target.selectionEnd) ? target.selectionEnd : start;
    target.setRangeText(text, start, end, 'end'); dispatchTextInput(target, text);
    return { start, end: start + text.length };
  }
  const sel = getSelection(); let range;
  if (sel?.rangeCount && target.contains(sel.focusNode)) range = sel.getRangeAt(0).cloneRange();
  else { range = document.createRange(); range.selectNodeContents(target); range.collapse(false); }
  range.deleteContents(); const node = document.createTextNode(text); range.insertNode(node);
  const next = document.createRange(); next.setStartAfter(node); next.collapse(true); sel?.removeAllRanges(); sel?.addRange(next);
  dispatchTextInput(target, text); return { node, start: 0, end: text.length };
}
function replaceKeyboardWord(kb, word) {
  const r = kb?.wordRange;
  if (!r || !kb.target?.isConnected) return false;
  if (typeof kb.target.setRangeText === 'function' && Number.isInteger(r.start)) {
    kb.target.setRangeText(word, r.start, r.end, 'end');
    dispatchTextInput(kb.target, word); kb.wordRange = { start: r.start, end: r.start + word.length }; return true;
  }
  if (r.node?.isConnected && kb.target.contains(r.node)) {
    r.node.data = r.node.data.slice(0, r.start) + word + r.node.data.slice(r.end);
    const sel = getSelection(), range = document.createRange(); range.setStart(r.node, r.start + word.length); range.collapse(true);
    sel?.removeAllRanges(); sel?.addRange(range); dispatchTextInput(kb.target, word);
    kb.wordRange = { node: r.node, start: r.start, end: r.start + word.length }; return true;
  }
  return false;
}
function updateKeyboardSuggestions(kb, supplied = null, word = null, range = null) {
  if (!kb?.suggestions) return;
  const current = word == null ? keyboardWordRange(kb) : { word, ...(range || {}) };
  const query = current?.word || '';
  kb.wordRange = current?.start != null ? { start: current.start, end: current.end, node: current.node } : null;
  const suggestions = supplied || (query.length >= 2 ? swipeSuggestions(query, kb.lang, 3) : []);
  kb.suggestions.replaceChildren();
  if (!suggestions.length) {
    kb.suggestions.append(h('span', { class: 'sk-hint' }, 'GLISSEZ SUR LES LETTRES · SUGGESTIONS LOCALES'));
    return;
  }
  for (const item of suggestions) kb.suggestions.append(h('button', {
    type: 'button', class: 'sk-suggestion', dataset: { senseNodwell: '1' },
    'aria-label': `Remplacer par ${item.word}`, onclick: () => { if (replaceKeyboardWord(kb, item.word)) updateKeyboardSuggestions(kb); }
  }, item.word));
}
function keyboardKeyTap(key) {
  const kb = S.keyboard; if (!kb?.target?.isConnected) return;
  if (/^[a-z]$/i.test(key)) {
    const letter = kb.shift ? key.toLocaleUpperCase(kb.lang) : key;
    insertKeyboardText(kb, letter); kb.shift = false;
  } else if (key === 'space') {
    const range = insertKeyboardText(kb, ' '); kb.wordRange = null; updateKeyboardSuggestions(kb);
  } else if (key === 'backspace') {
    const target = kb.target;
    if (typeof target.setRangeText === 'function') {
      let start = target.selectionStart ?? target.value.length, end = target.selectionEnd ?? start;
      if (start === end && start > 0) start--;
      target.setRangeText('', start, end, 'end'); dispatchTextInput(target, '');
    } else document.execCommand?.('delete');
    updateKeyboardSuggestions(kb);
  } else if (key === 'enter') {
    if (kb.target.tagName === 'TEXTAREA' || kb.target.isContentEditable) insertKeyboardText(kb, '\n');
    else closeSenseKeyboard();
  } else if (key === 'shift') {
    kb.shift = !kb.shift;
    kb.root.querySelectorAll('[data-k]').forEach(b => { if (/^[a-z]$/i.test(b.dataset.k)) b.textContent = kb.shift ? b.dataset.k.toUpperCase() : b.dataset.k; });
  } else if (key === 'symbols') {
    kb.symbols = !kb.symbols; kb.root.classList.toggle('sk-symbols', kb.symbols);
  } else if (key === 'close') closeSenseKeyboard();
  if (/^[a-z]$/i.test(key)) updateKeyboardSuggestions(kb);
}
function buildKeyboardKey(label, key, kind = '') {
  return h('button', { type: 'button', class: `sk-key ${kind}`, dataset: { k: key, senseNodwell: '1' },
    'aria-label': key.length === 1 ? key : label, onclick: () => keyboardKeyTap(key) }, label);
}
function openSenseKeyboard(target) {
  if (!senseActive() || !textEntryTarget(target)) return;
  if (S.keyboard?.target === target) return;
  if (S.keyboard) closeSenseKeyboard();
  const hadInputMode = target.hasAttribute('inputmode'), inputMode = target.getAttribute('inputmode');
  const hadSpellcheck = target.hasAttribute('spellcheck'), spellcheck = target.getAttribute('spellcheck');
  if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') target.setAttribute('inputmode', 'none');
  target.setAttribute('spellcheck', 'true'); target.focus({ preventScroll: true });
  const lang = String(target.lang || document.documentElement.lang || navigator.language || 'fr').toLowerCase();
  const suggestions = h('div', { class: 'sk-suggestions', 'aria-live': 'polite' });
  const head = h('div', { class: 'sk-head' }, h('span', {}, 'SENSE · CLAVIER'), h('span', { class: 'sk-caption' }, 'Glissez sur les lettres'), buildKeyboardKey('×', 'close', 'sk-close'));
  const rows = h('div', { class: 'sk-rows' });
  const row = letters => h('div', { class: 'sk-row' }, letters.split('').map(ch => buildKeyboardKey(ch, ch)));
  const french = /^fr/.test(lang);
  const layout = french ? ['azertyuiop', 'qsdfghjklm', 'wxcvbn'] : ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  rows.append(row(layout[0]), row(layout[1]), h('div', { class: 'sk-row sk-row-bottom' },
    buildKeyboardKey('⇧', 'shift', 'sk-action'), ...layout[2].split('').map(ch => buildKeyboardKey(ch, ch)), buildKeyboardKey('⌫', 'backspace', 'sk-action')));
  rows.append(h('div', { class: 'sk-row sk-row-foot' },
    buildKeyboardKey('?123', 'symbols', 'sk-action'), buildKeyboardKey('—', 'space', 'sk-space'), buildKeyboardKey('↵', 'enter', 'sk-action')));
  const root = h('section', { class: 'sense-keyboard', role: 'group', 'aria-label': 'Clavier SENSE', dataset: { senseNodwell: '1' } }, head, suggestions, rows);
  const kb = S.keyboard = { root, target, lang, suggestions, rows, shift: false, symbols: false, stroke: null, lastSuggestions: null, wordRange: null, hadInputMode, inputMode, hadSpellcheck, spellcheck };
  target.addEventListener('input', kb.onInput = () => updateKeyboardSuggestions(kb));
  document.body.append(root); updateKeyboardSuggestions(kb);
}
function closeSenseKeyboard() {
  const kb = S.keyboard; if (!kb) return;
  if (kb.target?.isConnected) {
    kb.target.removeEventListener('input', kb.onInput);
    if (kb.hadInputMode) kb.target.setAttribute('inputmode', kb.inputMode); else kb.target.removeAttribute('inputmode');
    if (kb.hadSpellcheck) kb.target.setAttribute('spellcheck', kb.spellcheck); else kb.target.removeAttribute('spellcheck');
    kb.target.blur?.();
  }
  kb.root?.remove(); S.keyboard = null;
}
function keyboardKeyAt(x, y) {
  const el = elementAt(x, y), key = el?.closest?.('[data-k]');
  return key && S.keyboard?.root?.contains(key) ? key : null;
}
function finishKeyboardStroke(kb) {
  const stroke = kb?.stroke; if (!stroke) return; kb.stroke = null;
  if (stroke.done) return;
  const letters = stroke.letters.join('');
  if (letters.length > 1) {
    const suggestions = swipeSuggestions(letters, kb.lang, 3), best = suggestions[0];
    const maxRatio = 0.24, word = best && best.ratio <= maxRatio ? best.word : letters;
    const inserted = insertKeyboardText(kb, word + ' ');
    kb.wordRange = inserted ? (inserted.node ? { node: inserted.node, start: inserted.start, end: inserted.start + word.length } : { start: inserted.start, end: inserted.start + word.length }) : null;
    updateKeyboardSuggestions(kb, suggestions, word, kb.wordRange);
  } else if (letters.length === 1) {
    insertKeyboardText(kb, kb.shift ? letters.toUpperCase() : letters); kb.shift = false; updateKeyboardSuggestions(kb);
  }
}
function keyboardPointerStep(cursor) {
  const kb = S.keyboard; if (!kb?.root?.isConnected || !kb.target?.isConnected) { if (kb) closeSenseKeyboard(); return; }
  const now = performance.now(), pointing = cursor?.pose === 'point' && !cursor.pinch && !cursor.dragging;
  const keyEl = pointing ? keyboardKeyAt(cursor.x, cursor.y) : null, key = keyEl?.dataset.k || '';
  let stroke = kb.stroke;
  if (pointing && key) {
    if (!stroke) {
      const letter = /^[a-z]$/i.test(key);
      stroke = kb.stroke = { letters: letter ? [key] : [], action: letter ? '' : key, last: key, startedAt: now, lastAt: now, releaseAt: 0, done: false };
    } else { stroke.lastAt = now; stroke.releaseAt = 0; }
    if (stroke.last !== key) {
      stroke.last = key;
      if (/^[a-z]$/i.test(key)) stroke.letters.push(key);
      else if (!stroke.letters.length) stroke.action = key;
    }
    if (!stroke.letters.length && stroke.action && !stroke.done && now - stroke.startedAt > 420) {
      keyboardKeyTap(stroke.action); stroke.done = true;
    } else if (stroke.letters.length === 1 && !stroke.done && !stroke.action && now - stroke.startedAt > 520) {
      insertKeyboardText(kb, kb.shift ? stroke.letters[0].toUpperCase() : stroke.letters[0]);
      stroke.done = true; updateKeyboardSuggestions(kb);
    }
  } else if (stroke) {
    stroke.releaseAt ||= now;
    if (now - stroke.releaseAt > 140) finishKeyboardStroke(kb);
  }
}

function scrollParent(el) { for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 4) return e; } return null; }
function activate(el, x, y) {
  const wt = senseTarget(el); if (wt?.kind === 'content' && wt.sense.click && el.closest('.m3d-stage, .plot-cv')) { wt.sense.click(x, y); return true; }
  const t = el.closest(INTERACTIVE) || el; if (!t || t.disabled) return false;
  const field = textEntryTarget(t);
  if (field) { field.focus({ preventScroll: true }); openSenseKeyboard(field); toast('Clavier SENSE actif : glissez sur les lettres pour écrire, ou pincez une touche.', 'info'); return true; }
  if (t.matches('select')) { t.focus({ preventScroll: true }); const n = t.options.length; if (n) { t.selectedIndex = (t.selectedIndex + 1) % n; t.dispatchEvent(new Event('change', { bubbles: true })); toast(`« ${t.options[t.selectedIndex].text} »`, 'info'); } return true; }
  if (t.matches('input[type=file]')) { toast('Le navigateur exige un vrai clic pour choisir un fichier.', 'warn'); return false; }
  try { t.focus?.({ preventScroll: true }); } catch {}
  t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y, view: globalThis })); return true;
}
function rangeAt(el, x) { const r = el.getBoundingClientRect(), min = +el.min || 0, max = +el.max || 1, step = +el.step || 0.01; let v = min + clamp((x - r.left) / r.width, 0, 1) * (max - min); v = Math.round(v / step) * step; el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }

/* ---------- Événements gestuels ---------- */
function handle({ events, cursor, handCursors }, paused) {
  S.handCursors = handCursors || {};
  if (S.state === 'calibrating') { S.magnet = null; S.aimCursor = cursor || null; return calibrationStep(events, cursor); }
  if (paused) { S.magnet = null; S.aimCursor = null; S.handCursors = {}; S.dwell?.reset(); for (const e of events) if (e.type === 'palm') resume(); setCursor('paused', cursor?.palm || 0, 'En pause · main ouverte pour reprendre'); return; }
  if (!cursor) { if (S.keyboard?.stroke) finishKeyboardStroke(S.keyboard); releaseMousePress(S.press); S.press = null; S.magnet = null; S.aimCursor = null; S.handCursors = {}; S.dwell?.reset(); setCursor('lost'); clearHover(); return; }
  const previousMagnet = S.magnet, previousAim = S.aimCursor;
  if (S.keyboard) { S.magnet = null; S.aimCursor = cursor; }
  else if (cursor.pose === 'point' && !cursor.pinch && !cursor.dragging && !S.press) cursor = magneticCursor(cursor);
  else { S.magnet = null; S.aimCursor = cursor; }
  const target = S.press?.el || interactiveAt(cursor.x, cursor.y); setHover(S.press?.mode === 'drag' ? null : target);
  for (const event of events) {
    const e = event.type === 'press' && previousMagnet?.active && previousMagnet.el?.isConnected && previousAim
      && Math.hypot(event.x - previousAim.x, event.y - previousAim.y) <= MAGNET_RELEASE
      ? { ...event, x: previousMagnet.targetX, y: previousMagnet.targetY } : event;
    switch (e.type) {
      case 'press': {
        const el = elementAt(e.x, e.y), wt = el && senseTarget(el), sp = el && scrollParent(el);
        S.press = { el: el?.closest(INTERACTIVE) || el, raw: el, wt, sp, x: e.x, y: e.y, guarded: isGuarded(el), done: false, mode: 'press' };
        if (isPad(el)) { pulse('no'); toast('L’authentification forte exige le clavier ou l’écran : un geste ne peut pas la valider.', 'warn'); S.engine.consumePress(); S.press.done = true; }
        else beginMousePress(S.press);
        break;
      }
      case 'hold': if (S.press?.guarded && !S.press.done && getSettings().senseGuard !== false) { const p = e.ms / GUARD_MS; if (p >= 1) { S.press.done = true; S.engine.consumePress(); pulse('ok'); activate(S.press.el, S.press.x, S.press.y); } } break;
      case 'click': {
        const p = S.press; S.press = null; if (!p) break;
        releaseMousePress(p, e.x, e.y); if (p.done) break;
        if (p.guarded) { pulse('no'); toast(getSettings().senseGuard === false ? 'Les confirmations par geste sont désactivées : utilisez la souris, le clavier ou l’écran.' : 'Action importante : maintenez le pincement 1,5 s pour confirmer.', 'warn'); break; }
        S.dwell?.lock(dwellTarget(e.x, e.y)?.t || null); // pas de second clic au survol juste après
        if (p.el) { pulse('click'); activate(p.raw || p.el, e.x, e.y); } else pulse('click');
        break;
      }
      case 'release': case 'cancel': { const p = S.press; S.press = null; releaseMousePress(p, e.x, e.y); break; }
      case 'dragstart': {
        const p = S.press; if (!p) break; p.mode = 'drag'; moveMousePress(p, e.x, e.y);
        if (p.wt?.kind === 'move') senseMove.start(p.wt.win);
        else if (p.raw?.matches?.('input[type=range]')) p.range = p.raw;
        else if (p.wt?.kind === 'content' && p.wt.sense.pan && !S.hintPan) { S.hintPan = true; toast('Pour vous déplacer dans le modèle (haut, bas, gauche, droite) : pincez en gardant le petit doigt levé.', 'info'); }
        break;
      }
      case 'drag': {
        const p = S.press; if (!p) break; moveMousePress(p, e.x, e.y);
        if (p.wt?.kind === 'move') senseMove.by(p.wt.win, e.dx, e.dy, e.x, e.y);
        else if (p.wt?.kind === 'size') senseSize.by(p.wt.win, e.dx, e.dy);
        else if (p.wt?.kind === 'content' && p.wt.sense.drag) { p.panning = !!(e.pan && p.wt.sense.pan); if (p.panning) p.wt.sense.pan(e.dx, e.dy, e.x, e.y); else p.wt.sense.drag(e.dx, e.dy, e.x, e.y); }
        else if (p.range) rangeAt(p.range, e.x);
        else if (p.sp) p.sp.scrollTop -= e.dy * 1.4;
        break;
      }
      case 'dragend': { const p = S.press; S.press = null; releaseMousePress(p, e.x, e.y); if (p?.wt?.kind === 'move') senseMove.end(p.wt.win, e.x, e.y); else if (p?.wt?.kind === 'size') senseSize.end(); break; }
      case 'zoomstart': S.zoomEl = elementAt(e.x, e.y); S.zoomWt = S.zoomEl && senseTarget(S.zoomEl); if (!S.zoomWt?.sense?.zoom && !S.hintZoom) { S.hintZoom = true; toast('Le zoom à deux mains s’applique aux modèles 3D et aux graphiques : placez-vous au-dessus de l’un d’eux.', 'info'); } break;
      case 'zoom': if (S.zoomWt?.sense?.zoom) S.zoomWt.sense.zoom(e.factor, e.x, e.y); else if (e.pushPull) { const wt = senseTarget(elementAt(e.x, e.y)); wt?.sense?.zoom?.(e.factor, e.x, e.y); } break;
      case 'zoomend': S.zoomWt = null; S.zoomEl = null; break;
      case 'explode': {
        if (S.keyboard) break;
        const target = senseTarget(elementAt(e.x, e.y));
        if (target?.kind === 'content' && target.sense?.explodeAdjust) {
          const changed = target.sense.explodeAdjust(e.delta);
          if (e.started && changed) pulse('ok');
        } else if (e.started) {
          pulse('no'); toast('Placez le geste V au-dessus d’un modèle 3D composé de plusieurs pièces.', 'info');
        }
        break;
      }
      case 'swipe': if (getSettings().senseSwipe) navigate(e.dir); break;
      case 'palm': S.menu ? closeMenu() : openMenu(e.x, e.y); break;
    }
  }
  if (S.press?.mode === 'press' && S.press.el) { cursor = { ...cursor, x: S.press.x, y: S.press.y, vx: 0, vy: 0 }; S.aimCursor = cursor; }
  if (S.keyboard) keyboardPointerStep(cursor);
  const p = S.press, dw = dwellStep(cursor);
  if (p?.guarded && !p.done && cursor.hold) setCursor('hold', cursor.hold / GUARD_MS, 'Maintenez pour confirmer');
  else if (dw > 0.05) setCursor('dwell', dw, '');
  else if (cursor.frozen && p?.mode !== 'drag') setCursor(cursor.pinch ? 'pinch' : 'freeze', 0, 'Figé'); // main gauche : pouce-index pincés + auriculaire levé
  else setCursor(cursor.pose === 'zoom' ? 'zoom' : p?.mode === 'drag' ? 'drag' : cursor.pinch ? 'pinch' : target ? 'hover' : cursor.pose === 'open' ? 'open' : 'track', cursor.palm || 0, p?.panning ? 'Déplacer' : cursor.palm > 0.15 ? 'Menu…' : '');
}
/** Index levé et immobile sur un bouton pendant la durée choisie (0,7 s par défaut) : clic. Renvoie la progression (0–1) pour la jauge du curseur. */
function dwellStep(cursor) {
  if (S.keyboard) return 0;
  const s = getSettings(), d = (S.dwell ||= new Dwell()); d.ms = clamp(+s.senseDwellMs || 700, 350, 2000);
  const idle = s.senseDwell === false || S.press || cursor.pinch || cursor.pose !== 'point' || cursor.dragging || S.state !== 'tracking';
  const tg = idle ? null : dwellTarget(cursor.x, cursor.y), r = d.update(tg?.t || null, cursor.x, cursor.y, performance.now());
  if (r.fire && tg) { pulse('click'); activate(tg.el, cursor.x, cursor.y); }
  return r.progress;
}
function navigate(dir) {
  flashEdge(dir); const d = dir === 'left' ? 1 : -1; // balayer vers la gauche = élément suivant (comme on tourne une page)
  const r = S.cb.navigate?.(d); if (r === false) { const l = listWindows().filter(w => !w.minimized); if (l.length > 1) { const i = l.findIndex(w => w.focused); focusWindow(l[(i + d + l.length) % l.length].id); } }
}
function flashEdge(dir) { const f = h('div', { class: `sense-swipe ${dir}`, 'aria-hidden': 'true' }); document.body.append(f); setTimeout(() => f.remove(), 520); }

/* ---------- Menu rapide (main ouverte immobile) ---------- */
function openMenu(x, y) {
  closeMenu(); const items = [['Pause', 'pause', () => pause()], ['Micro', 'mic', () => S.cb.toggleMic?.()], ['Accueil', 'home', () => S.cb.home?.()], ['Ranger', 'tiles', () => arrange('tile')], ['Calibrer', 'target', () => calibrate()], ['Quitter', 'x', () => disableSense()]];
  const r = 92, cx = clamp(x, r + 40, innerWidth - r - 40), cy = clamp(y, r + 40, innerHeight - r - 40);
  S.menu = h('div', { class: 'sense-menu', role: 'menu', 'aria-label': 'Menu rapide SENSE', style: { left: cx + 'px', top: cy + 'px' } }, h('span', { class: 'sm-core' }, 'SENSE'),
    items.map(([label, ic, fn], i) => { const a = -Math.PI / 2 + i / items.length * Math.PI * 2; return h('button', { type: 'button', role: 'menuitem', class: 'sm-item', style: { transform: `translate(${(Math.cos(a) * r).toFixed(1)}px, ${(Math.sin(a) * r).toFixed(1)}px)` }, onclick: () => { closeMenu(); fn(); } }, icon(ic), label); }));
  document.body.append(S.menu); pulse('ok'); S.menuTimer = setTimeout(closeMenu, 7000);
}
function closeMenu() { clearTimeout(S.menuTimer); S.menu?.remove(); S.menu = null; }
function pause() { if (S.state !== 'tracking') return; releaseMousePress(S.press); S.press = null; S.state = 'paused'; clearHover(); emit(); toast('SENSE en pause : la caméra reste active. Main ouverte immobile pour reprendre.', 'info'); }
function resume() { if (S.state !== 'paused') return; S.state = 'tracking'; emit(); pulse('ok'); }
export const pauseSense = () => (S.state === 'paused' ? resume() : pause());

/* ---------- Aperçu caméra (local) avec squelette de la main ---------- */
function placePreview(left, top) {
  if (!S.preview) return;
  const rect = S.preview.getBoundingClientRect(), margin = 6;
  const maxLeft = Math.max(margin, innerWidth - rect.width - margin);
  const maxTop = Math.max(margin, innerHeight - rect.height - margin);
  const position = { left: clamp(left, margin, maxLeft), top: clamp(top, margin, maxTop) };
  S.preview.style.left = `${position.left}px`;
  S.preview.style.top = `${position.top}px`;
  S.preview.style.right = 'auto';
  S.preview.style.bottom = 'auto';
  S.previewPosition = position;
}
function attachPreviewDrag(handle) {
  handle.addEventListener('pointerdown', e => {
    if ((e.button !== 0 && e.pointerType !== 'touch') || !S.preview) return;
    e.preventDefault(); e.stopPropagation();
    const rect = S.preview.getBoundingClientRect(), pointerId = e.pointerId;
    const start = { x: e.clientX, y: e.clientY, left: rect.left, top: rect.top };
    S.preview.classList.add('is-moving');
    handle.setPointerCapture?.(pointerId);
    const move = ev => {
      if (ev.pointerId !== pointerId) return;
      placePreview(start.left + ev.clientX - start.x, start.top + ev.clientY - start.y);
    };
    const end = ev => {
      if (ev.pointerId !== pointerId) return;
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      S.preview?.classList.remove('is-moving');
      if (handle.hasPointerCapture?.(pointerId)) handle.releasePointerCapture(pointerId);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  });
  handle.addEventListener('keydown', e => {
    const step = e.shiftKey ? 30 : 10;
    const delta = e.key === 'ArrowLeft' ? [-step, 0]
      : e.key === 'ArrowRight' ? [step, 0]
      : e.key === 'ArrowUp' ? [0, -step]
      : e.key === 'ArrowDown' ? [0, step] : null;
    if (!delta || !S.preview) return;
    e.preventDefault();
    const rect = S.preview.getBoundingClientRect();
    placePreview(rect.left + delta[0], rect.top + delta[1]);
  });
}
function showPreview(on) {
  if (!on) { S.preview?.remove(); S.preview = null; S.previewCv = null; return; }
  if (S.preview || !S.video) return;
  S.previewCv = h('canvas', { width: 160, height: 120 });
  const grip = h('button', {
    type: 'button', class: 'sense-preview-grip',
    'aria-label': 'Déplacer la fenêtre de caméra',
    title: 'Glisser pour déplacer · flèches pour ajuster',
    'aria-keyshortcuts': 'ArrowLeft ArrowRight ArrowUp ArrowDown'
  }, '⠿');
  S.preview = h('figure', { class: 'sense-preview', 'aria-label': 'Aperçu local de la caméra' },
    S.video, S.previewCv,
    h('figcaption', {}, grip, h('i'), h('span', {}, 'Caméra active · local')));
  document.body.append(S.preview);
  attachPreviewDrag(grip);
  if (S.previewPosition) placePreview(S.previewPosition.left, S.previewPosition.top);
}
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
function drawPreview(hands) {
  const cv = S.previewCv; if (!cv || !S.preview) return; const x = cv.getContext('2d'), W = cv.width, H = cv.height; x.clearRect(0, 0, W, H);
  const z = S.engine?.zoneRect?.(); if (z && S.state !== 'calibrating') { const mir = S.engine.opts.mirror, zx0 = mir ? z.x0 : 1 - z.x1; x.setLineDash([4, 3]); x.lineWidth = 1; x.strokeStyle = 'rgba(223,229,232,.55)'; x.strokeRect(zx0 * W, z.y0 * H, (z.x1 - z.x0) * W, (z.y1 - z.y0) * H); x.setLineDash([]); } // zone intérieure de déplacement, plus petite que le cadre global de la webcam
  x.lineWidth = 1.5; x.strokeStyle = 'rgba(223,229,232,.9)'; x.fillStyle = '#f4f6f7';
  for (const hnd of hands) { const P = i => [(1 - hnd.landmarks[i].x) * W, hnd.landmarks[i].y * H]; x.beginPath(); for (const [a, b] of BONES) { x.moveTo(...P(a)); x.lineTo(...P(b)); } x.stroke(); for (const i of [4, 8]) { const [px, py] = P(i); x.beginPath(); x.arc(px, py, 3, 0, Math.PI * 2); x.fill(); } }
}

/* ---------- Calibration ---------- */
const TARGETS = [{ x: 0.08, y: 0.12, label: 'en haut à gauche' }, { x: 0.92, y: 0.88, label: 'en bas à droite' }];
export async function calibrate() {
  if (!senseActive()) return; closeMenu(); S.state = 'calibrating'; emit(); if (S.cursor) S.cursor.hidden = false;
  S.engine.apply({ calibration: { x0: 0, y0: 0, x1: 1, y1: 1 }, speed: 1, zone: 1 }); S.calib = { i: 0, pts: [] };
  S.overlay = h('div', { class: 'sense-calib', role: 'dialog', 'aria-label': 'Calibration SENSE' }, h('div', { class: 'sc-target' }), h('div', { class: 'sc-panel' }, h('h2', {}, 'Calibration'), h('p', { class: 'sc-msg', role: 'status', 'aria-live': 'polite' }), h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => finishCalibration(null) }, 'Réglages par défaut'), h('button', { type: 'button', class: 'btn ghost', onclick: () => finishCalibration('cancel') }, 'Annuler'))));
  document.body.append(S.overlay); showTarget();
  return new Promise(res => { S.calib.resolve = res; });
}
function showTarget() { const t = TARGETS[S.calib.i], el = S.overlay.querySelector('.sc-target'); el.style.left = `${t.x * 100}%`; el.style.top = `${t.y * 100}%`; S.overlay.querySelector('.sc-msg').textContent = `Étape ${S.calib.i + 1}/2 : pointez la cible ${t.label} avec l’index, à une distance confortable, puis pincez.`; }
function calibrationStep(events, cursor) {
  setCursor(cursor ? (cursor.pinch ? 'pinch' : 'track') : 'lost');
  for (const e of events) if (e.type === 'press') {
    const raw = { x: e.x / innerWidth, y: e.y / innerHeight }; S.calib.pts.push(raw); pulse('ok');
    if (++S.calib.i < TARGETS.length) { showTarget(); continue; }
    const [a, b] = S.calib.pts, sx = (b.x - a.x) / (TARGETS[1].x - TARGETS[0].x), sy = (b.y - a.y) / (TARGETS[1].y - TARGETS[0].y);
    if (Math.abs(sx) < 0.12 || Math.abs(sy) < 0.1 || sx < 0 || sy < 0) { S.calib = { ...S.calib, i: 0, pts: [] }; S.overlay.querySelector('.sc-msg').textContent = 'Mouvement trop petit ou inversé : recommençons. Pointez bien les deux coins opposés.'; pulse('no'); showTarget(); return; }
    // Pendant la calibration, l'écran couvre toute l'image (déjà mise en miroir par le moteur) : on extrapole la zone confortable qui couvrira tout l'écran.
    const x0 = a.x - TARGETS[0].x * sx, y0 = a.y - TARGETS[0].y * sy;
    finishCalibration({ x0: clamp(x0, -0.2, 0.9), y0: clamp(y0, -0.2, 0.9), x1: clamp(x0 + sx, 0.1, 1.2), y1: clamp(y0 + sy, 0.1, 1.2) }); return;
  }
}
function finishCalibration(cal) {
  if (!S.calib) return; const resolve = S.calib.resolve;
  const def = cal === null; if (def) patchSettings({ senseCalibration: { ...DEFAULT_CALIBRATION } }); else if (cal !== 'cancel') patchSettings({ senseCalibration: cal });
  endCalibration(); S.engine?.apply(engineOpts()); if (senseActive()) { S.state = 'tracking'; emit(); }
  if (cal !== 'cancel') toast(def ? 'Calibration par défaut appliquée.' : 'Calibration enregistrée.', 'info'); resolve?.();
}
function endCalibration() { S.overlay?.remove(); S.overlay = null; S.calib = null; }
export const senseStats = () => ({ state: S.state, hands: S.hands, detectMs: Math.round(S.detectMs), delegate: S.delegate, since: S.startedAt });
