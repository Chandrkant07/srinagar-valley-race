import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { LAMP_GLSL, SUN_GLSL } from './surface.js';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const WORLD = `uniform highp sampler2D tDepth; uniform mat4 uInvVP; varying vec2 vUv;
  vec3 worldAt(vec2 uv,float z){ vec4 p=uInvVP*vec4(vec3(uv,z)*2.-1.,1.); return p.xyz/p.w; }`;

/** Everything that happens after the scene is drawn, always in this order: haze, motion blur, bloom and grade. */
export class Post {
  constructor(renderer, uniforms) {
    this.r = renderer; this.quad = new FullScreenQuad(); this.size = new THREE.Vector2(); this.w = 0;
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.a = new THREE.WebGLRenderTarget(4, 4, hdr); this.b = new THREE.WebGLRenderTarget(4, 4, hdr);
    this.vel = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); this.air = new THREE.WebGLRenderTarget(4, 4, hdr);
    this.mips = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(4, 4, hdr));
    const v = x => ({ value: x }), depth = v(this.scene.depthTexture);
    this.invVP = v(new THREE.Matrix4()); this.vp = new THREE.Matrix4(); this.prevVP = v(new THREE.Matrix4()); this.lastVP = null; this.shutter = v(1); this.frame = v(0);
    const pass = (fragmentShader, u, more = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...more });

    this.mAir = pass(`
      #ifdef LITE
       #define STEPS 9
      #else
       #define STEPS 16
      #endif
      ${WORLD} ${SUN_GLSL} ${LAMP_GLSL} uniform float uFloor,uWarm; uniform vec3 uEye;
      float thick(float y){ return exp(-max(y-uFloor,0.)/3.2)*.0085+exp(-max(y-uFloor,0.)/26.)*.0015; }
      void main(){
        float z=texture2D(tDepth,vUv).r; vec3 w=worldAt(vUv,z), d=w-uEye; float len=length(d); d/=len; if(z>=.99999) len=2600.;
        float mu=dot(d,uSunDir), ph=.06+.38*pow(max(mu,0.),5.)+.45*pow(max(mu,0.),40.);
        float near=min(len,92.), dt=near/float(STEPS), j=ign(gl_FragCoord.xy), T=1.; vec3 L=vec3(0.);
        vec3 sky=uAmb*.62;
        for(int i=0;i<STEPS;i++){
          vec3 p=uEye+d*(float(i)+j)*dt; float k=thick(p.y);
          vec3 s=sky+uSunCol*ph*sunTap(p)*1.25, beam=vec3(0.);
          for(int q=0;q<4;q++){ vec3 e=p-uLamp[q]; float a=dot(e,uLampDir[q]); if(a<0.||a>45.) continue; float r=lampOff(e,q,a)/(.13+a*.13); beam+=exp(-r*r*2.4)/(1.+a*.42); }
          L+=T*dt*(s*k+beam*vec3(1.,.84,.58)*.42); T*=exp(-k*dt);
        }
        if(len>near){ // the rest of the way, summed in one go
          float y=uEye.y+d.y*near-uFloor, rest=len-near, dy=d.y;
          float h=abs(dy)<.0015?exp(-max(y,0.)/26.)*rest:(exp(-max(y,-8.)/26.)-exp(-max(y+dy*rest,-8.)/26.))*26./dy;
          float t=exp(-min(max(h,0.)*.0010,.85)); L+=T*(sky*1.25+uSunCol*ph*.75)*(1.-t); T*=t;
        }
        gl_FragColor=vec4(L,T);
      }`, { ...uniforms, tDepth: depth, uInvVP: this.invVP, uFloor: v(0), uWarm: v(0), uEye: v(new THREE.Vector3()) });
    this.mAirOut = pass(`uniform sampler2D tScene,tAir; uniform highp sampler2D tDepth; uniform vec2 uPx; uniform vec2 uNF; varying vec2 vUv;
      float lin(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); }
      void main(){ float z=lin(texture2D(tDepth,vUv).r), n=0.; vec4 a=vec4(0.);
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 q=(floor(vUv/uPx)+.5+vec2(x,y))*uPx; float w=exp(-abs(lin(texture2D(tDepth,q).r)-z)/(z*.04+.05))+1e-4; a+=texture2D(tAir,q)*w; n+=w; }
        a/=n; gl_FragColor=vec4(texture2D(tScene,vUv).rgb*a.a+a.rgb,1.); }`, { tScene: v(null), tAir: v(this.air.texture), tDepth: depth, uPx: v(new THREE.Vector2()), uNF: v(new THREE.Vector2(0.3, 5000)) });

    // Cars move on their own, so they write their own motion. Everything else is worked out from depth.
    this.mVel = new THREE.ShaderMaterial({
      uniforms: { uPrev: v(new THREE.Matrix4()), uPrevVP: this.prevVP, uId: v(1), tDepth: depth, uPx: v(new THREE.Vector2()) },
      vertexShader: 'uniform mat4 uPrev,uPrevVP; varying vec4 a,b; void main(){ a=projectionMatrix*modelViewMatrix*vec4(position,1.); b=uPrevVP*uPrev*vec4(position,1.); gl_Position=a; }',
      fragmentShader: 'uniform highp sampler2D tDepth; uniform float uId; uniform vec2 uPx; varying vec4 a,b; void main(){ if(gl_FragCoord.z>texture2D(tDepth,gl_FragCoord.xy*uPx).r+.0004) discard; gl_FragColor=vec4((a.xy/a.w-b.xy/b.w)*.5,uId,1.); }',
    });
    this.mBlur = pass(`
      #ifdef LITE
       #define TAPS 5
      #else
       #define TAPS 9
      #endif
      ${WORLD} uniform sampler2D tScene,tVel; uniform mat4 uPrevVP; uniform float uShutter; uniform vec2 uRes;
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){
        vec4 own=texture2D(tVel,vUv); vec2 v;
        if(own.b>.25) v=own.rg; else { vec4 q=uPrevVP*vec4(worldAt(vUv,texture2D(tDepth,vUv).r),1.); v=vUv-(q.xy/q.w*.5+.5); }
        v*=uShutter; float l=length(v*uRes); v*=min(1.,uRes.y*.085/max(l,1e-3));
        if(l<.6){ gl_FragColor=texture2D(tScene,vUv); return; }
        float j=ign(gl_FragCoord.xy), n=1e-3; vec3 c=texture2D(tScene,vUv).rgb*1e-3;
        for(int i=0;i<TAPS;i++){ vec2 q=vUv+v*((float(i)+j)/float(TAPS)-.5); float m=texture2D(tVel,q).b;
          float w=abs(m-own.b)<.2?1.:0.; c+=min(texture2D(tScene,q).rgb,vec3(12.))*w; n+=w; } // cars and road never smear into each other
        gl_FragColor=vec4(c/n,1.); }`, { tScene: v(null), tVel: v(this.vel.texture), tDepth: depth, uInvVP: this.invVP, uPrevVP: this.prevVP, uShutter: this.shutter, uRes: v(new THREE.Vector2()) });

    this.mDown = pass(`uniform sampler2D t; uniform vec2 uPx; uniform float uFirst; varying vec2 vUv;
      vec3 g(vec2 o){ vec3 c=min(texture2D(t,vUv+o*uPx).rgb,vec3(20.)); if(uFirst>.0){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uFirst,uFirst*2.,l)/(1.+l*.12); } return c; }
      void main(){ gl_FragColor=vec4((g(vec2(0.))*4.+g(vec2(-1.))+g(vec2(1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.)))/8.,1.); }`, { t: v(null), uPx: v(new THREE.Vector2()), uFirst: v(0) });
    this.mUp = pass(`uniform sampler2D t; uniform vec2 uPx; varying vec2 vUv; vec3 g(float x,float y){ return texture2D(t,vUv+vec2(x,y)*uPx).rgb; }
      void main(){ gl_FragColor=vec4((g(-2.,0.)+g(2.,0.)+g(0.,2.)+g(0.,-2.)+2.*(g(-1.,1.)+g(1.,1.)+g(1.,-1.)+g(-1.,-1.)))/12.,1.); }`, { t: v(null), uPx: v(new THREE.Vector2()) }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });

    this.mOut = pass(`uniform sampler2D tScene,tBloom; uniform float uGrade,uFrame,uAspect; uniform vec2 uRes; varying vec2 vUv;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){
        vec3 c=texture2D(tScene,vUv).rgb; vec2 o=1./uRes;
        vec3 n=texture2D(tScene,vUv+vec2(0.,o.y)).rgb, s=texture2D(tScene,vUv-vec2(0.,o.y)).rgb, e=texture2D(tScene,vUv+vec2(o.x,0.)).rgb, w=texture2D(tScene,vUv-vec2(o.x,0.)).rgb;
        c=clamp(c+(c*4.-n-s-e-w)*.28,min(c,min(min(n,s),min(e,w)))*.94,max(c,max(max(n,s),max(e,w)))*1.04); // crisper edges, without halos
        if(uGrade>.5) c+=texture2D(tBloom,vUv).rgb*.065;
        gl_FragColor=vec4(max(c,0.),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if(uGrade>.5){ c=clamp(gl_FragColor.rgb,0.,1.);
          float l=dot(c,vec3(.2126,.7152,.0722));
          c+=mix(vec3(-.022,.004,.050)*(1.-smoothstep(0.,.55,l)),vec3(.040,.012,-.045),smoothstep(.42,.95,l)); // blue shadows, warm highlights
          c=clamp(c,0.,1.); c=mix(c,c*c*(3.-2.*c),.38); // gentle S curve
          c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.08);
          vec2 q=(vUv-.5)*vec2(mix(1.,uAspect,.45),1.); c*=mix(vec3(.62,.64,.72),vec3(1.),1.-smoothstep(.38,1.02,length(q)));
          c+=(h(gl_FragCoord.xy+fract(uFrame*.618)*911.)+h(gl_FragCoord.yx+fract(uFrame*.382)*577.)-1.)*.018*(1.-.55*l);
          gl_FragColor.rgb=c; }
      }`, { tScene: v(null), tBloom: v(this.mips[0].texture), uGrade: v(0), uFrame: this.frame, uAspect: v(1), uRes: v(new THREE.Vector2()) }, { toneMapped: true });
  }

  lite(on) { for (const m of [this.mAir, this.mBlur]) { m.defines = on ? { LITE: 1 } : {}; m.needsUpdate = true; } this.half = on ? 3 : 2; this.w = 0; }
  resize() {
    const s = this.r.getDrawingBufferSize(this.size); if (this.w === s.x && this.h === s.y) return;
    this.w = s.x; this.h = s.y;
    for (const t of [this.scene, this.a, this.b, this.vel]) t.setSize(s.x, s.y);
    const ax = Math.ceil(s.x / this.half), ay = Math.ceil(s.y / this.half); this.air.setSize(ax, ay);
    const samples = s.x * s.y > 5e6 ? 0 : 2; if (this.scene.samples !== samples) { this.scene.samples = samples; this.scene.dispose(); } // 4K has no need for smoothed edges
    this.mips.forEach((m, i) => m.setSize(Math.max(2, s.x >> (i + 1)), Math.max(2, s.y >> (i + 1))));
    this.mAirOut.uniforms.uPx.value.set(1 / ax, 1 / ay); this.mVel.uniforms.uPx.value.set(1 / s.x, 1 / s.y);
    this.mBlur.uniforms.uRes.value.copy(s); this.mOut.uniforms.uRes.value.copy(s); this.mOut.uniforms.uAspect.value = s.x / s.y;
  }
  /** Before the world moves: remember where the camera and the cars were. */
  remember(camera, cars, dt) {
    if (this.lastVP) this.prevVP.value.copy(this.lastVP); else this.lastVP = new THREE.Matrix4();
    for (const { car } of cars) for (const m of car.meshes) m.userData.prev.copy(m.matrixWorld);
    this.shutter.value = Math.min(2.5, (1 / 45) / dt); this.frame.value = (this.frame.value + 1) % 1000;
  }
  settle(camera) { camera.updateMatrixWorld(); (this.lastVP ??= new THREE.Matrix4()).multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); }
  draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.quad.render(this.r); }

  render(scene, camera, on, cars, floor) {
    this.resize();
    const r = this.r, auto = r.autoClear;
    r.setRenderTarget(this.scene); r.render(scene, camera);
    this.invVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    let cur = this.scene, spare = [this.a, this.b];
    if (on.volumetric) {
      this.mAir.uniforms.uFloor.value = floor; this.mAir.uniforms.uEye.value.copy(camera.position); this.draw(this.mAir, this.air);
      this.mAirOut.uniforms.tScene.value = cur.texture; cur = spare.shift(); this.draw(this.mAirOut, cur);
    }
    if (on.motionblur) {
      const layers = camera.layers.mask, bg = scene.background, col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha();
      camera.layers.set(2); scene.overrideMaterial = this.mVel; scene.background = null; r.setClearColor(0, 0);
      cars.forEach(({ car }, i) => car.meshes.forEach(m => { m.onBeforeRender = () => { this.mVel.uniforms.uPrev.value.copy(m.userData.prev); this.mVel.uniforms.uId.value = i ? 0.5 : 1; this.mVel.uniformsNeedUpdate = true; }; }));
      r.setRenderTarget(this.vel); r.clear(); r.render(scene, camera);
      for (const { car } of cars) for (const m of car.meshes) m.onBeforeRender = () => {};
      camera.layers.mask = layers; scene.overrideMaterial = null; scene.background = bg; r.setClearColor(col, al);
      this.mBlur.uniforms.tScene.value = cur.texture; cur = spare.shift(); this.draw(this.mBlur, cur);
    }
    if (on.grade) {
      let src = cur; const d = this.mDown.uniforms, u = this.mUp.uniforms;
      this.mips.forEach((m, i) => { d.t.value = src.texture; d.uPx.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i ? 0 : on.sky ? 1.25 : 0.9; this.draw(this.mDown, m); src = m; });
      r.autoClear = false;
      for (let i = this.mips.length - 1; i > 0; i--) { u.t.value = this.mips[i].texture; u.uPx.value.set(0.5 / this.mips[i].width, 0.5 / this.mips[i].height); this.draw(this.mUp, this.mips[i - 1]); }
      r.autoClear = auto;
    }
    this.mOut.uniforms.uGrade.value = on.grade ? 1 : 0; this.mOut.uniforms.tScene.value = cur.texture;
    this.draw(this.mOut, null);
  }
}
