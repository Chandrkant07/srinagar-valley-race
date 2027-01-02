import { AXLE, WHEEL_R } from './car.js';
import { ROAD_HALF, clamp, curvature, noise, offset, roadCos, roadX, roadY, roadYaw } from './path.js';

const LIMIT = ROAD_HALF - 1.05, STEP = 1 / 120;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

export class Drive {
  /** With `follow` set (another Drive) this car drives itself and stays `gap` metres ahead of it. */
  constructor(car) { this.car = car; this.follow = null; this.gap = 0; this.lane = 0; this.keys = new Set(); this.left = 0; this.idle = Infinity; this.plain(); this.reset(0); }
  /**
   * manual: never drives itself. held: waits on the grid. skill {grip, top}: how hard it drives itself.
   * remote: driven on another computer; holds the last news from there.
   */
  plain() { this.manual = this.held = false; this.skill = this.remote = this.follow = null; this.keys.clear(); this.idle = Infinity; }

  reset(s, side = 0) {
    Object.assign(this, { x: roadX(s) + side / roadCos(s), z: -s, yaw: roadYaw(s), vx: 0, vz: 0, yawRate: 0, spin: 0, steer: 0, roll: 0, pitch: 0, speed: 0, slide: 0 });
    this.pose();
  }
  get auto() { return !this.manual && this.idle > 4; }

  /** Fixed steps, so the same time always gives the same picture. */
  update(dt) {
    if (this.remote) return this.track(dt);
    if (this.held) return this.pose();
    this.idle = this.keys.size ? 0 : this.idle + dt;
    this.left += dt;
    while (this.left >= STEP) { this.step(STEP); this.left -= STEP; }
    this.pose();
  }

  /** Where this car is, in road terms, for the other computers. */
  report() {
    const s = -this.z, a = roadYaw(s), fx = -Math.sin(a), fz = -Math.cos(a);
    return [s, offset(this.x, this.z), wrap(this.yaw - a), this.vx * fx + this.vz * fz, this.vx * -fz + this.vz * fx, this.speed, this.slide, this.steer];
  }
  /** Follow the last report: carry it on along the road for the time it took to arrive, then close the gap smoothly. */
  track(dt) {
    const { now, t, data: [s, d, turn, along, across, speed, slide, steer] } = this.remote, age = clamp((now() - t) / 1000, 0, 0.7);
    const aim = s + along * age * roadCos(s), side = clamp(d + across * Math.min(age, 0.25), -LIMIT, LIMIT);
    let at = -this.z + along * roadCos(-this.z) * dt, off = offset(this.x, this.z), k = ease(9, dt);
    if (Math.abs(aim - at) > 14) { at = aim; off = side; k = 1; }
    at += (aim - at) * k; off += (side - off) * k;
    const a = roadYaw(at), want = a + turn, fx = -Math.sin(a), fz = -Math.cos(a);
    this.x = roadX(at) + off / roadCos(at); this.z = -at;
    const spun = wrap(want - this.yaw) * k; this.yaw = wrap(this.yaw + spun);
    this.vx = fx * along - fz * across; this.vz = fz * along + fx * across;
    this.roll += (clamp(-spun / dt * speed * 0.011, -0.09, 0.09) - this.roll) * ease(6, dt);
    this.pitch += (clamp((speed - this.speed) / dt * 0.002, -0.06, 0.05) - this.pitch) * ease(6, dt);
    this.speed = speed; this.slide = slide; this.steer += (steer - this.steer) * k; this.spin -= speed / WHEEL_R * dt;
    this.pose();
  }

  step(dt) {
    const has = (...k) => k.some(c => this.keys.has(c));
    let fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    let vf = this.vx * fx + this.vz * fz, vl = this.vx * -fz + this.vz * fx; // right = (-fz, fx)
    let gas, turn, hand = false;
    if (this.auto) {
      const s = -this.z, look = 7 + Math.abs(vf) * 0.62, t = s + look * roadCos(s);
      const cut = clamp(curvature(t) * (130 - 60 * Math.abs(this.lane)) + this.lane, -2.1, 2.1);
      const dx = roadX(t) + cut / roadCos(t) - this.x, dz = -t - this.z;
      const alpha = wrap(Math.atan2(-dx, -dz) - this.yaw);
      turn = 2 * Math.max(vf, 3) * Math.sin(alpha) / Math.hypot(dx, dz);
      let worst = 0; for (let k = 0; k < 6; k++) worst = Math.max(worst, Math.abs(curvature(s + k * 8)));
      let pace = Math.min(this.skill?.top ?? 23, Math.sqrt((this.skill?.grip ?? 4.4) / Math.max(worst, 1e-4)));
      if (this.follow) {
        const behind = this.gap - (this.follow.z - this.z);
        // you self-drive: hold formation. You steer: race at their own speed, so you can win.
        pace = this.follow.auto ? clamp(this.follow.speed + behind * 0.6, 0, 30) : pace * 0.93 + clamp(behind * 0.08, -4, 1.2);
      }
      gas = clamp((pace - vf) * 0.5, -1, 1);
    } else {
      gas = (has('ArrowUp', 'KeyW') ? 1 : 0) - (has('ArrowDown', 'KeyS') ? 1 : 0);
      turn = ((has('ArrowLeft', 'KeyA') ? 1 : 0) - (has('ArrowRight', 'KeyD') ? 1 : 0)) * clamp(vf * 0.2, -1.05, 1.05) / (1 + Math.max(0, vf - 12) * 0.03);
      hand = has('Space');
    }
    const push = gas > 0 ? gas * 7.5 * (1 - clamp(vf / 30, 0, 1)) : gas * (vf > 0.3 ? 9 : vf > -5 ? 4 : 0);
    const drag = vf * 0.06 + Math.sign(vf) * Math.min(Math.abs(vf) / dt * 0.5, gas === 0 ? 1.2 : 0.3) + (hand ? vf * 0.8 : 0);
    const before = vf;
    vf += (push - drag) * dt;
    this.yawRate += (turn * (hand ? 1.5 : 1) - this.yawRate) * ease(7, dt);
    vl *= Math.exp(-(hand ? 0.8 : 2.1) * dt); // loose grip on packed snow
    this.vx = fx * vf - fz * vl; this.vz = fz * vf + fx * vl; // rebuilt before the nose turns: that is the slide
    this.yaw = wrap(this.yaw + this.yawRate * dt);
    this.x += this.vx * dt; this.z += this.vz * dt;
    // snow banks: hold the car in and scrub speed
    const d = offset(this.x, this.z);
    if (Math.abs(d) > LIMIT) {
      const s = -this.z, a = roadYaw(s), nx = Math.cos(a), nz = -Math.sin(a), side = Math.sign(d), out = (this.vx * nx + this.vz * nz) * side;
      this.x = roadX(s) + side * LIMIT / roadCos(s);
      if (out > 0) { this.vx -= nx * side * out * 1.15; this.vz -= nz * side * out * 1.15; const f = 1 - Math.min(0.25, out * 0.03); this.vx *= f; this.vz *= f; }
    }
    this.speed = vf; this.slide = vl;
    this.spin -= vf / WHEEL_R * dt;
    this.steer += (clamp(this.yawRate * 2 * AXLE / Math.max(Math.abs(vf), 4) + vl * 0.05, -0.5, 0.5) - this.steer) * ease(10, dt);
    this.roll += (clamp(-this.yawRate * vf * 0.011, -0.09, 0.09) - this.roll) * ease(6, dt);
    this.pitch += (clamp((vf - before) / dt * 0.006, -0.06, 0.05) - this.pitch) * ease(6, dt);
  }

  pose() {
    const { root, body, wheels } = this.car, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const front = roadY(-(this.z + fz * AXLE)), back = roadY(-(this.z - fz * AXLE));
    root.position.set(this.x, (front + back) / 2, this.z);
    root.rotation.set(Math.atan2(front - back, 2 * AXLE), this.yaw, 0);
    const rough = clamp(Math.abs(this.speed) / 15, 0, 1);
    let lift = 0;
    wheels.forEach(({ hub, mesh }, i) => {
      const bump = (noise(this.z * 0.9 + i * 31, this.x * 0.9) - 0.5) * 0.06 * rough;
      lift += bump / 4;
      hub.position.y = WHEEL_R + Math.max(0, bump); hub.rotation.y = i < 2 ? this.steer : 0; mesh.rotation.x = this.spin;
    });
    body.position.y = lift * 0.8; body.rotation.set(this.pitch, 0, this.roll);
  }
}
