import * as THREE from 'three';
import { Contact } from './contact.js';
import { Lake } from './lake.js';
import { grainNormals, noiseTexture } from './noise.js';
import { Spray } from './particles.js';
import { shape } from './path.js';
import { Post } from './post.js';
import { Sky } from './sky.js';
import { SunMap } from './sun.js';
import { surfaceMaterial } from './surface.js';
import { Tracks } from './tracks.js';

const KINDS = ['terrain', 'props', 'peaks', 'car', 'wheel'];
/** Turns the set of active techniques into materials, lights, ground shape and render passes. */
export class Fx {
  constructor(ctx) {
    this.ctx = ctx; this.on = {}; this.dirty = false;
    const v = x => ({ value: x }), V = (...a) => new THREE.Vector3(...a);
    const el = 14.5 * Math.PI / 180, az = 24 * Math.PI / 180; // low, ahead, a little to the left
    this.sunDir = V(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    this.u = {
      uNoise: v(noiseTexture()), uGrain: v(grainNormals()), uTrack: v(null), uTrackInfo: v(new THREE.Vector4()), uContact: v(null), uContactInfo: v(new THREE.Vector4()),
      uCars: v(ctx.cars.map(() => new THREE.Vector4())), uSunMap: v(null), uSunM: v(new THREE.Matrix4()), uSunInfo: v(new THREE.Vector4()), uSunDir: v(this.sunDir), uSunCol: v(V()), uAmb: v(V()),
      uLamp: v(ctx.cars.map(() => V())), uLampDir: v(ctx.cars.map(() => V())), uLampSide: v(ctx.cars.map(() => V())), uLit: v(0),
    };
    const { renderer: r, scene } = ctx;
    this.sun = new THREE.DirectionalLight(); this.sun.visible = false; this.sun.position.copy(this.sunDir).multiplyScalar(100); scene.add(this.sun);
    this.tracks = new Tracks(r, this.u); this.contact = new Contact(r, this.u); this.sunMap = new SunMap(r, this.u, this.sunDir);
    this.sky = new Sky(r, scene, this.u); this.lake = new Lake(r, scene, this.u); this.spray = new Spray(scene, this.u); this.post = new Post(r, this.u);
    this.apply();
  }
  set(id, on) { this.on[id] = on; this.dirty = true; }

  apply() {
    this.dirty = false;
    const { ctx, on, u } = this, { world, cars, scene, renderer, light } = ctx;
    for (const k of KINDS) {
      const old = ctx.materials[k], m = surfaceMaterial(k, on, u, this.light); ctx.materials[k] = m; old?.dispose();
    }
    for (const c of world.chunks) { c.ground.material = ctx.materials.terrain; for (const m of [...c.trees, ...c.huts, c.poles]) m.material = ctx.materials.props; }
    world.peaks.material = ctx.materials.peaks;
    for (const g of ctx.gates) g.mesh.material = ctx.materials.props;
    for (const { car } of cars) car.meshes.forEach((m, i) => { m.material = ctx.materials[i ? 'wheel' : 'car']; });

    if (shape.noise !== !!on.noise || shape.lake !== !!on.lake) { shape.noise = !!on.noise; shape.lake = !!on.lake; world.reshape(cars[0].car.root.position); }

    // One light for the plain scene. A low sun joins when a technique needs a direction; the evening sky replaces both.
    const sun = on.normal || on.roughness || on.shadows || on.sss || on.volumetric || on.lake;
    this.sun.visible = !!(sun || on.sky); light.visible = !on.sky;
    if (on.sky) { this.sun.color.setRGB(1, 0.56, 0.30); this.sun.intensity = 9; u.uAmb.value.set(0.36, 0.38, 0.56); }
    else if (sun) { this.sun.color.setRGB(1, 0.94, 0.84); const strong = on.shadows || on.sss; this.sun.intensity = strong ? 6.5 : 3.6; light.intensity = strong ? 1.75 : 2.3; u.uAmb.value.set(0.60, 0.63, 0.68).multiplyScalar(strong ? 0.78 : 1); }
    else { light.intensity = 3.15; u.uAmb.value.set(0.82, 0.84, 0.88); }
    const c = this.sun.color; u.uSunCol.value.set(c.r, c.g, c.b).multiplyScalar(this.sun.visible ? this.sun.intensity / Math.PI : 0);
    scene.environment = on.sky ? this.sky.evening : on.roughness ? this.sky.day : null;
    this.sky.dome.visible = !!on.sky;
    renderer.toneMapping = on.sky ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; renderer.toneMappingExposure = on.sky ? 0.82 : 1;
    this.needSun = !!(on.shadows || on.sss || on.volumetric); u.uLit.value = on.shadows || on.volumetric ? 1 : 0;
    this.lake.on = !!on.lake; this.lake.setShadows(!!on.shadows); this.spray.set(!!on.particles);
    this.usePost = !!(on.volumetric || on.motionblur || on.grade);
  }

  /** Cheaper haze, motion blur and tree shadows, for a steady 60 fps. */
  lite(on) { if (this.light === on) return; this.light = this.ctx.world.light = on; this.post.lite(on); this.dirty = true; }
  before(dt) { if (dt > 0) this.post.remember(this.ctx.camera, this.ctx.cars, dt); }
  update(dt) {
    if (this.dirty) this.apply();
    const { ctx, u } = this, { cars, camera } = ctx;
    cars.forEach(({ car, drive }, i) => {
      car.root.updateMatrixWorld(); const p = car.root.position; u.uCars.value[i].set(p.x, p.y, p.z, drive.yaw);
      u.uLamp.value[i].set(0, 0.93, -2.02).applyMatrix4(car.body.matrixWorld);
      u.uLampDir.value[i].set(0, -0.045, -1).transformDirection(car.body.matrixWorld);
      u.uLampSide.value[i].set(1, 0, 0).transformDirection(car.body.matrixWorld);
    });
    if (dt > 0) { this.tracks.update(cars); this.post.settle(camera); }
    this.spray.update(dt, cars, ctx.time, ctx.renderer.domElement.height); // always recorded, like the tracks, so the switch also works on a frozen frame
  }
  render() {
    const { ctx, on } = this, { renderer: r, scene, camera, cars, world } = ctx, lead = cars[0];
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    if (on.ao) this.contact.update(world, lead.car.root.position);
    if (this.needSun && this.light) world.detail(false);
    if (this.needSun) this.sunMap.render(scene, lead.car.root.position, ctx.chase.look);
    if (this.needSun && this.light) world.detail(true);
    if (on.lake) this.lake.render(camera, -lead.drive.z, world); else this.lake.mesh.visible = false;
    if (this.usePost) this.post.render(scene, camera, on, cars, lead.car.root.position.y);
    else { r.setRenderTarget(null); r.render(scene, camera); }
  }
}
