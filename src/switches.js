const KEY = 'snow-rally-techniques';
const KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5, Digit7: 6, Digit8: 7, Digit9: 8, Digit0: 9, Minus: 10, Equal: 11 };

// A phone starts without the heaviest ones.
const HEAVY = matchMedia('(pointer:coarse)').matches ? ['lake', 'volumetric', 'motionblur', 'ao'] : [];

/** Owns the technique switches: on/off state, the panel, keys and saved choices. Everything is on at the first visit, except on phones. */
export class Switches {
  constructor(ctx, list) {
    this.ctx = ctx; this.items = []; this.root = document.getElementById('list'); this.all = document.getElementById('all');
    this.all.onclick = () => { const on = !this.items.some(i => i.on); for (const i of this.items) this.set(i.tech.id, on); this.all.blur(); };
    addEventListener('keydown', e => {
      if (e.target.closest?.('input:not([type=checkbox])')) return;
      const item = this.items[KEYS[e.code]];
      if (item && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) this.set(item.tech.id, !item.on);
    });
    let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* first visit */ }
    for (const t of list) this.add(t, Array.isArray(saved) ? saved.includes(t.id) : !HEAVY.includes(t.id));
  }
  add(tech, on) {
    const label = document.createElement('label'), box = document.createElement('input'), k = document.createElement('kbd');
    box.type = 'checkbox'; k.textContent = '1234567890-='[this.items.length] || '';
    label.append(box, tech.label, k); this.root.append(label);
    this.items.push({ tech, box, on: false });
    box.onchange = () => { this.set(tech.id, box.checked); box.blur(); };
    this.set(tech.id, on, false);
  }
  set(id, on, save = true) {
    const item = this.items.find(i => i.tech.id === id);
    if (!item) return;
    if (item.on !== on) { item.tech[on ? 'enable' : 'disable'](this.ctx); item.on = on; }
    item.box.checked = on;
    this.all.textContent = this.items.some(i => i.on) ? 'All off' : 'All on';
    if (save) try { localStorage.setItem(KEY, JSON.stringify(this.items.filter(i => i.on).map(i => i.tech.id))); } catch { /* storage blocked */ }
  }
}
