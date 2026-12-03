/* G.E.N.I.S — Atelier 3D : visionneuse 3D, rendu « ferrofluide » par défaut (même matière que l'onde) (three.js auto-hébergé, chargé à la demande).
   Rend une scène validée par model-spec.js (préréglages, scènes construites par l'IA, surfaces z = f(x, y)) ou un fichier local GLB / glTF / OBJ / STL.
   Interactions : orbite / zoom / panoramique (souris, tactile, gestes SENSE), éclatement des pièces, rotation automatique, modes ferrofluide / solide / filaire (clé interne « holo » conservée pour compatibilité),
   sélection d'une pièce (nom affiché), capture PNG. Rendu à la demande (aucune image calculée quand rien ne bouge) et pause quand la fenêtre est cachée.
   Sécurité des fichiers : lus localement (jamais envoyés), taille et nombre de triangles bornés, aucune ressource externe autorisée dans un glTF. */
import { h, icon, download, clamp, toast, bus } from './util.js';
import { validateScene, compileExpr, presetScene, presetList } from './model-spec.js';

export const MAX_FILE = 60 * 1048576, MAX_TRIS = 3_000_000;
const DEFAULT_COLOR = '#dfe7ea';
/** Thème JARVIS : le mode « holo » devient un vrai hologramme (cyan, additif, comme dans le film) au lieu du métal liquide. */
const isJarvis = () => globalThis.document?.documentElement?.dataset?.theme === 'jarvis', holoDefault = () => (isJarvis() ? '#5fd8ff' : '#e6ecef');
let THREE = null;
const loadThree = async () => (THREE ||= await import('./vendor-three.js'));
const deg = d => d * Math.PI / 180;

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
function holoMaterial(color, opacity) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uOpacity: { value: opacity }, uHi: { value: 0 }, uJ: { value: isJarvis() ? 1 : 0 } },
    vertexShader: 'varying vec3 vN;varying vec3 vV;varying float vY;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);vY=(modelMatrix*vec4(position,1.)).y;gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 uColor;uniform float uTime;uniform float uOpacity;uniform float uHi;uniform float uJ;varying vec3 vN;varying vec3 vV;varying float vY;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(vV);if(uJ>.5){float fj=pow(1.-abs(dot(n,v)),2.2);float sj=.86+.14*sin(vY*38.-uTime*3.5);float aj=(.17+.9*fj)*sj*uOpacity;gl_FragColor=vec4(uColor*(.5+.9*fj)+uHi*.35,clamp(aj+uHi*.25,0.,1.));return;}vec3 r=reflect(-v,n);float sky=.44+.36*clamp(r.y*.9+.25,0.,1.);float key=smoothstep(.8,.97,dot(r,normalize(vec3(-.45,.62,.64))));float strip=smoothstep(.92,.99,dot(r,normalize(vec3(.82,.05,.57))));float hor=smoothstep(-.5,.25,r.z);float f=pow(1.-abs(dot(n,v)),3.);float flow=.05*sin(vY*12.-uTime*1.4+n.x*3.);float val=mix(.07,sky,hor)+key*1.2+strip*.5+f*.3+flow;vec3 tint=uColor/max(max(uColor.r,uColor.g),max(uColor.b,.001));vec3 c=vec3(val)*mix(vec3(1.),tint,.45)+uHi*.22;gl_FragColor=vec4(c,clamp(uOpacity+f*.25,0.,1.));}',
    transparent: true, depthWrite: !isJarvis() && opacity >= 0.99, blending: isJarvis() ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide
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
  const mk = (label, ic, fn, extra = {}) => h('button', { type: 'button', class: 'm3d-btn', title: label, 'aria-label': label, onclick: fn, ...extra }, icon(ic));
  const modeSel = h('select', { class: 'm3d-sel', 'aria-label': 'Mode de rendu', onchange: e => setMode(e.target.value) }, [['holo', isJarvis() ? 'Holographique' : 'Ferrofluide'], ['solid', 'Solide'], ['wire', 'Filaire']].map(([v, l]) => h('option', { value: v, selected: v === st.mode }, l)));
  const explode = h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: '0', 'aria-label': 'Éclater le modèle', class: 'm3d-range', oninput: e => setExplode(+e.target.value) });
  const autoBtn = mk('Rotation automatique', 'refresh', () => setAuto(!st.auto), { 'aria-pressed': String(st.auto) });
  const tools = h('div', { class: 'm3d-tools' }, modeSel, h('label', { class: 'm3d-lab' }, h('span', {}, 'Éclater'), explode), autoBtn, mk('Recentrer la vue', 'search', () => frame(true)), mk('Capture PNG', 'download', () => capture()), mk('Ouvrir un fichier 3D (GLB, glTF, OBJ, STL)', 'folder', () => fileIn.click()), fileIn);
  body.classList.add('m3d'); body.append(stage, tools, info, pick);

  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch { throw new Error('La 3D (WebGL) n’est pas disponible sur cet appareil ou ce navigateur.'); }
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2)); renderer.outputColorSpace = T.SRGBColorSpace; stage.append(renderer.domElement);
  renderer.domElement.setAttribute('role', 'img'); renderer.domElement.setAttribute('aria-label', 'Modèle 3D interactif');
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(45, 1, 0.01, 5000), root = new T.Group(); scene.add(root);
  scene.add(new T.HemisphereLight(0xdff6ff, 0x0a0f12, 1.1)); const sun = new T.DirectionalLight(0xffffff, 1.6); sun.position.set(4, 8, 6); scene.add(sun, new T.AmbientLight(0xffffff, 0.25));
  const grid = new T.GridHelper(20, 40, 0x8d979e, 0x24292d); grid.material.transparent = true; grid.material.opacity = isJarvis() ? 0.3 : 0.22; if (isJarvis()) grid.material.color.set('#7fe6ff'); grid.material.depthWrite = false; scene.add(grid);
  const controls = new T.OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.autoRotateSpeed = 1.2; controls.autoRotate = st.auto;
  controls.addEventListener('change', () => { st.dirty = true; });
  const ray = new T.Raycaster(), ndc = new T.Vector2();

  function disposeObj(o) { o.traverse(x => { x.geometry?.dispose?.(); const ms = Array.isArray(x.material) ? x.material : x.material ? [x.material] : []; ms.forEach(m => { m.map?.dispose?.(); m.dispose?.(); }); }); }
  function clear() { for (const c of [...root.children]) { root.remove(c); disposeObj(c); } st.parts = []; st.picked = null; pick.hidden = true; }
  /* Chaque pièce garde son matériau d'origine, son matériau holographique et ses arêtes : changer de mode ne recalcule rien. */
  function makePart(mesh, spec = {}) {
    const color = spec.color && spec.color !== DEFAULT_COLOR ? spec.color : null, orig = mesh.material, opacity = spec.opacity ?? 1;
    const solid = orig && !Array.isArray(orig) && !spec.fromFile ? new T.MeshStandardMaterial({ color: color || DEFAULT_COLOR, metalness: 0.25, roughness: 0.45, transparent: opacity < 1, opacity, side: spec.shape === 'plane' || spec.shape === 'ring' ? T.DoubleSide : T.FrontSide, emissive: spec.emissive ? new T.Color(color || holoDefault()) : new T.Color(0), emissiveIntensity: spec.emissive ? 0.7 : 0, vertexColors: !!mesh.geometry.attributes.color, wireframe: !!spec.wireframe }) : orig;
    const holo = holoMaterial(color || (mesh.geometry.attributes.color ? '#ffffff' : holoDefault()), Math.min(1, opacity * 1.1));
    let edges = null; const tris = mesh.geometry.index ? mesh.geometry.index.count / 3 : mesh.geometry.attributes.position.count / 3;
    if (tris < 150000 && spec.shape !== 'surface') { edges = new T.LineSegments(new T.EdgesGeometry(mesh.geometry, 28), new T.LineBasicMaterial({ color: color || holoDefault(), transparent: true, opacity: 0.5, depthWrite: false })); mesh.add(edges); }
    const p = { mesh, solid, holo, edges, spec, base: mesh.position.clone(), name: spec.name || mesh.name || 'pièce', tris };
    mesh.userData.part = p; st.parts.push(p); return p;
  }
  function buildScene(spec) {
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
    st.explode = 0; explode.value = '0'; measure(); applyMode(); frame(true, spec.camera); describe();
  }
  function describe() {
    const box = new T.Box3().setFromObject(root), size = box.getSize(new T.Vector3()), tris = st.parts.reduce((s, p) => s + (p.tris || 0), 0);
    info.textContent = `${st.parts.length} pièce${st.parts.length > 1 ? 's' : ''} · ${Math.round(tris).toLocaleString('fr-FR')} triangles · ${[size.x, size.y, size.z].map(v => v.toFixed(2)).join(' × ')}${st.scene?.units ? ' ' + st.scene.units : ''}${st.note ? ' · ' + st.note : ''}`;
    api.setMeta?.(`${st.parts.length} pièce${st.parts.length > 1 ? 's' : ''}`);
  }
  function frame(reset, cam) {
    const box = new T.Box3().setFromObject(root); if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new T.Sphere()), r = Math.max(0.2, sphere.radius), c = cam?.target ? new T.Vector3(...cam.target) : sphere.center;
    grid.position.y = box.min.y - r * 0.02; grid.scale.setScalar(Math.max(0.3, r / 4));
    controls.target.copy(c); camera.near = r / 200; camera.far = r * 200; camera.updateProjectionMatrix();
    // Distance qui fait tenir la sphère englobante dans le plus petit des deux champs de vision (écrans en portrait compris).
    const vf = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect), fit = r / Math.sin(Math.min(vf, hf) / 2) * 1.08;
    if (reset || cam?.position) { const dir = cam?.position ? new T.Vector3(...cam.position).sub(c) : new T.Vector3(1, 0.62, 1.35); const d = cam?.position ? Math.max(dir.length(), fit * 0.75) : fit; /* un point de vue imposé est respecté, sauf s'il coupe le modèle */ camera.position.copy(c).add(dir.normalize().multiplyScalar(d)); }
    controls.minDistance = r * 0.15; controls.maxDistance = r * 25; controls.update(); st.dirty = true;
  }
  function applyMode() {
    for (const p of st.parts) {
      if (p.flat) continue; const m = p.mesh;
      m.material = st.mode === 'holo' ? p.holo : p.solid; m.visible = true;
      if (st.mode === 'wire') { m.material = p.holo; p.holo.uniforms.uOpacity.value = 0.12; p.holo.depthWrite = false; } else { p.holo.uniforms.uOpacity.value = Math.min(1, (p.spec.opacity ?? 1) * 1.1); p.holo.depthWrite = !isJarvis() && p.holo.uniforms.uOpacity.value >= 0.99; }
      if (p.edges) { p.edges.visible = st.mode !== 'solid' || st.parts.length < 60; p.edges.material.opacity = st.mode === 'wire' ? 0.95 : st.mode === 'holo' ? 0.45 : 0.12; }
    }
    modeSel.value = st.mode; st.dirty = true;
  }
  /* Changement de thème en direct : matériau hologramme (additif) ou métal, couleur par défaut, grille, libellé du mode. */
  function applyTheme() {
    const j = isJarvis(); modeSel.options[0].textContent = j ? 'Holographique' : 'Ferrofluide';
    grid.material.color.set(j ? '#7fe6ff' : '#ffffff'); grid.material.opacity = j ? 0.3 : 0.22;
    for (const p of st.parts) {
      p.holo.uniforms.uJ.value = j ? 1 : 0; p.holo.blending = j ? T.AdditiveBlending : T.NormalBlending; p.holo.needsUpdate = true;
      if (!p.spec.color || p.spec.color === DEFAULT_COLOR) { if (!p.mesh.geometry.attributes.color) p.holo.uniforms.uColor.value.set(holoDefault()); p.edges?.material.color.set(holoDefault()); }
    }
    applyMode();
  }
  const offTheme = bus.on('theme', () => applyTheme());
  const setMode = m => { if (['holo', 'solid', 'wire'].includes(m)) { st.mode = m; applyMode(); api.persist?.(); } };
  /* Éclatement : chaque pièce s'éloigne du centre du modèle (calculé en coordonnées monde, appliqué dans le repère de son parent). */
  function measure() { root.updateMatrixWorld(true); const box = new T.Box3().setFromObject(root); st.center = box.getCenter(new T.Vector3()); st.radius = box.getBoundingSphere(new T.Sphere()).radius || 1; for (const p of st.parts) { p.center0 = new T.Box3().setFromObject(p.mesh).getCenter(new T.Vector3()); } }
  function setExplode(k) {
    st.explode = clamp(k, 0, 1); explode.value = String(st.explode); if (!st.center) measure();
    for (const p of st.parts) {
      if (p.spec?.orbit || !p.center0) continue;
      const dir = p.center0.clone().sub(st.center), dist = dir.length(); if (dist < 1e-6) dir.set(0, 1, 0);
      const amount = st.explode * st.radius * 0.9 * (0.4 + Math.min(1.6, dist / st.radius)), inv = p.mesh.parent.matrixWorld.clone().invert();
      const local = dir.normalize().multiplyScalar(amount).applyMatrix4(inv).sub(new T.Vector3().applyMatrix4(inv));
      p.mesh.position.copy(p.base).add(local);
    }
    st.dirty = true; schedule();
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
    st.dirty = true;
  }
  function pickAt(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect(); if (!r.width) return;
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(st.parts.filter(p => !p.flat).map(p => p.mesh), false)[0]; selectPart(hit?.object?.userData.part || null);
  }
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('click', e => { if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 || !e.isTrusted) pickAt(e.clientX, e.clientY); down = null; });

  /* ---------- Fichiers locaux ---------- */
  async function loadFile(file) {
    if (!file) return; if (file.size > MAX_FILE) return toast(`Fichier trop volumineux (max ${MAX_FILE / 1048576} Mo).`, 'warn');
    const ext = (file.name.split('.').pop() || '').toLowerCase(); info.textContent = `Lecture de « ${file.name} »…`;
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
      clear(); st.scene = { title: file.name, objects: [], units: '' }; st.source = { kind: 'file', name: file.name }; st.note = '';
      const box = new T.Box3().setFromObject(obj), size = box.getSize(new T.Vector3()).length() || 1, k = 6 / size; obj.scale.multiplyScalar(k); obj.position.sub(box.getCenter(new T.Vector3()).multiplyScalar(k));
      root.add(obj); obj.updateMatrixWorld(true);
      const meshes = []; obj.traverse(m => { if (m.isMesh) meshes.push(m); });
      for (const m of meshes.slice(0, 600)) { makePart(m, { name: m.name || m.parent?.name || `pièce ${st.parts.length + 1}`, fromFile: true, color: null, opacity: 1 }); }
      for (const p of st.parts) p.base = p.mesh.position.clone();
      st.explode = 0; explode.value = '0'; measure(); applyMode(); frame(true); describe(); api.setTitle?.(file.name); toast(`« ${file.name} » chargé localement.`, 'info');
    } catch (e) { info.textContent = e.message || 'Fichier illisible.'; toast(e.message || 'Fichier 3D illisible.', 'error'); }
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
    const moving = controls.update();
    if (st.dirty || moving || controls.autoRotate || animated()) { renderer.render(scene, camera); st.dirty = false; }
    if (controls.autoRotate || animated() || moving) schedule();
  }
  const schedule = () => { if (!st.raf && !st.disposed && !st.paused) st.raf = requestAnimationFrame(tick); };
  controls.addEventListener('change', schedule); controls.addEventListener('start', schedule);
  const ro = globalThis.ResizeObserver ? new ResizeObserver(() => resize()) : null; ro?.observe(stage);
  function resize() { const w = stage.clientWidth || 400, hh = stage.clientHeight || 300; renderer.setSize(w, hh, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'; camera.aspect = w / hh; camera.updateProjectionMatrix(); st.dirty = true; schedule(); }
  const onVis = () => { if (document.hidden) { st.paused = true; cancelAnimationFrame(st.raf); st.raf = 0; } else { st.paused = false; st.last = 0; schedule(); } };
  document.addEventListener('visibilitychange', onVis);

  /* ---------- Contenu initial ---------- */
  const initial = props.scene ? validateScene(props.scene) : { scene: presetScene(props.preset || 'icosahedron'), warnings: [] };
  resize(); buildScene(initial.scene); if (initial.warnings?.length) toast(initial.warnings.slice(0, 2).join(' '), 'warn');
  /* Contrôle par gestes : rotation par glisser, zoom par pincement à deux mains. */
  const sense = {
    drag(dx, dy) { const off = camera.position.clone().sub(controls.target), sp = new T.Spherical().setFromVector3(off); sp.theta -= dx * 0.008; sp.phi = clamp(sp.phi - dy * 0.008, 0.05, Math.PI - 0.05); off.setFromSpherical(sp); camera.position.copy(controls.target).add(off); controls.update(); st.dirty = true; schedule(); },
    zoom(f) { const off = camera.position.clone().sub(controls.target), len = clamp(off.length() / f, controls.minDistance, controls.maxDistance); camera.position.copy(controls.target).add(off.setLength(len)); controls.update(); st.dirty = true; schedule(); },
    click(x, y) { pickAt(x, y); }
  };
  return {
    sense,
    resize,
    loadFile,
    pause() { st.paused = true; cancelAnimationFrame(st.raf); st.raf = 0; },
    resume() { st.paused = false; st.last = 0; resize(); },
    destroy() { st.disposed = true; offTheme(); cancelAnimationFrame(st.raf); ro?.disconnect(); document.removeEventListener('visibilitychange', onVis); controls.dispose(); clear(); grid.geometry.dispose(); grid.material.dispose(); renderer.dispose(); try { renderer.forceContextLoss(); } catch {} },
    serialize() { return st.source?.kind === 'scene' ? { scene: st.scene, mode: st.mode, autoRotate: st.auto } : null; },
    /** Modification pilotée par la voix ou l'IA : mode, éclatement, rotation, couleurs, ajout/retrait d'objets, sélection. Retourne un résumé. */
    update(u = {}) {
      const done = [];
      if (u.scene || u.preset) { const v = u.scene ? validateScene(u.scene) : { scene: presetScene(u.preset), warnings: [] }; buildScene(v.scene); api.setTitle?.(v.scene.title); done.push('modèle remplacé'); }
      if (u.add?.length && st.source?.kind === 'scene') { const v = validateScene({ ...st.scene, objects: [...st.scene.objects, ...u.add] }); buildScene(v.scene); done.push(`${u.add.length} objet(s) ajouté(s)`); }
      if (u.remove && st.source?.kind === 'scene') { const n = String(u.remove).toLowerCase(), keep = st.scene.objects.filter(o => !o.name.toLowerCase().includes(n)); if (keep.length && keep.length < st.scene.objects.length) { buildScene({ ...st.scene, objects: keep }); done.push('objet(s) retiré(s)'); } }
      if (u.color) { const target = String(u.target || '').toLowerCase(), list = st.parts.filter(p => !target || p.name.toLowerCase().includes(target)); for (const p of list) { p.solid?.color?.set?.(u.color); p.holo?.uniforms.uColor.value.set(u.color); p.edges?.material.color.set(u.color); if (p.spec && !p.spec.fromFile) p.spec.color = u.color; } if (list.length) done.push(`couleur appliquée à ${list.length} pièce(s)`); }
      if (u.mode) { setMode(u.mode); done.push(`mode ${u.mode === 'holo' ? 'ferrofluide' : u.mode === 'solid' ? 'solide' : 'filaire'}`); }
      if (u.explode != null) { setExplode(+u.explode); done.push(u.explode > 0 ? 'vue éclatée' : 'pièces rassemblées'); }
      if (u.auto_rotate != null) { setAuto(!!u.auto_rotate); done.push(u.auto_rotate ? 'rotation activée' : 'rotation arrêtée'); }
      if (u.zoom) { sense.zoom(clamp(+u.zoom, 0.2, 5)); done.push('zoom'); }
      if (u.reset_view) { frame(true); done.push('vue recentrée'); }
      if (u.select) { const p = st.parts.find(q => q.name.toLowerCase().includes(String(u.select).toLowerCase())); selectPart(p); done.push(p ? `« ${p.name} » sélectionné` : 'aucune pièce de ce nom'); }
      describe(); st.dirty = true; schedule(); api.persist?.(); return done;
    },
    info: () => ({ parts: st.parts.length, names: st.parts.slice(0, 40).map(p => p.name), mode: st.mode, explode: st.explode, autoRotate: st.auto, title: st.scene?.title, source: st.source?.kind })
  };
}
export { presetList };
