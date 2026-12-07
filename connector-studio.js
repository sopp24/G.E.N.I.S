/* Connecteur « Atelier » : modélisation 3D, graphiques, fenêtres holographiques et diagnostic système. Tout est local (aucun compte, aucune clé, aucune donnée envoyée).
   Chaque résultat est VÉRIFIÉ : une fenêtre annoncée comme ouverte existe réellement dans l'interface, sinon l'outil échoue et le dit. */
import { ok, fail } from './connectors.js';
import { norm } from './util.js';
import { PRESETS, validateScene, validatePlot, compileExpr, cleanExpr, parseColor, EXPR_HELP } from './model-spec.js';
import { available, openWindow, getWindow, listWindows, closeWindow, closeAll, arrange, setWindowMaximized } from './windows.js';
import { lastModelWindow } from './atelier.js';
import { collectDiagnostics, summarize } from './hud.js';
import { addFindings, getReport, SEVERITIES } from './findings.js';

const NO_UI = () => fail('UNSUPPORTED', 'L’affichage des fenêtres n’est pas disponible dans ce contexte.');
async function show(kind, title, props, { max = false } = {}) {
  if (!available()) return { error: NO_UI() };
  let w; try { w = await openWindow({ kind, title, props, max }); } catch (e) { return { error: fail('FAILED', e.message || 'Ouverture impossible.') }; }
  if (!getWindow(w.id)) return { error: fail('FAILED', 'La fenêtre ne s’est pas ouverte.') };
  if (w.error) { closeWindow(w.id, { silent: true }); return { error: fail('FAILED', w.error) }; }
  return { w };
}
const OBJ_DOC = 'Liste d’objets. Chaque objet : { name, shape (box, sphere, cylinder, cone, pyramid, torus, torusKnot, capsule, plane, ring, tetrahedron, octahedron, dodecahedron, icosahedron, line, tube, label, gear, surface), position [x,y,z], rotation [degrés x,y,z], scale (nombre ou [x,y,z]), color (#rrggbb ou nom français), opacity 0–1, wireframe, emissive, '
  + 'size [l,h,p] (box/plane), radius, radius_top, radius_bottom, height, tube, p, q, inner, outer, length, teeth, thickness, from/to [x,y,z] (cylindre orienté entre deux points : poutres, liaisons), points [[x,y,z]…] (line/tube), text (label), expression + range [xmin,xmax,ymin,ymax] (surface), '
  + 'spin [°/s x,y,z], orbit { radius, speed °/s, phase, tilt } }. Unités libres (l’axe Y est vertical), 300 objets maximum.';
const EDIT_DOC = 'Liste d’opérations appliquées dans l’ordre : { op, target, … } où target = nom de la pièce, « #3 » (3e pièce) ou « tout » (sans target : la pièce sélectionnée). op : move { to:[x,y,z] ou by:[dx,dy,dz] ; null = axe inchangé } · rotate { to ou by, en degrés } · scale { factor: nombre ou [fx,fy,fz] } ou { to:[sx,sy,sz] } · color { color } · opacity { value 0.05–1 } · rename { to } · delete · duplicate { offset:[dx,dy,dz], count } · add { object: { shape, name, position, size/radius/height… } } · set { radius, height, size, text… }. Annulable avec undo. L’axe Y est vertical.';
export default {
  id: 'studio', name: 'Atelier', icon: 'cube', category: 'Création', agent: 'studio', auth: { type: 'none' }, status: 'ready',
  limits: ['Rendu 3D : nécessite WebGL (presque tous les navigateurs récents).', 'Fichiers 3D : GLB, glTF autonome, OBJ, STL ; 60 Mo et 3 millions de triangles maximum ; lus localement, jamais envoyés.', 'Les fenêtres affichent des contenus locaux : elles n’agissent sur aucun service extérieur.'],
  capabilities: {
    model_preset: { label: 'Modèle 3D', progress: 'Rendu du modèle…', description: `Affiche un modèle 3D prêt à l’emploi dans une fenêtre 3D interactive (rendu ferrofluide par défaut). Modèles : ${Object.entries(PRESETS).map(([k, v]) => `${k} (${v.label})`).join(', ')}.`, level: 1,
      params: { preset: { type: 'string', enum: Object.keys(PRESETS) }, title: { type: 'string', maxLength: 80 }, mode: { type: 'string', enum: ['holo', 'solid', 'wire'] }, max: { type: 'boolean', description: 'Ouvrir en plein écran avec la transition circulaire.' } }, required: ['preset'],
      run: async ({ preset, title, mode, max }) => { const r = await show('model3d', title || PRESETS[preset].label, { preset, mode }, { max: !!max }); return r.error || { ...ok(`Rendu terminé : ${PRESETS[preset].label}.`, { window: r.w.id, preset }), brief: true }; } },
    model_scene: { label: 'Modélisation 3D', progress: 'Construction du modèle…', description: `Construit et affiche un modèle 3D sur mesure (objet, machine, bâtiment, molécule, schéma spatial…) à partir de primitives. ${OBJ_DOC}`, level: 1,
      params: { title: { type: 'string', maxLength: 80 }, objects: { type: 'array', items: { type: 'object' }, description: OBJ_DOC }, camera: { type: 'object', description: '{ position [x,y,z], target [x,y,z] } facultatif.' }, units: { type: 'string', maxLength: 16 }, notes: { type: 'string', maxLength: 400 }, mode: { type: 'string', enum: ['holo', 'solid', 'wire'] }, max: { type: 'boolean', description: 'Ouvrir en plein écran avec la transition circulaire.' } }, required: ['objects'],
      run: async ({ title, objects, camera, units, notes, mode, max }) => {
        let v; try { v = validateScene({ title, objects, camera, units, notes }); } catch (e) { return fail('BAD_INPUT', e.message); }
        const r = await show('model3d', v.scene.title, { scene: v.scene, mode }, { max: !!max }); if (r.error) return r.error;
        return ok(`Modèle « ${v.scene.title} » assemblé : ${v.scene.objects.length} pièce${v.scene.objects.length > 1 ? 's' : ''}. Vue éclatée et sélection des pièces disponibles.${v.warnings.length ? ' ' + v.warnings.slice(0, 3).join(' ') : ''}`, { window: r.w.id, parts: v.scene.objects.length, warnings: v.warnings });
      } },
    model_surface: { label: 'Surface 3D', progress: 'Calcul de la surface…', description: `Trace en 3D la surface z = f(x, y). ${EXPR_HELP}`, level: 1,
      params: { expression: { type: 'string', maxLength: 200 }, x_min: { type: 'number' }, x_max: { type: 'number' }, y_min: { type: 'number' }, y_max: { type: 'number' }, title: { type: 'string', maxLength: 80 }, max: { type: 'boolean', description: 'Ouvrir en plein écran avec la transition circulaire.' } }, required: ['expression'],
      run: async ({ expression, x_min = -3, x_max = 3, y_min = -3, y_max = 3, title, max }) => {
        try { compileExpr(expression, ['x', 'y']); } catch (e) { return fail('BAD_INPUT', e.message); }
        let v; try { v = validateScene({ title: title || `z = ${cleanExpr(expression, ['x', 'y'])}`, objects: [{ shape: 'surface', name: 'surface', expression, range: [x_min, x_max, y_min, y_max] }] }); } catch (e) { return fail('BAD_INPUT', e.message); }
        const r = await show('model3d', v.scene.title, { scene: v.scene }, { max: !!max }); return r.error || ok(`Surface ${v.scene.title} tracée.`, { window: r.w.id });
      } },
    model_update: { label: 'Modifier le modèle', description: `Agit sur la visionneuse 3D ouverte. ÉDITION : edits (déplacer, pivoter, redimensionner, colorer, renommer, dupliquer, supprimer, ajouter des pièces), undo / redo (nombre de pas). Vue : focus (cadrer une pièce), fit_view (tout voir), mode (holo = ferrofluide ou hologramme selon le thème, solid, wire), explode 0–1 (vue éclatée), auto_rotate, zoom (facteur), reset_view, select (nom). Raccourcis : color (+ target = nom de pièce), add (objets, même format que model_scene), remove (nom). ${EDIT_DOC}`, level: 1,
      params: { edits: { type: 'array', items: { type: 'object' }, description: EDIT_DOC }, undo: { type: 'number', description: 'Nombre de modifications à annuler.' }, redo: { type: 'number' }, focus: { type: 'string', maxLength: 60, description: 'Nom d’une pièce à cadrer : la vue zoome dessus (utile en vue éclatée).' }, fit_view: { type: 'boolean', description: 'Tout voir : cadre l’ensemble du modèle (éclaté compris).' }, mode: { type: 'string', enum: ['holo', 'solid', 'wire'] }, explode: { type: 'number' }, auto_rotate: { type: 'boolean' }, color: { type: 'string', maxLength: 20 }, target: { type: 'string', maxLength: 60 }, add: { type: 'array', items: { type: 'object' } }, remove: { type: 'string', maxLength: 60 }, zoom: { type: 'number' }, reset_view: { type: 'boolean' }, select: { type: 'string', maxLength: 60 } },
      run: ({ color, ...u }) => {
        const w = lastModelWindow(); if (!w?.inst?.update) return fail('NOT_FOUND', 'Aucun modèle 3D n’est ouvert : demandez d’abord un modèle.');
        if (color) { u.color = parseColor(color); if (!u.color) return fail('BAD_INPUT', `Couleur « ${color} » non reconnue (nom français ou #rrggbb).`); }
        let done; try { done = w.inst.update(u); } catch (e) { return fail('BAD_INPUT', e.message); }
        return done.length ? { ...ok(`Modèle mis à jour : ${done.join(', ')}.`, { window: w.id, info: w.inst.info?.() }), brief: true } : fail('BAD_INPUT', 'Aucune modification reconnue.');
      } },
    plot: { label: 'Graphique', progress: 'Tracé du graphique…', description: `Trace des fonctions y = f(x) et/ou des séries de points dans une fenêtre interactive (zoom, déplacement, lecture des valeurs). ${EXPR_HELP}`, level: 1,
      params: { functions: { type: 'array', items: { type: 'string' }, description: 'Ex. ["sin(x)", "x^2/4"].' }, expression: { type: 'string', maxLength: 200 }, series: { type: 'array', items: { type: 'object' }, description: '[{ name, points: [[x, y], …] }] ; 6 séries, 5 000 points maximum.' }, x_min: { type: 'number' }, x_max: { type: 'number' }, kind: { type: 'string', enum: ['line', 'scatter', 'bar'] }, title: { type: 'string', maxLength: 80 }, x_label: { type: 'string' }, y_label: { type: 'string' }, max: { type: 'boolean', description: 'Ouvrir en plein écran avec la transition circulaire.' } },
      run: async args => {
        const { max = false, ...plotArgs } = args;
        let spec; try { spec = validatePlot(plotArgs); } catch (e) { return fail('BAD_INPUT', e.message); }
        const r = await show('plot', spec.title, plotArgs, { max: !!max }); return r.error || { ...ok(`Tracé terminé : ${spec.title}.`, { window: r.w.id, maximized: !!max }), brief: true };
      } },
    model_inspect: { label: 'Mesurer le modèle', progress: 'Mesure du modèle…', description: 'Mesure réellement le modèle 3D ouvert (boîtes englobantes de chaque pièce) : dimensions, nombre de triangles, chevauchements, pièces isolées ou minuscules, noms en double. Renvoie des constats chiffrés ; report = true les ajoute au rapport « Constats ». À utiliser avant d’affirmer quoi que ce soit sur le modèle.', level: 1,
      params: { report: { type: 'boolean', description: 'Ajouter les constats automatiques au rapport.' } },
      run: ({ report } = {}) => {
        const w = lastModelWindow(); if (!w?.inst?.analyze) return fail('NOT_FOUND', 'Aucun modèle 3D n’est ouvert : demandez d’abord un modèle.');
        let res; try { res = w.inst.analyze({ report: !!report }); } catch (e) { return fail('FAILED', e.message || 'Mesure impossible.'); }
        const parts = res.parts.slice(0, 40).map(p => ({ name: p.name, shape: p.shape, size: p.max.map((v, k) => +(v - p.min[k]).toFixed(3)), center: p.max.map((v, k) => +((v + p.min[k]) / 2).toFixed(3)) }));
        return ok(`Modèle mesuré : ${res.stats.parts} pièce(s), encombrement ${res.stats.size?.map(v => v.toFixed(2)).join(' × ')}, ${res.stats.overlaps || 0} chevauchement(s) possible(s).${report ? ' Constats ajoutés au rapport.' : ''}`, { stats: res.stats, findings: res.findings, parts, note: 'Mesures par boîtes englobantes : un chevauchement signalé est à vérifier, pas une certitude.' });
      } },
    finding_add: { label: 'Ajouter des constats', progress: 'Rédaction des constats…', description: 'Ajoute un ou plusieurs constats au rapport « Constats » (fenêtre modifiable et exportable par l’utilisateur). Chaque constat : title (court, factuel), detail (chiffres, citation exacte, comment le vérifier), severity (info, attention, critique), source_url (page web concernée, https) ou part (nom de pièce 3D). Ne note que ce que tu as réellement lu ou mesuré ; distingue le fait de l’hypothèse.', level: 1,
      params: { findings: { type: 'array', maxItems: 12, items: { type: 'object', properties: { title: { type: 'string', maxLength: 140 }, detail: { type: 'string', maxLength: 1500 }, severity: { type: 'string', enum: SEVERITIES }, source_url: { type: 'string', maxLength: 400 }, part: { type: 'string', maxLength: 60 } }, required: ['title'] } } }, required: ['findings'],
      run: async ({ findings }) => {
        const r = addFindings(findings); if (!r.added.length) return fail('BAD_INPUT', r.skipped ? 'Constats vides ou déjà présents dans le rapport.' : 'Aucun constat fourni.');
        const s = await show('report', 'Constats', {}); // vérifié : la fenêtre existe
        return { ...ok(`${r.added.length} constat${r.added.length > 1 ? 's' : ''} ajouté${r.added.length > 1 ? 's' : ''} au rapport (${r.total} au total).${r.skipped ? ` ${r.skipped} ignoré${r.skipped > 1 ? 's' : ''} (vides ou déjà présents).` : ''}`, { added: r.added.length, total: r.total, window: s.w?.id }), brief: true };
      } },
    report_open: { label: 'Ouvrir le rapport', description: 'Ouvre la fenêtre « Constats » (le rapport de l’utilisateur) et renvoie le nombre de constats par gravité.', level: 1, params: {},
      run: async () => { const s = await show('report', 'Constats', {}); if (s.error) return s.error; const r = getReport(); return { ...ok(`Rapport « ${r.title} » ouvert : ${r.items.length} constat${r.items.length > 1 ? 's' : ''}.`, { window: s.w.id, count: r.items.length, titles: r.items.slice(-10).map(x => x.title) }), brief: true }; } },
    window_open: { label: 'Ouvrir une fenêtre', description: 'Ouvre une fenêtre holographique : note (texte libre), diagnostics, launcher (Atelier), report (constats), ou card (carte de résultat déjà obtenue, par exemple météo). Le paramètre max ouvre directement en plein écran avec l’animation d’entrée dans l’orbe. Pour une page web : web_open_page.', level: 1,
      params: { kind: { type: 'string', enum: ['note', 'diagnostics', 'launcher', 'report', 'card'] }, title: { type: 'string', maxLength: 80 }, text: { type: 'string', maxLength: 20000 }, card: { type: 'object', description: 'Objet de carte de résultat déjà obtenu (par ex. { type: "weather", place, current, days }). Requis pour kind=card.' }, max: { type: 'boolean', description: 'Ouvrir directement en plein écran avec la transition circulaire.' } }, required: ['kind'],
      run: async ({ kind, title, text, card, max }) => {
        if (kind === 'card' && (!card || typeof card !== 'object' || Array.isArray(card))) return fail('BAD_INPUT', 'Fournissez les données d’une carte de résultat pour kind=card.');
        const props = kind === 'note' ? { text: text || '' } : kind === 'card' ? { card } : {};
        const fallback = kind === 'note' ? 'Note' : kind === 'diagnostics' ? 'Diagnostic système' : kind === 'launcher' ? 'Atelier' : kind === 'report' ? 'Constats' : card?.place ? `Météo — ${card.place}` : card?.title || 'Résultat';
        const r = await show(kind, title || fallback, props, { max: !!max });
        return r.error || { ...ok(`Fenêtre « ${r.w.title} » ouverte${max ? ' en plein écran' : ''}.`, { window: r.w.id, maximized: !!max }), brief: true };
      } },
    window_list: { label: 'Fenêtres ouvertes', description: 'Liste les fenêtres holographiques ouvertes.', level: 1, params: {},
      run: () => { const l = listWindows(); return ok(l.length ? `${l.length} fenêtre(s) : ${l.map(w => w.title).join(', ')}.` : 'Aucune fenêtre ouverte.', { windows: l }); } },
    window_maximize: { label: 'Mettre une fenêtre en plein écran', description: 'Agrandit une fenêtre déjà ouverte avec la transition circulaire qui donne l’impression d’entrer dans l’orbe. Peut aussi restaurer la fenêtre si maximized=false. Cible par id, titre, kind ou fenêtre au premier plan.', level: 1,
      params: { id: { type: 'string' }, title: { type: 'string', maxLength: 80 }, kind: { type: 'string' }, focused: { type: 'boolean' }, maximized: { type: 'boolean', description: 'true = plein écran ; false = restaurer la taille précédente (true par défaut).' } },
      run: ({ id, title, kind, focused, maximized = true } = {}) => {
        const all = listWindows();
        let candidates;
        if (id) candidates = all.filter(w => w.id === id);
        else if (title) candidates = all.filter(w => norm(w.title).includes(norm(title)));
        else if (kind) candidates = all.filter(w => w.kind === kind);
        else candidates = all.filter(w => w.focused || focused);
        if (!candidates.length) return fail('NOT_FOUND', 'Aucune fenêtre ouverte ne correspond à cette demande.');
        if (candidates.length > 1) return fail('BAD_INPUT', 'Plusieurs fenêtres correspondent : précisez son titre exact ou son identifiant.');
        const w = candidates[0];
        if (!setWindowMaximized(w.id, maximized)) return fail('FAILED', 'La fenêtre n’a pas pu être agrandie.');
        return { ...ok(`Fenêtre « ${w.title} » ${maximized ? 'ouverte en plein écran avec la transition circulaire' : 'restaurée'}.`, { window: w.id, maximized: !!maximized }), brief: true };
      } },
    window_close: { label: 'Fermer des fenêtres', description: 'Ferme une fenêtre (id, focused = celle au premier plan, ou kind : model3d, plot, note, diagnostics, launcher, card, web, report) ou toutes (all).', level: 1,
      params: { id: { type: 'string' }, kind: { type: 'string' }, focused: { type: 'boolean' }, all: { type: 'boolean' } },
      run: ({ id, kind, focused, all }) => {
        const before = listWindows(); if (!before.length) return ok('Aucune fenêtre ouverte.');
        // Les notes non vides ne sont jamais supprimées sans l'accord de l'utilisateur : elles restent ouvertes et c'est dit.
        let kept = 0;
        if (all) kept = closeAll({ keepUnsaved: true }); else { const ids = before.filter(w => w.id === id || (kind && w.kind === kind) || (focused && w.focused)).map(w => w.id); if (!ids.length) return fail('NOT_FOUND', 'Aucune fenêtre correspondante.'); for (const i of ids) { if (getWindow(i)?.inst?.unsaved?.()) kept++; else closeWindow(i); } }
        const closed = before.length - listWindows().length, note = kept ? ` ${kept} note(s) non vide(s) conservée(s) : fermez-les vous-même pour les supprimer.` : '';
        return closed > 0 ? { ...ok(`${closed} fenêtre(s) fermée(s).${note}`), brief: !kept } : kept ? ok(note.trim()) : fail('FAILED', 'La fermeture n’a pas pu être confirmée.');
      } },
    window_arrange: { label: 'Organiser les fenêtres', description: 'Range les fenêtres : tile (mosaïque), cascade, stack (colonne à droite).', level: 1, params: { layout: { type: 'string', enum: ['tile', 'cascade', 'stack'] } },
      run: ({ layout = 'tile' }) => { if (!available()) return NO_UI(); const n = arrange(layout); return n ? { ...ok(`Fenêtres organisées (${n}).`), brief: true } : ok('Aucune fenêtre à organiser.'); } },
    diagnostics: { label: 'Diagnostic système', progress: 'Diagnostic en cours…', description: 'Analyse réelle de l’état de G.E.N.I.S : stockage, connecteurs, IA, capteurs (micro, caméra), 3D, réseau, batterie, sécurité, données. Affiche aussi une fenêtre de diagnostic si show = true.', level: 1, params: { show: { type: 'boolean' } },
      run: async ({ show: display = true }) => {
        const list = await collectDiagnostics(), text = summarize(list);
        if (display && available()) await show('diagnostics', 'Diagnostic système', {});
        return ok(`Diagnostic terminé. ${text}`, { checks: list.map(x => ({ group: x.group, label: x.label, value: x.value, status: x.s })) }, { ui: { cards: [{ type: 'kv', title: 'Diagnostic système', items: list.filter(x => x.s !== 'info' || ['Intelligence artificielle', 'Caméra (SENSE)'].includes(x.label)).slice(0, 10).map(x => ({ label: x.label, value: x.value })) }] } });
      } }
  }
};
