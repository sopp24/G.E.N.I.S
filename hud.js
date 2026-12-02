/* G.E.N.I.S — HUD façon « JARVIS » : anneaux holographiques autour de l'onde, télémétrie, séquence de démarrage et diagnostic système.
   Règle d'or : AUCUNE donnée décorative inventée. Chaque valeur affichée (réseau, stockage, IA, capteurs, batterie…) est mesurée ; si elle est inconnue, c'est écrit.
   Performances : les anneaux sont des SVG statiques animés par CSS (rotation composée par le GPU) ; la télémétrie se met à jour toutes les 5 s, en pause si l'onglet est caché. */
import { h, bus, fmt } from './util.js';
import { store, getSettings, usage } from './storage.js';
import { allConnectors, statusOf, failedModules } from './connectors.js';
import { listMemories, chatIndex } from './memory.js';
import { activeTimers } from './scheduler.js';
import { listRules } from './automations.js';
import { unreadCount, listPending } from './notifications.js';
import { isConfigured as strongConfigured } from './strong-auth.js';
import { listWindows } from './windows.js';

export const live = { gateway: { state: 'off', text: 'IA non configurée' }, mic: false, sense: 'off', state: 'idle', bootAt: Date.now(), fps: 0, lowQuality: false };
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); kids.forEach(k => e.append(k)); return e; };
const arcPath = (r, a0, a1) => { const p = a => [Math.cos((a - 90) * Math.PI / 180) * r, Math.sin((a - 90) * Math.PI / 180) * r]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };

/* ---------- Anneaux ---------- */
function ticks(r, n, long, len, longLen) { let d = ''; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, l = i % long === 0 ? longLen : len, c = Math.cos(a), s = Math.sin(a); d += `M${(c * r).toFixed(2)} ${(s * r).toFixed(2)}L${(c * (r - l)).toFixed(2)} ${(s * (r - l)).toFixed(2)}`; } return d; }
function buildRings() {
  const layer = (cls, ...kids) => svg('svg', { class: `ring ${cls}`, viewBox: '-100 -100 200 200', 'aria-hidden': 'true' }, ...kids);
  const outer = layer('r-outer', svg('path', { d: ticks(98, 120, 10, 2.2, 5.5), class: 'tk' }), svg('circle', { r: 91.5, class: 'thin' }),
    ...[0, 90, 180, 270].map(a => svg('path', { d: `M0 -101L-2.4 -104.8L2.4 -104.8Z`, class: 'mk', transform: `rotate(${a})` })));
  const seg = layer('r-seg', ...[[8, 70], [96, 148], [170, 262], [284, 336]].map(([a, b], i) => svg('path', { d: arcPath(85, a, b), class: `arc a${i}` })));
  const dash = layer('r-dash', svg('circle', { r: 79.5, class: 'dash' }), svg('path', { d: arcPath(76, 200, 330), class: 'lvl' }));
  const id = 'hudText' + Math.random().toString(36).slice(2, 7);
  const label = layer('r-text', svg('defs', {}, svg('path', { id, d: 'M -94 0 A 94 94 0 1 1 94 0 A 94 94 0 1 1 -94 0' })), svg('text', { class: 'ht' }, svg('textPath', { href: `#${id}`, startOffset: '2%' }, 'G.E.N.I.S · SYSTÈMES EN LIGNE · INTERFACE NEURONALE ACTIVE')));
  return h('div', { class: 'hud-rings', 'aria-hidden': 'true' }, outer, seg, dash, label);
}
let rings = null, tele = null, teleTimer = 0;
/** Positionne les anneaux sur l'onde (géométrie fournie par waveform.js à chaque redimensionnement). */
export function placeRings({ cx, cy, r }) { if (!rings) return; const size = r * 3.25; Object.assign(rings.style, { width: size + 'px', height: size + 'px', left: cx - size / 2 + 'px', top: cy - size / 2 + 'px' }); }
export function setHudState(state) { live.state = state; if (rings) rings.dataset.state = state; }

/* ---------- Télémétrie ---------- */
const NET = () => { const c = navigator.connection; return navigator.onLine === false ? 'Hors ligne' : c?.effectiveType ? `En ligne · ${c.effectiveType}${c.rtt ? ` · ${c.rtt} ms` : ''}` : 'En ligne'; };
let battery = null; const readBattery = async () => { try { if (!battery && navigator.getBattery) battery = await navigator.getBattery(); } catch {} return battery ? `${Math.round(battery.level * 100)} %${battery.charging ? ' · en charge' : ''}` : 'non communiquée'; };
const uptime = () => { const s = Math.floor((Date.now() - live.bootAt) / 1000); return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`; };
async function renderTele() {
  if (!tele || document.hidden) return;
  const u = await usage(), w = listWindows().length, t = activeTimers().length;
  const L = (k, v, s = '') => h('li', { dataset: { s } }, h('span', {}, k), h('b', {}, v));
  tele.left.replaceChildren(h('h6', {}, 'Système'), h('ul', {},
    L('IA', live.gateway.text, live.gateway.state), L('Réseau', NET(), navigator.onLine === false ? 'error' : 'ok'),
    L('Stockage', `${store.mode === 'indexeddb' ? 'local' : 'mémoire vive'}${u.used ? ' · ' + fmt.bytes(u.used) : ''}`, store.mode === 'indexeddb' ? 'ok' : 'warn'),
    L('Micro', live.mic ? 'actif' : 'coupé', live.mic ? 'ok' : ''), L('Caméra', live.sense === 'off' ? 'coupée' : live.sense === 'paused' ? 'active · en pause' : 'active · SENSE', live.sense === 'off' ? '' : 'live')));
  tele.right.replaceChildren(h('h6', {}, 'Session'), h('ul', {},
    L('Durée', uptime()), L('Batterie', await readBattery()), L('Fenêtres', String(w)), L('Minuteurs', String(t), t ? 'ok' : ''), L('Souvenirs', String(listMemories().length))));
}
export function initHud({ hero, app }) {
  rings = buildRings(); hero.prepend(rings); rings.dataset.state = live.state;
  tele = { left: h('div', { class: 'tele left', 'aria-hidden': 'true' }), right: h('div', { class: 'tele right', 'aria-hidden': 'true' }) };
  app.append(tele.left, tele.right); renderTele(); clearInterval(teleTimer); teleTimer = setInterval(renderTele, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) renderTele(); });
  for (const ev of ['windows', 'timers', 'memory', 'sense:state']) bus.on(ev, () => renderTele());
}
export const refreshHud = () => renderTele();

/* ---------- Diagnostic (réel) ---------- */
const webgl = () => { try { const c = document.createElement('canvas'); return c.getContext('webgl2') ? 'WebGL 2' : c.getContext('webgl') ? 'WebGL 1' : ''; } catch { return ''; } };
export function sharedOrigin(loc = globalThis.location) { return !!loc && /\.github\.io$/i.test(loc.hostname) && loc.pathname.split('/').filter(Boolean).length >= 1; }
/** Liste de vérifications { group, label, value, s: ok|warn|error|info }. `extra` permet d'ajouter des mesures asynchrones. */
export async function collectDiagnostics() {
  const out = [], add = (group, label, value, s = 'info') => out.push({ group, label, value: String(value), s });
  const cs = allConnectors(), st = cs.map(c => statusOf(c).state), u = await usage(), gl = webgl();
  add('Cœur', 'Stockage local', store.mode === 'indexeddb' ? `IndexedDB · ${fmt.bytes(u.used || 0)}${u.quota ? ` sur ${fmt.bytes(u.quota)}` : ''}` : 'mémoire vive (données perdues à la fermeture)', store.mode === 'indexeddb' ? 'ok' : 'warn');
  add('Cœur', 'Connecteurs', `${st.filter(x => x === 'ready').length} disponibles · ${st.filter(x => x === 'needs_config' || x === 'needs_auth').length} à configurer · ${st.filter(x => x === 'prepared' || x === 'planned').length} préparés${failedModules().length ? ` · ${failedModules().length} en échec` : ''}`, failedModules().length ? 'error' : 'ok');
  add('Cœur', 'Intelligence artificielle', live.gateway.text, live.gateway.state === 'ok' ? 'ok' : live.gateway.state === 'off' ? 'info' : 'warn');
  add('Cœur', 'Service hors ligne', navigator.serviceWorker?.controller ? 'actif (interface disponible hors ligne)' : 'inactif', navigator.serviceWorker?.controller ? 'ok' : 'info');
  add('Capteurs', 'Synthèse vocale', 'speechSynthesis' in globalThis ? `disponible · ${globalThis.speechSynthesis?.getVoices?.().length || 0} voix` : 'indisponible', 'speechSynthesis' in globalThis ? 'ok' : 'warn');
  add('Capteurs', 'Reconnaissance vocale', globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition ? 'navigateur' : 'via la passerelle ou indisponible', globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition ? 'ok' : 'info');
  add('Capteurs', 'Microphone', live.mic ? 'actif' : 'coupé', live.mic ? 'ok' : 'info');
  add('Capteurs', 'Caméra (SENSE)', !navigator.mediaDevices?.getUserMedia ? 'non prise en charge' : !globalThis.isSecureContext ? 'HTTPS requis' : live.sense === 'off' ? 'prête · désactivée' : `active (${live.sense})`, !navigator.mediaDevices?.getUserMedia || !globalThis.isSecureContext ? 'warn' : live.sense === 'off' ? 'info' : 'ok');
  add('Rendu', 'Accélération 3D', gl || 'indisponible (Atelier 3D désactivé)', gl ? 'ok' : 'warn');
  add('Rendu', 'Animation de l’onde', live.lowQuality ? 'qualité réduite (appareil chargé)' : 'pleine qualité', live.lowQuality ? 'warn' : 'ok');
  add('Rendu', 'Processeur', navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency} cœurs logiques${navigator.deviceMemory ? ` · ≥ ${navigator.deviceMemory} Go` : ''}` : 'non communiqué');
  add('Réseau', 'Connexion', NET(), navigator.onLine === false ? 'error' : 'ok');
  add('Réseau', 'Batterie', await readBattery());
  add('Sécurité', 'Contexte sécurisé (HTTPS)', globalThis.isSecureContext ? 'oui' : 'non : micro, caméra et coffre indisponibles', globalThis.isSecureContext ? 'ok' : 'error');
  add('Sécurité', 'Authentification forte', strongConfigured() ? 'configurée' : 'non configurée (actions sensibles bloquées)', strongConfigured() ? 'ok' : 'info');
  add('Sécurité', 'Origine', sharedOrigin() ? `${globalThis.location.origin} est partagée avec vos autres pages GitHub : isolez G.E.N.I.S (voir SECURITY.md)` : `${globalThis.location?.origin || 'inconnue'} (dédiée)`, sharedOrigin() ? 'warn' : 'ok');
  add('Données', 'Mémoire', `${listMemories().length} souvenirs · ${chatIndex().length} conversations`);
  add('Données', 'Automatisations', `${listRules().filter(r => r.enabled).length} actives sur ${listRules().length}`);
  add('Données', 'En attente', `${activeTimers().length} minuteur(s) · ${unreadCount()} notification(s) · ${listPending().length} confirmation(s)`);
  return out;
}
export function summarize(list) { const e = list.filter(x => x.s === 'error').length, w = list.filter(x => x.s === 'warn').length; return e ? `${e} anomalie${e > 1 ? 's' : ''} et ${w} avertissement${w > 1 ? 's' : ''}.` : w ? `Systèmes opérationnels, ${w} point${w > 1 ? 's' : ''} d’attention.` : 'Tous les systèmes sont opérationnels.'; }
export function renderDiagnostics(list) {
  const groups = {}; list.forEach(x => (groups[x.group] ||= []).push(x));
  return h('div', { class: 'diag' }, h('p', { class: 'diag-sum', role: 'status' }, summarize(list)), Object.entries(groups).map(([g, items]) => h('section', {}, h('h6', {}, g), h('ul', {}, items.map(x => h('li', { dataset: { s: x.s } }, h('i'), h('span', {}, x.label), h('b', {}, x.value)))))));
}

/* ---------- Séquence de démarrage ---------- */
/** Affiche les vérifications réelles ligne par ligne, puis s'efface. Ne bloque jamais l'application (cliquer ou appuyer sur une touche la passe). */
export function runBoot({ gatewayCheck } = {}) {
  const s = getSettings(), reduced = s.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ss = (() => { try { return globalThis.sessionStorage || null; } catch { return null; } })(); // indisponible en navigation très restreinte
  const locked = globalThis.SoppGate?.locked || document.documentElement.classList.contains('sopp-locked'); // verrou SOPP Agents : rien n'est affiché derrière
  if (!s.bootSequence || reduced || locked || !ss || ss.getItem('genis:booted')) return Promise.resolve(false);
  try { ss.setItem('genis:booted', '1'); } catch {}
  return new Promise(async resolve => {
    const lines = h('ol', { class: 'boot-lines' }), bar = h('i'), ov = h('div', { class: 'boot', role: 'status', 'aria-live': 'polite', 'aria-label': 'Démarrage de G.E.N.I.S' },
      h('div', { class: 'boot-core' }, buildRings(), h('p', { class: 'boot-title' }, 'G.E.N.I.S'), h('p', { class: 'boot-sub' }, 'Gestionnaire d’Environnement Numérique Intégré et Synchronisé'), h('div', { class: 'boot-bar' }, bar), lines), h('p', { class: 'boot-skip' }, 'Toucher pour passer'));
    let done = false; const end = () => { if (done) return; done = true; ov.classList.add('out'); setTimeout(() => { ov.remove(); resolve(true); }, 420); removeEventListener('keydown', end, true); };
    ov.addEventListener('pointerdown', end); addEventListener('keydown', end, true); document.body.append(ov);
    const list = await collectDiagnostics().catch(() => []), pick = ['Stockage local', 'Connecteurs', 'Synthèse vocale', 'Reconnaissance vocale', 'Caméra (SENSE)', 'Accélération 3D', 'Contexte sécurisé (HTTPS)'];
    const items = pick.map(l => list.find(x => x.label === l)).filter(Boolean);
    const row = (label, value, st) => h('li', { dataset: { s: st } }, h('span', {}, label), h('em', {}, ''.padEnd(Math.max(2, 26 - label.length), '.')), h('b', {}, value));
    for (const [i, x] of items.entries()) { if (done) return; lines.append(row(x.label, x.value.split(' · ')[0], x.s)); bar.style.width = `${(i + 1) / (items.length + 1) * 100}%`; await new Promise(r => setTimeout(r, 150)); }
    const gwRow = row('Passerelle IA', 'vérification…', 'info'); lines.append(gwRow);
    try { const g = await Promise.race([gatewayCheck?.(), new Promise(r => setTimeout(() => r(null), 1500))]); if (g) { gwRow.dataset.s = g.state === 'ok' ? 'ok' : g.state === 'off' ? 'info' : 'warn'; gwRow.lastChild.textContent = g.text; } else gwRow.lastChild.textContent = live.gateway.text; } catch {}
    bar.style.width = '100%'; lines.append(h('li', { class: 'final' }, summarize(items))); setTimeout(end, 650);
  });
}
/** Salutation de démarrage, sobre et factuelle. */
export function greeting(now = new Date()) {
  const s = getSettings(), hr = now.getHours(), who = addressee(s), base = `${hr >= 18 || hr < 5 ? 'Bonsoir' : 'Bonjour'}${who ? `, ${who}` : ''}.`;
  const extra = [], t = activeTimers().length, n = unreadCount() + listPending().length;
  if (t) extra.push(`${t} minuteur${t > 1 ? 's' : ''} en cours`); if (n) extra.push(`${n} notification${n > 1 ? 's' : ''} en attente`);
  return `${base} Il est ${now.getHours()} h ${String(now.getMinutes()).padStart(2, '0')}.${extra.length ? ' ' + extra.join(', ') + '.' : ''} Que puis-je faire pour vous ?`;
}
/** Formule d'adresse choisie dans les réglages (« Monsieur », le prénom, rien…). */
export function addressee(s = getSettings()) { return s.addressAs === 'name' ? (s.userName || '').trim() : s.addressAs === 'custom' ? String(s.addressCustom || '').trim().slice(0, 30) : ''; }
