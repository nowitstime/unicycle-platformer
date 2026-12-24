// The two worlds as maths: a height for every point, and what stands on it. They go on forever in +x.
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rng = seed => { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const CHUNK = 48;               // metres of land built at a time

// Sides rise like a bowl, so the land itself turns you back. No walls.
const bowl = (d, flat, k, far) => { const e = Math.max(0, Math.abs(d) - flat), m = Math.min(e, far); return k * m * m + (e - m) * 2 * k * far; };

class Land {
  // How the ground leans at a point: [rise per metre in x, rise per metre in z]
  slope(x, z, out) { const e = 0.35; out[0] = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e); out[1] = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e); return out; }
  things(i) { let t = this.cache.get(i); if (!t) { this.cache.set(i, t = this.place(i, rng(i * 7919 + this.seed))); if (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value); } return t; }
}

export class Snow extends Land {
  constructor(seed = 5) { super(); this.seed = seed; this.cache = new Map(); this.ramps = new Map(); this.half = 74; }
  mid(x) { const t = smooth(40, 160, x); return t * (17 * Math.sin(x * 0.0105) + 8 * Math.sin(x * 0.023 + 1)); }
  // One ramp of packed snow in most 110 m stretches.
  ramp(i) {
    let r = this.ramps.get(i); if (r === undefined) { const q = rng(i * 131 + this.seed); r = i < 1 || q() < 0.25 ? null : { x: i * 110 + 20 + q() * 60, off: (q() - 0.5) * 14, tall: 1.3 + q() * 0.9 }; if (r) r.z = this.mid(r.x) + r.off; this.ramps.set(i, r); }
    return r;
  }
  height(x, z) {
    const d = z - this.mid(x);
    let h = -0.1 * x - 5 * Math.sin(x * 0.0147) + bowl(d, 11, 0.0115, 34) + 0.35 * Math.sin(x * 0.11 + z * 0.05) * Math.sin(z * 0.13 + 1);
    const i = Math.floor(x / 110), r = this.ramp(i);
    if (r) { const u = x - r.x, w = Math.abs(z - r.z); if (u > -10 && u < 3 && w < 5) h += r.tall * (u < 0 ? smooth(-14, 2, u) * 1.25 : 1.103 * (1 - smooth(0, 3, u))) * (u < -9 ? u + 10 : 1) * (1 - smooth(2.6, 5, w)); }
    return h;
  }
  place(i, r) {
    const x0 = i * CHUNK, trees = [], rocks = [], coins = [];
    // Coins draw the line a good carver rides: wide, even curves.
    if (i > 0 && i % 3 !== 2) { const amp = 3.6 + r() * 1.8; for (let k = 0; k < 11; k++) { const x = x0 + k * CHUNK / 11, z = this.mid(x) + amp * Math.sin((x - x0) * 6.283 / CHUNK); coins.push({ x, y: this.height(x, z) + 1, z }); } }
    const clear = (x, z, m) => !coins.some(c => Math.hypot(c.x - x, c.z - z) < m) && ![-1, 0, 1].some(k => { const p = this.ramp(Math.floor(x / 110) + k); return p && x > p.x - 22 && x < p.x + 34 && Math.abs(z - p.z) < 5.5; });
    for (let k = 0; k < 46; k++) {
      const x = x0 + r() * CHUNK, d = (r() < 0.5 ? -1 : 1) * (k < 34 ? 24 + r() * 46 : 5 + r() * 20), z = this.mid(x) + d, s = 0.8 + r() * 0.7;
      if (k >= 34 && (i < 3 || k > 34 + Math.min(6, 1 + i * 0.12))) continue;            // more trees in the way the further you get
      if (Math.abs(d) < 30 && (x < 90 || !clear(x, z, 3.2)) || trees.some(t => Math.hypot(t.x - x, t.z - z) < 3.4)) continue;
      trees.push({ x, z, y: this.height(x, z), s, turn: r() * 6, r: 0.38 * s });
    }
    for (let k = 0; k < 2; k++) { const x = x0 + r() * CHUNK, z = this.mid(x) + (r() - 0.5) * 24, s = 0.7 + r() * 0.35; if (i > 4 && clear(x, z, 3)) rocks.push({ x, z, y: this.height(x, z), s, turn: r() * 6, r: s * 0.8, tall: s * 0.9 }); }
    return { trees, rocks, coins };
  }
}

export class Dunes extends Land {
  constructor(seed = 9) { super(); this.seed = seed; this.cache = new Map(); this.half = 90; }
  phase(x, z) { return (x - 6) * 0.125 + 0.55 * Math.sin(x * 0.0083) + 0.7 * Math.sin(z * 0.035 + 0.6) * smooth(30, 160, x); }
  size(x, z) { return mix(2.6, 4.7, smooth(0, 220, x)) * (0.86 + 0.2 * Math.sin(x * 0.017 + z * 0.031)); }
  height(x, z) { return -0.05 * x + this.size(x, z) * Math.cos(this.phase(x, z)) + bowl(z, 34, 0.009, 34); }
  place(i, r) {
    const x0 = i * CHUNK, trees = [], rocks = [], coins = [], aim = 14 * Math.sin(i * 1.3) * smooth(0, 5, i);
    // Coins lie on the slopes worth landing on.
    for (let k = 0, last = null; k < CHUNK; k += 0.5) { const x = x0 + k, p = ((this.phase(x, aim) / 6.2832) % 1 + 1) % 1; if (p > 0.12 && p < 0.42 && (last === null || x - last >= 3)) { last = x; coins.push({ x, y: this.height(x, aim) + 1, z: aim }); } }
    for (let k = 0; k < 9; k++) { const x = x0 + r() * CHUNK, z = (r() < 0.5 ? -1 : 1) * (30 + r() * 50), s = 0.8 + r() * 0.8; trees.push({ x, z, y: this.height(x, z), s, turn: r() * 6, r: 0.42 * s }); }
    return { trees, rocks, coins };
  }
}
