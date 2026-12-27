// The road and the ground, as pure functions. s = metres along the road = -z.
import { field } from './noise.js';

export const ROAD_HALF = 4.2;
/** Which techniques currently change the ground itself. */
export const shape = { noise: false, lake: false };
export const ROW = 3; // metres between terrain rows

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function hash(ix, iy) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y) { // value noise, 0..1
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), fx), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx), fy);
}
export function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const roadX = s => 40 * Math.sin(s / 95) + 22 * Math.sin(s / 41 + 1);
const roadDX = s => (40 / 95) * Math.cos(s / 95) + (22 / 41) * Math.cos(s / 41 + 1);
const roadDDX = s => -(40 / 9025) * Math.sin(s / 95) - (22 / 1681) * Math.sin(s / 41 + 1);
export const roadY = s => 9 * Math.sin(s / 170) + 4 * Math.sin(s / 63 + 2);
export const roadYaw = s => -Math.atan(roadDX(s));
export const roadCos = s => 1 / Math.hypot(1, roadDX(s));
export const curvature = s => roadDDX(s) * roadCos(s) ** 3; // + bends right
/** Signed distance from the centre line; + is the uphill side. */
export const offset = (x, z) => (x - roadX(-z)) * roadCos(-z);
/** 1 inside a village, 0 outside. One roughly every 420 m. */
export const village = s => smooth(0.5, 0.8, Math.cos((2 * Math.PI * (s - 130)) / 420));

/** The frozen lake nearest to s: centre, ice height. One per 420 m, on the valley side. */
export const LAKE = { a: 78, b: 48, d: -64 };
const levels = new Map();
export function lakeNear(s) {
  const k = Math.round((s - 300) / 420), sc = 300 + 420 * k;
  if (!levels.has(k)) { let y = Infinity; for (let i = -90; i <= 90; i += 10) y = Math.min(y, roadY(sc + i)); levels.set(k, y - 0.9); }
  return { sc, y: levels.get(k) };
}
/** 1 on the shore line, less inside. */
export const lakeRing = (s, d) => Math.hypot((s - lakeNear(s).sc) / LAKE.a, (d - LAKE.d) / LAKE.b);

/** Exact ground height at road distance s, sideways distance d. */
function ground(s, d) {
  const y = roadY(s), a = Math.abs(d);
  if (a <= ROAD_HALF) return y;
  const x = roadX(s) + d / roadCos(s);
  const e = Math.max(0, a - 9.5 - 38 * village(s));
  let g = d > 0
    ? 120 * (1 - Math.exp(-e * 0.0045))
    : -62 * (1 - Math.exp(-e * 0.007)) + 95 * smooth(230, 520, e);
  g += (noise(x / 75, s / 75) - 0.45) * 34 * smooth(5, 110, e) + (noise(x / 21, s / 21) - 0.5) * 6 * smooth(0, 25, e);
  g += 0.55 + 0.5 * noise(x / 6, s / 6);
  // ploughed snow bank
  let top = 1.25 + 1.0 * noise(s / 8, d > 0 ? 11 : 47), rough = 0;
  if (shape.noise) { // layered noise: big drifts, then lumps, then clods in the ploughed bank
    top += (field(s / 60, d > 0 ? 0.2 : 0.7) - 0.5) * 1.1;
    g += (field(x / 170, s / 170, 1) - 0.5) * 4 * smooth(10, 30, a) + (field(x / 47, s / 47) - 0.5) * 1.1 * smooth(8, 14, a);
    rough = (field(x / 19, s / 19, 1) - 0.5) * 1.25 * smooth(4.2, 5.2, a) * (1 - 0.75 * smooth(7.5, 13, a))
      + (field(x / 5.3, s / 5.3) - 0.5) * 0.5 * smooth(4.15, 4.7, a) * (1 - smooth(8, 12, a));
  }
  if (shape.lake && d < 0) { // low bank beside the lake, so the ice can be seen
    const open = 1 - smooth(0.75, 1.1, Math.abs(s - lakeNear(s).sc) / LAKE.a);
    top *= 1 - 0.85 * open; rough *= 1 - 0.7 * open;
  }
  const bank = a < 5.7 ? top * smooth(ROAD_HALF - 0.35, 5.5, a) : lerp(top, g, smooth(6.4, 10, a));
  let h = y + bank + rough;
  if (shape.lake && d < -5) {
    const q = lakeRing(s, d);
    if (q < 1.4) h = lerp(h, lerp(lakeNear(s).y - 0.7 + 1.3 * smooth(0.9, 1.14, q), h, smooth(1.14, 1.4, q)), smooth(5.2, 10, a));
  }
  return h;
}

const half = [4.2, 4.8, 5.7, 7, 9.5, 13, 18, 25, 34, 45, 58, 72, 88, 106, 126, 150, 178, 210, 246, 288, 336, 392, 454, 520];
const fine = [4.2, 4.5, 4.8, 5.1, 5.4, 5.75, 6.15, 6.6, 7.1, 7.8, 8.6, 9.5, 11, 13, 15.5, 18, 21.5, 25, 29, 34, ...half.slice(9)];
const mirror = h => [...h.slice().reverse().map(v => -v), -2.35, -1.25, 1.25, 2.35, ...h];
const COLS_BASE = mirror(half), COLS_FINE = mirror(fine);
export const cols = () => (shape.noise ? COLS_FINE : COLS_BASE);

export const rowHeight = (s, c) => ground(s, cols()[c]);
function onRow(s, d) {
  const COLS = cols(); let c = 0;
  while (c < COLS.length - 2 && COLS[c + 1] < d) c++;
  return lerp(rowHeight(s, c), rowHeight(s, c + 1), clamp((d - COLS[c]) / (COLS[c + 1] - COLS[c]), 0, 1));
}
/** Height of the terrain mesh itself, so trees, huts and camera agree with what is drawn. */
export function heightAt(x, z) {
  const s = -z, d = offset(x, z), s0 = Math.floor(s / ROW) * ROW;
  return lerp(onRow(s0, d), onRow(s0 + ROW, d), (s - s0) / ROW);
}
