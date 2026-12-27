import * as THREE from 'three';
import { Car, ENTRIES } from './car.js';
import { Chase } from './chase.js';
import { Drive } from './drive.js';
import { Fx } from './fx.js';
import { Race } from './race.js';
import { Sharpness } from './sharpness.js';
import { Switches } from './switches.js';
import techniques from './techniques/index.js';
import { World } from './world.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#86b2d8');
const camera = new THREE.PerspectiveCamera(56, 1, 0.3, 5000);
camera.layers.enable(3); // ice and particles: drawn here, but not in the mirror or the sun map

// The one light: a sky light tipped towards the sun side, so no face goes fully black.
const light = new THREE.HemisphereLight('#fffaf0', '#4d6687', 3.15);
light.position.set(-0.75, 0.6, 0.3);
scene.add(light);

const materials = {};
const world = new World(scene, materials);
const cars = ENTRIES.map(entry => { const car = new Car(scene, entry); return { car, drive: new Drive(car) }; });
const [{ car, drive }] = cars, race = new Race(cars.map(c => c.drive));
const chase = new Chase(camera);
const ctx = { scene, camera, renderer, light, materials, world, car, drive, cars, race, chase, time: 0 };
world.update(car.root.position, Infinity);
chase.update(0, drive, car);
const fx = ctx.fx = new Fx(ctx);
const switches = new Switches(ctx, techniques);
// 30 fps unless the address says ?fps=60
const FPS = parseInt(new URLSearchParams(location.search).get('fps')) === 60 ? 60 : 30;
const sharpness = new Sharpness(renderer, FPS === 60 ? 14 : 27, resize);

const DRIVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']);
let frozen = false;
addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (DRIVE_KEYS.has(e.code)) {
    if (e.code === 'Space' && e.target.closest?.('button,input')) return;
    drive.keys.add(e.code); e.preventDefault(); return;
  }
  if (e.repeat) return;
  if (e.code === 'KeyP') frozen = !frozen;
  if (e.code === 'KeyH') document.body.classList.toggle('clean');
  if (e.code === 'KeyR') { race.start(-drive.z); chase.ready = false; }
});
addEventListener('keyup', e => drive.keys.delete(e.code));
addEventListener('blur', () => drive.keys.clear());

function resize() {
  const w = innerWidth, h = innerHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(sharpness.ratio); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

function tick(dt) {
  fx.before(dt);
  if (dt > 0) {
    ctx.time += dt; race.update(dt); for (const c of cars) c.drive.update(dt);
    chase.update(dt, drive, car);
  }
  world.update(car.root.position);
  fx.update(dt);
}
const draw = () => fx.render();

const $ = id => document.getElementById(id);
let last = 0, frames = 0, since = 0;
function frame(now) {
  // An even beat: skip screen refreshes until a full frame is due, then move time by whole frames only.
  const due = (now - last) * FPS / 1000;
  if (due < 0.8) return;
  const steps = Math.min(4, Math.max(1, Math.round(due)));
  last = Math.abs(due - steps) < 0.3 ? last + steps * 1000 / FPS : now;
  tick(frozen ? 0 : steps / FPS);
  sharpness.begin(); draw(); sharpness.end(now);
  frames++;
  if (now - since > 500) {
    $('fps').textContent = `${Math.round(frames * 1000 / (now - since))} fps`; frames = 0; since = now;
    $('speed').textContent = Math.round(Math.abs(drive.speed) * 3.6);
    $('place').textContent = `Position ${race.place} of ${cars.length}`;
    $('mode').textContent = frozen ? 'frozen' : drive.auto ? 'self-driving' : 'you drive';
  }
}

resize();
renderer.setAnimationLoop(frame);

// For checks and captures: jump the scene forward without waiting.
window.rally = {
  ctx, switches, sharpness,
  freeze: v => { frozen = v; },
  advance(seconds) { for (let t = 0; t < seconds; t += 1 / 60) tick(1 / 60); tick(0); world.update(car.root.position, Infinity); resize(); draw(); },
};
