import { clamp, heightAt } from './path.js';

/** Chase camera. Only the angle and height lag, so the car keeps a steady size in frame. */
export class Chase {
  constructor(camera) { this.camera = camera; this.ready = false; this.around = 0; this.look = 0; }
  /** front: swing round to show the front of the car, after the finish */
  update(dt, drive, car, front = false) {
    const p = car.root.position, v = Math.hypot(drive.vx, drive.vz);
    // follow the direction of travel more than the nose, so slides show the side of the car
    const w = clamp((drive.speed - 2) / 6, 0, 1) * 0.65;
    const nose = drive.yaw, travel = v > 0.5 && drive.speed > 0 ? Math.atan2(-drive.vx, -drive.vz) : nose;
    const want = nose + w * Math.atan2(Math.sin(travel - nose), Math.cos(travel - nose));
    if (!this.ready) { this.yaw = want; this.y = p.y; this.around = 0; this.ready = true; }
    const d = want - this.yaw;
    this.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-3.6 * dt));
    this.y += (p.y - this.y) * (1 - Math.exp(-7 * dt));
    this.around += ((front ? 2.55 : 0) - this.around) * (1 - Math.exp(-1.5 * dt));
    this.look = this.yaw + this.around;
    const cam = this.camera, back = 6.6, sx = Math.sin(this.look), sz = Math.cos(this.look);
    cam.position.set(p.x + sx * back, this.y + 2.75, p.z + sz * back);
    cam.position.y = Math.max(cam.position.y, heightAt(cam.position.x, cam.position.z) + 0.7);
    cam.lookAt(p.x - sx * 6, this.y + 1.55, p.z - sz * 6);
    const base = 54 + 9 * clamp(v / 24, 0, 1);
    const fov = cam.aspect >= 1 ? base : Math.min(78, base * (1 + 0.35 * (1 - cam.aspect)));
    if (Math.abs(fov - cam.fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
