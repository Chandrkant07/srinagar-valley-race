import * as THREE from 'three';

// One tiling noise tile, baked once. The CPU reads it to shape the ground, the shaders read the very same tile
// for colour, snow patches, ice and clouds. R, G: layered noise. B: distance to the nearest crack. A: white noise.
const N = 512;
const hash = (x, y) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function layered(seed) {
  const out = new Float32Array(N * N);
  let amp = 0.5;
  for (let cells = 8; cells <= 256; cells *= 2, amp *= 0.52) {
    const step = N / cells;
    const at = (i, j) => hash((i % cells) + seed * 977 + cells, (j % cells) + seed * 131);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / step, v = y / step, i = Math.floor(u), j = Math.floor(v);
      let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const t = at(i, j) * (1 - a) + at(i + 1, j) * a, w = at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a;
      out[y * N + x] += (t * (1 - b) + w * b - 0.5) * amp;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, Math.max(0, 0.5 + out[i] * 1.35));
  return out;
}
function cracks() {
  const C = 7, out = new Float32Array(N * N), pt = (i, j) => { const a = (i + C) % C, b = (j + C) % C; return [i + 0.1 + 0.8 * hash(a + 71, b), j + 0.1 + 0.8 * hash(a, b + 53)]; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * C, v = y / N * C, i = Math.floor(u), j = Math.floor(v);
    let a = 9, b = 9, pa, pb;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
      const w = pt(i + p, j + q), d = Math.hypot(w[0] - u, w[1] - v);
      if (d < a) { b = a; pb = pa; a = d; pa = w; } else if (d < b) { b = d; pb = w; }
    }
    out[y * N + x] = Math.min(1, (b * b - a * a) / Math.max(1e-3, Math.hypot(pa[0] - pb[0], pa[1] - pb[1])));
  }
  return out;
}
const R = layered(1), G = layered(2);

/** Layered noise 0..1 at tile coordinates (one unit = one repeat). */
export function field(u, v, channel = 0) {
  const t = channel ? G : R, x = (u - Math.floor(u)) * N, y = (v - Math.floor(v)) * N, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const i0 = i % N, i1 = (i + 1) % N, j0 = (j % N) * N, j1 = ((j + 1) % N) * N;
  return (t[j0 + i0] * (1 - a) + t[j0 + i1] * a) * (1 - b) + (t[j1 + i0] * (1 - a) + t[j1 + i1] * a) * b;
}

function texture(data, w, h, mips = true) {
  const t = new THREE.DataTexture(data, w, h);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mips; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
export function noiseTexture() {
  const B = cracks(), d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { d[i * 4] = R[i] * 255; d[i * 4 + 1] = G[i] * 255; d[i * 4 + 2] = B[i] * 255; d[i * 4 + 3] = hash(i, 99) * 255; }
  return texture(d, N, N);
}
/** Turns a height function on a wrapping grid into a normal map (xy slope in RG, height in B). */
function normalMap(w, h, height, strength) {
  const H = new Float32Array(w * h), d = new Uint8Array(w * h * 4), at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = height((x + 0.5) / w, (y + 0.5) / h, x, y);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * strength, ny = (at(x, y - 1) - at(x, y + 1)) * strength, i = (y * w + x) * 4, l = Math.hypot(nx, ny, 1);
    d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = at(x, y) * 255; d[i + 3] = 255;
  }
  return [d, w, h];
}
export const grainNormals = () => texture(...normalMap(256, 256, (u, v, x, y) => 0.55 * hash(x, y) + 0.3 * hash(x >> 1, y >> 1) + 0.5 * field(u, v), 1.5));
/** Tyre print: u across the tyre, v along it (one repeat = 0.6 m). High = snow left standing, low = pressed by a lug. */
export const treadNormals = () => texture(...normalMap(64, 128, (u, v) => {
  const x = Math.abs(u * 2 - 1), side = u < 0.5 ? 0 : 0.5;
  if (x > 0.8) return 1 - Math.max(0, x - 0.88) * 8; // raised lip, falling away outside
  const f = n => n - Math.floor(n), shoulder = x > 0.46 && f(v * 5 + side) < 0.56, centre = x < 0.36 && f(v * 5 + x * 1.1 + side * 0.3) < 0.5;
  return shoulder || centre ? 0.05 : 0.5;
}, 1.6), false);
