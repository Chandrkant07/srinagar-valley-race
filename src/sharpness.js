
/** Smooth motion first: sets the render resolution from real GPU time. Add ?res=1.5 to the address to fix it, for example when recording. */
export class Sharpness {
  /** goal: GPU milliseconds one frame may take */
  constructor(renderer, goal, changed) {
    this.goal = goal;
    const gl = this.gl = renderer.getContext(), fixed = parseFloat(new URLSearchParams(location.search).get('res'));
    this.max = Math.min(devicePixelRatio, 1.5); this.changed = changed; this.queries = []; this.times = []; this.wait = 0; this.climbAt = 0; this.pause = 4000;
    this.ratio = fixed > 0 ? Math.min(fixed, 3) : 0.75;
    this.timer = fixed > 0 ? null : gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }
  begin() {
    if (!this.timer || this.queries.length > 3) { this.open = null; return; }
    this.open = this.gl.createQuery(); this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, this.open);
  }
  end(now) {
    const { gl } = this;
    if (this.open) { gl.endQuery(this.timer.TIME_ELAPSED_EXT); this.queries.push(this.open); }
    const q = this.queries[0];
    if (!q || !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return;
    const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); this.queries.shift();
    if (gl.getParameter(this.timer.GPU_DISJOINT_EXT) || now < this.wait) { this.times.length = 0; return; }
    this.times.push(ms); if (this.times.length < 10) return;
    this.ms = this.times.sort((a, b) => a - b)[5]; this.times.length = 0;
    // Drop at once when too slow; climb back only in small steps and only with clear room, so it does not flicker.
    // Every drop doubles the time before the next climb: another program using the graphics chip must not make it bounce.
    let next = this.ratio;
    if (this.ms > this.goal * 1.12) next *= Math.max(0.7, Math.sqrt(this.goal / this.ms)); else if (this.ms < this.goal * 0.75 && now > this.climbAt) next += 0.08;
    next = Math.min(this.max, Math.max(0.5, next));
    if (this.ms > this.goal * 1.12) { this.climbAt = now + this.pause; this.pause = Math.min(this.pause * 2, 120000); }
    if (Math.abs(next - this.ratio) > 0.02) { this.ratio = next; this.wait = now + (this.ms > this.goal ? 400 : 2500); this.changed(); }
  }
}
