/* G.E.N.I.S — rendu WebGL2 de la matière ferrofluide (utilisé par waveform.js ; repli Canvas 2D si indisponible).
   Un seul triangle plein écran ; le fragment shader évalue un champ de distance « liquide » :
   cœur (contour simulé + pics de Rosensweig dressés par le son) ∪ gouttelettes ∪ filaments (ponts liquides qui s'amincissent au milieu,
   parcourus par des perles = impulsions du réseau neuronal), fusionnés par une union douce (les gouttes se rejoignent comme un vrai liquide).
   Éclairage : métal liquide (reflet d'un studio : grande boîte à lumière, bande sombre à l'horizon, liseré lumineux). Autour : limaille de fer
   alignée sur le champ magnétique et ondes de surface quand G.E.N.I.S écoute ou parle. Aucun fichier externe, aucune texture. */
/** Teinte des reflets par état : la matière reste blanche/argent ; la couleur ne sert qu'à signaler un état. */
export const TINT_DOOM = { listening: [0.42, 1, 0.58], confirm: [0.95, 0.77, 0.43], error: [1, 0.35, 0.3] };
export const TINT = { listening: [0.61, 0.84, 1], confirm: [0.95, 0.77, 0.43], error: [0.95, 0.46, 0.43] };

const NN = 16, MAXE = 28;
const VS = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes;uniform float uScale;uniform vec2 uC;uniform float uB;uniform vec4 uDisp[16];uniform float uRot;
uniform float uSpike;uniform float uSpikeK;uniform float uSpikePh;uniform float uSpikeIdle;
uniform int uN;uniform vec4 uNode[${NN}];uniform int uE;uniform vec4 uEdge[${MAXE}];uniform vec4 uEdgeP[${MAXE}];
uniform float uTime;uniform float uAlpha;uniform vec3 uTint;uniform float uTintAmt;uniform float uLevel;uniform float uField;uniform float uRipple;uniform float uK;uniform float uBound;uniform float uErr;uniform float uLight;uniform float uDoom;
const float TAU=6.2831853;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float dsamp(int i){vec4 v=uDisp[(i>>2)&15];int c=i&3;return c==0?v.x:c==1?v.y:c==2?v.z:v.w;}
float disp(float a){float u=fract((a-uRot)/TAU)*64.;int i=int(floor(u));float f=fract(u);f=f*f*(3.-2.*f);return mix(dsamp(i),dsamp((i+1)&63),f);}
float core(vec2 p){
  vec2 q=p-uC;float l=length(q),a=atan(q.y,q.x),d=disp(a);
  float s=pow(.5+.5*cos(a*uSpikeK+uSpikePh),9.);
  float h=max(0.,d)*uSpike+uSpikeIdle;
  float w=smoothstep(uB*.72,uB*.98,l);
  return (l-uB*(1.+(d*.55+s*h)*w))*.82;
}
float field(vec2 p){
  float d=core(p);
  for(int i=0;i<${NN};i++){if(i>=uN)break;vec4 n=uNode[i];if(n.z<.5)continue;d=smin(d,length(p-n.xy)-n.z,uK*(.55+.45*min(1.,n.z/(uB*.08))));}
  for(int i=0;i<${MAXE};i++){if(i>=uE)break;vec4 e=uEdge[i];vec4 q=uEdgeP[i];
    vec2 pa=p-e.xy,ba=e.zw-e.xy;float h=clamp(dot(pa,ba)/max(dot(ba,ba),1.),0.,1.);
    float ph=fract(uTime*q.z+q.y);ph=q.z<0.?1.-fract(-uTime*q.z+q.y):ph;
    float bead=exp(-pow((h-ph)*9.,2.))*q.x*(1.1+1.6*q.w);
    float w=q.x*(1.-.42*sin(3.14159*h))+bead;
    d=smin(d,length(pa-ba*h)-w,uK*.5);}
  return d;
}
vec3 env(vec3 r,vec3 n){
  float sky=mix(.76,.56,uLight)+mix(.24,.36,uLight)*clamp(-r.y*.9+.3,0.,1.); // sombre : argent très clair ; clair : mercure gris
  float key=smoothstep(.80,.97,dot(r,normalize(vec3(-.45,-.62,.64))));
  float strip=smoothstep(.92,.99,dot(r,normalize(vec3(.82,-.05,.57))));
  float horizon=smoothstep(-.5,.25,r.z);
  float rim=smoothstep(.7,1.,1.-n.z)*(mix(.34,.22,uLight)+.38*clamp(-n.y+.3,0.,1.));
  float v=mix(mix(.36,.3,uLight),sky,horizon)+key*1.25+strip*.55+rim;
  vec3 c=vec3(v)*vec3(.97,.985,1.);
  if(uDoom>0.){ // armure de Fatalis : acier patiné verdâtre, reflet principal bronze, liseré vert (l'œil du masque)
    float vd=mix(.2,.5,horizon)*(.8+.35*clamp(-r.y*.9+.3,0.,1.))+key*1.15+strip*.35+rim*.55;
    vec3 steel=vd*vec3(.60,.74,.64);
    steel=mix(steel,vec3(1.,.8,.4)*key*1.25+steel*.7,key*.85);
    steel+=vec3(.12,.9,.42)*rim*.55;
    c=mix(c,steel,uDoom);
  }
  return mix(c,c*uTint*1.15,uTintAmt*(.35+.65*clamp(key+strip+rim,0.,1.)));
}
float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uScale;
  vec2 q=p-uC;float l=length(q);
  vec3 col=vec3(0.);float a=0.;vec3 fx=mix(vec3(1.),vec3(.09,.11,.13),uLight); // effets : lumière sur fond sombre, encre sur fond clair
  // limaille de fer : courts traits alignés sur le champ (radial autour du cœur), qui se dressent avec le son
  if(uField>0.){
    float rr=l/uB;float band=smoothstep(1.12,1.35,rr)*(1.-smoothstep(1.9,2.9,rr));
    if(band>0.){float an=atan(q.y,q.x)/TAU*150.;float ci=floor(an),cr=floor(rr*14.);float hv=hsh(vec2(ci,cr));
      float len=.25+.55*hv+uLevel*.6;float across=abs(fract(an)-.5);float along=abs(fract(rr*14.+hv*.3)-.5);
      float m=(1.-smoothstep(.06,.16,across))*(1.-smoothstep(len*.5-.08,len*.5,along))*step(.42,hv);
      a+=m*band*uField*(.05+.1*uLevel);col+=fx*(m*band*uField*(.05+.1*uLevel));}
  }
  if(uRipple>0.&&l>uB){float k=(l-uB)/uB;float w=pow(.5+.5*sin((l-uB)*.11-uTime*3.8),38.)*exp(-k*1.6)*uRipple*.22;col+=fx*w;a+=w;}
  if(l<uBound){
    float d=field(p);
    if(d<uB*.7){
      float e=.75;vec2 g=vec2(field(p+vec2(e,0.))-d,field(p+vec2(0.,e))-d)/e;float gl=clamp(length(g),.5,4.);
      float sd=d/gl;
      float bev=uB*mix(.95,.06,smoothstep(uB*1.05,uB*1.45,l));float x=clamp(-sd/bev,0.,1.);float hgt=sqrt(max(1.-(1.-x)*(1.-x),0.));
      float dh=(1.-x)/max(hgt,.05)/bev;vec3 n=normalize(vec3(g/gl*dh*bev*.9,1.));
      vec3 r=reflect(vec3(0.,0.,-1.),n);
      vec3 c=env(r,n);
      c*=mix(.9,.8,uLight)+mix(.1,.2,uLight)*smoothstep(0.,.5,x);
      c=mix(c,c*vec3(1.,.55,.5),uErr*.5);
      float aa=clamp(.5-sd*uScale,0.,1.);
      col=mix(col,c,aa);a=mix(a,1.,aa);
      float glow=exp(-max(sd,0.)/(uB*mix(.22,.12,uLight)))*(1.-aa)*mix(.15,.09,uLight);col+=fx*glow*mix(vec3(1.),uTint,uTintAmt*(1.-uLight));a+=glow;
    }
  }
  a=clamp(a*uAlpha,0.,1.);col*=uAlpha;
  o=vec4(min(col,vec3(1.)),a);
}`;

export class FerroRenderer {
  /** Retourne un moteur prêt, ou null (pas de WebGL2, shader refusé…) : l'onde passe alors en Canvas 2D. */
  static create(canvas) {
    if (!canvas?.getContext || globalThis.GENIS_NO_WEBGL) return null;
    let gl = null; try { gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }); } catch {}
    if (!gl || !globalThis.WebGL2RenderingContext || !(gl instanceof globalThis.WebGL2RenderingContext)) return null; canvas.__glTried = true;
    try { const r = new FerroRenderer(canvas, gl); return r.ok ? r : null; } catch (e) { console.warn('[onde] WebGL2 indisponible, repli Canvas 2D', e); return null; }
  }
  constructor(canvas, gl) {
    this.c = canvas; this.g = gl; this.ok = false;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (gl.getShaderParameter(s, gl.COMPILE_STATUS) !== true) { console.warn('[onde]', gl.getShaderInfoLog(s)); return null; } return s; };
    const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS); if (!vs || !fs) return;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr); if (gl.getProgramParameter(pr, gl.LINK_STATUS) !== true) return;
    this.p = pr; gl.useProgram(pr);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); // état d'attributs propre à ce rendu : le moteur d'hologramme (holo.js) partage le contexte
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; for (const n of ['uRes', 'uScale', 'uC', 'uB', 'uDisp', 'uRot', 'uSpike', 'uSpikeK', 'uSpikePh', 'uSpikeIdle', 'uN', 'uNode', 'uE', 'uEdge', 'uEdgeP', 'uTime', 'uAlpha', 'uTint', 'uTintAmt', 'uLevel', 'uField', 'uRipple', 'uK', 'uBound', 'uErr', 'uLight', 'uDoom']) this.u[n] = gl.getUniformLocation(pr, n);
    this.disp = new Float32Array(64); this.node = new Float32Array(NN * 4); this.edge = new Float32Array(MAXE * 4); this.edgeP = new Float32Array(MAXE * 4);
    this.tint = [1, 1, 1]; this.tintAmt = 0; this.err = 0;
    canvas.addEventListener?.('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener?.('webglcontextrestored', () => { const r = new FerroRenderer(canvas, gl); if (r.ok) Object.assign(this, r, { lost: false }); });
    gl.clearColor(0, 0, 0, 0); this.ok = true;
  }
  render(w, { cx, cy, base }, alpha) {
    const gl = this.g, u = this.u; if (this.lost) return;
    const W = this.c.width, H = this.c.height, s = w.scale || 1, R = w.r, n = R.length;
    for (let i = 0; i < 64; i++) { const f = i / 64 * n, k = Math.floor(f), t = f - k; this.disp[i] = R[k % n] * (1 - t) + R[(k + 1) % n] * t; }
    // nœuds et filaments, en px CSS
    let nn = 0, far = base * 1.5;
    for (let i = 0; i < NN; i++) { const r = w.nr[i] * base; if (r < 0.5) continue; const x = cx + w.nx[i] * base, y = cy + w.ny[i] * base; this.node.set([x, y, r, w.nact[i]], nn * 4); nn++; far = Math.max(far, Math.hypot(x - cx, y - cy) + r); }
    let ne = 0; const P = i => (i < 0 ? [cx, cy] : [cx + w.nx[i] * base, cy + w.ny[i] * base]);
    for (const [a, b, wd, act = 0, dir = 1] of w.edges) {
      if (ne >= MAXE) break; if ((a >= 0 && w.nr[a] * base < 0.5) || w.nr[b] * base < 0.5) continue;
      const A = P(a), B = P(b), speed = w.reduced ? 0 : (0.35 + act * 0.55) * dir;
      this.edge.set([A[0], A[1], B[0], B[1]], ne * 4); this.edgeP.set([Math.max(0.8, wd * base * (0.7 + 0.3 * Math.min(1, w.nr[b] / 0.06))), ((a + 1) * 0.37 + b * 0.61) % 1, speed, act], ne * 4); ne++;
    }
    const T = w.theme === 'doom' ? TINT_DOOM : TINT, st = w.state, target = T[st] || (w.micOn && st === 'idle' ? T.listening : null), k = 0.08;
    this.tintAmt += ((target ? (st === 'listening' || st === 'idle' ? 0.45 : 0.8) : 0) - this.tintAmt) * k; if (target) this.tint = target;
    this.err += ((st === 'error' ? 1 : 0) - this.err) * k;
    const speaking = st === 'speaking' || st === 'listening';
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(this.p); gl.bindVertexArray(this.vao);
    gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uScale, s); gl.uniform2f(u.uC, cx, cy); gl.uniform1f(u.uB, base); gl.uniform4fv(u.uDisp, this.disp); gl.uniform1f(u.uRot, w.rotNow || 0);
    gl.uniform1f(u.uSpike, speaking ? 1.6 : st === 'thinking' ? 0.5 : 0.9); gl.uniform1f(u.uSpikeK, w.compact ? 18 : 26); gl.uniform1f(u.uSpikePh, w.reduced ? 0 : w.time * 0.35); gl.uniform1f(u.uSpikeIdle, w.micOn || st !== 'idle' ? 0.025 : 0.012);
    gl.uniform1i(u.uN, nn); gl.uniform4fv(u.uNode, this.node); gl.uniform1i(u.uE, ne); gl.uniform4fv(u.uEdge, this.edge); gl.uniform4fv(u.uEdgeP, this.edgeP);
    gl.uniform1f(u.uTime, w.time); gl.uniform1f(u.uAlpha, alpha); gl.uniform3f(u.uTint, ...this.tint); gl.uniform1f(u.uTintAmt, this.tintAmt); gl.uniform1f(u.uLevel, Math.min(1, w.level * 1.6));
    gl.uniform1f(u.uField, w.compact ? 0.6 : st === 'idle' && !w.micOn ? 0.55 : 1); gl.uniform1f(u.uRipple, w.reduced ? 0 : speaking ? Math.min(1, 0.25 + w.level * 2) : st === 'confirm' ? 0.35 : 0);
    gl.uniform1f(u.uK, base * 0.2); gl.uniform1f(u.uBound, far + base * 0.8); gl.uniform1f(u.uErr, this.err); gl.uniform1f(u.uLight, w.theme === 'light' ? 1 : 0); gl.uniform1f(u.uDoom, w.theme === 'doom' ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  dispose() { try { this.g.getExtension('WEBGL_lose_context')?.loseContext(); } catch {} }
}
