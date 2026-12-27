import * as THREE from 'three';

const SIZE = 180;
/** Top-down map of soft dark blobs under every tree, hut and pole near the car. Redrawn only when the car has moved on. */
export class Contact {
  constructor(renderer, uniforms) {
    this.r = renderer; this.u = uniforms; this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); this.cx = Infinity; this.cz = 0; this.version = -1;
    this.rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false });
    uniforms.uContact.value = this.rt.texture;
    const mat = box => new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { c: uniforms.uContactInfo, box: { value: box } },
      vertexShader: 'uniform vec4 c; varying vec2 q; void main(){ q=position.xz; vec4 w=instanceMatrix*vec4(position.x,0.,position.z,1.); gl_Position=vec4((w.xz-c.xy)*c.z*2.,0.,1.); }',
      fragmentShader: 'uniform vec3 box; varying vec2 q; void main(){ float d=length(max(abs(q)-box.xy,0.))/box.z; float a=1.-clamp(d,0.,1.); gl_FragColor=vec4(a*a*(1.6-.6*a)); }',
    });
    const quad = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    this.kinds = { trees: [quad(5.4, 5.4), mat(new THREE.Vector3(0.12, 0.12, 2.5))], huts: [quad(12, 11), mat(new THREE.Vector3(3.6, 2.9, 2.2))], poles: [quad(1, 1), mat(new THREE.Vector3(0, 0, 0.45))] };
  }
  update(world, pos) {
    if (this.version === world.version && Math.hypot(pos.x - this.cx, pos.z - this.cz) < 22) return;
    this.version = world.version; this.cx = pos.x; this.cz = pos.z;
    this.u.uContactInfo.value.set(this.cx, this.cz, 1 / SIZE, 0);
    this.scene.clear();
    for (const c of world.chunks) for (const src of [...c.trees, ...c.huts, c.poles]) {
      if (!src.count) continue;
      const [g, m] = this.kinds[src.name], b = src.userData.blob ??= new THREE.InstancedMesh(g, m, 0);
      b.instanceMatrix = src.instanceMatrix; b.count = src.count; b.frustumCulled = false; this.scene.add(b);
    }
    const old = this.r.getRenderTarget(), c = this.r.getClearColor(new THREE.Color()), a = this.r.getClearAlpha();
    this.r.setClearColor(0, 0); this.r.setRenderTarget(this.rt); this.r.clear(); this.r.render(this.scene, this.cam); this.r.setRenderTarget(old); this.r.setClearColor(c, a);
  }
}
