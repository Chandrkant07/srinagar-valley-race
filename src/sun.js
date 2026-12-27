import * as THREE from 'three';

const W = 150, H = 88, DEEP = 420;
/** Depth of the scene as seen from the sun. Feeds soft shadows, glowing banks, haze shafts and lit particles. */
export class SunMap {
  constructor(renderer, uniforms, dir) {
    this.r = renderer; this.u = uniforms; this.dir = dir;
    const depth = new THREE.DepthTexture(2048, 1200, THREE.FloatType);
    this.rt = new THREE.WebGLRenderTarget(2048, 1200, { depthTexture: depth, generateMipmaps: false });
    this.cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0, DEEP); this.cam.layers.set(1);
    this.mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2 });
    this.basis = new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)); this.inv = this.basis.clone().invert();
    uniforms.uSunMap.value = depth; uniforms.uSunInfo.value.set(1 / W, 1 / H, DEEP, 0);
  }
  render(scene, pos, yaw) {
    const c = new THREE.Vector3(pos.x - Math.sin(yaw) * 42, pos.y + 5, pos.z - Math.cos(yaw) * 42).applyMatrix4(this.inv);
    c.x = Math.round(c.x / (W / 2048)) * (W / 2048); c.y = Math.round(c.y / (H / 1200)) * (H / 1200); // whole texels, so edges do not crawl
    c.applyMatrix4(this.basis).addScaledVector(this.dir, DEEP * 0.55);
    this.cam.position.copy(c); this.cam.quaternion.setFromRotationMatrix(this.basis); this.cam.updateMatrixWorld();
    this.u.uSunM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.cam.projectionMatrix).multiply(this.cam.matrixWorldInverse);
    const old = this.r.getRenderTarget(), bg = scene.background, env = scene.environment;
    scene.overrideMaterial = this.mat; scene.background = null; scene.environment = null;
    this.r.setRenderTarget(this.rt); this.r.render(scene, this.cam);
    this.r.setRenderTarget(old); scene.overrideMaterial = null; scene.background = bg; scene.environment = env;
  }
}
