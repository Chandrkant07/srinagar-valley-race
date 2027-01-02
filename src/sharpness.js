
/** Smooth motion first: sets the render resolution from real GPU time, within the limits of the picture setting. */
export class Sharpness {
  /** tired: called when the goal cannot be met even at the lowest resolution */
  constructor(renderer, plan, changed, tired) {
    const gl = this.gl = renderer.getContext(); this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.changed = changed; this.tired = tired; this.queries = []; this.times = []; this.follow(plan);
  }
  follow(plan) {
    Object.assign(this, plan, { fixed: plan.fixed }); this.timer = this.fixed ? null : this.ext; this.ratio = this.fixed ? this.fixed() : Math.min(plan.start, plan.max);
    for (const q of this.queries) this.gl.deleteQuery(q); // answers about the old setting
    this.queries.length = this.times.length = 0; this.wait = performance.now() + 1500; this.climbAt = 0; this.pause = 4000; this.late = 0; this.changed();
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
    next = Math.min(this.max, Math.max(this.min, next));
    this.late = this.ms > this.goal * 1.3 && this.ratio <= this.min + 0.02 ? this.late + 1 : 0;
    if (this.late >= 6) { this.late = 0; return this.tired(); }
    if (this.ms > this.goal * 1.12) { this.climbAt = now + this.pause; this.pause = Math.min(this.pause * 2, 120000); }
    if (Math.abs(next - this.ratio) > 0.02) { this.ratio = next; this.wait = now + (this.ms > this.goal ? 400 : 2500); this.changed(); }
  }
}
