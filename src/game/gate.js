import * as THREE from 'three';
import { Parts } from '../kit.js';
import { roadX, roadY, roadYaw } from '../path.js';

const WHITE = '#f1efe8', BLACK = '#1d2126', RED = '#c4301f', WIDE = 11.2, CELL = 0.56;
/** A chequered banner across the road, for the start and the finish. */
export class Gate {
  constructor(scene) {
    const k = new Parts(), n = WIDE / CELL;
    for (const e of [-1, 1]) k.box(0.28, 7, 0.28, RED, e * WIDE / 2, 2.6, 0).box(0.34, 0.5, 0.34, WHITE, e * WIDE / 2, 3.4, 0);
    k.box(WIDE, 0.12, 0.2, RED, 0, 4.72, 0).box(WIDE, 0.12, 0.2, RED, 0, 5.96, 0);
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) k.box(CELL, CELL, 0.1, (i + j) % 2 ? WHITE : BLACK, (i + 0.5) * CELL - WIDE / 2, 5.06 + j * CELL, 0);
    this.mesh = new THREE.Mesh(k.build()); this.mesh.name = 'gate'; this.mesh.layers.enable(1); this.mesh.visible = false; scene.add(this.mesh);
  }
  put(s) { this.mesh.visible = s !== null; if (s !== null) { this.mesh.position.set(roadX(s), roadY(s), -s); this.mesh.rotation.y = roadYaw(s); } }
}
