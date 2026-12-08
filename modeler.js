/* G.E.N.I.S — Atelier 3D : visionneuse 3D, rendu « ferrofluide » par défaut (même matière que l'onde) (three.js auto-hébergé, chargé à la demande).
   Rend une scène validée par model-spec.js (préréglages, scènes construites par l'IA, surfaces z = f(x, y)) ou un fichier local GLB / glTF / OBJ / STL.
   Interactions : orbite / zoom / panoramique (souris, tactile, gestes SENSE), éclatement des pièces, rotation automatique, modes ferrofluide / solide / filaire (clé interne « holo » conservée pour compatibilité),
   sélection d'une pièce (nom affiché), capture PNG. Rendu à la demande (aucune image calculée quand rien ne bouge) et pause quand la fenêtre est cachée.
   Sécurité des fichiers : lus localement (jamais envoyés), taille et nombre de triangles bornés, aucune ressource externe autorisée dans un glTF. */
import { h, icon, download, clamp, toast, bus } from './util.js';
import { validateScene, compileExpr, presetScene, presetList, presetFile, parseColor } from './model-spec.js';
import { applyEdits, findTargets, History, analyzeParts, isBond, isOrbiting } from './model-edit.js';
import { createEditor } from './model-editor.js';
import { addFindings } from './findings.js';
import { openWindow } from './windows.js';
import { fitDistance, panAmounts, keepInside, easeInOut, focusPlan, boxCorners } from './model-view.js';

export const MAX_FILE = 60 * 1048576, MAX_TRIS = 3_000_000;
const DEFAULT_COLOR = '#dfe7ea';
/** Thèmes JARVIS et Doom : le mode « holo » devient un vrai hologramme (additif) au lieu du métal liquide : cyan pour JARVIS, vert Fatalis pour Doom. */
const themeAttr = () => globalThis.document?.documentElement?.dataset?.theme, isHolo = () => themeAttr() === 'jarvis' || themeAttr() === 'doom';
const holoDefault = () => (themeAttr() === 'doom' ? '#52f08c' : themeAttr() === 'jarvis' ? '#5fd8ff' : '#e6ecef'), gridHolo = () => (themeAttr() === 'doom' ? '#46c978' : '#7fe6ff');
let THREE = null;
const loadThree = async () => (THREE ||= await import('./vendor-three.js'));
const deg = d => d * Math.PI / 180;

/** Déplace caméra et cible ensemble vers le point visé : ce point reste sous le curseur pendant le zoom. */
export function zoomOrbitToAnchor(cameraPosition, target, anchor, factor) {
  if (!Number.isFinite(factor) || factor <= 0) return false;
  const scale = 1 / clamp(factor, 0.05, 20);
  cameraPosition.sub(anchor).multiplyScalar(scale).add(anchor);
  target.sub(anchor).multiplyScalar(scale).add(anchor);
  return true;
}

/* Un glTF ne doit référencer AUCUNE ressource externe (sinon l'ouverture d'un fichier déclencherait des requêtes réseau). */
export function gltfExternalUris(json) {
  const bad = [];
  for (const k of ['buffers', 'images']) for (const x of json?.[k] || []) if (x?.uri && !/^data:/i.test(x.uri)) bad.push(x.uri);
  return bad;
}
export function glbJson(buf) {
  const v = new DataView(buf); if (buf.byteLength < 20 || v.getUint32(0, true) !== 0x46546c67) return null;
  const len = v.getUint32(12, true), type = v.getUint32(16, true); if (type !== 0x4e4f534a || 20 + len > buf.byteLength) return null;
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len)));
}

/* Matière ferrofluide : métal liquide (reflet d'un studio, bande sombre à l'horizon, liseré), un lent courant parcourt la surface. */
function holoMaterial(color, opacity, forceHologram = false) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uOpacity: { value: opacity }, uHi: { value: 0 }, uJ: { value: (isHolo() || forceHologram) ? 1 : 0 } },
    vertexShader: 'varying vec3 vN;varying vec3 vV;varying float vY;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);vY=(modelMatrix*vec4(position,1.)).y;gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 uColor;uniform float uTime;uniform float uOpacity;uniform float uHi;uniform float uJ;varying vec3 vN;varying vec3 vV;varying float vY;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(vV);if(uJ>.5){float fj=pow(1.-abs(dot(n,v)),2.2);float sj=.86+.14*sin(vY*38.-uTime*3.5);float aj=(.17+.9*fj)*sj*uOpacity;gl_FragColor=vec4(uColor*(.5+.9*fj)+uHi*.35,clamp(aj+uHi*.25,0.,1.));return;}vec3 r=reflect(-v,n);float sky=.44+.36*clamp(r.y*.9+.25,0.,1.);float key=smoothstep(.8,.97,dot(r,normalize(vec3(-.45,.62,.64))));float strip=smoothstep(.92,.99,dot(r,normalize(vec3(.82,.05,.57))));float hor=smoothstep(-.5,.25,r.z);float f=pow(1.-abs(dot(n,v)),3.);float flow=.05*sin(vY*12.-uTime*1.4+n.x*3.);float val=mix(.07,sky,hor)+key*1.2+strip*.5+f*.3+flow;vec3 tint=uColor/max(max(uColor.r,uColor.g),max(uColor.b,.001));vec3 c=vec3(val)*mix(vec3(1.),tint,.45)+uHi*.22;gl_FragColor=vec4(c,clamp(uOpacity+f*.25,0.,1.));}',
    transparent: true, depthWrite: !(isHolo() || forceHologram) && opacity >= 0.99, blending: (isHolo() || forceHologram) ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide
  });
}
function gearGeometry(r, teeth, thick) {
  const s = new THREE.Shape(), n = Math.max(6, teeth), ri = r * 0.84, ro = r;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, w = Math.PI / n;
    const pts = [[ri, a - w * 0.5], [ro, a - w * 0.25], [ro, a + w * 0.25], [ri, a + w * 0.5]];
    pts.forEach(([rr, aa], k) => (i === 0 && k === 0 ? s.moveTo(rr * Math.cos(aa), rr * Math.sin(aa)) : s.lineTo(rr * Math.cos(aa), rr * Math.sin(aa)))); }
  s.closePath(); const hole = new THREE.Path(); hole.absarc(0, 0, r * 0.22, 0, Math.PI * 2, true); s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.08, bevelSize: r * 0.015, bevelSegments: 1, curveSegments: 6 }); g.translate(0, 0, -thick / 2); return g;
}
function surfaceGeometry(o) {
  const f = compileExpr(o.expression, ['x', 'y']), [x0, x1, y0, y1] = o.range, n = o.resolution, pos = [], col = [], idx = [];
  let lo = Infinity, hi = -Infinity; const zs = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * j / n, z = f(x, y); zs.push(Number.isFinite(z) ? z : NaN); if (Number.isFinite(z)) { lo = Math.min(lo, z); hi = Math.max(hi, z); } }
  if (!Number.isFinite(lo)) throw new Error('La fonction n’est définie nulle part sur ce domaine.');
  const span = Math.max(x1 - x0, y1 - y0), k = hi - lo > span * 1.5 ? span * 1.5 / (hi - lo) : 1, c1 = new THREE.Color('#9bd7ff'), c2 = new THREE.Color('#f4f6f7'), c3 = new THREE.Color('#f2c46d'), tmp = new THREE.Color();
  zs.forEach((z, q) => { const i = q % (n + 1), j = Math.floor(q / (n + 1)), x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * j / n, zz = Number.isFinite(z) ? z : lo, t = hi > lo ? (zz - lo) / (hi - lo) : 0.5;
    pos.push(x, zz * k, -y); tmp.copy(t < 0.5 ? c1 : c2).lerp(t < 0.5 ? c2 : c3, t < 0.5 ? t * 2 : (t - 0.5) * 2); col.push(tmp.r, tmp.g, tmp.b); });
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if ([a, b, c, d].every(v => Number.isFinite(zs[v]))) idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.userData.scaleNote = k !== 1 ? `échelle verticale × ${k.toFixed(2)}` : ''; g.userData.zRange = [lo, hi]; return g;
}
function labelSprite(text, size, color) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), fs = 64; x.font = `500 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const w = Math.ceil(x.measureText(text).width) + 24; c.width = w; c.height = fs + 24; x.font = `500 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`; x.fillStyle = color; x.textBaseline = 'middle'; x.fillText(text, 12, c.height / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); s.scale.set(size * w / c.height, size, 1); return s;
}
function geometryFor(o) {
  const s = o.size || [1, 1, 1], r = o.radius ?? 1;
  switch (o.shape) {
    case 'box': return new THREE.BoxGeometry(s[0], s[1], s[2]);
    case 'sphere': return new THREE.SphereGeometry(r, 48, 32);
    case 'cylinder': return new THREE.CylinderGeometry(o.radius_top ?? r, o.radius_bottom ?? r, o.height ?? 2, 40);
    case 'cone': return new THREE.ConeGeometry(r, o.height ?? 2, 40);
    case 'pyramid': return new THREE.ConeGeometry(r, o.height ?? 2, 4);
    case 'torus': return new THREE.TorusGeometry(r, o.tube ?? 0.3, 24, 96);
    case 'torusKnot': return new THREE.TorusKnotGeometry(r, o.tube ?? 0.3, 200, 20, o.p ?? 2, o.q ?? 3);
    case 'capsule': return new THREE.CapsuleGeometry(r, o.length ?? 1.5, 8, 24);
    case 'plane': return new THREE.PlaneGeometry(s[0], s[1]);
    case 'ring': return new THREE.RingGeometry(o.inner ?? r * 0.6, o.outer ?? r, 64);
    case 'tetrahedron': return new THREE.TetrahedronGeometry(r);
    case 'octahedron': return new THREE.OctahedronGeometry(r);
    case 'dodecahedron': return new THREE.DodecahedronGeometry(r);
    case 'icosahedron': return new THREE.IcosahedronGeometry(r);
    case 'tube': return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(o.points.map(p => new THREE.Vector3(...p))), Math.min(600, o.points.length * 3), o.radius ?? 0.05, 10, false);
    case 'gear': return gearGeometry(r, o.teeth ?? 16, o.thickness ?? 0.3);
    case 'surface': return surfaceGeometry(o);
    default: return null;
  }
}

/** Monte une visionneuse dans `body`. props : { preset?, scene?, title? } ; renvoie l'instance de fenêtre (destroy, sense, update, serialize…). */
export async function mountModel(body, props = {}, api = {}) {
  const T = await loadThree();
  const stage = h('div', { class: 'm3d-stage' }), info = h('p', { class: 'm3d-info', role: 'status', 'aria-live': 'polite' }), pick = h('p', { class: 'm3d-pick', hidden: true });
  const fileIn = h('input', { type: 'file', accept: '.glb,.gltf,.obj,.stl', hidden: true, 'aria-label': 'Ouvrir un modèle 3D' });
  const st = { mode: props.mode || 'holo', explode: 0, auto: props.autoRotate ?? true, grid: true, parts: [], scene: null, source: null, raf: 0, last: 0, dirty: true, paused: false, picked: null, t: 0, disposed: false };
  let editor = null;
  const mk = (label, ic, fn, extra = {}) => h('button', { type: 'button', class: 'm3d-btn', title: label, 'aria-label': label, onclick: fn, ...extra }, icon(ic));
  const modeSel = h('select', { class: 'm3d-sel', 'aria-label': 'Mode de rendu', onchange: e => setMode(e.target.value) }, [['holo', isHolo() ? 'Holographique' : 'Ferrofluide'], ['solid', 'Solide'], ['wire', 'Filaire']].map(([v, l]) => h('option', { value: v, selected: v === st.mode }, l)));
  const explode = h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: '0', 'aria-label': 'Amplitude de l’éclatement', class: 'm3d-range', oninput: e => setExplode(+e.target.value), onchange: () => fitAll() });
  const explodeLabel = h('span', {}, 'Éclater');
  const explodeBtn = h('button', { type: 'button', class: 'm3d-explode-btn', title: 'Afficher la vue éclatée', 'aria-label': 'Afficher la vue éclatée', 'aria-pressed': 'false', onclick: () => { setExplode(st.explode > 0.001 ? 0 : 1); fitAll(); } }, icon('layers'), explodeLabel);
  const autoBtn = mk('Rotation automatique', 'refresh', () => setAuto(!st.auto), { 'aria-pressed': String(st.auto) });
  const editBtn = mk('Éditer le modèle (déplacer, ajouter, supprimer, exporter)', 'edit', () => { const on = editor.toggle(); editBtn.setAttribute('aria-pressed', String(on)); }, { 'aria-pressed': 'false' });
  const tools = h('div', { class: 'm3d-tools' }, modeSel, editBtn, explodeBtn, h('label', { class: 'm3d-lab' }, h('span', {}, 'Amplitude'), explode), autoBtn, mk('Recentrer la vue', 'search', () => frame(true)), mk('Capture PNG', 'download', () => capture()), mk('Ouvrir un fichier 3D (GLB, glTF, OBJ, STL)', 'folder', () => fileIn.click()), fileIn);
  body.classList.add('m3d'); body.append(stage, tools, info, pick);

  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch { throw new Error('La 3D (WebGL) n’est pas disponible sur cet appareil ou ce navigateur.'); }
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2)); renderer.outputColorSpace = T.SRGBColorSpace; stage.append(renderer.domElement);
  renderer.domElement.setAttribute('role', 'img'); renderer.domElement.setAttribute('aria-label', 'Modèle 3D interactif');
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(45, 1, 0.01, 5000), root = new T.Group(); scene.add(root);
  scene.add(new T.HemisphereLight(0xdff6ff, 0x0a0f12, 1.1)); const sun = new T.DirectionalLight(0xffffff, 1.6); sun.position.set(4, 8, 6); scene.add(sun, new T.AmbientLight(0xffffff, 0.25));
  const grid = new T.GridHelper(20, 40, 0x8d979e, 0x24292d); grid.material.transparent = true; grid.material.opacity = isHolo() ? 0.3 : 0.22; if (isHolo()) grid.material.color.set(gridHolo()); grid.material.depthWrite = false; scene.add(grid);
  const controls = new T.OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.autoRotateSpeed = 1.2; controls.autoRotate = st.auto;
  controls.zoomToCursor = true; controls.screenSpacePanning = true; controls.zoomSpeed = 1.15; controls.panSpeed = 1.1; // la molette zoome vers le pointeur ; déplacement dans le plan de l'écran
  controls.mouseButtons = { LEFT: T.MOUSE?.ROTATE ?? 0, MIDDLE: T.MOUSE?.PAN ?? 2, RIGHT: T.MOUSE?.PAN ?? 2 }; // clic milieu ou droit : se déplacer
  function updateClipPlanes() {
    const radius = Math.max(0.2, st.radius || 1), distance = Math.max(1e-7, camera.position.distanceTo(controls.target));
    const nearest = st.zoomAnchor ? Math.min(distance, camera.position.distanceTo(st.zoomAnchor)) : distance;
    camera.near = Math.max(1e-7, Math.min(radius / 200, nearest * 0.001));
    camera.far = Math.max(radius * 25, distance * 2 + radius * 10);
    camera.updateProjectionMatrix();
  }
  controls.addEventListener('change', () => { keepTargetInside(); updateClipPlanes(); st.dirty = true; });
  controls.addEventListener('start', () => { st.zoomAnchor = null; });
  const ray = new T.Raycaster(), ndc = new T.Vector2();

  function disposeObj(o) { o.traverse(x => { x.geometry?.dispose?.(); const ms = Array.isArray(x.material) ? x.material : x.material ? [x.material] : []; ms.forEach(m => { m.map?.dispose?.(); m.dispose?.(); }); }); }
  function clear() { for (const c of [...root.children]) { root.remove(c); disposeObj(c); } st.parts = []; edgeBuildIndex = 0; st.picked = null; pick.hidden = true; }
  /* Chaque pièce garde son matériau d'origine, son matériau holographique et ses arêtes : changer de mode ne recalcule rien. */
  function makePart(mesh, spec = {}) {
    const color = spec.color && spec.color !== DEFAULT_COLOR ? spec.color : null, holoColor = spec.holoColor || color || (mesh.geometry.attributes.color ? '#ffffff' : holoDefault()), forceHologram = spec.holoMode === 'hologram', edgeOpacity = Number.isFinite(spec.holoEdgeOpacity) ? clamp(spec.holoEdgeOpacity, 0, 1) : 0.5, orig = mesh.material, opacity = spec.opacity ?? 1;
    const solid = orig && !Array.isArray(orig) && !spec.fromFile ? new T.MeshStandardMaterial({ color: color || DEFAULT_COLOR, metalness: 0.25, roughness: 0.45, transparent: opacity < 1, opacity, side: spec.shape === 'plane' || spec.shape === 'ring' ? T.DoubleSide : T.FrontSide, emissive: spec.emissive ? new T.Color(color || holoDefault()) : new T.Color(0), emissiveIntensity: spec.emissive ? 0.7 : 0, vertexColors: !!mesh.geometry.attributes.color, wireframe: !!spec.wireframe }) : orig;
    const holo = holoMaterial(holoColor, Math.min(1, opacity * 1.1), forceHologram);
    const tris = mesh.geometry.index ? mesh.geometry.index.count / 3 : mesh.geometry.attributes.position.count / 3;
    const p = { mesh, solid, holo, edges: null, edgeOpacity, holoColor, spec, base: mesh.position.clone(), name: spec.name || mesh.name || 'pièce', tris };
    mesh.userData.part = p; st.parts.push(p); return p;
  }
  /* Les arêtes holographiques sont coûteuses à calculer sur les assemblages. Les construire par petits lots après le rendu initial évite un blocage à l'ouverture, sans réduire leur qualité finale. */
  let edgeBuildQueued = false, edgeBuildIndex = 0;
  function queueEdgeBuild() {
    if (edgeBuildQueued || st.disposed || st.mode === 'solid') return;
    edgeBuildQueued = true;
    const run = deadline => {
      edgeBuildQueued = false;
      if (st.disposed || st.mode === 'solid') return;
      let built = 0;
      while (edgeBuildIndex < st.parts.length && built < 4 && (!deadline || deadline.timeRemaining() > 2 || built === 0)) {
        const p = st.parts[edgeBuildIndex++]; built++;
        if (p.flat || p.edges || p.tris >= 150000 || p.spec?.shape === 'surface' || !p.mesh.geometry) continue;
        const edges = new T.LineSegments(new T.EdgesGeometry(p.mesh.geometry, 28), new T.LineBasicMaterial({ color: p.holoColor, transparent: true, opacity: p.edgeOpacity, depthWrite: false }));
        p.mesh.add(edges); p.edges = edges;
        p.edges.visible = true;
        p.edges.material.opacity = st.mode === 'wire' ? 0.95 : st.mode === 'holo' ? p.edgeOpacity : 0.12;
      }
      if (edgeBuildIndex < st.parts.length) {
        edgeBuildQueued = true;
        if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 120 }); else setTimeout(() => run(null), 0);
      }
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 120 }); else setTimeout(() => run(null), 0);
  }
  function buildScene(spec, opts = {}) {
    clear(); st.note = ''; st.scene = spec; st.source = { kind: 'scene', scene: spec };
    for (const o of spec.objects) {
      let obj;
      if (o.shape === 'label') obj = labelSprite(o.text, o.size?.[0] ?? 0.4, o.color === DEFAULT_COLOR ? '#f4f6f7' : o.color);
      else if (o.shape === 'line') obj = new T.Line(new T.BufferGeometry().setFromPoints(o.points.map(p => new T.Vector3(...p))), new T.LineBasicMaterial({ color: o.color === DEFAULT_COLOR ? HOLO : o.color, transparent: true, opacity: o.opacity }));
      else { const g = geometryFor(o); if (!g) continue; obj = new T.Mesh(g, new T.MeshStandardMaterial()); if (g.userData.scaleNote) st.note = g.userData.scaleNote; }
      obj.name = o.name;
      if (o.from && o.to && obj.isMesh) { const a = new T.Vector3(...o.from), b = new T.Vector3(...o.to), dir = b.clone().sub(a), len = dir.length() || 1e-3; obj.geometry.dispose(); obj.geometry = new T.CylinderGeometry(o.radius ?? 0.08, o.radius ?? 0.08, len, 20); obj.position.copy(a).add(b).multiplyScalar(0.5); obj.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()); }
      else { obj.position.set(...o.position); obj.rotation.set(deg(o.rotation[0]), deg(o.rotation[1]), deg(o.rotation[2])); }
      if (!obj.isSprite) obj.scale.set(...o.scale);
      root.add(obj);
      if (obj.isMesh) makePart(obj, o); else st.parts.push({ mesh: obj, spec: o, base: obj.position.clone(), name: o.name, tris: 0, flat: true });
    }
    st.explode = 0; measure(); setExplode(0); applyMode(); if (opts.keepView) { const bb = new T.Box3().setFromObject(root); if (!bb.isEmpty()) grid.position.y = bb.min.y - bb.getBoundingSphere(new T.Sphere()).radius * 0.02; } else frame(true, spec.camera); describe();
  }
  function describe() {
    const box = new T.Box3().setFromObject(root), size = box.getSize(new T.Vector3()), tris = st.parts.reduce((s, p) => s + (p.tris || 0), 0); st.totalTris = tris;
    const logical = new Set(st.parts.map((p, i) => p.spec?.explodeGroup ? 'group:' + p.spec.explodeGroup : 'part:' + i)).size;
    info.textContent = `${logical} pièce${logical > 1 ? 's' : ''} · ${Math.round(tris).toLocaleString('fr-FR')} triangles · ${[size.x, size.y, size.z].map(v => v.toFixed(2)).join(' × ')}${st.scene?.units ? ' ' + st.scene.units : ''}${st.note ? ' · ' + st.note : ''}`;
    api.setMeta?.(`${logical} pièce${logical > 1 ? 's' : ''}`);
  }
  function frame(reset, cam) {
    st.zoomAnchor = null;
    const box = new T.Box3().setFromObject(root); if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new T.Sphere()), r = Math.max(0.2, sphere.radius), c = cam?.target ? new T.Vector3(...cam.target) : sphere.center;
    grid.position.y = box.min.y - r * 0.02; grid.scale.setScalar(Math.max(0.3, r / 4));
    controls.target.copy(c); camera.near = r / 200; camera.far = r * 200; camera.updateProjectionMatrix();
    // Distance qui fait tenir la sphère englobante dans le plus petit des deux champs de vision (écrans en portrait compris).
    const vf = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect), fit = r / Math.sin(Math.min(vf, hf) / 2) * 1.08;
    if (reset || cam?.position) { const dir = cam?.position ? new T.Vector3(...cam.position).sub(c) : new T.Vector3(1, 0.62, 1.35); const d = cam?.position ? Math.max(dir.length(), fit * 0.75) : fit; /* un point de vue imposé est respecté, sauf s'il coupe le modèle */ camera.position.copy(c).add(dir.normalize().multiplyScalar(d)); }
    controls.minDistance = Math.max(r * 0.0005, 1e-5); controls.maxDistance = r * 1000; controls.update(); st.dirty = true;
  }

  /* ---------- Navigation : se déplacer, zoomer vers le curseur, cadrer une pièce, tout voir ----------
     Le zoom de la molette va vers le POINTEUR (pas vers le centre du modèle) : on peut donc atteindre n'importe quelle pièce, même après un éclatement.
     Se déplacer : croix à l'écran, flèches du clavier, Alt + molette (Maj + molette : horizontal), clic droit ou milieu + glisser, deux doigts.
     Cadrer : double-clic sur une pièce, touche F ; tout voir : double-clic dans le vide, touche Origine ; la vue se réajuste après un éclatement. */
  const motionReduced = () => document.documentElement.dataset.motion === 'reduced' || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const boxOfPart = p => new T.Box3().setFromObject(p.mesh), partsBounds = list => { const b = new T.Box3(); for (const p of list) if (p.mesh.visible) b.union(boxOfPart(p)); return b.isEmpty() ? null : b; };
  const getBounds = () => (st.bounds ||= partsBounds(st.parts));
  function keepTargetInside() { // on ne peut pas se perdre dans le vide : la cible reste dans la boîte du modèle (éclaté compris), élargie d'une marge
    const b = getBounds(); if (!b) return; const margin = b.getBoundingSphere(new T.Sphere()).radius * 0.6, d = keepInside(controls.target.toArray(), b.min.toArray(), b.max.toArray(), margin);
    if (!d[0] && !d[1] && !d[2]) return; const v = new T.Vector3(...d); controls.target.add(v); camera.position.add(v); camera.lookAt(controls.target);
  }
  function flyTo(position, target, ms = 380) {
    st.zoomAnchor = null;
    if (motionReduced() || ms <= 0) { camera.position.copy(position); controls.target.copy(target); controls.update(); updateClipPlanes(); st.dirty = true; schedule(); return; }
    st.fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: position.clone(), t1: target.clone(), start: null, ms }; schedule();
  }
  function focusBox(box, pad = 1.2, parts = null) {
    const dir = camera.position.clone().sub(controls.target); if (dir.lengthSq() < 1e-12) dir.set(1, 0.62, 1.35);
    const points = parts?.length ? parts.filter(p => p.mesh.visible).flatMap(p => { const b = boxOfPart(p); return b.isEmpty() ? [] : boxCorners({ min: b.min.toArray(), max: b.max.toArray() }); }) : null; // coins de chaque pièce : cadrage serré
    const plan = focusPlan({ min: box.min.toArray(), max: box.max.toArray() }, dir.toArray(), { fovDeg: camera.fov, aspect: camera.aspect, pad, points }); flyTo(new T.Vector3(...plan.position), new T.Vector3(...plan.target));
  }
  function fitAll() { st.bounds = null; const b = getBounds(); if (b) focusBox(b, 1.1, st.parts); navHint(); }
  function focusPart(p) { const b = p && p.mesh.visible ? boxOfPart(p) : null; if (b && !b.isEmpty()) focusBox(b, 1.7); }
  const focusSelection = () => (st.picked ? focusPart(st.picked) : fitAll());
  function panView(fx, fy) { // fractions de la demi-hauteur de la vue : fx > 0 vers la droite, fy > 0 vers le haut
    camera.updateMatrixWorld(); const [dx, dy] = panAmounts(camera.position.distanceTo(controls.target), camera.fov, fx, fy);
    const v = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(dx).addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), dy);
    st.fly = null; st.zoomAnchor = null; camera.position.add(v); controls.target.add(v); controls.update(); keepTargetInside(); updateClipPlanes(); st.dirty = true; schedule();
  }
  function zoomView(f) { st.fly = null; if (zoomOrbitToAnchor(camera.position, controls.target, controls.target.clone(), f)) { st.zoomAnchor = null; controls.update(); updateClipPlanes(); st.dirty = true; schedule(); } }
  function navHint() { if (st.explode < 0.3) return; try { if (sessionStorage.getItem('genis:navhint')) return; sessionStorage.setItem('genis:navhint', '1'); } catch {} toast('Vue éclatée : la molette zoome vers le curseur ; Alt + molette, clic droit ou la croix en bas à gauche pour vous déplacer ; double-clic sur une pièce pour la cadrer.', 'info'); }
  /* croix de navigation (tactile et pavé tactile compris) : appui = un pas, maintien = déplacement continu */
  const navBtn = (label, content, fn, extra = '') => {
    const b = h('button', { type: 'button', class: `m3d-nb ${extra}`, title: label, 'aria-label': label }, content); let wait = 0, rep = 0;
    const stop = () => { clearTimeout(wait); clearInterval(rep); };
    b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} stop(); fn(1); wait = setTimeout(() => { rep = setInterval(() => fn(0.2), 32); }, 320); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, stop);
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); fn(1); } });
    return b;
  };
  const arrow = (ic, rot) => h('span', { class: 'm3d-arrow', style: { transform: `rotate(${rot}deg)` } }, icon(ic));
  const nav = h('div', { class: 'm3d-nav', role: 'group', 'aria-label': 'Navigation dans la vue : se déplacer et zoomer' },
    navBtn('Zoom avant (+)', '+', k => zoomView(1 + 0.25 * k), 'txt'), navBtn('Monter la vue (↑)', arrow('chevron', -90), k => panView(0, 0.3 * k)), navBtn('Zoom arrière (−)', '−', k => zoomView(1 / (1 + 0.25 * k)), 'txt'),
    navBtn('Aller à gauche (←)', arrow('chevron-left', 0), k => panView(-0.3 * k, 0)), navBtn('Cadrer la pièce sélectionnée, sinon tout voir (F)', icon('target'), () => focusSelection(), 'mid'), navBtn('Aller à droite (→)', arrow('chevron', 0), k => panView(0.3 * k, 0)),
    navBtn('Tout voir (Origine)', icon('cube'), () => fitAll()), navBtn('Descendre la vue (↓)', arrow('chevron', 90), k => panView(0, -0.3 * k)), h('span', { 'aria-hidden': 'true' }));
  stage.append(nav); stage.tabIndex = 0;
  stage.addEventListener('pointerdown', () => { if (document.activeElement !== stage) stage.focus({ preventScroll: true }); });
  stage.addEventListener('wheel', e => {
    if (e.target !== renderer.domElement) return; e.preventDefault(); e.stopImmediatePropagation(); st.fly = null; // la molette est gérée ici, pas par OrbitControls
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    if (e.altKey || e.shiftKey) { const m = unit * 0.0016; if (e.altKey) panView(e.deltaX * m, -e.deltaY * m); else panView((e.deltaX || e.deltaY) * m, 0); return; } // Alt + molette : se déplacer partout (pavé tactile : deux doigts) ; Maj + molette : horizontalement
    const dy = e.deltaY * unit; if (dy) sense.zoom(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0013)), e.clientX, e.clientY); // zoom vers la SURFACE sous le pointeur (pincement du pavé tactile compris)
  }, { capture: true, passive: false });
  renderer.domElement.addEventListener('dblclick', e => { const p = hitAt(e.clientX, e.clientY); if (p) { selectPart(p); focusPart(p); } else fitAll(); });
  stage.addEventListener('keydown', e => {
    if (/^(input|textarea|select)$/i.test(e.target.tagName) || e.ctrlKey || e.metaKey) return; const k = e.key, step = e.shiftKey ? 0.9 : 0.3, ar = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k];
    if (ar && (!editor?.on || e.altKey)) { e.preventDefault(); panView(ar[0] * step, ar[1] * step); } // en édition, les flèches seules déplacent la pièce : Alt + flèches déplacent la vue
    else if (k === '+' || k === '=') { e.preventDefault(); zoomView(1.25); } else if (k === '-' || k === '_') { e.preventDefault(); zoomView(0.8); }
    else if (k === 'f' || k === 'F') { e.preventDefault(); focusSelection(); } else if (k === 'Home' || k === '0') { e.preventDefault(); fitAll(); }
  });
  controls.addEventListener('start', () => { st.fly = null; });
  function applyMode() {
    for (const p of st.parts) {
      if (p.flat) continue; const m = p.mesh;
      m.material = st.mode === 'holo' ? p.holo : p.solid; m.visible = true;
      if (st.mode === 'wire') { m.material = p.holo; p.holo.uniforms.uOpacity.value = 0.12; p.holo.depthWrite = false; } else { p.holo.uniforms.uOpacity.value = Math.min(1, (p.spec.opacity ?? 1) * 1.1); const hologram = isHolo() || p.spec?.holoMode === 'hologram'; p.holo.depthWrite = !hologram && p.holo.uniforms.uOpacity.value >= 0.99; }
      if (p.edges) { p.edges.visible = st.mode !== 'solid' || st.parts.length < 60; p.edges.material.opacity = st.mode === 'wire' ? 0.95 : st.mode === 'holo' ? (Number.isFinite(p.spec?.holoEdgeOpacity) ? clamp(p.spec.holoEdgeOpacity, 0, 1) : 0.45) : 0.12; }
    }
    if (st.mode !== 'solid') queueEdgeBuild();
    modeSel.value = st.mode; st.dirty = true;
  }
  /* Changement de thème en direct : matériau hologramme (additif) ou métal, couleur par défaut, grille, libellé du mode. */
  function applyTheme() {
    const j = isHolo(), hasForcedHologram = st.parts.some(p => p.spec?.holoMode === 'hologram'); modeSel.options[0].textContent = (j || hasForcedHologram) ? 'Holographique' : 'Ferrofluide';
    grid.material.color.set(j ? gridHolo() : '#ffffff'); grid.material.opacity = j ? 0.3 : 0.22;
    for (const p of st.parts) {
      const hologram = j || p.spec?.holoMode === 'hologram'; p.holo.uniforms.uJ.value = hologram ? 1 : 0; p.holo.blending = hologram ? T.AdditiveBlending : T.NormalBlending; p.holo.depthWrite = !hologram && p.holo.uniforms.uOpacity.value >= 0.99; p.holo.needsUpdate = true;
      if (!p.spec?.holoColor && (!p.spec.color || p.spec.color === DEFAULT_COLOR)) { if (!p.mesh.geometry.attributes.color) p.holo.uniforms.uColor.value.set(holoDefault()); p.edges?.material.color.set(holoDefault()); }
    }
    applyMode();
  }
  const offTheme = bus.on('theme', () => applyTheme());
  const setMode = m => { if (['holo', 'solid', 'wire'].includes(m)) { st.mode = m; applyMode(); api.persist?.(); } };
  /* Éclatement guidé par l'assemblage : les GLB peuvent définir un axe et une course par pièce.
     Les scènes sans métadonnées conservent le comportement radial historique. */
  function measure() {
    root.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(root);
    st.center = box.getCenter(new T.Vector3());
    st.radius = box.getBoundingSphere(new T.Sphere()).radius || 1; st.bounds = null;
    const groups = new Map();
    for (const p of st.parts) {
      const partBox = new T.Box3().setFromObject(p.mesh);
      p.center0 = partBox.getCenter(new T.Vector3());
      const key = p.spec?.explodeGroup;
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, new T.Box3());
      groups.get(key).union(partBox);
    }
    for (const p of st.parts) {
      const group = p.spec?.explodeGroup;
      p.groupCenter0 = group && groups.has(group) ? groups.get(group).getCenter(new T.Vector3()) : null;
    }
  }
  function setExplode(k) {
    st.explode = clamp(k, 0, 1); explode.value = String(st.explode); const opened = st.explode > 0.001; explodeBtn.setAttribute('aria-pressed', String(opened)); explodeLabel.textContent = opened ? 'Rassembler' : 'Éclater'; const action = opened ? 'Rassembler le modèle' : 'Afficher la vue éclatée'; explodeBtn.title = action; explodeBtn.setAttribute('aria-label', action); if (!st.center) measure();
    for (const p of st.parts) {
      if (p.spec?.orbit || !p.center0) continue;
      if (p.spec?.explodeStatic) { p.mesh.position.copy(p.base); continue; }
      const inv = p.mesh.parent.matrixWorld.clone().invert();
      const center = p.groupCenter0 || p.center0;
      const guided = Array.isArray(p.spec?.explodeVector) && p.spec.explodeVector.length === 3;
      const dir = guided ? new T.Vector3(...p.spec.explodeVector).transformDirection(root.matrixWorld) : center.clone().sub(st.center);
      if (dir.length() < 1e-6) {
        if (guided || p.spec?.explodeGroup) { p.mesh.position.copy(p.base); continue; }
        dir.set(0, 0, 1);
      }
      const amount = st.explode * st.radius * (Number.isFinite(p.spec?.explodeDistance) ? clamp(p.spec.explodeDistance, 0.05, 0.8) : 0.9 * (0.4 + Math.min(1.6, center.distanceTo(st.center) / st.radius)));
      const local = dir.normalize().multiplyScalar(amount).applyMatrix4(inv).sub(new T.Vector3().applyMatrix4(inv));
      p.mesh.position.copy(p.base).add(local);
    }
    st.bounds = null; st.dirty = true; schedule();
  }
  function setAuto(on) { st.auto = !!on; controls.autoRotate = st.auto; autoBtn.setAttribute('aria-pressed', String(st.auto)); st.dirty = true; api.persist?.(); }
  function capture() {
    renderer.render(scene, camera);
    renderer.domElement.toBlob(b => { if (!b) return toast('Capture impossible.', 'warn'); const url = URL.createObjectURL(b), a = Object.assign(document.createElement('a'), { href: url, download: `genis-modele-${Date.now()}.png` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }, 'image/png');
  }
  function selectPart(p) {
    for (const q of st.parts) { if (q.holo) q.holo.uniforms.uHi.value = 0; if (q.solid?.emissive && !q.spec?.emissive) q.solid.emissive.setHex(0); }
    st.picked = p || null;
    if (p) { if (p.holo) p.holo.uniforms.uHi.value = 1; if (p.solid?.emissive && !p.spec?.emissive) p.solid.emissive.setHex(0x0d4a46); pick.hidden = false; pick.textContent = `Sélection : ${p.name}`; } else pick.hidden = true;
    st.dirty = true; editor?.refresh(); schedule();
  }
  function hitAt(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect(); if (!r.width) return null;
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(st.parts.filter(p => !p.flat && p.mesh.visible).map(p => p.mesh), false)[0]?.object?.userData.part || null; // une pièce masquée (supprimée d'un fichier) ne se sélectionne plus
  }
  function pickAt(clientX, clientY) { selectPart(hitAt(clientX, clientY)); }
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('click', e => { if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 || !e.isTrusted) pickAt(e.clientX, e.clientY); down = null; });

  /* ---------- Édition : historique, opérations validées, export, analyse ---------- */
  const hist = new History(), sceneMode = () => st.source?.kind === 'scene', slug = s => String(s || 'modele').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'modele';
  const snapshot = () => (sceneMode() ? JSON.stringify(st.scene) : JSON.stringify(st.parts.map(p => [p.mesh.position.toArray(), [p.mesh.rotation.x, p.mesh.rotation.y, p.mesh.rotation.z], p.mesh.scale.toArray(), p.mesh.visible, p.name])));
  const targetOf = p => (sceneMode() ? `#${st.scene.objects.indexOf(p.spec) + 1}` : `#${st.parts.indexOf(p) + 1}`);
  const visibleParts = () => (sceneMode() ? st.parts : st.parts.filter(p => p.mesh.visible));
  function afterChange() { measure(); describe(); st.dirty = true; schedule(); api.persist?.(); editor?.refresh(); }
  function rebuild(scene, selectIdx) { buildScene(scene, { keepView: true }); const o = selectIdx >= 0 ? scene.objects[selectIdx] : null; selectPart(o ? st.parts.find(p => p.spec === o) || null : null); }
  /** Applique des opérations (déplacer, pivoter, redimensionner, colorer, renommer, dupliquer, supprimer, ajouter…) à la sélection ou aux pièces nommées. */
  function edit(edits, { noHistory = false } = {}) {
    if (!Array.isArray(edits) || !edits.length) return { changed: false, done: [], errors: [] };
    if (!sceneMode()) return editFile(edits, noHistory);
    const before = snapshot(), idx = st.picked ? st.scene.objects.indexOf(st.picked.spec) : -1, r = applyEdits(st.scene, edits, { selected: idx >= 0 ? `#${idx + 1}` : '' });
    if (r.changed) { if (!noHistory) hist.push(before); rebuild(r.scene, edits.some(e => e.op === 'delete') ? -1 : idx); afterChange(); }
    return r;
  }
  /** Modèles importés (GLB, OBJ, STL) : déplacer, pivoter, redimensionner, colorer, renommer et masquer (« supprimer », réversible) les pièces. */
  function editFile(edits, noHistory) {
    const before = snapshot(), done = [], errors = [], list = st.parts.map(p => ({ name: p.name })), cur = st.picked ? `#${st.parts.indexOf(st.picked) + 1}` : '', n3 = v => [0, 1, 2].map(k => (v?.[k] == null || v[k] === '' ? null : Number(v[k]))), rad = d => d * Math.PI / 180;
    for (const e of edits) {
      const op = String(e?.op || '').toLowerCase(), idx = findTargets(list, e?.target ?? cur); if (!idx.length) { errors.push(`Aucune pièce ne correspond à « ${String(e?.target ?? '').slice(0, 30)} ».`); continue; }
      if (!['move', 'rotate', 'scale', 'delete', 'rename', 'color'].includes(op)) { errors.push(`« ${op} » n’est pas disponible sur un fichier importé (déplacer, pivoter, redimensionner, colorer, renommer, supprimer le sont).`); continue; }
      if (op === 'rename' && idx.length > 1) { errors.push('Renommer : une seule pièce à la fois.'); continue; }
      for (const i of idx) {
        const p = st.parts[i], m = p.mesh;
        if (op === 'move') { if (e.by) m.position.add(new T.Vector3(...n3(e.by).map(v => v || 0))); else n3(e.to).forEach((v, k) => { if (v != null && Number.isFinite(v)) m.position.setComponent(k, v); }); p.base.copy(m.position); }
        else if (op === 'rotate') { n3(e.by ?? e.to).forEach((d, k) => { if (d == null || !Number.isFinite(d)) return; const key = 'xyz'[k]; m.rotation[key] = e.by ? m.rotation[key] + rad(d) : rad(d); }); }
        else if (op === 'scale') { const f = e.factor != null ? (Array.isArray(e.factor) ? n3(e.factor) : [Number(e.factor), Number(e.factor), Number(e.factor)]) : null; if (f) f.forEach((v, k) => { if (v != null && v > 0.001 && v < 1000) m.scale.setComponent(k, m.scale.getComponent(k) * v); }); else n3(e.to).forEach((v, k) => { if (v != null && v > 0.001 && v < 1000) m.scale.setComponent(k, v); }); }
        else if (op === 'delete') m.visible = false;
        else if (op === 'rename') p.name = String(e.to ?? e.name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60) || p.name;
        else if (op === 'color') { const col = parseColor(e.color); if (!col) { errors.push(`Couleur « ${String(e.color).slice(0, 20)} » non reconnue.`); break; } p.solid?.color?.set?.(col); p.holo?.uniforms.uColor.value.set(col); p.edges?.material.color.set(col); }
      }
      done.push(`${idx.length === 1 ? `« ${st.parts[idx[0]].name} »` : `${idx.length} pièces`} : ${op}`);
    }
    const changed = done.length > 0; if (changed) { if (!noHistory) hist.push(before); if (edits.some(e => e.op === 'delete')) selectPart(null); afterChange(); }
    return { changed, done, errors, scene: null };
  }
  function restore(v) {
    if (sceneMode()) { const i = st.picked ? st.scene.objects.indexOf(st.picked.spec) : -1; rebuild(v, Math.min(i, v.objects.length - 1)); }
    else v.forEach(([pos, rot, scl, vis, nm], i) => { const p = st.parts[i]; if (!p) return; p.mesh.position.fromArray(pos); p.base.copy(p.mesh.position); p.mesh.rotation.set(rot[0], rot[1], rot[2]); p.mesh.scale.fromArray(scl); p.mesh.visible = vis; p.name = nm; });
    afterChange();
  }
  const undo = () => { const v = hist.undo(snapshot()); if (!v) { toast('Rien à annuler.', 'info'); return false; } restore(v); return true; };
  const redo = () => { const v = hist.redo(snapshot()); if (!v) { toast('Rien à rétablir.', 'info'); return false; } restore(v); return true; };
  function values(p) {
    const s = p.spec || {}, deg = r => r * 180 / Math.PI;
    if (sceneMode()) return { pos: isBond(s) ? s.from.map((v, k) => (v + s.to[k]) / 2) : p.mesh.position.toArray(), rot: s.rotation || [0, 0, 0], scl: s.scale || [1, 1, 1], color: s.color || '#dfe7ea', opacity: s.opacity ?? 1, editableLook: true };
    const col = p.solid?.color; return { pos: p.mesh.position.toArray(), rot: [deg(p.mesh.rotation.x), deg(p.mesh.rotation.y), deg(p.mesh.rotation.z)], scl: p.mesh.scale.toArray(), color: col ? '#' + col.getHexString() : '#dfe7ea', opacity: 1, editableLook: true };
  }
  const lockReason = p => (!sceneMode() ? null : isOrbiting(p.spec) ? { transform: true, text: 'Cette pièce est en orbite : son mouvement est automatique, on ne la déplace pas à la main.' } : isBond(p.spec) ? { transform: false, text: 'Liaison entre deux points : déplacement, couleur et suppression seulement.' } : null);
  /* Export : triangles en coordonnées monde, tels qu'affichés (pièces visibles) */
  function exportAs(fmt) {
    if (fmt === 'json') { if (!sceneMode()) return toast('L’export JSON ne concerne que les modèles construits dans G.E.N.I.S. (utilisez STL ou OBJ pour un fichier importé).', 'warn'); download(`genis-${slug(st.scene.title)}.json`, JSON.stringify(st.scene, null, 2), 'application/json'); return toast('Scène exportée (JSON).', 'info'); }
    root.updateMatrixWorld(true); const tris = [], v = new T.Vector3(); let count = 0;
    for (const p of st.parts) { if (p.flat || !p.mesh.visible || !p.mesh.isMesh) continue; const g = p.mesh.geometry, pos = g.attributes.position, idx = g.index; if (!pos) continue; const n = idx ? idx.count : pos.count, at = i => { v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(p.mesh.matrixWorld); return [v.x, v.y, v.z]; }; const verts = []; for (let i = 0; i + 2 < n; i += 3) verts.push([at(i), at(i + 1), at(i + 2)]); tris.push({ name: p.name, verts }); count += verts.length; if (count > 1500000) return toast('Modèle trop lourd pour l’export (1,5 million de triangles maximum).', 'warn'); }
    if (!count) return toast('Aucune surface à exporter (lignes et textes ne s’exportent pas).', 'warn');
    const base = `genis-${slug(st.scene?.title)}`;
    if (fmt === 'obj') { const out = [`# G.E.N.I.S — ${String(st.scene?.title || '').replace(/[\r\n]/g, ' ')}`]; let off = 1; for (const { name, verts } of tris) { out.push(`o ${name.replace(/\s+/g, '_')}`); for (const t of verts) for (const q of t) out.push(`v ${q.map(x => +x.toFixed(5)).join(' ')}`); for (let i = 0; i < verts.length; i++) out.push(`f ${off + i * 3} ${off + i * 3 + 1} ${off + i * 3 + 2}`); off += verts.length * 3; } download(`${base}.obj`, out.join('\n'), 'model/obj'); }
    else { const buf = new ArrayBuffer(84 + 50 * count), dv = new DataView(buf); new TextEncoder().encodeInto('G.E.N.I.S binary STL', new Uint8Array(buf, 0, 80)); dv.setUint32(80, count, true); let o = 84; const a = new T.Vector3(), b = new T.Vector3(), nrm = new T.Vector3(), o0 = new T.Vector3(); for (const { verts } of tris) for (const t of verts) { o0.set(...t[0]); a.set(...t[1]).sub(o0); b.set(...t[2]).sub(o0); nrm.crossVectors(a, b).normalize(); for (const q of [[nrm.x, nrm.y, nrm.z], ...t]) for (const x of q) { dv.setFloat32(o, Number.isFinite(x) ? x : 0, true); o += 4; } dv.setUint16(o, 0, true); o += 2; } download(`${base}.stl`, buf, 'model/stl'); }
    toast(`Modèle exporté (${fmt.toUpperCase()}, ${count.toLocaleString('fr-FR')} triangles, unités du modèle).`, 'info');
  }
  /* Analyse : mesures réelles des pièces (boîtes englobantes) → constats chiffrés */
  function inspectParts() { root.updateMatrixWorld(true); return st.parts.filter(p => !p.flat && p.mesh.visible).map(p => { const b = new T.Box3().setFromObject(p.mesh); return { name: p.name, shape: p.spec?.shape, min: b.min.toArray().map(x => +x.toFixed(4)), max: b.max.toArray().map(x => +x.toFixed(4)), tris: p.tris }; }); }
  function analyze({ report = true } = {}) {
    const parts = inspectParts(), res = analyzeParts(parts, { units: st.scene?.units });
    if (report) { const r = addFindings(res.findings.map(f => ({ ...f, source: f.part ? { type: 'model', part: f.part } : { type: 'model' } }))); openWindow({ kind: 'report' }).catch(() => {}); toast(r.added.length ? `${r.added.length} constat${r.added.length > 1 ? 's' : ''} ajouté${r.added.length > 1 ? 's' : ''} au rapport.` : 'Aucun nouveau constat : le rapport est à jour.', 'info'); }
    return { ...res, parts };
  }
  editor = createEditor({
    h, icon, toast, T, st, stage, renderer, camera, controls, ray, ndc, hist, edit, undo, redo, exportAs, analyze, snapshot, targetOf, values, lockReason,
    parts: visibleParts, picked: () => st.picked, select: selectPart, selectByIndex: i => selectPart(st.parts.find(q => q.spec === st.scene?.objects?.[i]) || null),
    hit: hitAt, size: () => st.radius || 1, target: () => controls.target.toArray(), canUndo: () => hist.canUndo, canRedo: () => hist.canRedo,
    markDirty: () => { st.dirty = true; schedule(); }, prepare: () => { if (st.explode > 0) setExplode(0); if (st.auto) setAuto(false); },
    live: (p, v) => { p.mesh.position.copy(v); p.base.copy(v); st.dirty = true; schedule(); editor.refresh(); },
    commitMove: (p, arr, before) => { const r = edit([{ op: 'move', target: targetOf(p), to: arr }], { noHistory: true }); if (r.changed) hist.push(before); editor.refresh(); }
  });

  /* ---------- Fichiers locaux ---------- */
  async function loadFile(file, displayTitle = file?.name, presetId = null) {
    if (!file) return false;
    if (file.size > MAX_FILE) { toast(`Fichier trop volumineux (max ${MAX_FILE / 1048576} Mo).`, 'warn'); return false; }
    const ext = (file.name.split('.').pop() || '').toLowerCase(), title = String(displayTitle || file.name).slice(0, 80); info.textContent = `Lecture de « ${title} »…`;
    try {
      let obj;
      if (ext === 'stl') { const g = new T.STLLoader().parse(await file.arrayBuffer()); g.computeVertexNormals(); obj = new T.Mesh(g, new T.MeshStandardMaterial({ color: DEFAULT_COLOR })); }
      else if (ext === 'obj') obj = new T.OBJLoader().parse(await file.text());
      else if (ext === 'glb' || ext === 'gltf') {
        const buf = await file.arrayBuffer(), json = ext === 'glb' ? glbJson(buf) : JSON.parse(new TextDecoder().decode(buf));
        if (!json) throw new Error('Fichier GLB invalide.'); const ext2 = gltfExternalUris(json);
        if (ext2.length) throw new Error('Ce glTF dépend de fichiers externes : utilisez un .glb autonome (aucune ressource n’est téléchargée pour vous protéger).');
        obj = (await new Promise((res, rej) => new T.GLTFLoader().parse(buf, '', res, rej))).scene;
      } else throw new Error('Formats acceptés : GLB, glTF autonome, OBJ, STL.');
      let tris = 0; obj.traverse(m => { if (m.isMesh) tris += m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3; });
      if (tris > MAX_TRIS) { disposeObj(obj); throw new Error(`Modèle trop lourd (${Math.round(tris).toLocaleString('fr-FR')} triangles, maximum ${MAX_TRIS.toLocaleString('fr-FR')}).`); }
      clear(); st.scene = { title, objects: [], units: '' }; st.source = { kind: 'file', name: file.name }; st.note = '';
      const box = new T.Box3().setFromObject(obj), size = box.getSize(new T.Vector3()).length() || 1, k = 6 / size; obj.scale.multiplyScalar(k); obj.position.sub(box.getCenter(new T.Vector3()).multiplyScalar(k));
      root.add(obj); obj.updateMatrixWorld(true);
      const meshes = []; obj.traverse(m => { if (m.isMesh) meshes.push(m); });
      const presetVisual = ({
        brainHologram: { holoMode: 'hologram', holoColor: '#5fd8ff', holoOpacity: 0.88, holoEdgeOpacity: 0.22, explodeGroup: 'Cerveau', explodeStatic: true },
        heartHologram: { holoMode: 'hologram', holoColor: '#5fd8ff', holoOpacity: 0.88, holoEdgeOpacity: 0.22, explodeDistance: 0.22 },
        dna: { holoMode: 'hologram', holoColor: '#5fd8ff', holoOpacity: 0.88, holoEdgeOpacity: 0.22, explodeGroup: 'ADN', explodeStatic: true },
        ironManMark85: { holoMode: 'hologram', holoColor: '#5fd8ff', holoOpacity: 0.82, holoEdgeOpacity: 0.14 },
        arcReactor: { holoMode: 'hologram', holoColor: '#5fd8ff', holoOpacity: 0.8, holoEdgeOpacity: 0.12 },
        edithHologram: { holoMode: 'hologram', holoColor: '#5fd8ff', holoOpacity: 0.84, holoEdgeOpacity: 0.12 }
      })[presetId] || null;
      for (const m of meshes.slice(0, 600)) {
        const nodeName = `${m.name || ''} ${m.parent?.name || ''}`;
        const heartGroup = nodeName.includes('Heart_1') ? 'Heart_1' : nodeName.includes('Heart_2') ? 'Heart_2' : 'Heart';
        const visual = presetId === 'heartHologram' ? { ...presetVisual, explodeGroup: heartGroup } : (presetVisual || {});
        makePart(m, {
          name: m.name || m.parent?.name || `pièce ${st.parts.length + 1}`,
          fromFile: true,
          color: null,
          opacity: Number.isFinite(m.userData?.holoOpacity) ? m.userData.holoOpacity : (visual.holoOpacity ?? 1),
          holoColor: m.userData?.holoColor ?? visual.holoColor,
          holoMode: m.userData?.holoMode ?? visual.holoMode,
          holoEdgeOpacity: m.userData?.holoEdgeOpacity ?? visual.holoEdgeOpacity,
          explodeVector: m.userData?.explodeVector,
          explodeDistance: m.userData?.explodeDistance ?? visual.explodeDistance,
          explodeGroup: m.userData?.explodeGroup ?? visual.explodeGroup,
          explodeStatic: m.userData?.explodeStatic ?? visual.explodeStatic
        });
      }
      for (const p of st.parts) p.base = p.mesh.position.clone();
      hist.clear(); st.explode = 0; measure(); setExplode(0); applyTheme(); frame(true); describe(); api.setTitle?.(title); toast(`« ${title} » chargé localement.`, 'info'); return true;
    } catch (e) { info.textContent = e.message || 'Fichier illisible.'; toast(e.message || 'Fichier 3D illisible.', 'error'); return false; }
  }
  async function loadPresetAsset(id) {
    const path = presetFile(id); if (!path) return false;
    const label = presetList().find(p => p.id === id)?.label || path.split('/').pop().replace(/\.glb(?:\.gz)?$/i, '');
    try {
      const url = new URL(path.split('/').map(encodeURIComponent).join('/'), import.meta.url);
      const response = await fetch(url, { credentials: 'same-origin' });
      if (!response.ok) throw new Error(`Modèle « ${label} » introuvable dans les ressources 3D du dépôt (${response.status}).`);
      let blob = await response.blob();
      if (/\.gz$/i.test(path)) {
        if (typeof DecompressionStream !== 'function') throw new Error('Ce navigateur ne prend pas en charge le décompactage du modèle 3D.');
        blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
      }
      if (blob.size > MAX_FILE) throw new Error(`Le modèle « ${label} » dépasse la taille maximale autorisée.`);
      return await loadFile(new File([blob], `${label}.glb`, { type: 'model/gltf-binary' }), label, id);
    } catch (e) { info.textContent = e.message || 'Chargement du modèle impossible.'; toast(e.message || 'Chargement du modèle impossible.', 'error'); return false; }
  }
  fileIn.addEventListener('change', () => { const f = fileIn.files?.[0]; fileIn.value = ''; loadFile(f); });
  stage.addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('drop'); });
  stage.addEventListener('dragleave', () => stage.classList.remove('drop'));
  stage.addEventListener('drop', e => { e.preventDefault(); stage.classList.remove('drop'); loadFile(e.dataTransfer?.files?.[0]); });

  /* ---------- Boucle de rendu à la demande ---------- */
  const animated = () => st.parts.some(p => p.spec?.spin || p.spec?.orbit) || st.mode === 'holo';
  function tick(now) {
    st.raf = 0; if (st.disposed || st.paused) return;
    const dt = Math.min(0.05, (now - (st.last || now)) / 1000); st.last = now; st.t += dt;
    for (const p of st.parts) {
      const s = p.spec; if (!s) continue;
      if (s.spin) { p.mesh.rotation.x += deg(s.spin[0]) * dt; p.mesh.rotation.y += deg(s.spin[1]) * dt; p.mesh.rotation.z += deg(s.spin[2]) * dt; }
      if (s.orbit) { const a = deg(s.orbit.phase + s.orbit.speed * st.t), tl = deg(s.orbit.tilt); p.base.set(s.orbit.radius * Math.cos(a), s.orbit.radius * Math.sin(a) * Math.sin(tl), s.orbit.radius * Math.sin(a) * Math.cos(tl)); p.mesh.position.copy(p.base); }
      if (p.holo) p.holo.uniforms.uTime.value = st.t;
    }
    if (st.fly) { const f = st.fly; f.start ??= now; const k = Math.min(1, (now - f.start) / f.ms), e = easeInOut(k); camera.position.lerpVectors(f.p0, f.p1, e); controls.target.lerpVectors(f.t0, f.t1, e); if (k >= 1) st.fly = null; st.dirty = true; }
    const moving = controls.update();
    if (st.fly) updateClipPlanes();
    if (st.dirty || moving || controls.autoRotate || animated()) { renderer.render(scene, camera); st.dirty = false; }
    if (controls.autoRotate || animated() || moving || st.fly) schedule();
  }
  const schedule = () => { if (!st.raf && !st.disposed && !st.paused) st.raf = requestAnimationFrame(tick); };
  controls.addEventListener('change', schedule); controls.addEventListener('start', schedule);
  const ro = globalThis.ResizeObserver ? new ResizeObserver(() => resize()) : null; ro?.observe(stage);
  function resize() { const w = stage.clientWidth || 400, hh = stage.clientHeight || 300; renderer.setSize(w, hh, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'; camera.aspect = w / hh; camera.updateProjectionMatrix(); st.dirty = true; schedule(); }
  const onVis = () => { if (document.hidden) { st.paused = true; cancelAnimationFrame(st.raf); st.raf = 0; } else { st.paused = false; st.last = 0; schedule(); } };
  document.addEventListener('visibilitychange', onVis);

  /* ---------- Contenu initial ---------- */
  resize();
  if (presetFile(props.preset)) { if (!await loadPresetAsset(props.preset)) buildScene(presetScene('icosahedron')); }
  else { const initial = props.scene ? validateScene(props.scene) : { scene: presetScene(props.preset || 'icosahedron'), warnings: [] }; buildScene(initial.scene); if (initial.warnings?.length) toast(initial.warnings.slice(0, 2).join(' '), 'warn'); }
  /* Contrôle par gestes : rotation par glisser, déplacement par glisser avec le petit doigt levé, zoom par pincement à deux mains. */
  const sense = {
    drag(dx, dy) { const off = camera.position.clone().sub(controls.target), sp = new T.Spherical().setFromVector3(off); sp.theta -= dx * 0.008; sp.phi = clamp(sp.phi - dy * 0.008, 0.05, Math.PI - 0.05); off.setFromSpherical(sp); camera.position.copy(controls.target).add(off); controls.update(); st.dirty = true; schedule(); },
    zoom(f, x, y) {
      if (!Number.isFinite(f) || f <= 0) return;
      const anchor = controls.target.clone(), rect = renderer.domElement.getBoundingClientRect();
      if (Number.isFinite(x) && Number.isFinite(y) && rect.width > 0 && rect.height > 0) {
        ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const hit = (st.totalTris || 0) > 400000 ? null : ray.intersectObject(root, true).find(({ object }) => { // très gros modèle : pas de lancer de rayon à chaque cran de molette
          for (let node = object; node && node !== root; node = node.parent) if (!node.visible) return false;
          return true;
        });
        if (hit) anchor.copy(hit.point);
        else {
          const plane = new T.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new T.Vector3()), controls.target);
          ray.ray.intersectPlane(plane, anchor);
        }
      }
      if (!zoomOrbitToAnchor(camera.position, controls.target, anchor, f)) return;
      st.zoomAnchor = anchor.clone();
      updateClipPlanes(); controls.update(); updateClipPlanes();
      st.dirty = true; schedule();
    },
    /** Pincement + petit doigt levé : déplacement vertical et horizontal de la vue, la scène suit la main (le modèle éclaté reste atteignable à fort zoom). */
    pan(dx, dy) { const h = renderer.domElement.clientHeight || 1; if (Number.isFinite(dx) && Number.isFinite(dy)) panView(-dx / (h / 2), dy / (h / 2)); },
    click(x, y) { pickAt(x, y); },
    explodeToggle() { if (st.parts.length < 2) return false; setExplode(st.explode > 0.001 ? 0 : 1); return true; },
    /** Ajustement continu SENSE : delta signé en secondes (droite +, gauche -), sans bascule ni remise à zéro. */
    explodeAdjust(delta) {
      if (st.parts.length < 2 || !Number.isFinite(delta)) return false;
      const next = clamp(st.explode + clamp(delta, -0.06, 0.06) * 0.7, 0, 1);
      if (Math.abs(next - st.explode) < 1e-6) return false;
      setExplode(next); return true;
    }
  };
  return {
    sense,
    resize,
    loadFile,
    pause() { st.paused = true; cancelAnimationFrame(st.raf); st.raf = 0; },
    resume() { st.paused = false; st.last = 0; resize(); },
    destroy() { st.disposed = true; editor?.dispose(); offTheme(); cancelAnimationFrame(st.raf); ro?.disconnect(); document.removeEventListener('visibilitychange', onVis); controls.dispose(); clear(); grid.geometry.dispose(); grid.material.dispose(); renderer.dispose(); try { renderer.forceContextLoss(); } catch {} },
    serialize() { return st.source?.kind === 'scene' ? { scene: st.scene, mode: st.mode, autoRotate: st.auto } : null; },
    /** Modification pilotée par la voix ou l'IA : mode, éclatement, rotation, couleurs, ajout/retrait d'objets, sélection. Retourne un résumé. */
    update(u = {}) {
      const done = [], legacy = !!(u.add?.length || u.remove || u.color);
      if (u.scene || u.preset) { if (u.scene) { const v = validateScene(u.scene); buildScene(v.scene); hist.clear(); api.setTitle?.(v.scene.title); done.push('modèle remplacé'); } else if (presetFile(u.preset)) { hist.clear(); loadPresetAsset(u.preset); done.push('modèle chargé'); } else { const v = { scene: presetScene(u.preset), warnings: [] }; buildScene(v.scene); hist.clear(); api.setTitle?.(v.scene.title); done.push('modèle remplacé'); } }
      else if (legacy) hist.push(snapshot()); // ajouts, retraits et couleurs par nom restent annulables
      for (const [key, fn, word] of [['undo', undo, 'annulé'], ['redo', redo, 'rétabli']]) if (u[key]) { const n = Math.min(20, Math.max(1, Math.round(+u[key] || 1))); let k = 0; for (; k < n && fn(); k++); if (k) done.push(`${k} modification${k > 1 ? 's' : ''} ${word}${k > 1 ? 'es' : 'e'}`); else done.push(`rien à ${key === 'undo' ? 'annuler' : 'rétablir'}`); }
      if (Array.isArray(u.edits) && u.edits.length) { const r = edit(u.edits.slice(0, 40)); if (!r.done.length && r.errors.length) throw new Error(r.errors.slice(0, 2).join(' ')); done.push(...r.done, ...r.errors.slice(0, 2).map(e => `attention : ${e}`)); }
      if (u.add?.length && st.source?.kind === 'scene') { const v = validateScene({ ...st.scene, objects: [...st.scene.objects, ...u.add] }); buildScene(v.scene); done.push(`${u.add.length} objet(s) ajouté(s)`); }
      if (u.remove && st.source?.kind === 'scene') { const n = String(u.remove).toLowerCase(), keep = st.scene.objects.filter(o => !o.name.toLowerCase().includes(n)); if (keep.length && keep.length < st.scene.objects.length) { buildScene({ ...st.scene, objects: keep }); done.push('objet(s) retiré(s)'); } }
      if (u.color) { const target = String(u.target || '').toLowerCase(), list = st.parts.filter(p => !target || p.name.toLowerCase().includes(target)); for (const p of list) { p.solid?.color?.set?.(u.color); p.holo?.uniforms.uColor.value.set(u.color); p.edges?.material.color.set(u.color); if (p.spec && !p.spec.fromFile) p.spec.color = u.color; } if (list.length) done.push(`couleur appliquée à ${list.length} pièce(s)`); }
      if (u.mode) { setMode(u.mode); done.push(`mode ${u.mode === 'holo' ? 'ferrofluide' : u.mode === 'solid' ? 'solide' : 'filaire'}`); }
      if (u.focus) { const idx = findTargets(st.parts.map(p => ({ name: p.name })), u.focus), b = partsBounds(idx.map(i => st.parts[i])); if (b) { focusBox(b, idx.length > 1 ? 1.2 : 1.7, idx.map(i => st.parts[i])); if (idx.length === 1) selectPart(st.parts[idx[0]]); done.push(idx.length === 1 ? `« ${st.parts[idx[0]].name} » cadrée` : `${idx.length} pièces cadrées`); } else done.push('aucune pièce de ce nom'); }
      if (u.fit_view) { fitAll(); done.push('vue d’ensemble'); }
      if (u.explode != null) { setExplode(+u.explode); fitAll(); done.push(u.explode > 0 ? 'vue éclatée' : 'pièces rassemblées'); }
      if (u.auto_rotate != null) { setAuto(!!u.auto_rotate); done.push(u.auto_rotate ? 'rotation activée' : 'rotation arrêtée'); }
      if (u.zoom) { sense.zoom(clamp(+u.zoom, 0.2, 5)); done.push('zoom'); }
      if (u.reset_view) { frame(true); done.push('vue recentrée'); }
      if (u.select) { const p = st.parts.find(q => q.name.toLowerCase().includes(String(u.select).toLowerCase())); selectPart(p); done.push(p ? `« ${p.name} » sélectionné` : 'aucune pièce de ce nom'); }
      describe(); st.dirty = true; schedule(); api.persist?.(); return done;
    },
    screenOf: name => { const p = st.parts.find(q => q.name === name); if (!p) return null; const c = new T.Box3().setFromObject(p.mesh).getCenter(new T.Vector3()).project(camera), r = renderer.domElement.getBoundingClientRect(); return { x: r.left + (c.x + 1) / 2 * r.width, y: r.top + (1 - c.y) / 2 * r.height }; }, // position à l'écran d'une pièce (tests, SENSE)
    edit, undo, redo, analyze, inspect: () => analyze({ report: false }), edition: () => editor?.on || false,
    view: () => ({ target: controls.target.toArray(), position: camera.position.toArray(), distance: camera.position.distanceTo(controls.target), flying: !!st.fly, bounds: getBounds() ? { min: getBounds().min.toArray(), max: getBounds().max.toArray() } : null }),
    pan: panView, zoomBy: zoomView, fit: fitAll, focus: name => { const i = findTargets(st.parts.map(p => ({ name: p.name })), name)[0]; if (i != null) focusPart(st.parts[i]); return i != null; },
    info: () => ({ parts: st.parts.length, names: st.parts.slice(0, 40).map(p => p.name), mode: st.mode, explode: st.explode, autoRotate: st.auto, title: st.scene?.title, source: st.source?.kind })
  };
}
export { presetList };
