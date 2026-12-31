/* เครื่องล้างฟิล์ม: WebGL2 — เลนส์ → ชัตเตอร์ช้า → แสงฟุ้ง → เนื้อฟิล์ม */
import { FILMS, LENSES, FILTERS, CAMERAS, RATIOS, by } from './data.js';

const VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
const H = `#version 300 es
precision highp float; precision highp int; in vec2 v; out vec4 o;
vec3 lin(vec3 c){ return pow(max(c,0.),vec3(2.2)); }
`;
const LENS = H + `
uniform sampler2D uSrc; uniform vec2 uScale,uOff,uFocus,uJit;
uniform float uMir,uAsp,uBar,uCA,uEdge,uSwirl,uTilt,uDof,uFish,uPrism;
vec2 S(vec2 q){ vec2 u=vec2(q.x/uAsp*uMir,q.y); return u*uScale+.5+uOff+uJit; }
vec3 one(vec2 q,float rn){
  if(uCA==0.) return texture(uSrc,S(q)).rgb;
  float k=uCA*rn*rn;
  return vec3(texture(uSrc,S(q*(1.-k))).r, texture(uSrc,S(q)).g, texture(uSrc,S(q*(1.+k))).b);
}
vec3 full(vec2 q0){
  float rm=length(vec2(uAsp,1.))*.5; vec2 q=q0; float mask=1.;
  if(uFish>0.){
    float hr=min(uAsp,1.)*.5; float r=length(q)/(hr*.97);
    mask=1.-smoothstep(.985,1.,r); if(r>1.02) return vec3(0.);
    q=normalize(q+1e-6)*tan(r*1.22)/tan(1.22)*hr*1.3;
  } else if(uBar!=0.){ float r=length(q)/rm; q*=(1.+uBar*r*r)/(1.+uBar); }
  float rn=length(q)/rm;
  float b=uDof*smoothstep(.12,.72,length(q-uFocus))+uEdge*rn*rn*rn+uTilt*smoothstep(.09,.42,abs(q.y-uFocus.y));
  if(b<.0007) return one(q,rn)*mask;
  vec2 rd=normalize(q+1e-5), tg=vec2(-rd.y,rd.x); vec3 c=vec3(0.); float w=0.;
  for(int i=0;i<24;i++){
    float fi=float(i); float r=sqrt((fi+.5)/24.)*b, a=fi*2.399963;
    vec2 e=r*vec2(cos(a),sin(a));
    if(uSwirl>0.) e=mix(e, rd*e.x*.3+tg*e.y*1.7, uSwirl*smoothstep(.15,.6,rn));
    vec3 s=one(q+e,rn); float l=dot(s,vec3(.33)); float k=1.+4.*l*l*l*l; c+=s*k; w+=k;
  }
  return c/w*mask;
}
void main(){
  vec2 q=(v-.5)*vec2(uAsp,1.); vec3 c=full(q);
  if(uPrism>0.){ vec3 a=full(q+vec2(.11,.05)), b=full(q-vec2(.12,.03));
    float k=smoothstep(.02,.4,length(q-uFocus)); c=mix(c, c*.45+a*vec3(.42,.2,.18)+b*vec3(.13,.35,.37), k); }
  o=vec4(c,1.);
}`;
const ACC = H + `uniform sampler2D uA,uB; uniform float uK; void main(){ o=vec4(mix(texture(uB,v).rgb,texture(uA,v).rgb,uK),1.); }`;
const BRIGHT = H + `uniform sampler2D uA; uniform float uGainE,uThr; uniform vec2 uPx;
void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 d=vec2(float(i%2)*2.-1.,float(i/2)*2.-1.); vec3 s=lin(texture(uA,v+d*uPx).rgb)*uGainE; float l=max(s.r,max(s.g,s.b)); c+=min(s,3.)*smoothstep(uThr,uThr+.5,l);} o=vec4(c*.25,1.); }`;
const BLUR = H + `uniform sampler2D uA; uniform vec2 uDir;
void main(){ vec3 c=vec3(0.); float w=0.; for(int i=-7;i<=7;i++){ float f=float(i); float k=exp(-f*f/18.); c+=texture(uA,v+uDir*f).rgb*k; w+=k; } o=vec4(c/w,1.); }`;
const FILM = H + `
uniform sampler2D uA,uB1,uB2,uOv; uniform vec2 uRes; uniform mat3 uMat;
uniform vec3 uWB,uTint,uGrad,uGain,uGam,uLift,uSh,uHi;
uniform float uGainE,uHal,uSoft,uMist,uStar,uStreak,uVig,uFlash,uPol,uBW,uCon,uSat,uFade,uStr,uGrain,uGS,uLeak,uSeed,uT,uDust,uCine,uVhs,uHasOv,uBalance,uUserCon,uUserSat;
uint h(uint x){ x^=x>>16; x*=0x7feb352dU; x^=x>>15; x*=0x846ca68bU; x^=x>>16; return x; }
float rnd(ivec2 p,int s){ return float(h(uint(p.x)+h(uint(p.y)+h(uint(s)))))/4294967295.; }
float vn(vec2 p,int s){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(rnd(i,s),rnd(i+ivec2(1,0),s),f.x),mix(rnd(i+ivec2(0,1),s),rnd(i+ivec2(1,1),s),f.x),f.y); }
vec3 get(vec2 u){
  if(uVhs==0.) return texture(uA,u).rgb;
  float ln=floor(u.y*240.); int ts=int(uT*30.);
  u.x+=(rnd(ivec2(int(ln),0),ts)-.5)*.0022; float bar=smoothstep(.03,0.,u.y); u.x+=bar*(vn(vec2(ln*.3,uT*20.),3)-.5)*.12;
  vec3 c=texture(uA,u).rgb, s=vec3(0.); for(int i=0;i<6;i++) s+=texture(uA,u-vec2(float(i)*.0032-.003,0.)).rgb; s/=6.;
  float l=dot(c,vec3(.3,.59,.11)), sl=dot(s,vec3(.3,.59,.11)); c=l+(s-sl)*1.15;
  return c;
}
uniform sampler2D uLk; uniform vec2 uLk0,uLk1; uniform float uLkM;
vec3 leak(vec2 u){ /* ลายแสงรั่วอยู่ในพิกัดของทั้งกรอบ ภาพเป็นแค่ช่องหนึ่งในนั้น; uLkM = ความเร็วที่แสงไหวในวิดีโอ */
  float p=1.; if(uLkM>0.){ float t=uT*uLkM; u+=vec2(vn(vec2(t*1.3,1.),5)-.5,vn(vec2(t*1.7,4.),6)-.5)*.3; p=.62+.65*vn(vec2(t*2.2,9.),7); }
  vec3 l=texture(uLk,uLk0+u*uLk1).rgb; return uLkM>0.?1.-pow(1.-min(l,.9961),vec3(p)):l;
}
void main(){
  float asp=uRes.x/uRes.y; vec2 q=(v-.5)*vec2(asp,1.); float rm=length(vec2(asp,1.))*.5, rn=length(q)/rm;
  vec3 src=get(v); vec3 c=lin(src)*uGainE*uWB;
  vec3 b1=texture(uB1,v).rgb, b2=texture(uB2,v).rgb;
  c*=1.+uFlash*(1.5*exp(-rn*rn*4.)-.55);
  if(uPol>0.){ float l=dot(c,vec3(.3,.59,.11)); c=max(mix(vec3(l),c,1.32),0.); float sky=smoothstep(0.,.35,c.b-c.r); c*=1.-.38*sky; }
  c*=uTint; c*=exp2(uGrad*2.*smoothstep(.35,1.,v.y));
  if(uSoft+uMist>0.){ float m=uSoft+uMist; c=mix(c,max(c,b2*1.1),.35*m)+b2*.5*m+b1*.18*m; }
  c+=b1*vec3(1.,.17,.03)*uHal*1.9+b2*vec3(1.,.15,.03)*uHal*.4;
  if(uStreak>0.){ vec3 s=vec3(0.); float w=0.; for(int i=-14;i<=14;i++){ float f=float(i); float k=exp(-abs(f)*.17); s+=texture(uB1,v+vec2(f*.022,0.)).rgb*k; w+=k; } float l=dot(s/w,vec3(.33)); c+=vec3(.12,.38,1.)*l*7.; }
  if(uStar>0.){ vec3 s=vec3(0.); for(int d=0;d<4;d++){ float a=.42+float(d)*1.5708; vec2 e=vec2(cos(a)/asp,sin(a)); for(int i=1;i<14;i++){ float f=float(i); s+=texture(uB1,v+e*f*.0095).rgb*exp(-f*.24); } } c+=s*.45; }
  c*=1.-uVig*smoothstep(.25,1.12,rn);
  vec3 neutral=pow(clamp(c,0.,1.),vec3(1./2.2));
  vec3 f=max(uMat*c,0.)*exp2(uBalance);
  f=mix(f, .72+.28*(1.-exp(-(f-.72)/.28)), step(.72,f));
  vec3 x=pow(clamp(f,0.,1.),vec3(1./2.2));
  x=pow(x,uGam);
  x=uCon>=0.? mix(x,x*x*(3.-2.*x),uCon) : .5+(x-.5)*(1.+uCon);
  float L=dot(x,vec3(.3,.59,.11)); x=L+(x-L)*uSat;
  x=uLift+x*(uGain-uLift);
  x+=uSh*(1.-L)*(1.-L)*1.6+uHi*L*1.3;
  x=mix(neutral,x,uStr);
  x=uUserCon>=0.? mix(x,smoothstep(0.,1.,x),uUserCon) : .5+(x-.5)*(1.+uUserCon*.7);
  L=dot(x,vec3(.3,.59,.11)); x=L+(x-L)*uUserSat;
  x=mix(x, x*.78+vec3(.15,.145,.155), uFade);
  if(uLeak>0.){ vec3 l=clamp(leak(v)*uLeak,0.,1.); x=1.-(1.-clamp(x,0.,1.))*(1.-l); }
  if(uHasOv>0.){ vec4 t=texture(uOv,v); x=mix(x,t.rgb,t.a); }
  float lg=max(uRes.x,uRes.y); int ts=int(uT*(uCine>0.?18.:24.))+int(uSeed*777.);
  if(uDust>0.){
    vec2 g=v*vec2(asp,1.)*9.; ivec2 gi=ivec2(floor(g)); float r=rnd(gi,ts);
    if(r<uDust*(uCine>0.?.09:.24)){ vec2 cc=vec2(rnd(gi,ts+1),rnd(gi,ts+2))*.7+.15; vec2 dd=fract(g)-cc; float an=rnd(gi,ts+3)*6.28; dd=mat2(cos(an),-sin(an),sin(an),cos(an))*dd; dd.y+=dd.x*dd.x*3.;
      float hair=step(.6,rnd(gi,ts+5)); float sz=.012+.03*rnd(gi,ts+4); float m=hair>0.? smoothstep(.012,.004,abs(dd.y))*smoothstep(.2,.14,abs(dd.x)) : smoothstep(sz,sz*.5,length(dd));
      x=mix(x, vec3(rnd(gi,ts+6)<.7?.95:.06), m*.75); }
    if(uCine>0.){ for(int i=0;i<3;i++){ float px=rnd(ivec2(i,9),ts/7); float on=step(rnd(ivec2(i,8),ts/7),uDust*.55); float m=smoothstep(.0014,.0003,abs(v.x-px+(vn(vec2(v.y*3.,uT),i)-.5)*.004)); x=mix(x,vec3(.85,.8,.7),m*on*.4); } }
  }
  if(uCine>0.) x*=1.+(rnd(ivec2(2,2),ts)-.5)*.09;
  if(uGrain>0.){ float sc=max(1.,lg/1250.)*uGS; vec2 gp=gl_FragCoord.xy/sc; float n=vn(gp,ts)*.6+vn(gp*1.9+17.,ts+3)*.4-.5; 
    vec3 cn=vec3(vn(gp*.8,ts+11),vn(gp*.8,ts+12),vn(gp*.8,ts+13))-.5; float LL=clamp(dot(x,vec3(.33)),0.,1.); float a=uGrain*(.12+.75*sqrt(LL)*(1.-LL)+.05);
    x+=(n+cn*(1.-uBW)*.35)*a*.62; }
  if(uVhs>0.){ x*=.94+.06*sin(v.y*uRes.y*3.14159*min(1.,480./uRes.y)*1.); x+=(rnd(ivec2(gl_FragCoord.xy/max(1.,lg/900.)),ts)-.5)*.055; }
  o=vec4(clamp(x,0.,1.),1.);
}`;

export class Engine {
  constructor(canvas) {
    this.cv = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { alpha:false, antialias:false, preserveDrawingBuffer:true, powerPreference:'high-performance' });
    if (!gl) throw new Error('webgl2');
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); });
    this.init();
  }
  init() {
    const gl = this.gl;
    this.hf = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.P = {}; this.T = {}; this.ovKey = null; this.size = '';
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    for (const [k, fs] of Object.entries({ lens:LENS, acc:ACC, bright:BRIGHT, blur:BLUR, film:FILM })) {
      const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, VS), b = sh(gl.FRAGMENT_SHADER, fs);
      gl.attachShader(p, a); gl.attachShader(p, b); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(k + ': ' + gl.getShaderInfoLog(b) + gl.getProgramInfoLog(p));
      this.P[k] = { p, u:{} };
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.src = this.tex(gl.MIRRORED_REPEAT); this.ov = this.tex(gl.CLAMP_TO_EDGE); this.lk = this.tex(gl.CLAMP_TO_EDGE); this.lkKey = null;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  }
  tex(wrap) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, x] of [[gl.TEXTURE_WRAP_S, wrap],[gl.TEXTURE_WRAP_T, wrap],[gl.TEXTURE_MIN_FILTER, gl.LINEAR],[gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
    return t;
  }
  target(name, w, h) {
    const gl = this.gl, old = this.T[name];
    if (old && old.w === w && old.h === h) return old;
    if (old) { gl.deleteTexture(old.t); gl.deleteFramebuffer(old.f); }
    const t = this.tex(gl.CLAMP_TO_EDGE);
    if (this.hf) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return this.T[name] = { t, f, w, h };
  }
  pass(prog, out, tex, uni) {
    const gl = this.gl, P = this.P[prog]; gl.useProgram(P.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.f : null);
    gl.viewport(0, 0, out ? out.w : this.cv.width, out ? out.h : this.cv.height);
    const loc = n => n in P.u ? P.u[n] : (P.u[n] = gl.getUniformLocation(P.p, n));
    let i = 0;
    for (const n in tex) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[n]); gl.uniform1i(loc(n), i++); }
    for (const n in uni) { const x = uni[n], l = loc(n); if (!l) continue;
      if (typeof x === 'number') gl.uniform1f(l, x);
      else if (x.length === 2) gl.uniform2fv(l, x); else if (x.length === 3) gl.uniform3fv(l, x);
      else gl.uniformMatrix3fv(l, true, x); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /* src: video/canvas/img, k: ผลจาก look(), W×H ขนาดออก */
  render(src, k, W, H, o = {}) {
    const gl = this.gl; if (this.lost) return;
    if (this.cv.width !== W) this.cv.width = W; if (this.cv.height !== H) this.cv.height = H;
    gl.activeTexture(gl.TEXTURE0);
    if (!o.keep) { gl.bindTexture(gl.TEXTURE_2D, this.src); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); }
    if (o.overlay) { if (this.ovKey !== o.overlay.key) { gl.bindTexture(gl.TEXTURE_2D, this.ov); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, o.overlay.cv); this.ovKey = o.overlay.key; } }
    if (k.leak && this.lkKey !== k.leak.key) { gl.bindTexture(gl.TEXTURE_2D, this.lk); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, k.leak.cv); this.lkKey = k.leak.key; }
    const A = this.target('a', W, H); this.pass('lens', A, { uSrc:this.src }, { ...k.lens, uAsp: W / H });
    let img = A;
    if (o.acc && o.acc < 1) {
      const fresh = this.accSize !== W + 'x' + H; this.accSize = W + 'x' + H;
      const x = this.target(this.flip ? 'c' : 'd', W, H), y = this.target(this.flip ? 'd' : 'c', W, H); this.flip = !this.flip;
      this.pass('acc', x, { uA:A.t, uB:y.t }, { uK: fresh ? 1 : o.acc }); img = x;
    } else this.accSize = '';
    const qw = Math.max(8, W >> 2), qh = Math.max(8, H >> 2), ew = Math.max(4, W >> 3), eh = Math.max(4, H >> 3), s = .0016, a = W / H;
    const b1 = this.target('b1', qw, qh), b2 = this.target('b2', qw, qh), e1 = this.target('e1', ew, eh), e2 = this.target('e2', ew, eh);
    this.pass('bright', b1, { uA:img.t }, { uGainE:k.film.uGainE, uThr:k.thr, uPx:[1 / W, 1 / H] });
    this.pass('blur', b2, { uA:b1.t }, { uDir:[s / a, 0] }); this.pass('blur', b1, { uA:b2.t }, { uDir:[0, s] });
    this.pass('blur', e1, { uA:b1.t }, { uDir:[s * 5 / a, 0] }); this.pass('blur', e2, { uA:e1.t }, { uDir:[0, s * 5] });
    this.pass('film', null, { uA:img.t, uB1:b1.t, uB2:e2.t, uOv:this.ov, uLk:this.lk }, { ...k.film, uRes:[W, H], uHasOv: o.overlay ? 1 : 0 });
  }
}

/* ---------- แปลงค่าที่ผู้ใช้ตั้ง → ค่าในเชเดอร์ ---------- */
export const SHUTTERS = [4,2,1,1/2,1/4,1/8,1/15,1/30,1/60,1/125,1/250,1/500,1/1000];
export const evOf = s => s.man ? Math.log2(s.sh * 60) + Math.log2(s.iso / 200) - 2 * Math.log2(s.f / 5.6) + s.ev : s.ev;
export function aspect(s, sw, sh) {
  if (s.ratio === 'screen' && s.sr) return s.sr; const r = RATIOS[s.ratio]; if (!r) return sw / sh;
  const land = s.orient === 'l' || (s.orient !== 'p' && sw > sh); return land ? r : 1 / r;
}
export function crop(s, sw, sh) {
  const a = aspect(s, sw, sh), sa = sw / sh, z = s.zoom * by(LENSES, s.lens).zoom;
  const x = (sa > a ? a / sa : 1) / z, y = (sa > a ? 1 : sa / a) / z;
  return { a, scale:[x, y], off:[s.pan[0] * (1 - x) / 2, s.pan[1] * (1 - y) / 2], w: sw * x, h: sh * y };
}
export function look(s, sw, sh, c = {}) {
  const f = by(FILMS, s.film), l = by(LENSES, s.lens), g = by(FILTERS, s.filter), cam = by(CAMERAS, s.cam), cr = crop(s, sw, sh);
  const t = c.t || 0, k = (s.wb - 5500) / 4000, tn = s.tint / 100;
  const dofA = s.man ? Math.max(0, Math.min(.03, .0068 * (5.6 / s.f - 1))) : 0;
  const mist = g.mist, step = Math.floor(t * 18);
  const j = cam.cine ? [Math.sin(step * 12.9) * .0011, Math.sin(step * 7.3) * .0018] : [0, 0];
  const lk = s.leak > 0 ? leakMap(c.seed || .37, s.lk, cr.a < 1, f.bw, s.leak) : null, R = c.hole || [0, 0, 1, 1];
  const isoK = s.man ? Math.sqrt(s.iso / f.iso) : 1;
  return {
    a: cr.a, crop: cr, leak: lk, thr: mist + l.soft > 0 ? .45 : .72,
    lens: { uScale: cr.scale, uOff: cr.off, uMir: s.mirror ? -1 : 1, uJit: j, uFocus: [(s.focus[0] - .5) * cr.a, .5 - s.focus[1]],
      uBar:l.bar, uCA:l.ca, uEdge:l.edge, uSwirl:l.swirl, uTilt:l.tilt, uFish:l.fish, uPrism:g.prism, uDof: s.man ? Math.max(dofA, l.dof * Math.min(1.4, 2.8 / s.f)) : l.dof },
    film: { uMat:f.mat, uWB:[2 ** (.55 * k + .12 * tn), 2 ** (-.22 * tn), 2 ** (-.6 * k + .12 * tn)], uTint:g.tint, uGrad:g.grad, uPol:g.pol, uMist:mist, uStar:g.star,
      uGain:f.gain, uGam:f.gam, uLift:f.lift, uSh:f.sh, uHi:f.hi, uCon:f.con, uSat:f.sat, uBW: f.bw * s.str / 100, uBalance:f.base,
      uGainE: 2 ** Math.max(-7, Math.min(7, evOf(s))), uHal:f.hal * s.hal / 100, uSoft:l.soft, uStreak:l.streak,
      uVig: Math.min(1, l.vig + s.vig / 100), uFlash: c.flash ? .8 : 0, uFade:s.fade / 100, uStr:s.str / 100,
      uGrain: Math.min(2.2, f.grain * s.grain / 100 * isoK), uGS:f.gs, uLeak: s.leak > 0 ? 1 : 0, uLk0:[R[0], 1 - R[1] - R[3]], uLk1:[R[2], R[3]], uSeed:c.seed || .37, uT:t % 1000, uDust:s.dust / 100,
      uCine:cam.cine ? 1 : 0, uLkM: cam.cine ? 1 : c.move && !(s.lk in LKN) ? .55 : 0, uVhs:cam.vhs ? 1 : 0, uUserCon:s.con / 100, uUserSat:1 + s.sat / 100 }
  };
}

/* ---------- วันที่มุมภาพ / ตัวหนังสือบนจอกล้องวิดีโอ ---------- */
const SEG = { 0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcdfg' };
function digits(x, str, X, Y, h, color) {
  const w = h * .52, t = h * .11; x.fillStyle = color; x.shadowColor = color; x.shadowBlur = h * .28;
  for (const ch of str) {
    if (ch === "'") { x.fillRect(X, Y, t, h * .3); X += w * .5; continue; }
    if (ch === ' ') { X += w * .75; continue; }
    const s = SEG[ch] || '', m = Y + h / 2, R = (a, b, c, d) => x.fillRect(a, b, c, d), g = t * .35;
    if (s.includes('a')) R(X + t, Y, w - 2 * t, t); if (s.includes('g')) R(X + t, m - t / 2, w - 2 * t, t); if (s.includes('d')) R(X + t, Y + h - t, w - 2 * t, t);
    if (s.includes('f')) R(X, Y + g, t, h / 2 - g * 2); if (s.includes('b')) R(X + w - t, Y + g, t, h / 2 - g * 2);
    if (s.includes('e')) R(X, m + g, t, h / 2 - g * 2); if (s.includes('c')) R(X + w - t, m + g, t, h / 2 - g * 2);
    X += w * 1.32;
  }
}
const ovc = {};
export function overlay(slot, s, W, H, when, rec) {
  const cam = by(CAMERAS, s.cam); if (s.date === 'off' && !cam.vhs) return null;
  const d = new Date(when), p = n => String(n).padStart(2, '0');
  const st = s.date === 'off' ? '' : `'${s.date === '98' ? '98' : p(d.getFullYear() % 100)} ${d.getMonth() + 1} ${d.getDate()}`;
  const osd = cam.vhs ? `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}` : '';
  const key = [slot, W, H, st, osd, rec].join('|'); const e = ovc[slot] || (ovc[slot] = { cv: document.createElement('canvas') });
  if (e.key === key) return e; e.key = key;
  const cv = e.cv; cv.width = W; cv.height = H; const x = cv.getContext('2d'), m = Math.min(W, H);
  if (st) { const h = m * .042; let w = 0; for (const c of st) w += h * .52 * (c === "'" ? .5 : c === ' ' ? .75 : 1.32); digits(x, st, W - w - m * .06, H - h - m * .065, h, '#ff8a2b'); }
  if (cam.vhs) {
    const h = m * .055; x.font = `600 ${h}px "Anuphan", monospace`; x.fillStyle = '#fff'; x.shadowColor = '#000'; x.shadowBlur = h * .2; x.textBaseline = 'top';
    x.fillText('SP', m * .07, m * .06); x.textAlign = 'right';
    x.fillText(rec ? 'REC' : 'STBY', W - m * .07, m * .06); if (rec) { x.fillStyle = '#ff3b30'; x.beginPath(); x.arc(W - m * .07 - h * 2.6, m * .06 + h * .55, h * .28, 0, 7); x.fill(); x.fillStyle = '#fff'; }
    x.textAlign = 'left'; x.textBaseline = 'bottom';
    x.fillText(osd, m * .07, H - m * .06 - h * 1.15); x.fillText(`${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`, m * .07, H - m * .06);
  }
  return e;
}

/* ---------- ประกอบภาพคู่/สี่ และใส่ขอบ ---------- */
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
export function assemble(list) {
  if (list.length === 1) return list[0];
  const { width:w, height:h } = list[0], cols = 2, rows = Math.ceil(list.length / 2), g = Math.round(Math.max(w, h) * .014);
  const c = mk(w * cols + g, h * rows + g * (rows - 1)), x = c.getContext('2d'); x.fillStyle = '#0b0a09'; x.fillRect(0, 0, c.width, c.height);
  list.forEach((im, i) => x.drawImage(im, (i % 2) * (w + g), (i >> 1) * (h + g))); return c;
}
/* ---------- แสงรั่ว ---------- ลายเดียวใช้ทั้งในช่องมอง วิดีโอ และรูปที่ล้าง; แกน a = ตามยาวม้วน, b = ขวางม้วน */
export const FILMIC = ['film', 'contact', 'mf'];
const lkCache = new Map(), LKN = { edge:1, streak:1, corner:1, perf:1, start:1 }, LK = ['edge', 'edge', 'streak', 'corner', 'corner', 'perf', 'ray', 'ray', 'ray', 'blob', 'blob', 'arc', 'arc', 'veil', 'start'];
export function leakMap(seed, type, port, bw, amt) {
  const key = [seed.toFixed(6), type || 'auto', port ? 1 : 0, bw ? 1 : 0, amt].join('|'); if (lkCache.has(key)) return lkCache.get(key);
  let z = Math.floor(seed * 2147480000) + 11; const R = () => (z = z * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 4; i++) R();
  const G = Array.from({ length: 256 }, R), N = (x, y) => { const X = Math.floor(x), Y = Math.floor(y); let u = x - X, w = y - Y; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w); const g = (p, q) => G[((p & 15) + (q & 15) * 16)]; return (g(X, Y) * (1 - u) + g(X + 1, Y) * u) * (1 - w) + (g(X, Y + 1) * (1 - u) + g(X + 1, Y + 1) * u) * w; };
  const ker = { /* คืนค่าความแรงแสงที่จุด (a,b) */
    edge() { const f = R() < .5, o = R() * 9, g = .16 + R() * .16; return (a, b) => { const n = N(a * 2.4 + o, 1.3) * .75 + N(a * 6 + o, 7.1) * .25, d = (f ? b : 1 - b) / (.05 + g * 3.2 * n * n); return 2.3 * Math.exp(-d * 1.7); }; },
    streak() { const c = .14 + R() * .72, w = .03 + R() * .05, k = (R() - .5) * .22, o = R() * 9; return (a, b) => { const e = a - c - k * (b - .5) - (N(b * 2 + o, 3) - .5) * .1, v = .5 + .8 * N(b * 2.6 + o, 9); return 1.7 * v * Math.exp(-((e / w) ** 2)) + .55 * v * Math.exp(-((e / (w * 3.4)) ** 2)); }; },
    corner() { const f = R() < .5, g = R() < .5, o = R() * 9, s = .3 + R() * .16; return (a, b) => { const p = f ? a : 1 - a, q = g ? b : 1 - b, d = Math.hypot(p, q * .8) / (s * (.7 + .6 * N(p * 3 + o, q * 3))); return 2.6 * Math.exp(-d * d * 1.5); }; },
    perf() { const f = R() < .5, h = Array.from({ length: 10 }, () => .3 + R() * 1.1), o = R() * 9; return (a, b) => { const q = f ? b : 1 - b; let t = .5 * Math.exp(-q * 7); const i0 = Math.floor(a * 8); for (let i = i0 - 1; i <= i0 + 1; i++) { const e = a - (i + .5) / 8 - q * .1 * (N(o, 2) - .5), w = .024 + q * .085; t += 1.9 * h[i + 1] * Math.exp(-((e / w) ** 2)) * Math.exp(-q * 4.6); } return t; }; },
    start() { const f = R() < .5, c = .16 + R() * .2, o = R() * 9; return (a, b) => { const e = ((f ? a : 1 - a) - c - (N(b * 2.2 + o, 5) - .5) * .13) / .1; return 3.5 / (1 + Math.exp(e * 2.1)) + .5 * Math.exp(-Math.max(0, e) * .5); }; },
    /* สี่ทรงนี้ใช้เฉพาะตอนสุ่ม: วางที่ไหน เอียงเท่าไรก็ได้ */
    ray() { const p = R(), q = R(), h = R() * Math.PI, C = Math.cos(h), Z = Math.sin(h), w1 = .015 + R() * .05, w2 = .08 + R() * .28, o = R() * 9; return (a, b) => { const e = (a - p) * C + (b - q) * Z, l = (b - q) * C - (a - p) * Z, w = e < 0 ? w1 : w2; return 2.1 * (.35 + N(l * 2 + o, 4)) * Math.exp(-((e / w) ** 2)); }; },
    blob() { const p = R(), q = R(), h = R() * 3.1, C = Math.cos(h), Z = Math.sin(h), s = .1 + R() * .22, k = 1 + R() * 2.2, o = R() * 9; return (a, b) => { const x = (a - p) * C + (b - q) * Z, y = (b - q) * C - (a - p) * Z, d = Math.hypot(x / k, y) / (s * (.6 + .8 * N(a * 3 + o, b * 3))); return 2 * Math.exp(-d * d * 1.3); }; },
    arc() { const h = R() * 6.3, far = .7 + R() * .9, p = .5 + Math.cos(h) * far, q = .5 + Math.sin(h) * far, rad = far + (R() - .5) * .7, w = .025 + R() * .09, o = R() * 9; return (a, b) => { const e = Math.hypot(a - p, b - q) - rad, v = .3 + N(a * 2.5 + o, b * 2.5); return 1.8 * v * Math.exp(-((e / w) ** 2)) + .5 * v * Math.exp(-((e / (w * 3)) ** 2)); }; },
    veil() { const h = R() * 6.3, C = Math.cos(h), Z = Math.sin(h), o = R() * 9; return (a, b) => { const e = (a - .5) * C + (b - .5) * Z + .5; return 1.9 * Math.max(0, e) ** 2 * (.25 + 1.1 * N(a * 2 + o, b * 2)); }; } };
  const pick = []; let holes = false, warp = 0, gain = 1, kg = .62, kb = .13;
  if (LKN[type]) pick.push(ker[type]());
  else { /* สุ่มจริง: 1–3 จุดซ้อนกัน คนละทรง คนละความแรง บิดรูป และสีคนละอุณหภูมิ */
    const many = R(), count = many < .45 ? 1 : many < .85 ? 2 : 3; for (let i = 0; i < count; i++) { const nm = LK[Math.floor(R() * (LK.length - (i ? 1 : 0)))], f = ker[nm](), k = i ? .3 + R() * .6 : .75 + R() * .55; pick.push((a, b) => f(a, b) * k); if (nm === 'perf') holes = true; }
    warp = holes ? 0 : R() * .09; gain = .6 + R() * .8; const h = R(); [kg, kb] = h < .25 ? [.3, .05] : h < .65 ? [.6, .12] : h < .9 ? [.88, .15] : [.46, .3]; kg *= .85 + R() * .3; }
  const n = 192, cv = mk(n, n), x = cv.getContext('2d'), D = x.createImageData(n, n), d = D.data;
  const T = new Float32Array(n * n); let top = 0, cover = 0;
  for (let y = 0, i = 0; y < n; y++) for (let q = 0; q < n; q++, i++) { const u = (q + .5) / n, w = (y + .5) / n; let a = port ? w : u, b = port ? u : w, t = 0; if (warp) { const a0 = a; a += (N(a * 3 + 2, b * 3 + 5) - .5) * warp; b += (N(a0 * 3 + 8, b * 3 + 1) - .5) * warp; }
    for (const f of pick) t += f(a, b); T[i] = t = Math.max(0, t - .015) * gain; if (t > top) top = t; cover += 1 - Math.exp(-.62 * t ** 1.55); }
  if (!LKN[type]) { cover /= n * n; const k = top < 1 ? 1 / Math.max(.05, top) : cover > .3 ? (.3 / cover) ** .8 : 1; if (k !== 1) for (let i = 0; i < T.length; i++) T[i] *= k; } /* จางจนไม่เห็นก็เร่ง กลบภาพหมดก็ลด */
  for (let q = 0, i = 0; q < T.length; q++, i += 4) { const t = T[q] * amt / 72;
    /* แสงกินชั้นสีแดงก่อน แรงขึ้นจึงเป็นส้ม เหลือง แล้วขาว; ฟิล์มขาวดำเป็นหมอกขาว */
    const r = 1 - Math.exp(-1.9 * t), g = 1 - Math.exp(-kg * t ** 1.55), b = 1 - Math.exp(-kb * t ** 2.3), m = 1 - Math.exp(-1.05 * t);
    d[i] = 255 * (bw ? m : r); d[i + 1] = 255 * (bw ? m : g); d[i + 2] = 255 * (bw ? m : b); d[i + 3] = 255; }
  x.putImageData(D, 0, 0); if (lkCache.size > 14) lkCache.delete(lkCache.keys().next().value); const out = { key, cv }; lkCache.set(key, out); return out;
}
/* ฉายแสงรั่วทับภาพนิ่ง; hole = เว้นช่องภาพไว้ (ช่องมองสด เชเดอร์วาดส่วนนั้นเอง) */
export function burn(c, map, hole) {
  const x = c.getContext('2d'); x.save(); if (hole) { x.beginPath(); x.rect(0, 0, c.width, c.height); x.rect(...hole); x.clip('evenodd'); }
  x.globalCompositeOperation = 'screen'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(map.cv, 0, 0, c.width, c.height); x.restore(); return c;
}
/* im = ภาพจริง หรือ {width,height,live:true} เพื่อวาดเฉพาะกรอบ (เจาะช่องไว้วางทับช่องมอง) ; ผลมี .hole = ตำแหน่งภาพ */
export function framed(im, kind, film, no, cap = '') {
  const w = im.width, h = im.height, m = Math.min(w, h), L = Math.max(w, h); let c, x;
  const page = (W, H, col) => { c = mk(W, H); x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); };
  const put = (X, Y) => { im.live ? x.clearRect(X, Y, w, h) : x.drawImage(im, X, Y); c.hole = [X, Y, w, h]; };
  const rr = (X, Y, W, H, r) => { x.beginPath(); x.roundRect ? x.roundRect(X, Y, W, H, r) : x.rect(X, Y, W, H); };
  const font = (px, wt = 600) => x.font = `${wt} ${px}px Anuphan,sans-serif`;
  const note = (cx, cy, size, max, col) => { if (!cap) return; x.save(); x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${size}px Sriracha,Anuphan,cursive`; const k = Math.min(1, max / x.measureText(cap).width); x.font = `${size * k}px Sriracha,Anuphan,cursive`; x.translate(cx, cy); x.rotate(-.018); x.fillText(cap, 0, 0); x.restore(); };
  if (kind === 'white') { const b = m * .05, bb = cap ? m * .14 : b; page(w + b * 2, h + b + bb, '#fbfaf6'); put(b, b); note(c.width / 2, h + b + bb * .5, m * .07, w * .9, '#2b2b2b'); return c; }
  if (kind === 'instant' || kind === 'pastel') {
    const b = m * .065, bt = m * .26; page(w + b * 2, h + b * 1.15 + bt, '#f5f3ec');
    const g = x.createLinearGradient(0, 0, c.width, c.height);
    if (kind === 'pastel') { g.addColorStop(0, '#ffd1dc'); g.addColorStop(.36, '#ffe9b8'); g.addColorStop(.68, '#c9efd9'); g.addColorStop(1, '#bfd9ff'); } else { g.addColorStop(0, '#ffffff80'); g.addColorStop(1, '#d9d3c240'); }
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); put(b, b * 1.15); x.strokeStyle = '#0003'; x.lineWidth = Math.max(1, m * .002); x.strokeRect(b, b * 1.15, w, h);
    note(c.width / 2, h + b * 1.15 + bt * .5, m * .1, w * .92, kind === 'pastel' ? '#5a4a6a' : '#26344f'); return c; }
  if (kind === 'slide') {
    const b = L * .13; page(w + b * 2, h + b * 2, '#e4e6e4'); x.strokeStyle = '#00000018'; x.lineWidth = b * .03; x.strokeRect(b * .22, b * .22, c.width - b * .44, c.height - b * .44);
    x.save(); rr(b, b, w, h, m * .03); x.clip(); put(b, b); x.restore();
    x.fillStyle = '#b3261e'; font(b * .27, 700); x.textBaseline = 'middle'; x.fillText('แสงรั่ว  ' + film.iso, b, b * .6); x.fillStyle = '#333'; x.textAlign = 'right'; x.fillText(String(no), c.width - b, b * .6); return c; }
  if (kind === 'mf') {
    const b = m * .055; page(w + b * 2, h + b * 2, '#0a0a0a'); put(b, b);
    x.strokeStyle = '#0a0a0a'; x.lineWidth = m * .006; x.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60; x.lineTo(b + w * a, b + Math.sin(i * 5.1) * m * .0016); } x.stroke();
    x.fillStyle = '#f0c987'; font(b * .5); x.textBaseline = 'middle'; x.fillText(`▸ ${no}      SAENGRUA ${film.iso}`, b * 1.6, c.height - b * .5); return c; }
  if (kind === 'stamp') {
    const o = m * .07, b = m * .075, W = w + (o + b) * 2, H = h + (o + b) * 2; page(W, H, '#d8d2c4'); x.fillStyle = '#fdfcf8'; x.shadowColor = '#0004'; x.shadowBlur = m * .02; x.shadowOffsetY = m * .006; x.fillRect(o, o, W - o * 2, H - o * 2); x.shadowColor = 'transparent';
    x.fillStyle = '#d8d2c4'; const dots = (len, f) => { const n = Math.round(len / (m * .062)), st = len / n; for (let i = 0; i <= n; i++) { const [X, Y] = f(o + i * st); x.beginPath(); x.arc(X, Y, m * .019, 0, 7); x.fill(); } };
    dots(W - o * 2, t => [t, o]); dots(W - o * 2, t => [t, H - o]); dots(H - o * 2, t => [o, t]); dots(H - o * 2, t => [W - o, t]); put(o + b, o + b);
    const cx = o + b + w * .84, cy = o + b + h * .13, r = m * .15; x.strokeStyle = x.fillStyle = '#1c2340b8'; x.lineWidth = m * .006; for (const q of [1, .68]) { x.beginPath(); x.arc(cx, cy, r * q, 0, 7); x.stroke(); }
    for (let i = 0; i < 4; i++) { x.beginPath(); for (let t = 0; t <= 24; t++) x.lineTo(cx - r - t * m * .012, cy - r * .55 + i * r * .37 + Math.sin(t * .8) * m * .007); x.stroke(); }
    x.textAlign = 'center'; x.textBaseline = 'middle'; font(r * .34, 700); x.fillText('แสงรั่ว', cx, cy - r * .16); x.fillText('№ ' + no, cx, cy + r * .24); return c; }
  if (kind === 'album') {
    const p = m * .035, o = m * .11, bt = cap ? m * .1 : 0; page(w + (p + o) * 2, h + (p + o) * 2 + bt, '#2b2723'); let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 1400; i++) { x.fillStyle = rnd() < .5 ? '#ffffff0c' : '#00000024'; x.fillRect(rnd() * c.width, rnd() * c.height, m * .012 * rnd() + 1, m * .002 + 1); }
    x.fillStyle = '#f3ecdc'; x.shadowColor = '#0009'; x.shadowBlur = m * .025; x.shadowOffsetY = m * .008; x.fillRect(o, o, w + p * 2, h + p * 2); x.shadowColor = 'transparent'; put(o + p, o + p);
    const e = m * .012, k = m * .13, X0 = o - e, Y0 = o - e, X1 = o + w + p * 2 + e, Y1 = o + h + p * 2 + e; x.fillStyle = '#c9a56a'; x.strokeStyle = '#00000040'; x.lineWidth = m * .003;
    for (const [X, Y, a, b] of [[X0, Y0, 1, 1], [X1, Y0, -1, 1], [X0, Y1, 1, -1], [X1, Y1, -1, -1]]) { x.beginPath(); x.moveTo(X, Y); x.lineTo(X + k * a, Y); x.lineTo(X, Y + k * b); x.closePath(); x.fill(); x.stroke(); }
    note(c.width / 2, h + p * 2 + o + (o + bt) * .52, m * .08, w * .92, '#f3ecdc'); return c; }
  if (kind === 'film' || kind === 'contact') {
    const port = h > w, W = port ? h : w, HH = port ? w : h, b = HH * .17; page(port ? HH + b * 2 : W, port ? W : HH + b * 2, '#120d0a'); x.save();
    if (port) { x.translate(c.width, 0); x.rotate(Math.PI / 2); }
    const n = 8, st = W / n, hw = st * .42, hh = b * .42, ct = kind === 'contact'; x.fillStyle = '#f4efe6';
    for (let i = 0; i < n; i++) for (const y of [b * .36, HH + b * 1.22]) { rr(st * i + (st - hw) / 2, y, hw, hh, hh * .22); x.fill(); }
    x.fillStyle = ct ? '#f4efe6' : '#f0a53a'; font(b * .2); x.textBaseline = 'middle'; x.fillText(`SAENGRUA ${film.iso}`, st * .3, b * .18); x.fillText(`▸ ${no}`, st * 4.3, b * .18); x.fillText(`▸ ${no}A`, st * 2.3, HH + b * 1.84); x.restore();
    port ? put(b, 0) : put(0, b);
    if (ct) { /* ดินสอไขสีแดงวงเลือกรูป */
      const [X, Y] = c.hole; x.strokeStyle = '#e5281ee0'; x.lineCap = x.lineJoin = 'round';
      for (const [q, wd] of [[0, .017], [1, .009]]) { x.lineWidth = m * wd; x.beginPath(); for (let i = 0; i <= 64; i++) { const a = i / 60 * 6.283 - 2.2, z = 4.2, C = Math.cos(a), S = Math.sin(a), g = (Math.abs(C) ** z + Math.abs(S) ** z) ** (-1 / z), j = 1 + Math.sin(i * .9 + q * 2) * .008 - q * .018; x.lineTo(X + w / 2 + C * g * j * w * .47, Y + h / 2 + S * g * j * h * .47); } x.stroke(); }
      x.lineWidth = m * .02; x.beginPath(); x.moveTo(X + w - m * .25, Y + h - m * .16); x.lineTo(X + w - m * .19, Y + h - m * .1); x.lineTo(X + w - m * .08, Y + h - m * .25); x.stroke(); }
    return c; }
  return im;
}
