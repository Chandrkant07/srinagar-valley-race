import { clamp, roadX } from '../path.js';

/** The whole road from start (bottom) to finish (top), with a dot for every car. */
export class TrackMap {
  constructor(canvas) { this.canvas = canvas; this.c = canvas.getContext('2d'); }
  draw(length, list) {
    const { canvas, c } = this, w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio, 2); if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); this.key = ''; }
    const pad = 20, bend = Math.min(w / 2 - 12, (h - 2 * pad) * 0.1 * Math.sqrt(2000 / length)), at = s => { const k = clamp(s, 0, length); return [w / 2 + roadX(k) / 62 * bend, Math.min(h - 7, h - pad - s / length * (h - 2 * pad))]; };
    const key = `${w} ${h} ${length}`;
    if (this.key !== key) { this.key = key; this.road = new Path2D(); for (let i = 0; i <= 200; i++) this.road.lineTo(...at(i / 200 * length)); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = '#8496a8'; c.lineWidth = 5; c.stroke(this.road); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.stroke(this.road);
    c.fillStyle = '#13202e'; c.font = '600 11px "Segoe UI",system-ui,sans-serif'; c.textAlign = 'center'; c.fillText('Finish', w / 2, 10); c.fillText('Start', w / 2, h - 3);
    // cars close together would hide each other: keep their dots a little apart, in race order, around yours
    const order = [...list].sort((a, b) => b.s - a.s), gap = 10 * length / (h - 2 * pad), spot = order.map(x => clamp(x.s, 0, length)), mid = Math.max(0, order.findIndex(x => x.me));
    for (let i = mid - 1; i >= 0; i--) spot[i] = Math.max(spot[i], spot[i + 1] + gap);
    for (let i = mid + 1; i < spot.length; i++) spot[i] = Math.min(spot[i], spot[i - 1] - gap);
    for (const x of [...list].sort((a, b) => a.me - b.me || a.s - b.s)) { // yours on top
      c.beginPath(); c.arc(...at(spot[order.indexOf(x)]), x.me ? 6.5 : 4.5, 0, Math.PI * 2); c.fillStyle = x.entry.paint; c.fill(); c.lineWidth = x.me ? 2.5 : 1.5; c.strokeStyle = x.me ? '#13202e' : '#fff'; c.stroke();
    }
  }
}
