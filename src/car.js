import * as THREE from 'three';
import { Parts } from './kit.js';

export const WHEEL_R = 0.42, AXLE = 1.22, TRACK = 0.8;
const WHITE = '#f1efe8', BLACK = '#1d2126', TRIM = '#2c3138', GLASS = '#2b3a48', STEEL = '#8a929b', LAMP = '#fff6d8', H = Math.PI / 2;

/** The four entries. The first one is yours. */
export const ENTRIES = [
  { name: 'Red', paint: '#c4301f', accent: '#f4c531', number: '47', load: 'cans' },
  { name: 'Green', paint: '#2f7d4a', accent: '#f1efe8', number: '12', load: 'wheel' },
  { name: 'Blue', paint: '#1f5f9b', accent: '#f4c531', number: '08', load: 'box' },
  { name: 'Yellow', paint: '#e0a81c', accent: '#1d2126', number: '23', load: 'cans' },
];

// Race numbers from seven bars, laid on any face of the car.
const BARS = { a: [0, 1, 1, 0], b: [0.5, 0.5, 0, 1], c: [0.5, -0.5, 0, 1], d: [0, -1, 1, 0], e: [-0.5, -0.5, 0, 1], f: [-0.5, 0.5, 0, 1], g: [0, 0, 1, 0] };
const DIGITS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
function number(k, text, face, x, y, z, h, color) {
  const w = h * 0.5, t = h * 0.17, hy = h / 2 - t / 2;
  [...text].forEach((ch, i) => {
    const ox = (i - (text.length - 1) / 2) * w * 1.75;
    for (const b of DIGITS[ch]) {
      const [bx, by, flat] = BARS[b], u = ox + bx * w, v = by * hy, bw = flat ? w + t : t, bh = flat ? t : hy + t;
      if (face === 'back') k.box(bw, bh, 0.02, color, x + u, y + v, z);
      else if (face === 'roof') k.box(bw, 0.02, bh, color, x + u, y, z - v);
      else { const s = face === 'left' ? 1 : -1; k.box(0.02, bh, bw, color, x, y + v, z + u * s); }
    }
  });
}

function bodyGeometry({ paint: P, accent: A, number: N, load }) { // forward is -z
  const k = new Parts(), s = new THREE.Shape(), R = 0.56, y0 = 0.52;
  // ---- tub, with real wheel arches
  s.moveTo(-1.92, y0 + 0.06); s.lineTo(-AXLE - R, y0); s.absarc(-AXLE, y0, R, Math.PI, 0, true);
  s.lineTo(AXLE - R, y0); s.absarc(AXLE, y0, R, Math.PI, 0, true);
  s.lineTo(1.9, y0 + 0.06); s.lineTo(1.95, 0.7); s.lineTo(1.95, 1.06); s.lineTo(1.9, 1.11); s.lineTo(0.74, 1.2); s.lineTo(-1.92, 1.2); s.closePath();
  k.side(s, 1.62, P);
  // ---- chassis and running gear, seen under the bumpers
  for (const x of [-0.42, 0.42]) k.box(0.1, 0.13, 3.7, BLACK, x, 0.5, 0);
  k.box(1.1, 0.4, 2.0, BLACK, 0, 0.72, 0).box(0.5, 0.05, 1.1, STEEL, 0, 0.42, -0.2);
  for (const z of [-AXLE, AXLE]) {
    k.cyl(0.055, 0.055, 1.5, 6, TRIM, 0, WHEEL_R, z, 0, 0, H).cyl(0.16, 0.16, 0.2, 8, TRIM, 0.12, WHEEL_R, z, 0, 0, H);
    for (const x of [-0.56, 0.56]) k.box(0.07, 0.04, 1.0, STEEL, x, 0.49, z).cyl(0.04, 0.04, 0.42, 6, A, x * 1.08, 0.68, z + 0.17, 0.3).cyl(0.06, 0.06, 0.16, 6, BLACK, x * 1.08, 0.83, z + 0.22, 0.3);
  }
  k.cyl(0.035, 0.035, 2.1, 6, STEEL, 0.12, 0.47, 0.1, H);
  k.cyl(0.1, 0.1, 0.6, 8, STEEL, -0.45, 0.47, 1.45, H).cyl(0.045, 0.045, 0.4, 8, STEEL, -0.52, 0.45, 1.98, H);
  // ---- cabin
  k.side([[1.9, 1.2], [-0.74, 1.2], [-0.44, 1.86], [1.84, 1.86]], 1.5, P);
  k.box(1.6, 0.07, 2.4, WHITE, 0, 1.885, 0.7).box(1.46, 0.06, 2.26, WHITE, 0, 1.945, 0.7);
  for (const x of [-0.5, -0.17, 0.17, 0.5]) k.box(0.05, 0.03, 1.0, WHITE, x, 1.985, 1.3);
  for (const x of [-0.79, 0.79]) k.box(0.03, 0.04, 2.36, BLACK, x, 1.84, 0.7);
  // windscreen, frame and wipers
  k.box(1.42, 0.68, 0.03, BLACK, 0, 1.53, -0.585, 0.427).box(1.28, 0.55, 0.05, GLASS, 0, 1.53, -0.59, 0.427);
  for (const x of [-0.36, 0.22]) k.box(0.5, 0.02, 0.02, BLACK, x, 1.35, -0.72, 0.427, 0, 0.22);
  // tailgate: split door, seals, hinges, wiper, reflector strip
  k.box(1.2, 0.5, 0.03, BLACK, 0, 1.59, 1.868, -0.09).box(1.08, 0.39, 0.04, GLASS, 0, 1.6, 1.878, -0.09);
  for (let i = 0; i < 5; i++) k.box(1.02, 0.006, 0.01, TRIM, 0, 1.46 + i * 0.07, 1.915 - i * 0.0063, -0.09);
  k.box(0.42, 0.02, 0.02, BLACK, -0.2, 1.5, 1.925, 0, 0, 0.5).cyl(0.03, 0.03, 0.04, 6, BLACK, -0.38, 1.4, 1.925, H);
  for (const x of [-0.6, 0.6]) k.box(0.018, 0.74, 0.02, BLACK, x, 1.0, 1.95);
  k.box(1.2, 0.018, 0.02, BLACK, 0, 1.36, 1.92).box(1.2, 0.018, 0.02, BLACK, 0, 0.64, 1.95);
  for (const y of [0.76, 1.22]) k.box(0.2, 0.06, 0.04, BLACK, 0.56, y, 1.95).cyl(0.025, 0.025, 0.1, 6, STEEL, 0.655, y, 1.965);
  k.box(0.1, 0.05, 0.05, STEEL, -0.52, 1.1, 1.96);
  // lamp clusters: tail, indicator, reverse, each in a housing with a guard
  for (const x of [-0.7, 0.7]) {
    k.box(0.19, 0.42, 0.05, BLACK, x, 0.93, 1.95).box(0.14, 0.17, 0.07, '#e8241b', x, 0.93, 1.955).box(0.14, 0.09, 0.07, '#f59b22', x, 1.075, 1.955).box(0.14, 0.07, 0.07, WHITE, x, 0.79, 1.955);
    for (const dx of [-0.045, 0.045]) k.box(0.012, 0.42, 0.012, BLACK, x + dx, 0.93, 2.0);
    k.box(0.1, 0.045, 0.03, '#e8241b', x * 0.95, 0.655, 2.115);
  }
  // spare wheel with a numbered cover on its carrier
  const sx = 0.14, sy = 1.12;
  k.box(0.5, 0.08, 0.08, BLACK, sx + 0.2, sy, 1.96);
  k.cyl(0.4, 0.4, 0.2, 20, BLACK, sx, sy, 2.08, H);
  for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; k.box(0.07, 0.04, 0.21, TRIM, sx + Math.cos(a) * 0.4, sy + Math.sin(a) * 0.4, 2.08, 0, 0, a + H); }
  k.cyl(0.33, 0.33, 0.03, 20, A, sx, sy, 2.185, H).cyl(0.29, 0.29, 0.03, 20, A === WHITE ? '#f8f6f0' : WHITE, sx, sy, 2.195, H);
  number(k, N, 'back', sx, sy, 2.215, 0.25, BLACK);
  // plate, ladder, jack, fuel can
  k.box(0.4, 0.13, 0.03, '#f4c531', -0.33, 0.745, 1.965).box(0.42, 0.15, 0.02, BLACK, -0.33, 0.745, 1.955);
  for (let i = 0; i < 6; i++) k.box(i === 2 ? 0.012 : 0.03, 0.07, 0.01, BLACK, -0.48 + i * 0.06, 0.745, 1.985);
  for (const x of [-0.52, -0.3]) k.box(0.028, 1.02, 0.028, STEEL, x, 1.44, 2.0, -0.05);
  for (let i = 0; i < 5; i++) k.box(0.22, 0.026, 0.026, STEEL, -0.41, 1.03 + i * 0.2, 2.02 - i * 0.01);
  // ---- doors: gaps, handles, hinges, glass, numbers, stripes
  for (const e of [-1, 1]) {
    const x = e * 0.755, o = e * 0.814, face = e < 0 ? 'left' : 'right';
    k.side([[0.42, 1.3], [-0.5, 1.3], [-0.28, 1.76], [0.42, 1.76]], 0.03, GLASS, x);
    k.box(0.03, 0.46, 1.08, GLASS, x, 1.53, 1.1);
    for (const z of [0.42, 0.52, 1.66]) k.box(0.045, 0.52, 0.035, BLACK, x, 1.53, z);
    k.box(0.045, 0.035, 2.2, BLACK, x, 1.285, 0.6).box(0.045, 0.035, 2.0, BLACK, x, 1.78, 0.75).box(0.04, 0.46, 0.02, BLACK, x, 1.53, 1.12);
    k.box(0.02, 0.64, 0.018, BLACK, o, 0.88, 0.47).box(0.02, 0.6, 0.018, BLACK, o, 0.9, -0.6).box(0.02, 0.018, 1.07, BLACK, o, 0.6, -0.065);
    k.box(0.05, 0.045, 0.17, BLACK, o, 1.13, 0.34);
    for (const y of [0.74, 1.08]) k.box(0.045, 0.07, 0.11, TRIM, o, y, -0.6);
    k.box(0.022, 0.4, 0.5, WHITE, o, 0.88, -0.05); number(k, N, face, o + e * 0.012, 0.88, -0.05, 0.28, BLACK);
    k.box(0.02, 0.07, 1.2, A, o, 1.0, 1.35, 0, 0, 0).box(0.02, 0.035, 1.2, WHITE, o, 1.08, 1.35).box(0.02, 0.07, 0.95, A, o, 1.0, -1.1);
    k.cyl(0.07, 0.07, 0.03, 8, BLACK, o, 0.92, 1.72, 0, 0, H);
    // flares with bolts, rock slider, mud flap, mirror
    for (const z of [-AXLE, AXLE]) for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * Math.PI, c = Math.cos(a) * (R + 0.03), q = Math.sin(a) * (R + 0.03);
      k.box(0.22, 0.07, 0.245, BLACK, e * 0.88, y0 + q, z + c, H - a).box(0.02, 0.03, 0.03, STEEL, e * 0.995, y0 + q, z + c);
    }
    k.cyl(0.05, 0.05, 1.35, 6, BLACK, e * 0.9, 0.44, 0, H);
    for (const z of [-0.5, 0, 0.5]) k.box(0.3, 0.05, 0.05, BLACK, e * 0.75, 0.46, z);
    k.box(0.28, 0.24, 0.025, A, e * 0.82, 0.46, AXLE + 0.58).box(0.28, 0.05, 0.03, BLACK, e * 0.82, 0.57, AXLE + 0.585);
    k.box(0.16, 0.03, 0.03, BLACK, e * 0.86, 1.33, -0.5).box(0.07, 0.2, 0.15, BLACK, e * 0.96, 1.38, -0.5).box(0.055, 0.15, 0.02, STEEL, e * 0.96, 1.38, -0.42);
  }
  // ---- bumpers: steel bar, corner steps, tow hooks, strap, winch, bull bar
  k.box(1.76, 0.17, 0.16, BLACK, 0, 0.6, 2.02).box(1.5, 0.03, 0.18, STEEL, 0, 0.695, 2.02);
  for (const x of [-0.8, 0.8]) k.box(0.2, 0.17, 0.3, BLACK, x, 0.6, 1.92);
  for (const x of [-0.42, 0.42]) k.box(0.05, 0.1, 0.1, '#e8241b' === P ? A : '#c4301f', x, 0.53, 2.13).cyl(0.035, 0.035, 0.12, 6, STEEL, x, 0.52, 2.16, 0, 0, H);
  k.box(0.14, 0.1, 0.12, TRIM, 0, 0.5, 2.06);
  k.box(1.76, 0.2, 0.24, BLACK, 0, 0.62, -2.04).cyl(0.07, 0.07, 0.34, 8, STEEL, 0, 0.75, -2.1, 0, 0, H).box(0.46, 0.05, 0.2, TRIM, 0, 0.72, -2.1);
  for (const x of [-0.4, 0.4]) k.cyl(0.03, 0.03, 0.5, 6, BLACK, x, 0.95, -2.13);
  k.cyl(0.03, 0.03, 0.83, 6, BLACK, 0, 1.2, -2.13, 0, 0, H);
  // ---- face: seven slots, lamps with rings, bonnet stripes and catches
  k.box(1.2, 0.36, 0.05, BLACK, 0, 0.92, -1.96);
  for (let i = -3; i <= 4; i++) k.box(0.045, 0.32, 0.05, P, (i - 0.5) * 0.115, 0.92, -1.985);
  for (const x of [-0.6, 0.6]) {
    k.cyl(0.19, 0.19, 0.06, 14, STEEL, x, 0.93, -1.98, H).cyl(0.16, 0.16, 0.09, 14, LAMP, x, 0.93, -1.985, H).box(0.16, 0.07, 0.05, '#f59b22', x, 0.7, -1.97);
  }
  for (const x of [-0.16, 0.16]) k.box(0.16, 0.012, 1.2, A, x, 1.165, -1.35, 0.077);
  k.box(0.3, 0.05, 0.36, BLACK, 0.42, 1.19, -1.1, 0.077);
  for (const x of [-0.72, 0.72]) k.box(0.04, 0.1, 0.05, STEEL, x, 1.1, -1.6);
  // ---- roof: lamp bar, rack, load, aerials
  k.box(1.36, 0.05, 0.06, BLACK, 0, 2.0, -0.42);
  for (const x of [-0.51, -0.17, 0.17, 0.51]) k.cyl(0.14, 0.14, 0.12, 12, BLACK, x, 2.1, -0.46, H).cyl(0.12, 0.12, 0.03, 12, LAMP, x, 2.1, -0.53, H);
  for (const y of [2.06, 2.19]) { for (const x of [-0.72, 0.72]) k.cyl(0.02, 0.02, 1.75, 5, BLACK, x, y, 0.95, H); for (const z of [0.08, 1.82]) k.cyl(0.02, 0.02, 1.44, 5, BLACK, 0, y, z, 0, 0, H); }
  for (const z of [0.08, 0.66, 1.24, 1.82]) for (const x of [-0.72, 0.72]) k.box(0.03, 0.22, 0.03, BLACK, x, 2.09, z);
  for (let i = 0; i < 7; i++) k.box(1.42, 0.02, 0.07, TRIM, 0, 2.05, 0.18 + i * 0.255);
  const can = (x, z) => k.box(0.28, 0.36, 0.46, '#4d6244', x, 2.26, z).box(0.2, 0.03, 0.3, '#3f5238', x, 2.45, z).box(0.03, 0.05, 0.22, BLACK, x, 2.48, z).box(0.29, 0.02, 0.47, BLACK, x, 2.26, z);
  if (load === 'cans') { can(-0.42, 1.5); can(-0.1, 1.5); k.cyl(0.15, 0.15, 1.2, 10, '#c99a4a', 0, 2.22, 0.45, 0, 0, H); for (const x of [-0.35, 0.35]) k.cyl(0.158, 0.158, 0.05, 10, BLACK, x, 2.22, 0.45, 0, 0, H); }
  if (load === 'wheel') { k.cyl(0.4, 0.4, 0.24, 18, BLACK, 0, 2.2, 1.2).cyl(0.23, 0.23, 0.26, 10, STEEL, 0, 2.2, 1.2).box(1.3, 0.03, 0.05, A, 0, 2.34, 1.2); can(0.45, 0.45); }
  if (load === 'box') { k.box(1.05, 0.34, 0.8, TRIM, 0, 2.25, 1.35).box(1.1, 0.04, 0.85, BLACK, 0, 2.43, 1.35); for (const x of [-0.3, 0.3]) k.box(0.06, 0.4, 0.88, A, x, 2.25, 1.35); can(-0.4, 0.5); }
  for (const x of [0.79]) for (let i = 0; i < 2; i++) k.box(0.03, 0.2, 1.1, '#c96a2a', x + i * 0.035, 2.13, 1.0); // sand ladders
  k.cyl(0.008, 0.012, 1.0, 4, BLACK, -0.68, 2.4, -0.35, 0.18).box(0.01, 0.13, 0.22, A, -0.68, 2.82, -0.15);
  // ---- snorkel
  k.box(0.09, 0.95, 0.1, BLACK, 0.82, 1.55, -0.62, 0.3).box(0.13, 0.15, 0.2, BLACK, 0.82, 2.05, -0.47);
  for (let i = 0; i < 3; i++) k.box(0.1, 0.015, 0.02, STEEL, 0.82, 2.01 + i * 0.04, -0.575);
  return k.build();
}

function wheelGeometry() {
  const k = new Parts();
  k.cyl(WHEEL_R - 0.035, WHEEL_R - 0.035, 0.25, 20, BLACK, 0, 0, 0, 0, 0, H);
  const ring = (n, f) => { for (let i = 0; i < n; i++) f(i / n * Math.PI * 2); };
  for (const [x, o] of [[-0.09, 0], [0.09, 0.5]]) ring(18, a => { a += o / 18 * Math.PI * 2; k.box(0.12, 0.05, 0.085, TRIM, x, Math.cos(a) * (WHEEL_R - 0.025), Math.sin(a) * (WHEEL_R - 0.025), a); });
  for (const e of [-1, 1]) {
    k.cyl(0.27, 0.27, 0.02, 16, STEEL, e * 0.13, 0, 0, 0, 0, H).cyl(0.235, 0.235, 0.02, 16, WHITE, e * 0.135, 0, 0, 0, 0, H).cyl(0.075, 0.075, 0.05, 8, STEEL, e * 0.145, 0, 0, 0, 0, H);
    ring(8, a => k.box(0.012, 0.075, 0.055, BLACK, e * 0.146, Math.cos(a) * 0.165, Math.sin(a) * 0.165, a));
    ring(12, a => k.box(0.012, 0.02, 0.02, BLACK, e * 0.142, Math.cos(a) * 0.252, Math.sin(a) * 0.252, a));
    ring(5, a => k.box(0.02, 0.022, 0.022, BLACK, e * 0.15, Math.cos(a) * 0.1, Math.sin(a) * 0.1, a));
  }
  return k.build();
}
let wheel;
const bodies = new Map();
const bodyOf = e => { if (!bodies.has(e)) bodies.set(e, bodyGeometry(e)); return bodies.get(e); };

export class Car {
  constructor(scene, entry) {
    this.root = new THREE.Group(); this.root.name = 'car'; this.root.rotation.order = 'YXZ'; this.entry = entry;
    this.body = new THREE.Mesh(bodyOf(entry)); this.body.name = 'car body';
    this.root.add(this.body); wheel ??= wheelGeometry();
    this.wheels = [[-TRACK, -AXLE], [TRACK, -AXLE], [-TRACK, AXLE], [TRACK, AXLE]].map(([x, z]) => {
      const hub = new THREE.Group(), mesh = new THREE.Mesh(wheel);
      mesh.name = 'wheel'; hub.position.set(x, WHEEL_R, z); hub.add(mesh); this.root.add(hub);
      return { hub, mesh };
    });
    this.meshes = [this.body, ...this.wheels.map(w => w.mesh)];
    for (const m of this.meshes) { m.layers.enable(1); m.layers.enable(2); m.userData.prev = new THREE.Matrix4(); } // 1 casts sun shadow, 2 has its own motion
    scene.add(this.root);
  }
  /** Repaint as another entry. */
  wear(entry) { this.entry = entry; this.body.geometry = bodyOf(entry); }
}
