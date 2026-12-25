/* The picture. WebGL2, no libraries.
   figure: photo + mask -> clean edge (local colour line, colour of the old background removed) -> placed, softened, outlined
   rain:   solid shapes with a studio light, soft shadows, contact shade
   then backdrop, text, everything in order, and a last pass with grain and fringe. The frame is 2 units high, y up. */
import { RES } from './shapes.js?v=6fa092c4';
const FIT = .43, CAM = 4.2;
const FULL = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;
const HD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;
`, SM = `float sm(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
vec3 lin(vec3 c){ return pow(max(c,0.),vec3(2.2)); } vec3 gam(vec3 c){ return pow(max(c,0.),vec3(1./2.2)); }
`;
/* logits of three frames in one texture, read with a smooth cubic so that a small mask never shows its pixels */
const MASK = `uniform sampler2D uMask; uniform vec2 uMs; uniform float uSteady,uSmooth;
vec3 cub(vec2 u){ vec2 q=u*uMs-.5,i=floor(q),f=q-i,f2=f*f,f3=f2*f,w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3,a=w0+w1,b=w2+w3,A=(i-.5+w1/a)/uMs,B=(i+1.5+w3/b)/uMs;
  return (texture(uMask,A).rgb*a.x+texture(uMask,vec2(B.x,A.y)).rgb*b.x)*a.y+(texture(uMask,vec2(A.x,B.y)).rgb*a.x+texture(uMask,B).rgb*b.x)*b.y; }
float mid(vec3 v){ return max(min(v.x,v.y),min(max(v.x,v.y),v.z)); }
float logit(vec2 u){ vec3 v=mix(texture(uMask,u).rgb,cub(u),uSmooth)*15.875; return mix(v.y,mid(v),uSteady)-.35; }
`;
const F_Q0 = HD + `uniform sampler2D uI; uniform vec2 uPx; ` + SM + MASK + `layout(location=0) out vec4 a; layout(location=1) out vec4 b; layout(location=2) out vec4 c;
void main(){ vec2 u=gl_FragCoord.xy*uPx,h=uPx*.25; vec3 I=(texture(uI,u+vec2(-h.x,-h.y)).rgb+texture(uI,u+vec2(h.x,-h.y)).rgb+texture(uI,u+vec2(-h.x,h.y)).rgb+texture(uI,u+h).rgb)*.25; float p=1./(1.+exp(-1.6*logit(u))),f=sm(.9,.995,p),g=sm(.93,.997,1.-p),l=dot(I,I); a=vec4(I*f,f); b=vec4(I*g,g); c=vec4(l*f,l*g,0.,1.); }`;
const F_BLUR3 = HD + `uniform sampler2D uA,uB,uC; uniform vec2 uD; layout(location=0) out vec4 a; layout(location=1) out vec4 b; layout(location=2) out vec4 c; uniform vec2 uPx;
void main(){ vec2 u=gl_FragCoord.xy*uPx; a=b=c=vec4(0.); float W=0.; for(int i=-6;i<=6;i++){ float x=float(i),w=exp(-x*x/16.); vec2 q=u+uD*x; a+=texture(uA,q)*w; b+=texture(uB,q)*w; c+=texture(uC,q)*w; W+=w; } a/=W; b/=W; c/=W; }`;
const F_CUT = HD + `uniform sampler2D uI,uA,uB,uC; uniform vec2 uPx; uniform float uHair,uClean; ` + SM + MASK + `out vec4 o;
void main(){ vec2 u=gl_FragCoord.xy*uPx; vec3 I=texture(uI,u).rgb; float p=1./(1.+exp(-1.6*logit(u))); vec4 f=texture(uA,u),b=texture(uB,u); vec3 F=f.rgb/(f.a+1e-4),B=b.rgb/(b.a+1e-4); vec2 l=texture(uC,u).rg; float vf=max(l.x/(f.a+1e-4)-dot(F,F),0.),vb=max(l.y/(b.a+1e-4)-dot(B,B),0.);
  vec3 d=F-B; float dd=dot(d,d),a=sm(.14,.86,dot(I-B,d)/(dd+.002)),k=sm(1.2,5.,dd/(vf+vb+.004))*sm(.004,.03,f.a)*sm(.004,.03,b.a)*sm(.04,.5,1.-abs(2.*p-1.))*uHair;
  float al=clamp(mix(p,a,k),sm(.72,.99,p),sm(.015,.3,p)); vec3 C=(I-(1.-al)*B)/max(al,.3); C=clamp(C,min(I,F)-.05,max(I,F)+.05); float w=sm(.55,.98,al),far=sm(.15,.5,distance(C,F)); vec3 E=mix(C,F*.75+I*.25,far); C=(b.a>.004&&f.a>.004)?mix(I,mix(E,I,w),uClean):I; o=vec4(clamp(C,0.,1.)*al,al); }`;

const BODY_H = `uniform vec4 uG; uniform sampler2DArray uSh,uSl; uniform float uL; uniform vec2 uCm;
float hgt(vec4 f){ float d=clamp(f.x,0.,uG.y),b=uG.x-uG.y+sqrt(max(0.,uG.y*uG.y-(uG.y-d)*(uG.y-d))),q=uG.x*(.2+1.05*f.y); return mix(b,q,uG.z); }
`;
const V_BODY = HD + BODY_H + `layout(location=0) in vec3 aP; layout(location=1) in vec4 aT; layout(location=2) in vec4 aQ; layout(location=3) in vec4 aA; layout(location=4) in vec4 aB; layout(location=5) in vec4 aC; uniform mat4 uVP;
out vec3 vL,vW; flat out vec4 cA,cB,cC,vQ;
vec3 rot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void main(){ vec2 u=vec2(.5+aP.x*${FIT},.5-aP.y*${FIT}); vec3 l=vec3(aP.xy-uCm,aP.z*hgt(textureLod(uSh,vec3(u,uL),0.))); vL=aP; vQ=aQ; cA=aA; cB=aB; cC=aC; vW=aT.xyz+rot(aQ,l*aT.w); gl_Position=aT.w>0.?uVP*vec4(vW,1.):vec4(2.,2.,2.,1.); }`;
const F_NONE = HD + `void main(){}`;
const SHADE = `uniform sampler2DShadow uShadow; uniform mat4 uLVP; uniform float uSpx; uniform vec3 uTap;                    // uTap: how many looks, the first one, of how many (a blurred frame shares them out)
float lit(vec3 w,float r){ vec4 q=uLVP*vec4(w,1.); vec3 p=q.xyz*.5+.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) return 1.; float s=0.; vec3 q3=uTap.x>0.?uTap:vec3(10.,0.,10.); int n=int(q3.x); for(int i=0;i<n;i++){ float e=float(i)+q3.y,a=e*2.39996+.7,k=sqrt((e+.5)/q3.z)*r; s+=texture(uShadow,vec3(p.xy+vec2(cos(a),sin(a))*k*uSpx,p.z)); } return s/q3.x; }
`;
const F_BODY = HD + BODY_H + SM + SHADE + `in vec3 vL,vW; flat in vec4 cA,cB,cC,vQ; uniform vec4 uM,uM2; uniform float uUp,uPic,uAo,uDark; uniform vec3 uKey,uCam,uTop,uBot,uL0; uniform sampler2D uDepth; uniform vec2 uPx; uniform sampler2DArray uPics; out vec4 o;
vec3 rot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
float soft(vec3 r,vec3 d,vec3 x,vec3 y,vec2 s,float b){ float k=dot(r,d); if(k<=.02) return 0.; vec2 p=vec2(dot(r,x),dot(r,y))/k; return sm(s.x+b,s.x-b,abs(p.x))*sm(s.y+b,s.y-b,abs(p.y))*sm(.0,.25,k); }
vec3 env(vec3 r,float g){ float b=.05+g*1.1; vec3 c=mix(uBot*.9,uTop*1.5,sm(-.55-g*.5,.75+g*.4,r.y)); vec3 k=normalize(vec3(-.62,.62,.72)),kx=normalize(cross(vec3(0,1,0),k)),ky=cross(k,kx); c+=vec3(1.,.985,.96)*soft(r,k,kx,ky,vec2(.42,.3),b)*mix(3.4,1.5,g);
  vec3 m=normalize(vec3(.95,.12,.42)),mx=normalize(cross(vec3(0,1,0),m)),my=cross(m,mx); c+=vec3(.95,.98,1.)*soft(r,m,mx,my,vec2(.13,.75),b)*mix(1.5,.7,g); vec3 t=normalize(vec3(.1,.95,-.5)),tx=vec3(1,0,0),ty=cross(t,tx); return c+vec3(1.)*soft(r,t,tx,ty,vec2(.9,.22),b)*.9; }
void main(){ vec2 u=vec2(.5+vL.x*${FIT},.5-vL.y*${FIT}); vec4 f=texture(uSh,vec3(u,uL)),g=texture(uSl,vec3(u,uL)); { vec2 w=u+vec2(g.x,-g.y)*max(0.,.036-f.x)*${FIT}; f.zw=texture(uSh,vec3(w,uL)).zw; g.xy=texture(uSl,vec3(w,uL)).xy; } vec3 n; if(abs(vL.z)<.995){ vec2 q=g.xy; if(dot(q,q)<.12){ const float e=1.6/${RES}.; q=vec2(texture(uSh,vec3(u+vec2(e,0.),uL)).x-texture(uSh,vec3(u-vec2(e,0.),uL)).x,texture(uSh,vec3(u-vec2(0.,e),uL)).x-texture(uSh,vec3(u+vec2(0.,e),uL)).x); } n=normalize(vec3(-q,1e-5)); } else {        // the side, then face with its rounded rim and raised accents
    float d=clamp(f.x,0.,uG.y),k=uG.y-d,r=min(k/sqrt(max(uG.y*uG.y-k*k,1e-4*uG.y)),6.); vec2 h=mix(g.xy*r,g.zw*uG.x*1.05,uG.z); if(uUp!=0.){ const float e=1.2/${RES}.,q=2.*e/${FIT}; vec4 a=texture(uSh,vec3(u+vec2(e,0.),uL)),b=texture(uSh,vec3(u-vec2(e,0.),uL)),c=texture(uSh,vec3(u-vec2(0.,e),uL)),m=texture(uSh,vec3(u+vec2(0.,e),uL)); h+=vec2(a.z+a.w-b.z-b.w,c.z+c.w-m.z-m.w)/q*.05*uUp; } n=normalize(vec3(-h,1.)); if(vL.z<0.) n.z=-n.z; }
  vec3 N=normalize(rot(vQ,n)),V=normalize(uCam-vW); float nv=max(dot(N,V),.02),nf=min(.5,length(fwidth(N))*.6); vec3 A=lin(cA.rgb); A=mix(A,lin(cB.rgb),sm(.3,.7,f.z)*cB.a); A=mix(A,lin(cC.rgb),sm(.3,.7,f.w)*cC.a); if(uPic>=0.){ vec4 t=texture(uPics,vec3(u,uPic)); if(t.a>.02) A=lin(t.rgb/t.a); else A=lin(cA.rgb); }
  // light: one big soft window from the upper left, sky above, bounce from below
  float ld=dot(N,uKey),sh=ld>-.1?lit(vW+N*.006,uL0.y):0.; sh=mix(1.,sh,uDark); float wr=uM.w,df=clamp((ld+wr)/(1.+wr),0.,1.)*mix(sh,1.,wr*.35); float near=1.; if(uAo>0.){ vec2 s=gl_FragCoord.xy*uPx; float here=texture(uDepth,s).g,av=texture(uDepth,s).r; float zv=uCam.z-vW.z; near=exp(-max(0.,zv-av)*uAo); }
  vec3 sky=mix(uBot,uTop,.5+.5*N.y)*(.8+.2*N.z)*near; vec3 E=vec3(1.,.985,.96)*df*uL0.x+sky; float met=uM.y; vec3 c=A*E*(1.-met);
  c+=A*A*uM2.x*(1.-nv)*(.35+.65*near)*1.3;                                   // light that travels inside, for jelly and candy
  vec3 R=reflect(-V,N); float fr=pow(1.-nv,5.),occ=mix(near,1.,.25)*(.45+.55*sh); vec3 sp=env(R,min(1.,uM.x+nf)); vec3 F0=mix(vec3(.04),A,met); c+=sp*(F0+(1.-F0)*fr*(1.-uM.x*.8)*mix(.55,1.,met))*occ*mix(.8,1.,met);
  float co=uM.z; if(co>0.) c+=env(R,min(1.,uM2.y+nf))*(.045+.9*fr)*co*occ*1.4;
  if(uM2.z>0.){ float t=nv*2.4+vL.x*.22+vL.y*.3; vec3 ir=.5+.5*cos(6.283*(t+vec3(0.,.33,.67))); c=mix(c,c*.55+ir*(.35+.5*dot(sp,vec3(.33)))*near,uM2.z*(.25+.55*(1.-nv))); }
  c+=A*uM2.w*pow(1.-nv,2.5)*near*.6; float m=max(c.r,max(c.g,c.b)); if(m>1.) c=mix(c/m,vec3(1.),1.-1./(1.+(m-1.)*.22)); o=vec4(gam(c),1.); }`;
const F_AO = HD + `uniform highp sampler2D uZ; uniform vec2 uPx; uniform vec3 uN; out vec2 o; void main(){ vec2 u=gl_FragCoord.xy*uPx; float s=0.; vec2 h=uPx*.25; for(int i=0;i<4;i++){ float d=texture(uZ,u+vec2(i%2==0?-h.x:h.x,i<2?-h.y:h.y)).r; s+=min(uN.x*uN.y/(uN.y-d*(uN.y-uN.x)),uN.z); } o=vec2(s*.25); }`;
const F_AOB = HD + `uniform sampler2D uZ; uniform vec2 uPx,uD; out vec2 o; void main(){ vec2 u=gl_FragCoord.xy*uPx; vec2 s=vec2(0.); float W=0.; for(int i=-7;i<=7;i++){ float x=float(i),w=exp(-x*x/22.); s+=texture(uZ,u+uD*x).rg*w; W+=w; } o=s/W; }`;

const PLACE = `uniform vec4 uP; uniform vec2 uCw;                                      // uP: centre x, y, half width, half height of the crop, in frame units; uCw: half width of the frame, 1
vec2 toCrop(vec2 w){ return vec2((w.x-uP.x)/uP.z,-(w.y-uP.y)/uP.w)*.5+.5; }
uniform sampler2D uSdf; float sdf(vec2 u){ vec2 c=clamp(u,.004,.996); float d=texture(uSdf,c).r*2.*uP.w; return d-length((u-c)*uP.zw*2.); }        // frame units, positive inside
`;
const F_BACK = HD + SM + PLACE + `uniform vec2 uPx; uniform int uT; uniform vec3 uA,uB; uniform float uAng,uSc,uBl,uDim,uOb,uFs; uniform sampler2D uImg,uObj; uniform vec2 uImgS; uniform vec4 uSd; out vec4 o;
float cov(vec2 u,float r){ float s=0.; for(int i=0;i<20;i++){ float a=float(i)*2.39996,k=sqrt((float(i)+.5)/20.); s+=textureLod(uObj,u+vec2(cos(a),sin(a))*k*r*vec2(1./uCw.x,1.)*.5,log2(max(1.,r/uPx.y*.16))).a; } return s/20.; }
void main(){ vec2 p=gl_FragCoord.xy*uPx; float asp=1./uCw.x,H=1./uCw.x; vec2 q=vec2(p.x,(1.-p.y)*H),ce=vec2(p.x-.5,(.5-p.y)*H); float s=uSc,e=.7*uPx.x; vec2 dr=vec2(sin(uAng),cos(uAng)); vec3 c=uA;
  if(uT==1){ float t=dot(ce,dr)/(abs(dr.x)+abs(dr.y)*H)+.5; c=mix(uA,uB,sm(0.,1.,t)); }
  else if(uT==2) c=mix(uA,uB,sm(.05,.95,length(ce*vec2(1.,1./H*1.25))*1.25));
  else if(uT==3){ vec2 g=(fract(ce/s)-.5)*s; float r=max(.0017,s*.045); c=mix(uA,uB,sm(r+e,r-e,length(g))); }
  else if(uT==4){ vec2 g=abs(fract(ce/s)-.5)*s; float l=min(s*.5-g.x,s*.5-g.y); c=mix(uA,uB,sm(.0009+e,.0009,l)); }
  else if(uT==5){ vec2 g=floor(ce/s); c=mix(uA,uB,mod(g.x+g.y,2.)); }
  else if(uT==6){ vec2 g=floor(ce/s); c=mix(uA,uB,.5*mod(g.x,2.)+.5*mod(g.y,2.)); }
  else if(uT==7){ float t=dot(ce,dr); c=mix(uA,uB,sm(-e,e,abs(fract(t/s)-.5)*s-s*.25)); }
  else if(uT==8){ float n=ns(q*vec2(300.,90.))*.5+ns(q*vec2(80.,320.))*.5-.5,m=ns(q*5.)*.6+ns(q*13.)*.4-.5; c=uA*(1.+n*.09+m*.07); c*=1.-.1*dot(ce,ce); }
  else if(uT==9){ float ia=uImgS.x/uImgS.y,ca=uCw.x; vec2 u=vec2(p.x,1.-p.y)-.5; u*=ia>ca?vec2(ca/ia,1.):vec2(1.,ia/ca); u+=.5; if(uBl>0.){ vec3 a=vec3(0.); float l=log2(1.+uBl*uImgS.y*.035); for(int i=0;i<16;i++){ float t=float(i)*2.39996,k=sqrt((float(i)+.5)/16.)*uBl*.07; a+=textureLod(uImg,clamp(u+vec2(cos(t),sin(t))*k*vec2(1./ia,1.),.002,.998),l).rgb; } c=a/16.; } else c=texture(uImg,u).rgb; c*=1.-uDim; }
  vec2 w=(p*2.-1.)*uCw; float d=0.; if(uSd.w>0.){ float k=uSd.z; if(uFs>0.) d=max(d,sm(-k*1.6,k*1.1,sdf(toCrop(w-uSd.xy)))*uFs); if(uOb>0.) d=max(d,cov(p-uSd.xy/(2.*uCw),k*1.7)*uOb); c*=1.-d*uSd.w*vec3(.92,1.,1.04); } o=vec4(c,1.); }`;
const F_FIG = HD + SM + PLACE + SHADE + `uniform sampler2D uFig,uDepth,uBk,uIm; uniform vec2 uPx,uFs; uniform vec4 uE,uO; uniform vec3 uOc; uniform float uKind,uShd,uAoF,uZ0,uWrap,uWhite; out vec4 o;     // uE: grow, feather, edge blur, opacity; uO: width, softness, shadow, wobble
void main(){ vec2 p=gl_FragCoord.xy*uPx,w=(p*2.-1.)*uCw,u=toCrop(w); float px=2.*uPx.y,s=sdf(u); bool in_=u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.; vec4 c=texture(uFig,u),im=texture(uIm,u); if(!in_) c=vec4(0.);
  float g=uE.x; if(g!=0.){ float m=sm(-px*1.2,px*1.2,s+g); if(g<0.) c*=m; else if(in_) c+=vec4(im.rgb,1.)*m*(1.-c.a); }
  float bl=uE.z; if(bl>0.){ float k=sm(bl*1.15,-bl*.2,s+g); vec4 a=vec4(0.); float W=0.,l=max(0.,log2(bl/uP.w*.5*uFs.y*.32)); for(int i=0;i<18;i++){ float t=float(i)*2.39996,r=sqrt((float(i)+.5)/18.)*bl*.8; vec2 q=u+vec2(cos(t),sin(t))*r/(uP.zw*2.); vec4 v=textureLod(uFig,clamp(q,0.,1.),l); a+=v; W+=1.; } a/=W; c=mix(c,a,k); }
  float f=uE.y; if(f>0.) c*=sm(-f*.12,f,s+g);
  if(uAoF>0.||uShd>0.){ float sh=1.; if(uShd>0.) sh=mix(1.,lit(vec3(w,.05),9.),uShd*.16); float av=texture(uDepth,p).r; sh*=mix(1.,exp(-max(0.,uZ0-av)*uAoF),.7); c.rgb*=sh; }
  if(uWrap>0.){ vec3 a=textureLod(uBk,p,4.).rgb; float k=sm(.03,-.002,s+g)*uWrap; c.rgb=mix(c.rgb,a*c.a,k*.55); }
  c*=uE.w; vec4 r=c;
  if(uKind>.5){ float t=uO.x,k=0.; vec3 oc=uOc; float so=0.; for(int i=0;i<8;i++){ float a=float(i)*.7854; so+=sdf(u+vec2(cos(a),sin(a))*t*.55/(uP.zw*2.)); } so=so/8.*.6+s*.4+g;
    if(uKind<1.5) k=sm(-t-px*.8,-t+px*.8,so);                                 // sticker
    else if(uKind<2.5){ vec2 q=w*90.; float n=(ns(q)-.5)*.6+(ns(q*2.7+7.)-.5)*.3+(ns(q*.31+3.)-.5)*1.2; float e1=so+n*uO.w; k=sm(-t-px,-t+px,e1); float in1=sm(-t,-t*.45,e1+n*uO.w*.6); oc*=mix(.9,1.,in1)*(1.+(ns(w*vec2(420.,130.))-.5)*.08+(ns(w*60.)-.5)*.05); }        // torn paper
    else if(uKind<3.5){ k=exp(-max(0.,-so)/max(t,.002)*1.15)*.9; }               // glow
    else { float d=abs(so+t); k=sm(uO.y+px,uO.y-px,d)+exp(-d/max(uO.y*5.,.002))*.45; k=min(k,1.); }       // neon line
    vec4 b=vec4(oc*k,k); if(uO.z>0.&&uKind<2.5){ float sd=sm(-t-.03,-t+.012,sdf(u-vec2(-.006,-.012)/(uP.zw*2.)*vec2(1.,-1.)))*uO.z*.45; b=b+vec4(0.,0.,0.,sd)*(1.-b.a); } r=uKind>3.5?b+c*(1.-b.a*sm(.9,1.,k)):c+b*(1.-c.a); }
  o=uWhite>.5?vec4(r.a):r; }`;
const F_LAY = HD + `uniform sampler2D uTx; uniform vec2 uPx; uniform float uK; out vec4 o; void main(){ o=texture(uTx,gl_FragCoord.xy*uPx)*uK; }`;
const V_TXT = HD + `layout(location=0) in vec4 aR; layout(location=1) in vec4 aU; layout(location=2) in float aK; uniform vec2 uS; out vec2 vU; flat out float vK; void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); vec2 p=aR.xy+aR.zw*c; vU=aU.xy+aU.zw*c; vK=aK; gl_Position=vec4(p.x/uS.x*2.-1.,1.-p.y/uS.y*2.,0.,1.); }`;
const F_TXT = HD + `in vec2 vU; flat in float vK; uniform sampler2D uAt; uniform vec3 uInk,uInk2; out vec4 o; void main(){ float a=texture(uAt,vU).a*min(1.,vK<0.?1.+vK:vK); o=vec4((vK<0.?uInk2:uInk)*a,a); }`;
const F_POST = HD + SM + `uniform sampler2D uTx; uniform vec2 uPx; uniform vec4 uF; uniform float uSeed; out vec4 o;                                                    // uF: fringe, grain, vignette
void main(){ vec2 u=gl_FragCoord.xy*uPx,c=u-.5; vec3 k; if(uF.x>0.){ float f=uF.x*.004; k=vec3(texture(uTx,.5+c*(1.+f)).rg,texture(uTx,.5+c*(1.-f)).b); } else k=texture(uTx,u).rgb;
  if(uF.z>0.) k*=1.-uF.z*sm(.25,1.,dot(c*vec2(1.,1.1),c*vec2(1.,1.1))*2.4)*.75;
  if(uF.y>0.){ vec2 p=gl_FragCoord.xy*(1280./ (1./uPx.y))*.75; float n=(ns(p*.95+uSeed*37.)+ns(p*1.9+uSeed*91.)*.6-.8)*1.1,l=dot(k,vec3(.3,.59,.11)); k+=n*uF.y*.26*(.3+1.4*l*(1.-l)*2.)*.6; } o=vec4(k,1.); }`;
const F_RAW = HD + SM + PLACE + `uniform sampler2D uImg,uFig; uniform vec2 uPx,uImgS; uniform vec4 uV; uniform float uMode; uniform vec3 uA; out vec4 o;                       // the cutting table: the clip as it is, with the cut-out on top
void main(){ vec2 p=gl_FragCoord.xy*uPx,w=(p*2.-1.)*uCw; vec2 v=vec2((w.x-uV.x)/uV.z,-(w.y-uV.y)/uV.w)*.5+.5,u=toCrop(w); bool a=v.x>0.&&v.x<1.&&v.y>0.&&v.y<1.; vec4 im=texture(uImg,v),f=texture(uFig,u); vec3 c=a?im.rgb:vec3(.955,.955,.95); if(uMode>2.5){ o=vec4(c,1.); return; } if(!a||u.x<=0.||u.x>=1.||u.y<=0.||u.y>=1.) f=vec4(0.);
  if(uMode<.5){ vec2 g=floor(gl_FragCoord.xy*uPx.y*46.); vec3 b=a?uA:vec3(.955,.955,.95); o=vec4(f.rgb+b*(1.-f.a),1.); }
  else if(uMode<1.5){ float l=dot(c,vec3(.3,.59,.11)); vec3 b=mix(vec3(l),vec3(1.),.62); if(!a) b=c; float e=sm(.08,.5,f.a)*sm(.92,.5,f.a); o=vec4(mix(b,c,f.a)*(1.-e)+vec3(.886,.2,.12)*e,1.); }
  else o=vec4(vec3(a?f.a:.955),1.); }`;

const hex = h => { const v = parseInt(h.slice(1), 16); return [(v >> 16) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
export const BGTYPES = ['solid', 'linear', 'radial', 'dots', 'grid', 'checker', 'gingham', 'stripes', 'paper', 'image'];
/* rough, metal, coat, wrap | inner light, coat roughness, rainbow, sheen */
export const FINISH = { matte: ['Clay', [.85, 0, .0, .35], [.12, .5, 0, .35]], satin: ['Satin', [.55, 0, .45, .28], [.18, .28, 0, .12]], candy: ['Candy', [.4, 0, 1, .3], [.42, .03, 0, 0]], jelly: ['Jelly', [.35, 0, 1.25, .75], [1.15, .02, 0, .2]], pearl: ['Pearl', [.45, 0, 1, .4], [.2, .12, .85, .2]], chrome: ['Metal', [.14, 1, .25, 0], [0, .06, 0, 0]] };

export class Stage {
  constructor(c) {
    this.c = c; const gl = this.gl = c.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); if (!gl) throw Object.assign(Error('webgl2'), { user: 'This browser is too old for the graphics. Try the latest Safari or Chrome.' });
    this.hf = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('OES_texture_float_linear'); this.vao0 = gl.createVertexArray(); this.P = {}; this.cache = new Map(); this.shapes = []; this.groups = []; this.nb = 0; this.W = this.H = 0; this.one = this.tex(gl.RGBA8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.src = { q0: [FULL, F_Q0], b3: [FULL, F_BLUR3], cut: [FULL, F_CUT], body: [V_BODY, F_BODY], bz: [V_BODY, F_NONE], ao: [FULL, F_AO], aob: [FULL, F_AOB], back: [FULL, F_BACK], fig: [FULL, F_FIG], lay: [FULL, F_LAY], txt: [V_TXT, F_TXT], post: [FULL, F_POST], raw: [FULL, F_RAW], fz: [FULL, HD + PLACE + `uniform sampler2D uFig; uniform vec4 uS; void main(){ vec2 w=(gl_FragCoord.xy*uS.xy*2.-1.)*uS.zw; }`], fsh: [HD + `uniform vec4 uP; uniform mat4 uLVP; out vec2 vU; void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); vU=vec2(c.x,1.-c.y); gl_Position=uLVP*vec4(uP.x+(c.x*2.-1.)*uP.z,uP.y+(c.y*2.-1.)*uP.w,0.,1.); }`, HD + `in vec2 vU; uniform sampler2D uFig; out vec4 o; void main(){ if(texture(uFig,vU).a<.5) discard; o=vec4(1.); }`] }; delete this.src.fz;
    const l = Math.hypot(-.5, .74, .82); this.key = [-.5 / l, .74 / l, .82 / l];
  }
  prog(k) {                                                                        // compiled when first needed
    if (this.P[k]) return this.P[k]; const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, this.src[k][0]], [gl.FRAGMENT_SHADER, this.src[k][1]]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(k + ': ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(k + ': ' + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), nm = a.name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, nm); } return this.P[k] = { p, u };
  }
  use(k, S = {}) { const gl = this.gl, { p, u } = this.prog(k); gl.useProgram(p); let t = 0; for (const n in S) { const l = u[n], v = S[n]; if (!l) continue; if (v && v.tex) { gl.activeTexture(gl.TEXTURE0 + t); gl.bindTexture(v.tgt || gl.TEXTURE_2D, v.tex); gl.uniform1i(l, t++); } else if (typeof v === 'number') gl.uniform1f(l, v); else if (v.i !== undefined) gl.uniform1i(l, v.i); else if (v.length === 16) gl.uniformMatrix4fv(l, false, v); else gl['uniform' + v.length + 'fv'](l, v); } }
  tex(int, w, h, f, t, d, o = {}) { const gl = this.gl, x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, int, w, h, 0, f, t, d ?? null); const m = o.near ? gl.NEAREST : gl.LINEAR; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (o.mip && !d) gl.generateMipmap(gl.TEXTURE_2D); return { tex: x, w, h }; }                  // all levels exist from the start: a texture without them reads as black
  fbo(L, depth) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); L.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0)); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.tex, 0); if (L.length > 1) gl.drawBuffers(L.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); if (!L.length) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); } return { f, L, w: (L[0] || depth).w, h: (L[0] || depth).h }; }
  drop(...a) { const gl = this.gl; for (const x of a) if (x) { if (x.f) { gl.deleteFramebuffer(x.f); this.drop(...x.L); } else if (x.tex) gl.deleteTexture(x.tex); } }
  to(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : this.W, t ? t.h : this.H); }
  tri() { const gl = this.gl; gl.bindVertexArray(this.vao0); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  size(W, H) {
    if (W === this.W && H === this.H) return; const gl = this.gl; this.W = this.c.width = W; this.H = this.c.height = H; this.hw = W / H; this.drop(this.comp, this.objs, this.front, this.z, this.a0, this.a1, this.ac, this.ad); this.ac = this.ad = null; if (this.ms) { gl.deleteFramebuffer(this.ms.f); gl.deleteRenderbuffer(this.ms.c); gl.deleteRenderbuffer(this.ms.d); } if (this.qk) { for (const f of this.qk.f.values()) gl.deleteFramebuffer(f.f); gl.deleteRenderbuffer(this.qk.d); } this.qk = null; this.ms = this.objs = this.front = this.z = this.a0 = this.a1 = null;
    this.comp = this.fbo([this.tex(gl.RGBA8, W, H, gl.RGBA, gl.UNSIGNED_BYTE)]);
    // camera: the plane z = 0 fills the frame exactly
    const n = .5, f = CAM + 3, e = CAM; this.vp = new Float32Array([e / this.hw, 0, 0, 0, 0, e, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]); const V = this.vp.slice(); V[12] = V[8] * -CAM; V[13] = V[9] * -CAM; V[14] = V[10] * -CAM + this.vp[14]; V[15] = CAM; this.vp = V; this.nf = [n, f];
    const k = this.key, r = norm(cross([0, 1, 0], k)), u = cross(k, r); let ex = 0, ey = 0; for (const x of [-this.hw - .2, this.hw + .2]) for (const y of [-1.15, 1.35]) for (const z of [-.45, .45]) { ex = Math.max(ex, Math.abs(r[0] * x + r[1] * y + r[2] * z)); ey = Math.max(ey, Math.abs(u[0] * x + u[1] * y + u[2] * z)); } const zr = 2.4; this.lvp = new Float32Array([r[0] / ex, u[0] / ey, -k[0] / zr, 0, r[1] / ex, u[1] / ey, -k[1] / zr, 0, r[2] / ex, u[2] / ey, -k[2] / zr, 0, 0, 0, 0, 1]);
  }
  multi() { if (this.ms) return this.ms; const gl = this.gl, { W, H } = this; this.ms = { f: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer() }; const s = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)); gl.bindRenderbuffer(gl.RENDERBUFFER, this.ms.c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.RGBA8, W, H); gl.bindRenderbuffer(gl.RENDERBUFFER, this.ms.d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.ms.c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.ms.d); this.ms.w = W; this.ms.h = H; this.ms.L = []; return this.ms; }
  rainTargets() {
    if (this.objs) return; const gl = this.gl, { W, H } = this, w2 = W >> 1, h2 = H >> 1, w4 = W >> 2, h4 = H >> 2, rf = this.hf ? gl.RG16F : gl.RG8; this.objs = this.fbo([this.tex(gl.RGBA8, W, H, gl.RGBA, gl.UNSIGNED_BYTE, null, { mip: true })]);
    const zt = this.tex(gl.DEPTH_COMPONENT24, w2, h2, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, { near: true }); this.z = this.fbo([], zt); this.z.L = [zt]; this.a0 = this.fbo([this.tex(rf, w4, h4, gl.RG, this.hf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE)]); this.a1 = this.fbo([this.tex(rf, w4, h4, gl.RG, this.hf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE)]);
    if (!this.shm) { const n = this.sn = Math.min(1536, gl.getParameter(gl.MAX_TEXTURE_SIZE)), t = this.tex(gl.DEPTH_COMPONENT24, n, n, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); this.shm = this.fbo([], t); this.shm.L = [t]; }
  }

  // ---------------------------------------------------------------- figure
  /* key: which frame, bmp: photo of the crop, m: [previous, this, next] masks, sd: { d, w, h } distance in crop heights */
  figure(key, bmp, m, mw, mh, sd, o) {
    const gl = this.gl, sig = key + '|' + o.steady + o.smooth + o.hair + o.clean, hit = this.cache.get(sig); if (hit) { this.cache.delete(sig); this.cache.set(sig, hit); return this.fg = hit; }
    const W = bmp.width, H = bmp.height, qw = W >> 2, qh = H >> 2, T = this.ft; if (!T || T.W !== W || T.H !== H) { if (T) this.drop(T.q0, T.q1); const t = this.hf ? [gl.RGBA16F, gl.HALF_FLOAT] : [gl.RGBA8, gl.UNSIGNED_BYTE], mk = () => this.fbo([0, 1, 2].map(() => this.tex(t[0], qw, qh, gl.RGBA, t[1]))); this.ft = { W, H, q0: mk(), q1: mk() }; }
    let e; if (this.cache.size > 5) { const [k, v] = this.cache.entries().next().value; this.cache.delete(k); if (v.W === W && v.H === H) e = v; else { this.drop(v.img, v.out, v.sdf); } } if (!e) { e = { W, H, img: this.tex(gl.RGBA8, W, H, gl.RGBA, gl.UNSIGNED_BYTE), out: this.fbo([this.tex(gl.RGBA8, W, H, gl.RGBA, gl.UNSIGNED_BYTE, null, { mip: true })]), sdf: null }; }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.bindTexture(gl.TEXTURE_2D, e.img.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    const n = mw * mh; if (!this.m3 || this.m3.length !== n * 4) this.m3 = new Int8Array(n * 4); const a = this.m3; for (let i = 0, j = 0; i < n; i++, j += 4) { a[j] = m[0][i]; a[j + 1] = m[1][i]; a[j + 2] = m[2][i]; } if (!this.mt || this.mt.w !== mw || this.mt.h !== mh) { this.drop(this.mt); this.mt = this.tex(gl.RGBA8_SNORM, mw, mh, gl.RGBA, gl.BYTE, a); } else { gl.bindTexture(gl.TEXTURE_2D, this.mt.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, mw, mh, gl.RGBA, gl.BYTE, a); }
    this.drop(e.sdf); e.sdf = this.tex(gl.R16F, sd.w, sd.h, gl.RED, gl.FLOAT, sd.d); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    const M = { uMask: this.mt, uMs: [mw, mh], uSteady: o.steady / 100, uSmooth: o.smooth / 100 }, { q0, q1 } = this.ft; this.to(q0); this.use('q0', { uI: e.img, uPx: [1 / qw, 1 / qh], ...M }); this.tri(); for (const [s, d, v] of [[q0, q1, [1 / qw * H / 1280, 0]], [q1, q0, [0, 1 / qh * H / 1280]]]) { this.to(d); this.use('b3', { uA: s.L[0], uB: s.L[1], uC: s.L[2], uPx: [1 / qw, 1 / qh], uD: v }); this.tri(); }
    this.to(e.out); this.use('cut', { uI: e.img, uA: q0.L[0], uB: q0.L[1], uC: q0.L[2], uPx: [1 / W, 1 / H], uHair: o.hair / 100, uClean: o.clean / 100, ...M }); this.tri(); gl.bindTexture(gl.TEXTURE_2D, e.out.L[0].tex); gl.generateMipmap(gl.TEXTURE_2D); this.cache.set(sig, e); return this.fg = e;
  }
  noFigure() { this.fg = null; for (const v of this.cache.values()) this.drop(v.img, v.out, v.sdf); this.cache.clear(); }
  picture(slot, src) { const gl = this.gl; this.drop(this[slot]); if (!src) return this[slot] = null; const t = this.tex(gl.RGBA8, src.width, src.height, gl.RGBA, gl.UNSIGNED_BYTE, null, { mip: true }); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); return this[slot] = t; }

  // ---------------------------------------------------------------- rain
  /* list: results of shapes.build(), with .pic (canvas) and .up */
  setShapes(list) {
    const gl = this.gl; for (const s of this.shapes) for (const q of s.lod) { gl.deleteBuffer(q.v); gl.deleteBuffer(q.i); } if (this.sa) gl.deleteTexture(this.sa.tex); if (this.pa) gl.deleteTexture(this.pa.tex); this.pa = null; const n = Math.max(1, list.length); if (this.sb) gl.deleteTexture(this.sb.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const q of ['sa', 'sb']) { this[q] = { tex: gl.createTexture(), tgt: gl.TEXTURE_2D_ARRAY }; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this[q].tex); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA16F, RES, RES, n, 0, gl.RGBA, gl.FLOAT, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v); }
    const pics = list.filter(s => s.pic); if (pics.length) { this.pa = { tex: gl.createTexture(), tgt: gl.TEXTURE_2D_ARRAY }; const q = 256; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pa.tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, q, q, pics.length); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); pics.forEach((s, i) => { const c = document.createElement('canvas'); c.width = c.height = q; c.getContext('2d').drawImage(s.pic, q * (.5 - FIT), q * (.5 - FIT), 2 * FIT * q, 2 * FIT * q); s.pi = i; gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, q, q, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); }); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    this.shapes = list.map((s, i) => { for (const [q, d] of [[this.sa, s.field], [this.sb, s.slope]]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, q.tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, RES, RES, 1, gl.RGBA, gl.FLOAT, d); } gl.bindVertexArray(null); const lod = s.lods.map(q => { const v = gl.createBuffer(), x = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, v); gl.bufferData(gl.ARRAY_BUFFER, q.pos, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, x); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, q.idx, gl.STATIC_DRAW); return { v, i: x, n: q.idx.length }; }); return { lod, L: i, cm: [s.cx, s.cy], up: s.up || 0, pi: s.pic ? s.pi : -1 }; }); this.setBodies([], [], [], []);
  }
  /* kind, half size and layer of every body, col: Uint8Array with three colours (r g b strength) each */
  setBodies(k, s, l, col) {
    const gl = this.gl, n = k.length; for (const g of this.groups) g.vao.forEach(v => gl.deleteVertexArray(v)); if (!this.ib) { this.ib = gl.createBuffer(); this.cb = gl.createBuffer(); } const ord = [...k.keys()].sort((a, b) => (l[a] > 0) - (l[b] > 0) || k[a] - k[b] || a - b); this.ord = ord; this.bs = s; this.nb = n; this.dyn = new Float32Array(n * 8); const C = new Uint8Array(n * 12); ord.forEach((b, i) => { for (let j = 0; j < 12; j++) C[i * 12 + j] = col[b * 12 + j]; }); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.cb); gl.bufferData(gl.ARRAY_BUFFER, C, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, this.dyn.byteLength, gl.DYNAMIC_DRAW);
    this.groups = []; for (let i = 0; i < n;) { let j = i; const q = ord[i], fr = l[q] > 0; while (j < n && k[ord[j]] === k[q] && (l[ord[j]] > 0) === fr) j++; const S = this.shapes[k[q]], vao = S.lod.map(m => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); for (const [a, o] of [[1, 0], [2, 16]]) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 32, i * 32 + o); gl.vertexAttribDivisor(a, 1); } gl.bindBuffer(gl.ARRAY_BUFFER, this.cb); for (const a of [3, 4, 5]) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.UNSIGNED_BYTE, true, 12, i * 12 + (a - 3) * 4); gl.vertexAttribDivisor(a, 1); } return vao; }); this.groups.push({ vao, S, n: j - i, fr }); i = j; } gl.bindVertexArray(null);
  }
  /* a, b: two baked frames (7 numbers per body), t: between them */
  pose(a, b, t) { const D = this.dyn, na = a ? a.length / 7 : 0, nb = b ? b.length / 7 : 0; this.ord.forEach((q, i) => { const o = i * 8, k = q * 7; if (q >= na || a[k + 1] < -90) { D[o + 3] = 0; return; } const u = q < nb && b[k + 1] > -90 ? t : 0, c = u ? b : a; for (let j = 0; j < 3; j++) D[o + j] = a[k + j] + (c[k + j] - a[k + j]) * u; D[o + 3] = this.bs[q]; let x = a[k + 3], y = a[k + 4], z = a[k + 5], w = a[k + 6]; if (u) { const s = x * c[k + 3] + y * c[k + 4] + z * c[k + 5] + w * c[k + 6] < 0 ? -u : u, m = 1 - u; x = x * m + c[k + 3] * s; y = y * m + c[k + 4] * s; z = z * m + c[k + 5] * s; w = w * m + c[k + 6] * s; const l = 1 / Math.hypot(x, y, z, w); x *= l; y *= l; z *= l; w *= l; } D[o + 4] = x; D[o + 5] = y; D[o + 6] = z; D[o + 7] = w; }); const gl = this.gl; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D); }
  bodies(prog, S, want, lod = 0) { const gl = this.gl; for (const g of this.groups) { if (want !== undefined && g.fr !== want) continue; this.use(prog, { ...S, uSh: this.sa, uSl: this.sb, uL: g.S.L, uCm: g.S.cm, uUp: g.S.up, uPic: g.S.pi }); gl.bindVertexArray(g.vao[lod]); gl.drawElementsInstanced(gl.TRIANGLES, g.S.lod[lod].n, gl.UNSIGNED_SHORT, 0, g.n); } }
  /* one of several moments of a blurred frame: no multisampling, every moment looks through a slightly shifted pixel instead */
  quick(out) { const gl = this.gl, L = out.L[0]; if (!this.qk) { this.qk = { f: new Map(), d: gl.createRenderbuffer() }; gl.bindRenderbuffer(gl.RENDERBUFFER, this.qk.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, this.W, this.H); } let f = this.qk.f.get(L); if (!f) { f = this.fbo([L]); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.qk.d); this.qk.f.set(L, f); } return f; }
  rain(v, sub) {
    let VP = this.vp; if (sub) { const h = (i, b) => { let f = 1, r = 0; for (; i; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; }, x = (h(sub.j + 1, 2) - .5) * 2 / this.W, y = (h(sub.j + 1, 3) - .5) * 2 / this.H; VP = VP.slice(); for (let c = 0; c < 16; c += 4) { VP[c] += x * VP[c + 3]; VP[c + 1] += y * VP[c + 3]; } }
    const gl = this.gl, r = v.rain, G = [r.thick, Math.min(r.thick * .98, Math.max(.02, r.round)), r.puff, 0]; this.rainTargets(); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    // seen by the light
    this.to(this.shm); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3); this.bodies('bz', { uVP: this.lvp, uG: G }); if (this.fg && v.fig) { this.use('fsh', { uP: this.pl, uLVP: this.lvp, uFig: this.fg.out.L[0] }); gl.bindVertexArray(this.vao0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.disable(gl.POLYGON_OFFSET_FILL);
    // distance from the camera, blurred: what lies deeper than its surroundings gets darker
    this.to(this.z); gl.clear(gl.DEPTH_BUFFER_BIT); this.bodies('bz', { uVP: this.vp, uG: G }); gl.disable(gl.DEPTH_TEST); const w = this.a0.w, h = this.a0.h, far = CAM + r.size * .9, b = r.size * .5 / 2 * h / 8.5; this.to(this.a0); this.use('ao', { uZ: this.z.L[0], uPx: [1 / w, 1 / h], uN: [...this.nf, far] }); this.tri(); for (const [s, d, q] of [[this.a0, this.a1, [b / w, 0]], [this.a1, this.a0, [0, b / h]]]) { this.to(d); this.use('aob', { uZ: s.L[0], uPx: [1 / w, 1 / h], uD: q }); this.tri(); }
    // the bodies themselves
    const f = FINISH[r.finish] || FINISH.satin, S = { uTap: sub ? [3, sub.j * 3, sub.k * 3] : [10, 0, 10], uVP: VP, uG: G, uM: f[1], uM2: f[2], uKey: this.key, uCam: [0, 0, CAM], uTop: v.sky, uBot: v.ground, uL0: [r.light, 5, 0], uShadow: { tex: this.shm.L[0].tex }, uLVP: this.lvp, uSpx: 1 / this.sn, uDark: r.dark, uDepth: this.a0.L[0], uPx: [1 / this.W, 1 / this.H], uAo: r.ao / r.size, uPics: this.pa || this.sa };
    const layer = (fr, out) => { this.to(sub ? this.quick(out) : this.multi()); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); this.bodies('body', S, fr, r.size * this.H / 2 > 130 ? sub ? 2 : 3 : 1); gl.disable(gl.DEPTH_TEST); if (sub) return; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, out.f); gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST); };
    layer(false, this.objs); if (!sub) { gl.bindTexture(gl.TEXTURE_2D, this.objs.L[0].tex); gl.generateMipmap(gl.TEXTURE_2D); } this.hasFront = this.groups.some(g => g.fr); if (this.hasFront) { this.front ||= this.fbo([this.tex(gl.RGBA8, this.W, this.H, gl.RGBA, gl.UNSIGNED_BYTE)]); layer(true, this.front); }
  }

  // ---------------------------------------------------------------- text: glyphs from an atlas
  glyphs(list, n, atlas) { const gl = this.gl; if (!this.tb) { this.tb = gl.createBuffer(); this.tv = gl.createVertexArray(); gl.bindVertexArray(this.tv); gl.bindBuffer(gl.ARRAY_BUFFER, this.tb); for (const [a, c, o] of [[0, 4, 0], [1, 4, 16], [2, 1, 32]]) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, c, gl.FLOAT, false, 36, o); gl.vertexAttribDivisor(a, 1); } gl.bindVertexArray(null); } gl.bindBuffer(gl.ARRAY_BUFFER, this.tb); gl.bufferData(gl.ARRAY_BUFFER, list.subarray(0, n * 9), gl.DYNAMIC_DRAW); this.tn = n; if (this.at !== atlas || this.av !== atlas.ver) { this.at = atlas; this.av = atlas.ver; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); this.picture('atx', atlas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); } }

  /* v: { place: [x, y, half w, half h], back, fig: edge settings, rain, text, post, sky, ground } */
  draw(v, sub) {
    const gl = this.gl, { W, H } = this, px = [1 / W, 1 / H], F = this.fg && v.fig, one = this.one; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); this.pl = v.place; const rain = v.rain && this.nb > 0; let O, Q; if (rain) { if (sub) [O, Q] = this.mean(v, sub); else { this.rain(v); O = this.objs.L[0]; Q = this.front?.L[0]; } }
    const B = v.back, P = { uP: v.place, uCw: [this.hw, 1], uSdf: F ? this.fg.sdf : one, uPx: px }, sd = v.shadow || [0, 0, .02, 0], pic = B.type === 'image' ? this.bgi : B.type === 'video' ? this.vid : null; this.to(this.comp);
    this.use('back', { ...P, uT: { i: B.type === 'video' ? 9 : BGTYPES.indexOf(B.type) }, uA: hex(B.c1), uB: hex(B.c2), uAng: B.angle * Math.PI / 180, uSc: .012 + B.scale / 100 * .16, uBl: B.blur / 100, uDim: B.dim / 100, uImg: pic || one, uImgS: pic ? [pic.w, pic.h] : [1, 1], uObj: rain ? O : one, uOb: rain ? 1 : 0, uFs: F && !(v.fig.kind > 2.5) ? 1 : 0, uSd: sd }); this.tri();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (v.text && this.tn) { this.use('txt', { uS: [W, H], uAt: this.atx, uInk: hex(v.text.ink), uInk2: hex(v.text.ink2 || v.text.ink) }); gl.bindVertexArray(this.tv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.tn); }
    if (rain) { this.use('lay', { uTx: O, uPx: px, uK: 1 }); this.tri(); }
    if (F) { const e = v.fig; let bk = one; if (e.wrap > 0) { gl.disable(gl.BLEND); bk = this.comp.L[0]; if (!this.wr || this.wr.w !== W >> 2 || this.wr.h !== H >> 2) { this.drop(this.wr); this.wr = this.fbo([this.tex(gl.RGBA8, W >> 2, H >> 2, gl.RGBA, gl.UNSIGNED_BYTE, null, { mip: true })]); } this.to(this.wr); this.use('lay', { uTx: bk, uPx: [1 / this.wr.w, 1 / this.wr.h], uK: 1 }); this.tri(); bk = this.wr.L[0]; gl.bindTexture(gl.TEXTURE_2D, bk.tex); gl.generateMipmap(gl.TEXTURE_2D); this.to(this.comp); gl.enable(gl.BLEND); }
      this.use('fig', { ...P, uFig: this.fg.out.L[0], uFs: [this.fg.W, this.fg.H], uE: [e.grow, e.feather, e.blur, 1], uKind: e.kind, uIm: this.fg.img, uO: [e.width, e.thin, e.lift, e.rough], uOc: hex(e.color), uShd: rain ? v.rain.dark : 0, uAoF: rain ? v.rain.ao / v.rain.size * .55 : 0, uZ0: CAM, uDepth: rain ? this.a0.L[0] : one, uShadow: { tex: rain ? this.shm.L[0].tex : this.dummy() }, uLVP: this.lvp, uSpx: 1 / (this.sn || 1), uBk: bk, uWrap: e.wrap, uWhite: e.white || 0 }); this.tri(); }
    if (rain && this.hasFront) { this.use('lay', { uTx: Q, uPx: px, uK: 1 }); this.tri(); }
    gl.disable(gl.BLEND); const p = v.post || {}; this.to(null); this.use('post', { uTx: this.comp.L[0], uPx: px, uF: [p.fringe || 0, p.grain || 0, p.vig || 0, 0], uSeed: p.seed || 0 }); this.tri();
  }
  /* motion blur: several moments of the same frame, averaged. pose(j) sets the bodies */
  average(k, pose, v) { this.draw(v, { k, pose }); }
  mean(v, { k, pose }) {
    const gl = this.gl, { W, H } = this, f = this.hf ? [gl.RGBA16F, gl.HALF_FLOAT] : [gl.RGBA8, gl.UNSIGNED_BYTE], mk = () => this.fbo([this.tex(f[0], W, H, gl.RGBA, f[1], null, { mip: true })]); this.ac ||= mk(); let two = false;
    for (let j = 0; j < k; j++) { pose(j); this.rain(v, { j, k }); two = this.hasFront; if (two) this.ad ||= mk(); for (const [s, d] of two ? [[this.objs, this.ac], [this.front, this.ad]] : [[this.objs, this.ac]]) { this.to(d); if (!j) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.use('lay', { uTx: s.L[0], uPx: [1 / W, 1 / H], uK: 1 / k }); this.tri(); gl.disable(gl.BLEND); } }
    gl.bindTexture(gl.TEXTURE_2D, this.ac.L[0].tex); gl.generateMipmap(gl.TEXTURE_2D); if (two) { gl.bindTexture(gl.TEXTURE_2D, this.ad.L[0].tex); gl.generateMipmap(gl.TEXTURE_2D); } return [this.ac.L[0], this.ad?.L[0]];
  }
  dummy() { const gl = this.gl; if (!this.dsh) { const t = this.tex(gl.DEPTH_COMPONENT24, 1, 1, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); this.dsh = t; } return this.dsh.tex; }
  /* the cutting table: v: [x, y, half w, half h] of the whole clip frame, mode 0 plain colour, 1 marked, 2 mask, 3 the clip */
  table(v, place, mode, colour) { const gl = this.gl, F = this.fg && mode < 3; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); this.to(null); this.use('raw', { uP: place || [0, 0, 1, 1], uCw: [this.hw, 1], uSdf: this.one, uPx: [1 / this.W, 1 / this.H], uImg: this.vid || this.one, uImgS: [1, 1], uFig: F ? this.fg.out.L[0] : this.one, uV: v, uMode: F ? mode : 3, uA: hex(colour || '#ffffff') }); this.tri(); }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
