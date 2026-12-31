// WebGL2 レンダラー。深さを持つ見下ろし視点で、足元の奈落まで一続きに描く
import type { Scar } from "../world/scar";
import { MESH } from "./whale";
export const TILT = 0.5;
export const D = 1100; // 視点の高さ
const ZA = -0.7283,
  ZB = 1.0809; // 奥行きの割り当て(高さ+700 から -8800 まで)
const BF = 16,
  SF = 12,
  LF = 8,
  GF = 16;
export const CUT_R = 34,
  CUT_Z = 22; // 「一線」が穿つ半径と高さ
const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform vec2 uCam,uS;uniform float uTilt;
`;
const PROJ = `vec4 proj(vec3 p){float w=1.-p.z/${D}.;vec2 q=p.xy-uCam;q.y-=p.z*uTilt;return vec4(q.x*uS.x,-q.y*uS.y,${ZA}+${ZB}*w,w);}
`;
/** 影の落ちる向き。高さ1につき床の上でずれる量 */
const SUN = "vec2(.5,.36)",
  SZ = 900;
const AXLE = `uniform vec4 uAx;uniform vec2 uRo;vec3 axle(vec3 w){if(uRo.y==0.)return w;vec2 P=vec2(-uAx.w,uAx.z);float q=dot(w.xy-uAx.xy,P),h=w.z-uRo.x,c=cos(uRo.y),s=sin(uRo.y),k=q*c-h*s;return vec3(w.xy+P*(k-q),uRo.x+q*s+h*c);}`;
const V_SHD =
  `#version 300 es
precision highp float;` +
  AXLE +
  `layout(location=0) in vec3 aP;layout(location=2) in vec4 i0;layout(location=3) in vec4 i1;layout(location=5) in vec4 i3;uniform vec3 uSh;
void main(){vec3 s=i1.xyz;float tp=1.-i1.w*aP.z;vec3 l=vec3(aP.xy*s.xy*tp,aP.z*s.z);l.x+=i3.z*aP.z;float c=cos(i0.w),n=sin(i0.w);vec3 w=vec3(i0.x+l.x*c-l.y*n,i0.y+l.x*n+l.y*c,i0.z+l.z);w=axle(w);
 gl_Position=vec4((w.xy+${SUN}*w.z-uSh.xy)*uSh.z,-w.z/${SZ}.,1.);}`;
const F_SHD = `#version 300 es
precision mediump float;void main(){}`;
/** 影の中かどうか。1で光が届く */
export const SHADE = `uniform highp sampler2DShadow uShd;uniform vec3 uSh;uniform float uTx;
float sunlit(vec3 P){vec2 q=(P.xy+${SUN}*P.z-uSh.xy)*uSh.z*.5+.5;if(q.x<.002||q.y<.002||q.x>.998||q.y>.998||P.z<-850.)return 1.;float d=.5-P.z/${SZ * 2}.-.0009;vec2 t=vec2(uTx,0.);
 return (texture(uShd,vec3(q+t.xy*.9+t.yx*.4,d))+texture(uShd,vec3(q-t.xy*.4+t.yx*.9,d))+texture(uShd,vec3(q-t.xy*.9-t.yx*.4,d))+texture(uShd,vec3(q+t.xy*.4-t.yx*.9,d)))*.25;}
/** 面の荒れを光の当たりに移す */
vec3 rough(vec3 N,vec3 P,float h,float k){vec3 dx=dFdx(P),dy=dFdy(P),a=cross(dy,N),b=cross(N,dx);float t=dot(dx,a);vec3 g=sign(t)*(dFdx(h)*a+dFdy(h)*b);return normalize(abs(t)*N-g*k+N*1e-6);}
`;
const V_FULL = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
const CUTS = `uniform vec4 uCut[4];uniform vec2 uCutT[4];
// 一線の軸からの距離。軸より上は溝として開く
float cutD(vec3 p,int i){vec2 a=uCut[i].xy,d=uCut[i].zw,r=p.xy-a;float f=dot(r,d);if(f<0.||uCutT[i].x<0.)return 1e5;float s=abs(r.x*d.y-r.y*d.x);return p.z>${CUT_Z}.?s:length(vec2(s,p.z-${CUT_Z}.));}
`;
const V_BOX =
  HEAD +
  PROJ +
  AXLE +
  `
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 i0;layout(location=3) in vec4 i1;layout(location=4) in vec4 i2;layout(location=5) in vec4 i3;
out vec3 vW,vL;flat out vec3 vN,vC,vSz,vNl;flat out float vM,vE,vSeed,vMk;
void main(){vec3 s=i1.xyz;float tp=1.-i1.w*aP.z;vec3 l=vec3(aP.xy*s.xy*tp,aP.z*s.z);l.x+=i3.z*aP.z;float c=cos(i0.w),n=sin(i0.w);
 vec3 w=vec3(i0.x+l.x*c-l.y*n,i0.y+l.x*n+l.y*c,i0.z+l.z);vN=vec3(aN.x*c-aN.y*n,aN.x*n+aN.y*c,aN.z);if(uRo.y!=0.){vec2 P=vec2(-uAx.w,uAx.z);float q=dot(vN.xy,P),k=cos(uRo.y),m=sin(uRo.y),j=q*k-vN.z*m;vN=vec3(vN.xy+P*(j-q),q*m+vN.z*k);w=axle(w);}vNl=aN;vL=l;vW=w;vC=i2.rgb;vM=i2.a;vE=i3.x;vSeed=i3.y;vMk=i3.w;vSz=s;
 gl_Position=proj(w);}`;
const F_BOX =
  HEAD +
  CUTS +
  SHADE +
  `
in vec3 vW,vL;flat in vec3 vN,vC,vSz,vNl;flat in float vM,vE,vSeed,vMk;layout(location=0) out vec4 o;layout(location=1) out vec4 e;
uniform sampler2D uNoise,uScar,uMask,uDecal;uniform vec2 uWorld;uniform float uT;uniform vec4 uP;uniform vec2 uOpen;
float n(vec2 p){return texture(uNoise,p/256.).r;}
float hs(vec2 p){p=fract(p*vec2(.1031,.1030)+vSeed*.37);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.);}
// 大きさの違う区画を重ねた構造物の肌
vec2 skin(vec2 p,float fw){float v=0.,ln=1.;float s=520.;for(int i=0;i<3;i++){float fd=clamp(s/(fw*7.)-.6,0.,1.);if(fd<=0.)break;vec2 c=p/s*(i==1?vec2(1.7,.55):vec2(.7,1.5));float rw=floor(c.y);c.x=c.x*(.35+1.5*hs(vec2(rw,float(i)*9.)))+hs(vec2(rw,3.+float(i)))*5.;vec2 id=floor(c),f=fract(c);float h=hs(id+float(i)*17.);
  vec2 ed=min(f,1.-f)*s;float g=min(ed.x,ed.y);float lw=i==0?2.2:i==1?1.3:.7;ln*=mix(1.,.60+.40*smoothstep(lw,lw+fw*1.4+.4,g),fd);v+=(h-.5)*fd*(.42-.06*float(i));if(h>.78)v-=.16*fd*step(.45,fract(f.x*9.));else if(h<.12)v-=.30*fd*smoothstep(.12,.2,ed.x/s)*smoothstep(.1,.2,ed.y/s);s*=.30;}return vec2(v,ln);}
void main(){
 vec3 col=vC,em=vec3(0.);vec3 N=vN,SL=normalize(vec3(-.45,-.25,.86)),VV=normalize(vec3(uCam.x,uCam.y+1100.*uTilt,1100.)-vW);float shi=0.,shp=24.,flat0=0.;float dif=0.;
 vec2 mv=vec2(0.);if(vMk<-.5){float q=-vMk-1.;mv=vec2(mod(q,1024.)-512.,floor(q/1024.)-512.);}
 vec2 sc=texture(uScar,(vW.xy-mv)/uWorld).rg;
 bool wall=(vM>.5&&vM<1.5)||(vM>3.5&&vM<4.5);
 if(wall&&vW.z>.6){float j=sc.r+(n(vW.xy*4.+vW.z*1.3)-.5)*.34*step(.02,sc.r);if(j>.5)discard;col*=1.-.55*smoothstep(.06,.5,j)*step(.02,sc.r);}
 if(wall&&uOpen.y>0.&&vW.z>1.&&vW.y>uOpen.x){if(fract(sin(dot(floor(gl_FragCoord.xy/2.),vec2(12.9898,78.233)))*43758.5453)<uOpen.y)discard;}
 if(vM>3.5&&vM<4.5){float cut=vSz.z*(.45+.9*n(vW.xy*1.3+vSeed*90.));if(vL.z>cut||vNl.z>.5)discard;}
 if(wall||vM>2.5){
  float best=1e5,tt=9.;for(int i=0;i<4;i++){float c=cutD(vW,i);if(c<best){best=c;tt=uCutT[i].x;}}
  float R=${CUT_R}.*min(1.,tt*9.)+(n(vW.xy*3.+vW.z*2.)-.5)*9.;
  if(best<R&&(wall||vW.z>.5))discard;
  if(best<R+18.&&best<900.){float k=1.-(best-R)/18.;float hot=exp(-tt*.32);col*=1.-.7*k;em+=mix(vec3(1.,.36,.10),vec3(1.,.9,.75),k*k*hot)*k*k*(hot*1.5+.10);}
  if(vW.z>30.){float dd=length((gl_FragCoord.xy-uP.xy)/uP.z);if(dd<1.&&vW.y>uP.w){vec2 b=mod(floor(gl_FragCoord.xy/2.),2.);if((b.x*2.+b.y*3.-b.x*b.y*4.)*.25+.12>dd*dd)discard;}}
 }
 if(vM>.5&&dot(vN,vec3(uCam.x,uCam.y+1100.*uTilt,1100.)-vW)<0.){col=vC*.35;flat0=1.;}
 else if(wall){
  vec2 p=vNl.z>.5?vW.xy:abs(vNl.x)>.5?vec2(vW.y,vW.z):vec2(vW.x,vW.z);p*=vNl.z>.5?.45:.8;p+=vSeed*731.;vec2 w2=fwidth(p);float fw=max(w2.x,w2.y);vec2 k=skin(p,fw);
  col=vC*(1.+k.x*1.25)*k.y;col*=.72+.55*n(p*.32)*(.7+.6*n(p*vec2(1.7,.22)));
  float bt=fract(vSeed*7.31);float big=n(p*.09+vSeed*17.);
  if(bt>.66){float rb=abs(fract(p.x/7.)-.5);col*=vec3(.80,.85,.92)*(.80+.36*smoothstep(.08,.24,rb));shi=.30+.35*k.x;shp=18.;float ru=smoothstep(.58,.80,n(vec2(p.x*1.1,p.y*.13)+vSeed*9.));col=mix(col,vec3(.27,.17,.12)*(.6+.7*n(p*2.)),ru*.55);}
  else if(bt<.34){col*=vec3(1.06,1.03,.98);if(vNl.z<.5){float st=n(vec2(p.x*2.3,p.y*.10)+vSeed*21.);col*=1.-.42*smoothstep(.52,.78,st)*smoothstep(0.,.5,vL.z/max(vSz.z,1.));}vec2 hp=abs(fract(p/vec2(26.,17.))-.5)*vec2(26.,17.);col*=1.-.35*smoothstep(1.5,.8,length(hp-vec2(9.,5.)))*step(fw,.9);}
  else{col*=.94+.16*big;shi=.10;}
  N=rough(N,vW,n(p*.32)*3.+n(p*1.4)*.7,smoothstep(3.,.4,fw)*.9);
  if(vNl.z<.5&&vL.z>vSz.z-4.){float ic=n(vec2(p.x*3.2,vSeed*40.));if(vL.z>vSz.z-1.2-3.*ic)col=mix(col,vec3(.72,.74,.77),.75);}
  if(vNl.z<.5){vec2 g=vec2(p.x/15.,p.y/21.),id=floor(g),f=fract(g);float grp=hs(floor(g/vec2(9.,4.))+5.),h=hs(id+2.);float on=step(.955,grp)*step(.45,h);float a=smoothstep(.0,.12,min(f.x-.25,.75-f.x))*smoothstep(0.,.12,min(f.y-.3,.62-f.y));float fade=clamp(3.-fw*.22,0.,1.);
   vec3 lc=h>.90?vec3(1.,.20,.10):vec3(.62,.60,.55);em+=lc*on*mix(.14,a,fade)*(h>.90?1.1:.55);}
  else{float ed=min(vSz.x*.5-abs(vL.x),vSz.y*.5-abs(vL.y));if(ed<5.)col*=1.35;else if(ed<11.)col*=.6;float sn=smoothstep(.10,.95,n(vW.xy*.10+vSeed*50.)*.8+n(vW.xy*.7)*.2);col=mix(col,vec3(.70,.71,.73),sn*.55*smoothstep(-2600.,0.,vW.z));}
 }else if(vM>1.5&&vM<2.5){
  if(vNl.z>.5){vec2 p=vW.xy,m=p/uWorld;vec4 k=texture(uMask,m);vec4 dc=texture(uDecal,m),d2=texture(uDecal,(p+3.)/uWorld);float g=n(p*.9)*.6+n(p*4.)*.4;
   float a=n(p*.22)*.62+n(p*.8+31.)*.26+n(p*3.1+77.)*.12,b=n((p+5.)*.22)*.62+n((p+5.)*.8+31.)*.26+n((p+5.)*3.1+77.)*.12;
   vec3 snow=mix(vec3(.60,.61,.64),vec3(.84,.85,.87),smoothstep(.25,.75,a))+clamp((a-b)*1.4,-.12,.12);
   vec3 road=vec3(.30,.305,.32)+g*.08;road=mix(road,vec3(.66,.67,.68),k.g*.7*step(.42,g));
   vec2 S=vec2(196.,148.);vec2 c=p/S;float h0=hs(floor(c));if(h0>.62)S.y*=.5;else if(h0<.2)S.x*=.5;c=p/S;vec2 f=fract(c);vec2 q=min(f,1.-f)*S;float s=min(q.x,q.y);
   vec3 pl=vec3(.43,.435,.45)*(.88+.24*g)*(.92+.16*hs(floor(c)+S));pl*=.70+.30*smoothstep(.5,1.6,s);if(h0>.62&&h0<.70)pl*=.80+.20*step(.4,fract(p.x/9.));pl*=.8+.2*smoothstep(1.,2.,length(q-7.));
   float cover=smoothstep(.50,.76,a+(1.-k.r)*.9)*.9;col=mix(road,snow,cover);float dust=smoothstep(.36,.80,n(p*.13+9.)*.62+n(p*.8)*.38);col=mix(col,mix(pl,snow,dust*.5),k.b);
   col=mix(col,col*.62,clamp(dc.g*1.3,0.,.85));col+=(dc.g-d2.g)*.3;float ml=smoothstep(.03,.24,dc.r+(n(p*2.2)-.5)*.22*step(.008,dc.r));vec3 wetc=mix(road,pl,.5)*(.52+.2*g);col=mix(col,wetc,ml*.9);col+=vec3(.07)*smoothstep(.0,.04,dc.r)*(1.-smoothstep(.04,.12,dc.r))*cover;col=mix(col,vec3(.13,.125,.12)+g*.05,clamp((dc.r-.30)*1.7+(n(p*3.)-.5)*.5*step(.3,dc.r),0.,.85));
   float ed=min(vSz.x*.5-abs(vL.x),vSz.y*.5-abs(vL.y));if(vSeed>.5){if(ed<3.)col=col*1.3+.05;else if(ed<9.)col*=.62;else if(ed<11.)col*=1.15;}
   N=rough(N,vW,(a*7.+n(p*2.4)*.8)*cover,.85);shi=.05+.10*cover+.5*smoothstep(.05,.3,dc.r)*(1.-smoothstep(.35,.6,dc.r));shp=mix(60.,14.,cover);col+=vec3(.30)*cover*step(.992,hs(floor(p*1.6)))*smoothstep(1.2,.3,fwidth(p.x));
   float gs=sc.g+((n(p*2.6)-.5)*.75+(n(p*9.)-.5)*.35)*smoothstep(.02,.25,sc.g);col*=1.-.56*smoothstep(.2,1.,gs);col+=vec3(.10)*smoothstep(.10,.2,gs)*(1.-smoothstep(.2,.34,gs));}
  else{vec2 p=abs(vNl.x)>.5?vec2(vW.y,vW.z):vec2(vW.x,vW.z);vec2 k=skin(p*2.4,fwidth(p.x)*2.4+.5);col=vC*.7*(1.+k.x)*k.y;}
 }else if(vM>4.5){
  // 近くで見る床と壁。人の背丈の板、錆の筋、踏まれて光る所
  bool top=vNl.z>.5;vec2 p=top?vW.xy:abs(vNl.x)>.5?vec2(vW.y,vW.z):vec2(vW.x,vW.z);vec2 S=top?vec2(18.,11.):vec2(15.,9.);vec2 c=p/S;c.x+=.5*mod(floor(c.y),2.);vec2 id=floor(c),f=fract(c),q=min(f,1.-f)*S;float s=min(q.x,q.y),h=hs(id+3.);
  float g=n(p*7.)*.55+n(p*2.1+9.)*.45,gr=n(p*3.1+vSeed*70.),fw=max(fwidth(p.x),fwidth(p.y));
  col=vC*(.78+.34*g)*mix(.84+.30*h,.97,clamp(fw*1.4-.5,0.,.8));col*=mix(1.,.52+.48*smoothstep(.10,.34+fw,s),clamp(1.6-fw*1.2,0.,1.));col*=1.+.28*smoothstep(.34,.5,s)*(1.-smoothstep(.5,.85,s))*step(fw,.5);
  if(top){float farK=clamp(fw*1.5-.6,0.,1.);float b=length(q-1.35);col*=1.-.45*(1.-smoothstep(.22,.42+fw*.5,b))*step(fw,.45);if(h>.80)col*=mix(.62+.38*step(.38,fract(p.x/1.55)),.86,clamp(fw*2.2-.4,0.,1.));col*=mix(.86+.24*smoothstep(.35,.62,gr),.86+.2*n(p*.35),farK);col=mix(col,vC*.55,smoothstep(.62,.82,n(p*1.3+40.))*.4*(1.-farK));}
  else{float st=n(vec2(p.x*5.5,p.y*.45)+vSeed*33.);col=mix(col,vec3(.30,.20,.15)*(.6+.6*g),smoothstep(.56,.82,st)*.34);col*=.68+.32*smoothstep(0.,9.,vL.z);if(h>.88)col*=mix(.72+.28*step(.4,fract(p.y/1.3)),.89,clamp(fw*2.2-.4,0.,1.));}
  shi=.35*(.4+g);shp=30.;N=rough(N,vW,g*.5,step(fw,.7)*.6);float ed=top?min(vSz.x*.5-abs(vL.x),vSz.y*.5-abs(vL.y)):min(vL.z,vSz.z-vL.z);if(ed<.32)col=col*1.3+.02;
 }else if(vM<.5){
  vec3 q=vSz*.5-abs(vec3(vL.xy,vL.z-vSz.z*.5));float ed=abs(vNl.z)>.5?min(q.x,q.y):abs(vNl.x)>.5?min(q.y,q.z):min(q.x,q.z);float g=n(vL.xy*11.+vL.z*7.+vSeed*60.);col*=.84+.32*g;shi=.55*(.45+g);shp=34.;if(ed<.55)col=col*1.35+.05;else if(ed<1.1)col*=.72;
 }else{col*=.75+.5*n(vW.xy*5.+vL.z*3.);}
 {float sh=flat0>.5?0.:sunlit(vW+vN*2.4),nl=max(0.,dot(N,SL));dif=flat0>.5?.5:.36+.12*max(0.,N.y)+.06*max(0.,-N.x)+.72*nl*mix(.13,1.,sh);vec3 H=normalize(SL+VV);col+=vec3(.92,.96,1.)*shi*pow(max(0.,dot(N,H)),shp)*mix(.12,1.,sh)*(.35+col);}
 em+=vC*max(vE,0.);if(vE<0.){col=mix(col,vec3(1.),-vE);dif=mix(dif,1.5,-vE);}
 o=vec4(col*dif,vMk>.5?.5:1.);e=vec4(em,1.);
}`;
/** 曲面の殻。bend は長い胴の節ごとの 高さ・横・傾き */
const HULL_V = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aU;
uniform vec4 uPos,uBend[25],uRot;uniform vec3 uPiv,uMode;
vec3 rx(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x,v.y*c-v.z*s,v.y*s+v.z*c);}vec3 ry(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x*c+v.z*s,v.y,-v.x*s+v.z*c);}
void pose(out vec3 w,out vec3 n){vec3 p=aP;n=aN;
 if(uMode.x>.5){float t=clamp((p.x+2300.)/4600.*24.,0.,23.999);int i=int(t);vec4 a=uBend[i],b=uBend[i+1];float u=fract(t);vec4 q=mix(a,b,u);float sl=(b.x-a.x)/(4600./24.);p.yz+=0.;p=rx(p,q.z);n=rx(n,q.z);p.y+=q.y;p.z+=q.x;n=normalize(vec3(n.x-sl*n.z,n.yz));}
 else{p.y*=uMode.y;n.y*=uMode.y;p.z+=uRot.w*(p.y*p.y)/160000.;if(uPiv.z>-1e8){p=rx(p-uPiv,uRot.x)+uPiv;n=rx(n,uRot.x);}else{p=rx(p,uRot.z);n=rx(n,uRot.z);p=ry(p,uRot.y);n=ry(n,uRot.y);}}
 float c=cos(uPos.w),s=sin(uPos.w);w=vec3(uPos.x+p.x*c-p.y*s,uPos.y+p.x*s+p.y*c,uPos.z+p.z);n=vec3(n.x*c-n.y*s,n.x*s+n.y*c,n.z);}`;
const V_HULL =
  HEAD +
  PROJ +
  HULL_V +
  `out vec3 vW,vN,vL;out vec2 vU;out float vPt;void main(){vec3 w,n;pose(w,n);vW=w;vN=n;vL=aP;vU=aU.xy;vPt=aU.z;gl_Position=proj(w);}`;
const V_HSH =
  `#version 300 es
precision highp float;uniform vec3 uSh;` +
  HULL_V +
  `void main(){vec3 w,n;pose(w,n);gl_Position=vec4((w.xy+${SUN}*w.z-uSh.xy)*uSh.z,-w.z/${SZ}.,1.);}`;
const F_HULL =
  HEAD +
  SHADE +
  `in vec3 vW,vN,vL;in vec2 vU;in float vPt;layout(location=0) out vec4 o;layout(location=1) out vec4 e;uniform sampler2D uNoise;uniform vec4 uSt,uPv;uniform vec3 uMode;uniform float uT;
float n(vec2 p){return texture(uNoise,p/256.).r;}float hs(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.);}
void main(){if(uSt.w>.5&&vW.z>24.){float dd=length((gl_FragCoord.xy-uPv.xy)/uPv.z);vec2 b=mod(floor(gl_FragCoord.xy/2.),2.);if((b.x*2.+b.y*3.-b.x*b.y*4.)*.25+.12>dd*dd*.9+.08)discard;}vec3 N=normalize(vN),SL=normalize(vec3(-.45,-.25,.86)),V=normalize(vec3(uCam.x,uCam.y+1100.*uTilt,1100.)-vW);if(dot(N,V)<0.)N=-N;
 vec3 col,em=vec3(0.);float shi=.45,shp=22.;vec2 p=vU;float fw=max(fwidth(p.x),fwidth(p.y)),nr=smoothstep(3.,.6,fw);
 if(vPt>2.5){float m=n(p*3.1)*.6+n(p*9.)*.4,bar=smoothstep(.35,.6,abs(fract((abs(vL.y)*.35+vL.x)/9.+m*.5)-.5)*2.);col=mix(vec3(.20,.155,.115),vec3(.44,.36,.27),m*.7+bar*.2);float w=smoothstep(3.,1.,abs(abs(vL.y)-112.-(vL.x)*.12)-5.);col=mix(col,vec3(.93,.91,.86),w);if(p.x>330.&&abs(p.y)>9.)col=vec3(.90,.88,.83);shi=.1;}
 else if(vPt>1.5){col=vec3(.66,.64,.60)*(.6+.6*n(vL.xy*3.));shi=.9;}
 else if(vPt>.5){float z=vL.z;float rib=abs(fract(z/46.)-.5);col=vec3(.16,.15,.15)*(.5+1.2*smoothstep(.1,.35,rib));float g=smoothstep(60.,-420.,z)*uSt.z;em=vec3(1.,.36,.10)*g*(.35+1.1*smoothstep(.40,.5,rib))+vec3(1.,.7,.4)*pow(g,4.)*.8;shi=.7;}
 else{
  // 外板。前から後ろへ重なる鱗のような並び
  float rw=floor(p.y/86.);float px=p.x/(150.+60.*hs(vec2(rw,3.)))+hs(vec2(rw,1.));vec2 id=vec2(floor(px),rw);float L=150.+60.*hs(vec2(rw,3.));vec2 f=vec2(fract(px)*L,mod(p.y,86.));float bow=5.*sin(f.y/86.*3.14159);f.x-=bow;float h=hs(id+7.);
  col=vec3(.66,.667,.68)*(.87+.22*h);if(h>.88)col=vec3(.46,.47,.49);else if(h<.10)col=vec3(.63,.60,.56);
  float sx=min(abs(f.x),L-f.x),sy=min(f.y,86.-f.y),sd=min(sx,sy);col*=mix(1.,.40+.60*smoothstep(1.2,2.4+fw,sd),clamp(1.5-fw*.3,0.,1.));col*=1.+.20*smoothstep(2.,4.,f.x)*smoothstep(12.,5.,f.x);col*=1.-.18*smoothstep(L-26.,L,f.x);
  vec2 rv=vec2(mod(p.x,13.)-6.5,sy-6.);col*=1.-.42*smoothstep(2.1,1.2,length(rv))*nr;
  // 熱と灰の筋、古い傷
  float run=n(vec2(p.x*1.1,p.y*.09)+31.),pat=n(p*.13+9.);col*=1.-.50*smoothstep(.50,.80,run)*smoothstep(-10.,-150.,vL.z)*(1.-.5*step(1.5,uMode.z));col=mix(col,vec3(.40,.27,.19)*(.6+.8*n(p*.9)),smoothstep(.62,.80,pat*.7+run*.3)*.50);
  vec2 sq=mat2(.94,.34,-.34,.94)*p;float sc=n(vec2(sq.x*.05,sq.y*.85)+77.);float cut=smoothstep(.74,.80,sc)*smoothstep(.52,.62,n(p*.045+50.));col*=1.-.55*cut;col+=.12*smoothstep(.70,.74,sc)*(1.-smoothstep(.74,.76,sc))*smoothstep(.52,.62,n(p*.045+50.));
  col*=.80+.34*n(p*2.1)*nr+.17*(1.-nr);N=rough(N,vW,n(p*.6)*2.+smoothstep(0.,5.,sd)*1.4,nr*.7);shi=.30+.5*h;
  if(uMode.x>.5){float q=abs(vL.y);float bk=step(q,131.)*step(vL.z,1.)*step(-40.,vL.z)*smoothstep(1700.,1600.,abs(vL.x));
   if(bk>0.){vec2 g=vec2(mod(vL.x,64.),mod(vL.y+131.,43.6));float s=min(min(g.x,64.-g.x),min(g.y,43.6-g.y));col*=.72;col=mix(col,vec3(.37,.375,.39)*(.86+.22*hs(floor(vec2(vL.x/64.,(vL.y+131.)/43.6))+3.)),.75);col*=.55+.45*smoothstep(.6,1.6,s);float tr=abs(fract(vL.x/8.)-.5);col*=1.-.16*step(.3,tr)*nr*step(8.,s);float en=smoothstep(122.,124.,q)*smoothstep(131.,129.,q);col=mix(col,vec3(.13,.13,.14),en);
    float sn=smoothstep(.50,.72,n(vL.xy*.34)*.7+n(vL.xy*1.4)*.3);col=mix(col,vec3(.62,.63,.65),sn*.6);}
   float lit=step(uSt.x,(vL.x+2300.)/4600.);float sp=abs(fract(vL.x/50.)-.5)*50.;float bl=.7+.3*sin(uT*2.2-vL.x*.01);
   float w1=smoothstep(2.6,1.8,abs(q-min(124.,q+200.)))*smoothstep(17.5,18.5,sp);em+=vec3(1.,.74,.45)*w1*step(-60.,vL.z)*lit*bl*step(120.,q);
   float side=smoothstep(7.,5.,abs(vL.z+232.))*smoothstep(15.,17.,sp)*step(abs(vL.x),2000.);col*=1.-.7*side;em+=vec3(1.,.74,.45)*side*lit*bl*.95;
   // 頭の縫い目
   if(vL.x>1500.){float se=smoothstep(4.,2.,abs(vL.y+54.-26.*sin(vL.x*.006)))*step(-80.,vL.z);col*=1.-.6*se;}}
  else{float ed=smoothstep(6.,3.,abs(sx-13.));if(uSt.x<.5)em+=vec3(1.,.74,.45)*step(.92,hs(id+19.))*smoothstep(8.,5.,abs(f.y-43.))*smoothstep(8.,5.,abs(f.x-L*.5))*.9;}
 }
 float sh=sunlit(vW+N*3.),nl=max(0.,dot(N,SL));vec3 H=normalize(SL+V);float dif=.34+.10*max(0.,N.y)+.74*nl*mix(.13,1.,sh);dif+=.20*pow(1.-max(0.,dot(N,V)),3.);col+=vec3(.95,.97,1.)*shi*pow(max(0.,dot(N,H)),shp)*mix(.1,1.,sh)*(.3+col);
 col=mix(col,vec3(1.,.93,.85),uSt.y);dif=mix(dif,1.4,uSt.y);o=vec4(col*dif,1.);e=vec4(em,1.);}`;
const V_GLY =
  HEAD +
  PROJ +
  `
layout(location=0) in vec2 aP;layout(location=2) in vec4 i0;layout(location=3) in vec4 i1;layout(location=4) in vec4 i2;layout(location=5) in vec4 i3;out vec2 vU,vQ;flat out vec4 vC;flat out float vWn;out vec3 vW;
void main(){vec2 q=aP*.5;vU=mix(i1.xy,i1.zw,aP*.5+.5);vec3 w;if(i3.y<.5){float c=cos(i3.x),s=sin(i3.x);vec2 r=vec2(q.x*i0.w,q.y*i3.z);w=vec3(i0.xy+vec2(r.x*c-r.y*s,r.x*s+r.y*c),i0.z);}else w=vec3(i0.x+q.x*i0.w,i0.y,i0.z-q.y*i3.z);vC=i2;vWn=i3.w;vW=w;vQ=aP;gl_Position=proj(w);gl_Position.z-=.0006*gl_Position.w;}`;
const F_GLY =
  HEAD +
  CUTS +
  `in vec2 vU,vQ;flat in vec4 vC;flat in float vWn;in vec3 vW;layout(location=0) out vec4 o;layout(location=1) out vec4 e;uniform sampler2D uAtl,uNoise;
void main(){float a=texture(uAtl,vU).a;if(vW.z>1.)for(int i=0;i<4;i++)if(uCutT[i].x>=0.&&cutD(vW,i)<${CUT_R}.)discard;if(vWn>0.)a*=smoothstep(vWn-.25,vWn+.12,texture(uNoise,vW.xy/70.).r*.6+texture(uNoise,vW.xy/19.).r*.4);float em=max(vC.a,0.);o=vec4(vC.rgb*a*(em>0.?.5:.8),a);e=vec4(vC.rgb*em*a,a*(em>0.?0.:1.));}`;
const V_SPR =
  HEAD +
  PROJ +
  `
layout(location=0) in vec2 aP;layout(location=2) in vec4 i0;layout(location=3) in vec4 i1;layout(location=4) in vec4 i2;out vec2 vP;flat out vec4 vC;flat out float vK,vSd,vAs;
void main(){vP=aP;vC=i2;vK=i1.z;vSd=i1.w;float L=i0.w,W=i1.x;vAs=L/max(W,.01);vec4 c=proj(i0.xyz);float a=i1.y;vec2 q=vec2(aP.x*L,aP.y*W);vec2 r=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a));c.xy+=vec2(r.x*uS.x,-r.y*uS.y);c.z-=.012*c.w;gl_Position=c;}`;
const F_SPR =
  HEAD +
  `in vec2 vP;flat in vec4 vC;flat in float vK,vSd,vAs;layout(location=0) out vec4 o;layout(location=1) out vec4 e;uniform sampler2D uNoise;uniform vec4 uP;
float nz(vec2 p){return texture(uNoise,p).r*.52+texture(uNoise,p*2.3+.31).g*.30+texture(uNoise,p*5.1+.77).r*.18;}
void main(){float d=length(vP);
 // 火の塊。r:経過 g:熱 b:煤の濃さ。縁が千切れ、内側だけが燃え残る
 if(vK>5.5&&vK<6.5){float T=vC.r;vec2 u=vP*(.15-.045*T)+vSd*7.3;vec2 w=vec2(nz(u*1.7+.1),nz(u*1.7+.6))-.5;float m=nz(u+w*.16-vec2(0.,T*.03)),m2=nz(u*2.1+w*.22+.4);
  float body=1.-d*(.92+.25*T)+(m-.5)*1.9;float dn=smoothstep(.12+.30*T*T,.46+.22*T,body)*vC.a;if(dn<.004)discard;
  float lit=clamp(.5+(nz(u+w*.16+vec2(.012,.012))-m)*6.+(-vP.x-vP.y)*.16,0.,1.);float heat=clamp((body-.2)*1.15+(m2-.5)*1.5+.55-T*2.1,0.,1.)*vC.g;
  vec3 so=mix(vec3(.035,.034,.036),vec3(.20,.195,.19),lit)*mix(1.6,.85,vC.b);vec3 fi=mix(vec3(.55,.06,.01),vec3(1.,.42,.08),smoothstep(.05,.5,heat));fi=mix(fi,vec3(1.,.82,.55),smoothstep(.62,1.,heat));
  float g=smoothstep(.02,.45,heat);o=vec4(so*(1.-g*.8)*dn,dn);e=vec4(fi*g*(.50+heat*1.15)*dn,dn);return;}
 // 吹き上がる雪と粉塵。光の来る側が明るい
 if(vK>6.5){vec2 u=vP*.13+vSd*5.1;float m=nz(u),a=smoothstep(.10,.62,1.-d+(m-.5)*1.7)*vC.a;if(a<.004)discard;float l=clamp(.5+(nz(u+vec2(.011,.011))-m)*5.-(vP.x+vP.y)*.2,0.,1.);o=vec4(vC.rgb*(.55+.75*l)*a,a);e=vec4(0.,0.,0.,a);return;}
 if(vK<.5){float by=mix(.16,1.,smoothstep(.35,1.1,length(gl_FragCoord.xy-uP.xy)/uP.z));float n=texture(uNoise,vP*.16+vSd).r*.65+texture(uNoise,vP*.5+vSd*3.).g*.35;float a=smoothstep(1.,.15,d+(n-.5)*.9)*vC.a*by;{float n2=texture(uNoise,(vP+.09)*.16+vSd).r*.65+texture(uNoise,(vP+.09)*.5+vSd*3.).g*.35;n=clamp(.5+(n2-n)*3.2-(vP.x+vP.y)*.14,0.,1.);}o=vec4(vC.rgb*(.62+.72*n)*a,a);e=vec4(0.,0.,0.,a);}
 else if(vK<1.5){float a=max(0.,1.-d);a*=a;o=vec4(0.);e=vec4(vC.rgb*a*vC.a,0.);}
 else if(vK<2.5){vec2 q=vec2(max(0.,abs(vP.x)*vAs-(vAs-1.)),vP.y);float f=length(q);float a=smoothstep(1.,.2,f)*(.3+.7*smoothstep(-1.,.9,vP.x));o=vec4(0.);e=vec4((vC.rgb+pow(max(0.,1.-f),3.)*.7)*a*vC.a,0.);}
 else if(vK<3.5){float a=smoothstep(.86,.965,d)*smoothstep(1.,.975,d);o=vec4(0.);e=vec4(vC.rgb*a*vC.a,0.);}
 else if(vK<4.5){o=vec4(vC.rgb*vC.a,vC.a);e=vec4(0.,0.,0.,vC.a);}
 else{float f=abs(vP.y);float a=smoothstep(1.,.0,f);e=vec4((vC.rgb*a+pow(a,6.))*vC.a,0.);o=vec4(0.);}}`;
const V_LIT =
  HEAD +
  PROJ +
  `layout(location=0) in vec2 aP;layout(location=2) in vec4 i0;layout(location=3) in vec4 i1;out vec2 vP;flat out vec3 vC;void main(){vP=aP;vC=i1.rgb;vec4 c=proj(i0.xyz);c.xy+=vec2(aP.x*i0.w*uS.x,-aP.y*i0.w*uS.y);c.z=0.;gl_Position=c;}`;
const F_LIT =
  HEAD +
  `in vec2 vP;flat in vec3 vC;out vec4 o;void main(){float d=max(0.,1.-dot(vP,vP));o=vec4(vC*d*d*.5,1.);}`;
const V_DEC = `#version 300 es
layout(location=0) in vec2 aP;layout(location=2) in vec4 i0;layout(location=3) in vec4 i1;uniform vec2 uWorld;out vec2 vP;flat out vec2 vA;out vec2 vG;
void main(){vG=i0.xy;vP=aP;vA=i1.xy;vec2 q=aP*i0.zw;float a=i1.z;vec2 r=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a));gl_Position=vec4((i0.xy+r)/uWorld*2.-1.,0.,1.);}`;
const F_DEC = `#version 300 es
precision highp float;in vec2 vP;flat in vec2 vA;out vec4 o;uniform sampler2D uNoise;in vec2 vG;void main(){float d=length(vP);float an=atan(vP.y,vP.x);vec2 c=vec2(cos(an),sin(an));float ray=texture(uNoise,c*.23+vG*.0137).r,fine=texture(uNoise,c*.9+vG*.021).g,blot=texture(uNoise,vP*.21+vG*.011).r;float rr=.34+.95*pow(ray,1.6)+.30*(fine-.5);float s=smoothstep(rr,rr*.22,d+(blot-.5)*.42)*smoothstep(1.,.86,d);if(vA.x<.2)s=smoothstep(1.,.25,d);float t=step(max(abs(vP.x),abs(vP.y)),.95);o=vec4(vA.x*s,vA.y*t,0.,0.);}`;
const F_BLUR = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform sampler2D uTex;uniform vec2 uD;void main(){vec3 c=texture(uTex,uv).rgb*.227;c+=(texture(uTex,uv+uD*1.38).rgb+texture(uTex,uv-uD*1.38).rgb)*.316;c+=(texture(uTex,uv+uD*3.23).rgb+texture(uTex,uv-uD*3.23).rgb)*.0703;o=vec4(c,1.);}`;
const F_COMP =
  HEAD +
  `
in vec2 uv;out vec4 o;uniform sampler2D uCol,uEm,uDep,uLight,uBloom,uBloom2,uNoise;uniform float uT,uHurt,uDim,uSpeed,uStorm,uSnow,uHaze;uniform vec3 uAmb;uniform vec4 uBeam[3];uniform vec2 uRes;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float flakes(vec2 p,float s,float sp,float r){p=p/s;p+=vec2(uT*sp*(.35+uStorm*1.4),-uT*sp);vec2 i=floor(p),f=fract(p)-.5;float h=hs(i);vec2 q=vec2(hs(i+7.)-.5,hs(i+13.)-.5)*.7;return step(1.-.30-.32*uStorm,h)*smoothstep(r,r*.3,length((f-q)*vec2(1.,1.-uStorm*.35)));}
vec3 fogc(float z){return (uAmb*.85+.32)*mix(vec3(.15,.156,.165),vec3(.72,.74,.76),pow(smoothstep(0.,5600.,-z),.72));}
void main(){
 vec2 px=1./uRes;float dz=texture(uDep,uv).r;float w=${ZA}/(dz*2.-1.-${ZB});float z=${D}.*(1.-w);
 vec2 q=(uv*2.-1.)/uS*vec2(1.,-1.);vec3 W=vec3(uCam+q*w+vec2(0.,z*uTilt),z);
 vec4 a4=texture(uCol,uv);vec3 a=a4.rgb;float me=1.-smoothstep(.62,.93,a4.a);
 vec2 cc=uv-.5;vec2 ab=cc*(dot(cc,cc)*.006+uSpeed*.0022);vec3 em=vec3(texture(uEm,uv+ab).r,texture(uEm,uv).g,texture(uEm,uv-ab).b);
 vec3 l=texture(uLight,uv).rgb*2.;l/=1.+l*.9;l*=exp(min(z,0.)/300.)*(1.-.35*me);vec3 bl=texture(uBloom,uv).rgb+texture(uBloom2,uv).rgb*1.5;bl/=1.+bl*.8;bl*=1.-.7*me;em*=1.-.35*me;
 vec3 amb=uAmb*mix(1.,.62,smoothstep(0.,900.,-z));float bs=0.;
 for(int i=0;i<3;i++){vec4 b=uBeam[i];if(b.w<=0.)continue;bs+=b.w*(1.-smoothstep(b.z*.72,b.z,length(W.xy-b.xy)))*step(-7000.,z);}
 vec3 x=a*(1.+.35*me)*(amb+l+vec3(1.,.99,.97)*bs*.46);
 // 墨の線: 平面では0になる奥行きの2階差分
 float u=2./(uS.y*uRes.y),dl=texture(uDep,uv-vec2(px.x,0.)).r,dr=texture(uDep,uv+vec2(px.x,0.)).r,du=texture(uDep,uv+vec2(0.,px.y)).r,dn=texture(uDep,uv-vec2(0.,px.y)).r;
 float lap=abs(dl+dr-2.*dz)+abs(du+dn-2.*dz),th=.00022*u*w;float ink=smoothstep(th,th*4.,lap)*exp(min(z,0.)/2600.);x*=1.-.62*ink;
 x+=em*exp(min(z,0.)/5200.);
 // 奥行きの霞と、層ごとに流れる靄
 float f=1.-exp(-max(0.,-z-60.)*(1.+uHaze*1.6)/2100.);x=mix(x,fogc(z*(1.+uHaze*1.3))*mix(vec3(1.),vec3(1.16,1.06,.95),uHaze)+em*uHaze*exp(z/2600.)*.9,f);
 for(int i=0;i<4;i++){float zi=i==0?-230.:i==1?-760.:i==2?-1700.:-3400.;if(z>zi)continue;float wi=1.-zi/${D}.;vec2 p=uCam+q*wi+vec2(0.,zi*uTilt);float s=700.+float(i)*900.;float m=texture(uNoise,p/s+vec2(uT*.006,float(i)*.37)).g*.62+texture(uNoise,p/s*2.7-vec2(uT*.009,0.)).r*.38;m=smoothstep(.46,.86,m)*(.30+.07*float(i));x=mix(x,fogc(zi*1.7)*1.25+vec3(.022,.024,.027),m);}
 // 光の柱(視線と円柱の交わりの長さ)
 vec2 p0=uCam+vec2(0.,${D}.*uTilt),dd=q-vec2(0.,${D}.*uTilt);float A=dot(dd,dd)+1e-3;
 for(int i=0;i<3;i++){vec4 b=uBeam[i];if(b.w<=0.)continue;vec2 r=p0-b.xy;float B=dot(r,dd),C=dot(r,r)-b.z*b.z,h=B*B-A*C;if(h<=0.)continue;h=sqrt(h);float w0=max((-B-h)/A,.3),w1=min((-B+h)/A,min(w,8.));if(w1<=w0)continue;
  float L=(w1-w0)*${D}.,mc=dot(r,r)-B*B/A,ed=1.-clamp(mc/(b.z*b.z),0.,1.);float wm=(w0+w1)*.5;vec2 pm=p0+dd*wm-b.xy;float st=.62+.55*texture(uNoise,vec2(atan(pm.y,pm.x)*.32,uT*.004)).r;x+=vec3(.90,.92,.94)*b.w*(1.-exp(-L/1000.))*ed*st*.95;}
 x+=bl*.8;
 if(z>-3.&&z<3.){vec2 p=W.xy;float wet=.10+.6*smoothstep(.50,.86,texture(uNoise,(p*.21+40.)/256.).r);vec3 rf=texture(uBloom,uv+vec2((texture(uNoise,p/60.).r-.5)*.012,.030)).rgb+texture(uEm,uv+vec2((texture(uNoise,p/40.).g-.5)*.010,.022)).rgb*.8;x+=rf*wet*.9;}
 float nb=min(min(texture(uCol,uv+vec2(px.x*1.5,0.)).a,texture(uCol,uv-vec2(px.x*1.5,0.)).a),min(texture(uCol,uv+vec2(0.,px.y*1.5)).a,texture(uCol,uv-vec2(0.,px.y*1.5)).a));x=mix(x,vec3(.02,.03,.04),(1.-smoothstep(.62,.93,nb))*(1.-me)*.85);
 if(z>-60.){vec2 fw=uCam+q;float fg=texture(uNoise,(fw*.55+vec2(uT*26.,-uT*9.))/900.).g*.6+texture(uNoise,(fw+vec2(uT*60.,-uT*18.))/520.).r*.4;fg=smoothstep(.38,.9,fg)*(.08+.36*uStorm);x=mix(x,uAmb*.86,fg*uSnow);}
 vec2 sf=vec2(uv.x*uRes.x/uRes.y,uv.y),cm=vec2(uCam.x,-uCam.y)*.0011;x+=(flakes(sf+cm,.05,1.6,.10)*.45+flakes(sf+cm*1.25+3.,.085,1.5,.075)*.65+flakes(sf+cm*1.7+9.,.17,1.4,.06)*.8)*(uAmb*.62+l*.25)*uSnow;
 x*=1.-dot(cc,cc)*.95;x+=vec3(.55,.03,.02)*uHurt*.42*smoothstep(.34,.7,dot(cc,cc)*1.6);
 x=max(x,0.);x=min(x,1.-exp(-x*2.1)*.60);x=mix(x,x*x*(3.-2.*x),.45);x+=(hs(uv*913.+fract(uT))-.5)*.04;o=vec4(x*(1.-uDim),1.);}`;

interface Tgt {
  fb: WebGLFramebuffer;
  tex: WebGLTexture[];
  w: number;
  h: number;
}
export class Batch {
  a: Float32Array;
  n = 0;
  vao!: WebGLVertexArrayObject;
  buf!: WebGLBuffer;
  dirty = true;
  constructor(
    public max: number,
    public f: number,
  ) {
    this.a = new Float32Array(max * f);
  }
}
export interface Hull {
  mesh: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch?: number;
  roll?: number;
  flex?: number;
  flip?: number;
  bend?: Float32Array;
  pitchX?: number;
  pivot?: [number, number, number];
  out?: number;
  hurt?: number;
  warm?: number;
  ghost?: boolean;
}
export interface Cut {
  x: number;
  y: number;
  dx: number;
  dy: number;
  t: number;
}
export class Renderer {
  gl: WebGL2RenderingContext;
  private P: Record<string, { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }> =
    {};
  far = new Batch(6000, BF);
  mid = new Batch(2400, BF);
  fort = new Batch(3600, BF);
  fort2 = new Batch(700, BF);
  deck = new Batch(400, BF);
  act = new Batch(4200, BF);
  spr = new Batch(3000, SF);
  lit = new Batch(240, LF);
  decb = new Batch(400, 8);
  g0 = new Batch(200, GF);
  g1 = new Batch(200, GF);
  private noise!: WebGLTexture;
  atlas!: WebGLTexture;
  private scarT!: WebGLTexture;
  private mask!: WebGLTexture;
  private decal!: Tgt;
  private dec: number[] = [];
  private fade = 0;
  W = 2400;
  H = 2400;
  scar: Scar | null = null;
  private main?: Tgt;
  private dep?: WebGLTexture;
  private light!: Tgt;
  private bl: Tgt[] = [];
  private nil!: WebGLVertexArrayObject;
  camX = 0;
  camY = 0;
  zoom = 1;
  tilt = 0.55;
  w = 1;
  h = 1;
  quality = 1;
  offX = 0;
  offY = 0;
  hurt = 0;
  dim = 0;
  speed = 0;
  amb: [number, number, number] = [0.8, 0.8, 0.82];
  storm = 0.2;
  snow = 1;
  haze = 0;
  veil = true;
  open = [0, 0];
  mark = 0;
  beams: number[][] = [];
  cuts: Cut[] = [];
  constructor(public cv: HTMLCanvasElement) {
    const gl = cv.getContext("webgl2", {
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("webgl2");
    this.gl = gl;
    this.init();
  }
  private prog(name: string, vs: string, fs: string) {
    const gl = this.gl,
      p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as [number, string][]) {
      const sh = gl.createShader(t)!;
      gl.shaderSource(sh, s);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost())
        throw new Error(name + ": " + gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(name + ": " + gl.getProgramInfoLog(p));
    const u: Record<string, WebGLUniformLocation | null> = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i)!;
      u[a.name.replace("[0]", "")] = gl.getUniformLocation(p, a.name);
    }
    this.P[name] = { p, u };
  }
  private init() {
    const gl = this.gl;
    this.prog("box", V_BOX, F_BOX);
    this.prog("shd", V_SHD, F_SHD);
    this.prog("hull", V_HULL, F_HULL);
    this.prog("hsh", V_HSH, F_SHD);
    this.prog("gly", V_GLY, F_GLY);
    this.prog("spr", V_SPR, F_SPR);
    this.prog("lit", V_LIT, F_LIT);
    this.prog("dec", V_DEC, F_DEC);
    this.prog("blur", V_FULL, F_BLUR);
    this.prog("comp", V_FULL, F_COMP);
    const v: number[] = [],
      face = (n: number[], a: number[], b: number[]) => {
        for (const [s, t] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1],
        ])
          v.push(
            n[0] * 0.5 + (a[0] * s) / 2 + (b[0] * t) / 2,
            n[1] * 0.5 + (a[1] * s) / 2 + (b[1] * t) / 2,
            n[2] * 0.5 + (a[2] * s) / 2 + (b[2] * t) / 2 + 0.5,
            ...n,
          );
      };
    face([0, 0, 1], [1, 0, 0], [0, 1, 0]);
    face([1, 0, 0], [0, 1, 0], [0, 0, 1]);
    face([-1, 0, 0], [0, 0, 1], [0, 1, 0]);
    face([0, 1, 0], [0, 0, 1], [1, 0, 0]);
    face([0, -1, 0], [1, 0, 0], [0, 0, 1]);
    const mk = (d: Float32Array) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
      return b;
    };
    this.nil = gl.createVertexArray()!;
    const cube = mk(new Float32Array(v)),
      quad = mk(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    const set = (b: Batch, geo: WebGLBuffer, box: boolean) => {
      b.vao = gl.createVertexArray()!;
      gl.bindVertexArray(b.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, geo);
      gl.enableVertexAttribArray(0);
      if (box) {
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      } else gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      b.buf = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
      gl.bufferData(gl.ARRAY_BUFFER, b.a.byteLength, gl.DYNAMIC_DRAW);
      for (let i = 0; i < b.f / 4; i++) {
        gl.enableVertexAttribArray(2 + i);
        gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, b.f * 4, i * 16);
        gl.vertexAttribDivisor(2 + i, 1);
      }
      b.dirty = true;
    };
    for (const b of [this.far, this.mid, this.deck, this.act, this.cast, this.fort, this.fort2])
      set(b, cube, true);
    for (const b of [this.spr, this.lit, this.g0, this.g1, this.decb]) set(b, quad, false);
    const N = 256,
      px = new Uint8Array(N * N * 4);
    for (let ch = 0; ch < 2; ch++) {
      const acc = new Float32Array(N * N);
      let amp = 1,
        tot = 0;
      for (let g = ch ? 4 : 8; g <= 128; g *= 2) {
        const lat = new Float32Array(g * g).map(() => Math.random()),
          s = g / N;
        for (let y = 0; y < N; y++)
          for (let x = 0; x < N; x++) {
            const fx = x * s,
              fy = y * s,
              ix = fx | 0,
              iy = fy | 0;
            let tx = fx - ix,
              ty = fy - iy;
            tx = tx * tx * (3 - 2 * tx);
            ty = ty * ty * (3 - 2 * ty);
            const a = lat[iy * g + ix],
              b = lat[iy * g + ((ix + 1) % g)],
              c = lat[((iy + 1) % g) * g + ix],
              d = lat[((iy + 1) % g) * g + ((ix + 1) % g)];
            acc[y * N + x] += amp * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
          }
        tot += amp;
        amp *= 0.6;
      }
      for (let i = 0; i < N * N; i++)
        px[i * 4 + ch] = Math.max(0, Math.min(255, ((acc[i] / tot - 0.5) * 1.9 + 0.5) * 255));
    }
    this.noise = this.tex(N, N, px, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    this.atlas = this.tex(1, 1, new Uint8Array(4), false);
    this.scarT = this.tex(1, 1, new Uint8Array(4), false);
    this.mask = this.tex(1, 1, new Uint8Array([0, 0, 255, 255]), false);
    this.decal = this.target(1, 1, 1);
    this.main = undefined;
  }
  /** 新しい戦場を受け取る */
  setGround(c: HTMLCanvasElement, W: number, H: number, scar: Scar) {
    const gl = this.gl;
    this.W = W;
    this.H = H;
    this.scar = scar;
    scar.lo = 0;
    scar.hi = scar.ny - 1;
    this.dec.length = 0;
    this.cuts = [];
    gl.deleteTexture(this.mask);
    this.mask = this.tex(1, 1, null, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.deleteTexture(this.scarT);
    this.scarT = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.scarT);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8, scar.nx, scar.ny);
    for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, q, gl.LINEAR);
    for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE);
    this.free(this.decal);
    this.decal = this.target(Math.min(1600, (W / 1.5) | 0), Math.min(4000, (H / 1.5) | 0), 1);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  setAtlas(c: HTMLCanvasElement) {
    const gl = this.gl;
    this.atlas = this.tex(1, 1, null, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  private tex(w: number, h: number, d: Uint8Array | null, mip: boolean) {
    const gl = this.gl,
      t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    return t;
  }
  private target(w: number, h: number, n: number): Tgt {
    const gl = this.gl,
      fb = gl.createFramebuffer(),
      tex: WebGLTexture[] = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    for (let i = 0; i < n; i++) {
      const t = this.tex(w, h, null, false);
      tex.push(t);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    }
    gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { fb, tex, w, h };
  }
  private free(t?: Tgt) {
    if (t) {
      this.gl.deleteFramebuffer(t.fb);
      t.tex.forEach((x) => this.gl.deleteTexture(x));
    }
  }
  resize(cw: number, ch: number) {
    const gl = this.gl,
      k = Math.min(devicePixelRatio || 1, 2) * this.quality,
      w = Math.max(2, Math.round(cw * k)),
      h = Math.max(2, Math.round(ch * k));
    this.w = cw;
    this.h = ch;
    if (this.main && this.cv.width === w && this.cv.height === h) return;
    this.cv.width = w;
    this.cv.height = h;
    this.free(this.main);
    this.free(this.light);
    this.bl.forEach((b) => this.free(b));
    if (this.dep) gl.deleteTexture(this.dep);
    this.main = this.target(w, h, 2);
    this.dep = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.dep);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH24_STENCIL8,
      w,
      h,
      0,
      gl.DEPTH_STENCIL,
      gl.UNSIGNED_INT_24_8,
      null,
    );
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_STENCIL_ATTACHMENT,
      gl.TEXTURE_2D,
      this.dep,
      0,
    );
    const d = (q: number) =>
      [Math.max(2, Math.ceil(w / q)), Math.max(2, Math.ceil(h / q))] as const;
    this.light = this.target(...d(4), 1);
    this.bl = [
      this.target(...d(4), 1),
      this.target(...d(4), 1),
      this.target(...d(12), 1),
      this.target(...d(12), 1),
    ];
  }
  private pv = [0, 0, 1];
  hulls: Hull[] = [];
  private mesh: Record<string, { vao: WebGLVertexArrayObject; n: number }> = {};
  hull(h: Hull) {
    this.hulls.push(h);
  }
  private shell(name: string) {
    const m = this.mesh[name];
    if (m) return m;
    const gl = this.gl,
      d = MESH[name](),
      vao = gl.createVertexArray(),
      b = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12);
    }
    gl.bindVertexArray(null);
    return (this.mesh[name] = { vao, n: d.length / 9 });
  }
  private drawHulls(name: string, t: number) {
    if (!this.hulls.length) return;
    const gl = this.gl;
    for (const h of this.hulls) this.shell(h.mesh);
    const u = this.use(name);
    if (name === "hsh") gl.uniform3f(u.uSh, this.shV[0], this.shV[1], this.shV[2]);
    else {
      this.shadeIn(u);
      this.bind(u.uNoise, 0, this.noise);
      gl.uniform1f(u.uT, t);
    }
    for (const h of this.hulls) {
      const m = this.shell(h.mesh);
      gl.uniform4f(u.uPos, h.x, h.y, h.z, h.yaw);
      gl.uniform3f(u.uMode, h.bend ? 1 : 0, h.flip ?? 1, h.pivot ? 2 : h.bend ? 0 : 1);
      gl.uniform4f(u.uRot, h.pitchX ?? 0, h.pitch ?? 0, h.roll ?? 0, h.flex ?? 0);
      const p = h.pivot ?? [0, 0, -1e9];
      gl.uniform3f(u.uPiv, p[0], p[1], p[2]);
      if (h.bend) gl.uniform4fv(u.uBend, h.bend);
      if (u.uSt) gl.uniform4f(u.uSt, h.out ?? 0, h.hurt ?? 0, h.warm ?? 0, h.ghost ? 1 : 0);
      if (u.uPv) gl.uniform4f(u.uPv, this.pv[0], this.pv[1], this.pv[2], 0);
      gl.bindVertexArray(m.vao);
      gl.drawArrays(gl.TRIANGLES, 0, m.n);
    }
  }
  /** 影だけを落とす物。頭上の橋や、雲の上を行く物 */ cast = new Batch(160, BF);
  /** 影を粗くし、飾りを省く */ lite = false;
  private shT: WebGLTexture | null = null;
  private shF: WebGLFramebuffer | null = null;
  private shN = 0;
  private shV = [0, 0, 1];
  private shadeMap() {
    const gl = this.gl,
      n = this.lite ? 768 : this.quality < 0.9 ? 1024 : 2048;
    if (this.shN !== n) {
      if (this.shT) gl.deleteTexture(this.shT);
      if (this.shF) gl.deleteFramebuffer(this.shF);
      this.shN = n;
      this.shT = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, this.shT);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
        [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      this.shF = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shT, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    }
    const half = (Math.max(this.w, this.h) / 2 / this.zoom) * 1.2 + 60,
      tx = (half * 2) / n;
    this.shV = [
      Math.round((this.camX - this.offX) / tx) * tx,
      Math.round((this.camY - this.offY) / tx) * tx,
      1 / half,
    ];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF);
    gl.viewport(0, 0, n, n);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.disable(gl.STENCIL_TEST);
    const u = this.use("shd");
    gl.uniform2f(u.uRo, 0, 0);
    gl.uniform3f(u.uSh, this.shV[0], this.shV[1], this.shV[2]);
    this.forts(u);
    this.go(this.act, true);
    this.go(this.mid, true);
    this.go(this.cast, true);
    this.drawHulls("hsh", 0);
  }
  private shadeIn(u: Record<string, WebGLUniformLocation | null>) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, this.shT);
    gl.uniform1i(u.uShd, 7);
    gl.uniform3f(u.uSh, this.shV[0], this.shV[1], this.shV[2]);
    gl.uniform1f(u.uTx, 1 / this.shN);
  }
  /** 傾く物の軸。0 胴 / 1 頭と尾 */ private axles = [
    [0, 0, 1, 0, 0, 0],
    [0, 0, 1, 0, 0, 0],
  ];
  axle(i: number, x: number, y: number, dx: number, dy: number, z: number, a: number) {
    this.axles[i] = [x, y, dx, dy, z, a];
  }
  private forts(u: Record<string, WebGLUniformLocation | null>) {
    const gl = this.gl;
    [this.fort, this.fort2].forEach((b, i) => {
      if (!b.n) return;
      const a = this.axles[i];
      gl.uniform4f(u.uAx, a[0], a[1], a[2], a[3]);
      gl.uniform2f(u.uRo, a[4], a[5]);
      this.go(b, true);
    });
    gl.uniform2f(u.uRo, 0, 0);
  }
  begin() {
    this.hulls.length = 0;
    this.fort.n = this.fort2.n = 0;
    this.cast.n = 0;
    this.mid.n = this.deck.n = this.act.n = this.spr.n = this.lit.n = this.g0.n = this.g1.n = 0;
  }
  box(
    b: Batch,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    yaw: number,
    tp: number,
    r: number,
    g: number,
    bl: number,
    mat = 0,
    emi = 0,
    seed = 0,
    lean = 0,
  ) {
    if (b.n >= b.max) return;
    const a = b.a;
    let i = b.n++ * BF;
    a[i++] = x;
    a[i++] = y;
    a[i++] = z;
    a[i++] = yaw;
    a[i++] = sx;
    a[i++] = sy;
    a[i++] = sz;
    a[i++] = tp;
    a[i++] = r;
    a[i++] = g;
    a[i++] = bl;
    a[i++] = mat;
    a[i++] = emi;
    a[i++] = seed;
    a[i++] = lean;
    a[i] = this.mark;
  }
  /** 影を落とす箱。old: 0機体 1建物 2廃墟 3瓦礫 */
  addBox(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    yaw: number,
    taper: number,
    r: number,
    g: number,
    b: number,
    mat = 0,
    emi = 0,
    seed = 0,
    lean = 0,
  ) {
    this.box(
      this.act,
      x,
      y,
      z,
      sx,
      sy,
      sz,
      yaw,
      taper,
      r,
      g,
      b,
      mat === 2 ? 4 : mat,
      emi,
      seed,
      lean,
    );
  }
  addSpr(
    kind: number,
    x: number,
    y: number,
    z: number,
    len: number,
    wid: number,
    rot: number,
    r: number,
    g: number,
    b: number,
    a: number,
    seed = 0,
  ) {
    this.s(kind, x, y, z, len, wid, rot, r, g, b, a, seed);
  }
  addLight(x: number, y: number, z: number, rad: number, r: number, g: number, b: number) {
    this.l(x, y, z, rad, r, g, b);
  }
  stamp(x: number, y: number, sx: number, sy: number, rot: number, scorch: number, track: number) {
    if (this.dec.length < 3200) this.dec.push(x, y, sx, sy, scorch, track, rot, 0);
  }
  /** 0煙 1光 2筋 3輪 4破片 5一様な線 */
  s(
    k: number,
    x: number,
    y: number,
    z: number,
    L: number,
    W: number,
    rot: number,
    r: number,
    g: number,
    b: number,
    a: number,
    sd = 0,
  ) {
    const B = this.spr;
    if (B.n >= B.max) return;
    const c = B.a;
    let i = B.n++ * SF;
    c[i++] = x;
    c[i++] = y;
    c[i++] = z;
    c[i++] = L;
    c[i++] = W;
    c[i++] = rot;
    c[i++] = k;
    c[i++] = sd;
    c[i++] = r;
    c[i++] = g;
    c[i++] = b;
    c[i] = a;
  }
  l(x: number, y: number, z: number, rad: number, r: number, g: number, b: number) {
    const B = this.lit;
    if (B.n >= B.max || !this.seen(x, y, z, rad)) return;
    const c = B.a;
    let i = B.n++ * LF;
    c[i++] = x;
    c[i++] = y;
    c[i++] = z;
    c[i++] = rad;
    c[i++] = r;
    c[i++] = g;
    c[i++] = b;
    c[i] = 0;
  }
  glyph(
    up: boolean,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    uv: number[],
    r: number,
    g: number,
    b: number,
    emi: number,
    rot = 0,
    worn = 0,
  ) {
    const B = up ? this.g1 : this.g0;
    if (B.n >= B.max) return;
    const c = B.a;
    let i = B.n++ * GF;
    c[i++] = x;
    c[i++] = y;
    c[i++] = z;
    c[i++] = w;
    for (const q of uv) c[i++] = q;
    c[i++] = r;
    c[i++] = g;
    c[i++] = b;
    c[i++] = emi;
    c[i++] = rot;
    c[i++] = up ? 1 : 0;
    c[i++] = h;
    c[i] = worn;
  }
  vis(x: number, y: number, r: number, h = 0) {
    return this.seen(x, y, 0, r) || (h > 0 && this.seen(x, y, h, r));
  }
  seen(x: number, y: number, z: number, r: number) {
    const [a, b] = this.toScreen(x, y, z),
      k = (r * this.zoom) / (1 - z / D);
    return a > -k && b > -k && a < this.w + k && b < this.h + k;
  }
  toScreen(x: number, y: number, z: number): [number, number] {
    const w = 1 - z / D;
    return [
      this.w / 2 + ((x - this.camX + this.offX) * this.zoom) / w,
      this.h / 2 + ((y - z * this.tilt - this.camY + this.offY) * this.zoom) / w,
    ];
  }
  toWorld(sx: number, sy: number, z: number): [number, number] {
    const w = 1 - z / D;
    return [
      ((sx - this.w / 2) * w) / this.zoom + this.camX - this.offX,
      ((sy - this.h / 2) * w) / this.zoom + this.camY - this.offY + z * this.tilt,
    ];
  }
  private use(n: string) {
    const gl = this.gl,
      k = this.P[n];
    gl.useProgram(k.p);
    if (k.u.uCam) gl.uniform2f(k.u.uCam, this.camX - this.offX, this.camY - this.offY);
    if (k.u.uS) gl.uniform2f(k.u.uS, (2 * this.zoom) / this.w, (2 * this.zoom) / this.h);
    if (k.u.uTilt) gl.uniform1f(k.u.uTilt, this.tilt);
    if (k.u.uCut) {
      const c = new Float32Array(16),
        t = new Float32Array(8).fill(-1);
      this.cuts.slice(-4).forEach((q, i) => {
        c.set([q.x, q.y, q.dx, q.dy], i * 4);
        t[i * 2] = q.t;
      });
      gl.uniform4fv(k.u.uCut, c);
      gl.uniform2fv(k.u.uCutT, t);
    }
    return k.u;
  }
  private bind(u: WebGLUniformLocation | null, i: number, t: WebGLTexture) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(u, i);
  }
  private to(t: Tgt | null) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
    gl.viewport(0, 0, t ? t.w : this.cv.width, t ? t.h : this.cv.height);
  }
  private full() {
    this.gl.bindVertexArray(this.nil);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }
  private up(b: Batch) {
    if (b.n) {
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, b.buf);
      this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, b.a, 0, b.n * b.f);
    }
  }
  private go(b: Batch, box: boolean) {
    if (!b.n) return;
    const gl = this.gl;
    gl.bindVertexArray(b.vao);
    if (box) gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, b.n);
    else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b.n);
  }
  draw(t: number, dt: number, px: number, py: number) {
    const gl = this.gl;
    if (!this.main || gl.isContextLost()) return;
    if (this.far.dirty) {
      this.up(this.far);
      this.far.dirty = false;
    }
    for (const b of [
      this.fort,
      this.fort2,
      this.cast,
      this.mid,
      this.deck,
      this.act,
      this.spr,
      this.lit,
      this.g0,
      this.g1,
    ])
      this.up(b);
    for (let i = 0; i < 8; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    const sc = this.scar;
    if (sc && sc.hi >= sc.lo) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.scarT);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        sc.lo,
        sc.nx,
        sc.hi - sc.lo + 1,
        gl.RG,
        gl.UNSIGNED_BYTE,
        sc.a,
        sc.lo * sc.nx * 2,
      );
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      sc.lo = sc.ny;
      sc.hi = -1;
    }
    this.fade += dt;
    const wipe = this.fade > 0.8;
    if (this.dec.length || wipe) {
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.STENCIL_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.to(this.decal);
      const u = this.use("dec");
      this.bind(u.uNoise, 0, this.noise);
      gl.uniform2f(u.uWorld, this.W, this.H);
      const B = this.decb;
      if (this.dec.length) {
        const n = Math.min(this.dec.length / 8, 400);
        B.a.set(this.dec.splice(0, n * 8));
        B.n = n;
        this.up(B);
        this.go(B, false);
      }
      if (wipe) {
        this.fade = 0;
        B.a.set([this.W / 2, this.H / 2, this.W, this.H, 0, 1.6 / 255, 0, 0]);
        B.n = 1;
        this.up(B);
        gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT);
        this.go(B, false);
        gl.blendEquation(gl.FUNC_ADD);
      }
      gl.disable(gl.BLEND);
    }
    this.shadeMap();
    this.to(this.main);
    gl.depthMask(true);
    gl.stencilMask(255);
    gl.clearColor(0, 0, 0, 1);
    gl.clearDepth(1);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    const k = this.cv.width / this.w,
      sp = this.toScreen(px, py, 16),
      P = [sp[0] * k, this.cv.height - sp[1] * k, 0, py + 6];
    this.pv = [P[0], P[1], 230 * this.zoom * k];
    const boxes = () => {
      const u = this.use("box");
      gl.uniform2f(u.uRo, 0, 0);
      this.shadeIn(u);
      this.bind(u.uNoise, 0, this.noise);
      this.bind(u.uScar, 2, this.scarT);
      this.bind(u.uMask, 3, this.mask);
      this.bind(u.uDecal, 4, this.decal.tex[0]);
      gl.uniform2f(u.uWorld, this.W, this.H);
      gl.uniform1f(u.uT, t);
      gl.uniform2f(u.uOpen, this.open[0], this.open[1]);
      gl.uniform4f(u.uP, P[0], P[1], (this.veil ? 104 : 0.01) * this.zoom * k, P[3]);
    };
    const glyphs = (b: Batch) => {
      if (!b.n) return;
      const u = this.use("gly");
      this.bind(u.uAtl, 1, this.atlas);
      this.bind(u.uNoise, 0, this.noise);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      this.go(b, false);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    };
    boxes();
    this.forts(this.P.box.u);
    this.go(this.deck, true);
    this.go(this.far, true);
    this.go(this.mid, true);
    this.drawHulls("hull", t);
    glyphs(this.g0);
    boxes();
    this.go(this.act, true);
    glyphs(this.g1);
    let u = this.use("spr");
    this.bind(u.uNoise, 0, this.noise);
    gl.uniform4f(u.uP, P[0], P[1], 50 * this.zoom * k, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.go(this.spr, false);
    gl.disable(gl.DEPTH_TEST);
    this.to(this.light);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.use("lit");
    gl.blendFunc(gl.ONE, gl.ONE);
    this.go(this.lit, false);
    gl.disable(gl.BLEND);
    const [b0, b1, b2, b3] = this.bl;
    u = this.use("blur");
    const pass = (s: WebGLTexture, d: Tgt, x: number, y: number) => {
      this.to(d);
      this.bind(u.uTex, 0, s);
      gl.uniform2f(u.uD, x / d.w, y / d.h);
      this.full();
    };
    pass(this.main.tex[1], b1, 1, 0);
    pass(b1.tex[0], b0, 0, 1);
    pass(b0.tex[0], b3, 1, 0);
    pass(b3.tex[0], b2, 0, 1);
    pass(b2.tex[0], b3, 1.8, 0);
    pass(b3.tex[0], b2, 0, 1.8);
    this.to(null);
    u = this.use("comp");
    this.bind(u.uCol, 0, this.main.tex[0]);
    this.bind(u.uEm, 1, this.main.tex[1]);
    this.bind(u.uDep, 2, this.dep!);
    this.bind(u.uLight, 3, this.light.tex[0]);
    this.bind(u.uBloom, 4, b0.tex[0]);
    this.bind(u.uBloom2, 5, b2.tex[0]);
    this.bind(u.uNoise, 6, this.noise);
    gl.uniform1f(u.uT, t % 2000);
    gl.uniform1f(u.uHurt, this.hurt);
    gl.uniform1f(u.uDim, this.dim);
    gl.uniform1f(u.uSpeed, this.speed);
    gl.uniform3f(u.uAmb, ...this.amb);
    gl.uniform1f(u.uStorm, this.storm);
    gl.uniform1f(u.uSnow, this.snow);
    gl.uniform1f(u.uHaze, this.haze);
    gl.uniform2f(u.uRes, this.cv.width, this.cv.height);
    const bm = new Float32Array(12);
    this.beams.slice(0, 3).forEach((b, i) => bm.set(b, i * 4));
    gl.uniform4fv(u.uBeam, bm);
    this.full();
    gl.depthMask(true);
  }
}
