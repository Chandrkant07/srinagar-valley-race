// Paper confetti on a flat canvas over the game. Runs only while there is something falling.
const MEDAL = { 1: ['#f4c531', '#fff3c4', '#c4301f'], 2: ['#dfe5ec', '#9fb0c0', '#1f5f9b'], 3: ['#d08a4e', '#f3d3b3', '#2f7d4a'] };
export function confetti(canvas, place) {
  if (!MEDAL[place] || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const w = canvas.width = innerWidth, h = canvas.height = innerHeight, c = canvas.getContext('2d'), R = Math.random, size = Math.max(6, Math.min(w, h) / 70);
  const bits = Array.from({ length: [0, 170, 110, 80][place] }, (_, i) => { // two bursts, from the lower corners
    const left = i % 2, speed = (0.75 + R() * 0.75) * Math.sqrt(h * 900), a = (left ? -1 : -Math.PI + 1) + (R() - 0.5) * 0.7;
    return { x: left ? 0 : w, y: h * 0.75, vx: Math.cos(a) * speed * Math.min(1, w / h), vy: Math.sin(a) * speed, spin: R() * 6, turn: 3 + R() * 8, size: size * (0.7 + R() * 0.7), color: MEDAL[place][i % 3], wait: R() * 0.5 };
  });
  const id = canvas.run = (canvas.run || 0) + 1; let last = performance.now();
  const frame = now => {
    if (canvas.run !== id) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); let alive = false;
    for (const b of bits) {
      if (b.y > h + 20) continue; alive = true; if ((b.wait -= dt) > 0) continue;
      b.vy += 620 * dt; b.vx *= 1 - 1.1 * dt; b.vy = Math.min(b.vy, 190 + b.size * 9); b.x += b.vx * dt + Math.sin(b.spin) * 0.8; b.y += b.vy * dt; b.spin += b.turn * dt;
      c.setTransform(Math.cos(b.spin * 0.4), Math.sin(b.spin * 0.4), -Math.sin(b.spin * 0.4), Math.cos(b.spin * 0.4), b.x, b.y);
      c.fillStyle = b.color; c.fillRect(-b.size / 2, -b.size * 0.3 * Math.cos(b.spin), b.size, b.size * 0.6 * Math.cos(b.spin));
    }
    if (alive) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
export const clearConfetti = canvas => { canvas.run = (canvas.run || 0) + 1; canvas.width = canvas.width; };
