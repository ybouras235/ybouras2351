// All GLSL. Colours are linear HDR in the scene target; the composite pass adds water and tone-maps.
export const WAVES = [[.9,.45,2.1,.0085,1.5],[-.5,.87,3.0,.0060,1.9],[.2,-.98,4.3,.0036,2.4],[-.97,-.25,5.7,.0024,2.9]];
const waveGLSL = WAVES.map(([x, z, k, a, w]) =>
  `ph=${k.toFixed(3)}*(${x.toFixed(3)}*p.x+${z.toFixed(3)}*p.y)+uTime*${w.toFixed(3)};r+=${a.toFixed(5)}*vec3(sin(ph),${(k*x).toFixed(4)}*cos(ph),${(k*z).toFixed(4)}*cos(ph));`).join('\n');

export const common = /* glsl */`
precision highp float;
uniform float uTime, uRaw;
uniform vec3 uSun, uSunR;
uniform vec4 uPool;            // half x, half z, corner radius, depth
uniform mat4 uShadowMat;
uniform sampler2D uShadow, uPalm, uCaus, uSim;
uniform float uPalmScale, uCope;
const float TOP=.42, BAND=.27;
#define C(r,g,b) pow(vec3(r,g,b),vec3(2.2))
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.5+noise(p*2.1+7.3)*.27+noise(p*4.3+1.7)*.15+noise(p*8.7+4.1)*.08;}
float sdPool(vec2 p){vec2 q=abs(p)-uPool.xy+uPool.z;return length(max(q,0.))+min(max(q.x,q.y),0.)-uPool.z;}
vec2 simUV(vec2 p){return p/(2.*uPool.xy)+.5;}
vec3 waves(vec2 p){float ph;vec3 r=vec3(0);
${waveGLSL}
 return r;}
// Straightens refracted sun rays so one shadow map serves both sides of the surface.
vec3 warp(vec3 p){if(p.y<0.){vec3 s=p-uSunR*(p.y/uSunR.y);p=s+uSun*(p.y/uSun.y);}return p;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 tone(vec3 c){c*=1.02;float p=max(c.r,max(c.g,c.b));if(p>.72){float n=1.-.0784/(p-.72+.28);c*=n/p;c=mix(c,vec3(n),1.-1./(.12*(p-n)+1.));}
 return pow(max(c,0.),vec3(1./2.2));}
#ifdef LIT
float flowerShadow(vec3 w,float bias){
 vec3 q=(uShadowMat*vec4(w,1.)).xyz;if(any(greaterThan(abs(q.xy-.5),vec2(.49))))return 1.;
 float a=ign(gl_FragCoord.xy)*6.2832,zb=0.,n=0.;
 for(int i=0;i<6;i++){float f=float(i)+.5,r=sqrt(f/6.)*.011,t=a+f*2.4;float d=texture2D(uShadow,q.xy+r*vec2(cos(t),sin(t))).r;if(d<q.z-bias){zb+=d;n++;}}
 if(n<.5)return 1.;
 float rad=clamp((q.z-zb/n)*.11,.0012,.011),s=0.;
 for(int i=0;i<12;i++){float f=float(i)+.5,r=sqrt(f/12.)*rad,t=a+f*2.4;s+=step(q.z-bias,texture2D(uShadow,q.xy+r*vec2(cos(t),sin(t))).r);}
 return s/12.;}
float sunlight(vec3 p,float bias){
 vec3 w=warp(p);vec2 g=w.xz-uSun.xz*(w.y/uSun.y);
 vec2 uv=g/uPalmScale+.5;uv+=.0035*vec2(sin(uTime*.7+uv.y*5.),cos(uTime*.55+uv.x*6.));
 float palm=.5*(texture2D(uPalm,uv,.6).r+texture2D(uPalm,uv+.002,2.).r);
 float s=mix(.26,1.,palm);
 if(w.y<TOP-.01){vec3 e=w+uSun*((TOP-w.y)/uSun.y);float soft=.02+.05*(TOP-w.y);s*=1.-smoothstep(-soft,soft,sdPool(e.xz)+.07);}
 return s*flowerShadow(w,bias);}
vec3 caustics(vec3 p){
 vec2 g=p.xz-uSunR.xz*(p.y/uSunR.y);float d=clamp(-p.y*1.2,0.,1.);
 vec2 s=uTime*vec2(.013,.009);
 vec3 c=vec3(texture2D(uCaus,g/3.4+s).r,texture2D(uCaus,g/3.4+s+.0022).r,texture2D(uCaus,g/3.4+s+.0044).r);
 vec2 uv=simUV(g),e=.07/(2.*uPool.xy);
 float lap=(texture2D(uSim,uv+vec2(e.x,0)).g-texture2D(uSim,uv-vec2(e.x,0)).g+texture2D(uSim,uv+vec2(0,e.y)).b-texture2D(uSim,uv-vec2(0,e.y)).b)/.14;
 return max(mix(vec3(1),.50+c*1.25,d)-clamp(lap*.2,-1.1,.5)*d,.15);}
vec3 light(vec3 p,vec3 n,float wrap,float bias){
 float nl=max((dot(n,uSun)+wrap)/(1.+wrap),0.);
 vec3 s=vec3(1.72,1.56,1.30)*nl*(nl>0.?sunlight(p,bias):0.);if(p.y<0.)s*=caustics(p);
 return s+mix(vec3(.40,.37,.31),vec3(.50,.62,.74),n.y*.5+.5)*.58;}
#endif
`;

export const archVert = common + /* glsl */`
attribute float aS;varying vec3 vP,vN;varying float vS;
void main(){vP=position;vN=normal;vS=aS;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;

export const archFrag = '#define LIT\n' + common + /* glsl */`
varying vec3 vP,vN;varying float vS;uniform float uKind;
float line(float x,float w){float f=fwidth(x),d=abs(fract(x)-.5);return smoothstep(.5-w-f,.5-w+f*.5,d)*clamp(.35/f,0.,1.);}
vec3 stone(vec2 p,float id){
 vec2 q=p+id*vec2(17.3,9.1);float v=fbm(q*vec2(.9,3.6)+fbm(q*1.3)*1.6),f=fbm(q*6.);
 vec3 c=mix(C(.85,.79,.70),C(.955,.925,.865),smoothstep(.25,.72,v));
 c*=.93+.13*f;c*=.955+.09*hash(vec2(id,3.7));
 float pit=noise(q*vec2(26.,58.))*noise(q*vec2(13.,21.)+5.);
 return c*(1.-.34*smoothstep(.56,.72,pit));}
void main(){
 vec3 n=normalize(vN),p=vP,alb;float ao=1.,o=sdPool(p.xz);
 if(uKind<.5){ // floor mosaic
  vec2 t=p.xz/.26;float id=hash(floor(t));
  alb=mix(C(.62,.84,.85),C(.84,.96,.94),id);
  float e=abs(o+.62);alb=mix(alb,C(.10,.47,.55),smoothstep(.14,.13,e)*(.75+.25*id));
  alb=mix(alb,C(.90,.96,.94),max(line(t.x,.05),line(t.y,.05))*.8);
  ao=.72+.28*smoothstep(0.,-.55,o);
 }else if(uKind<1.5){ // swept wall, band, coping
  if(p.y<BAND-.002&&n.y<.9){
   float y=(p.y+.0)/.135;
   if(p.y>-.135){vec2 t=vec2(vS/.135,y);float k=mod(floor(t.x)+floor(t.y),2.);
    alb=mix(C(.95,.96,.92),C(.05,.38,.47),k);alb*=.93+.14*hash(floor(t));
    alb=mix(alb,C(.86,.90,.87),max(line(t.x,.05),line(t.y,.05))*.8);
   }else{vec2 t=vec2(vS,p.y)/.26;alb=mix(C(.68,.89,.90),C(.84,.96,.94),hash(floor(t)+9.));
    alb=mix(alb,C(.90,.96,.94),max(line(t.x,.045),line(t.y,.045))*.6);}
   ao=mix(1.,.62,smoothstep(.06,BAND,p.y))*(.72+.28*smoothstep(-uPool.w,-uPool.w+.6,p.y));
  }else{float t=vS/.92;alb=stone(vec2(vS,o*1.4),floor(t)+40.);
   float j=line(t,.006);alb*=1.-.45*j;alb*=1.+.05*smoothstep(.7,.0,n.y);}
 }else{ // deck pavers
  vec2 t=p.xz/vec2(1.5,1.);t.x+=.5*mod(floor(t.y),2.);vec2 i=floor(t);float id=hash(i)*50.+i.x;
  vec2 q=hash(i+3.)>.5?p.xz:p.zx;alb=stone(q,id);
  float j=max(line(t.x,.005),line(t.y,.0075));j=max(j,smoothstep(.016,.008,abs(o-uCope)));alb*=1.-.45*j;}
 vec3 c=alb*light(p,n,0.,.0022)*ao;
 if(uKind>.5&&uKind<1.5&&p.y<TOP-.03&&p.y>0.&&n.y<.5){ // light dancing off the water
  float g=texture2D(uCaus,vec2(vS*.32+uTime*.02,p.y*.9-uTime*.03)).r;
  c+=alb*(vec3(.30,.42,.40)+vec3(.95,.95,.78)*g*.55)*exp(-p.y*1.8);}
 gl_FragColor=vec4(c,1.);}`;

const flowerV = /* glsl */`
attribute vec4 aP;             // t along petal, u across, part, random
uniform float uFlex;varying vec3 vP,vN;varying vec4 vA;varying vec3 vL;
void main(){vA=aP;vL=position;vec3 q=position;
 if(aP.z<.5){float f=uFlex+.018*sin(uTime*1.7+aP.w*20.);q.y+=f*aP.x*aP.x*.55;q.xz*=1.-abs(f)*.16*aP.x;}
 vec4 w=modelMatrix*vec4(q,1.);vP=w.xyz;vN=mat3(modelMatrix)*normal;`;
export const flowerVert = common + flowerV + 'gl_Position=projectionMatrix*viewMatrix*w;}';
export const shadowVert = common + `void main(){vec4 w=modelMatrix*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*vec4(warp(w.xyz),1.);}`;
export const shadowFrag = `precision highp float;void main(){gl_FragColor=vec4(gl_FragCoord.z,0.,0.,1.);}`;

export const flowerFrag = '#define LIT\n' + common + /* glsl */`
uniform vec3 uTip,uMid,uThroat,uGlow;uniform vec4 uMark; // throat size, stripe, freckle, vein
uniform float uTint,uLap;
varying vec3 vP,vN,vL;varying vec4 vA;
void main(){
 vec3 N=normalize(vN),V=normalize(cameraPosition-vP);if(!gl_FrontFacing)N=-N;
 float t=vA.x,u=vA.y,part=vA.z;vec3 alb,c;
 if(part<.5){
  alb=mix(uMid,uTip,smoothstep(.25,1.,t+.12*abs(u)));
  float v=abs(fract((u*(1.15-.35*t))*5.5+.5)-.5)*2.;
  float vein=smoothstep(.22,.0,v)*(1.-t*.75);alb*=1.-uMark.w*vein;
  float ray=uMark.x*(1.+.28*sin(u*16.+vA.w*9.)*(1.-abs(u)));
  alb=mix(uThroat,alb,smoothstep(ray*.45,ray*1.25,t));
  alb=mix(alb,uThroat,uMark.y*smoothstep(.34,.02,abs(u))*smoothstep(1.,.45,t));
  if(uMark.z>0.){vec2 g=vec2(u*5.,t*15.);vec2 i=floor(g);vec2 h=vec2(hash(i+vA.w*31.),hash(i+7.));
   float d=length((fract(g)-.25-.5*h)*vec2(.8,1.));alb=mix(alb,uThroat*.5,uMark.z*smoothstep(.2,.1,d)*smoothstep(.72,.35,t)*smoothstep(.08,.2,t)*step(.35,h.x));}
  alb*=mix(1.,.60,smoothstep(.15,1.,-u)*(1.-t*.62)*uLap);alb*=1.+.10*smoothstep(.7,1.,u)*t;
  alb*=1.+uTint*.09;alb*=.97+.06*noise(vL.xz*40.);
  alb*=mix(.66,1.,smoothstep(0.,.35,t));
 }else if(part<1.5)alb=mix(C(.30,.48,.18),C(.56,.70,.32),t);
 else if(part<2.5)alb=mix(uThroat,uMid,.55);
 else if(part<3.5)alb=C(1.,.80,.20);
 else alb=C(.52,.20,.08);
 if(uRaw>.5){float d=dot(N,uSun);c=alb*(vec3(1.5,1.42,1.28)*max(d*.7+.3,0.)+.42);if(part<.5)c+=uGlow*alb*.35*max(-d,0.);gl_FragColor=vec4(tone(c),1.);return;}
 c=alb*light(vP+N*.012,N,.12,.0030);
 if(part<.5){ // sun through the petal
  float s=sunlight(vP-N*.02+uSun*.03,.0045);
  float back=max(dot(-N,uSun)+.25,0.);
  c+=alb*uGlow*vec3(1.9,1.65,1.3)*s*back*(.35+.65*t)*(vP.y<0.?.7:1.);
  float sh=pow(max(dot(N,normalize(uSun+V)),0.),26.);c+=vec3(1.,.9,.75)*sh*.16*s;
  c+=alb*.16*pow(1.-max(dot(N,V),0.),3.);}
 gl_FragColor=vec4(c,1.);}`;

export const dropVert = common + `attribute vec4 aD;varying vec3 vN,vP;void main(){vec3 w=position*aD.w+aD.xyz;vN=position;vP=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
export const dropFrag = common + `varying vec3 vN,vP;void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
 float f=pow(1.-max(dot(N,V),0.),2.);vec3 c=mix(C(.45,.82,.86),vec3(.95,1.05,1.1),f);
 c+=vec3(5.,4.6,3.8)*pow(max(dot(N,normalize(uSun+V)),0.),60.)+vec3(.5)*pow(max(dot(-N,uSun),0.),3.);gl_FragColor=vec4(c,1.);}`;

export const quadVert = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
// Tileable caustic web: ridges between drifting cells, two scales.
export const causFrag = /* glsl */`precision highp float;varying vec2 vUv;uniform float uTime;
vec2 h2(vec2 p,float n){p=mod(p,n);return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
float web(vec2 p,float n,float s){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h2(i+g,n);o=.5+.42*sin(uTime*s+6.2831*o);float d=length(g+o-f);if(d<a){b=a;a=d;}else b=min(b,d);}
 return b-a;}
void main(){vec2 w=vec2(sin(6.2831*vUv.y*2.+uTime*.5),cos(6.2831*vUv.x*2.+uTime*.43))*.022+vec2(sin(6.2831*vUv.y*5.-uTime*.7),cos(6.2831*vUv.x*5.+uTime*.6))*.008;
 vec2 q=vUv+w;float a=web(q*5.,5.,.85),b=web(q*8.+.37,8.,1.1);
 float c=exp(-a*9.)*.85+exp(-b*11.)*.5+exp(-(a+b)*6.)*.9+.16*(1.-a);
 gl_FragColor=vec4(c,c,c,1.);}`;

export const waterFrag = '#define LIT\n' + common + /* glsl */`
varying vec2 vUv;uniform sampler2D uScene,uDepth,uRipple;uniform mat4 uInvVP,uVP;uniform vec3 uCam;uniform vec3 uWhirl;
vec3 world(vec2 uv){vec4 q=uInvVP*vec4(vec3(uv,texture2D(uDepth,uv).r)*2.-1.,1.);return q.xyz/q.w;}
float height(vec2 p){return texture2D(uSim,simUV(p)).r+waves(p).x;}
vec3 sky(vec3 r){vec3 c=mix(C(.90,.95,.97),C(.34,.66,.90),pow(clamp(r.y,0.,1.),.6));
 float s=max(dot(r,uSun),0.);return c*1.25+vec3(1.,.85,.6)*(pow(s,8.)*.5+pow(s,90.)*3.);}
vec3 reflection(vec3 p,vec3 r){
 vec2 t2=(sign(r.xz)*uPool.xy-p.xz)/(r.xz+sign(r.xz)*1e-4);float t=max(min(t2.x,t2.y),0.),y=p.y+t*r.y;
 if(y>TOP)return sky(r);if(y>BAND)return C(.86,.79,.67);
 vec2 w=p.xz+r.xz*t;float s=t2.x<t2.y?w.y:w.x;float k=mod(floor(s/.135)+floor(y/.135),2.);
 return mix(C(.90,.93,.90),C(.05,.36,.45),k)*.75;}
void main(){
 vec3 col=texture2D(uScene,vUv).rgb,P=world(vUv),rd=normalize(P-uCam);float tS=distance(P,uCam);
 if(rd.y<-.01){
  float t=-uCam.y/rd.y;
  for(int i=0;i<7;i++){vec3 q=uCam+rd*t;t+=.65*(q.y-height(q.xz))/-rd.y;}
  vec3 p=uCam+rd*t;float edge=sdPool(p.xz);
  if(edge<.02&&t<tS){
   vec4 s=texture2D(uSim,simUV(p.xz));vec3 w=waves(p.xz);
   vec2 a=p.xz;vec2 wr=p.xz-uWhirl.xy;float wd=length(wr),wa=uWhirl.z*1.1*exp(-wd*.9)*sin(uTime*.5);
   a=uWhirl.xy+mat2(cos(wa),sin(wa),-sin(wa),cos(wa))*wr;
   vec2 d1=texture2D(uRipple,a/2.3+uTime*vec2(.021,.013)).rg-.5,d2=texture2D(uRipple,a.yx/1.05-uTime*vec2(.017,.026)).rg-.5;
   vec2 sl=s.gb+w.yz+d1*.16+d2*.10;
   vec3 n=normalize(vec3(-sl.x,1.,-sl.y));
   // refraction: shrink the offset until it lands on something submerged, so nothing above water ghosts
   float thick=min(tS-t,3.);vec2 uv=vUv;vec3 W=P;
   float k=.30*thick;
   for(int i=0;i<4;i++){vec4 c4=uVP*vec4(P-k*vec3(n.x,0.,n.z),1.);vec2 u2=c4.xy/c4.w*.5+.5;
    if(all(greaterThan(u2,vec2(0)))&&all(lessThan(u2,vec2(1)))){vec3 w2=world(u2);
     if(w2.y<height(w2.xz)-.004&&sdPool(w2.xz)<.03){uv=u2;W=w2;break;}}k*=.45;}
   vec3 under=texture2D(uScene,uv).rgb;
   float path=distance(W,p)+max(-W.y,0.)*.55;
   vec3 tr=exp(-vec3(.62,.135,.125)*path);
   float sun=sunlight(p+vec3(0.,.015,0.),.012);
   vec3 scat=vec3(.030,.37,.41)*(.46+.54*sun);
   col=under*tr+scat*(1.-tr)*.9;
   vec3 v=-rd;float F=.035+.965*pow(1.-max(dot(n,v),0.),5.);
   vec3 r=reflect(rd,n);r.y=abs(r.y);
   col=mix(col,reflection(p,r),clamp(F*1.35,0.,1.));
   // crests catch the sky, troughs lose it
   col+=vec3(.55,.75,.80)*clamp(dot(s.gb,normalize(uSun.xz))*.36,-.16,.5);
   // sun glitter
   vec2 g1=texture2D(uRipple,a/.62+uTime*vec2(.05,-.03)).rg-.5,g2=texture2D(uRipple,a.yx/.37-uTime*vec2(.04,.06)).rg-.5;
   vec2 gs=sl+g1*.30+g2*.26;vec3 gn=normalize(vec3(-gs.x,1.,-gs.y));
   float h=max(dot(gn,normalize(uSun+v)),0.);
   col+=vec3(1.,.93,.78)*(pow(h,1500.)*9.+pow(h,140.)*.10)*sun;
   // foam and meniscus
   float fo=s.a*smoothstep(.30,.85,fbm(a*9.+d1*3.)+s.a*.35);
   fo+=.30*smoothstep(-.045,-.008,edge)*(.6+.4*noise(p.xz*14.+uTime*.4));
   col=mix(col,vec3(.93,1.0,.98)*(.55+.5*sun),clamp(fo,0.,.72));
  }}
 col=tone(col);col+=(ign(gl_FragCoord.xy)-.5)/255.;gl_FragColor=vec4(col,1.);}`;
