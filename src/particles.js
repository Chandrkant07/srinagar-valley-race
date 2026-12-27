import * as THREE from 'three';
import { SUN_GLSL } from './surface.js';
import { AXLE, TRACK } from './car.js';
import { clamp, rng } from './path.js';

const GRAINS = 34000, PUFFS = 700;
/** Snow thrown by the wheels. Each grain stores only its launch; the shader works out gravity and drag from its age. */
export class Spray {
  constructor(scene, uniforms) {
    this.rand = rng(5); this.u = uniforms; this.bank = 0; this.time = 0;
    const make = (n, puff) => {
      const g = new THREE.BufferGeometry(), a = (k, w) => { const b = new THREE.BufferAttribute(new Float32Array(n * w), w); b.usage = THREE.DynamicDrawUsage; g.setAttribute(k, b); return b; };
      const sys = { pos: a('position', 3), vel: a('vel', 3), info: a('info', 4), n, next: 0 };
      for (let i = 0; i < n; i++) sys.info.setXYZW(i, -99, 1, 1, 0);
      const m = new THREE.Points(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, defines: puff ? { PUFF: 1 } : {}, uniforms: { ...uniforms, uTime: { value: 0 }, uH: { value: 720 } },
        vertexShader: `attribute vec3 vel; attribute vec4 info; uniform float uTime,uH; varying vec4 vC; varying float vS; ${SUN_GLSL}
          uniform float uLit;
          void main(){
            float age=uTime-info.x, t=age/info.y; if(age<0.||t>1.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
            #ifdef PUFF
              float k=2.6; vec3 fall=vec3(0.,-.18,0.); float size=info.z*(.35+1.5*sqrt(t));
            #else
              float k=2.7; vec3 fall=vec3(0.,-9.81/2.7,0.); float size=info.z; // terminal speed = g / drag
            #endif
            vec3 p=position+fall*age+(vel-fall)*(1.-exp(-k*age))/k;
            p.y=max(p.y,position.y-.12);
            vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
            float px=size*uH*projectionMatrix[1][1]*.5/max(.2,-mv.z);
            float sun=uLit>.5?sunTap(p):1.; vec3 v=normalize(p-cameraPosition);
            float glow=.35+1.3*pow(max(0.,dot(v,uSunDir)),4.);
            vec3 c=uAmb*.95+uSunCol*sun*glow*.32;
            #ifdef PUFF
              float a=.17*smoothstep(0.,.12,t)*pow(1.-t,1.4)*smoothstep(1.2,4.,-mv.z);
            #else
              float a=.95*smoothstep(1.,.75,t)*min(1.,px*px/2.2); px=max(px,1.5);
            #endif
            vC=vec4(c,a); vS=info.w; gl_PointSize=min(px,420.);
          }`,
        fragmentShader: `uniform sampler2D uNoise; varying vec4 vC; varying float vS; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; float a;
            #ifdef PUFF
              a=smoothstep(1.,.1,r); a*=a*(.35+1.3*texture2D(uNoise,q*.22+vS).r);
            #else
              a=smoothstep(1.,.45,r);
            #endif
            if(a<.01) discard; gl_FragColor=vec4(vC.rgb,vC.a*a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      m.frustumCulled = false; m.layers.set(3); m.renderOrder = puff ? 21 : 20; m.visible = false; scene.add(m); sys.mesh = m; return sys;
    };
    this.grains = make(GRAINS, false); this.puffs = make(PUFFS, true); this.systems = [this.grains, this.puffs];
  }
  set(on) { for (const s of this.systems) s.mesh.visible = on; }
  put(s, p, v, t, life, size) {
    const i = s.next; s.next = (i + 1) % s.n;
    s.pos.setXYZ(i, ...p); s.vel.setXYZ(i, ...v); s.info.setXYZW(i, t, life, size, this.rand());
  }
  update(dt, cars, time, height) {
    for (const s of this.systems) { s.mesh.material.uniforms.uTime.value = time; s.mesh.material.uniforms.uH.value = height; }
    if (!dt) return;
    const R = this.rand, from = this.systems.map(s => s.next);
    for (const { car, drive } of cars) {
      const share = car === cars[0].car ? 1 : 0.6;
      const cy = Math.cos(drive.yaw), sy = Math.sin(drive.yaw), work = clamp(Math.abs(drive.speed) / 20, 0, 1.2) + Math.min(1, Math.abs(drive.slide) * 0.28);
      drive.puff = (drive.puff || 0) + dt * 30 * work;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const count = Math.floor(dt * (sz > 0 ? 2500 : 900) * share * work + R());
        const spot = () => { const lx = sx * TRACK + (R() - 0.5) * 0.28, lz = sz * AXLE + 0.32, back = R() * dt; return [car.root.position.x + cy * lx + sy * lz - drive.vx * back, car.root.position.y + 0.06 + R() * 0.16, car.root.position.z - sy * lx + cy * lz - drive.vz * back]; };
        const kick = f => { const up = (0.6 + 4.2 * R() ** 2) * f * (0.4 + 0.6 * work), out = (sx * (0.3 + 1.3 * R()) + (R() - 0.5)) * f - drive.slide * 0.5, keep = 0.1 + 0.5 * R(), rear = R() * 2.2 * f;
          return [drive.vx * keep + cy * out + sy * rear, up, drive.vz * keep - sy * out + cy * rear]; };
        for (let i = 0; i < count; i++) this.put(this.grains, spot(), kick(1.15), time - R() * dt, 0.55 + 1.0 * R(), 0.012 + 0.035 * R() ** 2);
        if (sz > 0 && R() < drive.puff / 2) { drive.puff -= 1; this.put(this.puffs, spot(), kick(0.45), time, 1.0 + 1.3 * R(), 1.0 + 1.1 * R()); }
      }
      drive.puff = Math.min(drive.puff, 3);
    }
    this.systems.forEach((s, k) => {
      const a = from[k], n = (s.next - a + s.n) % s.n; if (!n) return;
      for (const b of [s.pos, s.vel, s.info]) {
        if (b.updateRanges.length > 40) { b.clearUpdateRanges(); b.addUpdateRange(0, b.array.length); }
        if (a + n > s.n) { b.addUpdateRange(a * b.itemSize, (s.n - a) * b.itemSize); b.addUpdateRange(0, (a + n - s.n) * b.itemSize); } else b.addUpdateRange(a * b.itemSize, n * b.itemSize);
        b.needsUpdate = true;
      }
    });
  }
}
