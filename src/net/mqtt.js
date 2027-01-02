// The smallest MQTT 3.1.1 client that does the job: one topic, quality 0, over a secure WebSocket.
const text = t => { const b = new TextEncoder().encode(t); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, body) {
  const size = []; let n = body.length;
  do { size.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n);
  const out = new Uint8Array(1 + size.length + body.length); out[0] = type; out.set(size, 1); out.set(body, 1 + size.length); return out;
}

export class Mqtt {
  constructor(url, topic, onData, onOpen) { Object.assign(this, { url, topic, onData, onOpen, open: false, wait: 1000 }); this.connect(); }
  connect() {
    if (this.closed) return;
    const ws = this.ws = new WebSocket(this.url, 'mqtt'); ws.binaryType = 'arraybuffer';
    let rest = new Uint8Array(0);
    ws.onopen = () => ws.send(packet(0x10, [...text('MQTT'), 4, 2, 0, 40, ...text('svr' + crypto.getRandomValues(new Uint32Array(2)).join(''))]));
    ws.onmessage = e => {
      const more = new Uint8Array(e.data), all = new Uint8Array(rest.length + more.length); all.set(rest); all.set(more, rest.length); rest = all;
      for (;;) { // one WebSocket message may hold several packets, or part of one
        let size = 0, at = 1, shift = 0, b;
        do { if (at >= rest.length) return; b = rest[at++]; size += (b & 127) * 2 ** shift; shift += 7; } while (b & 128);
        if (rest.length < at + size) return;
        this.packet(rest[0] >> 4, rest.subarray(at, at + size)); rest = rest.slice(at + size);
      }
    };
    ws.onclose = () => { this.open = false; clearInterval(this.beat); if (!this.closed) { setTimeout(() => this.connect(), this.wait); this.wait = Math.min(this.wait * 2, 15000); } };
  }
  packet(type, body) {
    if (type === 2) {
      if (body[1]) return this.ws.close();
      this.ws.send(packet(0x82, [0, 1, ...text(this.topic), 0]));
      this.beat = setInterval(() => this.ws.readyState === 1 && this.ws.send(packet(0xc0, [])), 20000);
    } else if (type === 9) { this.open = true; this.wait = 1000; this.onOpen(); }
    else if (type === 3) this.onData(body.slice(2 + (body[0] << 8 | body[1])));
  }
  send(bytes) {
    if (!this.open || this.ws.readyState !== 1 || this.ws.bufferedAmount > 65536) return;
    const t = text(this.topic), all = new Uint8Array(t.length + bytes.length); all.set(t); all.set(bytes, t.length); this.ws.send(packet(0x30, all));
  }
  close() { this.closed = true; clearInterval(this.beat); this.ws.close(); }
}
