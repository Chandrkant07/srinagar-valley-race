import * as THREE from 'three';
import { ENTRIES } from '../car.js';
import { CODE_LENGTH, cleanCode, newCode } from '../net/link.js';
import { clearConfetti, confetti } from './confetti.js';
import { LENGTHS, LEVELS } from './game.js';
import { TrackMap } from './map.js';
import { PICTURES } from '../picture.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k !== null && k !== undefined)); return e; };
const button = (label, onclick, main) => el('button', { type: 'button', className: main === true ? 'main' : main || '', onclick }, label);
export const clock = ms => `${Math.floor(ms / 60000)}:${(ms % 60000 / 1000).toFixed(2).padStart(5, '0')}`;
const nth = n => `${n}${['st', 'nd', 'rd'][n - 1] || 'th'}`;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } } };

/** The menu, the room, the countdown, the standings and the touch buttons. */
export class Ui {
  constructor(ctx) {
    this.ctx = ctx; this.screen = 'menu'; this.set = { level: 'medium', length: 2000 }; this.tags = [0, 1, 2].map(() => $('tags').appendChild(el('span')));
    this.code = cleanCode(new URLSearchParams(location.search).get('room') || '');
    if (this.code.length === CODE_LENGTH) this.screen = 'friends';
    this.map = new TrackMap($('map')); $('menuBtn').onclick = () => this.toggle(); this.touch();
  }
  bind(game) { this.game = game; this.draw(); }
  get open() { return !$('card').hidden; }
  get name() { return store.get('race-name') || ''; }
  go(screen) { this.screen = screen; this.draw(); $('card').querySelector('button.main,input')?.focus({ preventScroll: true }); }
  toggle() { // during a race the menu only lies on top of it
    const g = this.game;
    if (g.racing) { if (this.screen === 'results') return; this.screen = this.screen === 'pause' ? 'race' : 'pause'; return this.draw(); }
    if (!g.room) this.go(this.screen === 'free' ? 'menu' : this.screen === 'menu' ? 'free' : 'menu');
  }
  /** Something changed in the game: show the screen that belongs to it. */
  changed() {
    const g = this.game; if (!g) return;
    if (g.problem) { this.note = g.problem; g.problem = ''; this.screen = 'friends'; }
    else if (g.link && !g.room) this.screen = 'joining';
    else if (g.room?.phase === 'lobby') this.screen = 'lobby';
    else if (g.racing) { if (this.round !== g.room.round || this.screen === 'lobby' || this.screen === 'joining') this.screen = 'race';
      if (this.round !== g.room.round) { this.round = g.room.round; this.cheer = 0; this.podium = null; clearConfetti($('confetti')); }
      if (g.finished && !this.cheer) this.celebrate(); }
    this.draw();
  }

  get place() { return this.game.standings().findIndex(x => x.me) + 1; }
  /** Over the line: a big place, confetti for the first three, then the podium. */
  celebrate() {
    const round = this.round; this.cheer = 1; if (this.screen === 'pause') this.screen = 'race'; confetti($('confetti'), this.place);
    setTimeout(() => { if (this.game.racing && this.round === round && this.cheer === 1) { this.cheer = 2; this.screen = 'results'; this.draw(); } }, 3600);
  }

  nameField() { return el('label', { className: 'field' }, 'Your name', el('input', { value: this.name, maxLength: 14, placeholder: 'Player', autocomplete: 'off', spellcheck: false, oninput: e => store.set('race-name', e.target.value) })); }
  choice(title, options, value, pick, locked) {
    return el('fieldset', { disabled: !!locked }, el('legend', {}, title), el('div', { className: 'row' }, ...options.map(([v, label]) => {
      const b = button(label, () => pick(v)); b.setAttribute('aria-pressed', String(v === value)); return b; })));
  }
  settings(from, pick, locked) {
    return [this.choice('Distance', Object.entries(LENGTHS).map(([k, v]) => [+k, v]), from.length, length => pick({ length }), locked),
      this.choice('Computer cars', Object.keys(LEVELS).map(k => [k, k[0].toUpperCase() + k.slice(1)]), from.level, level => pick({ level }), locked)];
  }
  picture() {
    const { picture } = this.ctx;
    return [this.choice('Picture', Object.entries(PICTURES).map(([id, p]) => [id, p.label]), picture.id, id => { picture.set(id); this.draw(); }), el('p', { className: 'small' }, picture.now.note)];
  }
  draw() {
    const g = this.game, card = $('card'), s = this.screen, had = document.activeElement, keep = card.contains(had) && had.tagName === 'INPUT';
    if (keep && this.drawn === s && s !== 'friends') return; // never pull a field away from someone typing
    this.drawn = s; document.body.dataset.screen = s;
    const views = {
      menu: () => [el('h1', {}, 'Srinagar Valley Race'), this.nameField(), el('div', { className: 'actions' }, button('Race the computer', () => this.go('solo'), true), button('Race with friends', () => this.go('friends'), 'alt'), button('Free drive', () => this.go('free'))), ...this.picture()],
      solo: () => [el('h2', {}, 'Race the computer'), el('p', {}, 'You against three computer cars.'), ...this.settings(this.set, c => { Object.assign(this.set, c); this.draw(); }), button('Start race', () => g.solo(this.name, this.set), true), button('Back', () => this.go('menu'))],
      friends: () => this.friends(),
      joining: () => [el('h2', {}, `Joining ${g.link?.code ?? ''}`), el('p', { role: 'status' }, 'Looking for the room…'), button('Cancel', () => { this.screen = 'friends'; g.leave(); })],
      lobby: () => this.lobby(), results: () => this.results(), pause: () => this.pause(),
    };
    card.replaceChildren(...(views[s]?.() ?? [])); card.hidden = !views[s]; $('menuBtn').hidden = !card.hidden;
    $('standings').hidden = $('map').hidden = !g.racing || s === 'results'; $('board').hidden = !g.racing; this.tick();
  }
  friends() {
    const g = this.game, note = this.note; this.note = '';
    const input = el('input', { value: this.code, placeholder: 'ABC234', className: 'code', autocomplete: 'off', spellcheck: false, ariaLabel: 'Room code', oninput: e => { this.code = e.target.value = cleanCode(e.target.value); } });
    const join = el('form', { className: 'join', onsubmit: e => { e.preventDefault(); if (this.code.length === CODE_LENGTH) g.join(this.code, this.name); else { this.note = `A room code has ${CODE_LENGTH} letters and numbers.`; this.draw(); } } }, input, el('button', { type: 'submit', className: 'main' }, 'Join'));
    return [el('h2', {}, 'Race with friends'), el('p', {}, 'Up to four players, each on their own phone or computer.'), this.nameField(), el('div', { className: 'field' }, 'Have a code?', join), note ? el('p', { className: 'bad', role: 'alert' }, note) : null,
      button('Create a room', () => g.create(newCode(), this.name), !this.code), button('Back', () => this.go('menu'))].filter(Boolean);
  }
  lobby() {
    const g = this.game, r = g.room, { code } = g.link, url = `${location.origin}${location.pathname}?room=${code}`;
    const share = button('Share link', async () => {
      try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: 'Srinagar Valley Race', text: `Race me! Room code ${code}`, url }); else { await navigator.clipboard.writeText(url); share.textContent = 'Link copied'; } } catch (e) { if (e.name !== 'AbortError') share.textContent = 'Copy failed, share the code'; }
    });
    return [el('p', { className: 'small' }, 'Room code'), el('div', { className: 'bigcode' }, code), share,
      g.link.online ? null : el('p', { role: 'status' }, 'Connecting…'),
      el('ul', { className: 'players' }, ...ENTRIES.map((e, seat) => { const p = r.players.find(v => v.seat === seat); return el('li', {}, dot(e), p ? `${p.name}${p.id === g.me ? ' (you)' : ''}` : r.bots ? 'Computer' : 'Empty', p?.id === r.host ? el('small', {}, 'host') : null); })),
      g.host ? button('Start race', () => g.start(), true) : el('p', { role: 'status' }, 'Waiting for the host to start.'),
      this.choice('Empty seats', [[true, 'Computer cars'], [false, 'Leave empty']], r.bots, bots => g.set({ bots }), !g.host), ...this.settings(r, c => g.set(c), !g.host),
      button('Leave room', () => this.quit())].filter(Boolean);
  }
  quit() { this.screen = 'menu'; this.game.leave(); history.replaceState(null, '', location.pathname); this.code = ''; }
  pause() {
    const g = this.game;
    return [el('h2', {}, g.link ? 'Race menu' : 'Paused'), g.link ? el('p', {}, 'The race goes on while this is open.') : null, button('Continue', () => this.toggle(), true), g.host ? button('Restart race', () => g.start()) : null, ...this.picture(), button(g.link ? 'Leave room' : 'Quit race', () => this.quit())].filter(Boolean);
  }
  results() {
    const g = this.game; this.table = el('ol', { className: 'players' });
    const { place } = this;
    this.podium ??= el('div', { className: 'podium' }, ...[2, 1, 3].map(n => el('div', { className: `step p${n}` }, el('span', { className: 'who' }), el('div', {}, String(n)))));
    this.fill();
    return [el('h2', {}, place === 1 ? 'You won!' : `You finished ${nth(place)}`), this.podium,
      g.host ? button('Race again', () => g.start(), true) : el('p', { role: 'status' }, 'Waiting for the host to start the next race.'), this.table,
      g.link && g.host ? button('Change settings', () => { g.set({ phase: 'lobby' }); g.free(); g.changed(); }) : null, button(g.link ? 'Leave room' : 'Back to menu', () => this.quit())].filter(Boolean);
  }
  fill() {
    const list = this.game.standings();
    for (const n of [1, 2, 3]) { // a step rises when its car has finished
      const step = this.podium.querySelector(`.p${n}`), x = list[n - 1], up = x?.time !== undefined, who = step.firstChild;
      if (up && who.dataset.name !== x.name) { who.dataset.name = x.name; who.replaceChildren(dot(x.entry), x.name); }
      step.classList.toggle('me', !!(up && x.me)); if (step.isConnected) step.classList.toggle('up', up);
    }
    this.table.replaceChildren(...list.map((x, i) => el('li', { className: x.me ? 'me' : '' }, el('b', {}, String(i + 1)), dot(x.entry), x.name, el('small', {}, x.time !== undefined ? clock(x.time) : 'racing'))));
  }

  /** Words that change a few times a second. */
  tick() {
    const g = this.game; if (!g?.racing) return;
    const list = g.standings(), mine = list.find(x => x.me), i = list.indexOf(mine);
    $('place').textContent = mine ? `${nth(i + 1)} of ${list.length}` : 'You are in the next race';
    $('left').textContent = mine && mine.time === undefined ? `${Math.max(0, (g.room.length - Math.max(0, mine.s)) / 1000).toFixed(2)} km to go` : '';
    $('clock').textContent = clock(mine?.time ?? Math.max(0, g.time));
    const from = mine ?? list[0];
    $('standings').replaceChildren(...list.map((x, k) => el('li', { className: x.me ? 'me' : '' }, el('b', {}, String(k + 1)), dot(x.entry), x.name, el('small', {}, x.time !== undefined ? clock(x.time) : x === from ? '' : `${x.s > from.s ? '+' : '-'}${Math.abs(Math.round(x.s - from.s))} m`))));
    if (this.screen === 'results' && this.table) this.fill();
  }
  /** Every frame: the countdown and the names above the cars. */
  frame() {
    const g = this.game, big = $('big'), t = g.racing ? g.time : 9999;
    const say = t < -3000 ? 'Get ready' : t < 0 ? String(Math.ceil(-t / 1000)) : t < 900 ? 'GO!' : this.cheer === 1 ? (this.place === 1 ? 'You won!' : `${nth(this.place)} place`) : '';
    if (big.textContent !== say) { big.textContent = say; big.className = this.cheer === 1 ? `medal m${this.place}` : ''; }
    const { camera } = this.ctx, v = new THREE.Vector3();
    const list = g.racing ? g.standings() : [], others = list.filter(x => x.x !== g.seats[0]); // not over the car you follow
    this.tags.forEach((tag, i) => {
      const x = others.find(o => o.x === g.seats[i + 1]), at = x?.x.car.root.position, far = x ? at.distanceTo(camera.position) : 0;
      if (x) v.copy(at).setY(at.y + 3).project(camera);
      const show = x && v.z < 1 && far > 4 && far < 160 && Math.abs(v.x) < 1.1 && this.screen !== 'results'; tag.hidden = !show; if (!show) return;
      const key = `${x.seat} ${x.name}`; if (tag.dataset.key !== key) { tag.dataset.key = key; tag.replaceChildren(dot(x.entry), x.name); }
      tag.style.zIndex = -Math.round(far); // the nearest name lies on top
      tag.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px) translate(-50%,-100%) scale(${Math.max(0.75, Math.min(1, 1.1 - far / 200))})`;
    });
    if (g.racing && !$('map').hidden) this.map.draw(g.room.length, list);
  }
  touch() {
    for (const b of document.querySelectorAll('#touch button')) {
      const code = b.dataset.key, up = () => { this.ctx.drive.keys.delete(code); b.classList.remove('down'); };
      b.onpointerdown = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } if (this.game.steering) this.ctx.drive.keys.add(code); b.classList.add('down'); };
      b.onpointerup = b.onpointercancel = b.onlostpointercapture = up; b.oncontextmenu = e => e.preventDefault();
    }
  }
}
function dot(entry) { const d = el('i'); d.style.background = entry.paint; return d; }
