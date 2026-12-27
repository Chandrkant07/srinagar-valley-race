import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Roughness by material, looked up from the part colour. Second value marks lamps: 1 head, 2 tail.
const SURF = {
  '#c4301f': [0.28], '#1f5f9b': [0.28], '#2f7d4a': [0.28], '#e0a81c': [0.28], '#f4c531': [0.35], '#f8f6f0': [0.4], '#f1efe8': [0.3], '#2b3a48': [0.05], '#26323d': [0.08], '#8a929b': [0.35],
  '#1d2126': [0.95], '#2c3138': [0.95], '#fff6d8': [0.1, 1], '#e8241b': [0.2, 2], '#f59b22': [0.2],
  '#e6eef6': [0.9], '#f1f6fb': [0.9], '#7a4c2c': [0.8], '#8a5a35': [0.8], '#4f3322': [0.8], '#c08a4f': [0.75],
};
/** Collects coloured parts and merges them into one flat-shaded geometry. */
export class Parts {
  list = [];
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    g.computeVertexNormals();
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    const [r, lamp = 0] = SURF[color] || [0.88], sf = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { sf[i * 2] = r; sf[i * 2 + 1] = lamp; }
    g.setAttribute('surf', new THREE.BufferAttribute(sf, 2));
    this.list.push(g);
    return this;
  }
  box(w, h, d, color, ...at) { return this.add(new THREE.BoxGeometry(w, h, d), color, ...at); }
  cyl(r1, r2, h, n, color, ...at) { return this.add(new THREE.CylinderGeometry(r1, r2, h, n), color, ...at); }
  /** Side outline as [z, y] points, extruded across x by width w and centred. */
  side(points, w, color, x = 0, holes) {
    const shape = points instanceof THREE.Shape ? points : new THREE.Shape(points.map(p => new THREE.Vector2(-p[0], p[1])));
    if (holes) shape.holes = holes;
    const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false, curveSegments: 5 });
    g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
    return this.add(g, color, x);
  }
  build() { return mergeGeometries(this.list); }
}
