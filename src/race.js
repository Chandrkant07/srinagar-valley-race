import { clamp, offset, roadCos, roadX, roadYaw, smooth } from './path.js';

const LANE = 1.6;
/** Keeps the pack together: one rival trades places with you, two fight ahead. Also stops cars driving through each other. */
export class Race {
  constructor(drives) {
    [this.you, ...this.rivals] = drives; this.time = 0;
    this.plan = [{ gap: 5, swing: 9.5, every: 28, at: 0.7, lane: LANE }, { gap: 23, swing: 3, every: 19, at: 0, lane: -LANE }, { gap: 27, swing: 5, every: 23, at: 2, lane: LANE }];
    this.start(0);
  }
  gapFor(i) { const p = this.plan[i]; return p.gap + p.swing * Math.sin(this.time / p.every * Math.PI * 2 + p.at); }
  start(s) { this.time = 0; this.you.lane = -LANE; this.you.reset(s, -LANE); this.rivals.forEach((r, i) => { r.lane = this.plan[i].lane; r.follow = this.you; r.gap = this.gapFor(i); r.reset(s + r.gap, r.lane); }); }
  get place() { return 1 + this.rivals.filter(r => r.z < this.you.z).length; }

  update(dt) {
    this.time += dt;
    const you = this.you, chaser = this.rivals[0], side = offset(you.x, you.z), near = 1 - smooth(9, 17, Math.abs(you.z - chaser.z));
    this.rivals.forEach((r, i) => { r.gap = this.gapFor(i); });
    // you move left to let the chaser through; when you steer yourself, it picks the free side
    you.lane += (-LANE * near - you.lane) * Math.min(1, dt * 1.6);
    if (!you.auto && Math.abs(side) > 0.5 && near < 0.6) this.plan[0].lane = side > 0 ? -LANE : LANE;
    if (you.auto && near < 0.2) this.plan[0].lane = LANE;
    chaser.lane += (this.plan[0].lane - chaser.lane) * Math.min(1, dt * 1.6);
    const all = [you, ...this.rivals];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) this.part(all[i], all[j]);
  }

  part(a, b) { part(a, b); }
}

/** Stops two cars driving through each other. A car driven on another computer is only moved there. */
export function part(a, b) { // two boxes, 4.3 m by 1.95 m, in road directions
  const dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dz) > 5) return;
  const yaw = roadYaw(-(a.z + b.z) / 2), fx = -Math.sin(yaw), fz = -Math.cos(yaw), along = dx * fx + dz * fz, across = -dx * fz + dz * fx;
  const la = 4.3 - Math.abs(along), lc = 1.95 - Math.abs(across); if (la <= 0 || lc <= 0) return;
  if (lc < la) { // side by side: lean apart
    const n = (across < 0 ? -1 : 1) * lc / 2;
    for (const [c, k] of [[a, -n], [b, n]]) {
      if (c.remote) continue;
      c.x += -fz * k; c.z += fx * k;
      const out = -c.vx * fz + c.vz * fx; if (out * k < 0) { c.vx += fz * out; c.vz -= fx * out; }
      const d = clamp(offset(c.x, c.z), -3.15, 3.15); c.x = roadX(-c.z) + d / roadCos(-c.z);
    }
  } else { // nose to tail: the one behind takes the speed of the one ahead
    const [rear, front] = along > 0 ? [a, b] : [b, a], vr = rear.vx * fx + rear.vz * fz, vf = front.vx * fx + front.vz * fz;
    if (rear.remote) return;
    rear.x -= fx * la * 0.5; rear.z -= fz * la * 0.5;
    if (vr > vf) { rear.vx -= fx * (vr - vf); rear.vz -= fz * (vr - vf); }
  }
  a.pose(); b.pose();
}
