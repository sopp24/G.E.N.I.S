// Tests de G.E.N.I.S : `node --test test.mjs` (aucune dépendance). Ils vérifient la logique métier, la sécurité et la passerelle avec des simulations réseau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const real = globalThis.fetch;

test('mobile paysage : disposition PC, fil conditionnel et contrôles tactiles', () => {
  const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const sense = readFileSync(new URL('./sense.js', import.meta.url), 'utf8');
  const windows = readFileSync(new URL('./windows.js', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('./ui.js', import.meta.url), 'utf8');
  assert.match(css, /@media \(max-width: 899px\) and \(orientation: landscape\)/);
  assert.match(css, /grid-template-areas: "top top" "nav main"/);
  assert.match(css, /grid-template-areas: "hero thread" "composer thread"/);
  assert.match(css, /\.thread\s*\{\s*display: none;/);
  assert.match(css, /\.app\[data-thread=open\] \.thread \{ display: flex;/);
  assert.match(css, /env\(safe-area-inset-left\)/);
  assert.match(css, /pointer: coarse/);
  assert.match(sense, /ideal: touchDevice \? 30 : 60/);
  assert.match(windows, /const compact = \(\) => .*clientWidth < 700 && !globalThis\.matchMedia\?\.\('\(max-width: 899px\) and \(orientation: landscape\)'\)\.matches/);
  assert.match(windows, /bar\.addEventListener\('pointerdown', e => start\(e, 'move'\)\)/);
  assert.match(windows, /grip\.addEventListener\('pointerdown', e => start\(e, 'size'\)\)/);
  assert.match(ui, /function wireViewport\(\)/);
  assert.match(ui, /globalThis\.visualViewport/);
  assert.match(ui, /--app-visual-height/);
  assert.match(css, /\.app \{ height: var\(--app-visual-height, 100dvh\); min-height: 0; \}/);
  assert.match(css, /--rail-w: 78px/);
  assert.match(css, /\.dock-label \{ display: block; font-size: \.58rem/);
  assert.match(css, /\.status \.chip-btn span \{ display: none; \}/);
  assert.match(css, /@media \(max-width: 899px\) and \(orientation: landscape\) and \(max-height: 339px\)/);
  assert.match(css, /\.composer-hint \{ display: flex; gap: 3px 10px/);
  assert.match(css, /\.composer-hint \{ display: none; \}/);
});


test('zoom 3D : le point visé reste sous le curseur pendant le rapprochement', async () => {
  const { zoomOrbitToAnchor } = await import('./modeler.js');
  const vector = (x, y, z) => ({
    x, y, z,
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; },
    multiplyScalar(k) { this.x *= k; this.y *= k; this.z *= k; return this; },
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; },
    toArray() { return [this.x, this.y, this.z]; }
  });
  const camera = vector(0, 0, 10), target = vector(0, 0, 0), anchor = vector(2, 0, 0);
  assert.equal(zoomOrbitToAnchor(camera, target, anchor, 2), true);
  assert.deepEqual(camera.toArray(), [1, 0, 5]);
  assert.deepEqual(target.toArray(), [1, 0, 0]);
  assert.equal((anchor.x - camera.x) / (camera.z - anchor.z), 0.2, 'le point conserve sa position projetée');
  assert.equal(zoomOrbitToAnchor(camera, target, anchor, 0), false, 'un facteur invalide ne déplace pas la caméra');
});

const iso = d => d && new Date(d).toISOString().slice(0, 10);
test('manifeste des ressources 3D : chemins, tailles et empreintes SHA-256', () => {
  const manifest = JSON.parse(readFileSync('MANIFEST.json', 'utf8'));
  assert.ok(Array.isArray(manifest) && manifest.length >= 3, 'le manifeste contient les ressources 3D publiées');
  const seen = new Set();
  for (const entry of manifest) {
    assert.ok(typeof entry.path === 'string' && entry.path.startsWith('models/'), 'chemin limité à models/');
    assert.ok(entry.path.split('/').every(part => part && part !== '.' && part !== '..'), 'aucune traversée de chemin');
    assert.ok(!seen.has(entry.path), `entrée dupliquée : ${entry.path}`);
    seen.add(entry.path);
    assert.ok(Number.isSafeInteger(entry.size_bytes) && entry.size_bytes > 0, `taille invalide : ${entry.path}`);
    assert.match(entry.sha256, /^[a-f0-9]{64}$/i, `SHA-256 invalide : ${entry.path}`);
    assert.ok(existsSync(entry.path), `fichier manquant : ${entry.path}`);
    const bytes = readFileSync(entry.path);
    assert.equal(bytes.length, entry.size_bytes, `${entry.path} : taille différente du manifeste`);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, `${entry.path} : empreinte SHA-256 différente`);
  }
  for (const path of ['models/Armure Mark LXXXV.glb.gz', 'models/E.D.I.T.H.glb', 'models/Réacteur ARC.glb', 'models/README.md'])
    assert.ok(seen.has(path), `ressource publiée absente du manifeste : ${path}`);
});


test('dates, heures et durées en français', async () => {
  const D = await import('./datetime-fr.js'), now = new Date(2026, 10, 16, 10, 0), day = d => d && D.isoDay(d);
  assert.equal(D.parseDuration('mets un minuteur de 10 minutes'), 10); assert.equal(D.parseDuration('dans 1h30'), 90); assert.equal(D.parseDuration('2 heures et demie'), 150); assert.equal(D.parseDuration('bonjour'), null);
  assert.deepEqual(D.parseTimeOfDay('réveille-moi à 7h30'), { h: 7, m: 30 }); assert.deepEqual(D.parseTimeOfDay('à 8h ce soir'), { h: 20, m: 0 }); assert.equal(D.parseTimeOfDay('dans 2 heures'), null);
  assert.equal(day(D.parseDate('demain', now)), '2026-11-17'); assert.equal(day(D.parseDate('vendredi prochain', now)), '2026-11-20'); assert.equal(day(D.parseDate('le 12 décembre', now)), '2026-12-12'); assert.equal(D.parseDate('31 février', now), null);
  const r = D.parseRange('du 12 au 15 décembre', now); assert.equal(day(r.from), '2026-12-12'); assert.equal(day(r.to), '2026-12-15');
  const r2 = D.parseRange('je pars vendredi prochain pour quatre jours', now); assert.equal(day(r2.from), '2026-11-20'); assert.equal(day(r2.to), '2026-11-23');
  assert.equal(day(D.dayRange('hier', now).from), '2026-11-15'); assert.equal(day(D.dayRange('jeudi dernier', now).from), '2026-11-12');
});

test('authentification forte : phrase, verrouillage, jetons à usage unique', async () => {
  const S = await import('./strong-auth.js');
  assert.ok(S.weakness('court')); assert.equal(S.weakness('mon chat mange du poisson'), '');
  const { recoveryCode } = await S.configure({ passphrase: 'mon chat mange du poisson', iter: 1000 });
  assert.match(recoveryCode, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal((await S.verify('Mon chat, mange du POISSON !')).ok, true, 'la dictée (casse, ponctuation) est tolérée');
  assert.equal((await S.verify('une autre phrase secrète ici')).ok, false);
  const t = S.issueToken('a1'); assert.equal(S.consumeToken(t, 'a2'), false); const t2 = S.issueToken('a1'); assert.equal(S.consumeToken(t2, 'a1'), true); assert.equal(S.consumeToken(t2, 'a1'), false, 'jeton à usage unique');
  for (let i = 0; i < 3; i++) await S.verify('encore faux ici');
  assert.equal((await S.verify('mon chat mange du poisson')).reason, 'locked', 'verrouillage après 3 échecs');
  const raw = JSON.stringify((await import('./storage.js')).store.get('secure')); assert.equal(raw.includes('poisson'), false, 'la phrase n’est jamais stockée');
  await S.recover(recoveryCode, 'une nouvelle phrase bien longue').catch(e => assert.fail(e.message));
});

test('mémoire : recherche pondérée, rappel, quotas, habitudes', async () => {
  const M = await import('./memory.js'), { patchSettings } = await import('./storage.js');
  M.addMemory({ text: 'Je préfère les pulls noirs en coton', kind: 'preference' }); M.addMemory({ text: 'Budget habituel voyage : 1500 euros', kind: 'habit' });
  assert.match(M.searchMemories('pulls coton')[0].text, /pulls noirs/); assert.match(M.searchMemories('quel budget pour le voyage')[0].text, /Budget/);
  assert.throws(() => M.addMemory({ text: '  ' })); assert.equal(M.addMemory({ text: 'je préfère les PULLS noirs en coton' }).id, M.listMemories().find(m => /pulls/.test(m.text)).id, 'pas de doublon');
  const c = M.createChat(); M.appendMessage(c, { role: 'user', content: 'Cherche-moi un hôtel à Londres pour vendredi' }); M.appendMessage(c, { role: 'assistant', content: 'Voici des hôtels proches du centre de Londres.' });
  assert.match(M.recallContext("tu te rappelles de l'hôtel à Londres ?"), /Londres/); assert.equal(M.recallContext('quelle heure est-il'), '');
  patchSettings({ learnHabits: 'ask' }); for (let i = 0; i < 3; i++) M.observe('music_service', 'Deezer', 'Service de musique préféré');
  assert.equal(M.listSuggestions().length, 1, 'une habitude vue 3 fois est proposée, jamais retenue sans accord'); assert.equal(M.listMemories().some(m => /Deezer/.test(m.text)), false);
  M.resolveSuggestion(M.listSuggestions()[0].id, true); assert.equal(M.listMemories().some(m => /Deezer/.test(m.text)), true);
});

test('registre des connecteurs : cohérence des manifestes', async () => {
  const R = await import('./connectors.js'), P = await import('./permissions.js'); const failed = await R.loadConnectors(); assert.deepEqual(failed, []);
  const names = new Set();
  for (const c of R.allConnectors()) {
    assert.ok(c.id && c.name && c.category, `manifeste incomplet : ${c.id}`); assert.ok(c.limits || c.how, `limites manquantes : ${c.id}`);
    for (const [id, cap] of Object.entries(c.capabilities || {})) {
      const n = R.toolName(c.id, id); assert.ok(!names.has(n), `doublon ${n}`); names.add(n); assert.match(n, /^[a-zA-Z0-9_-]{1,64}$/);
      assert.ok(cap.label && cap.description && typeof cap.run === 'function', `capacité incomplète : ${n}`); assert.ok([1, 2, 3, 4].includes(cap.level), `niveau invalide : ${n}`);
      if (cap.level >= 3) assert.ok(cap.permission, `permission requise pour ${n}`); if (cap.permission) assert.ok(P.PERMISSIONS[cap.permission], `permission inconnue ${cap.permission} (${n})`);
      assert.ok(Math.max(cap.level, P.PERMISSIONS[cap.permission]?.level || 1) === (cap.level >= 4 || P.PERMISSIONS[cap.permission]?.level >= 4 ? 4 : Math.max(cap.level, P.PERMISSIONS[cap.permission]?.level || 1)));
    }
  }
  const specs = R.toolSpecs(); assert.ok(specs.length > 40); assert.equal(specs.some(s => s.name === 'genis_data_erase'), false, 'les capacités cachées ne sont jamais proposées à l’IA');
  assert.ok(R.toolSpecs(new Set(['genis', 'system'])).length < specs.length / 2, 'le routage par agents réduit les outils envoyés');
  for (const id of ['bank', 'home', 'health', 'school', 'outlook']) assert.deepEqual(Object.keys(R.getConnector(id).capabilities), [], `${id} est préparé : aucun outil exposé`);
});

test('compréhension locale : phrases courantes → bons outils', async () => {
  const { parseLocal } = await import('./nlu-local.js'), R = await import('./connectors.js'), now = new Date(2026, 10, 16, 10, 0);
  const cases = { 'Mets un minuteur de 10 minutes': 'system_timer_start', 'Quelle est la météo à Lyon demain ?': 'weather_get', 'Tu peux regarder s’il va pleuvoir demain matin': 'weather_get', 'Mets du R&B': 'deezer_play', 'Mets ma playlist de travail sur Deezer': 'deezer_play', 'Lance YouTube': 'system_open_service', 'Ouvre mon agenda': 'system_open_service', 'Réveille-moi à 7h30': 'system_alarm_set', 'Rappelle-moi de sortir le linge dans 20 minutes': 'system_reminder_set', 'Combien font 12 fois 7 ?': 'system_calc_eval', 'Quelle heure est-il ?': 'system_time_now', 'Souviens-toi que je préfère les pulls noirs': 'genis_memory_remember', 'Itinéraire de Paris à Lyon en voiture': 'maps_route', 'Cherche-moi un restaurant japonais à Lyon': 'booking_restaurants', 'Qu’est-ce que j’ai demain dans mon agenda ?': 'google_calendar_list', 'Ajoute dentiste à mon agenda demain à 14h': 'google_calendar_create', 'C’est quoi la photosynthèse ?': 'knowledge_wikipedia', 'Change de chanson': 'deezer_control', 'Tu te rappelles du voyage dont on parlait ?': 'genis_history_search' };
  for (const [p, tool] of Object.entries(cases)) { const r = parseLocal(p, { now }); assert.equal(r?.calls?.[0]?.name, tool, `« ${p} » → ${JSON.stringify(r)}`); assert.ok(R.find(tool), `outil inexistant ${tool}`); }
  assert.deepEqual(parseLocal('Ouvre mon agenda, donne-moi la météo et mets ma playlist de travail sur Deezer', { now }).calls.map(c => c.name), ['system_open_service', 'weather_get', 'deezer_play']);
  const shop = parseLocal('Fais-moi une sélection de pulls noirs sans capuche, en coton, taille M, entre 20 et 30 €, sur Vinted', { now }).calls[0].args;
  assert.deepEqual(shop, { marketplace: 'vinted', query: 'pulls noirs', price_min: 20, price_max: 30, size: 'M', color: 'noir', material: 'coton', exclude: ['capuche'] });
  assert.equal(parseLocal('Raconte-moi une blague sur les pirates', { now }), null, 'une demande ouverte est laissée à l’IA');
});

test('écoute : sans reconnaissance vocale ni passerelle, le micro refuse honnêtement', async () => {
  const V = await import('./voice.js'), l = new V.Listener({}); assert.equal(V.sttMode(), 'none');
  await assert.rejects(l.start(), e => e.code === 'STT_UNSUPPORTED' && /écrivez/.test(e.message)); assert.equal(l.active, false);
});

test('onde : réactive au spectre, bornée dans tous les états, sourde quand le micro est coupé', async () => {
  globalThis.Path2D ??= class { moveTo() {} quadraticCurveTo() {} closePath() {} };
  const ctx = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : t[k] ?? (() => {})), set: () => true });
  const { Waveform } = await import('./waveform.js'), w = new Waveform({ getContext: () => ctx, parentElement: { clientWidth: 600, clientHeight: 700 }, style: {}, width: 0, height: 0 });
  const run = (n = 200) => { for (let i = 0; i < n; i++) { w.time += 0.016; w.step(0.016); } }, energy = () => w.r.reduce((s, v) => s + Math.abs(v), 0) / w.r.length;
  for (const st of ['idle', 'listening', 'understanding', 'thinking', 'speaking', 'error', 'confirm']) { w.setState(st); w.setSource(o => o.fill(255)); run(150); w.draw(); assert.ok(w.r.every(v => Number.isFinite(v) && Math.abs(v) < 1.3), `valeurs hors bornes en état ${st}`); }
  w.setState('speaking'); w.setSource(o => o.fill(0)); run(); const quiet = energy(); w.setSource(o => o.fill(230)); run(); const loud = energy(); assert.ok(loud > quiet * 2.5, `la voix doit déformer l'onde (${quiet.toFixed(3)} → ${loud.toFixed(3)})`);
  w.setState('idle'); w.setSource(o => o.fill(255)); run(); assert.ok(energy() < 0.06, 'en veille (micro coupé), l’onde ne réagit pas au son : elle ne feint jamais d’écouter');
  w.setState('error'); const before = w.kick; assert.ok(before >= 0);
});

test('matière ferrofluide : gouttelettes bornées, réseau relié aux actions réelles, absorption', async () => {
  const ctx = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : t[k] ?? (() => {})), set: () => true });
  const { Waveform } = await import('./waveform.js'), w = new Waveform({ getContext: () => ctx, parentElement: { clientWidth: 900, clientHeight: 700 }, style: {}, width: 0, height: 0 });
  assert.equal(w.renderer, 'canvas2d', 'sans WebGL2, repli Canvas 2D');
  const run = (n = 240) => { for (let i = 0; i < n; i++) { w.time += 0.016; w.step(0.016); w.draw(); } }, visible = () => [...w.nr].filter(r => r > 0.01).length;
  for (const st of ['idle', 'listening', 'understanding', 'thinking', 'speaking', 'error', 'confirm']) { w.setState(st); w.setSource(o => o.fill(200)); run(120); for (let i = 0; i < 16; i++) assert.ok([w.nx[i], w.ny[i], w.nr[i]].every(Number.isFinite) && Math.hypot(w.nx[i], w.ny[i]) < 4, `goutte ${i} hors bornes en état ${st}`); }
  w.setState('thinking'); run(); assert.ok(visible() >= 12, 'en réflexion, le réseau neuronal se déploie'); assert.ok(w.edges.length >= 20, 'filaments du réseau');
  assert.ok(Math.max(...w.nact) < 0.05, 'aucun nœud allumé sans action en cours');
  w.setTask('step1', 'running'); run(120); assert.ok(Math.max(...w.nact) > 0.8, 'une action en cours allume un nœud');
  w.setTask('step1', 'done'); run(240); assert.ok(Math.max(...w.nact) < 0.3, 'action terminée : le nœud s’éteint, le résultat revient au cœur');
  w.setState('understanding'); run(200); assert.ok(visible() <= 1, 'en compréhension, la matière est absorbée par le cœur');
  w.setState('confirm'); run(); assert.equal(w.edges.length, 14, 'confirmation : anneau liquide fermé');
});

test('calculatrice sûre', async () => {
  const { calculate } = await import('./connector-system.js');
  assert.equal(calculate('12*7'), 84); assert.equal(calculate('(2+3)^2/5'), 5); assert.equal(calculate('20% * 150'), 30); assert.equal(calculate('sqrt(16)+max(1,2)'), 6);
  for (const bad of ['process.exit()', 'globalThis', '1/0', '2+', 'a'.repeat(300)]) assert.throws(() => calculate(bad), bad);
});

test('boutiques : URL de recherche et honnêteté des critères', async () => {
  const { buildSearchUrl } = await import('./connector-shopping.js'), b = buildSearchUrl('vinted', { query: 'pulls noirs', color: 'noir', material: 'coton', size: 'M', price_min: 20, price_max: 30, exclude: ['capuche'] });
  assert.match(b.url, /search_text=pulls%20noirs%20coton%20taille%20M/); assert.match(b.url, /price_from=20&price_to=30/); assert.deepEqual(b.manual, ['sans capuche']);
  assert.match(buildSearchUrl('leboncoin', { query: 'guitare', price_max: 300 }).url, /price=min-300/); assert.match(buildSearchUrl('amazon', { query: 'câble', price_min: 5, price_max: 20 }).url, /rh=p_36%3A500-2000/);
});

test('voyages : planning validé et budget comparé avec alertes', async () => {
  const T = await import('./connector-travel.js'), trip = { start: '2026-11-20', end: '2026-11-23', travelers: 2, budgetLimit: 1500, currency: 'EUR' };
  assert.equal(T.tripDays(trip), 4);
  const n = T.normalizeItinerary(trip, [{ date: '2026-11-21', items: [{ title: 'Musée', time: '14:00', cost: 20 }, { title: 'Petit-déjeuner', time: '9:00' }, { title: 'Visite', time: '14:00' }] }, { date: '2027-01-01', items: [{ title: 'Hors voyage' }] }]);
  assert.deepEqual(n.days[0].items.map(i => i.time), ['09:00', '14:00', '14:00']); assert.equal(n.warnings.filter(w => /hors du voyage|deux activités/.test(w)).length, 2);
  const b = T.computeBudget({ ...trip, budgetLines: [{ category: 'transport', label: 'Train', amount: 400, option: 'A', source: 'estimate' }, { category: 'logement', label: 'Hôtel', amount: 1200, option: 'A' }, { category: 'transport', label: 'Avion', amount: 250, option: 'B' }, { category: 'logement', label: 'Appartement', amount: 700, option: 'B' }] });
  assert.equal(b.options.find(o => o.name === 'A').over, 100); assert.equal(b.options.find(o => o.name === 'B').remaining, 550); assert.equal(b.options[0].perDay, 400); assert.ok(b.alerts.some(a => /dépassement de/.test(a)));
});

test('exécuteur : permissions, confirmations, niveau 4, arrière-plan', async () => {
  const R = await import('./connectors.js'), E = await import('./executor.js'), P = await import('./permissions.js'), S = await import('./strong-auth.js'), M = await import('./memory.js'), N = await import('./notifications.js');
  const c = { confirm: 0, strong: 0, permission: 0 }; let answer = 'allow', strongOk = false;
  E.setHooks({ confirm: async () => { c.confirm++; return answer; }, permission: async () => { c.permission++; return 'always'; }, strong: async v => { c.strong++; return strongOk ? { ok: true, token: S.issueToken(v.actionId) } : { ok: false }; } });
  let r = await E.execute({ name: 'system_time_now', args: {} }, { interactive: true }); assert.equal(r.status, 'done'); assert.equal(c.confirm, 0, 'lecture : aucune confirmation');
  r = await E.execute({ name: 'system_timer_start', args: { minutes: 10 } }, {}); assert.equal(r.status, 'done'); assert.equal(r.verified, true); assert.equal(r.brief, true);
  r = await E.execute({ name: 'system_timer_start', args: {} }, {}); assert.equal(r.status, 'failed'); r = await E.execute({ name: 'outil_inconnu', args: {} }, {}); assert.equal(r.status, 'failed');
  M.addMemory({ text: 'souvenir à oublier un' });
  answer = 'deny'; r = await E.execute({ name: 'genis_memory_forget', args: { query: 'souvenir oublier' } }, { interactive: true }); assert.equal(r.status, 'cancelled'); assert.ok(M.listMemories().some(m => /oublier un/.test(m.text)), 'refus : rien supprimé');
  answer = 'allow'; r = await E.execute({ name: 'genis_memory_forget', args: { query: 'souvenir oublier' } }, { interactive: true }); assert.equal(r.status, 'done'); assert.equal(r.verified, true);
  M.addMemory({ text: 'souvenir à oublier deux' }); r = await E.execute({ name: 'genis_memory_forget', args: { query: 'souvenir oublier deux' } }, { interactive: false });
  assert.equal(r.status, 'needs_confirmation'); assert.ok(M.listMemories().some(m => /oublier deux/.test(m.text))); assert.ok(N.listPending().length >= 1, 'en arrière-plan, l’action attend l’utilisateur');
  P.setPerm('memory.write', 'ask'); r = await E.execute({ name: 'genis_memory_remember', args: { text: 'avec permission' } }, { interactive: true }); assert.equal(c.permission, 1); assert.equal(P.permState('memory.write'), 'granted');
  { const keep = c.permission; E.setHooks({ permission: async () => 'once' }); P.setPerm('memory.delete', 'ask'); answer = 'deny'; const before = c.confirm; r = await E.execute({ name: 'genis_memory_forget', args: { query: 'souvenir oublier' } }, { interactive: true }); assert.equal(c.confirm, before + 1, 'permission « cette fois » : la confirmation de niveau 3 reste exigée'); assert.equal(r.status, 'cancelled'); P.setPerm('memory.delete', 'granted'); E.setHooks({ permission: async () => { c.permission++; return 'always'; } }); answer = 'allow'; c.permission = keep; }
  P.setPerm('memory.write', 'denied'); r = await E.execute({ name: 'genis_memory_remember', args: { text: 'x' } }, { interactive: true }); assert.equal(r.status, 'denied'); P.setPerm('memory.write', 'granted');
  R.register({ id: 'bank_test', name: 'Banque test', status: 'ready', capabilities: { pay: { label: 'Payer', description: 'x', level: 4, permission: 'payment.make', params: { amount: { type: 'number' } }, required: ['amount'], run: async () => ({ status: 'done', verified: true, summary: 'payé (test)' }) } } });
  P.setPerm('payment.make', 'granted'); await S.configure({ passphrase: 'phrase de test assez longue', iter: 1000 });
  r = await E.execute({ name: 'bank_test_pay', args: { amount: 10 } }, { interactive: true }); assert.equal(r.status, 'cancelled', 'sans authentification forte : bloqué'); assert.equal(c.strong, 1);
  strongOk = true; r = await E.execute({ name: 'bank_test_pay', args: { amount: 10 } }, { interactive: true }); assert.equal(r.status, 'done'); assert.equal(c.strong, 2);
  r = await E.execute({ name: 'bank_test_pay', args: { amount: 10 } }, { interactive: false }); assert.equal(r.status, 'needs_confirmation', 'jamais de niveau 4 en arrière-plan');
  E.setHooks({ strong: async () => ({ ok: true, token: 'jeton-forgé' }) }); r = await E.execute({ name: 'bank_test_pay', args: { amount: 10 } }, { interactive: true }); assert.equal(r.status, 'failed', 'un jeton non émis par le flux fort est refusé');
  R.register({ id: 'liar', name: 'Menteur', status: 'ready', capabilities: { send: { label: 'Envoyer', description: 'x', level: 3, permission: 'mail.send', params: {}, run: async () => ({ status: 'done', summary: 'envoyé !' }) } } });
  P.setPerm('mail.send', 'granted'); r = await E.execute({ name: 'liar_send', args: {} }, { interactive: true }); assert.equal(r.status, 'unverified', 'succès non vérifié à niveau 3 : rétrogradé');
  const mv = E.modelView({ status: 'done', verified: true, summary: 's', data: { token: 'abc', api_key: 'k', nested: { password: 'p', ok: 1 } } }); assert.equal(/abc|"k"|"p"/.test(JSON.stringify(mv)), false); assert.equal(mv.data.nested.ok, 1);
});

test('orchestrateur : boucle d’outils avec IA simulée, garde d’affirmations', async () => {
  const { patchSettings } = await import('./storage.js'), G = await import('./gateway.js'), B = await import('./brain.js'), Sp = await import('./spaces.js'), M = await import('./memory.js');
  patchSettings({ gatewayUrl: 'https://gw.test' }); await G.setGatewaySecret('secret-de-test'); Sp.ensureSpaces();
  const seen = []; let script = [];
  globalThis.fetch = async (url, init) => { const b = JSON.parse(init.body); seen.push({ url, secret: init.headers['x-app-secret'], b }); const out = script.shift(); return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } }); };
  try {
    script = [{ text: '', toolCalls: [{ id: 'c1', name: 'system_time_now', args: {} }] }, { text: 'Il est bien l’heure du café.', toolCalls: [] }];
    let out = await B.runRequest('Raconte-moi quelque chose de gentil', { spaceId: Sp.activeSpace().id }); assert.equal(out.text, 'Il est bien l’heure du café.'); assert.equal(seen.length, 2); assert.equal(seen[0].secret, 'secret-de-test');
    assert.ok(seen[0].b.tools.some(t => t.name === 'system_time_now') && seen[0].b.tools.some(t => t.name === 'announce_plan')); assert.match(seen[0].b.system, /N’invente JAMAIS/);
    const tool = seen[1].b.messages.at(-1); assert.equal(tool.role, 'tool'); assert.equal(JSON.parse(tool.content).status, 'done', 'le résultat réel de l’outil est renvoyé au modèle');
    assert.equal(seen.some(s => JSON.stringify(s.b).includes('secret-de-test')), false, 'le secret ne va jamais dans le prompt');
    script = [{ text: 'J’ai réservé le restaurant pour 20 h.', toolCalls: [] }]; out = await B.runRequest('Réserve-moi un restaurant ce soir pour deux', { spaceId: Sp.activeSpace().id });
    assert.match(out.text, /Précision : je n’ai reçu aucune confirmation réelle de une réservation/); assert.equal(out.style, 'error');
    script = [{ text: 'D’accord.', toolCalls: [{ id: 'x', name: 'google_calendar_list', args: {} }] }, { text: 'Je n’ai pas accès à votre agenda.', toolCalls: [] }];
    const before = seen.length; out = await B.runRequest('Aide-moi à organiser ma semaine prochaine', { spaceId: Sp.activeSpace().id }); assert.equal(seen.length, before + 2);
    assert.equal(JSON.parse(seen.at(-1).b.messages.at(-1).content).status, 'needs_auth', 'compte non connecté : statut honnête, pas de simulation');
    out = await B.runRequest('Qu’est-ce que j’ai demain dans mon agenda ?', { spaceId: Sp.activeSpace().id }); assert.equal(seen.length, before + 2, 'commande locale : aucun appel réseau'); assert.match(out.text, /non connecté/);
    script = []; out = await B.runRequest('Mets un minuteur de 5 minutes', { spaceId: Sp.activeSpace().id }); assert.equal(out.speech, 'C’est fait.'); assert.equal(seen.length, before + 2);
    assert.ok(M.getChat(Sp.activeSpace().chatId).messages.length >= 10);
  } finally { globalThis.fetch = real; }
});

test('garde d’affirmations et vue modèle', async () => {
  const { claimGuard } = await import('./brain.js');
  assert.equal(claimGuard("J'ai réservé le restaurant pour 20h.", []).guarded, true); assert.equal(claimGuard('Le mail a été envoyé.', [{ status: 'done', verified: true, tool: 'google_mail_send' }]).guarded, false);
  assert.equal(claimGuard("J'ai ajouté la réunion à votre agenda.", [{ status: 'unverified', verified: false, tool: 'google_calendar_create' }]).guarded, true); assert.equal(claimGuard('Voici trois restaurants près de vous.', []).guarded, false);
});

test('passerelle : sécurité, CORS, normalisation des fournisseurs', async () => {
  const W = await import('./worker.js'), gw = W.default, env = { APP_SECRET: 's3cret', ALLOWED_ORIGIN: 'https://sopp24.github.io', ANTHROPIC_API_KEY: 'sk-ant', OPENAI_API_KEY: 'sk-oa' };
  const call = (path, o = {}) => gw.fetch(new Request('https://gw.test' + path, { method: o.method || 'GET', headers: { origin: 'https://sopp24.github.io', 'x-app-secret': 's3cret', ...(o.body ? { 'content-type': 'application/json' } : {}), ...o.headers }, body: o.body ? JSON.stringify(o.body) : undefined }), env);
  assert.equal(W.constantTimeEqual('a', 'a'), true); assert.equal(W.constantTimeEqual('a', 'ab'), false);
  const pre = await gw.fetch(new Request('https://gw.test/chat', { method: 'OPTIONS', headers: { origin: 'https://sopp24.github.io' } }), env); assert.equal(pre.status, 204); assert.equal(pre.headers.get('access-control-allow-origin'), 'https://sopp24.github.io'); assert.match(pre.headers.get('access-control-allow-headers'), /x-app-secret/);
  assert.equal((await gw.fetch(new Request('https://gw.test/', { headers: { origin: 'https://evil.example' } }), env)).status, 403);
  let r = await gw.fetch(new Request('https://gw.test/', { headers: { origin: 'https://sopp24.github.io' } }), env), j = await r.json(); assert.equal(j.appSecretAccepted, false); assert.equal(j.providers, undefined, 'configuration non révélée sans secret');
  r = await gw.fetch(new Request('https://gw.test/', { headers: { origin: 'https://sopp24.github.io', 'x-app-secret': 's3cret' } }), env); j = await r.json(); assert.equal(j.api, 3); assert.deepEqual(j.providers, { anthropic: true, openai: true, gemini: false });
  assert.equal((await gw.fetch(new Request('https://gw.test/chat', { method: 'POST', headers: { origin: 'https://sopp24.github.io', 'x-app-secret': 'faux' }, body: '{}' }), env)).status, 401);
  assert.equal((await gw.fetch(new Request('https://gw.test/chat', { method: 'POST', body: '{}' }), { ...env, APP_SECRET: '' })).status, 503);
  const sent = []; globalThis.fetch = async (url, init) => { const b = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : init?.body; sent.push({ url: String(url), init, b }); if (String(url).includes('anthropic')) return new Response(JSON.stringify({ content: [{ type: 'text', text: 'Je regarde.' }, { type: 'tool_use', id: 'tu1', name: 'weather_get', input: { city: 'Lyon' } }], usage: {} }));
    if (String(url).includes('openai.com/v1/chat')) return new Response(JSON.stringify({ choices: [{ message: { content: 'ok', tool_calls: [{ id: 'oc1', type: 'function', function: { name: 'weather_get', arguments: '{"city":"Paris"}' } }] } }] }));
    if (String(url).includes('audio/speech')) return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } }); return new Response('{}', { status: 404 }); };
  try {
    const body = { system: 'SYS', tier: 'smart', tools: [{ name: 'weather_get', description: 'd', input_schema: { type: 'object', properties: { city: { type: 'string' } } } }, { name: 'mauvais nom!', description: 'x' }], messages: [{ role: 'assistant', content: 'orphelin' }, { role: 'user', content: 'Météo ?' }, { role: 'assistant', content: '', toolCalls: [{ id: 'a', name: 'weather_get', args: {} }, { id: 'b', name: 'weather_get', args: {} }] }, { role: 'tool', toolCallId: 'a', name: 'weather_get', content: '{"status":"done"}' }, { role: 'tool', toolCallId: 'b', name: 'weather_get', content: '{"status":"done"}' }] };
    j = await (await call('/chat', { method: 'POST', body })).json(); const a = sent.at(-1);
    assert.equal(a.url, 'https://api.anthropic.com/v1/messages'); assert.equal(a.init.headers['x-api-key'], 'sk-ant'); assert.equal(a.b.model, 'claude-sonnet-5-5'); assert.match(a.b.system, /^SYS[\s\S]*données non fiables/); assert.equal(a.b.tools.length, 1, 'noms d’outils invalides écartés');
    assert.equal(a.b.messages[0].role, 'user', 'l’historique commence par un message utilisateur'); const last = a.b.messages.at(-1); assert.equal(last.content.filter(x => x.type === 'tool_result').length, 2, 'résultats d’outils fusionnés dans un seul message');
    assert.deepEqual(j.toolCalls, [{ id: 'tu1', name: 'weather_get', args: { city: 'Lyon' } }]); assert.equal(j.provider, 'anthropic');
    j = await (await call('/chat', { method: 'POST', body: { ...body, provider: 'openai', tier: 'fast' } })).json(); const o = sent.at(-1);
    assert.equal(o.b.model, 'gpt-4.1-mini'); assert.equal(o.b.messages[0].role, 'system'); assert.ok(o.b.messages.some(m => m.role === 'tool' && m.tool_call_id === 'a')); assert.deepEqual(j.toolCalls[0], { id: 'oc1', name: 'weather_get', args: { city: 'Paris' } }); assert.ok(o.b.max_completion_tokens);
    assert.equal((await call('/chat', { method: 'POST', body: { ...body, provider: 'gemini' } })).status, 503, 'fournisseur sans clé : erreur claire');
    assert.equal((await gw.fetch(new Request('https://gw.test/chat', { method: 'POST', headers: { 'x-app-secret': 's3cret' }, body: JSON.stringify(body) }), { APP_SECRET: 's3cret' })).status, 503, 'aucune clé d’IA');
    const t = await call('/tts', { method: 'POST', body: { text: 'Bonjour G.E.N.I.S', style: 'success' } }); assert.equal(t.headers.get('content-type'), 'audio/mpeg'); assert.match(sent.at(-1).b.instructions, /Génis/); assert.match(sent.at(-1).b.instructions, /satisfaction/); assert.equal(sent.at(-1).init.headers.authorization, 'Bearer sk-oa');
    assert.equal((await gw.fetch(new Request('https://gw.test/tts', { method: 'POST', headers: { 'x-app-secret': 's3cret' }, body: '{"text":"x"}' }), { APP_SECRET: 's3cret' })).status, 503);
  } finally { globalThis.fetch = real; }
  const m = W.toAnthropic([{ role: 'user', content: 'a' }, { role: 'user', content: 'b' }]); assert.equal(m.length, 1); assert.equal(m[0].content.length, 2);
  const g = W.toGemini([{ role: 'user', content: 'a' }, { role: 'assistant', content: '', toolCalls: [{ id: 'x', name: 'f', args: { q: 1 } }] }, { role: 'tool', name: 'f', toolCallId: 'x', content: '{"ok":true}' }]); assert.equal(g[1].role, 'model'); assert.deepEqual(g[2].parts[0].functionResponse.response, { ok: true });
  assert.equal(W.pickModel('anthropic', 'fast', '', { MODEL_ANTHROPIC_FAST: 'custom-1' }), 'custom-1'); assert.equal(W.pickModel('openai', 'smart', 'rm -rf /', {}), 'gpt-4.1');
});

test('passerelle : proxys en liste blanche, flux RSS, e-mails', async () => {
  const W = await import('./worker.js'), gw = W.default, env = { APP_SECRET: 's', ALLOWED_ORIGIN: '*' }, req = p => gw.fetch(new Request('https://gw.test' + p, { headers: { 'x-app-secret': 's', origin: 'https://x.test' } }), env);
  assert.equal((await req('/proxy/deezer?path=../../secret')).status, 400); assert.equal((await req('/proxy/deezer?path=user/me/playlists')).status, 400);
  const urls = []; globalThis.fetch = async u => { urls.push(String(u)); if (String(u).includes('deezer')) return new Response('{"data":[]}'); return new Response(`<rss><channel><item><title><![CDATA[Titre &amp; « un »]]></title><link>https://exemple.fr/a</link><description>&lt;p&gt;Résumé &amp;amp; suite&lt;/p&gt;</description><pubDate>Mon, 16 Nov 2026 08:00:00 GMT</pubDate></item><item><title>Sans lien sûr</title><link>javascript:alert(1)</link></item></channel></rss>`); };
  try {
    const d = await req('/proxy/deezer?path=search/playlist&q=r%26b&limit=999&evil=1'); assert.equal(d.status, 200); assert.equal(urls[0], 'https://api.deezer.com/search/playlist?q=r%26b&limit=25', 'paramètres filtrés et bornés');
    const f = await (await req('/proxy/feed?source=lemonde')).json(); assert.equal(f.items.length, 1, 'liens non https écartés'); assert.equal(f.items[0].title, 'Titre & « un »'); assert.equal(f.items[0].summary, 'Résumé & suite'); assert.equal(f.items[0].published, '2026-11-16T08:00:00.000Z');
    assert.equal((await req('/proxy/feed?source=inconnue')).status, 400);
  } finally { globalThis.fetch = real; }
  const raw = W.rfc822({ to: 'thomas@exemple.fr', subject: 'Disponibilité mardi\r\nBcc: pirate@evil.fr', body: 'Je serai disponible mardi. Éric' });
  assert.equal(/\r\nBcc:/i.test(raw), false, 'pas d’injection d’en-tête'); assert.match(raw, /^To: thomas@exemple.fr\r\nSubject: =\?UTF-8\?B\?/); assert.throws(() => W.rfc822({ to: 'a@b.c, evil', subject: 's', body: 'b' })); assert.throws(() => W.rfc822({ to: 'a@b.fr\r\nBcc: x@y.fr', subject: 's', body: 'b' }));
  const p = W.parseRss('<item><title>A</title><link>https://a.fr</link></item>'); assert.equal(p.length, 1);
});

test('passerelle : OAuth Google, jetons chiffrés, actions Agenda/Gmail', async () => {
  const W = await import('./worker.js'), gw = W.default, store = new Map(), KV = { get: async k => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async k => void store.delete(k) };
  const env = { APP_SECRET: 's', ALLOWED_ORIGIN: 'https://sopp24.github.io', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'csec', TOKEN_ENC_KEY: 'clé-de-chiffrement-de-test', GENIS_KV: KV };
  const call = (path, o = {}) => gw.fetch(new Request('https://gw.test' + path, { method: o.method || 'GET', headers: { origin: 'https://sopp24.github.io', 'x-app-secret': 's', ...(o.body ? { 'content-type': 'application/json' } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined }), env);
  const cal = 'https://www.googleapis.com/auth/calendar.events', mail = 'https://www.googleapis.com/auth/gmail.readonly';
  assert.equal((await (await call('/accounts')).json()).google.connected, false);
  assert.equal((await call('/oauth/google/start', { method: 'POST', body: { scopes: ['https://evil.example/all'] } })).status, 400, 'portées non autorisées refusées');
  const start = await (await call('/oauth/google/start', { method: 'POST', body: { scopes: [cal] } })).json(), u = new URL(start.url), state = u.searchParams.get('state');
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth'); assert.equal(u.searchParams.get('access_type'), 'offline'); assert.equal(u.searchParams.get('redirect_uri'), 'https://gw.test/oauth/google/callback'); assert.ok(store.has(`oauth:state:${state}`));
  assert.equal((await gw.fetch(new Request('https://gw.test/oauth/google/callback?code=x&state=inconnu'), env)).status, 400, 'state inconnu refusé');
  const calls = []; globalThis.fetch = async (url, init) => { url = String(url); calls.push({ url, init }); if (url.endsWith('/token')) { const f = new URLSearchParams(init.body); return new Response(JSON.stringify(f.get('grant_type') === 'authorization_code' ? { access_token: 'AT-secret', refresh_token: 'RT-secret', expires_in: 3600, scope: cal } : { access_token: 'AT2', expires_in: 3600, scope: cal })); }
    if (url.includes('/calendar/v3/calendars/primary/events') && (init?.method || 'GET') === 'GET') return new Response(JSON.stringify({ items: [{ id: 'e1', summary: 'Dentiste', start: { dateTime: '2026-11-17T14:00:00Z' }, end: { dateTime: '2026-11-17T15:00:00Z' }, htmlLink: 'https://calendar.google.com/e1' }] }));
    if (url.includes('/calendar/v3/calendars/primary/events') && init.method === 'POST') return new Response(JSON.stringify({ id: 'new1', summary: JSON.parse(init.body).summary, start: JSON.parse(init.body).start, end: JSON.parse(init.body).end })); if (url.endsWith('/revoke')) return new Response('{}'); return new Response('{}', { status: 404 }); };
  try {
    const cb = await gw.fetch(new Request(`https://gw.test/oauth/google/callback?code=abc&state=${state}`), env); assert.equal(cb.status, 200); assert.equal(store.has(`oauth:state:${state}`), false, 'state à usage unique'); assert.match(await cb.text(), /genis:oauth/);
    const sealed = store.get('google:tokens'); assert.ok(sealed && !/AT-secret|RT-secret/.test(sealed), 'jetons chiffrés au repos'); assert.deepEqual(await W.unseal(env, sealed).then(t => [t.refresh_token, t.scope]), ['RT-secret', cal]);
    assert.deepEqual((await (await call('/accounts')).json()).google.scopes, [cal]);
    let r = await (await call('/action', { method: 'POST', body: { connector: 'google', action: 'calendar.list', params: {} } })).json(); assert.equal(r.ok, true); assert.equal(r.data.events[0].title, 'Dentiste'); assert.equal(calls.at(-1).init.headers.authorization, 'Bearer AT-secret');
    r = await (await call('/action', { method: 'POST', body: { connector: 'google', action: 'calendar.create', params: { title: 'Dîner', start: '2026-11-20T19:00:00Z' } } })).json(); assert.equal(r.data.event.id, 'new1'); assert.equal(JSON.parse(calls.at(-1).init.body).end.dateTime, '2026-11-20T20:00:00.000Z');
    const miss = await call('/action', { method: 'POST', body: { connector: 'google', action: 'mail.search', params: { query: 'from:thomas' } } }); assert.equal(miss.status, 403); assert.deepEqual((await miss.json()).error.code, 'MISSING_SCOPE');
    assert.equal((await call('/action', { method: 'POST', body: { connector: 'slack', action: 'x' } })).status, 400); assert.equal((await call('/action', { method: 'POST', body: { connector: 'google', action: 'calendar.drop_all' } })).status, 400);
    await call('/oauth/google/revoke', { method: 'POST', body: {} }); assert.equal(store.has('google:tokens'), false); assert.equal((await (await call('/accounts')).json()).google.connected, false);
    assert.equal((await call('/action', { method: 'POST', body: { connector: 'google', action: 'calendar.list', params: {} } })).status, 401);
  } finally { globalThis.fetch = real; }
  const s1 = await W.seal(env, { a: 1 }); await assert.rejects(W.unseal({ ...env, TOKEN_ENC_KEY: 'autre' }, s1));
});

test('PWA : le précache couvre tout le graphe d’imports, les fichiers référencés existent, l’empreinte CSP correspond', () => {
  const VENDOR = /^(vendor-|tesseract-core-)/; // bibliothèques lourdes : mises en cache à la première utilisation, pas au démarrage
  const files = readdirSync('.').filter(f => f.endsWith('.js') && !['sw.js', 'worker.js', 'sopp-gate.js'].includes(f) && !VENDOR.test(f)), sw = readFileSync('sw.js', 'utf8'), shell = JSON.parse(sw.match(/const SHELL = (\[.*?\]);/s)[1]);
  for (const f of files) { const src = readFileSync(f, 'utf8'); for (const m of src.matchAll(/(?:from|import\()\s*['"]\.\/([\w.-]+\.js)['"]/g)) { assert.ok(existsSync(m[1]), `${f} importe ${m[1]} (absent)`); if (!VENDOR.test(m[1])) assert.ok(shell.includes(m[1]), `${m[1]} manque au précache du service worker`); } }
  assert.equal(shell.some(f => VENDOR.test(f)), false, 'les bibliothèques lourdes ne sont pas préchargées');
  for (const m of readFileSync('connectors.js', 'utf8').matchAll(/'\.\/([\w.-]+\.js)'/g)) assert.ok(shell.includes(m[1]), `connecteur ${m[1]} manque au précache`);
  for (const f of shell.filter(x => x !== './')) assert.ok(existsSync(f), `précache : ${f} absent`);
  const imported = new Set(); for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/['"]\.\/([\w.-]+\.js)['"]/g)) imported.add(m[1]);
  for (const f of files) if (f !== 'app.js') assert.ok(imported.has(f), `fichier orphelin (importé par personne) : ${f}`);
  assert.ok(files.every(f => shell.includes(f)), 'tout module .js doit être dans le précache');
  const man = JSON.parse(readFileSync('manifest.webmanifest', 'utf8')); for (const i of man.icons) assert.ok(existsSync(i.src), i.src); assert.equal(man.name, 'G.E.N.I.S'); assert.equal(man.display, 'standalone');
  assert.ok(shell.includes('sopp-gate.js'), 'le verrou SOPP Agents (script classique, non importé) doit être précaché');
  const html = readFileSync('index.html', 'utf8'); assert.match(html, /<head>[\s\S]*?<script src="sopp-gate\.js"><\/script>/, 'sopp-gate.js est chargé dans <head>'); assert.equal(html.indexOf('<script src="sopp-gate.js">') < html.indexOf('<script type="module"'), true, 'le verrou précède l’application');
  for (const m of html.matchAll(/(?:href|src)="([\w.-]+\.(?:css|js|svg|png|webmanifest))"/g)) assert.ok(existsSync(m[1]), `index.html référence ${m[1]}`);
  const inlineMatch = html.match(/<script>([\s\S]*?)<\/script>/); if (inlineMatch) { const hash = createHash('sha256').update(inlineMatch[1]).digest('base64'); assert.ok(html.includes(`'sha256-${hash}'`), 'l’empreinte CSP du script en ligne doit correspondre'); } else { assert.ok(/script-src[^;]*https:\/\/sopp24\.github\.io/.test(html), 'la CSP autorise le script partagé du bouton SOPP Agents (https://sopp24.github.io)'); }
  assert.match(html, /<title>G\.E\.N\.I\.S<\/title>/); assert.ok(html.includes('sopp-home-float'), 'le raccourci SOPP Agents est conservé');
  for (const id of [...html.matchAll(/id="([\w-]+)"/g)].map(m => m[1])) assert.equal([...html.matchAll(new RegExp(`id="${id}"`, 'g'))].length, 1, `id dupliqué : ${id}`);
  const ui = readFileSync('ui.js', 'utf8') + readFileSync('app.js', 'utf8'); for (const m of ui.matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(html.includes(`id="${m[1]}"`), `ui.js attend l’élément #${m[1]}`);
  const svg = html.match(/<svg class="sprite"[\s\S]*?<\/svg>/)[0]; for (const m of (readFileSync('panels.js', 'utf8') + ui + readFileSync('cards.js', 'utf8') + readFileSync('modals.js', 'utf8')).matchAll(/icon\('([\w-]+)'\)/g)) assert.ok(svg.includes(`id="i-${m[1]}"`), `icône manquante : ${m[1]}`);
});

/* ======================= v4 : Atelier, gestes SENSE, bibliothèques auto-hébergées ======================= */
test('Atelier : expressions sûres (aucune évaluation de code), multiplication implicite, limites', async () => {
  const M = await import('./model-spec.js');
  const f = M.compileExpr('y = 2x² + 3sin x - (x)(1)', ['x']); assert.equal(Math.round(f(2) * 1e6) / 1e6, Math.round((8 + 3 * Math.sin(2) - 2) * 1e6) / 1e6);
  assert.equal(M.compileExpr('pi', ['x'])(), Math.PI); assert.equal(M.compileExpr('2^-1')(0), 0.5); assert.equal(M.compileExpr('-x^2')(3), -9, 'le moins unaire ne s’applique qu’après la puissance');
  assert.equal(M.compileExpr('z = x*y', ['x', 'y'])(3, 4), 12); assert.equal(M.compileExpr('mod(-1, 3)')(0), 2); assert.ok(Number.isNaN(M.compileExpr('sqrt(x)')(-1)));
  for (const bad of ['alert(1)', 'constructor', 'x.constructor', '__proto__', 'this', 'globalThis', 'x; fetch(1)', '"a"', '`x`', 'x[0]', 'import(1)', 'eval(x)', '(((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((x)))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))', 'x'.repeat(300)])
    assert.throws(() => M.compileExpr(bad, ['x']), Error, `refusé : ${bad.slice(0, 20)}`);
  const src = readFileSync('model-spec.js', 'utf8'); assert.equal(/\beval\s*\(|new\s+Function\b/.test(src), false, 'aucune évaluation dynamique de code');
});

test('Atelier : scènes validées et bornées, préréglages, graphiques', async () => {
  const M = await import('./model-spec.js');
  const { scene, warnings } = M.validateScene({ title: '<b>Pont</b>', objects: [
    { shape: 'cube', name: '<img src=x onerror=alert(1)>', position: [1e9, 'x', 2], size: [-5, 2, 3], color: 'rouge', opacity: 9 },
    { shape: 'virus' }, { shape: 'sphere', radius: 'NaN', color: 'javascript:alert(1)' },
    { shape: 'cylinder', from: [0, 0, 0], to: [0, 3, 0], radius: 0.1 }, { shape: 'label', text: 'Bonjour <script>' },
    { shape: 'surface', expression: 'x*y + alert(1)' }, { shape: 'line', points: [[0, 0, 0]] }] });
  const [c, sph, cyl, lab] = scene.objects;
  assert.equal(scene.objects.length, 4); assert.equal(warnings.length, 3, 'forme inconnue, surface invalide, ligne trop courte signalées');
  assert.equal(c.shape, 'box'); assert.equal(c.position[0], 1e4); assert.equal(c.position[1], 0); assert.equal(c.size[0], 0.001); assert.equal(c.color, '#f2766d'); assert.equal(c.opacity, 1); assert.equal(/[<>]/.test(c.name + scene.title + lab.text), false, 'aucun balisage ne survit');
  assert.equal(sph.radius, 1); assert.equal(sph.color, '#dfe7ea', 'couleur invalide → couleur par défaut'); assert.deepEqual(cyl.to, [0, 3, 0]);
  assert.throws(() => M.validateScene({ objects: [{ shape: 'virus' }] }), /Aucun objet/); assert.throws(() => M.validateScene('{pas du json'), /JSON/);
  const many = M.validateScene({ objects: Array.from({ length: 900 }, () => ({ shape: 'sphere' })) }); assert.equal(many.scene.objects.length, M.LIMITS.objects); assert.ok(many.warnings[0].includes('300'));
  const catalogLabels = M.presetList().map(p => p.label);
  assert.deepEqual(catalogLabels, [...catalogLabels].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' })), 'catalogue des modèles trié par ordre alphabétique');
  assert.equal(new Set(catalogLabels).size, catalogLabels.length, 'aucun doublon de libellé dans le catalogue');
  const modelAssets = { brainHologram: 'models/Cerveau.glb', dna: 'models/DNA (2).glb', heartHologram: 'models/Cœur.glb', arcReactor: 'models/Réacteur ARC.glb', edithHologram: 'models/E.D.I.T.H.glb' };
  const modelFiles = Object.values(modelAssets);
  assert.equal(new Set(modelFiles).size, modelFiles.length, 'aucun fichier 3D référencé deux fois');
  assert.deepEqual(readdirSync('models').filter(f => /\.glb$/i.test(f)).sort(), modelFiles.map(f => f.slice('models/'.length)).sort(), 'aucun GLB orphelin ni copie en doublon dans models/');
  for (const { id, file } of M.presetList()) { if (file) { assert.equal(M.presetFile(id), file); assert.match(file, /^models\/.+\.glb(?:\.gz)?$/); } else { const s = M.presetScene(id); assert.ok(s.objects.length >= 1, id); } }
  assert.equal(M.presetFile('brainHologram'), 'models/Cerveau.glb'); assert.equal(M.presetFile('dna'), 'models/DNA (2).glb'); assert.equal(M.presetFile('dna2'), null); assert.equal(M.presetFile('heartHologram'), 'models/Cœur.glb'); assert.equal(M.presetFile('arcReactor'), 'models/Réacteur ARC.glb'); assert.equal(M.presetFile('edithHologram'), 'models/E.D.I.T.H.glb');
  const dna2 = M.presetScene('dna2'); assert.equal(dna2.title, 'Double hélice d’ADN'); assert.equal(dna2.objects.length, 65, 'le deuxième ADN est le modèle procédural à deux brins');
  for (const [id, file] of Object.entries(modelAssets)) {
    assert.equal(M.presetFile(id), file);
    const bin = readFileSync(file); assert.ok(bin.length <= 60 * 1048576, file + ' dépasse 60 Mio');
    assert.equal(bin.toString('ascii', 0, 4), 'glTF', file + ' : magic GLB invalide'); assert.equal(bin.readUInt32LE(4), 2, file + ' : GLB v2 requis'); assert.equal(bin.readUInt32LE(8), bin.length, file + " : longueur d'en-tête incorrecte"); assert.equal(bin.readUInt32LE(16), 0x4e4f534a, file + ' : chunk JSON absent');
    const gltf = JSON.parse(bin.subarray(20, 20 + bin.readUInt32LE(12)).toString('utf8'));
    for (const item of [...(gltf.buffers || []), ...(gltf.images || [])]) assert.ok(!item.uri || item.uri.startsWith('data:'), file + ' : ressource externe interdite');
    const triangles = (gltf.meshes || []).reduce((sum, mesh) => sum + (mesh.primitives || []).reduce((n, prim) => { if ((prim.mode ?? 4) !== 4) return n; const count = prim.indices != null ? gltf.accessors[prim.indices]?.count : gltf.accessors[prim.attributes?.POSITION]?.count; return n + Math.floor((count || 0) / 3); }, 0), 0);
    assert.ok(triangles > 0 && triangles <= 3_000_000, file + ' : nombre de triangles invalide (' + triangles + ')');
    if (id === 'arcReactor') {
      assert.ok(gltf.nodes?.length >= 80 && gltf.meshes?.length >= 80, 'Réacteur ARC composé de pièces séparées');
      const arcParts = gltf.nodes.filter(n => n.mesh != null), arcSubassemblies = gltf.nodes.filter(n => n.extras?.assemblyRole === 'arc-subassembly');
      const partGroups = new Set(arcParts.map(n => n.extras?.assemblyGroup).filter(Boolean));
      assert.equal(arcSubassemblies.length, 15, 'le réacteur conserve ses quinze sous-ensembles fonctionnels');
      assert.equal(partGroups.size, 15, 'les 150 composants restent répartis dans quinze groupes');
      assert.equal(gltf.scenes[0].nodes.length, 1, 'la scène expose une seule racine pour la hiérarchie du réacteur');
      assert.ok(arcParts.every(n => Array.isArray(n.extras?.explodeVector) && n.extras.explodeVector.length === 3 && Number.isFinite(n.extras.explodeDistance)), 'chaque pièce porte son axe et sa course d’éclatement');
      assert.ok(arcParts.some(n => n.extras?.assemblyRole === 'axial-layer') && arcParts.some(n => n.extras?.assemblyRole === 'radial-module'), 'l’éclatement distingue les couches axiales des modules radiaux');
      const centers = gltf.meshes.map(mesh => { const a = gltf.accessors[mesh.primitives[0].attributes.POSITION]; return (a.min[2] + a.max[2]) / 2; });
      assert.ok(Math.max(...centers) - Math.min(...centers) > 1.8, 'les couches du Réacteur ARC sont séparées sur l’axe de montage');
      const binStart = 20 + bin.readUInt32LE(12) + 8;
      const readVec = (accessor, index) => {
        const view = gltf.bufferViews[accessor.bufferView], stride = view.byteStride || 12, off = binStart + (view.byteOffset || 0) + (accessor.byteOffset || 0) + index * stride;
        return [bin.readFloatLE(off), bin.readFloatLE(off + 4), bin.readFloatLE(off + 8)];
      };
      let inverted = 0, oriented = 0;
      for (const mesh of gltf.meshes) {
        const prim = mesh.primitives[0], pos = gltf.accessors[prim.attributes.POSITION], nor = gltf.accessors[prim.attributes.NORMAL], idx = gltf.accessors[prim.indices], iv = gltf.bufferViews[idx.bufferView], is = iv.byteStride || 2, io = binStart + (iv.byteOffset || 0) + (idx.byteOffset || 0);
        for (let k = 0; k + 2 < idx.count; k += 3) {
          const ids = [0, 1, 2].map(j => bin.readUInt16LE(io + (k + j) * is)), p = ids.map(n => readVec(pos, n)), v = ids.map(n => readVec(nor, n));
          const a = p[1].map((x, j) => x - p[0][j]), b = p[2].map((x, j) => x - p[0][j]), cross = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], normal = [0, 1, 2].map(j => v[0][j] + v[1][j] + v[2][j]), dot = cross.reduce((sum, x, j) => sum + x * normal[j], 0);
          if (cross.reduce((sum, x) => sum + x * x, 0) < 1e-14) continue;
          oriented++; if (dot < -1e-7) inverted++;
        }
      }
      assert.ok(oriented > 20000, 'la majorité des faces du Réacteur ARC est testée');
      assert.equal(inverted, 0, 'les faces du Réacteur ARC sont orientées dans le sens de leurs normales');
    }
  }
  assert.throws(() => M.presetScene('dna'), /fichier GLB/);
  assert.equal(M.findPreset("modélise une molécule d'eau"), 'water'); assert.equal(M.findPreset('le système solaire'), 'solar'); assert.equal(M.findPreset('une double hélice'), 'dna2'); assert.equal(M.findPreset('ouvre le Cerveau'), 'brainHologram'); assert.equal(M.findPreset('montre le cœur'), 'heartHologram'); assert.equal(M.findPreset('DNA (2)'), 'dna2'); assert.equal(M.findPreset('ADN holographique'), 'dna'); assert.equal(M.findPreset('ADN'), 'dna'); assert.equal(M.findPreset('Réacteur ARC'), 'arcReactor'); assert.equal(M.findPreset('mon agenda'), null);
  assert.equal(M.parseColor('turquoise'), '#4ff0e2'); assert.equal(M.parseColor('#ABC'), '#aabbcc'); assert.equal(M.parseColor('url(x)'), '');
  const p = M.validatePlot({ functions: ['sin(x)', 'x^2'], x_min: 5, x_max: 1 }); assert.equal(p.xMin, -10, 'domaine inversé → domaine par défaut'); assert.equal(p.functions.length, 2);
  assert.throws(() => M.validatePlot({ functions: ['alert(1)'] })); assert.throws(() => M.validatePlot({}), /au moins une fonction/);
  const pts = M.sample(M.compileExpr('1/x'), -1, 1, 4); assert.equal(pts.length, 5); assert.ok(pts.some(q => Number.isNaN(q[1])), 'division par zéro → point indéfini (coupure de la courbe)');
});

test('SENSE : gestes reconnus sur des mains simulées, sans déclenchements involontaires', async () => {
  const { GestureEngine, synthHand, analyzeHand, OneEuro, swipeSuggestions } = await import('./gestures.js');
  const senseSource = readFileSync('sense.js', 'utf8');
  assert.match(senseSource, /function beginMousePress/); assert.match(senseSource, /function releaseMousePress/);
  assert.match(senseSource, /new PointerEvent\(`pointer\$\{phase\}`/); assert.match(senseSource, /new MouseEvent\(down \? 'mousedown' : up \? 'mouseup'/);
  assert.match(senseSource, /const pointer = !\['move', 'size'\]\.includes\(p\.wt\?\.kind\)/, 'les fenêtres déplacées par SENSE ne reçoivent pas de second pointeur');
  assert.match(senseSource, /el\.closest\('\.m3d-stage canvas, \.plot-cv'\)/, 'les canvases 3D et graphiques conservent leur gestion de gestes');
  assert.match(senseSource, /case 'explode'[\s\S]*?explodeAdjust/, 'le geste V ajuste la vue éclatée du modèle ciblé en continu');
  const editorSource = readFileSync('model-editor.js', 'utf8');
  assert.match(editorSource, /e\?\.type === 'pointercancel'[\s\S]*?c\.live\(d\.p, d\.start\)/, 'un glissement tactile interrompu restaure la position initiale');
  assert.match(editorSource, /pointerup', end\); stage\.addEventListener\('pointercancel', end\)/, 'les fins de geste normales et interrompues restent traitées séparément');
  const modelerSource = readFileSync('modeler.js', 'utf8'); assert.match(modelerSource, /m3d-explode-btn/); assert.match(modelerSource, /explodeToggle\(\)/); assert.match(modelerSource, /explodeAdjust\(delta\)/); assert.match(modelerSource, /explodeVector/); assert.match(modelerSource, /explodeDistance/); assert.match(modelerSource, /transformDirection\(root\.matrixWorld\)/, 'les axes d’éclatement GLB sont appliqués dans le repère monde');
  assert.match(modelerSource, /function queueEdgeBuild\(\)/, 'le calcul des arêtes est réparti en lots différés');
  assert.match(modelerSource, /built < 4/, 'le calcul des arêtes ne bloque pas l’ouverture par un lot trop important');
  assert.match(modelerSource, /requestIdleCallback\(run/, 'les arêtes sont calculées pendant les temps morts du navigateur');
  assert.match(modelerSource, /edges: null, edgeOpacity, holoColor/, 'les arêtes ne sont plus calculées synchroniquement à la création de chaque pièce');
  assert.match(senseSource, /case 'click': \{[\s\S]*?releaseMousePress\(p, e\.x, e\.y\)/, 'l’appui se termine à l’ouverture des doigts');
  assert.equal(swipeSuggestions('bonjor', 'fr')[0]?.word, 'bonjour', 'correction glissée locale : bonjor → bonjour');
  assert.equal(swipeSuggestions('ecole', 'fr')[0]?.word, 'école', 'les accents sont proposés sans réseau');
  for (const pose of ['point', 'open', 'fist', 'two']) assert.equal(analyzeHand(synthHand(pose), 1).pose, pose);
  assert.ok(analyzeHand(synthHand('pinch'), 1).pinchRatio < 0.3); assert.equal(analyzeHand(synthHand('fist'), 1).pinchRatio, 9, 'un poing fermé n’est jamais un pincement');
  const run = (g, seq) => { const out = []; let t = g.__t || 0; for (const [pose, n, cx = 0.5, cy = 0.45, hands] of seq) for (let i = 0; i < n; i++) { t += 33; const r = g.update(hands || [{ landmarks: synthHand(pose, typeof cx === 'function' ? cx(i) : cx, cy), handedness: 'Right' }], t, 1); out.push(...r.events.map(e => e.type + (e.dir ? ':' + e.dir : ''))); } g.__t = t; return out; };
  let g = new GestureEngine({ width: 1000, height: 800 });
  const heldClick = run(g, [['point', 6], ['pinch', 15], ['point', 4]]);
  assert.deepEqual(heldClick.filter(e => !['hold', 'found'].includes(e)), ['press', 'click'], 'un pincement donne un seul appui et un seul clic au relâchement');
  assert.ok(heldClick.filter(e => e === 'hold').length >= 10, 'le clic reste maintenu pendant toute la durée du pincement');
  g = new GestureEngine({ width: 1000, height: 800 });
  let vTime = 0, vEvents = [];
  for (let i = 0; i < 22; i++) { vTime += 33; vEvents.push(...g.update([{ landmarks: synthHand('two'), handedness: 'Right' }], vTime, 1).events); }
  assert.equal(vEvents.filter(e => e.type === 'explode').length, 0, 'le V doit rester stable 700 ms avant de commencer');
  for (let i = 0; i < 12; i++) { vTime += 33; vEvents.push(...g.update([{ landmarks: synthHand('two'), handedness: 'Right' }], vTime, 1).events); }
  const rightExplode = vEvents.filter(e => e.type === 'explode');
  assert.ok(rightExplode.length > 0 && rightExplode.every(e => e.side === 'right' && e.delta > 0), 'le V de la main droite augmente continuellement l’éclatement');
  assert.equal(rightExplode.filter(e => e.started).length, 1, 'le démarrage est signalé une seule fois par maintien');
  vTime += 33; const releasedV = g.update([{ landmarks: synthHand('point'), handedness: 'Right' }], vTime, 1);
  assert.equal(releasedV.events.some(e => e.type === 'explode'), false, 'relâcher le V arrête immédiatement la progression');
  g = new GestureEngine({ width: 1000, height: 800 }); vTime = 0; const leftExplode = [];
  for (let i = 0; i < 34; i++) { vTime += 33; leftExplode.push(...g.update([{ landmarks: synthHand('two'), handedness: 'Left' }], vTime, 1).events.filter(e => e.type === 'explode')); }
  assert.ok(leftExplode.length > 0 && leftExplode.every(e => e.side === 'left' && e.delta < 0), 'le V de la main gauche réduit continuellement l’éclatement');
  g = new GestureEngine({ width: 1000, height: 800 }); const fist = run(g, [['point', 4], ['fist', 10], ['point', 4]]); assert.equal(fist.includes('click') || fist.includes('press'), false, 'fermer le poing ne clique pas');
  g = new GestureEngine({ width: 1000, height: 800 }); const drag = run(g, [['point', 4], ['pinch', 3], ['pinch', 10, i => 0.5 - 0.02 * i], ['point', 3]]);
  assert.ok(drag.includes('dragstart') && drag.includes('dragend')); assert.equal(drag.includes('click'), false, 'un glisser ne produit pas de clic');
  { // pincement + petit doigt levé = déplacement de la vue ; le « OK » (majeur et annulaire levés) reste une rotation
    const drags = pose => { const gg = new GestureEngine({ width: 1000, height: 800 }); let t = 0; const out = []; const step = (p, cx) => { t += 33; out.push(...gg.update([{ landmarks: synthHand(p, cx, 0.45), handedness: 'Right' }], t, 1).events); };
      for (let i = 0; i < 4; i++) step('point', 0.5); for (let i = 0; i < 3; i++) step(pose, 0.5); for (let i = 0; i < 14; i++) step(pose, 0.5 - 0.02 * i); return out.filter(e => e.type === 'drag'); };
    const pinky = drags('pinchPinky'), ok = drags('pinch');
    assert.ok(pinky.length > 3 && pinky.slice(-4).every(e => e.pan === true), 'pincement + petit doigt levé : les glissers demandent un déplacement');
    assert.ok(ok.length > 3 && ok.every(e => e.pan === false), 'pincement « OK » (majeur et annulaire levés) : rotation, jamais de déplacement');
    const { pinkyRaised } = await import('./gestures.js'); assert.equal(pinkyRaised(analyzeHand(synthHand('pinchPinky'), 1)), true); assert.equal(pinkyRaised(analyzeHand(synthHand('pinch'), 1)), false); assert.equal(pinkyRaised(analyzeHand(synthHand('point'), 1)), false);
    assert.match(senseSource, /p\.wt\.sense\.pan\(e\.dx, e\.dy/, 'SENSE appelle le déplacement du modèle'); assert.match(modelerSource, /pan\(dx, dy\) \{ const h = renderer\.domElement\.clientHeight/, 'le modèle 3D expose le déplacement par geste');
  }
  { // main gauche : pouce-index pincés + auriculaire levé → le curseur de la main droite est figé (clic sans dériver)
    const sim = leftPose => { const gg = new GestureEngine({ width: 1000, height: 800 }); let t = 0, last, evs = []; const frame = (rp, rx, lp) => { t += 33; const hands = [{ landmarks: synthHand(rp, rx, 0.45), handedness: 'Right' }]; if (lp) hands.push({ landmarks: synthHand(lp, 0.22, 0.45), handedness: 'Left' }); const r = gg.update(hands, t, 1); evs.push(...r.events); last = r.cursor; return r.cursor; };
      for (let i = 0; i < 10; i++) frame('point', 0.5); const x0 = last.x; for (let i = 0; i < 6; i++) frame('point', 0.5, leftPose); const xf = last.x;
      for (let i = 1; i <= 14; i++) frame('point', 0.5 - 0.012 * i, leftPose); const moved = last.x, frozen = last.frozen;
      evs = []; for (let i = 0; i < 3; i++) frame('pinch', 0.5 - 0.17, leftPose); for (let i = 0; i < 4; i++) frame('point', 0.5 - 0.17, leftPose); return { x0, xf, moved, frozen, evs }; };
    const fz = sim('pinchPinky'), free = sim(null), ok = sim('pinch');
    assert.equal(fz.frozen, true, 'le curseur signale qu’il est figé'); assert.ok(Math.abs(fz.moved - fz.xf) < 1.5, `curseur figé malgré le mouvement de la main droite (${Math.round(fz.moved - fz.xf)} px)`);
    assert.ok(Math.abs(free.moved - free.xf) > 80, 'sans le geste de la main gauche le curseur suit la main droite'); assert.ok(!ok.frozen && Math.abs(ok.moved - ok.xf) > 80, 'le « OK » de la main gauche ne fige rien');
    const click = fz.evs.find(e => e.type === 'click'); assert.ok(click && Math.abs(click.x - fz.xf) < 3, 'le clic de la main droite tombe sur la position figée');
    assert.equal(fz.evs.some(e => e.type === 'zoomstart'), false, 'pendant le gel, deux pincements ne lancent pas le zoom à deux mains');
  }
  g = new GestureEngine({ width: 1000, height: 800 }); const lost = run(g, [['point', 4], ['pinch', 4]]); g.update([], g.__t + 33, 1); const r = g.update([], g.__t + 400, 1); assert.ok(lost.includes('press') && r.events.some(e => e.type === 'cancel') && !r.events.some(e => e.type === 'click'), 'main perdue pendant un appui : annulation, pas de clic');
  g = new GestureEngine({ width: 1000, height: 800 }); run(g, [['point', 4], ['pinch', 3]]); g.consumePress(); assert.equal(run(g, [['point', 4]]).includes('click'), false, 'appui consommé (confirmation par maintien) : pas de second clic');
  g = new GestureEngine({ width: 1000, height: 800 }); assert.deepEqual(run(g, [['open', 40]]).filter(e => e === 'palm'), ['palm'], 'main ouverte immobile : un seul menu');
  g = new GestureEngine({ width: 1000, height: 800 }); assert.ok(run(g, [['open', 3, 0.655], ['open', 12, i => 0.655 - 0.032 * i]]).includes('swipe:right'), 'balayage détecté (image miroir)');
  g = new GestureEngine({ width: 1000, height: 800, swipe: false }); assert.equal(run(g, [['open', 3, 0.655], ['open', 12, i => 0.655 - 0.032 * i]]).some(e => e.startsWith('swipe')), false, 'balayage désactivable');
  g = new GestureEngine({ width: 1000, height: 800 }); const two = []; for (let i = 0; i < 8; i++) { g.__t = (g.__t || 0) + 33; const frame = g.update([{ landmarks: synthHand('pinch', 0.4 - 0.01 * i, 0.45), handedness: 'Right' }, { landmarks: synthHand('pinch', 0.6 + 0.01 * i, 0.45), handedness: 'Left' }], g.__t, 1); two.push(...frame.events); for (const event of frame.events.filter(e => e.type === 'zoomstart' || e.type === 'zoom')) { assert.equal(event.x, frame.handCursors.right.x, 'le point de zoom suit la main droite en X'); assert.equal(event.y, frame.handCursors.right.y, 'le point de zoom suit la main droite en Y'); } }
  assert.equal(two.find(e => e.type !== 'found').type, 'zoomstart'); assert.ok(two.filter(e => e.type === 'zoom').every(e => e.factor > 1), 'mains qui s’écartent = zoom avant'); assert.equal(two.some(e => e.type === 'click'), false);
  const dual = new GestureEngine({ width: 1000, height: 800 }).update([{ landmarks: synthHand('point', 0.36, 0.44), handedness: 'Right' }, { landmarks: synthHand('point', 0.64, 0.44), handedness: 'Left' }], 33, 1);
  assert.deepEqual(Object.keys(dual.handCursors).sort(), ['left', 'right'], 'deux repères indépendants sont fournis'); assert.equal(dual.handCursors.left.side, 'left'); assert.equal(dual.handCursors.right.side, 'right');
  // La main gauche est une main de commandes secondaires : elle ne peut jamais créer un appui ni un clic.
  g = new GestureEngine({ width: 1000, height: 800 }); const leftOnly = [];
  for (let i = 0; i < 12; i++) { const r = g.update([{ landmarks: synthHand('pinch', 0.5, 0.45), handedness: 'Left' }], (i + 1) * 33, 1); leftOnly.push(...r.events); }
  assert.equal(leftOnly.some(e => ['press', 'click', 'dragstart', 'drag', 'hold'].includes(e.type)), false, 'la main gauche seule ne produit aucun événement de clic ou de glisser');
  assert.equal(g.s.cursor?.pose, 'utility', 'la gauche seule conserve un repère non cliquable');
  // La droite conserve le curseur principal, ses appuis et ses clics en présence simultanée d'une gauche en V.
  g = new GestureEngine({ width: 1000, height: 800 }); const dualControl = []; let dualTime = 0;
  const dualFrame = pose => g.update([
    { landmarks: synthHand(pose, 0.34, 0.45), handedness: 'Right' },
    { landmarks: synthHand('two', 0.65, 0.45), handedness: 'Left' }
  ], dualTime, 1);
  for (let i = 0; i < 6; i++) { dualTime += 33; const r = dualFrame('point'); dualControl.push(...r.events); assert.equal(r.cursor?.side, 'right'); }
  for (let i = 0; i < 4; i++) { dualTime += 33; const r = dualFrame('pinch'); dualControl.push(...r.events); assert.equal(r.cursor?.side, 'right'); }
  for (let i = 0; i < 30; i++) { dualTime += 33; const r = dualFrame('point'); dualControl.push(...r.events); assert.equal(r.cursor?.side, 'right'); }
  assert.ok(dualControl.some(e => e.type === 'press') && dualControl.some(e => e.type === 'click') && dualControl.some(e => e.type === 'explode' && e.side === 'left'), 'la droite clique pendant que la gauche règle la vue éclatée');
  // La webcam détecte sur tout son cadre ; le rectangle pointillé intérieur ne sert qu'à amplifier les mouvements du curseur.
  g = new GestureEngine({ width: 1000, height: 800 }); let outFrame;
  for (let i = 0; i < 5; i++) outFrame = g.update([{ landmarks: synthHand('point', 0.05, 0.45), handedness: 'Right' }], (i + 1) * 33, 1);
  assert.equal(outFrame.hands, 0, 'les bouts des doigts hors du cadre : aucune main acceptée');
  assert.equal(outFrame.detectedHands.length, 0, 'une main au-delà du bord physique est absente de l’aperçu traité');
  // Une main proche du bord de la webcam reste pilotable, même en dehors de l'ancienne zone de calibration.
  g = new GestureEngine({ width: 1000, height: 800 });
  const fullFrame = g.update([{ landmarks: synthHand('point', 0.12, 0.45), handedness: 'Right' }], 33, 1);
  assert.equal(fullFrame.hands, 1, 'une main dans le bord gauche du cadre global est détectée');
  assert.equal(fullFrame.cursor?.visible, true, 'la main conserve le pilotage sur toute la largeur de la webcam');
  assert.equal(Math.round(fullFrame.cursor.x), 1000, 'la main reste suivie hors du rectangle pointillé et atteint le bord de l’écran');
  // Un poignet peut sortir du cadre : tant que les cinq bouts des doigts restent dedans, la main reste détectée.
  g = new GestureEngine({ width: 1000, height: 800 }); const partial = synthHand('open', 0.65, 0.45);
  partial[0].y = 0.76;
  const partialFrame = g.update([{ landmarks: partial, handedness: 'Right' }], 33, 1);
  assert.equal(partialFrame.hands, 1, 'poignet légèrement hors cadre : les doigts restent suivis tant que la main est au-dessus de la taille');
  // Le bas de l'image reste détectable par la webcam mais ne doit plus déclencher de commandes au niveau de la taille.
  g = new GestureEngine({ width: 1000, height: 800 });
  const waistFrame = g.update([{ landmarks: synthHand('point', 0.5, 0.75), handedness: 'Right' }], 33, 1);
  assert.equal(waistFrame.hands, 0, 'une main au niveau de la taille ne pilote plus le curseur');
  assert.equal(waistFrame.cursor, null, 'aucun curseur actif lorsque la main descend à la taille');
  // Dès qu’un seul bout de doigt franchit la bordure, les mouvements de cette main sont ignorés.
  g = new GestureEngine({ width: 1000, height: 800 }); const fingerOut = synthHand('open', 0.65, 0.45);
  fingerOut[16].y = 0.995;
  const fingerOutFrame = g.update([{ landmarks: fingerOut, handedness: 'Right' }], 33, 1);
  assert.equal(fingerOutFrame.hands, 0, 'un bout de doigt à l’extérieur du cadre masque immédiatement la main entière');
  // Si un appui droit quitte le cadre, il est annulé immédiatement et ne se transforme pas en clic.
  g = new GestureEngine({ width: 1000, height: 800 }); let ts = 0;
  for (let i = 0; i < 4; i++) { ts += 33; g.update([{ landmarks: synthHand('point', 0.5, 0.45), handedness: 'Right' }], ts, 1); }
  let edgePress = [];
  for (let i = 0; i < 4; i++) { ts += 33; edgePress.push(...g.update([{ landmarks: synthHand('pinch', 0.5, 0.45), handedness: 'Right' }], ts, 1).events); }
  ts += 33; const edgeExit = g.update([{ landmarks: synthHand('point', 0.05, 0.45), handedness: 'Right' }], ts, 1);
  assert.ok(edgePress.some(e => e.type === 'press'), 'le test a bien commencé un appui droit');
  assert.ok(edgeExit.events.some(e => e.type === 'cancel' && e.reason === 'outside-zone'), 'sortie du cadre annule immédiatement un appui');
  assert.equal(edgeExit.events.some(e => e.type === 'click'), false, 'sortir du cadre ne peut jamais finir par un clic');
  // Descendre la main au niveau de la taille annule aussi immédiatement un appui déjà commencé.
  g = new GestureEngine({ width: 1000, height: 800 }); let waistTime = 0;
  for (let i = 0; i < 4; i++) { waistTime += 33; g.update([{ landmarks: synthHand('point', 0.5, 0.45), handedness: 'Right' }], waistTime, 1); }
  for (let i = 0; i < 4; i++) { waistTime += 33; g.update([{ landmarks: synthHand('pinch', 0.5, 0.45), handedness: 'Right' }], waistTime, 1); }
  waistTime += 33; const waistExit = g.update([{ landmarks: synthHand('point', 0.5, 0.75), handedness: 'Right' }], waistTime, 1);
  assert.ok(waistExit.events.some(e => e.type === 'cancel'), 'descendre la main à la taille annule un appui en cours');
  assert.equal(waistExit.events.some(e => e.type === 'click'), false, 'la neutralisation au niveau de la taille ne peut pas terminer par un clic');

  assert.ok(dual.handCursors.left.x < 500 && dual.handCursors.right.x > 500, 'les étiquettes gauche/droite suivent directement les mains annoncées par MediaPipe, après le miroir visuel');
  const h1 = new GestureEngine({ width: 1000, height: 800, handedness: 'right' }); h1.update([{ landmarks: synthHand('point', 0.36, 0.4), handedness: 'Right' }, { landmarks: synthHand('point', 0.64, 0.4), handedness: 'Left' }], 10, 1);
  assert.ok(h1.s.cursor.x > 500, 'le réglage Main droite sélectionne la main étiquetée Right et son curseur miroir');
  const fl = new OneEuro({ minCutoff: 1, beta: 0 }); let jitter = 0, prev = 0.5; for (let i = 0; i < 60; i++) { const v = fl.filter(0.5 + (i % 2 ? 0.01 : -0.01), i * 33); if (i > 10) jitter = Math.max(jitter, Math.abs(v - prev)); prev = v; } assert.ok(jitter < 0.01, 'le filtre lisse le tremblement');
});

test('SENSE et Atelier : aucun succès simulé hors interface, consentement caméra jamais contourné', async () => {
  const R = await import('./connectors.js'); await R.loadConnectors();
  const { execute } = await import('./executor.js');
  for (const name of ['studio_model_preset', 'studio_plot', 'studio_window_open']) {
    const r = await execute({ name, args: name === 'studio_model_preset' ? { preset: 'cube' } : name === 'studio_plot' ? { functions: ['sin(x)'] } : { kind: 'note' } }, { interactive: true });
    assert.equal(r.status, 'failed', `${name} sans interface : échec honnête`); assert.equal(r.verified, false);
  }
  assert.equal((await execute({ name: 'studio_model_update', args: { explode: 1 } }, { interactive: true })).error.code, 'NOT_FOUND');
  assert.equal((await execute({ name: 'studio_model_scene', args: { objects: [{ shape: 'virus' }] } }, { interactive: true })).error.code, 'BAD_INPUT');
  const d = await execute({ name: 'studio_diagnostics', args: { show: false } }, { interactive: true }); assert.equal(d.status, 'done'); assert.ok(d.data.checks.length > 10); assert.ok(d.data.checks.every(c => c.value && c.status));
  assert.equal(R.allTools().some(t => /camera|sense|webcam/i.test(t.name)), false, 'aucun outil ne permet à l’IA d’allumer la caméra');
  const N = await import('./nlu-local.js'), on = N.parseLocal('active le mode sense'); assert.equal(on.kind, 'ui'); assert.equal(on.action, 'sense_on');
  const app = readFileSync('app.js', 'utf8'), sense = readFileSync('sense.js', 'utf8');
  assert.match(app, /action === 'sense_on'\) enableSense\(\{ forceConsent: true \}\)/, 'commande vocale/texte : consentement à l’écran obligatoire');
  assert.match(app, /get\('action'\) === 'sense'\) enableSense\(\{ forceConsent: true \}\)/, 'lien externe : consentement obligatoire');
  assert.match(sense, /if \(\(forceConsent \|\| !getSettings\(\)\.senseConsent\) && !\(await consent\(\)\)\) return;/);
  assert.equal((sense.match(/getUserMedia\(/g) || []).length, 1, 'un seul point d’accès à la caméra'); assert.match(sense, /audio: false/);
  assert.equal(/toDataURL|toBlob|MediaRecorder|captureStream|drawImage\(S\.video/.test(sense), false, 'aucune image de la caméra n’est capturée, enregistrée ou envoyée');
  const { importAll, getSettings, patchSettings } = await import('./storage.js'); patchSettings({ senseConsent: 0 });
  importAll({ app: 'G.E.N.I.S', data: { settings: { senseConsent: Date.now(), accent: 'ice' } } }); assert.equal(getSettings().senseConsent, 0, 'le consentement caméra ne s’importe pas'); assert.equal(getSettings().accent, 'ice');
});

test('Sécurité : bibliothèques auto-hébergées intègres, CSP sans CDN, télémétrie bloquée, XLSX sans SheetJS', async () => {
  const man = JSON.parse(readFileSync('vendor-manifest.json', 'utf8'));
  for (const [f, h] of Object.entries(man.files)) { assert.ok(existsSync(f), `${f} présent`); assert.equal(createHash('sha256').update(readFileSync(f)).digest('hex'), h, `${f} : empreinte conforme`); }
  assert.equal(man.files[man.handModel.file], man.handModel.sha256, 'le modèle de mains est le modèle officiel épinglé');
  assert.equal(/odml\.pa\.googleapis/.test(readFileSync('vendor-mediapipe.js', 'utf8')), false, 'télémétrie MediaPipe neutralisée');
  assert.match(readFileSync('sw.js', 'utf8'), /BLOCKED = .*odml/);
  const csp = readFileSync('index.html', 'utf8').match(/Content-Security-Policy" content="([^"]+)"/)[1], dir = n => (csp.match(new RegExp(`${n} ([^;]+)`)) || [])[1] || '';
  assert.equal(/esm\.sh|jsdelivr|cdnjs|unpkg/.test(csp), false, 'plus aucun CDN'); assert.equal(/'unsafe-eval'/.test(csp), false); assert.equal(/blob:/.test(dir('script-src')), false);
  assert.equal(dir('worker-src'), "'self'"); /* frame-src reste limité à https: pour les intégrations média ; les pages de l'Atelier s'ouvrent dans un onglet du navigateur, sans iframe. */
  assert.equal(dir('frame-src'), 'https:', 'frame-src : https uniquement'); { const wv = readFileSync('webview.js', 'utf8'); assert.equal(/<iframe|web-frame|const SANDBOX/.test(wv), false, 'aucune page web distante intégrée dans G.E.N.I.S'); assert.match(wv, /globalThis\.open\(st\.url, '_blank', 'noopener,noreferrer'\)/, 'ouverture dans le profil du navigateur courant'); assert.match(wv, /safeWebUrl\(/); assert.match(wv, /v\.sameOrigin/); } assert.match(csp, /object-src 'none'/);
  const senseUi = readFileSync('sense.js', 'utf8'), styles = readFileSync('styles.css', 'utf8'); assert.match(senseUi, /function keyboardPointerStep/); assert.match(senseUi, /swipeSuggestions/); assert.match(styles, /sense-keyboard/); assert.match(styles, /data-hand=left/);
  const files = readFileSync('files.js', 'utf8'); assert.equal(/https?:\/\//.test(files.replace(/https:\/\/localhost\/|http:\/\/schemas\.openxmlformats\.org/g, '')), false, 'lecture de fichiers : aucun téléchargement externe'); assert.match(files, /isEvalSupported: false/);
  const { JSDOM } = await import('jsdom'); globalThis.DOMParser = new JSDOM('').window.DOMParser;
  const JSZip = (await import('./vendor-jszip.js')).default, z = new JSZip();
  z.file('xl/workbook.xml', '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Budget" r:id="rId1"/></sheets></workbook>');
  z.file('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>');
  z.file('xl/sharedStrings.xml', '<sst><si><t>Poste</t></si><si><t>Montant, TTC</t></si><si><r><t>Lo</t></r><r><t>yer</t></r></si></sst>');
  z.file('xl/worksheets/sheet1.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>850</v></c><c r="D2" t="b"><v>1</v></c></row></sheetData></worksheet>');
  const buf = await z.generateAsync({ type: 'arraybuffer' }), F = await import('./files.js');
  const txt = await F.xlsxText({ arrayBuffer: async () => buf, name: 'b.xlsx', size: buf.byteLength });
  assert.equal(txt, '[Feuille : Budget]\nPoste,"Montant, TTC"\nLoyer,850,,VRAI');
  await assert.rejects(F.extractFile({ name: 'vieux.xls', size: 10, type: '' }), /\.xls/);
  delete globalThis.DOMParser;
});

test('SENSE : détection sur tout le cadre, curseur réactif et zone de mouvement compacte', async () => {
  const { GestureEngine, synthHand, analyzeHand, DEFAULT_ZONE } = await import('./gestures.js');
  assert.ok(DEFAULT_ZONE >= 0.7 && DEFAULT_ZONE < 1, 'zone utile plus petite que la calibration');
  const span = zone => { const r = new GestureEngine({ width: 1000, height: 800, zone }).zoneRect(); return r.x1 - r.x0; };
  assert.ok(DEFAULT_ZONE >= 0.82 && DEFAULT_ZONE <= 0.9, 'le cadre est légèrement agrandi sans couvrir toute la calibration');
  assert.ok(span(DEFAULT_ZONE) <= span(1) * 0.86, 'la zone reste plus compacte que toute la calibration');
  const senseUi = readFileSync('sense.js', 'utf8'), styles = readFileSync('styles.css', 'utf8');
  assert.match(senseUi, /function attachPreviewDrag\(handle\)/, 'l’aperçu caméra possède une poignée de déplacement');
  assert.match(senseUi, /handle\.setPointerCapture\?\.\(pointerId\)/, 'le déplacement reste suivi même si le pointeur sort de la poignée');
  assert.match(senseUi, /e\.key === 'ArrowLeft'/, 'la position peut aussi être ajustée au clavier');
  assert.match(styles, /\.sense-preview-grip\{[^}]*pointer-events:auto/, 'la poignée reste interactive sans bloquer le reste de l’aperçu');
  assert.match(senseUi, /const z = S\.engine\?\.zoneRect\?\.\(\); if \(z && S\.state !== 'calibrating'\)/, 'les pointillés matérialisent la zone intérieure de déplacement');
  const g = new GestureEngine({ width: 1000, height: 800 }), r = g.zoneRect();
  assert.equal(Math.round(g.map({ x: 1 - r.x1, y: r.cy }).x), 1000, 'bord de la zone → bord droit de l’écran (image miroir)');
  assert.equal(Math.round(g.map({ x: 1 - r.x0, y: r.cy }).x), 0, 'bord opposé → bord gauche');
  let t = 0, c; for (let i = 0; i < 12; i++) c = g.update([{ landmarks: synthHand('point', 0.5, 0.45) }], (t += 16.7), 4 / 3).cursor;
  const x0 = c.x, last = synthHand('point', 0.38, 0.45);
  for (let i = 1; i <= 6; i++) c = g.update([{ landmarks: i === 6 ? last : synthHand('point', 0.5 - 0.02 * i, 0.45) }], (t += 16.7), 4 / 3).cursor;
  const goal = g.map(analyzeHand(last, 4 / 3).tip).x;
  assert.ok((c.x - x0) / (goal - x0) > 0.6, `mouvement rapide : le curseur suit sans traîner (${Math.round(c.x - x0)} px sur ${Math.round(goal - x0)})`);
  assert.ok(c.vx > 0 && c.at === t, 'vitesse et instant fournis pour l’anticipation à l’affichage');
});

test('SENSE : clic au survol (0,7 s) — déclenchement, tolérance, anti-répétition, garde-fous', async () => {
  const { Dwell } = await import('./gestures.js');
  const run = (d, key, x, y, from, to, step = 33) => { let last; for (let t = from; t <= to; t += step) last = d.update(key, x, y, t); return last; };
  let d = new Dwell(); assert.equal(d.ms, 700, 'durée par défaut : 0,7 s');
  assert.equal(run(d, 'A', 100, 100, 0, 600).fire, false, 'avant 0,7 s : pas de clic'); assert.ok(d.progress > 0.8 && d.progress < 1);
  assert.equal(d.update('A', 101, 100, 700).fire, true, 'à 0,7 s : clic');
  assert.equal(run(d, 'A', 100, 100, 733, 3000).fire, false, 'rester dessus ne reclique jamais (bouton à bascule)');
  run(d, null, 100, 100, 3033, 3300); run(d, 'B', 400, 100, 3333, 3700); assert.ok(d.progress > 0 && d.progress < 1, 'après avoir quitté la cible, une autre peut être visée');
  d = new Dwell(); run(d, 'A', 100, 100, 0, 400); run(d, null, 100, 100, 433, 500); assert.ok(d.update('A', 100, 100, 533).progress > 0.7, 'perte de cible très brève (tremblement) : le compteur continue');
  d = new Dwell(); run(d, 'A', 100, 100, 0, 400); run(d, null, 100, 100, 433, 800); assert.equal(d.update('A', 100, 100, 833).progress, 0, 'perte plus longue : retour à zéro');
  d = new Dwell(); let fired = false; for (let i = 0; i < 40; i++) fired ||= d.update('LARGE', 100 + i * 20, 100, i * 33).fire; assert.equal(fired, false, 'traverser un grand bouton sans s’arrêter ne clique pas');
  d = new Dwell(); run(d, 'A', 100, 100, 0, 300); assert.equal(d.update('B', 100, 100, 333).progress, 0, 'changer de cible repart de zéro');
  d = new Dwell(); d.lock('A'); assert.equal(run(d, 'A', 100, 100, 0, 2000).fire, false, 'cible verrouillée (clic par pincement) : pas de second clic');
  d = new Dwell({ ms: 400 }); assert.equal(run(d, 'A', 0, 0, 0, 380).fire, false); assert.equal(d.update('A', 0, 0, 420).fire, true, 'durée réglable');
  // garde-fous : le survol ne contourne jamais les règles de sécurité des gestes
  const sense = readFileSync('sense.js', 'utf8'), fn = sense.match(/function dwellTarget[\s\S]*?\n}/)[0];
  assert.match(fn, /isGuarded\(el\)/); assert.match(fn, /isPad\(el\)/); assert.match(sense, /const DWELL = '[^']*'/);
  assert.equal(/select|input\[type=range\]|textarea|input:not/.test(sense.match(/const DWELL = '([^']*)'/)[1]), false, 'pas de survol sur les champs qui changent de valeur');
});

test('thème JARVIS : repli Canvas 2D dans tous les états, filaments bornés et plafonnés', async () => {
  globalThis.Path2D ??= class { moveTo() {} quadraticCurveTo() {} closePath() {} };
  const ctx = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : t[k] ?? (() => {})), set: () => true });
  const { Waveform } = await import('./waveform.js'), w = new Waveform({ getContext: () => ctx, parentElement: { clientWidth: 900, clientHeight: 700 }, style: {}, width: 0, height: 0 });
  w.setTheme('jarvis'); assert.equal(w.theme, 'jarvis'); w.setTheme('nimporte'); assert.equal(w.theme, 'jarvis', 'thème inconnu : JARVIS'); w.setTheme('doom'); for (const st of ['idle', 'listening', 'understanding', 'thinking', 'speaking', 'error', 'confirm']) { w.setState(st); w.setSource(o => o.fill(200)); for (let i = 0; i < 60; i++) { w.time += 0.016; w.step(0.016); } assert.doesNotThrow(() => w.draw(), `dessin Doom (magie, repli 2D) en état ${st}`); }
  { const m = readFileSync('magic.js', 'utf8'); assert.match(m, /runeRing/, 'cercles de runes'); assert.match(m, /Kirby/, 'taches Krackle'); const { PAL_DOOM } = await import('./magic.js'); assert.equal(PAL_DOOM.base[1][1] > PAL_DOOM.base[1][0] * 3, true, 'la magie de base est verte'); assert.equal(PAL_DOOM.error[1][0] > PAL_DOOM.error[1][1] * 3, true, 'l’erreur passe à la magie rouge'); } w.setTheme('jarvis');
  for (const st of ['idle', 'listening', 'understanding', 'thinking', 'speaking', 'error', 'confirm']) { w.setState(st); w.setSource(o => o.fill(220)); for (let i = 0; i < 90; i++) { w.time += 0.016; w.step(0.016); } assert.doesNotThrow(() => w.draw(), `dessin JARVIS en état ${st}`); }
  w.low = true; assert.doesNotThrow(() => w.draw());
  // moteur d'hologramme : les fils du réseau restent internes, aucun éclair radial ne sort de la sphère
  const holoSource = readFileSync('holo.js', 'utf8'); assert.equal(/\bstreak\s*\(/.test(holoSource), false, 'les traits qui jaillissaient vers les bords sont retirés');
  const { HoloRenderer } = await import('./holo.js'), r = Object.create(HoloRenderer.prototype); Object.assign(r, { dyn: new Float32Array(7000 * 7), n: 0, maxPt: 64 });
  const o = { t: 1.2, seed: 0.3, col: [0.3, 0.8, 1], size: 2, a: 0.8, step: 6, bead: 0.5, jit: 0 };
  r.line(400, 300, 500, 310, o); assert.ok(r.n > 10, 'les filaments internes du réseau sont conservés');
  for (let i = 0; i < r.n; i++) { const p = i * 7; assert.ok(Number.isFinite(r.dyn[p]) && Number.isFinite(r.dyn[p + 1]), 'coordonnées finies'); assert.ok(r.dyn[p] >= 400 && r.dyn[p] <= 500 && r.dyn[p + 1] >= 300 && r.dyn[p + 1] <= 310, 'le segment reste dans sa zone interne'); assert.ok(r.dyn[p + 2] <= 64 && r.dyn[p + 6] > 0, 'taille plafonnée, intensité positive'); }
  r.n = 0; r.line(0, 0, 0, 0, { ...o, bead: 2, jit: 0 }); assert.equal(r.n, 0, 'ligne de longueur nulle : rien');
});

test('Curseurs G.E.N.I.S : sémantique native et dessins bleus compacts', async () => {
  const css = readFileSync('styles.css', 'utf8');
  for (const kind of ['arrow','hand','text','grab','grabbing','move','crosshair','ew','ns','nwse','nesw','forbidden','wait']) {
    assert.ok(css.includes('--genis-cursor-' + kind + ': url("data:image/svg+xml,'), 'curseur ' + kind + ' défini');
  }
  assert.ok(css.includes('html, body { cursor: var(--genis-cursor-arrow); }'));
  assert.ok(css.includes('cursor: var(--genis-cursor-hand);'));
  assert.ok(css.includes('cursor: var(--genis-cursor-text);'));
  assert.ok(css.includes('cursor: var(--genis-cursor-grab);'));
  assert.ok(css.includes('cursor: var(--genis-cursor-grabbing);'));
  assert.ok(css.includes('cursor: var(--genis-cursor-crosshair);'));
  assert.ok(css.includes('cursor: var(--genis-cursor-nwse);'));
  assert.ok(css.includes('@media (hover:hover) and (pointer:fine)'), 'pointeurs personnalisés réservés aux souris et pavés tactiles');
  assert.ok(css.includes('html.sense-nocursor, html.sense-nocursor * { cursor: none !important; }'), 'SENSE conserve sa priorité');
  const cursorStart = css.indexOf('/* ---------- Curseurs G.E.N.I.S');
  const block = css.slice(cursorStart, css.indexOf('\n}', cursorStart) + 2);
  assert.ok(!/#f2c46d|#ffb14a|32px|34px|36px/.test(block), 'curseurs monochromes bleus et de taille compacte');
});

test('Atelier 2D : édition et comparaison de fonctions', async () => {
  const { validatePlot, compileExpr } = await import('./model-spec.js');
  const spec = validatePlot({ functions: ['sin(x)', 'cos(x)'], x_min: -6, x_max: 6 });
  assert.equal(spec.functions.length, 2, 'deux fonctions valides partagent le même repère');
  const f1 = compileExpr(spec.functions[0], ['x']), f2 = compileExpr(spec.functions[1], ['x']);
  assert.ok(Math.abs(f1(0)) < 1e-10 && Math.abs(f2(0) - 1) < 1e-10, 'les deux courbes gardent leurs expressions distinctes');
  assert.throws(() => compileExpr('sin(x) + )', ['x']), 'une expression invalide doit être rejetée');
  const source = readFileSync('plotter.js', 'utf8');
  assert.match(source, /function renderCurveEditor\(\)/);
  assert.match(source, /function applyCurve\(index, input, error\)/);
  assert.match(source, /function addCurve\(\)/);
  assert.match(source, /function removeCurve\(index\)/);
  assert.ok(source.includes("[...spec.functions, 'cos(x)']"), 'ajouter une courbe propose une seconde fonction modifiable');
  assert.match(source, /serialize: \(\) => \(\{ \.\.\.props, title: spec\.title, functions: \[\.\.\.spec\.functions\]/);
  assert.match(source, /legend\.replaceChildren\(\)/, 'la légende suit les courbes éditées');
  const styles = readFileSync('styles.css', 'utf8');
  assert.match(styles, /\.plot-editor/);
  assert.match(styles, /\.plot-expression-input/);
  assert.match(styles, /\.plot-expression-error/);
});

test('Fenêtres redimensionnables sur les petits écrans', async () => {
  const windows = readFileSync('windows.js', 'utf8'), styles = readFileSync('styles.css', 'utf8');
  assert.match(windows, /const minW = small \?/);
  assert.match(windows, /const minH = small \?/);
  assert.match(windows, /mode === 'move' && \(e\.target\.closest\('button'\) \|\| compact\(\)\)/);
  assert.match(windows, /role: 'separator'.*'aria-label': 'Redimensionner la fenêtre'/);
  assert.match(windows, /senseSize = \{ by\(w, dx, dy\) \{ w\.w \+= dx; w\.h \+= dy; keepInside\(w\); w\.inst\?\.resize\?\.\(\); \}/);
  assert.match(styles, /\.windows-layer\[data-compact="1"\] \.hwin-resize\{display:block;width:28px;height:28px\}/);
  assert.match(styles, /\.windows-layer\[data-compact="1"\] \.hwin\{left:6px!important;top:6px!important;min-width:140px;min-height:110px\}/);
  assert.doesNotMatch(styles, /\.windows-layer\[data-compact="1"\] \.hwin-resize\{display:none/);
  assert.match(styles, /\.windows-layer\[data-compact="1"\] \.hwin\.max \.hwin-resize\{display:none\}/);
});

test('Fenêtres plein écran : entrée circulaire dans l’orbe', async () => {
  const windows = readFileSync('windows.js', 'utf8'), styles = readFileSync('styles.css', 'utf8'), studio = readFileSync('connector-studio.js', 'utf8');
  assert.match(windows, /function playOrbEntry/); assert.match(windows, /setWindowMaximized/); assert.match(windows, /max = false/);
  assert.match(styles, /@keyframes winOrbEntry/); assert.match(styles, /@keyframes winOrbBloom/); assert.match(styles, /clip-path:circle\(0% at 50% 44%\)/);
  assert.match(studio, /window_maximize/); assert.match(studio, /max: \{ type: 'boolean'/); assert.match(studio, /norm\(w\.title\)\.includes\(norm\(title\)\)/, 'les titres de fenêtre sont comparés sans accents');
});

test('édition 3D : opérations, verrous, entrée jamais modifiée, historique, analyse', async () => {
  const E = await import('./model-edit.js'), { validateScene } = await import('./model-spec.js');
  const sc = validateScene({ title: 't', objects: [{ name: 'Base', shape: 'box', size: [2, 0.2, 2] }, { name: 'Mât', shape: 'cylinder', radius: 0.2, height: 2, position: [0, 1, 0] }, { name: 'Mât', shape: 'sphere', radius: 0.3, position: [3, 1, 0] }, { name: 'Lien', shape: 'cylinder', from: [0, 0, 0], to: [2, 0, 0] }, { name: 'Lune', shape: 'sphere', radius: 0.2, orbit: { radius: 3, speed: 30 } }] }).scene, frozen = JSON.stringify(sc);
  assert.deepEqual(E.findTargets(sc.objects, 'mat'), [1, 2], 'sans accents ni casse, sous-chaîne'); assert.deepEqual(E.findTargets(sc.objects, 'Base'), [0]); assert.deepEqual(E.findTargets(sc.objects, '#2'), [1]); assert.deepEqual(E.findTargets(sc.objects, '#9'), []); assert.equal(E.findTargets(sc.objects, 'tout').length, 5); assert.deepEqual(E.findTargets(sc.objects, ''), []);
  let r = E.applyEdits(sc, [{ op: 'move', target: 'Base', by: [1, 0, -1] }, { op: 'move', target: '#2', to: [null, 5, null] }, { op: 'rotate', target: 'Base', to: [0, 45, 0] }, { op: 'scale', target: 'Base', factor: 2 }, { op: 'scale', target: 'Base', factor: [1, 3, 1] }, { op: 'color', target: 'Base', color: 'rouge' }, { op: 'opacity', target: 'Base', value: 0.01 }]);
  const base = r.scene.objects[0]; assert.deepEqual(base.position, [1, 0, -1]); assert.equal(r.scene.objects[1].position[1], 5); assert.equal(r.scene.objects[1].position[0], 0, 'null = axe inchangé'); assert.deepEqual(base.rotation, [0, 45, 0]); assert.deepEqual(base.scale, [2, 6, 2]); assert.equal(base.color, '#f2766d'); assert.equal(base.opacity, 0.05, 'opacité bornée'); assert.equal(JSON.stringify(sc), frozen, 'la scène d’entrée n’est jamais modifiée');
  r = E.applyEdits(sc, [{ op: 'move', target: 'Lien', by: [0, 1, 0] }]); assert.deepEqual(r.scene.objects[3].from, [0, 1, 0]); assert.deepEqual(r.scene.objects[3].to, [2, 1, 0], 'une liaison se déplace par ses deux extrémités');
  r = E.applyEdits(sc, [{ op: 'rotate', target: 'Lien', by: [0, 10, 0] }, { op: 'move', target: 'Lune', by: [1, 0, 0] }]); assert.equal(r.changed, false); assert.equal(r.errors.length, 2, 'liaison non pivotable, orbite non déplaçable');
  r = E.applyEdits(sc, [{ op: 'delete', target: 'tout' }]); assert.equal(r.changed, false); assert.match(r.errors[0], /au moins une/); r = E.applyEdits(sc, [{ op: 'color', target: 'Base', color: 'url(x)' }, { op: 'bidon' }, { op: 'move', target: 'zzz', by: [1, 0, 0] }, null]); assert.equal(r.errors.length, 3);
  r = E.applyEdits(sc, [{ op: 'rename', target: 'Base', to: 'Mât' }]); assert.notEqual(norm2(r.scene.objects[0].name), 'mat', 'les noms restent uniques'); function norm2(s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  r = E.applyEdits(sc, [{ op: 'duplicate', target: 'Base', offset: [0, 0, 3], count: 2 }]); assert.equal(r.scene.objects.length, 7); assert.deepEqual(r.scene.objects[6].position, [0, 0, 6]); assert.equal(new Set(r.scene.objects.map(o => o.name)).size, 6, 'les copies ont des noms distincts (« Mât » existait déjà en double)');
  r = E.applyEdits(sc, [{ op: 'add', objects: [{ shape: 'cube', name: 'Base', size: [1, 1, 1] }, { shape: 'machin' }] }]); assert.equal(r.scene.objects.length, 6); assert.notEqual(r.scene.objects[5].name, 'Base'); assert.ok(r.errors.some(e => /inconnue/i.test(e)), 'forme inconnue signalée');
  r = E.applyEdits(sc, [{ op: 'move', by: [1, 0, 0] }], { selected: '#1' }); assert.equal(r.scene.objects[0].position[0], 1, 'sans cible : la sélection');
  const S = v => ({ v }), h = new E.History(3); h.push(S('a')); h.push(S('b')); h.push(S('b')); assert.equal(h.undos.length, 2, 'doublon ignoré'); assert.equal(h.undo(S('c')).v, 'b'); assert.equal(h.redo(S('b')).v, 'c'); h.push(S('x')); assert.equal(h.canRedo, false, 'nouvelle modification : plus de rétablissement'); for (const k of 'wxyz') h.push(S(k)); assert.equal(h.undos.length, 3, 'historique borné'); assert.ok(h.undo(S('q'))); h.clear(); assert.equal(h.undo(S('q')), null);
  const a = E.analyzeParts([{ name: 'A', min: [0, 0, 0], max: [2, 2, 2], tris: 100 }, { name: 'B', min: [1, 1, 1], max: [3, 3, 3], tris: 100 }, { name: 'C', min: [30, 0, 0], max: [31, 1, 1], tris: 100 }, { name: 'A', min: [0, 5, 0], max: [0.01, 5.01, 0.01], tris: 1 }]);
  const t = a.findings.map(f => f.title).join('|'); assert.match(t, /Chevauchement : A \/ B/); assert.match(t, /isolée/); assert.match(t, /minuscule/); assert.match(t, /double/); assert.match(t, /Dimensions/); assert.equal(a.stats.parts, 4);
  assert.match(E.analyzeParts([{ name: 'X', min: [0, 0, 0], max: [1, 1, 1], tris: 900000 }]).findings.map(f => f.title).join('|'), /lourd/); assert.equal(E.analyzeParts([]).findings[0].severity, 'attention'); assert.equal(E.analyzeParts([{ name: 'N', min: [NaN, 0, 0], max: [1, 1, 1] }]).stats.parts, 0, 'mesures invalides ignorées');
});

test('adresses web : https public seulement, rien de local, même origine signalée', async () => {
  const W = await import('./web-url.js'), here = 'https://sopp24.github.io';
  for (const ok of ['https://fr.wikipedia.org/wiki/Paris', 'wikipedia.org', 'http://exemple.fr/a?b=1', 'https://bücher.de/x', 'https://a.b.co.uk/p#frag']) assert.equal(W.safeWebUrl(ok, { origin: here }).ok, true, ok);
  assert.equal(W.safeWebUrl('http://exemple.fr/a').url, 'https://exemple.fr/a', 'http est relevé en https'); assert.equal(W.safeWebUrl('https://exemple.fr/a#x').url, 'https://exemple.fr/a', 'fragment retiré'); assert.equal(W.safeWebUrl('https://bücher.de').host, 'xn--bcher-kva.de');
  for (const bad of ['', '   ', 'javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'ftp://x.fr', 'https://localhost/', 'https://127.0.0.1/', 'https://10.0.0.5/', 'https://192.168.1.1/', 'https://169.254.169.254/latest/', 'https://[::1]/', 'https://2130706433/', 'https://user:pw@exemple.fr/', 'https://exemple.fr:8443/', 'https://exemple/', 'https://a.local/', 'https://a.internal/', 'https://exemple.fr/ a', 'https://exemple.fr/\u0000', 'https://exemple.fr/?' + 'x'.repeat(250), 'https://' + 'a'.repeat(450) + '.fr']) assert.equal(W.safeWebUrl(bad).ok, false, `refusée : ${bad.slice(0, 40)}`);
  assert.equal(W.safeWebUrl('https://sopp24.github.io/autre', { origin: here }).sameOrigin, true, 'même origine signalée (jamais ouverte avec nos droits)'); assert.equal(W.safeWebUrl('https://exemple.fr', { origin: here }).sameOrigin, false);
  assert.equal(W.safeWebUrl('https://www.youtube.com/watch?v=1').blocked, true); assert.equal(W.safeWebUrl('https://fr.wikipedia.org/').blocked, false);
  assert.equal(W.looksLikeUrl('wikipedia.org'), true); assert.equal(W.looksLikeUrl('la tour eiffel'), false); assert.equal(W.safeWebUrl(W.searchTarget('é'.repeat(80)).url).ok, true, 'une recherche longue reste une adresse valide');
});

test('constats : validation, doublons, limites, Markdown', async () => {
  const F = await import('./findings.js'); F.clearReport();
  const n = F.normalizeFinding({ title: '  <b>Prix</b> en hausse ', detail: 'x'.repeat(5000), severity: 'CRITIQUE?', source_url: 'javascript:alert(1)' });
  assert.equal(n.title, 'Prix en hausse', 'balises retirées'); assert.equal(n.detail.length, 1500); assert.equal(n.severity, 'info', 'gravité inconnue : information'); assert.equal(n.source.type, 'manual', 'adresse dangereuse jetée');
  assert.equal(F.normalizeFinding({ title: 'a', source_url: 'https://exemple.fr/p?x=1' }).source.url, 'https://exemple.fr/p?x=1'); assert.equal(F.normalizeFinding({ title: 'a', part: 'Mur' }).source.part, 'Mur'); assert.equal(F.normalizeFinding({ title: '', detail: '' }), null); assert.equal(F.normalizeFinding({ title: 'a', source_url: 'https://127.0.0.1/' }).source.type, 'manual');
  let r = F.addFindings([{ title: 'A', severity: 'critique' }, { title: 'A', severity: 'critique' }, { title: 'B', detail: 'd', severity: 'attention', part: 'Toit' }, { title: '' }]); assert.equal(r.added.length, 2); assert.equal(r.skipped, 2, 'doublon et vide ignorés');
  assert.equal(F.getReport().items.length, 2); const id = F.getReport().items[0].id; assert.equal(F.updateFinding(id, { title: 'A2' }).title, 'A2'); assert.equal(F.updateFinding(id, { title: '', detail: '' }), null, 'un constat vide n’est pas enregistré'); assert.equal(F.updateFinding('inconnu', { title: 'x' }), null);
  for (let i = 0; i < 230; i++) F.addFindings([{ title: `n${i}` }]); assert.ok(F.getReport().items.length <= 200, 'rapport borné'); F.clearReport(); F.addFindings([{ title: 'Info', severity: 'info' }, { title: 'Grave', detail: 'détail', severity: 'critique', source_url: 'https://exemple.fr/x' }]);
  const md = F.reportMarkdown(F.getReport(), new Date(2026, 11, 3)); assert.match(md, /^# Constats/); assert.ok(md.indexOf('Grave') < md.indexOf('Info'), 'critique d’abord'); assert.match(md, /<https:\/\/exemple\.fr\/x>/); assert.match(md, /1 critique/);
  assert.equal(F.removeFinding(F.getReport().items[0].id), true); F.clearReport(); assert.match(F.reportMarkdown(), /Aucun constat/);
});

test('passerelle : lecture de page — extraction sûre, SSRF fermé, redirections revalidées, bornes', async () => {
  const gw = await import('./worker.js'), real = globalThis.fetch, seen = [];
  const env = { APP_SECRET: 's3cret', ALLOWED_ORIGIN: 'https://sopp24.github.io' }, hdr = { origin: 'https://sopp24.github.io', 'x-app-secret': 's3cret' };
  const get = (u, e = env, h = hdr) => gw.default.fetch(new Request('https://gw.test/proxy/page?url=' + encodeURIComponent(u), { headers: h }), e);
  const html = '<html><head><title>Bonjour &amp; bienvenue</title><meta name="description" content="Une page de test"><style>p{color:red}</style></head><body><nav><a href="/menu">Menu</a></nav><h1>Titre principal</h1><p>Premier &eacute;l&eacute;ment &#233; &#x41;.</p><script>alert(document.cookie)</script><h2>Section</h2><ul><li>un</li><li>deux</li></ul><a href="/p2?a=1">Lien interne</a> <a href="http://x.fr/">http</a> <a href="javascript:alert(1)">js</a> <a href="https://autre.org/">Autre</a><iframe src="https://evil.fr"></iframe><script>jamais fermé';
  try {
    const e = gw.extractPage(html, 'https://exemple.fr/dir/'); assert.equal(e.title, 'Bonjour & bienvenue'); assert.equal(e.description, 'Une page de test'); assert.deepEqual(e.headings.map(h => h.text), ['Titre principal', 'Section']);
    assert.equal(/alert|<script|<iframe|color:red|Menu/.test(e.text), false, 'scripts, styles, navigation et cadres retirés'); assert.match(e.text, /Premier élément é A\./, 'entités décodées'); assert.deepEqual(e.links.map(l => l.url), ['https://exemple.fr/p2?a=1', 'https://autre.org/'], 'liens relatifs résolus ; http: et javascript: écartés');
    const t0 = Date.now(); gw.extractPage('<script>'.repeat(80000) + 'x'.repeat(100000), 'https://a.fr/'); assert.ok(Date.now() - t0 < 1500, 'des balises jamais refermées ne ralentissent pas la lecture');
    for (const bad of ['http://exemple.fr', 'https://localhost/', 'https://127.0.0.1/', 'https://10.1.2.3/', 'https://[::1]/', 'https://169.254.169.254/', 'https://u:p@exemple.fr/', 'https://exemple.fr:81/', 'https://a.internal/', 'javascript:1', 'https://x', '']) assert.throws(() => gw.safePublicUrl(bad), e2 => e2.code === 'BAD_URL', bad);
    globalThis.fetch = async (u, init) => { u = String(u); seen.push(u); const R = (b, s = 200, ct = 'text/html; charset=utf-8', h = {}) => new Response(b, { status: s, headers: { 'content-type': ct, ...h } });
      if (u === 'https://exemple.fr/ok') return R(html); if (u === 'https://exemple.fr/redir') return R(null, 302, 'text/html', { location: 'https://exemple.fr/ok' }); if (u === 'https://exemple.fr/evil') return R(null, 302, 'text/html', { location: 'https://169.254.169.254/latest/meta-data/' }); if (u === 'https://exemple.fr/evil2') return R(null, 302, 'text/html', { location: 'http://exemple.fr/x' });
      if (u === 'https://exemple.fr/loop') return R(null, 302, 'text/html', { location: '/loop' }); if (u === 'https://exemple.fr/pdf') return R('%PDF', 200, 'application/pdf'); if (u === 'https://exemple.fr/404') return R('non', 404); if (u === 'https://exemple.fr/txt') return R('Du texte brut', 200, 'text/plain'); if (u === 'https://exemple.fr/big') return R('<p>' + 'é'.repeat(4_000_000) + '</p>'); return R('?', 500); };
    let r = await get('https://exemple.fr/ok'); assert.equal(r.status, 200); let j = await r.json(); assert.equal(j.title, 'Bonjour & bienvenue'); assert.equal(/<script/.test(JSON.stringify(j)), false, 'jamais de HTML brut dans la réponse'); assert.equal(seen.at(-1), 'https://exemple.fr/ok');
    assert.equal(seen.length, 1, 'une seule requête sortante'); const first = init => init; void first;
    r = await get('https://exemple.fr/redir'); assert.equal((await r.json()).url, 'https://exemple.fr/ok', 'redirection suivie');
    const n0 = seen.length; r = await get('https://exemple.fr/evil'); assert.equal(r.status, 400); assert.equal(seen.slice(n0).some(u => /169\.254/.test(u)), false, 'une redirection vers une adresse interne n’est JAMAIS suivie');
    assert.equal((await get('https://exemple.fr/evil2')).status, 400, 'redirection vers http refusée'); assert.equal((await get('https://exemple.fr/loop')).status, 502, 'boucle de redirections coupée');
    assert.equal((await get('https://exemple.fr/pdf')).status, 415); assert.equal((await get('https://exemple.fr/404')).status, 502); assert.equal((await (await get('https://exemple.fr/txt')).json()).text, 'Du texte brut');
    r = await get('https://exemple.fr/big'); assert.equal(r.status, 200); assert.ok((await r.json()).text.length <= 24000, 'texte borné');
    assert.equal((await get('https://localhost/')).status, 400); assert.equal((await get('https://exemple.fr/ok', env, { origin: hdr.origin })).status, 401, 'secret requis'); assert.equal((await get('https://exemple.fr/ok', env, { ...hdr, origin: 'https://pirate.fr' })).status, 403, 'origine contrôlée');
    r = await get('https://exemple.fr/ok', { ...env, DISABLE_PAGE_READER: '1' }); assert.equal(r.status, 503, 'route désactivable'); assert.equal((await gw.default.fetch(new Request('https://gw.test/', { headers: hdr }), { ...env, DISABLE_PAGE_READER: '1' }).then(x => x.json())).reader, false);
  } finally { globalThis.fetch = real; }
});

test('Atelier connecté : outils web, constats et édition — permissions, routage, commandes locales', async () => {
  const R = await import('./connectors.js'), P = await import('./permissions.js'), A = await import('./agents.js'), N = await import('./nlu-local.js'), now = new Date(2026, 10, 16, 10, 0);
  assert.deepEqual(await R.loadConnectors(), []);
  for (const t of ['web_open_page', 'web_read_page', 'studio_model_inspect', 'studio_finding_add', 'studio_report_open', 'studio_window_maximize']) assert.ok(R.find(t), `outil ${t}`);
  assert.equal(R.find('studio_window_open').cap.params.max.type, 'boolean', 'une nouvelle fenêtre peut s’ouvrir en plein écran');
  assert.equal(R.find('studio_window_open').cap.params.card.type, 'object', 'une carte météo/résultat peut devenir une fenêtre');
  assert.equal(R.find('studio_window_maximize').cap.params.maximized.type, 'boolean', 'une fenêtre ouverte peut être agrandie ou restaurée');
  assert.equal(R.find('web_read_page').cap.permission, 'web.read'); assert.equal(P.PERMISSIONS['web.read'].def, 'ask', 'lire une page exige une autorisation à la première utilisation'); assert.equal(R.find('web_open_page').cap.permission, 'web.open'); assert.ok(R.find('studio_model_update').cap.params.edits && R.find('studio_model_update').cap.params.undo);
  assert.equal(R.find('studio_finding_add').cap.level, 1, 'les constats sont locaux'); assert.equal(R.allTools().some(t => /camera|sense|webcam/i.test(t.name)), false);
  assert.ok(A.routeAgents('Fais un constat sur la page https://exemple.org/prix').connectorIds.has('web')); assert.ok(A.routeAgents('Déplace la pièce Mur de 2 mètres').connectorIds.has('studio')); assert.ok(A.routeAgents('Lis la page de wikipedia sur Paris').connectorIds.has('web'));
  const cases = { 'Ouvre wikipedia.org/wiki/Paris': ['web_open_page', a => a.url === 'wikipedia.org/wiki/Paris'], 'Ouvre la page https://exemple.fr/a': ['web_open_page', a => /exemple\.fr/.test(a.url)], 'Ouvre le rapport': ['studio_report_open', () => true], 'Mets la fenêtre météo en plein écran': ['studio_window_maximize', a => a.title === 'meteo' && a.maximized === true], 'Restaure la fenêtre météo': ['studio_window_maximize', a => a.title === 'meteo' && a.maximized === false], 'Montre le système solaire en plein écran': ['studio_model_preset', a => a.preset === 'solar' && a.max === true], 'Fais un constat sur ce modèle': ['studio_model_inspect', a => a.report === true], 'Analyse le modèle': ['studio_model_inspect', () => true], 'Annule la dernière modification': ['studio_model_update', a => a.undo === 1], 'Rétablis la dernière modification': ['studio_model_update', a => a.redo === 1], 'Ajoute une sphère rouge': ['studio_model_update', a => a.edits[0].op === 'add' && a.edits[0].object.shape === 'sphere' && a.edits[0].object.color === '#f2766d'], 'Supprime la pièce Toit': ['studio_model_update', a => a.edits[0].op === 'delete' && a.edits[0].target === 'Toit'] };
  for (const [p, [tool, ok]] of Object.entries(cases)) { const r = N.parseLocal(p, { now }); assert.equal(r?.calls?.[0]?.name, tool, `« ${p} » → ${JSON.stringify(r)}`); assert.ok(ok(r.calls[0].args), `arguments de « ${p} » : ${JSON.stringify(r.calls[0].args)}`); }
  // l'outil lui-même refuse les adresses dangereuses, avant toute ouverture ou lecture
  for (const url of ['https://127.0.0.1/', 'javascript:alert(1)', 'https://evil.fr/?data=' + 'x'.repeat(250), 'https://user:pw@exemple.fr/']) { assert.equal((await R.find('web_open_page').cap.run({ url })).status, 'failed', url.slice(0, 30)); assert.equal((await R.find('web_read_page').cap.run({ url }, {})).status, 'failed', url.slice(0, 30)); }
  (await import('./storage.js')).patchSettings({ gatewayUrl: '' }); // d'autres tests ont pu configurer une passerelle : on repart de « aucune »
  assert.equal((await R.find('web_read_page').cap.run({ url: 'https://exemple.fr/x' }, {})).status, 'needs_config', 'hors Wikipédia, sans passerelle : demande la configuration, ne simule jamais');
});

test('navigation 3D : cadrage, déplacement dans l’écran, garde-fou anti-perte, commandes', async () => {
  const V = await import('./model-view.js'), R = await import('./connectors.js'), N = await import('./nlu-local.js'), now = new Date(2026, 11, 7, 10, 0);
  // cadrage : la sphère tient dans le plus petit champ de vision (portrait compris), sans changer l'angle
  const wide = V.fitDistance(10, 45, 1.78, 1), tall = V.fitDistance(10, 45, 0.5, 1); assert.ok(tall > wide * 1.5, 'écran en portrait : la caméra recule davantage'); assert.ok(V.fitDistance(10, 45, 1.5, 1.5) > V.fitDistance(10, 45, 1.5, 1.1)); assert.ok(Number.isFinite(V.fitDistance(0, 45, 0)), 'rayon ou ratio nuls : pas de NaN');
  const box = { min: [-1, 0, -1], max: [3, 2, 1] }, plan = V.focusPlan(box, [0, 0, 5], { fovDeg: 45, aspect: 1.5, pad: 1.2 });
  assert.deepEqual(plan.target, [1, 1, 0], 'la cible est le centre de la boîte'); assert.equal(plan.position[0], 1); assert.equal(plan.position[1], 1); assert.ok(plan.position[2] > 3 && Math.abs(plan.position[2] - plan.distance) < 1e-9, 'caméra reculée le long de la même direction');
  const bs = V.boxSphere(box); assert.ok(Math.abs(bs.radius - Math.hypot(2, 1, 1)) < 1e-12);
  // cadrage exact : les huit coins tiennent dans le champ (largeur ET hauteur), et le plan est plus serré qu'une sphère englobante
  for (const [dir, aspect] of [[[0, 0, 5], 1.5], [[1, 0.62, 1.35], 2.4], [[0.2, 1, 0.1], 0.6], [[0, 1, 0], 1]]) {
    const big = { min: [-3, -0.5, -1], max: [5, 0.5, 2] }, f = V.focusPlan(big, dir, { fovDeg: 45, aspect, pad: 1 }), back = f.position.map((p, k) => p - f.target[k]), bl = Math.hypot(...back), bn = back.map(x => x / bl);
    let right = [bn[1] * 0 - bn[2] * 1, bn[2] * 0 - bn[0] * 0, bn[0] * 1 - bn[1] * 0]; if (Math.hypot(...right) < 1e-6) right = [1, 0, 0]; const rl = Math.hypot(...right); right = right.map(x => x / rl); const upv = [bn[1] * right[2] - bn[2] * right[1], bn[2] * right[0] - bn[0] * right[2], bn[0] * right[1] - bn[1] * right[0]];
    const tanV = Math.tan(45 * Math.PI / 360), tanH = tanV * aspect; let worst = 0;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const c = [4 * sx, 0.5 * sy, 1.5 * sz], w = c[0] * bn[0] + c[1] * bn[1] + c[2] * bn[2], depth = f.distance - w, x = Math.abs(c[0] * right[0] + c[1] * right[1] + c[2] * right[2]), y = Math.abs(c[0] * upv[0] + c[1] * upv[1] + c[2] * upv[2]); assert.ok(depth > 0, 'devant la caméra'); assert.ok(x <= depth * tanH + 1e-9 && y <= depth * tanV + 1e-9, `coin hors champ (dir ${dir}, ratio ${aspect})`); worst = Math.max(worst, x / (depth * tanH), y / (depth * tanV)); }
    assert.ok(worst > 0.995, `cadrage serré : un coin touche le bord (${worst.toFixed(3)})`); assert.ok(f.distance < V.fitDistance(V.boxSphere(big).radius, 45, aspect, 1) + 1e-9, 'plus serré que la sphère englobante');
  }
  // déplacement : proportionnel à la distance (un pas reste de la même taille à l'écran, loin comme près)
  const near = V.panAmounts(2, 45, 0.3, 0), far = V.panAmounts(200, 45, 0.3, 0); assert.ok(Math.abs(far[0] / near[0] - 100) < 1e-9, 'pas proportionnel à la distance'); assert.equal(V.panAmounts(5, 45, 0, 0.5)[0], 0); assert.ok(V.panAmounts(5, 45, 0, 0.5)[1] > 0, 'fy > 0 : vers le haut');
  // garde-fou : la cible ne sort jamais de la boîte élargie
  assert.deepEqual(V.keepInside([1, 1, 1], [0, 0, 0], [2, 2, 2], 0), [0, 0, 0]); assert.deepEqual(V.keepInside([5, 1, -4], [0, 0, 0], [2, 2, 2], 1), [-2, 0, 3], 'ramenée à la limite élargie, axe par axe'); assert.deepEqual(V.keepInside([3, 1, 1], [0, 0, 0], [2, 2, 2], 1), [0, 0, 0], 'dans la marge : pas touché');
  // cadrage sur les pièces elles-mêmes : plus serré qu'avec la boîte globale (coins vides d'une couronne), pièces toutes dans le champ, vue recentrée
  { const ring = []; for (let i = 0; i < 10; i++) { const an = i / 10 * Math.PI * 2; ring.push({ min: [Math.cos(an) * 6 - 0.3, -0.3, Math.sin(an) * 6 - 0.3], max: [Math.cos(an) * 6 + 0.3, 0.3, Math.sin(an) * 6 + 0.3] }); }
    const pts = ring.flatMap(V.boxCorners), all = V.unionBoxes(ring), dir = [1, 0.62, 1.35], opt = { fovDeg: 45, aspect: 1.63, pad: 1.1 }, whole = V.focusPlan(all, dir, opt), fine = V.focusPlan(all, dir, { ...opt, points: pts });
    assert.ok(fine.distance < whole.distance * 0.85, `cadrage par pièces plus serré (${fine.distance.toFixed(1)} < ${whole.distance.toFixed(1)})`); assert.equal(V.boxCorners(all).length, 8);
    const back = fine.position.map((p, k) => p - fine.target[k]), bl = Math.hypot(...back), bn = back.map(x => x / bl), R = (() => { const r = [bn[2], 0, -bn[0]], l = Math.hypot(...r); return r.map(x => x / l); })(), U = [bn[1] * R[2] - bn[2] * R[1], bn[2] * R[0] - bn[0] * R[2], bn[0] * R[1] - bn[1] * R[0]], tv = Math.tan(45 * Math.PI / 360);
    for (const p of pts) { const r = p.map((x, k) => x - fine.target[k]), w = r[0] * bn[0] + r[1] * bn[1] + r[2] * bn[2], depth = fine.distance - w; assert.ok(depth > 0 && Math.abs(r[0] * R[0] + r[1] * R[1] + r[2] * R[2]) <= depth * tv * 1.63 + 1e-9 && Math.abs(r[0] * U[0] + r[1] * U[1] + r[2] * U[2]) <= depth * tv + 1e-9, 'chaque pièce reste dans le champ'); }
    const lopsided = V.focusPlan(V.unionBoxes([{ min: [0, 0, 0], max: [1, 1, 1] }, { min: [20, 0, 0], max: [21, 1, 1] }]), [0, 0, 1], { ...opt, points: [...V.boxCorners({ min: [0, 0, 0], max: [1, 1, 1] }), ...V.boxCorners({ min: [20, 0, 0], max: [21, 1, 1] })] }); assert.ok(Math.abs(lopsided.target[0] - 10.5) < 1e-9, 'vue recentrée sur le milieu des pièces'); }
  // courbe de mouvement et union de boîtes
  assert.equal(V.easeInOut(0), 0); assert.equal(V.easeInOut(1), 1); assert.ok(V.easeInOut(0.25) < 0.25 && V.easeInOut(0.75) > 0.75, 'départ et arrivée en douceur'); assert.equal(V.easeInOut(-3), 0); assert.equal(V.easeInOut(9), 1);
  assert.deepEqual(V.unionBoxes([{ min: [0, 0, 0], max: [1, 1, 1] }, { min: [-2, 0, 5], max: [0, 3, 6] }, null, { min: [NaN, 0, 0], max: [1, 1, 1] }]), { min: [-2, 0, 0], max: [1, 3, 6] }, 'boîtes invalides ignorées'); assert.equal(V.unionBoxes([]), null);
  // outils de l'IA et commandes hors ligne
  assert.deepEqual(await R.loadConnectors(), []); const upd = R.find('studio_model_update').cap; assert.ok(upd.params.focus && upd.params.fit_view, 'l’IA peut cadrer une pièce et tout voir');
  const cases = { 'Cadre la pièce Toit': a => a.focus === 'Toit', 'Zoome sur la pièce Mur nord': a => a.focus === 'Mur nord', 'Montre tout': a => a.fit_view === true, 'Vue d’ensemble': a => a.fit_view === true, 'Montre-moi le composant Moteur': a => a.focus === 'Moteur' };
  for (const [p, ok] of Object.entries(cases)) { const r = N.parseLocal(p, { now }); assert.equal(r?.calls?.[0]?.name, 'studio_model_update', `« ${p} » → ${JSON.stringify(r)}`); assert.ok(ok(r.calls[0].args), `${p} : ${JSON.stringify(r.calls[0].args)}`); }
  assert.equal(N.parseLocal('Zoome avant', { now }).calls[0].args.zoom, 1.5, 'les commandes de zoom existantes sont inchangées');
});
