/* Renderer. Two passes:
   1. bake(): photo + film emulation + frame + handwriting become one texture per print
   2. draw(): the prints fly as bent, thick, glossy cards with soft shadows and real motion blur */
const FORMATS = {               // millimetres, measured from the real film: card w/h, image x/y/w/h
  square: { name: 'Square', w: 88.5, h: 107.5, x: 5.8, y: 6.6, iw: 76.9, ih: 78.9 },
  tall:   { name: 'Mini',   w: 54,   h: 86,    x: 4,   y: 7.2, iw: 46,   ih: 62 },
  wide:   { name: 'Wide',   w: 103,  h: 102,   x: 6.5, y: 7.2, iw: 90,   ih: 73 },
  small:  { name: 'Pocket',     w: 53.9, h: 66.6,  x: 3.45, y: 4.6, iw: 47,  ih: 46 },
  pack:   { name: 'Peel',   w: 85,   h: 108,   x: 6,   y: 6.5, iw: 73,   ih: 95 }
};

const VS_FULL = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;

const FS_BAKE = `#version 300 es
precision highp float;
uniform sampler2D uSrc,uInk; uniform vec2 uCard,uPx,uSrcSize; uniform vec4 uWin,uCrop,uP0,uP1,uP2,uF0; uniform vec3 uF1;
uniform float uChem,uSeed,uSeedC,uSeedG,uInkOn; uniform vec3 uFrame,uInkCol; uniform mat3 uM;
uniform vec3 uBlk,uWht,uMid,uGam,uSh,uHi; uniform float uMono;
out vec4 o;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*ns(p); p=p*2.03+17.1; a*=.5; } return s; }
float rb(vec2 p,vec2 b,float r){ vec2 d=abs(p)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
vec3 lin(vec3 c){ return pow(max(c,0.),vec3(2.2)); }
vec3 tap(vec2 u,float l){ return lin(textureLod(uSrc,clamp(u,.001,.999),l).rgb); }
vec3 blurT(vec2 u,float r){            // r in uv of image height
  float l=max(0.,log2(r*uSrcSize.y*.9)); vec2 a=vec2(uSrcSize.y/uSrcSize.x,1.)*r; vec3 s=tap(u,l)*2.;
  for(int i=0;i<8;i++){ float t=float(i)*.7854; s+=tap(u+vec2(cos(t),sin(t))*a*(i%2==0?1.:.55),l); } return s/10.; }
vec3 photo(vec2 p,vec2 mm){            // p: 0..1 in the image window, y down
  vec2 u=uCrop.xy+p*uCrop.zw; float asp=uWin.z/uWin.w; vec2 c=(p-.5)*vec2(asp,1.); float r2=dot(c,c);
  vec3 orig=texture(uSrc,u).rgb; float amt=uP0.x; if(amt<=0.) return orig;
  float soft=uP2.y*(.35+1.6*r2);
  vec3 x=soft>.005?blurT(u,.0085*soft):tap(u,0.);
  vec2 ca=c*.0022*uP2.y; if(soft>.005){ x.r=mix(x.r,tap(u+ca,1.).r,.5); x.b=mix(x.b,tap(u-ca,1.).b,.5); }
  // on-camera flash: hot centre, quick fall-off, flat fill in the shadows
  float fl=exp(-dot(c-vec2(0.,-.07),c-vec2(0.,-.07))*5.2);
  x*=mix(1.,.26+1.5*fl,uP1.w); x+=uP1.w*.012*fl;
  x*=exp2(uP0.y*1.5)*mix(1.,1./(1.+3.2*r2*r2*4.),uP2.x);
  if(uP2.z>0.){ vec3 g=blurT(u,.05)*.6+blurT(u,.12)*.4; x+=max(g-.25,0.)*vec3(1.15,.92,.8)*uP2.z*.95; x=mix(x,g,.08*uP2.z); }
  x*=exp2(vec3(.42,.0,-.42)*uP1.x+vec3(.16,-.3,.16)*uP1.y);
  // dye layers are never pure: each records a little of its neighbours
  x=max(uM*x,0.);
  if(uMono>.5) x=vec3(dot(x,vec3(.34,.5,.16)));
  // uneven spread of the developer paste
  float cs=0.; if(uChem>0.){ vec2 q=mm/uCard.x; float b=fb(q*2.4+uSeedC*9.)-.5, st=ns(vec2(q.x*26.+uSeedC,q.y*1.3))-.5;
    float edge=smoothstep(.16,0.,min(min(p.x,1.-p.x),1.-p.y)+(fb(q*7.+uSeedC)-.5)*.16);
    cs=b*1.5+st*.22; x*=exp2(uChem*(cs*1.3-edge*.5)); x+=uChem*edge*vec3(.085,.045,.02); }
  // H&D curve per layer in stops around mid grey
  vec3 e=log2(x/.18+.0025); vec3 y=1./(1.+exp(-uGam*(1.+uP0.z*.6)*(e-uMid))); y=clamp(y/.965,0.,1.);
  y=uBlk+(uWht-uBlk)*y;
  float l=dot(y,vec3(.3,.59,.11));
  y+=uSh*pow(1.-l,2.4)+uHi*l*l; y=l+(y-l)*(uMono>.5?1.:1.+uP0.w);
  y=mix(y,y*.74+vec3(.185,.17,.175),uP1.z);
  if(uChem>0.) y+=uChem*cs*vec3(.05,-.02,-.05);
  float gr=uP2.w; if(gr>0.){ vec2 g=mm*7.5+uSeedG*31.; float a=(ns(g)+ns(g*2.1+5.)*.7-.85); vec3 k=vec3(ns(g*1.6+9.),ns(g*1.6+41.),ns(g*1.6+77.))-.5;
    float m=.35+1.3*l*(1.-l)*2.; y+=(a*.17+k*.085*(uMono>.5?0.:1.))*gr*m; }
  return mix(orig,clamp(y,0.,1.),amt);
}
void main(){
  vec2 mm=vec2(gl_FragCoord.x,uPx.y-gl_FragCoord.y)/uPx*uCard, ce=mm-uCard*.5, q=mm+uSeed*53.;
  float px=uCard.x/uPx.x;
  // frame stock
  vec3 f=uFrame; float lum=dot(f,vec3(.333));
  float fib=ns(q*vec2(9.,3.2))*.5+ns(q*vec2(3.1,11.))*.5-.5, mot=fb(q*.09)-.5;
  f*=1.+uF0.x*(fib*.075+mot*.06+(h1(floor(q*11.))-.5)*.035);
  float ed=min(min(mm.x,uCard.x-mm.x),min(mm.y,uCard.y-mm.y));
  f=mix(f,f*vec3(.96,.875,.69),uF0.z*(.42+.75*smoothstep(13.,0.,ed+mot*16.)));
  // image window
  vec2 wc=uWin.xy+uWin.zw*.5-uCard*.5; float d=rb(ce-wc,uWin.zw*.5,uF1.y);
  float rg=uF1.x; d+=rg*((fb(q*.55)-.5)*3.4+(ns(q*2.6)-.5)*.8+rg*.7);
  float in_=smoothstep(px*.7,-px*.7,d);
  vec2 p=(mm-uWin.xy)/uWin.zw; vec3 im=photo(clamp(p,0.,1.),mm);
  im*=1.-.32*exp(d*3.2)*step(d,0.);                       // window edge sits above the image
  f*=1.-.1*exp(-max(d,0.)*2.6); f+=(.035*lum)*smoothstep(.5,.0,abs(d-.62));
  vec3 c=mix(f,im,in_); float gloss=mix(.3,1.,in_);
  // handwriting
  if(uInkOn>.5){ float a=texture(uInk,vec2(mm.x/uCard.x,mm.y/uCard.y)).a; a*=.9+.16*(ns(q*5.)-.5)-uF0.x*.12*max(fib,0.); c=mix(c,uInkCol,clamp(a,0.,1.)); }
  // dust, hairs, scratches from the scanner glass
  float du=uF0.y; if(du>0.){
    for(int i=0;i<2;i++){ float s=i==0?5.5:12.; vec2 g=q/s+float(i)*7.,id=floor(g),w=fract(g)-.5; float r=h1(id+3.);
      if(r<du*.42){ vec2 a=(vec2(h1(id+11.),h1(id+23.))-.5)*.7; float sz=(.02+.045*h1(id+31.)); float k=smoothstep(sz,sz*.35,length((w-a)*vec2(1.,.6+h1(id+5.))));
        c=mix(c,h1(id+77.)<.6?vec3(.96):vec3(.2),k*.6*du*(in_>.5?1.:.55)); } }
    for(int i=0;i<4;i++){ float a=h1(vec2(uSeed*91.,float(i)))*3.14; vec2 dr=vec2(cos(a),sin(a)); float off=(h1(vec2(float(i),uSeed*17.))-.5)*uCard.y*.8;
      float t=dot(ce,dr), w=dot(ce,vec2(-dr.y,dr.x))-off-sin(t*.05+float(i))*1.6; float k=smoothstep(.09,.0,abs(w))*smoothstep(.45,.65,ns(vec2(t*.05,float(i)*9.+uSeed*5.)));
      c+=k*.2*du; } }
  // handling wear
  float we=uF0.w; if(we>0.){ vec2 k=abs(ce)-uCard*.5; float cr=length(max(k+7.,0.)); float e=smoothstep(2.4,0.,ed+ns(q*1.3)*2.6-.4)+smoothstep(6.4,8.6,cr+ns(q*.9)*2.6);
    c=mix(c,mix(vec3(.80,.77,.71),vec3(.55,.51,.46),ns(q*3.)),clamp(e,0.,1.)*.62*we);
    float t=uCard.y*(.72+.2*h1(vec2(uSeed,2.))), v=mm.y-t-(mm.x-uCard.x*.5)*(h1(vec2(uSeed,8.))-.5)*.8-ns(vec2(mm.x*.3,uSeed))*1.4;
    float cw=smoothstep(.2,.75,ns(vec2(mm.x*.05,uSeed*3.)+4.)); c*=1.-we*cw*.2*smoothstep(.4,0.,abs(v)); c+=we*cw*.14*smoothstep(.5,0.,abs(v-.55));
    vec2 fp=(mm-uCard*vec2(.2+.6*h1(vec2(uSeed,4.)),.86))*mat2(.9,.42,-.42,.9); float fr=length(fp*vec2(1.,.72)); c-=we*.05*smoothstep(8.5,5.,fr)*smoothstep(.1,.6,sin(fr*6.5+ns(fp*.3)*7.)*.5+.5); gloss*=1.-.3*we*fb(q*.3); }
  o=vec4(clamp(c+(h1(gl_FragCoord.xy)-.5)/255.,0.,1.),gloss);
}`;

const VS_CARD = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec2 b; // a.xy grid or corner sign, a.z layer, a.w kind; b outline normal
uniform vec2 uS,uB; uniform float uK,uH,uD,uT,uBend,uR; uniform mat3 uRot; uniform vec3 uPos;
out vec2 vP; out vec3 vN,vW; out float vL;
void main(){ vec3 p; vec3 n; vL=a.z;
  if(a.w<.5){ p=vec3(a.xy*uS,0.); n=vec3(0,0,1); } else if(a.w<1.5){ p=vec3(a.xy*uS,-uT); n=vec3(0,0,-1); }
  else { p=vec3(a.xy*(uS*.5-uR)+b*uR,-uT*a.z); n=vec3(b,0.); }
  vP=p.xy; float s=dot(p.xy,uB)/uS.y; p.z+=uBend*uS.y*s*s; if(a.w<1.5) n=normalize(vec3(-2.*uBend*s*uB*n.z,n.z));
  vec3 w=uRot*p+uPos; vN=uRot*n; vW=w; gl_Position=vec4(2.*uD*w.x*uK,2.*uD*w.y/uH,0.,uD-w.z); }`;
const FS_CARD = `#version 300 es
precision highp float; in vec2 vP; in vec3 vN,vW; in float vL; uniform sampler2D uTex; uniform vec2 uS; uniform float uR,uD,uA,uKind,uGloss; uniform vec3 uFrame; out vec4 o;
void main(){ vec2 d=abs(vP)-uS*.5+uR; float sd=length(max(d,0.))+min(max(d.x,d.y),0.)-uR, w=max(fwidth(sd),1e-5);
  float a=uKind>1.5?1.:clamp(.5-sd/w,0.,1.); if(a<=0.) discard;
  vec3 N=normalize(vN),L=normalize(vec3(-.42,.62,.95)); float df=1.+(dot(N,L)-L.z)*.62; vec3 c; float g=0.;
  if(uKind<.5){ vec4 t=texture(uTex,vP/uS+.5); c=t.rgb*clamp(df,.42,1.05); g=t.a; }
  else if(uKind<1.5){ vec2 k=abs(vP)/(uS*.5); c=vec3(.074,.077,.086)*(.75+.7*max(df,0.)); float r=max(k.x,k.y); c+=.05*smoothstep(.012,.0,abs(r-.93)); c+=.018*step(.93,r); g=.55; }
  else { c=mix(uFrame*.93,vec3(.09),smoothstep(.62,.7,vL))*clamp(.72+.4*dot(N,L),.4,1.08); }
  vec3 V=normalize(vec3(0,0,uD)-vW),R=reflect(-V,N); float x=dot(R,normalize(vec3(-.55,.83,.0)));
  float s=smoothstep(.20,.30,x)*smoothstep(.62,.46,x)*.85+smoothstep(.70,.73,x)*smoothstep(.80,.77,x)*.5; float fr=pow(1.-abs(dot(N,V)),4.);
  c+=uGloss*g*(s*.34+fr*.5)*vec3(1.,.99,.97);
  o=vec4(c,1.)*(a*uA); }`;

const VS_SH = `#version 300 es
uniform vec2 uS; uniform float uK,uH,uD,uSig,uZ; uniform vec2 uC; uniform mat2 uR2; out vec2 vP;
void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vP=q*(uS*.5+uSig*3.); vec2 w=uR2*vP+uC; gl_Position=vec4(2.*uD*w.x*uK,2.*uD*w.y/uH,0.,uD-uZ); }`;
const FS_SH = `#version 300 es
precision highp float; in vec2 vP; uniform vec2 uS; uniform float uSig,uA; out vec4 o;
vec2 er(vec2 x){ vec2 s=sign(x),a=abs(x); x=1.+(.278393+(.230389+.078108*(a*a))*a)*a; x*=x; return s-s/(x*x); }
void main(){ vec2 b=uS*.5; vec2 i=er((vP+b)/(uSig*1.414))-er((vP-b)/(uSig*1.414)); o=vec4(.05,.045,.05,1.)*(uA*i.x*i.y*.25); }`;

const FS_BG = `#version 300 es
precision highp float; uniform vec2 uPx; uniform int uType; uniform vec3 uC1,uC2; uniform float uAng,uSc,uBlur,uDim; uniform sampler2D uImg; uniform vec2 uImgS; out vec4 o;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
void main(){ vec2 p=vec2(gl_FragCoord.x,uPx.y-gl_FragCoord.y)/uPx.x; float H=uPx.y/uPx.x, e=1.2/uPx.x; vec3 c=uC1; float s=uSc;
  vec2 dr=vec2(sin(uAng),cos(uAng)), ce=p-vec2(.5,H*.5);
  if(uType==1){ float t=dot(ce,dr)/(abs(dr.x)+abs(dr.y)*H)+.5; c=mix(uC1,uC2,smoothstep(0.,1.,t)); }
  else if(uType==2){ c=mix(uC1,uC2,smoothstep(.05,.95,length(ce*vec2(1.,1./H*1.25))*1.25)); }
  else if(uType==3){ vec2 g=(fract(ce/s)-.5)*s; float r=max(.0017,s*.045); c=mix(uC1,uC2,smoothstep(r+e,r-e,length(g))); }
  else if(uType==4){ vec2 g=abs(fract(ce/s)-.5)*s; float l=min(s*.5-g.x,s*.5-g.y); c=mix(uC1,uC2,smoothstep(.0009+e,.0009,l)); }
  else if(uType==5){ vec2 g=floor(ce/s); c=mix(uC1,uC2,mod(g.x+g.y,2.)); }
  else if(uType==6){ vec2 g=floor(ce/s); c=mix(uC1,uC2,.5*mod(g.x,2.)+.5*mod(g.y,2.)); }
  else if(uType==7){ float t=dot(ce,dr); c=mix(uC1,uC2,smoothstep(-e,e,abs(fract(t/s)-.5)*s-s*.25)); }
  else if(uType==8){ float n=ns(p*vec2(300.,90.))*.5+ns(p*vec2(80.,320.))*.5-.5, m=ns(p*5.)*.6+ns(p*13.)*.4-.5; c=uC1*(1.+n*.09+m*.07); c*=1.-.1*dot(ce,ce); }
  else if(uType==9){ float ia=uImgS.x/uImgS.y, ca=1./H; vec2 u=vec2(p.x,p.y/H)-.5; u*=ia>ca?vec2(ca/ia,1.):vec2(1.,ia/ca); u+=.5;
    if(uBlur>.001){ float l=log2(uBlur*uImgS.y*.05+1.); vec3 a=vec3(0); float w=0.; for(int i=0;i<24;i++){ float t=float(i)*2.4, r=sqrt(float(i)/24.)*uBlur*.09; a+=textureLod(uImg,clamp(u+vec2(cos(t)/ia,sin(t))*r,.002,.998),l).rgb; w+=1.; } c=a/w; } else c=texture(uImg,u).rgb;
    c*=1.-uDim; }
  o=vec4(clamp(c+(h1(gl_FragCoord.xy)-.5)/255.,0.,1.),1.); }`;
const FS_TXT = `#version 300 es
precision highp float; uniform sampler2D uT; uniform vec2 uPx; out vec4 o; void main(){ vec2 u=gl_FragCoord.xy/uPx; o=texture(uT,vec2(u.x,1.-u.y)); }`;
const FS_ACC = `#version 300 es
precision highp float; uniform sampler2D uT; uniform float uK; out vec4 o; void main(){ o=texelFetch(uT,ivec2(gl_FragCoord.xy),0)*uK; }`;
const FS_OUT = `#version 300 es
precision highp float; uniform sampler2D uT; out vec4 o; void main(){ o=vec4(texelFetch(uT,ivec2(gl_FragCoord.xy),0).rgb,1.); }`;

const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255);
const hash = (k, s) => { const x = Math.sin(k * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

const OUT = { open: 270, wave: 190, max: 14, len: 800, deck: 2600 };
/* which prints take part in the show */
const outSet = (idx, n, arc) => { const s = new Set(); if (arc) for (let i = 0; i <= 10; i++) for (const k of [idx + i, idx - i]) s.add(((k % n) + n) % n); else for (let k = 0; k < Math.min(n, OUT.max); k++) s.add(k); return s; };
class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw Error('webgl');
    this.c = canvas; this.gl = gl; this.D = 2.6;
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.pr = { bake: this.prog(VS_FULL, FS_BAKE), card: this.prog(VS_CARD, FS_CARD), sh: this.prog(VS_SH, FS_SH), bg: this.prog(VS_FULL, FS_BG), acc: this.prog(VS_FULL, FS_ACC), txt: this.prog(VS_FULL, FS_TXT), out: this.prog(VS_FULL, FS_OUT) };
    this.empty = gl.createVertexArray(); this.mesh(); this.pool = new Map(); this.tick = 0; this.tmp = gl.createFramebuffer();
    this.src = this.tex(); this.ink = this.tex(); this.img = this.tex(); this.imgS = [1, 1]; this.srcFor = null;
    this.black = this.tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    gl.disable(gl.DEPTH_TEST);
  }
  prog(v, f) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  tex(mip) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t;
  }
  mesh() {
    const gl = this.gl, v = [], ix = [], X = 14, Y = 18;
    for (let k = 0; k < 2; k++) { const b = v.length / 6;
      for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) v.push(i / X - .5, j / Y - .5, k, k, 0, 0);
      for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const a = b + j * (X + 1) + i, c = a + X + 1; k ? ix.push(a, c, a + 1, a + 1, c, c + 1) : ix.push(a, a + 1, c, a + 1, c + 1, c); } }
    this.nFace = X * Y * 6; const b = v.length / 6, P = [];
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, y], q) => { for (let i = 0; i <= 5; i++) { const t = (q + i / 5) * Math.PI / 2; P.push([x, y, Math.cos(t), Math.sin(t)]); }
      const nx = [[-1, 1], [-1, -1], [1, -1], [1, 1]][q], t = (q + 1) * Math.PI / 2; for (let i = 1; i < 10; i++) P.push([x + (nx[0] - x) * i / 10, y + (nx[1] - y) * i / 10, Math.cos(t), Math.sin(t)]); });
    P.forEach(p => { for (const l of [0, .55, 1]) v.push(p[0], p[1], l, 2, p[2], p[3]); });
    P.forEach((_, i) => { for (let l = 0; l < 2; l++) { const a = b + i * 3 + l, c = b + (i + 1) % P.length * 3 + l; ix.push(a, a + 1, c, c, a + 1, c + 1); } });
    this.nSide = P.length * 12; this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); gl.bindVertexArray(null);
  }
  upload(t, src, mip) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  }
  setImage(src) { this.upload(this.img, src, true); this.imgS = [src.width, src.height]; }
  setText(cv) { this.hasText = !!cv; if (cv) { const gl = this.gl; this.txt ||= this.tex(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.txt); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); } }
  /* everything in the scene is measured in stage widths. A landscape frame is measured by its height instead, as if a 4:5 frame stood in the middle of it */
  size(W, H) {
    this.k = wideK(W, H);
    if (this.W === W && this.H === H) return; const gl = this.gl; this.c.width = this.W = W; this.c.height = this.H = H;
    if (this.rt) { gl.deleteFramebuffer(this.ms); gl.deleteRenderbuffer(this.rb); for (const r of this.rt) { gl.deleteFramebuffer(r.f); gl.deleteTexture(r.t); } }
    this.ms = gl.createFramebuffer(); this.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.rb);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), gl.RGBA8, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rb);
    this.rt = [gl.RGBA8, this.hdr ? gl.RGBA16F : gl.RGBA8].map(f => { const t = this.tex(); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texStorage2D(gl.TEXTURE_2D, 1, f, W, H);
      const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f: b }; });
    if (this.hdr && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this.hdr = false;
  }
  /* job: {bmp, crop, fmt, film(resolved), frame, ink canvas|null, inkColor, seed, seedC} */
  bakeTo(fbo, W, H, j) {
    const gl = this.gl, { p, u } = this.pr.bake, F = j.fmt, f = j.film, r = j.frame;
    if (this.srcFor !== j.bmp) { gl.activeTexture(gl.TEXTURE0); this.upload(this.src, j.bmp, true); this.srcFor = j.bmp; }
    gl.activeTexture(gl.TEXTURE1); if (j.ink) this.upload(this.ink, j.ink); else gl.bindTexture(gl.TEXTURE_2D, this.black);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.src);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.useProgram(p); gl.bindVertexArray(this.empty);
    const b = 1 + (r.border - 100) / 100, x = F.x * b, y = F.y * b, iw = F.w - 2 * x, ih = F.ih + (F.y - y) + (F.x - x) * .6;
    const sw = j.bmp.width, sh = j.bmp.height, A = iw / ih, z = j.crop.z; let cw = 1, ch = 1; if (sw / sh > A) cw = A * sh / sw; else ch = sw / sh / A; cw /= z; ch /= z;
    gl.uniform1i(u.uSrc, 0); gl.uniform1i(u.uInk, 1); gl.uniform2f(u.uCard, F.w, F.h); gl.uniform2f(u.uPx, W, H); gl.uniform2f(u.uSrcSize, sw, sh);
    gl.uniform4f(u.uWin, x, y, iw, ih); gl.uniform4f(u.uCrop, (1 - cw) * j.crop.x, (1 - ch) * j.crop.y, cw, ch);
    const k = n => (f[n] || 0) / 100, T = f.t;
    gl.uniform4f(u.uP0, k('amount'), k('exp'), k('con'), k('sat')); gl.uniform4f(u.uP1, k('warm'), k('tint'), k('fade'), k('flash')); gl.uniform4f(u.uP2, k('vig'), k('soft'), k('glow'), k('grain'));
    gl.uniform1f(u.uChem, k('chem')); gl.uniform1f(u.uSeed, j.seed); gl.uniform1f(u.uSeedC, j.seedC); gl.uniform1f(u.uSeedG, j.seedG); gl.uniform1f(u.uMono, T.mono ? 1 : 0);
    gl.uniformMatrix3fv(u.uM, true, T.m); for (const [a, b2] of [['uBlk', 'blk'], ['uWht', 'wht'], ['uMid', 'mid'], ['uGam', 'gam'], ['uSh', 'sh'], ['uHi', 'hi']]) gl.uniform3fv(u[a], T[b2]);
    gl.uniform4f(u.uF0, r.paper / 100, r.dust / 100, r.age / 100, r.wear / 100); gl.uniform3f(u.uF1, r.rough / 100, r.radius / 100 * 7 + .35, 0);
    gl.uniform3fv(u.uFrame, hex(r.color)); gl.uniform3fv(u.uInkCol, hex(j.inkColor)); gl.uniform1f(u.uInkOn, j.ink ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /* baked face for a print, cached */
  face(id, ver, job) {
    let e = this.pool.get(id); const gl = this.gl; this.tick++;
    if (e && e.ver === ver) { e.t0 = this.tick; return e.t; }
    const j = job(), H = 1130, W = Math.round(H * j.fmt.w / j.fmt.h);
    if (e && e.W !== W) { gl.deleteTexture(e.t); this.pool.delete(id); e = null; }
    if (!e) {
      let o = null; if (this.pool.size >= (this.max || 30)) for (const [k, v] of this.pool) if (v.t0 <= (this.mark ?? Infinity) && (!o || v.t0 < o[1].t0)) o = [k, v];     // prints of the frame being drawn are never recycled
      if (o) { if (o[1].W === W) { e = o[1]; } else gl.deleteTexture(o[1].t); this.pool.delete(o[0]); }
      if (!e) { gl.activeTexture(gl.TEXTURE0); const t = this.tex(true); gl.texStorage2D(gl.TEXTURE_2D, 8, gl.RGBA8, W, H); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); e = { t, W }; }
      this.pool.set(id, e);
    }
    e.ver = ver; e.t0 = this.tick; gl.bindFramebuffer(gl.FRAMEBUFFER, this.tmp); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, e.t, 0);
    this.bakeTo(this.tmp, W, H, j); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.t); gl.generateMipmap(gl.TEXTURE_2D);
    // printed in the middle of a frame: go back to the frame, otherwise the rest of the scene is drawn onto this print
    if (this.inScene) { this.late = (this.late || 0) + 1; gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, this.W, this.H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    return e.t;
  }
  /* small preview of a print into a 2D canvas */
  preview(cv, j) {
    const gl = this.gl, W = cv.width, H = cv.height; if (!this.pt || this.ps !== W + 'x' + H) { if (this.pt) gl.deleteTexture(this.pt); this.pt = this.tex(); this.ps = W + 'x' + H; gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.tmp); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.pt, 0); this.bakeTo(this.tmp, W, H, j);
    const px = new Uint8Array(W * H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, this.tmp); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); const im = new ImageData(W, H);
    for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; cv.getContext('2d').putImageData(im, 0, 0);
  }
  /* where print k is for a pose. All lengths in stage widths */
  /* role: undefined = normal. In steady mode: 'front' never moves, 'ghost' slips out from under it, 'pile' waits behind */
  place(k, P, S, n, role) {
    const st = S.stack, mo = S.motion, F = FORMATS[S.frame.fmt], H = this.H / (this.W * this.k), dir = st.dir === 'left' ? -1 : 1;
    const norm = Math.sqrt(88.5 * 107.5 / (F.w * F.h)), cw = st.size / 100 * norm * F.w / 88.5, ch = cw * F.h / F.w, r = (F.w > 60 ? 2.1 : 1.7) / F.w * cw;
    const c = role === 'front' || role === 'pile' ? null : P.cards.get(k), u = c ? c[0] : 0, v = c ? c[1] : 0, d = role === 'front' || role === 'ghost' ? 0 : Math.max(0, k - P.q), sw = role === 'front' ? 0 : P.sw, sp = st.space / 100 * .3, A = st.angle * Math.PI / 180, id = ((k % n) + n) % n;
    const R = i => hash(id + 1, i) * 2 - 1, ms = role ? (role === 'pile' ? Math.min(1, d) * st.mess / 100 : 0) : st.mess / 100, cx = st.px / 100 * .5 / this.k, cy = -st.py / 100 * .5;
    let x = cx - dir * Math.cos(A) * sp * d + R(1) * ms * .03, y = cy + Math.sin(A) * sp * d + R(2) * ms * .03, z = -st.persp / 100 * .55 * d;
    let rz = R(3) * ms * .14, rx = sw * .045, ry = sw * .04 * dir; z += sw * -.02;
    const up = Math.max(0, u), D = this.D, Z = role === 'ghost' ? .4 : 1.15, sc = D / (D - Z), ex = (.5 / this.k + cw * .5 * sc) * .74 / sc, ey = (H / 2 + ch * .5 * sc * 1.12) / sc;
    if (u) {
      const T = mo.tumble / 100, lift = Math.sin(Math.PI * Math.min(1, up * 1.6)) * .05;
      x += dir * (ex * Math.pow(up, .82) - 0) - dir * Math.min(0, u) * -.05; y += -(ey + cy) * Math.pow(up, 1.22) - Math.min(0, u) * .05; z += Z * Math.pow(up, 1.12) + lift + Math.min(0, u) * .12;
      rz += -dir * up * (.16 + .22 * T + R(4) * .12); ry += dir * up * (-.35 - T * 2.1 + R(5) * .15); rx += -up * (.32 + T * 1.3 + R(6) * .15);
    }
    const bend = mo.flex / 100 * (Math.max(-1.6, Math.min(1.6, v * .085)) + (k === P.idx && !role ? sw * .1 : 0));
    const a = 1 - Math.max(0, Math.min(1, d - (st.depth - 1)));
    const [sx, cX, sy, cY, sz, cZ] = [Math.sin(rx), Math.cos(rx), Math.sin(ry), Math.cos(ry), Math.sin(rz), Math.cos(rz)];
    // column-major Rz * Ry * Rx
    const m = [cZ * cY, sz * cY, -sy, cZ * sy * sx - sz * cX, sz * sy * sx + cZ * cX, cY * sx, cZ * sy * cX + sz * sx, sz * sy * cX - cZ * sx, cY * cX];
    return this.jump(k, P, S, { x, y, z, m, bend, a, cw, ch, r, th: st.thick / 100 * .02 * cw / .6, d, id, dir });
  }
  /* bounce: towards the viewer, growing around its own place on the screen and drifting a little to the middle */
  jump(k, P, S, c) {
    const j = P.jm?.get(k); if (!j) return c; const J = (S.motion.jump || 0) / 100, D = this.D, H = this.H / (this.W * this.k), [b, v] = j, s0 = D / (D - c.z), most = Math.max(1, Math.min(1.1 / c.cw, H * .98 / c.ch) / s0), big = Math.min(most, 1 + J * (.27 * b + .62 * Math.max(0, b - 1))), size = s0 * big, to = 1 - .4 * J * Math.min(1, Math.max(0, b));
    c.x = c.x * s0 * to / size; c.y = c.y * s0 * (1 - .15 * J * Math.min(1, Math.max(0, b))) / size; c.z = D - D / size; c.bend += Math.max(-.22, Math.min(.22, -v * .02 * J)); c.jb = b * J; return c;
  }
  /* wheel: slot on the arc, then lifted out edge first and turned to the viewer */
  placeArc(k, P, S, n) {
    const st = S.stack, mo = S.motion, F = FORMATS[S.frame.fmt], norm = Math.sqrt(88.5 * 107.5 / (F.w * F.h)), cw = st.size / 100 * norm * F.w / 88.5, ch = cw * F.h / F.w, r = (F.w > 60 ? 2.1 : 1.7) / F.w * cw, id = ((k % n) + n) % n;
    const [e, v, s, wx, wr] = P.arc.get(k) || [0, 0, k > P.idx ? 1 : -1, 0, 0], sg = st.smile ? -1 : 1, Rd = 6 * Math.exp(-2.95 * st.curve / 100), len = .012 + st.space / 100 * .15, d = k - P.q + s * st.gap / 100 * 1.6 * (1 - Math.min(1, e)) + wx;
    const th = d * len / Rd, roll = st.roll * Math.PI / 180, ms = st.mess / 100, hh = i => hash(id + 1, i) * 2 - 1, rad = Rd + sg * (wr * .16 + hh(1) * ms * .05), lx = Math.sin(th) * rad, ly = sg * (Math.cos(th) * rad - Rd), px = st.px / 100 * .5 / this.k, py = -st.py / 100 * .5, zs = -st.persp / 100 * 1.2;
    const sx = px + lx * Math.cos(roll) - ly * Math.sin(roll), sy = py + lx * Math.sin(roll) + ly * Math.cos(roll), E = Math.max(0, e), o = Math.max(0, E - 1), sm3 = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    const up = sm3(E * 1.22), tu = sm3((E - .3) / .7), fy = -st.lift / 100 * .5, x = sx + (px - sx) * up, y = sy + (fy - sy) * up + o * .1, z = zs * (1 - sm3(E * 1.05)) + Math.sin(Math.PI * Math.min(1, E)) * .12;
    const yaw = -s * st.turn * Math.PI / 180 * (1 - tu) + (s >= 0 ? 1 : -1) * o * .7 + wx * .22 * (1 - up), rz = (-sg * th + roll) * (1 - up) + hh(3) * ms * .1, rx = -Math.sin(Math.PI * Math.min(1, E)) * mo.tumble / 100 * .9;
    const [a1, c1, a2, c2, a3, c3] = [Math.sin(rx), Math.cos(rx), Math.sin(yaw), Math.cos(yaw), Math.sin(rz), Math.cos(rz)];
    const m = [c3 * c2, a3 * c2, -a2, c3 * a2 * a1 - a3 * c1, a3 * a2 * a1 + c3 * c1, c2 * a1, c3 * a2 * c1 + a3 * a1, a3 * a2 * c1 - c3 * a1, c2 * c1];
    const far = Math.abs(d), a = E > .05 ? 1 : (1 - Math.max(0, Math.min(1, far - (st.depth - 1)))) * (1 - Math.max(0, Math.min(1, (Math.abs(th) - 2.5) / .4)));
    const c = this.jump(k, P, S, { x, y, z, m, bend: mo.flex / 100 * Math.max(-1.4, Math.min(1.4, v * .07)), a, cw, ch, r, th: st.thick / 100 * .02 * cw / .6, d, id, dir: 1, bd: [0, 1], e: E }); c.gap = E > .05 ? Math.max(.03, c.z - zs) : .03; return c;
  }
  /* The whole deck leaves (or, played backwards, arrives). t in ms, OUT.len long. A pure function of time, so it is always smooth and always ends.
     Deck: opens like an accordion, winds into a spiral as tall as the frame, turns once and screws itself out of the top.
     Wheel: every print turns to the viewer like a peacock tail, then the fan bursts outwards. */
  placeOut(k, P, S, n, t) {
    const back = x => { x = Math.max(0, Math.min(1, x)) - 1; return 1 + 2.2 * x * x * x + 1.2 * x * x; }, st = S.stack, a = back(Math.pow(Math.max(0, t) / OUT.open, 1.35)), mix = (x, y) => x + (y - x) * a;
    if (S.motion.arc) {
      const c = this.placeArc(k, P, S, n), i = k - P.idx, rank = i > 0 ? i * 2 - 1 : -i * 2, q = Math.max(0, Math.min(1, (t - rank * 17) / (OUT.len - 340))); if (!q) return c; if (q >= 1) { c.a = 0; return c; }
      // the path is drawn on the screen (x, y, apparent size) and then put into space, so the curve looks right from the camera
      const D = this.D, v = q * q * (1.9 - .9 * q), h = Math.min(1, q * 2.6), g = h * h * (3 - 2 * h), s0 = D / (D - c.z), size = Math.exp(Math.log(Math.max(.5, s0)) * (1 - v) + Math.log(.05) * v), ph = v * Math.PI * 2.15, H = this.H / (this.W * this.k);
      const X = st.px / 200 / this.k + .39 * Math.sin(ph) * (1 - v * .6), Y = -.12 + (H * .36 + .12) * Math.pow(v, .82) + .07 * Math.sin(ph * 2), xs = (c.x * s0) * (1 - g) + X * g, ys = (c.y * s0) * (1 - g) + Y * g, z = D - D / size;
      const yaw = -Math.cos(ph) * .85 * g, roll = -Math.cos(ph) * .42 * g * (1 - v * .5), w = 1 - g, a0 = Math.atan2(-c.m[2], Math.hypot(c.m[0], c.m[1])) * w + yaw, b0 = Math.atan2(c.m[1], c.m[0]) * w + roll, [sy, cy, sz, cz] = [Math.sin(a0), Math.cos(a0), Math.sin(b0), Math.cos(b0)];
      c.x = xs / size; c.y = ys / size; c.z = z; c.m = [cz * cy, sz * cy, -sy, -sz, cz, 0, cz * sy, sz * sy, cy]; c.bend = .16 * Math.sin(ph) * g; c.a = Math.min(1, (1 - q) * 7); c.gap = .05; c.fly = 1; return c;
    }
    const m = Math.min(n, OUT.max), sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * x * (x * (x * 6 - 15) + 10); }, D = this.D, H = this.H / (this.W * this.k), d = st.dir === 'left' ? -1 : 1, s = m > 1 ? k / (m - 1) : 0;
    // 1. accordion
    const op = sm(t / 520), sp = st.space / 100 * .3, stretch = 1 + .2 * op, half = (Math.min(m, 10) - 1) / 2 * op * .5, A = st.angle * Math.PI / 180;
    const c = this.place(k, { q: 0, idx: -99, sw: 0, cards: new Map() }, { ...S, stack: { ...st, space: st.space * stretch, depth: st.depth + (m + 1 - st.depth) * Math.min(1, op * 1.6), px: st.px + d * Math.cos(A) * sp * stretch * half * 200 * this.k, py: st.py + Math.sin(A) * sp * stretch * half * 200 } }, n);
    // 2. spiral: every print has a place p on one screw line, the whole line keeps turning and climbs faster and faster
    const g = sm((t - 200 - (1 - s) * 260) / 620); if (!g) return c;
    const x = Math.max(0, (t - 200) / (OUT.deck - 200)), climb = .06 * x + 1.32 * Math.pow(x, 3.4), p = s * .94 + climb, ph = (s * 1.15 + x * 1.25 + climb * .3) * Math.PI * 2 * d - .5, near = Math.cos(ph), w = 1 - g;
    const s0 = D / (D - c.z), size = s0 * w + (.8 + .22 * near) * g, X = (st.px / 200 / this.k * .4 + .235 * Math.sin(ph)) * g + c.x * s0 * w, Y = ((p - .5) * H * .96) * g + c.y * s0 * w, a0 = Math.atan2(-c.m[2], Math.hypot(c.m[0], c.m[1])) * w + Math.sin(ph) * .95 * g, b0 = Math.atan2(c.m[1], c.m[0]) * w - Math.sin(ph) * .2 * g, l0 = -.16 * near * g, [sy, cy, sz, cz, sx, cx] = [Math.sin(a0), Math.cos(a0), Math.sin(b0), Math.cos(b0), Math.sin(l0), Math.cos(l0)];
    c.z = D - D / size; c.x = X / size; c.y = Y / size; c.m = [cz * cy, sz * cy, -sy, cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx, cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx]; c.bend = c.bend * w + .13 * Math.cos(ph + .8) * g; if (Y * 1 > H * .5 + .75) c.a = 0; c.g = g; return c;
  }
  scene(P, S, tex, n) {
    const gl = this.gl, H = this.H / (this.W * this.k), B = S.bg, st = S.stack; let { p, u } = this.pr.bg;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, this.W, this.H); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(p); gl.bindVertexArray(this.empty); gl.bindTexture(gl.TEXTURE_2D, this.img); gl.uniform1i(u.uImg, 0); gl.uniform2f(u.uPx, this.W, this.H);
    gl.uniform1i(u.uType, BGTYPES.indexOf(B.type)); gl.uniform3fv(u.uC1, hex(B.c1)); gl.uniform3fv(u.uC2, hex(B.c2)); gl.uniform1f(u.uAng, B.angle * Math.PI / 180); gl.uniform1f(u.uSc, .012 + B.scale / 100 * .16);
    gl.uniform1f(u.uBlur, B.blur / 100); gl.uniform1f(u.uDim, B.dim / 100); gl.uniform2fv(u.uImgS, this.imgS); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (this.hasText) { const x = this.pr.txt; gl.useProgram(x.p); gl.bindTexture(gl.TEXTURE_2D, this.txt); gl.uniform1i(x.u.uT, 0); gl.uniform2f(x.u.uPx, this.W, this.H); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    if (!n) return;
    let lo = P.idx; for (const k of P.cards.keys()) lo = Math.min(lo, k);
    const hi = Math.ceil(P.q + st.depth), frame = hex(S.frame.color);
    const list = [];
    if (P.out != null) {
      if (S.motion.arc) { const g = []; for (let i = -10; i <= 10; i++) { const k = P.idx + i; g.push([k, 'arc', this.placeOut(k, P, S, n, P.out)]); } list.push(...g.filter(x => !x[2].fly).sort((p, q) => Math.abs(q[0] - P.idx) - Math.abs(p[0] - P.idx)), ...g.filter(x => x[2].fly).sort((p, q) => p[2].z - q[2].z)); }
      else { const g = []; for (let k = Math.min(n, OUT.max) - 1; k >= 0; k--) { const c = this.placeOut(k, P, S, n, P.out), f = c.g || 0; c.gap = Math.max(.03, c.z + .05) * (1 - f) + .1 * f; g.push([k, 'out', c]); } list.push(...g.sort((p, q) => p[2].z - q[2].z || q[0] - p[0])); }
    } else if (S.motion.arc) {                            // outside in, then whatever is out of its slot
      const g = []; for (let k = P.idx - Math.min(REACH, st.depth + 1); k <= P.idx + Math.min(REACH, st.depth + 1); k++) g.push([k, 'arc', this.placeArc(k, P, S, n)]);
      list.push(...g.filter(x => x[2].e <= .12).sort((p, q) => Math.abs(q[2].d) - Math.abs(p[2].d)), ...g.filter(x => x[2].e > .12).sort((p, q) => p[2].e - q[2].e));
    } else if (S.motion.steady) {
      for (let k = hi; k > P.idx; k--) list.push([k, 'pile']);
      for (const k of [...P.cards.keys()].sort((x, y) => y - x)) if (P.cards.get(k)[0] > .03) list.push([k, 'ghost']);
      list.push([P.idx, 'front']);
    } else for (let k = hi; k >= lo; k--) if (k >= P.idx || P.cards.has(k)) list.push([k]);
    for (const [k, role, pre] of list) {
      if (!st.endless && (k < 0 || k >= n)) continue;
      const c = pre || this.place(k, P, S, n, role); if (c.a <= 0) continue;
      const D = this.D, near = role ? (role === 'ghost' ? 0 : -1) : k < P.idx || P.cards.has(k) ? 0 : -1;
      if (st.shadow > 0) {                                // soft contact shadow, wider the higher the print floats
        const gap = pre ? c.gap : near === 0 || c.jb > .01 ? Math.max(.012, c.z + .02) : st.persp / 100 * .55 * .5 + .018, sg = .007 + gap * .1, sh = this.pr.sh, zr = c.z - gap;
        gl.useProgram(sh.p); gl.bindVertexArray(this.empty); gl.disable(gl.CULL_FACE); const q = sh.u; gl.uniform2f(q.uS, c.cw, c.ch); gl.uniform1f(q.uH, H); gl.uniform1f(q.uK, this.k); gl.uniform1f(q.uD, D); gl.uniform1f(q.uSig, sg); gl.uniform1f(q.uZ, zr);
        gl.uniform2f(q.uC, c.x + .004 + gap * .16, c.y - .008 - gap * .34); gl.uniformMatrix2fv(q.uR2, false, [c.m[0], c.m[1], c.m[3], c.m[4]]); gl.uniform1f(q.uA, c.a * st.shadow / 100 * .85 / (1 + gap * 3.2)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      const { p: cp, u: q } = this.pr.card; gl.useProgram(cp); gl.bindVertexArray(this.vao); gl.enable(gl.CULL_FACE); gl.bindTexture(gl.TEXTURE_2D, tex(c.id));
      gl.uniform1i(q.uTex, 0); gl.uniform2f(q.uS, c.cw, c.ch); gl.uniform1f(q.uH, H); gl.uniform1f(q.uK, this.k); gl.uniform1f(q.uD, D); gl.uniform1f(q.uT, c.th); gl.uniform1f(q.uBend, c.bend); gl.uniform1f(q.uR, c.r); gl.uniform2f(q.uB, ...(c.bd || [.6 * c.dir, -.8]));
      gl.uniformMatrix3fv(q.uRot, false, c.m); gl.uniform3f(q.uPos, c.x, c.y, c.z); gl.uniform1f(q.uA, c.a); gl.uniform1f(q.uGloss, S.motion.gloss / 100 * 1.6); gl.uniform3fv(q.uFrame, frame);
      gl.uniform1f(q.uKind, 1); gl.drawElements(gl.TRIANGLES, this.nFace, gl.UNSIGNED_SHORT, this.nFace * 2);
      gl.uniform1f(q.uKind, 2); gl.drawElements(gl.TRIANGLES, this.nSide, gl.UNSIGNED_SHORT, this.nFace * 4);
      gl.uniform1f(q.uKind, 0); gl.drawElements(gl.TRIANGLES, this.nFace, gl.UNSIGNED_SHORT, 0);
    }
  }
  draw(A, B, N, S, tex, n) {
    const gl = this.gl; if (!this.hdr) N = 1;
    // bake first, so the passes below never switch programs mid-frame
    this.mark = this.tick; let lo = B.idx; for (const P of [A, B]) for (const k of P.cards.keys()) lo = Math.min(lo, k);
    if (n && B.out != null) for (const k of outSet(B.idx, n, S.motion.arc)) tex(k);
    else if (n && S.motion.arc) for (let i = 0; i <= Math.min(REACH, S.stack.depth + 1); i++) for (const k of [B.idx - i, B.idx + i]) tex(((k % n) + n) % n);
    else if (n) for (let k = lo; k <= Math.ceil(Math.max(A.q, B.q) + S.stack.depth); k++) tex(((k % n) + n) % n);
    const full = (pr, t, fb, K) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, this.W, this.H); gl.disable(gl.CULL_FACE); gl.useProgram(pr.p); gl.bindVertexArray(this.empty); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(pr.u.uT, 0); if (K) gl.uniform1f(pr.u.uK, K); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    for (let i = 0; i < N; i++) {
      this.inScene = true; try { this.scene(N > 1 ? mixPose(A, B, (i + .5) / N) : B, S, tex, n); } finally { this.inScene = false; }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.rt[0].f); gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      if (N > 1) { if (!i) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.rt[1].f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); full(this.pr.acc, this.rt[0].t, this.rt[1].f, 1 / N); }
    }
    gl.disable(gl.BLEND); full(this.pr.out, N > 1 ? this.rt[1].t : this.rt[0].t, null); this.mark = undefined;
  }
}
const wideK = (W, H) => W > H ? H / W / 1.25 : 1;
const BGTYPES = ['solid', 'linear', 'radial', 'dots', 'grid', 'checker', 'gingham', 'stripes', 'paper', 'image'];

/* The dial is drawn in 2D over the prints, both live and in the exported file */
function drawDial(g, W, H, P, S, n, ink) {
  const d = S.dial, s = W * wideK(W, H) / 1080; if (d.finger && P.press > .02 && P.fx >= 0) { g.save(); g.globalAlpha = .22 * P.press; g.fillStyle = ink; g.beginPath(); g.arc(P.fx * W, P.fy * H, (46 + 10 * (1 - P.press)) * s, 0, 7); g.fill(); g.restore(); }
  if (!d.show || n < 1) return;
  const L = d.len / 100 * H, y0 = d.y / 100 * H - L / 2, x = d.x / 100 * W, m = Math.max(1, n - 1), base = Math.floor(P.idx / n) * n, h = Math.max(0, Math.min(m, P.h - base)), hy = y0 + L * h / m;
  g.save(); g.fillStyle = g.strokeStyle = ink; const lw = Math.max(1, 1.8 * s), rect = (a, b, w, k) => g.fillRect(a, b, w, k), big = n > 60 ? 10 : 5, cell = L / m;
  const near = y => Math.exp(-Math.pow((y - hy) / (46 * s), 2)), amp = 1 + .35 * P.press;
  if (d.style === 'ladder') { const w = 40 * s; rect(x - w, y0, lw, L); rect(x, y0, lw, L); rect(x - w - 12 * s, y0 - lw, w + 24 * s, lw); rect(x - w - 12 * s, y0 + L, w + 24 * s, lw); }
  if (n > 1) for (let i = 0; i < n; i++) { const y = y0 + cell * i, e = near(y) * amp, M = i % big === 0;
    g.globalAlpha = M || n < 16 ? 1 : .55 + .45 * e;
    if (d.style === 'dots') { g.beginPath(); g.arc(x - 14 * s, y, (M && n > 15 ? 4.2 : 3) * s + e * 3.4 * s, 0, 7); g.fill(); }
    else if (d.style === 'ladder') { if (cell > 5 * s || M) rect(x - 40 * s, y - lw / 2, 40 * s, lw); }
    else { const w = (M && n > 15 ? 30 : 20) * s + e * 30 * s; rect(x - w, y - lw / 2, w, lw); } }
  g.globalAlpha = 1; const pop = P.pop * .9;
  let left;
  if (d.style === 'dots') { const w = (30 + 8 * P.press) * s * (1 + pop); rect(x - 14 * s - w / 2, hy - w / 2, w, w); left = x - 14 * s - w / 2; }
  else if (d.style === 'ladder') { const w = (40 + 26 * P.press) * s * (1 + pop * .5), k = (24 + 6 * P.press) * s * (1 + pop); rect(x - 20 * s - w / 2, hy - k / 2, w, k); left = x - 20 * s - w / 2; }
  else { const w = (72 + 18 * P.press) * s * (1 + pop * .5), k = (9 + 5 * P.press) * s * (1 + pop * 1.4); rect(x - w, hy - k / 2, w, k); left = x - w; }
  if (d.count) { g.font = `300 ${30 * s}px Geist, "Helvetica Neue", sans-serif`; g.textAlign = 'right'; g.textBaseline = 'middle'; const t = String(((P.idx % n) + n) % n + 1).padStart(n > 99 ? 3 : 2, '0'); g.fillText(t, left - 16 * s, hy + 1.5 * s); }
  g.restore();
}

/* Free text over (or behind) the prints. Returns the box, so the stage can drag it */
const TFONTS = [['Geist Thin', '200', 'Geist'], ['Geist Bold', '600', 'Geist'], ['Instrument Serif', '400', 'Instrument Serif'], ['Playfair Italic', 'italic 400', 'Playfair Display'], ['Oswald', '500', 'Oswald'], ['Reenie Beanie', '400', 'Reenie Beanie'], ['Caveat', '500', 'Caveat'], ['Marck Script', '400', 'Marck Script'], ['Permanent Marker', '400', 'Permanent Marker'], ['Homemade Apple', '400', 'Homemade Apple']];
function drawTitle(g, W, H, t, ink) {
  const f = TFONTS.find(x => x[0] === t.font) || TFONTS[0], fs = t.size / 100 * W * wideK(W, H) * .11, ls = t.space / 100 * fs * .5, col = t.color === 'auto' ? ink : t.color, lines = (t.caps ? t.text.toLocaleUpperCase() : t.text).split('\n').slice(0, 6), lh = fs * t.line / 100;
  g.save(); g.font = `${f[1]} ${fs}px "${f[2]}", "Helvetica Neue", sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left';
  const wide = s => { let w = 0; for (const c of s) w += g.measureText(c).width + ls; return ls ? Math.max(0, w - ls) : g.measureText(s).width; }, ws = lines.map(wide), w = Math.max(...ws, fs * .5), h = lh * (lines.length - 1) + fs * 1.05;
  g.translate(t.x / 100 * W, t.y / 100 * H); g.rotate(t.tilt * Math.PI / 180);
  const dark = lumT(col) < .5, pad = fs * .28; if (t.look === 'label') lines.forEach((s, i) => { if (!s.trim()) return; const x = t.align === 'left' ? -w / 2 : t.align === 'right' ? w / 2 - ws[i] : -ws[i] / 2, y = (i - (lines.length - 1) / 2) * lh; g.fillStyle = col; g.fillRect(x - pad, y - fs * .62, ws[i] + pad * 2, fs * 1.24); });
  g.fillStyle = g.strokeStyle = t.look === 'label' ? (dark ? '#ffffff' : '#0b0b0b') : col; g.lineWidth = Math.max(1, fs * .022); g.lineJoin = 'round';
  lines.forEach((s, i) => { let x = t.align === 'left' ? -w / 2 : t.align === 'right' ? w / 2 - ws[i] : -ws[i] / 2; const y = (i - (lines.length - 1) / 2) * lh, put = (c, x) => t.look === 'outline' ? g.strokeText(c, x, y) : g.fillText(c, x, y); if (!ls) put(s, x); else for (const c of s) { put(c, x); x += g.measureText(c).width + ls; } });
  g.restore(); return { x: t.x / 100 * W, y: t.y / 100 * H, w: w + pad * 2, h: h + pad, a: t.tilt * Math.PI / 180 };
}
const lumT = h => { const [r, g, b] = hex(h); return .3 * r + .59 * g + .11 * b; };
