/* G.E.N.I.S — rendu WebGL2 du thème JARVIS : un hologramme de particules (orange/ambre) traversé de filaments électriques (cyan/blanc).
   Inspiré de l'hologramme de J.A.R.V.I.S. dans Iron Man : sphère dense faite de particules et de structures de circuits, anneaux concentriques
   qui tournent en sens inverse, cœur blanc, éclairs fins qui jaillissent jusqu'aux bords de l'écran, réseau de lignes bleues.
   Tout est dessiné avec des points lumineux additifs (aucune texture, aucun fichier externe) :
     · passe « particules » : ~9 000 points dont la position est calculée sur le GPU à partir de leur numéro (coque, anneaux, poussière, cœur) ;
     · passe « dynamique » : quelques milliers de points calculés ici (filaments, réseau neuronal, nœuds) ;
     · passe « halo » : un seul triangle plein écran pour la lueur et les cercles fins.
   La simulation (états, spectre audio, nœuds, actions en cours) vient de waveform.js : seul le dessin change. */

const NMAX = 9000, MAXD = 7000, FLOATS = 7, TAU = Math.PI * 2;
const hs = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const lerp = (a, b, t) => a + (b - a) * t;

/** Palettes : [orange, cyan, blanc chaud]. La couleur de base est celle de la référence ; confirmation et erreur la déplacent. */
const PAL = { base: [[1, 0.56, 0.16], [0.3, 0.82, 1], [1, 0.93, 0.82]], confirm: [[1, 0.74, 0.22], [1, 0.88, 0.5], [1, 0.97, 0.85]], error: [[1, 0.28, 0.2], [1, 0.42, 0.3], [1, 0.85, 0.8]] };
const SPEED = { idle: 0.2, listening: 0.32, speaking: 0.45, thinking: 1.15, understanding: 1.8, error: 0.9, confirm: 0.28 };

const GLSL_COMMON = `
const float TAU=6.2831853;
uint pcg(uint v){uint s=v*747796405u+2891336037u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
float rnd(uint x){return float(pcg(x))/4294967295.;}`;
const VS_P = `#version 300 es
precision highp float;
in float aI;
uniform vec2 uRes;uniform vec2 uC;uniform float uScale,uB,uTime,uSpin,uRing,uLevel,uAct,uThink,uShrink,uExpand,uErr,uQ,uAlpha,uMotion,uRot,uGain;
uniform vec4 uDisp[16];uniform vec3 uC0,uC1,uC2;
out vec3 vCol;
${GLSL_COMMON}
float dsamp(int i){vec4 v=uDisp[(i>>2)&15];int c=i&3;return c==0?v.x:c==1?v.y:c==2?v.z:v.w;}
float disp(float a){float u=fract((a-uRot)/TAU)*64.;int i=int(floor(u));float f=fract(u);f=f*f*(3.-2.*f);return mix(dsamp(i),dsamp((i+1)&63),f);}
vec3 rotY(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}
vec3 rotX(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z);}
const float RR[7]=float[7](.2,.46,.62,.78,.92,1.08,1.24);
const float RS[7]=float[7](1.2,-.55,.4,-.3,.22,-.16,.1);
void main(){
  uint id=uint(aI);
  float h1=rnd(id*5u+1u),h2=rnd(id*5u+2u),h3=rnd(id*5u+3u),h4=rnd(id*5u+4u),h5=rnd(id*5u+5u);
  int g=int(id&15u);
  vec2 p=vec2(0.);float size=2.;vec3 col=uC0;float a=1.;
  if(g<6){ /* coque : sphère de particules, certaines alignées en parallèles et méridiens (aspect circuit imprimé) */
    float cz=1.-2.*h1,lo=TAU*h2;
    if(h3<.28)cz=(floor(h1*22.)+.5)/22.*2.-1.;else if(h3<.5)lo=(floor(h2*30.)+.5)/30.*TAU;
    float sr=sqrt(max(0.,1.-cz*cz));
    vec3 v=rotX(rotY(vec3(sr*cos(lo),cz,sr*sin(lo)),uSpin),.42);
    float ang=atan(v.y,v.x),edge=smoothstep(.35,1.,length(v.xy));
    float fill=h4<.55?1.:.3+.7*h4; /* 55 % des points sur la surface, le reste dans le volume : sphère dense comme dans la référence */
    float rad=(.95+.09*h5)*fill*(1.+disp(ang)*.55*edge)*(1.-uShrink*.3)+(h3-.5)*.03*uThink;
    p=v.xy*rad;
    float dep=.35+.65*smoothstep(-1.,1.,v.z);
    float fl=.5+.5*sin(uTime*(1.5+h1*5.)*uMotion+h2*TAU);
    col=mix(uC0,uC2,pow(h5,6.));if(h4>.975)col=uC1;
    a=dep*(.35+.65*fl)*(.7+.6*uAct)*(.55+.45*fill);size=(2.2+3.4*h5*h5)*(.7+.5*dep);
  }else if(g<12){ /* anneaux concentriques en arcs, qui tournent en sens inverse ; quelques graduations radiales */
    int rid=min(int(floor(h1*7.)),6);
    float a0=h2*TAU,seg=fract(a0/TAU*7.+float(rid)*.37);
    if(seg>.64&&rid!=0){gl_Position=vec4(2.,2.,0.,1.);gl_PointSize=0.;vCol=vec3(0.);return;}
    float r=RR[rid]*(1.+uLevel*.06*float(rid+1)/7.+uExpand*.08)*(1.-uShrink*.2);
    float ang=a0+uRing*RS[rid]*(1.+uThink*1.5);
    r+=(h3-.5)*.014;if(h4>.84)r+=.02+h5*.05;
    p=vec2(cos(ang),sin(ang))*r;
    col=(rid%2==0||rid==3)?mix(uC0,uC2,h5*h5):mix(uC1,uC2,h5*h5*.6);
    a=(.6+.7*(1.-seg/.64))*(.75+.5*uAct);size=2.3+2.4*h5;
  }else if(g<15){ /* poussière en spirale autour de la sphère */
    float r=.12+1.28*sqrt(h1),ang=h2*TAU+uTime*uMotion*(.1+.45/(r+.3));
    p=vec2(cos(ang),sin(ang))*r;col=mix(uC0,uC2,h3*h3);if(h4>.9)col=uC1;
    a=(.25+.45*h5)*(.7+.6*uAct);size=1.6+2.4*h3;
  }else{ /* cœur blanc-cyan */
    float r=.17*pow(h1,.65)*(1.+uLevel*.6+uThink*.2),ang=h2*TAU+uTime*uMotion*(h3-.5)*3.;
    p=vec2(cos(ang),sin(ang))*r;col=mix(uC2,uC1,h4*.5);a=.7+.5*h5;size=2.4+3.4*h3;
  }
  col=mix(col,vec3(1.,.3,.22),uErr*.6);
  vec2 dev=(uC+p*uB)*uScale;
  gl_Position=vec4(dev.x/uRes.x*2.-1.,1.-dev.y/uRes.y*2.,0.,1.);
  gl_PointSize=min(size*uQ*clamp(uB/150.,.5,1.25),64.);vCol=col*a*uAlpha*uGain*clamp(uB/130.,.55,1.);
}`;
const VS_D = `#version 300 es
precision highp float;
in vec2 aP;in float aS;in vec4 aC;
uniform vec2 uRes;uniform float uScale,uQ,uAlpha;
out vec3 vCol;
void main(){vec2 dev=aP*uScale;gl_Position=vec4(dev.x/uRes.x*2.-1.,1.-dev.y/uRes.y*2.,0.,1.);gl_PointSize=min(aS*uQ,64.);vCol=aC.rgb*aC.a*uAlpha;}`;
const FS_P = `#version 300 es
precision mediump float;
in vec3 vCol;out vec4 o;
void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;vec3 c=vCol*(exp(-d*3.4)*.75+exp(-d*16.)*1.3);o=vec4(c,max(c.r,max(c.g,c.b)));}`;
const VS_B = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FS_B = `#version 300 es
precision highp float;out vec4 o;
uniform vec2 uRes;uniform vec2 uC;uniform float uScale,uB,uAct,uAlpha;uniform vec3 uC0,uC1;
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uScale;float l=length(p-uC)/uB;
  float core=exp(-l*l*1.3)*(.3+.14*uAct),halo=exp(-pow(l/1.9,2.))*(.08+.05*uAct);
  float ring=exp(-pow((l-1.34)/.012,2.))*.22+exp(-pow((l-1.5)/.008,2.))*.1+exp(-pow((l-.3)/.01,2.))*.12;
  vec3 c=(uC0*(core+halo*.5)+uC1*(halo*.6+ring))*uAlpha;o=vec4(c,max(c.r,max(c.g,c.b)));
}`;

export class HoloRenderer {
  /** Partage le contexte WebGL2 déjà ouvert sur le canvas (ferrofluid.js). Retourne null si le shader est refusé. */
  static create(gl, canvas) { try { const r = new HoloRenderer(gl, canvas); return r.ok ? r : null; } catch (e) { console.warn('[JARVIS] rendu indisponible', e); return null; } }
  constructor(gl, canvas) { this.g = gl; this.c = canvas; this.ok = false; this.init(); canvas.addEventListener?.('webglcontextrestored', () => this.init()); }
  init() {
    const gl = this.g, mk = (vs, fs) => {
      const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (gl.getShaderParameter(s, gl.COMPILE_STATUS) !== true) { console.warn('[JARVIS]', gl.getShaderInfoLog(s)); return null; } return s; };
      const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs); if (!v || !f) return null;
      const p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); return gl.getProgramParameter(p, gl.LINK_STATUS) === true ? p : null;
    }, locs = (p, names) => Object.fromEntries(names.map(n => [n, gl.getUniformLocation(p, n)]));
    this.pP = mk(VS_P, FS_P); this.pD = mk(VS_D, FS_P); this.pB = mk(VS_B, FS_B); if (!this.pP || !this.pD || !this.pB) { this.ok = false; return; }
    this.uP = locs(this.pP, ['uRes', 'uC', 'uScale', 'uB', 'uTime', 'uSpin', 'uRing', 'uLevel', 'uAct', 'uThink', 'uShrink', 'uExpand', 'uErr', 'uQ', 'uAlpha', 'uMotion', 'uRot', 'uGain', 'uDisp', 'uC0', 'uC1', 'uC2']);
    this.uD = locs(this.pD, ['uRes', 'uScale', 'uQ', 'uAlpha']); this.uB = locs(this.pB, ['uRes', 'uC', 'uScale', 'uB', 'uAct', 'uAlpha', 'uC0', 'uC1']);
    // passe particules : un seul attribut, le numéro du point (toute la forme est calculée dans le shader)
    this.vaoP = gl.createVertexArray(); gl.bindVertexArray(this.vaoP);
    const idx = new Float32Array(NMAX); for (let i = 0; i < NMAX; i++) idx[i] = i;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const lp = gl.getAttribLocation(this.pP, 'aI'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 1, gl.FLOAT, false, 0, 0);
    // passe dynamique : x, y, taille, r, g, b, a par point
    this.vaoD = gl.createVertexArray(); gl.bindVertexArray(this.vaoD);
    this.bufD = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufD); gl.bufferData(gl.ARRAY_BUFFER, MAXD * FLOATS * 4, gl.DYNAMIC_DRAW);
    const st = FLOATS * 4; for (const [n, size, off] of [['aP', 2, 0], ['aS', 1, 8], ['aC', 4, 12]]) { const l = gl.getAttribLocation(this.pD, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, st, off); }
    // passe halo
    this.vaoB = gl.createVertexArray(); gl.bindVertexArray(this.vaoB);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const lb = gl.getAttribLocation(this.pB, 'p'); gl.enableVertexAttribArray(lb); gl.vertexAttribPointer(lb, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.dyn = new Float32Array(MAXD * FLOATS); this.n = 0; this.disp = new Float32Array(64); this.off = new Float32Array(40);
    this.pal = PAL.base.map(c => c.slice()); this.act = 0; this.spin = 0; this.ring = 0; this.shrink = 0; this.expand = 0; this.err = 0; this.t = null;
    this.maxPt = Math.min(64, (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64])[1]); this.ok = true;
  }
  /** Ajoute un point lumineux à la passe dynamique. */
  pt(x, y, size, r, g, b, a) { if (this.n >= MAXD || a < 0.01) return; const o = this.n++ * FLOATS, d = this.dyn; d[o] = x; d[o + 1] = y; d[o + 2] = Math.min(size, this.maxPt); d[o + 3] = r; d[o + 4] = g; d[o + 5] = b; d[o + 6] = a; }
  /** Ligne pointillée lumineuse de A à B (réseau neuronal, ponts entre nœuds) : léger tremblement, perle qui la parcourt. */
  line(ax, ay, bx, by, o) {
    const len = Math.hypot(bx - ax, by - ay); if (len < 2) return; const step = o.step || 3.4, n = Math.min(320, Math.ceil(len / step)), nx = -(by - ay) / len, ny = (bx - ax) / len, t = o.t, slot = Math.floor(t * 8 + o.seed * 5), C = o.col;
    for (let i = 0; i <= n; i++) {
      const s = i / n, bead = Math.exp(-Math.pow(s - o.bead, 2) * 90), jit = (hs(slot * 7.1 + i * 1.3 + o.seed * 31) - 0.5) * o.jit * Math.sin(Math.PI * s), glow = o.a * (0.55 + bead * 1.4);
      this.pt(lerp(ax, bx, s) + nx * jit, lerp(ay, by, s) + ny * jit, o.size * (1 + bead * 1.6), lerp(C[0], 1, Math.min(1, bead)), lerp(C[1], 1, Math.min(1, bead)), lerp(C[2], 1, Math.min(1, bead)), glow);
    }
  }
  /** Éclair qui part du bord de la sphère, ondule et va vers l'extérieur ; renvoie le point d'arrivée. */
  streak(cx, cy, base, ang, len, o) {
    const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx, S = 18, slot = Math.floor(o.t * (5 + o.act * 9) + o.seed * 7), off = this.off, r0 = base * 1.02, C = o.col;
    let acc = 0; for (let j = 0; j <= S; j++) { acc = acc * 0.55 + (hs(slot * 13.7 + j * 3.1 + o.seed * 91) - 0.5) * 2 * o.amp; off[j] = acc; }
    const step = 3, n = Math.max(2, Math.floor(len / step)), bead = (o.t * (0.45 + o.act * 0.8) + o.seed) % 1; let ex = cx, ey = cy;
    for (let i = 0; i <= n; i++) {
      const s = i / n, f = s * S, j = Math.min(S - 1, Math.floor(f)), jit = lerp(off[j], off[j + 1], f - j) * Math.pow(s, 0.7), l = s * len;
      const x = cx + dx * (r0 + l) + nx * jit, y = cy + dy * (r0 + l) + ny * jit; ex = x; ey = y;
      if (x < -30 || y < -30 || x > o.w + 30 || y > o.h + 30) break;
      const hot = Math.exp(-Math.pow(s - bead, 2) * 120), fade = Math.pow(1 - s, 1.25), tw = 0.75 + 0.25 * hs(i * 1.9 + slot + o.seed * 17);
      this.pt(x, y, o.size * (0.8 + hot * 2.2 + hs(i * 3.3 + o.seed) * 0.6), lerp(C[0], 1, hot), lerp(C[1], 1, hot * 0.9), lerp(C[2], 1, hot * 0.8), o.a * fade * tw * (0.5 + hot * 1.6));
    }
    return [ex, ey];
  }
  render(w, { cx, cy, base }, alpha) {
    const gl = this.g; if (!this.ok || gl.isContextLost()) return;
    const W = this.c.width, H = this.c.height, s = w.scale || 1, st = w.state, t = w.time, mot = w.reduced ? 0 : 1;
    const dt = this.t == null ? 0.016 : Math.min(0.1, Math.max(0, t - this.t)); this.t = t;
    const lvl = Math.min(1, w.level * 1.6), listening = st === 'listening' || (st === 'idle' && w.micOn);
    const act = st === 'speaking' ? Math.min(1, 0.35 + lvl * 1.3) : st === 'listening' ? Math.min(1, 0.15 + lvl * 1.4) : st === 'thinking' ? 0.5 : st === 'understanding' ? 0.6 : st === 'error' ? 0.5 : st === 'confirm' ? 0.3 : w.micOn ? 0.08 : 0;
    const k = 1 - Math.exp(-dt * 6); this.act += (act - this.act) * k;
    this.shrink += ((st === 'understanding' ? 1 : st === 'thinking' ? 0.25 : 0) - this.shrink) * k; this.expand += ((st === 'speaking' || st === 'confirm' ? 1 : 0) - this.expand) * k; this.err += ((st === 'error' ? 1 : 0) - this.err) * k;
    const sp = (SPEED[st] || 0.2) * (st === 'listening' ? 1 + lvl * 1.9 : st === 'speaking' ? 1 + lvl * 2.4 : 1);
    this.spin += dt * sp * mot; this.ring += dt * (sp * 0.8 + 0.3) * mot;
    const target = st === 'confirm' ? PAL.confirm : st === 'error' ? PAL.error : PAL.base; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) this.pal[i][j] += (target[i][j] - this.pal[i][j]) * k;
    const [c0, c1, c2] = this.pal, A = alpha, nodes = [];
    for (let i = 0; i < 64; i++) { const f = i / 64 * w.r.length, kk = Math.floor(f), tt = f - kk; this.disp[i] = w.r[kk % w.r.length] * (1 - tt) + w.r[(kk + 1) % w.r.length] * tt; }

    /* --- passe dynamique : nœuds, filaments du réseau, éclairs --- */
    this.n = 0; const CW = w.w, CH = w.h, P = i => [cx + w.nx[i] * base, cy + w.ny[i] * base];
    for (const [a, b, wd, act2 = 0, dir = 1] of w.edges) {
      if ((a >= 0 && w.nr[a] * base < 0.5) || w.nr[b] * base < 0.5) continue; const [ax, ay] = a < 0 ? [cx, cy] : P(a), [bx, by] = P(b);
      this.line(ax, ay, bx, by, { t, seed: (a + 2) * 0.37 + b * 0.61, bead: ((t * (0.35 + act2 * 0.55) * dir * mot + (b * 0.13)) % 1 + 1) % 1, a: 0.5 + act2 * 0.4, size: Math.max(1.3, wd * base * 0.55), jit: 3 + act2 * 4, col: act2 > 0.3 ? c0 : c1 });
    }
    for (let i = 0; i < w.nr.length; i++) { const r = w.nr[i] * base; if (r < 0.5) continue; const [x, y] = P(i), on = w.nact[i]; this.pt(x, y, r * 2 + 7, c1[0], c1[1], c1[2], 0.28 + on * 0.1); if (on > 0.25) this.pt(x, y, r * 3 + 14, c0[0], c0[1], c0[2], 0.5 * on); this.pt(x, y, r * 0.7 + 2.4, c2[0], c2[1], c2[2], 0.9); nodes.push([x, y]); }
    // éclairs : discrets au repos, nombreux et longs quand G.E.N.I.S écoute ou parle, jusqu'aux bords de l'écran
    const K = st === 'speaking' ? 5 + Math.round(lvl * 7) : listening ? 3 + Math.round(lvl * 8) : st === 'thinking' ? 4 : st === 'error' ? 6 : st === 'understanding' ? 3 : st === 'confirm' ? 3 : w.micOn ? 4 : 3, reach = Math.hypot(CW, CH), ends = [];
    for (let i = 0; i < K; i++) {
      const seed = i * 0.173 + 0.11, ang = hs(i * 5.7 + 2.3) * TAU + t * (0.03 + hs(i * 2.1) * 0.05) * mot, long = (0.35 + 0.65 * hs(i * 9.1 + 1.7)) * (1 - 0.88 * Math.max(0, Math.min(1, (Math.sin(ang) - 0.15) / 0.55))), ln = base * (1.6 + 2.2 * long) + (reach - base * 4) * this.act * long * 0.75;
      ends.push(this.streak(cx, cy, base, ang, Math.max(base * 0.8, ln * (0.35 + 0.65 * Math.max(this.act, w.micOn ? 0.3 : 0.18))), { t, seed, act: this.act, amp: base * (0.12 + 0.18 * hs(i * 4.4)) * (1 + this.err * 1.2), col: i % 3 === 0 ? c2 : c1, size: 1.5 + this.act * 0.9, a: 0.5 + 0.4 * this.act, w: CW, h: CH }));
    }
    if (this.act > 0.2 && ends.length > 3) for (let i = 0; i < ends.length; i++) { const e = ends[i], f = ends[(i + 1) % ends.length]; if (Math.hypot(e[0] - f[0], e[1] - f[1]) < reach * 0.6) this.line(e[0], e[1], f[0], f[1], { t, seed: i * 0.7, bead: 2, a: 0.1 + this.act * 0.08, size: 1.1, jit: 0, step: 6, col: c1 }); } // réseau de fils entre les extrémités

    /* --- dessin --- */
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.pB); gl.bindVertexArray(this.vaoB); { const u = this.uB; gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uC, cx, cy); gl.uniform1f(u.uScale, s); gl.uniform1f(u.uB, base); gl.uniform1f(u.uAct, this.act); gl.uniform1f(u.uAlpha, A); gl.uniform3fv(u.uC0, c0); gl.uniform3fv(u.uC1, c1); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.useProgram(this.pP); gl.bindVertexArray(this.vaoP); {
      const u = this.uP; gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uC, cx, cy); gl.uniform1f(u.uScale, s); gl.uniform1f(u.uB, base); gl.uniform1f(u.uTime, t); gl.uniform1f(u.uSpin, this.spin); gl.uniform1f(u.uRing, this.ring);
      gl.uniform1f(u.uLevel, lvl); gl.uniform1f(u.uAct, this.act); gl.uniform1f(u.uThink, st === 'thinking' ? 1 : 0); gl.uniform1f(u.uShrink, this.shrink); gl.uniform1f(u.uExpand, this.expand); gl.uniform1f(u.uErr, this.err);
      gl.uniform1f(u.uQ, s); gl.uniform1f(u.uAlpha, A); gl.uniform1f(u.uMotion, mot); gl.uniform1f(u.uGain, 2.1); gl.uniform1f(u.uRot, w.rotNow || 0); gl.uniform4fv(u.uDisp, this.disp); gl.uniform3fv(u.uC0, c0); gl.uniform3fv(u.uC1, c1); gl.uniform3fv(u.uC2, c2);
      gl.drawArrays(gl.POINTS, 0, Math.round(NMAX * (w.low ? 0.5 : w.compact ? 0.7 : 1)));
    }
    gl.useProgram(this.pD); gl.bindVertexArray(this.vaoD); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufD); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.dyn, 0, this.n * FLOATS);
    gl.uniform2f(this.uD.uRes, W, H); gl.uniform1f(this.uD.uScale, s); gl.uniform1f(this.uD.uQ, s); gl.uniform1f(this.uD.uAlpha, A); gl.drawArrays(gl.POINTS, 0, this.n);
    gl.bindVertexArray(null); gl.disable(gl.BLEND);
  }
  dispose() { /* le contexte est libéré par ferrofluid.js */ }
}
