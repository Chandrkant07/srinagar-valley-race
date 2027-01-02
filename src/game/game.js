import { ENTRIES } from '../car.js';
import { clamp, offset } from '../path.js';
import { part } from '../race.js';
import { Link } from '../net/link.js';

export const SEATS = ENTRIES.length, COUNTDOWN = 5000;
export const LEVELS = { easy: { grip: 3, top: 19 }, medium: { grip: 4.6, top: 22 }, hard: { grip: 8, top: 26 } };
export const LENGTHS = { 1000: '1 km', 2000: '2 km', 4000: '4 km' };
const CRUISE = { grip: 3, top: 13 }, GONE = 12000;
const num = (v, lo, hi) => (Number.isFinite(v) ? clamp(v, lo, hi) : lo);
const tidy = t => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Player';

/** Everything in a room message is checked here, since it comes from another computer. */
function readRoom(r) {
  if (!r || !Array.isArray(r.players) || !Array.isArray(r.grid)) return null;
  const seat = v => Number.isInteger(v) && v >= 0 && v < SEATS, once = key => (v, i, all) => all.findIndex(w => w[key] === v[key]) === i;
  return {
    term: num(r.term, 0, 1e6), rev: num(r.rev, 0, 1e9), round: num(r.round, 0, 1e6), startAt: num(r.startAt, 0, 1e14), host: String(r.host), phase: r.phase === 'race' ? 'race' : 'lobby',
    bots: !!r.bots, level: Object.hasOwn(LEVELS, r.level) ? r.level : 'medium', length: Object.hasOwn(LENGTHS, r.length) ? +r.length : 2000,
    players: r.players.filter(p => p && seat(p.seat)).map(p => ({ id: String(p.id), name: tidy(p.name), seat: p.seat })).filter(once('seat')).filter(once('id')),
    grid: r.grid.filter(g => g && seat(g.seat)).map(g => ({ seat: g.seat, id: g.id === null ? null : String(g.id) })).filter(once('seat')),
  };
}

/**
 * Free drive, a race against the computer, and a race between friends. The last two are the same thing: a room, with or without a link.
 * The room's host keeps the list of players, starts races and drives the computer cars. Every player drives their own car and reports it.
 */
export class Game {
  constructor(ctx, { changed, jump }) {
    Object.assign(this, { ctx, changed, jump, mode: 'free', room: null, link: null, me: 'me', clock: 0, done: {}, seats: [], lastStep: 0 });
    setInterval(() => this.report(), 50); setInterval(() => this.beat(), 1000);
  }
  now() { return this.link ? this.link.now() : this.clock; }
  get racing() { return this.mode === 'race'; }
  get host() { return !!this.room && this.room.host === this.me; }
  get time() { return this.now() - this.room.startAt; } // ms since the start; below 0 while counting down
  get mySeat() { const g = this.racing && this.room.grid.find(g => g.id === this.me); return g ? g.seat : null; }
  get finished() { return this.mySeat !== null && this.done[this.mySeat] !== undefined; }
  get steering() { return this.mode === 'free' || (this.mySeat !== null && !this.finished); }

  // ---- entering and leaving
  free() {
    this.mode = 'free';
    this.ctx.cars.forEach(({ car, drive }, i) => { drive.plain(); drive.lane = 0; car.wear(ENTRIES[i]); car.root.visible = true; });
    this.ctx.gates.forEach(g => g.put(null)); this.ctx.race.start(0); this.jump();
  }
  leave() { this.link?.close(); this.link = null; this.room = null; this.me = 'me'; clearTimeout(this.search); this.free(); this.changed(); }
  fresh(name, set) { return { term: 0, rev: 0, round: 0, startAt: 0, host: this.me, phase: 'lobby', bots: true, level: 'medium', length: 2000, grid: [], players: [{ id: this.me, name: tidy(name), seat: 0 }], ...set }; }
  solo(name, set) { this.link?.close(); this.link = null; this.me = 'me'; this.room = this.fresh(name, set); this.start(); }
  connect(code, name) {
    this.link?.close(); this.name = tidy(name); this.room = null; this.problem = '';
    const link = this.link = new Link(code, m => this.link === link && this.hear(m), () => this.link === link && (this.beat(), this.changed())); this.me = link.id;
    return link;
  }
  create(code, name) { this.connect(code, name); this.room = this.fresh(name); this.changed(); }
  join(code, name) {
    this.connect(code, name); clearTimeout(this.search); this.changed();
    this.search = setTimeout(() => { if (!this.room) this.fail(this.link?.online ? 'No room with this code. Check the code, and that your friend still has the game open.' : 'Could not connect. Check your internet and try again.'); }, 14000);
  }
  fail(text) { this.leave(); this.problem = text; this.changed(); }

  // ---- host
  set(change) { if (!this.host) return; Object.assign(this.room, change); this.tell(); this.changed(); }
  tell() { if (this.link && this.host) { this.room.rev++; this.link.send('room', { room: this.room }); } }
  start() {
    if (!this.host) return;
    const r = this.room, taken = new Map(r.players.map(p => [p.seat, p.id]));
    let seats = ENTRIES.map((_, i) => i).filter(i => r.bots || taken.has(i));
    if (this.link) { const k = r.round % seats.length; seats = [...seats.slice(k), ...seats.slice(0, k)]; } // a new front row every race
    else seats.reverse(); // alone you start at the back
    Object.assign(r, { phase: 'race', round: r.round + 1, startAt: this.now() + COUNTDOWN, grid: seats.map(seat => ({ seat, id: taken.get(seat) ?? null })) });
    this.tell(); this.grid(); this.changed();
  }
  drop(id) {
    const r = this.room; if (!r) return;
    if (this.host) { if (r.players.some(p => p.id === id)) { r.players = r.players.filter(p => p.id !== id); this.tell(); this.changed(); } }
    else if (id === r.host) { // the host has gone: the player in the lowest seat takes over
      const left = r.players.filter(p => p.id !== id && (p.id === this.me || this.link.age(p.id) < GONE)).sort((a, b) => a.seat - b.seat);
      if (left[0]?.id === this.me) { Object.assign(r, { players: left, host: this.me, term: r.term + 1 }); this.tell(); this.changed(); }
    }
  }

  // ---- messages
  hear(m) {
    const r = this.room;
    if (m.k === 'hi' && this.host) {
      const known = r.players.find(p => p.id === m.f), name = tidy(m.name);
      if (known) { if (known.name !== name) { known.name = name; this.tell(); this.changed(); } return; }
      const seat = ENTRIES.findIndex((_, i) => !r.players.some(p => p.seat === i));
      if (seat < 0) return this.link.send('full', {}, { to: m.f });
      r.players.push({ id: m.f, name, seat }); this.tell(); this.changed();
    } else if (m.k === 'full' && !r) this.fail('This room is full. Four players can race at once.');
    else if (m.k === 'bye') { this.link.forget(m.f); this.drop(m.f); }
    else if (m.k === 'room') {
      const next = readRoom(m.room); if (!next || next.host !== m.f) return;
      if (r && (next.term < r.term || (next.term === r.term && (next.host !== r.host || next.rev <= r.rev)))) return;
      if (!r && !next.players.some(p => p.id === this.me)) return; // wait until the host has given us a seat
      const fresh = !r, again = !fresh && next.round !== r.round, was = r?.phase; this.room = next; clearTimeout(this.search);
      if (fresh || next.host !== r.host) { this.link.best = Infinity; this.link.ping(next.host); }
      if (next.phase === 'race' && (fresh || again || was !== 'race')) this.grid(); else if (next.phase === 'lobby' && this.racing) this.free();
      this.changed();
    } else if (m.k === 'cars' && this.racing && r && m.round === r.round && Array.isArray(m.c) && Number.isFinite(m.t)) {
      for (const c of m.c) {
        if (!Array.isArray(c) || c.length < 9 || !c.slice(0, 9).every(Number.isFinite)) continue;
        const [seat, ...data] = c, slot = this.seats.find(x => x.seat === seat); if (!slot || this.owner(slot) !== m.f) continue;
        if (Number.isFinite(c[9]) && c[9] > 0) this.done[seat] ??= c[9];
        const old = slot.news; if (old && old.t >= m.t) continue;
        data[1] = clamp(data[1], -3.2, 3.2); for (const i of [3, 4, 5, 6]) data[i] = clamp(data[i], -40, 40); data[7] = clamp(data[7], -0.6, 0.6);
        slot.news = { t: m.t, data, now: () => this.now() };
      }
    }
  }
  report() {
    if (document.hidden && this.link && this.racing) { const t = this.now(); let left = clamp((t - (this.hiddenAt ?? t)) / 1000, 0, 2); this.hiddenAt = t; for (; left > 0; left -= 1 / 30) this.step(Math.min(left, 1 / 30)); } else this.hiddenAt = undefined;
    if (!this.link || !this.racing) return;
    const mine = this.seats.filter(x => this.owner(x) === this.me); if (!mine.length) return;
    this.turn = (this.turn || 0) + 1;
    const ids = this.room.players.map(p => p.id).filter(id => id !== this.me); if (!ids.length) return;
    const c = mine.map(({ seat, drive }) => [seat, ...drive.report().map(v => Math.round(v * 1000) / 1000), Math.round(this.done[seat] ?? 0)]);
    this.link.send('cars', { round: this.room.round, t: Math.round(this.now()), c }, { relay: this.turn % 2 ? 'never' : 'need', ids });
  }
  beat() {
    const { link, room: r } = this; if (!link) return;
    if (!this.host) link.send('hi', { name: this.name }); else this.tell();
    if (!r) return;
    const others = r.players.filter(p => p.id !== this.me);
    link.mesh(others.map(p => p.id));
    if (!this.host) { link.ping(r.host); for (const p of others) link.peer(p.id); if (link.age(r.host) > GONE) this.drop(r.host); }
    else for (const p of others) { link.peer(p.id); if (link.age(p.id) > GONE) this.drop(p.id); }
  }

  // ---- the race
  /** Who moves the car in this slot: a player, the host for computer cars, or nobody. */
  owner({ seat }) {
    const r = this.room, g = r.grid.find(x => x.seat === seat); if (!g) return null;
    if (g.id && r.players.some(p => p.id === g.id)) return g.id;
    return r.bots ? r.host : null;
  }
  isBot(slot) { const g = this.room.grid.find(x => x.seat === slot.seat); return !g?.id || !this.room.players.some(p => p.id === g.id); }
  grid() {
    const r = this.room, { cars, gates } = this.ctx; this.mode = 'race'; this.done = {};
    // the first car is the one the camera follows: mine, or the leader's when I am only watching
    const lead = r.grid.find(g => g.id === this.me) ?? r.grid[0], order = [lead, ...r.grid.filter(g => g !== lead)];
    this.seats = [];
    cars.forEach(({ car, drive }, i) => {
      drive.plain(); const g = order[i]; car.root.visible = !!g;
      if (!g) { drive.reset(0); drive.x = 5000; drive.held = true; drive.pose(); return; }
      const row = r.grid.indexOf(g); car.wear(ENTRIES[g.seat]);
      drive.lane = drive.want = row % 2 ? 1.6 : -1.6; drive.reset(-4 - row * 5.5, drive.lane); drive.held = true;
      this.seats.push({ seat: g.seat, car, drive, calm: 0 });
    });
    gates[0].put(0); gates[1].put(r.length); this.jump();
  }
  recover() { const { drive } = this.ctx; if (this.steering && !drive.held) drive.reset(-drive.z, 0); }

  step(dt) {
    if (!this.link) this.clock += dt * 1000;
    if (!this.racing) { this.ctx.race.update(dt); for (const c of this.ctx.cars) c.drive.update(dt); return; }
    const go = this.time >= 0, limits = LEVELS[this.room.level];
    const people = this.seats.filter(x => !this.isBot(x) && this.done[x.seat] === undefined), front = people.length ? Math.max(...people.map(x => -x.drive.z)) : null;
    for (const x of this.seats) {
      const d = x.drive, owner = this.owner(x), mine = owner === this.me, over = this.done[x.seat] !== undefined;
      x.car.root.visible = owner !== null; d.held = !go || owner === null;
      if (owner === null) { d.reset(-d.z); d.x = 5000; d.pose(); continue; }
      d.remote = mine ? null : x.news ?? null; if (!mine && !x.news) d.held = true;
      if (!mine) continue;
      x.news = null; d.manual = !this.isBot(x) && !over;
      if (over) { d.skill = CRUISE; d.keys.clear(); d.idle = Infinity; }
      else if (!d.manual) { // a computer car: small differences between them, and it eases off or pushes on to keep the race close
        const near = front === null ? 0 : clamp((front + d.z) * 0.002, -0.07, 0.07), own = 1 - x.seat * 0.012;
        d.skill = { grip: limits.grip * (1 + near * 2), top: limits.top * own * (1 + near) };
      }
      if (!d.manual) this.pass(x, dt);
    }
    for (const x of this.seats) { x.drive.update(dt); this.check(x, dt); }
    const on = this.seats.filter(x => x.car.root.visible);
    for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) part(on[i].drive, on[j].drive);
  }
  /** A computer car picks the free side before it reaches a slower car. */
  pass(x, dt) {
    const d = x.drive, s = -d.z, side = offset(d.x, d.z); x.calm -= dt;
    if (x.calm <= 0) for (const o of this.seats) {
      if (o === x || !o.car.root.visible) continue;
      const gap = -o.drive.z - s, there = offset(o.drive.x, o.drive.z);
      if (gap > 3 && gap < 6 + d.speed * 0.9 && o.drive.speed < d.speed + 1 && Math.abs(there - side) < 2.2) { d.want = there > 0 ? -1.9 : 1.9; x.calm = 1.5; break; }
    }
    d.lane += (d.want - d.lane) * Math.min(1, dt * 2);
  }
  check({ seat, drive }) {
    if (this.done[seat] !== undefined || drive.remote) return;
    const over = -drive.z - this.room.length; if (over < 0) return;
    this.done[seat] = Math.max(1, Math.round(this.time - over / Math.max(drive.speed, 3) * 1000));
    if (seat === this.mySeat) this.changed();
  }

  /** First to last. Finished cars by time, the others by how far they are. */
  standings() {
    const r = this.room, list = this.seats.filter(x => this.owner(x) !== null).map(x => {
      const g = r.grid.find(v => v.seat === x.seat), bot = this.isBot(x), e = ENTRIES[x.seat];
      return { seat: x.seat, x, bot, me: g.id === this.me, entry: e, name: bot ? `${e.name} ${e.number}` : r.players.find(p => p.id === g.id).name, s: -x.drive.z, time: this.done[x.seat] };
    });
    return list.sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity) || b.s - a.s);
  }
}
