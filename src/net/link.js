import { Mqtt } from './mqtt.js';

// Two free public relays. Every player listens on both, so one of them can be down.
const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0 O 1 I
export const CODE_LENGTH = 6;
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map(b => LETTERS[b % 32]).join('');
export const cleanCode = t => t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
const local = () => performance.timeOrigin + performance.now();

/**
 * Carries messages between the players who know a room code. Messages go straight from player to player (WebRTC) when their
 * networks allow it, and through the relays when not. The relays only see encrypted bytes: the key comes from the room code.
 */
export class Link {
  /** no 'relay only' switch in the game itself; ?relay in the address forces it, for testing */
  constructor(code, onMessage, onReady) {
    this.id = crypto.randomUUID().slice(0, 13); this.code = code; this.onMessage = onMessage; this.onReady = onReady;
    this.count = 0; this.peers = new Map(); this.offset = 0; this.best = Infinity; this.direct = !new URLSearchParams(location.search).has('relay');
    this.relays = []; this.start();
  }
  async start() {
    const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(this.code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('srinagar-valley-race'), iterations: 150000 }, raw, 384));
    this.key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    if (this.closed) return;
    const topic = 'srinagar-race/' + [...bits.slice(32)].map(b => b.toString(16).padStart(2, '0')).join('');
    this.relays = RELAYS.map(url => new Mqtt(url, topic, d => this.unseal(d), () => this.onReady()));
  }
  get online() { return this.relays.some(r => r.open); }
  /** One clock for the whole room, in ms: the host's. */
  now() { return local() + this.offset; }
  seen(id) { return this.peers.get(id)?.seen ?? -Infinity; }
  isDirect(id) { return this.peers.get(id)?.dc?.readyState === 'open'; }
  peer(id) { let p = this.peers.get(id); if (!p) this.peers.set(id, p = { id, seen: local(), got: new Set(), tries: 0 }); return p; }
  forget(id) { this.hang(this.peers.get(id)); this.peers.delete(id); }
  age(id) { return local() - this.seen(id); }

  /** relay: 'always', or 'need' to skip the relays when everyone in `to` is connected directly. */
  send(kind, data = {}, { to = null, relay = 'always', ids = [] } = {}) {
    const m = { ...data, k: kind, f: this.id, n: ++this.count }; if (to) m.to = to;
    const text = JSON.stringify(m);
    for (const p of this.peers.values()) if ((!to || p.id === to) && p.dc?.readyState === 'open' && p.dc.bufferedAmount < 65536) p.dc.send(text);
    if (relay === 'always' || (relay === 'need' && ids.some(id => !this.isDirect(id)))) this.seal(text);
  }
  async seal(text) {
    if (!this.online) return;
    const iv = crypto.getRandomValues(new Uint8Array(12)), body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, new TextEncoder().encode(text)));
    const out = new Uint8Array(12 + body.length); out.set(iv); out.set(body, 12);
    for (const r of this.relays) r.send(out);
  }
  async unseal(d) {
    let text; try { text = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.subarray(0, 12) }, this.key, d.subarray(12))); } catch { return; } // not for this room
    this.receive(text);
  }
  receive(text) {
    if (this.closed) return;
    let m; try { m = JSON.parse(text); } catch { return; }
    if (!m || typeof m.f !== 'string' || m.f === this.id || (m.to && m.to !== this.id)) return;
    const p = this.peer(m.f); if (p.got.has(m.n)) return; // the same message came by another way first
    p.got.add(m.n); if (p.got.size > 400) for (const n of p.got) { p.got.delete(n); if (p.got.size <= 200) break; }
    p.seen = local();
    if (m.k === 'ping') this.send('pong', { t: m.t, h: this.now() }, { to: m.f });
    else if (m.k === 'pong') this.sync(m);
    else if (m.k === 'rtc') this.signal(p, m).catch(() => this.hang(p));
    else this.onMessage(m);
  }

  // ---- clock: the answer that took the shortest trip is the most exact
  ping(host) { this.best *= 1.03; this.send('ping', { t: local() }, { to: host }); }
  sync({ t, h }) { const trip = local() - t; if (!(trip >= 0) || !Number.isFinite(h) || trip > this.best) return; this.best = trip; this.offset = h + trip / 2 - local(); }

  // ---- straight connections. Of each pair, the smaller id calls.
  mesh(ids) {
    if (!this.direct) return;
    for (const id of ids) {
      if (id <= this.id) continue;
      const p = this.peer(id); if (p.dc?.readyState === 'open' || p.tries >= 4 || local() - (p.called || 0) < 9000) continue;
      p.tries++; p.called = local(); this.call(p).catch(() => this.hang(p));
    }
  }
  line(p) {
    this.hang(p);
    const pc = p.pc = new RTCPeerConnection({ iceServers: ICE }), dc = p.dc = pc.createDataChannel('race', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    dc.onmessage = e => this.receive(e.data); dc.onopen = () => { p.tries = 0; };
    return pc;
  }
  hang(p) { if (p?.pc) { p.pc.close(); p.pc = p.dc = null; } }
  async ready(pc) { // wait for the addresses, so one message carries everything
    if (pc.iceGatheringState !== 'complete') await new Promise(done => { const t = setTimeout(done, 1800); pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } }; });
    return { type: pc.localDescription.type, sdp: pc.localDescription.sdp };
  }
  async call(p) { const pc = this.line(p); await pc.setLocalDescription(); const d = await this.ready(pc); if (p.pc === pc) this.send('rtc', { d, call: p.called }, { to: p.id }); }
  async signal(p, m) {
    if (!this.direct) return;
    if (m.d?.type === 'offer') {
      const pc = this.line(p); await pc.setRemoteDescription(m.d); await pc.setLocalDescription();
      const d = await this.ready(pc); if (p.pc === pc) this.send('rtc', { d, call: m.call }, { to: p.id });
    } else if (m.d?.type === 'answer' && p.pc?.signalingState === 'have-local-offer' && m.call === p.called) await p.pc.setRemoteDescription(m.d);
  }
  close() {
    this.send('bye'); this.closed = true;
    setTimeout(() => { for (const p of this.peers.values()) this.hang(p); for (const r of this.relays) r.close(); }, 300);
  }
}
