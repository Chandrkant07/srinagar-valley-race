import * as THREE from 'three';
import { Parts } from './kit.js';
import { ROW, ROAD_HALF, cols, hash, heightAt, lakeRing, noise, rng, roadCos, roadX, roadYaw, rowHeight, shape, smooth, village } from './path.js';

const ROWS = 20, LEN = ROWS * ROW, BEHIND = 3, AHEAD = 17, SLOTS = BEHIND + AHEAD + 1;
const MAX_TREES = 110, MAX_HUTS = 12, MAX_POLES = 8;
const C = {
  snow: new THREE.Color('#eef4fa'), drift: new THREE.Color('#dbe7f3'), bank: new THREE.Color('#e4edf6'),
  road: new THREE.Color('#aebccb'), rut: new THREE.Color('#8b9bad'), rock: new THREE.Color('#5f6875'), scree: new THREE.Color('#7d8794'),
};

// ---------- props ----------
function starTier(points, r, y, rise, droop, twist) { // one flat whorl of deodar branches
  const p = [], ring = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + twist, k = i % 2 ? 0.55 : 1 - 0.16 * hash(i, y * 37 | 0);
    ring.push([Math.cos(a) * r * k, y - droop * k, Math.sin(a) * r * k]);
  }
  ring.forEach((v, i) => { const w = ring[(i + 1) % ring.length]; p.push(0, y + rise, 0, ...w, ...v, 0, y - droop * 0.35, 0, ...v, ...w); });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}
function deodar(tiers, height, radius, seed, points = 6) {
  const k = new Parts();
  k.cyl(0.05, 0.3, height * 0.95, points < 3 ? 3 : 5, '#4b382c', 0, height * 0.475, 0);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), y = height * (0.17 + 0.77 * t), r = radius * (1 - t * 0.86) * (0.88 + 0.24 * hash(i, seed));
    const tw = i * 1.1 + seed, rise = height * 0.075, droop = r * 0.2;
    k.add(starTier(points, r, y, rise, droop, tw), i % 2 ? '#24483f' : '#2c5549');
    k.add(starTier(points, r * 0.74, y + 0.16, rise, droop * 0.62, tw), '#e6eef6');
  }
  return k.build();
}

function hut(two) {
  const k = new Parts(), w = 7.2, d = 5.6, wall = two ? 4.8 : 2.8, wood = two ? '#7a4c2c' : '#8a5a35', dark = '#4f3322', trim = '#c08a4f';
  k.box(w + 0.5, 2.2, d + 0.5, '#6f7278', 0, -0.6, 0); // stone plinth, buried in the slope
  k.box(w, wall, d, wood, 0, 0.5 + wall / 2, 0);
  for (let y = 0.8; y < 0.5 + wall; y += 0.42) k.box(w + 0.1, 0.07, d + 0.1, dark, 0, y, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.3, wall, 0.3, dark, x * w / 2, 0.5 + wall / 2, z * d / 2);
  k.box(1.1, 2, 0.12, dark, -1.6, 1.5, d / 2 + 0.06).box(1.4, 0.16, 0.2, trim, -1.6, 2.58, d / 2 + 0.06);
  const window_ = (x, y, z, side) => {
    const a = side ? [0.14, 1.25] : [1.25, 0.14], b = side ? [0.2, 0.95] : [0.95, 0.2], c = side ? [0.24, 0.08] : [0.08, 0.24];
    k.box(a[0], 1.25, a[1], trim, x, y, z).box(b[0], 0.95, b[1], '#26323d', x, y, z).box(c[0], 0.95, c[1], trim, x, y, z);
  };
  window_(1.5, 1.9, d / 2 + 0.05); window_(w / 2 + 0.05, 1.9, 0, true); window_(-w / 2 - 0.05, 1.9, 0, true);
  const top = 0.5 + wall;
  if (two) {
    for (const x of [-2.2, 0, 2.2]) window_(x, 4.1, d / 2 + 0.05);
    window_(w / 2 + 0.05, 4.1, 0, true); window_(-w / 2 - 0.05, 4.1, 0, true);
    k.box(w + 0.2, 0.16, 1.3, dark, 0, 3.0, d / 2 + 0.65).box(w + 0.2, 0.1, 0.1, trim, 0, 3.85, d / 2 + 1.25);
    for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 10) k.box(0.08, 0.85, 0.08, trim, x, 3.45, d / 2 + 1.25);
    for (const x of [-w / 2, w / 2]) k.box(0.2, 5.2, 0.2, dark, x, 2.7, d / 2 + 1.25);
  }
  // steep gable, ridge along x
  const rise = 3.1, over = two ? 1.7 : 1.0, hz = d / 2 + over, y0 = top - 0.35;
  k.side([[-d / 2, top - 0.02], [d / 2, top - 0.02], [0, top + rise * 0.86]], w, wood);
  k.side([[-hz, y0], [hz, y0], [hz, y0 + 0.16], [0, top + rise + 0.16], [-hz, y0 + 0.16]].map(p => p), 0.18, dark, w / 2 + 0.02);
  k.side([[-hz, y0], [hz, y0], [hz, y0 + 0.16], [0, top + rise + 0.16], [-hz, y0 + 0.16]], 0.18, dark, -w / 2 - 0.02);
  const slab = (lo, hi, inset, color, len) => k.side(
    [[-hz + inset, y0 + lo], [0, top + rise + lo], [hz - inset, y0 + lo], [hz - inset, y0 + hi], [0, top + rise + hi], [-hz + inset, y0 + hi]], len, color);
  slab(0, 0.18, 0, '#54433a', w + 1.6);
  slab(0.18, 0.62, 0.12, '#f1f6fb', w + 1.45);
  k.box(0.7, 2, 0.7, '#6f7278', 2, top + rise * 0.75 + 0.6, -1.1).box(0.8, 0.22, 0.8, '#f1f6fb', 2, top + rise * 0.75 + 1.7, -1.1);
  return k.build();
}
const pole = () => new Parts().cyl(0.05, 0.05, 2.6, 5, '#b83222', 0, 1.3, 0).cyl(0.056, 0.056, 0.4, 5, '#f4c531', 0, 2.2, 0).cyl(0.056, 0.056, 0.4, 5, '#f4c531', 0, 1.4, 0).build();

// ---------- terrain chunk ----------
class Chunk {
  constructor(shared) {
    this.index = null;
    this.group = new THREE.Group();
    this.geo = new THREE.BufferGeometry();
    this.ground = new THREE.Mesh(this.geo, shared.materials.terrain);
    this.ground.name = 'terrain'; this.ground.layers.enable(1);
    const inst = (geo, max, name) => {
      const m = new THREE.InstancedMesh(geo, shared.materials.props, max);
      m.name = name; m.count = 0; m.layers.enable(1); this.group.add(m); return m;
    };
    this.trees = shared.trees.map(g => inst(g, MAX_TREES, 'trees'));
    this.huts = shared.huts.map(g => inst(g, MAX_HUTS, 'huts'));
    this.poles = inst(shared.pole, MAX_POLES, 'poles');
    this.group.add(this.ground);
  }

  build(index, close) {
    if (this.index !== index) this.buildProps(index * LEN, rng(index * 7919 + 17));
    this.index = index; this.close = close;
    this.buildGround(index * LEN, shape.noise && close ? 1 : ROW);
  }

  buildGround(start, step) {
    const COLS = cols(), nc = COLS.length, nr = LEN / step, size = nr * (nc - 1) * 18, X = [], Y = [], Z = [], N = [];
    if (this.geo.attributes.position?.array.length !== size) {
      this.geo.dispose(); this.geo = this.ground.geometry = new THREE.BufferGeometry();
      for (const n of ['position', 'color', 'normal']) this.geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(size), 3));
      this.geo.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(size / 3), 1));
    }
    for (let r = -1; r <= nr + 1; r++) { // one spare row at each end, for smooth normals across chunks
      const s = start + r * step, cx = roadX(s), k = roadCos(s);
      for (let c = 0; c < nc; c++) { X.push(cx + COLS[c] / k); Y.push(rowHeight(s, c)); Z.push(-s); }
    }
    if (shape.noise) for (let r = 1; r <= nr + 1; r++) for (let c = 0; c < nc; c++) {
      const i = r * nc + c, a = i - (c > 0), b = i + (c < nc - 1), d = i - nc, e = i + nc;
      const ax = X[b] - X[a], ay = Y[b] - Y[a], bx = X[e] - X[d], by = Y[e] - Y[d], bz = Z[e] - Z[d];
      const nx = ay * bz, ny = -ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz);
      N[i] = [nx / l, ny / l, nz / l];
    }
    const { position, color: colors, normal, aD } = this.geo.attributes, pos = position.array, col = colors.array, nor = normal.array, off = aD.array;
    const color = new THREE.Color();
    let i = 0;
    const tri = (a, b, c, mid) => {
      const ux = X[b] - X[a], uy = Y[b] - Y[a], uz = Z[b] - Z[a], vx = X[c] - X[a], vy = Y[c] - Y[a], vz = Z[c] - Z[a];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz), up = ny / l;
      const m = Math.abs(mid), gx = X[a], gz = Z[a], v = noise(gx / 9, gz / 9);
      if (m < ROAD_HALF) color.copy(m > 1.25 && m < 2.35 ? C.rut : C.road);
      else if (m < 9.5) color.copy(C.bank).lerp(C.snow, v);
      else if (up < 0.8 && v > 0.45) color.copy(C.rock).lerp(C.scree, v);
      else color.copy(C.drift).lerp(C.snow, v);
      for (const q of [a, b, c]) {
        pos[i] = X[q]; pos[i + 1] = Y[q]; pos[i + 2] = Z[q];
        col[i] = color.r; col[i + 1] = color.g; col[i + 2] = color.b;
        if (shape.noise) { nor[i] = N[q][0]; nor[i + 1] = N[q][1]; nor[i + 2] = N[q][2]; } else { nor[i] = nx / l; nor[i + 1] = up; nor[i + 2] = nz / l; }
        off[i / 3] = COLS[q % nc]; i += 3;
      }
    };
    for (let r = 1; r <= nr; r++) for (let c = 0; c < nc - 1; c++) {
      const a = r * nc + c, b = a + 1, d = a + nc, e = d + 1, mid = (COLS[c] + COLS[c + 1]) / 2;
      if ((r + 1 + c) % 2) { tri(a, b, e, mid); tri(a, e, d, mid); } else { tri(a, b, d, mid); tri(b, e, d, mid); }
    }
    this.geo.computeBoundingSphere();
    for (const n of [position, colors, normal, aD]) n.needsUpdate = true;
  }

  buildProps(start, rand) {
    const all = [...this.trees, ...this.huts, this.poles];
    for (const m of all) m.count = 0;
    const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const put = (mesh, s, d, sink, yaw, scale, tall = 1) => {
      if (mesh.count >= mesh.instanceMatrix.count) return;
      const x = roadX(s) + d / roadCos(s);
      P.set(x, heightAt(x, -s) - sink, -s); Q.setFromAxisAngle(UP, yaw); S.set(scale, scale * tall, scale);
      mesh.setMatrixAt(mesh.count++, M.compose(P, Q, S));
    };
    for (let k = 0; k < 170; k++) {
      const s = start + rand() * LEN, side = rand() < 0.5 ? -1 : 1, v = village(s);
      const d = side * (12.5 + 300 * rand() ** 2.1), yaw = rand() * 6.28, size = 0.65 + 0.7 * rand(), tall = 0.9 + 0.35 * rand(), pick = rand();
      if (v > 0.05 && Math.abs(d) < 48) continue;
      if (noise(s / 45, d / 45 + 90) < 0.36) continue; // clearings
      if (shape.lake && d < 0 && lakeRing(s, d) < 1.2) continue;
      put(this.trees[pick < 0.5 ? 0 : 1], s, d, 0.4, yaw, size, tall);
    }
    for (let k = 0; k < 3; k++) for (const side of [-1, 1]) for (const row of [0, 1]) {
      const s = start + 10 + k * 20 + (rand() - 0.5) * 5, d = side * (18 + row * 17 + rand() * 3), keep = rand(), turn = (rand() - 0.5) * 0.35, pick = rand();
      if (village(s) < 0.6 || keep > (row ? 0.55 : 0.85)) continue;
      // the front (+z of the model) faces the road
      put(this.huts[pick < 0.5 ? 0 : 1], s, d, 0.1, roadYaw(s) - side * Math.PI / 2 + turn, 0.95 + 0.15 * rand());
    }
    for (let k = 0; k < 3; k++) for (const side of [-1, 1]) put(this.poles, start + 10 + k * 20, side * 5.7, 0.7, 0, 1);
    for (const m of all) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
  }
}

// ---------- far peaks ----------
function peaksGeometry() {
  const A = 150, radii = [620, ...Array.from({ length: 24 }, (_, i) => 800 + i * 68), 2550, 3200];
  const ridge = (x, z) => 1 - Math.abs(noise(x, z) * 2 - 1);
  const at = (a, r) => {
    const jitter = 1 + 0.03 * (hash(a % A, r) - 0.5), th = ((a % A) / A) * Math.PI * 2, x = Math.cos(th) * r * jitter, z = Math.sin(th) * r * jitter;
    // a pass in the range where the evening sun sits
    const pass = 1 - 0.72 * Math.exp(-(((th - Math.PI * 1.366) / 0.3) ** 2));
    const env = pass * smooth(800, 2050, r) * (1 - 0.75 * smooth(2150, 3200, r));
    const big = ridge(x / 760 + 40, z / 760 + 13), mid = ridge(x / 330 + 7, z / 330 + 71), small = noise(x / 120 + 5, z / 120 + 9);
    return [x, -130 + env * (150 + 560 * big ** 1.5 + 210 * mid * (0.3 + big) + 90 * small), z];
  };
  const pos = [], col = [], c = new THREE.Color(), rock = new THREE.Color('#66788f'), snow = new THREE.Color('#f0f6fc');
  const n = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  const tri = (p, q, r) => {
    u.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); v.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]); n.crossVectors(u, v).normalize();
    c.copy(n.y < 0.62 + 0.16 * (hash(p[0], p[2]) - 0.5) ? rock : snow);
    pos.push(...p, ...q, ...r); for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
  };
  for (let a = 0; a < A; a++) for (let k = 0; k < radii.length - 1; k++) {
    const p = at(a, radii[k]), q = at((a + 1) % A, radii[k]), r = at(a, radii[k + 1]), s = at((a + 1) % A, radii[k + 1]);
    tri(p, q, r); tri(q, s, r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export class World {
  constructor(scene, materials) {
    const shared = { materials, trees: [deodar(8, 15, 3.7, 3), deodar(6, 11, 3.2, 8)], farTrees: [deodar(5, 15, 3.7, 3, 3), deodar(4, 11, 3.2, 8, 3)], tinyTrees: [deodar(4, 15, 4.1, 3, 2), deodar(3, 11, 3.6, 8, 2)], huts: [hut(false), hut(true)], pole: pole() };
    this.shared = shared; this.version = 0;
    this.chunks = Array.from({ length: SLOTS }, () => new Chunk(shared));
    for (const c of this.chunks) scene.add(c.group);
    this.peaks = new THREE.Mesh(peaksGeometry(), materials.peaks);
    this.peaks.name = 'peaks'; this.peaks.renderOrder = 9.5;
    scene.add(this.peaks);
  }
  /** Keeps chunks around the car; builds at most `budget` per frame, nearest first. */
  update(pos, budget = 1) {
    const now = Math.floor(-pos.z / LEN), todo = [];
    for (let i = now - BEHIND; i <= now + AHEAD; i++) {
      const c = this.chunks[((i % SLOTS) + SLOTS) % SLOTS], close = i >= now - 1 && i <= now + 3;
      if (c.index !== i || c.close !== close) todo.push([Math.abs(i - now), c, i, close]);
    }
    for (const [, c, i, close] of todo.sort((a, b) => a[0] - b[0]).slice(0, budget)) { c.build(i, close); this.version++; }
    for (const c of this.chunks) { const k = Math.abs(c.index - now); c.near = k <= (this.light ? 0 : 1) ? 'trees' : k <= (this.light ? 2 : 4) ? 'farTrees' : 'tinyTrees';
      const order = c.index < now ? 9 : 0.1 + k * 0.1; // draw front to back, so hidden pixels are skipped
      for (const m of c.trees) m.renderOrder = order; for (const m of [...c.huts, c.poles]) m.renderOrder = order; c.ground.renderOrder = order + 0.05;
      if (k <= 3) c.ground.layers.enable(1); else c.ground.layers.disable(1); }
    this.detail(true);
    this.peaks.position.set(pos.x, 0, pos.z);
  }
  /** Trees get simpler with distance; the mirror uses the simplest everywhere. */
  detail(full) { for (const c of this.chunks) c.trees.forEach((m, i) => { m.geometry = this.shared[full ? c.near : 'tinyTrees'][i]; }); }
  /** Call after a technique changes the shape of the ground. */
  reshape(pos) { for (const c of this.chunks) c.index = null; this.update(pos, Infinity); }
}
