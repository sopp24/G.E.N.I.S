/* G.E.N.I.S — point d'entrée. Démarre les modules et câble : voix ⇄ orchestrateur ⇄ interface. Aucune règle métier ici. */
import { initStorage, getSettings } from './storage.js';
import { bus, toast, sleep } from './util.js';
import { loadConnectors } from './connectors.js';
import { ensureSpaces, activeSpace } from './spaces.js';
import { startScheduler } from './scheduler.js';
import { startAutomations, emitEvent } from './automations.js';
import { setHooks } from './executor.js';
import { confirmAction, askPermission, requestStrongAuth, voiceAnswer } from './modals.js';
import { runRequest, cancelRun, isRunning } from './brain.js';
import { Listener } from './voice.js';
import { tts } from './tts.js';
import { unlockAudio, playCue } from './audio.js';
import { setPerm } from './permissions.js';
import { notify } from './notifications.js';
import { extractFile } from './files.js';
import { refreshGoogle } from './connector-google.js';
import { trackChord } from './strong-auth.js';
import { migrateLegacy } from './legacy.js';
import * as gateway from './gateway.js';
import * as UI from './ui.js';
import { initSense, enableSense, disableSense, calibrate as calibrateSense } from './sense.js';
import { runBoot, greeting } from './hud.js';
import { restoreWindows } from './windows.js';
import { openModelFile, openLauncher } from './atelier.js';
import { MODEL_EXT } from './files.js';

const listener = new Listener({
  onInterim: t => { if (t && t !== '…') UI.setCaption(t, 'user'); },
  onFinal: t => onVoice(t),
  onEvent: (kind, detail) => { if (kind === 'fatal') UI.setMic(false, detail); else if (kind === 'stop') UI.setMic(false); else if (kind === 'error' && detail) toast(String(detail), 'warn'); }
});
function onVoice(raw) {
  let text = raw.trim(); if (!text || voiceAnswer(text)) return; // pendant une confirmation, l'énoncé lui est réservé
  if (getSettings().wakeWord) {
    const m = text.match(/^(?:dis |hey |ok |salut )?(?:g[ée]nis|jenis|g\.e\.n\.i\.s)[\s,:]*(.*)$/i); if (!m) return;
    text = m[1].trim(); if (!text) return UI.setCaption('Je vous écoute.', 'genis');
  }
  submit(text, 'voice');
}
async function toggleMic(force) {
  const want = force ?? !listener.active;
  if (!want) { const wasActive = listener.active; listener.stop(); UI.setMic(false); if (wasActive) playCue('standby', getSettings().volume); return; }
  try { await unlockAudio(); await listener.start(); playCue('listening', getSettings().volume); setPerm('microphone.use', 'granted'); UI.setMic(true); UI.setCaption('Je vous écoute…', 'hint'); }
  catch (e) { UI.setMic(false); toast(e.message || 'Microphone indisponible.', 'error'); }
}
function interrupt() { tts.stop(); const sp = activeSpace(); if (sp) cancelRun(sp.id); UI.settle(); }
let interacted = false;
async function submit(text, source = 'text') {
  const sp = activeSpace(); if (!sp) return; interacted = true;
  if (isRunning(sp.id)) return toast('Une demande est déjà en cours dans cet espace : interrompez-la ou ouvrez un autre espace.', 'warn');
  const attachments = UI.getAttachments(); UI.clearAttachments(); tts.stop(); listener.pause();
  UI.setCaption(text, 'user'); UI.setBusy(true);
  let out = null;
  try { out = await runRequest(text, { spaceId: sp.id, source, attachments }); } catch (e) { UI.setCaption(e.message, 'genis'); }
  const here = activeSpace()?.id === sp.id; UI.setBusy(isRunning(activeSpace()?.id));
  if (!out) { UI.setVisual('error'); await sleep(1200); UI.settle(); return afterTurn(); }
  if (!here) { notify({ title: `${sp.title} : terminé`, body: out.text.slice(0, 120), kind: out.style === 'error' ? 'warn' : 'success', sound: true }); return afterTurn(); }
  UI.setCaption(out.text, 'genis'); out.cards.filter(c => c.type === 'player').forEach(UI.openPlayer);
  if (out.cards.length || out.text.length > 200 || out.trace.length > 1) UI.openThread(true);
  const s = getSettings(), speak = s.voiceEnabled && (s.speakReplies === 'always' || (s.speakReplies === 'voice' && source === 'voice'));
  if (out.style === 'error') { UI.setVisual('error'); await sleep(speak ? 600 : 1500); }
  if (speak) await tts.speak(out.speech || out.text, { style: out.style });
  UI.settle(); afterTurn();
}
function afterTurn() { if (!listener.active) return; if (getSettings().listenMode === 'single') toggleMic(false); else listener.resume(); }
async function attachFiles(files) {
  for (const f of files) {
    if (MODEL_EXT.test(f.name)) { openModelFile(f).catch(() => {}); continue; } // modèle 3D : ouvert dans l'Atelier, lu localement, jamais envoyé à une IA
    try { toast(`Lecture de « ${f.name} »…`, 'info'); UI.addAttachment(await extractFile(f)); } catch (e) { toast(e.message || 'Fichier illisible.', 'error'); }
  }
}
async function refreshGateway() {
  const set = (state, text) => { UI.setGateway(state, text); return { state, text }; };
  if (!gateway.isConfigured()) { tts.setGatewayAvailable(false); return set('off', 'IA non configurée'); }
  try {
    const d = await gateway.health(), fresh = (d.api || 0) >= gateway.API_VERSION, any = Object.values(d.providers || {}).some(Boolean);
    tts.setGatewayAvailable(fresh && !!(d.tts?.openai || d.tts?.elevenlabs)); refreshGoogle();
    return set(fresh && d.appSecretAccepted !== false && any ? 'ok' : 'warn', d.appSecretAccepted === false ? 'Secret refusé' : !fresh ? 'Passerelle à mettre à jour' : any ? 'IA connectée' : 'Aucune clé IA');
  } catch { tts.setGatewayAvailable(false); return set('error', 'Passerelle injoignable'); }
}
async function testVoice() { await unlockAudio(); await tts.speak('Bonjour. Les systèmes sont opérationnels. J’ai terminé l’analyse : tout est prêt. Souhaitez-vous que je poursuive ?', { style: 'chat' }); UI.settle(); }

function wireEvents() {
  const speakNow = (text, style) => { const s = getSettings(); if (s.voiceEnabled && s.speakReplies !== 'never' && !document.hidden) { listener.pause(); tts.speak(text, { style }).then(() => { UI.settle(); afterTurn(); }); } };
  bus.on('say', ({ text }) => { UI.setCaption(text, 'genis'); speakNow(text, 'info'); });
  bus.on('timer:fired', t => { if (!t.late) { UI.setCaption(t.label || 'Minuteur terminé', 'genis'); speakNow(t.kind === 'alarm' ? `C'est l'heure. ${t.label || ''}` : t.label ? `Rappel : ${t.label}` : 'Votre minuteur est terminé.', 'urgent'); } });
  bus.on('automation:ran', ({ rule, results }) => { const t = results.map(r => r.summary).filter(Boolean).join(' '); UI.setCaption(`${rule.name} : ${t}`, 'genis'); });
  bus.on('ui:open', ({ panel }) => (panel === 'studio' ? openLauncher().catch(() => {}) : UI.openPanel(panel)));
  // Demandes venues de la voix ou du texte : la caméra n'est JAMAIS allumée sans le clic de la fenêtre de consentement.
  bus.on('ui:action', ({ action }) => { if (action === 'sense_on') enableSense({ forceConsent: true }); else if (action === 'sense_off') disableSense(); else if (action === 'sense_calibrate') calibrateSense(); });
  bus.on('confirm:ask', v => { const s = getSettings(); if (s.voiceEnabled && listener.active && s.speakReplies !== 'never') { listener.pause(); tts.speak(`${v.summary}. Souhaitez-vous continuer ?`, { style: 'confirm' }).then(() => { if (getSettings().voiceConfirm && v.level < 4) listener.resume(); }); } });
  bus.on('spaces', () => UI.setBusy(isRunning(activeSpace()?.id)));
  bus.on('accounts', () => UI.updateBadges());
  addEventListener('message', e => { try { if (e.data?.type === 'genis:oauth' && e.origin === new URL(getSettings().gatewayUrl).origin) refreshGoogle(); } catch {} });
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); globalThis.__installPrompt = e; });
  addEventListener('unhandledrejection', e => console.error('[G.E.N.I.S]', e.reason));
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => unlockAudio(), { once: true, capture: true });
}
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then(reg => reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Une mise à jour de G.E.N.I.S est prête : rechargez la page.', 'info'); }); })).catch(() => {});
}
function handleLaunchParams() {
  const p = new URLSearchParams(location.search), text = [p.get('title'), p.get('text'), p.get('url')].filter(Boolean).join(' ') || p.get('q');
  if (text) UI.prefill(text); if (['history', 'apps', 'memory', 'automations', 'notifications', 'settings'].includes(p.get('panel'))) UI.openPanel(p.get('panel'));
  if (p.get('panel') === 'studio') openLauncher().catch(() => {});
  if (p.get('action') === 'sense') enableSense({ forceConsent: true }); // un lien ne peut qu'ouvrir la demande de consentement
  for (const k of ['title', 'text', 'url', 'q', 'panel', 'source', 'action']) p.delete(k); history.replaceState(null, '', location.pathname + (p.toString() ? `?${p}` : ''));
}
async function main() {
  await initStorage(); trackChord(); await loadConnectors(); await migrateLegacy().catch(e => console.error('[G.E.N.I.S] migration', e));
  ensureSpaces();
  UI.initUI({ submit, toggleMic, interrupt, stop: interrupt, attachFiles, refreshGateway, testVoice });
  UI.setSources({ mic: out => listener.fillSpectrum(out), speech: out => tts.fillSpectrum(out) });
  setHooks({ confirm: async v => { const r = await confirmAction(v); UI.settle(); return r; }, permission: askPermission, strong: async v => { const r = await requestStrongAuth(v); UI.settle(); return r; } });
  initSense({ toggleMic: () => toggleMic(), home: () => { UI.closePanel(); UI.openThread(false); }, navigate: d => UI.navigateViews(d) });
  // Si le verrou SOPP Agents se referme (inactivité), caméra et micro sont coupés immédiatement : rien ne capte derrière l'écran de verrouillage.
  if (globalThis.MutationObserver) new MutationObserver(() => { if (document.documentElement.classList.contains('sopp-locked')) { disableSense({ silent: true }); if (listener.active) toggleMic(false); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  wireEvents(); startScheduler(); startAutomations(); emitEvent('app_open'); const gw = refreshGateway(); registerSW();
  if (getSettings().restoreWindows) restoreWindows().catch(e => console.error('[G.E.N.I.S] fenêtres', e));
  handleLaunchParams();
  await runBoot({ gatewayCheck: () => gw }).catch(() => {});
  if (!interacted && !UI.S.busy) showGreeting();
}
/** La salutation (« Bonjour. Il est 15 h 01… ») reste exacte : elle est recomposée à chaque minute tant qu'elle est encore affichée
    (si une réponse ou une autre phrase l'a remplacée, on n'y touche pas). */
let greetingText = '';
function showGreeting() {
  greetingText = greeting(); UI.setCaption(greetingText, 'genis');
  UI.everyMinute(() => { const c = document.getElementById('caption'); if (!greetingText || UI.S.busy || c?.textContent !== greetingText) return; const g = greeting(); if (g !== greetingText) { greetingText = g; UI.setCaption(g, 'genis'); } });
}
main().catch(e => { console.error('[G.E.N.I.S] démarrage', e); document.getElementById('boot-error')?.removeAttribute('hidden'); });
