import * as THREE from 'three';
import { Car, ENTRIES } from './car.js';
import { Chase } from './chase.js';
import { Drive } from './drive.js';
import { Fx } from './fx.js';
import { Game } from './game/game.js';
import { Gate } from './game/gate.js';
import { Ui } from './game/ui.js';
import { Picture } from './picture.js';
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
const ctx = { scene, camera, renderer, light, materials, world, car, drive, cars, race, chase, gates: [new Gate(scene, 'START'), new Gate(scene, 'FINISH')], time: 0 };
world.update(car.root.position, Infinity);
chase.update(0, drive, car);
const fx = ctx.fx = new Fx(ctx);
const switches = new Switches(ctx, techniques);
let stale = false; // a new size wipes the picture, so it waits until just before the next one is drawn
const picture = ctx.picture = new Picture(() => { fx.lite(picture.now.lite); sharpness.follow(picture.plan); });
const sharpness = new Sharpness(renderer, picture.plan, () => { stale = true; }, () => picture.rest());
fx.lite(picture.now.lite);

const DRIVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']);
let frozen = false;
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const ui = new Ui(ctx);
const game = ctx.game = new Game(ctx, {
  changed: () => ui.changed(),
  jump() { frozen = false; chase.ready = false; world.update(car.root.position, Infinity); }, // the cars were put somewhere else
});
ui.bind(game);
addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.target.closest?.('input:not([type=checkbox])')) return; // typing a name or a code
  if (e.code === 'Escape' && !e.repeat) return ui.toggle();
  if (DRIVE_KEYS.has(e.code) && !ui.open) {
    if (!game.steering) return;
    if (e.code === 'Space' && e.target.closest?.('button,input')) return;
    drive.keys.add(e.code); e.preventDefault(); return;
  }
  if (e.repeat) return;
  if (e.code === 'KeyP' && !game.link) frozen = !frozen; // friends cannot wait
  if (e.code === 'KeyH') document.body.classList.toggle('clean');
  if (e.code === 'KeyR' && !ui.open) { if (game.racing) game.recover(); else { race.start(-drive.z); chase.ready = false; } }
});
addEventListener('keyup', e => drive.keys.delete(e.code));
addEventListener('blur', () => drive.keys.clear());
addEventListener('pagehide', () => game.link?.send('bye'));
addEventListener('pageshow', e => { if (e.persisted && game.link) location.reload(); }); // came back with the back button: the room has moved on

function resize() {
  stale = false; if (sharpness.fixed) sharpness.ratio = sharpness.fixed();
  const w = innerWidth, h = innerHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(sharpness.ratio); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', () => { stale = true; });

function tick(dt) {
  fx.before(dt);
  if (dt > 0) {
    ctx.time += dt; game.step(dt);
    chase.update(dt, drive, car, game.finished && !CALM);
    for (const c of cars.slice(1)) { // a car right at the camera would fill the whole picture
      const p = c.car.root.position, clear = Math.hypot(p.x - camera.position.x, p.z - camera.position.z) > 3.4;
      for (const m of c.car.meshes) m.visible = clear;
    }
  }
  world.update(car.root.position);
  fx.update(dt);
}
const draw = () => fx.render();

const $ = id => document.getElementById(id);
let last = 0, frames = 0, since = 0, told = 0, slow = 0;
function frame(now) {
  // An even beat: skip screen refreshes until a full frame is due, then move time by whole frames only.
  const FPS = picture.fps, due = (now - last) * FPS / 1000;
  if (due < 0.8) return;
  if (ui.screen === 'joining') { last = now; return; } // leave the whole machine to the connection
  const steps = Math.min(FPS * 2 / 15, Math.max(1, Math.round(due)));
  last = Math.abs(due - steps) < 0.3 ? last + steps * 1000 / FPS : now;
  if (stale) resize();
  tick(frozen || (ui.screen === 'pause' && !game.link) ? 0 : steps / FPS);
  ui.frame();
  sharpness.begin(); draw(); sharpness.end(now);
  frames++;
  if (now - told > 200) { told = now; ui.tick(); }
  if (now - since > 500) {
    const fps = Math.round(frames * 1000 / (now - since)); $('fps').textContent = `${fps} fps`;
    slow = FPS === 60 && fps < 45 ? slow + 1 : 0; if (slow >= 8) { slow = 0; picture.rest(); } // also covers browsers that hide GPU time
    frames = 0; since = now;
    $('speed').textContent = Math.round(Math.abs(drive.speed) * 3.6);
    if (!game.racing) $('place').textContent = `Position ${race.place} of ${cars.length}`;
    $('mode').textContent = frozen ? 'frozen' : drive.auto ? 'self-driving' : '';
  }
}

resize();
renderer.setAnimationLoop(frame);

// For checks and captures: jump the scene forward without waiting.
window.rally = {
  ctx, switches, sharpness, picture, game, ui,
  freeze: v => { frozen = v; },
  advance(seconds) { for (let t = 0; t < seconds; t += 1 / 60) tick(1 / 60); tick(0); world.update(car.root.position, Infinity); resize(); draw(); },
};
