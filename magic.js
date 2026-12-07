/* G.E.N.I.S — rendu WebGL2 du thème Doom : la magie de Fatalis.
   La matière n'est plus un métal liquide mais une énergie mystique verte, comme la boule d'énergie qui flambe dans la paume du Docteur Fatalis :
     · un cœur de plasma vert (bruit fractal déformé, flammes qui se dressent avec le son) ;
     · des tentacules d'énergie qui jaillissent de la sphère ;
     · des cercles de runes de type nordique qui tournent en sens inverse, et un hexagramme gravé ;
     · des taches d'encre noire dans l'énergie, clin d'œil au « Kirby Krackle » ;
     · le réseau neuronal (nœuds et actions en cours) devient des éclairs d'énergie reliant des feux follets ;
     · des braises vertes qui s'élèvent. L'erreur passe à la magie rouge (l'autre couleur de Fatalis), la confirmation à l'or.
   Un seul triangle plein écran ; tout est calculé dans le fragment shader (aucune texture, aucun fichier externe).
   La simulation (états, spectre, nœuds, actions en cours) vient de waveform.js : seul le dessin change. Partage le contexte WebGL2 de ferrofluid.js. */

const NN = 16, MAXE = 28;
/** Palettes [sombre, vive, éclat] : vert (base), or (confirmation), rouge (erreur). */
export const PAL_DOOM = { base: [[0.0, 0.34, 0.1], [0.14, 1, 0.42], [0.84, 1, 0.78]], confirm: [[0.36, 0.26, 0.02], [1, 0.8, 0.28], [1, 0.97, 0.8]], error: [[0.4, 0.02, 0.02], [1, 0.2, 0.14], [1, 0.82, 0.72]] };

const VS = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FS = `#version 300 es
precision highp float;out vec4 o;
uniform vec2 uRes;uniform vec2 uC;uniform float uScale,uB,uTime,uSpin,uAlpha,uLevel,uAct,uThink,uShrink,uMotion,uRot,uConf;uniform int uOct;
uniform vec4 uDisp[16];uniform vec3 uC0,uC1,uC2;
uniform int uN;uniform vec4 uNode[${NN}];uniform int uE;uniform vec4 uEdge[${MAXE}];uniform vec4 uEdgeP[${MAXE}];
const float TAU=6.2831853,PI=3.1415927;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){if(i>=uOct)break;v+=a*vn(p);p=p*2.03+vec2(17.1,9.7);a*=.5;}return v;}
float dsamp(int i){vec4 v=uDisp[(i>>2)&15];int c=i&3;return c==0?v.x:c==1?v.y:c==2?v.z:v.w;}
float disp(float a){float u=fract((a-uRot)/TAU)*64.;int i=int(floor(u));float f=fract(u);f=f*f*(3.-2.*f);return mix(dsamp(i),dsamp((i+1)&63),f);}
float sdSeg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
/* rune de type nordique : une hampe et jusqu'à deux branches obliques, tirées de l'identifiant de la cellule */
float rune(vec2 u,float id){
  float h1=h21(vec2(id,3.7)),h2=h21(vec2(id,8.1)),h3=h21(vec2(id,1.9)),h4=h21(vec2(id,6.3)),h5=h21(vec2(id,2.2));
  float d=sdSeg(u,vec2(0.,-.9),vec2(0.,.9));
  float s1=h1>.5?1.:-1.;d=min(d,sdSeg(u,vec2(0.,mix(.9,.15,h2)),vec2(s1*.72,mix(.3,.95,h3))));
  if(h4>.35){float s2=h5>.5?1.:-1.;d=min(d,sdSeg(u,vec2(0.,mix(-.1,-.85,h2)),vec2(s2*.72,mix(-.95,-.3,h3))));}
  if(h3>.78)d=min(d,sdSeg(u,vec2(-.55,-.1),vec2(.55,.1)));
  return d;
}
/* anneau de runes : bande d'épaisseur th autour du rayon r, n cellules, rot = rotation en cellules ; retourne l'intensité */
float runeRing(float l,float a,float r,float th,float rot,float seed,float px){
  float v=(l-r)/th;if(abs(v)>.62)return 0.;
  float n=floor(TAU*r/(th*.92));float cell=a/TAU*n+rot;float id=floor(cell)+seed;float ux=fract(cell)*2.-1.;
  float aw=TAU*r/n/th;vec2 u=vec2(ux*aw*.8,v*2.);
  float d=rune(u,mod(id,n)+seed*13.);
  float on=smoothstep(.0,.35,disp(a)*3.+uAct*.5+.22+.3*h21(vec2(id,seed)));
  float fl=.55+.45*sin(uTime*(.7+h21(vec2(id,seed+4.))*2.2)+h21(vec2(id,seed))*30.);
  float g=exp(-pow(d/.15,2.))*(.5+.6*on*fl)+exp(-pow(d/.4,2.))*.12*on;
  float edge=exp(-pow((abs(v)-.5)*th/px/1.1,2.))*.5;
  return (g*smoothstep(.62,.45,abs(v))+edge)*(.55+.45*smoothstep(0.,1.,uAct+.35));
}
vec3 ramp(float x){vec3 c=mix(uC0,uC1,smoothstep(0.,.55,x));return mix(c,uC2,smoothstep(.6,1.15,x));}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uScale;float ub=uB*.8;vec2 q=(p-uC)/ub;float l=length(q);float a=atan(q.y,q.x);float px=1./ub;float t=uTime*uMotion;
  float act=clamp(uAct,0.,1.),lvl=uLevel;vec3 col=vec3(0.);
  float R0=(.72-.12*uShrink+.06*uThink)*(1.+lvl*.14);float sp=max(disp(a),0.)*(.45+act);
  /* halo ambiant */
  col+=uC0*exp(-l*l*.55)*(.5+.5*act)+uC1*exp(-pow(l/1.9,2.))*.05*(.4+act);
  /* sphère de plasma et flammes */
  if(l<R0+1.9){
    vec2 w1=vec2(fbm(q*2.3+vec2(0.,-t*.35)),fbm(q*2.3+vec2(5.2,1.3)+vec2(t*.22,0.)));
    float nz=fbm(q*2.7+(w1-.5)*1.7+vec2(0.,-t*.55));
    float body=smoothstep(R0+.2,R0-.38,l+(nz-.5)*.5);
    float fr=max(l-(R0+sp*.95),0.);float flame=pow(nz,1.6)*exp(-fr*3.4)*smoothstep(R0*.7,R0+.1,l)*1.25;
    float x=(body*(.4+nz*.7)+flame*.9+exp(-l*l/(.035+.03*act))*.55+exp(-pow(l/(R0*.55),2.))*.12)*.92;
    /* taches d'encre noire (Kirby Krackle) dans l'énergie périphérique */
    vec2 kp=q*8.+vec2(0.,-t*.12);vec2 ki=floor(kp),kf=fract(kp)-.5-(vec2(h21(ki+1.3),h21(ki+7.7))-.5)*.5;
    float kr=.12+.3*h21(ki+3.1),kb=smoothstep(.05,-.05,length(kf)-kr)*step(.5,h21(ki+9.4));
    x*=1.-kb*.92*smoothstep(R0*.5,R0*1.05,l)*smoothstep(R0+.9,R0*.8,l);
    col+=ramp(x)*clamp(x,0.,1.3)*1.25;
  }
  /* tentacules d'énergie */
  for(int i=0;i<7;i++){
    float fi=float(i);float ai=fi/7.*TAU+sin(t*.3+fi*2.1)*.35+uSpin*.18;
    float len=.9+act*1.5+max(disp(ai),0.)*1.4;
    float off=sin(l*4.5-t*1.9+fi*1.7)*.2*(l-R0)+sin(l*9.-t*2.7+fi)*.05*(l-R0);
    float da=mod(a-ai-off+PI,TAU)-PI;float d=da*l;
    float fade=smoothstep(R0*.85,R0+.1,l)*pow(clamp(1.-(l-R0)/len,0.,1.),1.4);
    float w=.012+.05*clamp(1.-(l-R0)/len,0.,1.);
    col+=ramp(.7)*exp(-pow(d/w,2.))*fade*(.35+act*.9)+uC1*exp(-pow(d/(w*4.),2.))*fade*.08;
  }
  /* hexagramme gravé et cercles de runes */
  { float rt=1.02,rg=uSpin*.12;vec2 v0=rt*vec2(cos(rg),sin(rg));float d=9.;
    for(int i=0;i<3;i++){float a0=rg+float(i)*TAU/3.,a1=rg+float(i+1)*TAU/3.;d=min(d,sdSeg(q,rt*vec2(cos(a0),sin(a0)),rt*vec2(cos(a1),sin(a1))));
      float b0=rg+PI/3.+float(i)*TAU/3.,b1=rg+PI/3.+float(i+1)*TAU/3.;d=min(d,sdSeg(q,rt*vec2(cos(b0),sin(b0)),rt*vec2(cos(b1),sin(b1))));}
    col+=uC1*exp(-pow(d/(1.3*px),2.))*(.3+.45*act)+uC0*exp(-pow(d/(5.*px),2.))*.25*act;
    col+=uC1*exp(-pow((l-rt)/(1.2*px),2.))*.35+uC1*exp(-pow((l-rt*1.0)/(6.*px),2.))*.04; }
  { float r1=1.28,r2=1.62,th1=.15,th2=.11;
    float g1=runeRing(l,a,r1,th1,uSpin*2.4,1.,px),g2=runeRing(l,a,r2,th2,-uSpin*1.9,5.,px);
    col+=ramp(.75+.25*h21(vec2(floor(a*9.),1.)))*(g1+g2)*(.55+.55*act);
    col+=uC1*exp(-pow((l-1.96)/(1.1*px),2.))*.28+uC1*exp(-pow((l-1.9)/(1.1*px),2.))*.18;
    float tk=fract(a/TAU*72.+uSpin*1.2);col+=uC1*exp(-pow((l-2.02)/(1.2*px),2.))*smoothstep(.12,.0,abs(tk-.5)-.38)*.3; }
  /* éclairs entre les nœuds (réseau neuronal) */
  for(int i=0;i<${MAXE};i++){
    if(i>=uE)break;vec4 e=uEdge[i],ep=uEdgeP[i];vec2 A=e.xy,B=e.zw,ab=B-A;float L=max(length(ab),1.);
    float al=dot(p-A,ab)/L,tt=clamp(al/L,0.,1.);vec2 nn=vec2(-ab.y,ab.x)/L;float pd=dot(p-A,nn);float over=max(max(-al,al-L),0.);if(abs(pd)>46.||over>46.)continue;
    float jit=(vn(vec2(tt*8.+ep.y*17.,t*7.+ep.y*5.))-.5)*(6.+ep.w*10.)*sin(PI*tt);float d=length(vec2(over,pd-jit));
    float bead=exp(-pow((tt-fract(t*abs(ep.z)*.5+ep.y))*7.,2.));
    float wd=ep.x*.4+.8;col+=ramp(.7+.3*bead)*(exp(-pow(d/wd,2.))*(.5+bead*1.5+ep.w*.5)+exp(-pow(d/(wd*5.+3.),2.))*.14*(.5+ep.w));
  }
  /* feux follets : nœuds du réseau */
  for(int i=0;i<${NN};i++){
    if(i>=uN)break;vec4 nd=uNode[i];float d=length(p-nd.xy),r=nd.z,fl=.8+.2*sin(t*5.+float(i)*2.3);
    col+=uC1*exp(-pow(d/(r*1.7+3.),2.))*(.42+nd.w*.4)*fl+ramp(.85+.2*nd.w)*exp(-pow(d/(r*.62+1.1),2.))*1.1;
  }
  /* braises vertes qui s'élèvent */
  for(int k=0;k<2;k++){
    float sc=k==0?5.5:9.;vec2 gp=q*sc+vec2(float(k)*7.3,t*(.35+float(k)*.2));vec2 gi=floor(gp),gf=fract(gp);float hh=h21(gi+float(k)*3.);
    if(hh>.9){vec2 c0=vec2(.2+.6*h21(gi+2.),.2+.6*h21(gi+5.));float d=length(gf-c0)*(1./sc)*ub;float tw=.5+.5*sin(t*3.+hh*60.);
      col+=ramp(.8)*exp(-pow(d/1.7,2.))*tw*smoothstep(.75,1.3,l)*(1.-smoothstep(2.1,3.2,l))*(.4+act);}
  }
  col*=uAlpha;col=1.-exp(-col*1.3);
  o=vec4(col,max(col.r,max(col.g,col.b)));
}`;

export class MagicRenderer {
  /** Partage le contexte WebGL2 déjà ouvert sur le canvas (ferrofluid.js). Retourne null si le shader est refusé. */
  static create(gl, canvas) { try { const r = new MagicRenderer(gl, canvas); return r.ok ? r : null; } catch (e) { console.warn('[Doom] rendu indisponible', e); return null; } }
  constructor(gl, canvas) { this.g = gl; this.c = canvas; this.ok = false; this.init(); canvas.addEventListener?.('webglcontextrestored', () => this.init()); }
  init() {
    const gl = this.g, sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (gl.getShaderParameter(s, gl.COMPILE_STATUS) !== true) { console.warn('[Doom]', gl.getShaderInfoLog(s)); return null; } return s; };
    const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS); if (!v || !f) { this.ok = false; return; }
    const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr); if (gl.getProgramParameter(pr, gl.LINK_STATUS) !== true) { console.warn('[Doom]', gl.getProgramInfoLog(pr)); this.ok = false; return; }
    this.p = pr; this.u = Object.fromEntries(['uRes', 'uC', 'uScale', 'uB', 'uTime', 'uSpin', 'uAlpha', 'uLevel', 'uAct', 'uThink', 'uShrink', 'uMotion', 'uRot', 'uConf', 'uOct', 'uDisp', 'uC0', 'uC1', 'uC2', 'uN', 'uNode', 'uE', 'uEdge', 'uEdgeP'].map(n => [n, gl.getUniformLocation(pr, n)]));
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    this.disp = new Float32Array(64); this.node = new Float32Array(NN * 4); this.edge = new Float32Array(MAXE * 4); this.edgeP = new Float32Array(MAXE * 4);
    this.pal = PAL_DOOM.base.map(c => c.slice()); this.act = 0; this.spin = 0; this.shrink = 0; this.t = null; this.ok = true;
  }
  render(w, { cx, cy, base }, alpha) {
    const gl = this.g, u = this.u; if (!this.ok || gl.isContextLost()) return;
    const W = this.c.width, H = this.c.height, s = w.scale || 1, st = w.state, t = w.time, mot = w.reduced ? 0 : 1, R = w.r, n = R.length;
    const dt = this.t == null ? 0.016 : Math.min(0.1, Math.max(0, t - this.t)); this.t = t; const k = 1 - Math.exp(-dt * 6);
    const lvl = Math.min(1, w.level * 1.6);
    const act = st === 'speaking' ? Math.min(1, 0.35 + lvl * 1.3) : st === 'listening' ? Math.min(1, 0.18 + lvl * 1.4) : st === 'thinking' ? 0.55 : st === 'understanding' ? 0.6 : st === 'error' ? 0.6 : st === 'confirm' ? 0.35 : w.micOn ? 0.1 : 0.02;
    this.act += (act - this.act) * k; this.shrink += ((st === 'understanding' ? 1 : 0) - this.shrink) * k;
    const sp = st === 'thinking' ? 1.1 : st === 'understanding' ? 1.8 : st === 'speaking' ? 0.5 + lvl * 2 : st === 'listening' ? 0.35 + lvl * 1.6 : 0.22; this.spin += dt * sp * mot;
    const target = st === 'confirm' ? PAL_DOOM.confirm : st === 'error' ? PAL_DOOM.error : PAL_DOOM.base; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) this.pal[i][j] += (target[i][j] - this.pal[i][j]) * k;
    for (let i = 0; i < 64; i++) { const f = i / 64 * n, kk = Math.floor(f), tt = f - kk; this.disp[i] = R[kk % n] * (1 - tt) + R[(kk + 1) % n] * tt; }
    let nn = 0; for (let i = 0; i < NN; i++) { const r = w.nr[i] * base; if (r < 0.5) continue; this.node.set([cx + w.nx[i] * base, cy + w.ny[i] * base, r, w.nact[i]], nn * 4); nn++; }
    let ne = 0; const P = i => (i < 0 ? [cx, cy] : [cx + w.nx[i] * base, cy + w.ny[i] * base]);
    for (const [a, b, wd, ac = 0, dir = 1] of w.edges) {
      if (ne >= MAXE) break; if ((a >= 0 && w.nr[a] * base < 0.5) || w.nr[b] * base < 0.5) continue;
      const A = P(a), B = P(b); this.edge.set([A[0], A[1], B[0], B[1]], ne * 4); this.edgeP.set([Math.max(0.8, wd * base * 0.7), ((a + 1) * 0.37 + b * 0.61) % 1, (0.35 + ac * 0.55) * dir, ac], ne * 4); ne++;
    }
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(this.p); gl.bindVertexArray(this.vao);
    gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uC, cx, cy); gl.uniform1f(u.uScale, s); gl.uniform1f(u.uB, base); gl.uniform1f(u.uTime, t); gl.uniform1f(u.uSpin, this.spin); gl.uniform1f(u.uAlpha, alpha);
    gl.uniform1f(u.uLevel, lvl); gl.uniform1f(u.uAct, this.act); gl.uniform1f(u.uThink, st === 'thinking' ? 1 : 0); gl.uniform1f(u.uShrink, this.shrink); gl.uniform1f(u.uMotion, mot); gl.uniform1f(u.uRot, w.rotNow || 0); gl.uniform1f(u.uConf, st === 'confirm' ? 1 : 0);
    gl.uniform1i(u.uOct, w.low ? 3 : 5); gl.uniform4fv(u.uDisp, this.disp); gl.uniform3fv(u.uC0, this.pal[0]); gl.uniform3fv(u.uC1, this.pal[1]); gl.uniform3fv(u.uC2, this.pal[2]);
    gl.uniform1i(u.uN, nn); gl.uniform4fv(u.uNode, this.node); gl.uniform1i(u.uE, ne); gl.uniform4fv(u.uEdge, this.edge); gl.uniform4fv(u.uEdgeP, this.edgeP);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  }
  dispose() { /* le contexte est libéré par ferrofluid.js */ }
}
