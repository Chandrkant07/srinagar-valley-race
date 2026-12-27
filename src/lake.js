import * as THREE from 'three';
import { SUN_GLSL } from './surface.js';
import { LAKE, lakeNear, roadCos, roadX } from './path.js';

/** Frozen lake. The scene is drawn again from below the ice and blended in by viewing angle. */
export class Lake {
  constructor(renderer, scene, uniforms) {
    this.r = renderer; this.scene = scene; this.sc = null; this.on = false;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.cam = new THREE.PerspectiveCamera(); this.M = new THREE.Matrix4();
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: { ...uniforms, map: { value: this.rt.texture }, M: { value: this.M } },
      vertexShader: 'uniform mat4 M; attribute float ring; varying float vR; varying vec4 vP; varying vec3 vW; void main(){ vW=position; vR=ring; vP=M*vec4(position,1.); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D map,uNoise; varying float vR; varying vec4 vP; varying vec3 vW; ${SUN_GLSL}
      float line(vec2 p,float w){ float d=texture2D(uNoise,p).b, a=fwidth(d); return (1.-smoothstep(w,w+max(a*1.5,.010),d))*min(1.,(w+.012)/(a+.001)); } // thin cracks fade, not thicken, far away
      void main(){
        vec3 V=normalize(cameraPosition-vW); float n=texture2D(uNoise,vW.xz/210.,3.).r, m=texture2D(uNoise,vW.xz/61.,2.).g, f=texture2D(uNoise,vW.xz/7.).r;
        float far=length(cameraPosition-vW);
        #ifdef T_SHADOW
          float sun=sunTap(vW);
        #else
          float sun=1.;
        #endif
        vec3 light=uAmb+uSunCol*max(uSunDir.y,0.)*sun;
        vec3 body=mix(vec3(.015,.075,.11),vec3(.10,.27,.34),smoothstep(.3,.7,n*.6+m*.4));
        vec2 warp=vec2(n,m)*.16;
        float crack=max(line(vW.xz/88.+warp,.010),line(vW.xz/29.+warp.yx*1.4,.003)*.5*smoothstep(.42,.55,m)*smoothstep(90.,30.,far));
        crack=max(crack,line(vW.zx/11.+warp,.001)*.35*smoothstep(.5,.6,m)*smoothstep(45.,15.,far));
        body+=vec3(.55,.68,.74)*smoothstep(.10,.0,texture2D(uNoise,vW.xz/88.+warp).b)*.10; // milky glow round deep cracks
        vec3 c=body*light;
        vec2 uv=vP.xy/vP.w+vec2(m-.5,f-.5)*.004;
        float fres=.06+.94*pow(1.-max(V.y,0.),3.);
        c=mix(c,textureLod(map,uv,0.).rgb,fres*.92);
        c=mix(c,vec3(.88,.93,.96)*light,crack*.75);
        float snow=smoothstep(.56,.63,n*.5+m*.42+f*.08)*(.55+.4*f);
        snow=max(snow,smoothstep(.84,1.02,vR+(m-.5)*.3+(f-.5)*.05));
        c=mix(c,mix(vec3(.72,.80,.90),vec3(.92,.94,.96),f)*light,snow);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.mesh.layers.set(3); this.mesh.visible = false; scene.add(this.mesh);
    this.box = new THREE.Sphere(); this.fr = new THREE.Frustum(); this.size = new THREE.Vector2();
  }
  setShadows(on) { this.mesh.material.defines = on ? { T_SHADOW: 1 } : {}; this.mesh.material.needsUpdate = true; }

  shape(sc, y) {
    this.sc = sc; this.y = y;
    const P = [], R = [], I = [], A = 72, K = 8, o = roadX(sc) + LAKE.d / roadCos(sc);
    for (let k = 0; k <= K; k++) for (let a = 0; a < A; a++) {
      const r = 1.13 * k / K, t = a / A * Math.PI * 2, s = sc + LAKE.a * r * Math.cos(t), d = LAKE.d + LAKE.b * r * Math.sin(t);
      P.push(roadX(s) + d / roadCos(s), y, -s); R.push(r);
      if (k < K) { const p = k * A + a, q = k * A + (a + 1) % A; I.push(p, q, p + A, q, q + A, p + A); }
    }
    const g = this.mesh.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('ring', new THREE.Float32BufferAttribute(R, 1)); g.setIndex(I); g.computeBoundingSphere();
    this.mesh.material.side = THREE.DoubleSide; this.box.set(new THREE.Vector3(o, y, -sc), 115);
  }

  render(camera, s, world) {
    const { sc, y } = lakeNear(s + 40);
    if (sc !== this.sc) this.shape(sc, y);
    this.fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.mesh.visible = this.on && camera.position.y > y && this.fr.intersectsSphere(this.box) && camera.position.distanceTo(this.box.center) < 420;
    if (!this.mesh.visible) return;
    this.r.getDrawingBufferSize(this.size).multiplyScalar(0.45).floor();
    if (this.rt.width !== this.size.x || this.rt.height !== this.size.y) this.rt.setSize(this.size.x, this.size.y);
    // mirror the camera under the ice
    const c = this.cam, p = camera.position, look = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    c.position.set(p.x, 2 * y - p.y, p.z); c.up.set(0, 1, 0).applyQuaternion(camera.quaternion); c.up.y *= -1; c.up.negate();
    c.lookAt(p.x + look.x, 2 * y - p.y - look.y, p.z + look.z);
    c.projectionMatrix.copy(camera.projectionMatrix); c.far = camera.far; c.updateMatrixWorld();
    this.M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // slanted near plane, so nothing below the ice gets into the mirror
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(y - 0.05)).applyMatrix4(c.matrixWorldInverse), P = c.projectionMatrix.elements;
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const q = new THREE.Vector4((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    clip.multiplyScalar(2 / clip.dot(q)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const old = this.r.getRenderTarget(); world.detail(false); this.r.setRenderTarget(this.rt); this.r.render(this.scene, c); this.r.setRenderTarget(old); world.detail(true);
  }
}
