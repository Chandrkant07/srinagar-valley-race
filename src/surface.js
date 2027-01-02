import * as THREE from 'three';

/** Shared by every shader that asks "how much sun reaches this point?" */
export const SUN_GLSL = /* glsl */`
uniform highp sampler2D uSunMap; uniform mat4 uSunM; uniform vec4 uSunInfo; // 1/width, 1/height, depth in metres
uniform vec3 uSunDir, uSunCol, uAmb;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec3 sunPos(vec3 w){ return (uSunM*vec4(w,1.)).xyz; }
float sunEdge(vec3 p){ vec2 e=smoothstep(vec2(.5),vec2(.44),abs(p.xy-.5)); return e.x*e.y; }
float sunTap(vec3 w){ vec3 p=sunPos(w); return mix(1., step(p.z-.0008,textureLod(uSunMap,p.xy,0.).r), sunEdge(p)); }
`;
// Percentage-closer soft shadow: find how far away the blocker is, then blur by that distance.
const SOFT_GLSL = /* glsl */`
#ifdef LITE
 #define FAR_SHADOW 45.
 #define BLOCK 4
 #define TAPS 6
#elif defined(TERRAIN) || defined(CAR)
 #define FAR_SHADOW 75.
 #define BLOCK 7
 #define TAPS 11
#else
 #define FAR_SHADOW 75.
 #define BLOCK 4
 #define TAPS 5
#endif
float sunSoft(vec3 w, float dither){
  vec3 p=sunPos(w); float edge=sunEdge(p); if(edge<=0.) return 1.;
  float ang=dither*6.2832, sum=0., n=0.; vec2 m=uSunInfo.xy; float bias=.2/uSunInfo.z;
  for(int i=0;i<BLOCK;i++){ float r=sqrt((float(i)+.5)/float(BLOCK))*1.3, a=float(i)*2.39996+ang;
    float z=textureLod(uSunMap,p.xy+vec2(cos(a),sin(a))*r*m,0.).r; if(z<p.z-bias){ sum+=z; n+=1.; } }
  if(n<.5) return 1.;
  float gap=(p.z-sum/n)*uSunInfo.z, soft=clamp(gap*.026,.05,1.3), lit=0.;
  for(int i=0;i<TAPS;i++){ float r=sqrt((float(i)+.5)/float(TAPS))*soft, a=float(i)*2.39996+ang;
    lit+=step(p.z-bias*(1.+r*2.),textureLod(uSunMap,p.xy+vec2(cos(a),sin(a))*r*m,0.).r); }
  return mix(1.,lit/float(TAPS),edge);
}`;
export const LAMP_GLSL = /* glsl */`
// one entry per car: the point between its headlights, where they aim, and the car's right side
uniform vec3 uLamp[4]; uniform vec3 uLampDir[4]; uniform vec3 uLampSide[4];
float lampOff(vec3 v,int i,float a){ vec3 r=v-uLampDir[i]*a; float x=dot(r,uLampSide[i]); r-=uLampSide[i]*(sign(x)*min(abs(x),.6)*step(.0,a)*smoothstep(-.1,.5,abs(x))); return length(r); }
vec3 lampLight(vec3 w, vec3 n){
  float s=0.;
  for(int i=0;i<4;i++){ vec3 v=w-uLamp[i]; float a=dot(v,uLampDir[i]); if(a<.1||a>60.) continue;
    float r=lampOff(v,i,a)/(.15+a*.2); s+=exp(-r*r*2.2)*(.25+.75*max(0.,dot(n,-normalize(v))))/(1.+a*a*.006); }
  return s*vec3(1.,.86,.62);
}`;

const VERT_PARS = /* glsl */`
varying vec3 vW, vO;
#ifdef TERRAIN
 attribute float aD; varying float vD;
#elif defined(PROPS) || defined(CAR)
 attribute vec2 surf; varying vec2 vSurf;
#endif
`;
const VERT = /* glsl */`
{ vec4 wp=vec4(transformed,1.);
#ifdef USE_INSTANCING
 wp=instanceMatrix*wp;
#endif
 vW=(modelMatrix*wp).xyz; vO=position; }
#ifdef TERRAIN
 vD=aD;
#elif defined(PROPS) || defined(CAR)
 vSurf=surf;
#endif
`;
const FRAG_PARS = /* glsl */`
varying vec3 vW, vO;
#ifdef TERRAIN
 varying float vD;
#elif defined(PROPS) || defined(CAR)
 varying vec2 vSurf;
#endif
uniform sampler2D uNoise, uGrain; uniform highp sampler2D uTrack; uniform sampler2D uContact;
uniform vec4 uTrackInfo, uContactInfo; uniform vec4 uCars[4];
${SUN_GLSL} ${SOFT_GLSL} ${LAMP_GLSL}
float fbm(vec2 p){ return texture2D(uNoise,p).r; }
float fbm2(vec2 p){ return texture2D(uNoise,p).g; }
float carShade(vec3 w){ // 0 open .. 1 tight under a car
  float o=0.;
  for(int i=0;i<4;i++){ vec3 p=w-uCars[i].xyz; if(dot(p.xz,p.xz)>16.) continue;
    float c=cos(uCars[i].w), s=sin(uCars[i].w); vec2 l=abs(vec2(c*p.x-s*p.z, s*p.x+c*p.z));
    float d=length(max(l-vec2(.55,1.6),0.)), t=length(max(abs(l-vec2(.8,1.22))-vec2(.08,.1),0.));
    o=max(o, max(.9*(1.-smoothstep(0.,1.05,d)), 1.-smoothstep(0.,.42,t)) * (1.-smoothstep(.1,1.2,abs(p.y)))); }
  return o;
}
`;
// Runs after the normal is known and before any light is added.
const FRAG_SURFACE = /* glsl */`
vec3 wN=normalize(inverseTransformDirection(normal,viewMatrix));
vec3 wV=normalize(cameraPosition-vW);
float dist=length(vW-cameraPosition), ice=0., open=1., spec=.04;
vec4 press=vec4(.5,.5,.5,0.);
#ifdef TERRAIN
 float ad=abs(vD), ts=-vW.z-uTrackInfo.x;
 #if defined(T_NORMAL) || defined(T_AO)
  if(ad<4.55 && ts>0. && ts<uTrackInfo.y) press=texture2D(uTrack,vec2(vD/uTrackInfo.z+.5,fract(-vW.z/uTrackInfo.y)));
 #endif
 #ifdef T_NOISE
  float big=fbm(vW.xz/83.), mid=fbm2(vW.xz/17.), small=fbm(vW.xz/3.1);
  float road=1.-smoothstep(3.55,4.45,ad+(small-.5)*1.5+(mid-.5)*.8);
  vec3 snowCol=mix(vec3(.66,.76,.90),vec3(.93,.945,.96),smoothstep(.28,.62,big*.5+mid*.35+small*.25));
  snowCol=mix(snowCol,vec3(.90,.87,.84),smoothstep(.55,.75,mid)*.35);
  float streak=fbm(vec2(vD/2.6,-vW.z/61.)), rut=smoothstep(.75,.2,abs(ad-1.8));
  vec3 roadCol=mix(vec3(.50,.58,.68),vec3(.74,.80,.87),smoothstep(.32,.66,streak*.6+small*.4));
  roadCol*=1.-.2*rut*(.5+mid);
  float rock=smoothstep(.84,.74,wN.y+(small-.5)*.25)*smoothstep(10.,16.,ad);
  diffuseColor.rgb=mix(mix(snowCol,vec3(.13,.15,.19)*(.7+small),rock),roadCol,road);
 #else
  float road=1.-step(4.2,ad);
 #endif
 #ifdef T_ROUGH
  ice=road*(1.-smoothstep(3.0,3.8,ad))*smoothstep(.52,.60,fbm2(vW.xz/31.)*.75+fbm(vW.xz/7.)*.25);
  ice*=1.-.55*press.a;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.25,.34)*(.75+.5*fbm(vW.xz/5.)),ice*.85);
  roughnessFactor=mix(.9,.2,ice); spec=mix(.04,.09,ice);
 #endif
 #ifdef T_NORMAL
  float near=1.-smoothstep(9.,34.,dist);
  vec2 g=(texture2D(uGrain,vW.xz/.83).rg-.5)*(1.-smoothstep(6.,22.,dist))+(texture2D(uGrain,vW.zx/3.7).rg-.5)*.8*(1.-smoothstep(20.,90.,dist));
  vec2 tilt=g*1.05*(1.-ice*.93)*(1.-press.a*.6);
  tilt+=(press.rg-.5)*2.3*press.a*mix(.35,1.,near);
  wN=normalize(wN+vec3(tilt.x,0.,tilt.y));
  diffuseColor.rgb*=mix(1.,.80+.24*press.b,press.a);
 #endif
 #ifdef T_AO
  vec2 cu=(vW.xz-uContactInfo.xy)*uContactInfo.z+.5;
  vec2 ce=smoothstep(vec2(.5),vec2(.45),abs(cu-.5));
  open*=1.-.85*texture2D(uContact,cu).r*ce.x*ce.y;
  open*=1.-.95*carShade(vW);
  open*=1.-press.a*(.62-.40*press.b);
 #endif
#endif
#if defined(PROPS) || defined(CAR)
 #ifdef T_ROUGH
  roughnessFactor=vSurf.x;
 #elif defined(T_SKY)
  roughnessFactor=vSurf.x<.4?vSurf.x:.95;
 #endif
 #if defined(T_ROUGH) || defined(T_SKY)
  #ifdef T_SKY
   spec=vSurf.x<.1?.22:(vSurf.x<.4?.06:.02);
  #else
   spec=vSurf.x<.1?.05:(vSurf.x<.4?.015:.01); // without the evening sky only ice catches light from above
  #endif
 #endif
 #ifdef T_NOISE
  #ifdef CAR
   float n1=fbm(vO.xz/2.3+vO.y*.17), n2=fbm2(vO.zy/1.9+vO.x*.31);
   float lay=smoothstep(.45,.85,wN.y)*smoothstep(.49,.58,n1);
   #ifndef WHEEL
    lay=max(lay,smoothstep(.62,.38,vO.y+(n2-.5)*1.3)*.85);
   #else
    lay=max(lay,smoothstep(.5,.62,n2)*.8);
   #endif
   lay*=vSurf.y>.5?.15:(vSurf.x<.1?.45:1.);
  #else
   float n1=fbm(vW.xz/4.3+vW.y*.11);
   float lay=smoothstep(.2,.65,wN.y)*smoothstep(.43,.56,n1);
  #endif
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.90,.95),lay);
  #if defined(T_ROUGH) || defined(T_SKY)
   roughnessFactor=mix(roughnessFactor,.9,lay); spec=mix(spec,.04,lay);
  #endif
 #endif
 #ifdef T_AO
  #ifdef CAR
   #ifndef WHEEL
    open*=smoothstep(.25,1.0,vO.y+max(0.,abs(vO.z)-1.7)*.8)*.75+.25;
   #endif
  #else
   open*=mix(.35,1.,smoothstep(0.,1.6,vO.y))*mix(.72,1.,smoothstep(.2,2.6,length(vO.xz)));
  #endif
 #endif
#endif
#ifdef PEAKS
 #ifdef T_NOISE
  { float a=fbm(vO.xz/900.), b=fbm2(vO.xz/260.+vO.y/700.);
    float r=smoothstep(.70,.56,wN.y+(b-.5)*.7);
    diffuseColor.rgb=mix(mix(vec3(.72,.80,.92),vec3(.95,.96,.98),a*.6+b*.6),vec3(.13,.17,.24)*(.7+b*.8),r); }
 #endif
#endif
#ifdef T_AO
 diffuseColor.rgb*=mix(vec3(.24,.31,.44),vec3(1.),clamp(open,0.,1.)); // blue-grey floor, never black
#endif
normal=normalize((viewMatrix*vec4(wN,0.)).xyz);
float sun=1.;
#if defined(T_SHADOW) && !defined(PEAKS)
 sun=dist>FAR_SHADOW?sunTap(vW+wN*.3):sunSoft(vW+wN*.2,ign(gl_FragCoord.xy));
#endif
vec3 sunTint=vec3(sun);
#if defined(T_SSS) && defined(TERRAIN)
 sunTint=pow(vec3(sun),vec3(.55,.92,1.05)); // red travels furthest, so it creeps past the shadow edge
#endif
`;
const FRAG_OUT = /* glsl */`
#if defined(T_SSS) && defined(TERRAIN)
{ // thickness = distance from where the sun enters the bank to here, read from the sun's depth map
  vec3 p=sunPos(vW-wN*.03); float thick=0., e=sunEdge(p), dz=ign(gl_FragCoord.xy)*6.28;
  for(int i=0;i<5;i++){ float a=dz+float(i)*2.4, r=.12*sqrt(float(i)); thick+=max(0.,(p.z-textureLod(uSunMap,p.xy+vec2(cos(a),sin(a))*r*uSunInfo.xy,0.).r)*uSunInfo.z); }
  thick/=5.;
  float bank=smoothstep(4.1,4.6,ad)*(1.-smoothstep(9.,13.,ad))*e, nl=dot(wN,uSunDir);
  float through=exp(-thick*1.15)*smoothstep(.25,-.25,nl);
  float eye=.45+1.1*pow(max(0.,dot(-wV,uSunDir)),3.);
  outgoingLight+=uSunCol*vec3(1.,.42,.34)*bank*through*eye*.42;
  float wrap=max(0.,(nl+.35)/1.35)-max(0.,nl);
  outgoingLight+=diffuseColor.rgb*uSunCol*vec3(1.,.5,.4)*wrap*sunTint*.45*(1.-road);
}
#endif
#if defined(T_AIR) && !defined(PEAKS)
 outgoingLight+=diffuseColor.rgb*lampLight(vW,wN)*.9;
#endif
#if defined(CAR) && (defined(T_AIR) || defined(T_SKY))
 if(vSurf.y>1.5) outgoingLight+=vec3(1.1,.05,.03); else if(vSurf.y>.5) outgoingLight+=vec3(5.,4.2,3.);
#endif
`;

const chunk = n => THREE.ShaderChunk[n];
function patch(text, from, to) { if (!text.includes(from)) throw new Error(`three.js shader changed: "${from}" not found`); return text.replace(from, to); }

/** Builds the material for one kind of surface with only the active techniques compiled in. */
export function surfaceMaterial(kind, on, uniforms, lite = false) {
  const pbr = on.roughness || on.sky, active = Object.values(on).some(Boolean);
  const m = new THREE[pbr ? 'MeshStandardMaterial' : 'MeshLambertMaterial']({ vertexColors: true, flatShading: !(kind === 'terrain' && on.noise) });
  if (pbr) { m.roughness = 0.95; m.metalness = 0; }
  if (!active) return m;
  const flags = { T_NOISE: on.noise, T_NORMAL: on.normal, T_ROUGH: on.roughness, T_AO: on.ao, T_SKY: on.sky, T_SHADOW: on.shadows, T_SSS: on.sss, T_AIR: on.volumetric };
  const names = [kind === 'wheel' ? 'CAR' : kind.toUpperCase(), kind === 'wheel' && 'WHEEL', lite && 'LITE', ...Object.keys(flags).filter(k => flags[k])].filter(Boolean);
  const head = names.map(n => `#define ${n}\n`).join('');
  m.customProgramCacheKey = () => names.join();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = head + patch(patch(s.vertexShader, 'void main() {', VERT_PARS + 'void main() {'), '#include <project_vertex>', '#include <project_vertex>\n' + VERT);
    let f = patch(s.fragmentShader, 'void main() {', FRAG_PARS + 'void main() {');
    f = patch(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRAG_SURFACE);
    f = patch(f, '#include <lights_fragment_begin>', (pbr ? 'material.specularColor=vec3(spec); material.specularColorBlended=vec3(spec);\n' : '')
      + patch(chunk('lights_fragment_begin'), 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=sunTint;'));
    // without the evening sky, the plain sky is only used for reflections, not as a second light
    if (pbr && !on.sky) f = patch(f, '#include <lights_fragment_maps>', patch(chunk('lights_fragment_maps'), 'irradiance += getIBLIrradiance( geometryNormal );', ''));
    s.fragmentShader = head + patch(f, '#include <opaque_fragment>', FRAG_OUT + '#include <opaque_fragment>');
  };
  return m;
}
