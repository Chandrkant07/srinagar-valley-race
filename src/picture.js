// The three picture settings. lite: cheaper haze, motion blur and tree shadows. goal: GPU milliseconds one frame may take.
const KEY = 'race-picture', ask = new URLSearchParams(location.search), dpr = devicePixelRatio || 1;
export const PICTURES = {
  auto: { label: 'Smooth', note: 'Up to 60 fps. Sharpness adjusts by itself.', fps: 60, goal: 13, min: 0.7, max: Math.min(dpr, 1.5), start: 0.8, lite: true },
  sharp: { label: 'Sharp', note: '30 fps, full detail.', fps: 30, goal: 29, min: 1, max: Math.max(1.25, Math.min(dpr, 2)), start: 1, lite: false },
  '4k': { label: '4K', note: 'Draws 3840 x 2160. Needs a strong graphics card, or it will be slow.', fps: 60, fixed: () => Math.max(1, 3840 / Math.max(innerWidth, innerHeight * 16 / 9)), lite: false },
};
export class Picture {
  constructor(changed) {
    this.changed = changed; let id = null; try { id = localStorage.getItem(KEY); } catch { /* storage blocked */ }
    this.id = Object.hasOwn(PICTURES, id) ? id : 'auto'; this.tired = false;
  }
  get now() { return PICTURES[this.id]; }
  get fps() { const f = parseInt(ask.get('fps')); return f === 60 || f === 30 ? f : this.tired ? 30 : this.now.fps; }
  /** What Sharpness should do. ?res=1.5 in the address fixes the resolution, for recording. */
  get plan() { const res = parseFloat(ask.get('res')); return { ...this.now, goal: this.fps === 30 ? 29 : this.now.goal, fixed: res > 0 ? () => Math.min(res, 3) : this.now.fixed }; }
  set(id) { this.id = id; this.tired = false; try { localStorage.setItem(KEY, id); } catch { /* storage blocked */ } this.changed(); }
  /** 60 is out of reach here even at the lowest sharpness: an even 30 looks better than an uneven 45. */
  rest() { if (!this.tired && this.id === 'auto') { this.tired = true; this.changed(); } }
}
