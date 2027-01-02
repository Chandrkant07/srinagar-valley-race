import * as THREE from 'three';
import { Parts } from '../kit.js';
import { roadX, roadY, roadYaw } from '../path.js';

const WHITE = '#f1efe8', BLACK = '#1d2126', RED = '#c4301f', WIDE = 11.2, CELL = 0.56;
function sign(word) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192; const g = c.getContext('2d');
  g.fillStyle = RED; g.fillRect(0, 0, 1024, 192); g.fillStyle = '#fff'; g.font = '700 150px "Segoe UI",Roboto,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '24px'; g.fillText(word, 524, 102);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.35), new THREE.MeshBasicMaterial({ map })); m.position.set(0, 6.72, 0.02);
  const back = new THREE.Mesh(m.geometry, m.material); back.rotation.y = Math.PI; back.position.z = -0.04; m.add(back); return m; // reads right from both sides
}
/** A chequered banner across the road with a word above it, for the start and the finish. */
export class Gate {
  constructor(scene, word) {
    const k = new Parts(), n = WIDE / CELL;
    for (const e of [-1, 1]) k.box(0.28, 7, 0.28, RED, e * WIDE / 2, 2.6, 0).box(0.34, 0.5, 0.34, WHITE, e * WIDE / 2, 3.4, 0);
    k.box(WIDE, 0.12, 0.2, RED, 0, 4.72, 0).box(WIDE, 0.12, 0.2, RED, 0, 5.96, 0);
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) k.box(CELL, CELL, 0.1, (i + j) % 2 ? WHITE : BLACK, (i + 0.5) * CELL - WIDE / 2, 5.06 + j * CELL, 0);
    this.mesh = new THREE.Mesh(k.build()); this.mesh.name = 'gate'; this.mesh.layers.enable(1); this.mesh.visible = false; scene.add(this.mesh); this.mesh.add(sign(word));
  }
  put(s) { this.mesh.visible = s !== null; if (s !== null) { this.mesh.position.set(roadX(s), roadY(s), -s); this.mesh.rotation.y = roadYaw(s); } }
}
