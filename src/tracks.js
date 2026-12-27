import * as THREE from 'three';
import { AXLE, TRACK } from './car.js';
import { offset } from './path.js';
import { treadNormals } from './noise.js';

const WIDE = 9.2, LONG = 102.4, BACK = 32, MAX = 64;

/** A strip of road, 102 m long, that scrolls with the car. Every wheel stamps its tread normal map into it. */
export class Tracks {
  constructor(renderer, uniforms) {
    this.r = renderer; this.u = uniforms;
    this.rt = new THREE.WebGLRenderTarget(512, 4096, { depthBuffer: false, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
    this.geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(MAX * 18), 3); this.uv = new THREE.BufferAttribute(new Float32Array(MAX * 12), 2); this.dir = new THREE.BufferAttribute(new Float32Array(MAX * 12), 2);
    this.geo.setAttribute('position', this.pos).setAttribute('uv', this.uv).setAttribute('dir', this.dir);
    const mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, side: THREE.DoubleSide,
      blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { tread: { value: treadNormals() } },
      vertexShader: 'attribute vec2 dir; varying vec2 vUv,vDir; void main(){ vUv=uv; vDir=dir; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform sampler2D tread; varying vec2 vUv,vDir; void main(){ vec4 t=texture2D(tread,vUv); vec2 s=t.rg-.5, f=normalize(vDir), r=vec2(-f.y,f.x);
        gl_FragColor=vec4((r*s.x+f*s.y)+.5,t.b,smoothstep(1.,.82,abs(vUv.x*2.-1.))); }`,
    });
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.Camera();
    uniforms.uTrack.value = this.rt.texture;
    this.reset();
  }
  reset() { this.last = new Map(); this.front = null; this.run = new Map(); }

  clear(from, to) { // wipe the strip that has just scrolled into view
    const r = this.r, old = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(), rows = Math.min(4096, Math.ceil((to - from) / LONG * 4096) + 1);
    let y = Math.floor(from / LONG * 4096); y = ((y % 4096) + 4096) % 4096;
    r.setClearColor(new THREE.Color().setRGB(0.5, 0.5, 0.5, THREE.LinearSRGBColorSpace), 0);
    for (const [s, n] of y + rows > 4096 ? [[y, 4096 - y], [0, y + rows - 4096]] : [[y, rows]]) {
      this.rt.scissorTest = true; this.rt.scissor.set(0, s, 512, n); r.setRenderTarget(this.rt); r.clear(true, false, false);
    }
    this.rt.scissorTest = false; r.setRenderTarget(old); r.setClearColor(c, a);
  }

  update(cars) {
    const s = -cars[0].drive.z, front = s - BACK + LONG - 1;
    if (this.front === null || Math.abs(front - this.front) > LONG / 2) { this.clear(front - LONG, front); this.front = front; this.last.clear(); }
    else if (front > this.front) { this.clear(this.front, front); this.front = front; }
    this.u.uTrackInfo.value.set(this.front - LONG + 1, LONG - 1, WIDE, 0);
    let n = 0;
    const quad = (a, b, w, v0, v1, dx, dz) => {
      const px = -dz * w, pz = dx * w;
      const P = [[a[0] - px, a[1] - pz, 0, v0], [a[0] + px, a[1] + pz, 1, v0], [b[0] + px, b[1] + pz, 1, v1], [b[0] - px, b[1] - pz, 0, v1]]
        .map(([x, z, u, v]) => [offset(x, z) / WIDE * 2, -z / LONG, u, v]);
      const base = Math.floor(Math.min(...P.map(p => p[1])));
      for (const shift of Math.max(...P.map(p => p[1])) - base > 1 ? [0, 1] : [0]) {
        if (n >= MAX) return;
        [0, 1, 2, 0, 2, 3].forEach((q, i) => {
          const k = n * 6 + i, p = P[q];
          this.pos.setXYZ(k, p[0], (p[1] - base - shift) * 2 - 1, 0); this.uv.setXY(k, p[2], p[3]); this.dir.setXY(k, dx, dz);
        });
        n++;
      }
    };
    cars.forEach(({ drive }, c) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], w) => {
      const id = c * 4 + w, cy = Math.cos(drive.yaw), sy = Math.sin(drive.yaw), lx = sx * TRACK, lz = sz * AXLE;
      const p = [drive.x + cy * lx + sy * lz, drive.z - sy * lx + cy * lz], q = this.last.get(id);
      const len = q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 9;
      if (q && len < 0.02) return;
      if (len < 4) {
        const dx = (p[0] - q[0]) / len, dz = (p[1] - q[1]) / len, v = this.run.get(id) || 0, e = 0.02;
        quad([q[0] - dx * e, q[1] - dz * e], p, 0.19, (v - e) / 0.6, (v + len) / 0.6, dx, dz);
        this.run.set(id, (v + len) % 600);
      }
      this.last.set(id, p);
    }));
    if (!n) return;
    for (const a of [this.pos, this.uv, this.dir]) a.needsUpdate = true;
    this.geo.setDrawRange(0, n * 6);
    const old = this.r.getRenderTarget(), auto = this.r.autoClear;
    this.r.autoClear = false; this.r.setRenderTarget(this.rt); this.r.render(this.scene, this.cam); this.r.setRenderTarget(old); this.r.autoClear = auto;
  }
}
