// The forest course. A "pen" walks forward, turns, climbs and leaves gaps, so sections are easy to add, move or delete.
// Directions: heading 0 faces +x, positive turns go right. Everything you can ride on is a "piece".
const TAU = Math.PI * 2;
const flatF = () => 0;
const easeF = t => (1 - Math.cos(Math.PI * t)) / 2;
const kickF = t => t * t;                          // ends steep, so it throws you

// Where is (x,z) on this piece? Returns the distance along it, or -1 when off it.
export function along(p, x, z) {
  if (p.kind === 'disc') return Math.hypot(x - p.x, z - p.z) <= p.r ? 0 : -1;
  const dx = x - p.x, dz = z - p.z;
  if (p.kind === 'line') {
    const u = dx * p.cos + dz * p.sin, w = -dx * p.sin + dz * p.cos;
    return u < -0.04 || u > p.len + 0.04 || Math.abs(w) > p.hw ? -1 : Math.max(0, Math.min(p.len, u));
  }
  const ex = x - p.cx, ez = z - p.cz, r = Math.hypot(ex, ez);
  if (Math.abs(r - p.r) > p.hw) return -1;
  let a = p.sgn * (Math.atan2(ez, ex) - p.a0); a = ((a + 0.3) % TAU + TAU) % TAU - 0.3;
  const u = a * p.r;
  return u < -0.04 || u > p.len + 0.04 ? -1 : Math.max(0, Math.min(p.len, u));
}
export const topAt = (p, u) => p.y + (p.kind === 'disc' ? 0 : p.f(u / p.len));
// Point on a piece: u along, w to the right. Used for drawing and placing things.
export function pointOn(p, u, w = 0) {
  if (p.kind === 'line') return [p.x + p.cos * u - p.sin * w, topAt(p, u), p.z + p.sin * u + p.cos * w];
  const a = p.a0 + p.sgn * u / p.r, r = p.r - p.sgn * w;
  return [p.cx + Math.cos(a) * r, topAt(p, u), p.cz + Math.sin(a) * r];
}


const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

export function buildLevel() {
  const L = { pieces: [], coins: [], stars: [], pads: [], checks: [], hints: [], route: [], rivers: [], trees: [], finish: null };
  let x = 0, y = 0, z = 0, h = 0, W = 7, spd = 8;
  const add = p => { p.th ??= 1.2; L.pieces.push(p); return p; };
  const trail = (p, side = 0, step = 2.4, from = 1.5) => { for (let u = from; u < p.len - 0.5; u += step) { const q = pointOn(p, u, typeof side === 'function' ? side(u / p.len) : side); L.coins.push([q[0], q[1] + 1.1, q[2]]); } };
  // The route is the line down the middle. The land is shaped around it, and the test rider follows it.
  const mark = (p, jump, ground) => {
    for (let u = 0; u < p.len; u += 1) { const q = pointOn(p, u); L.route.push({ p: q, g: ground ?? q[1], hw: p.hw, spd }); }
    if (jump) { const r = L.route[L.route.length - 1]; r.p = pointOn(p, p.len); r.jump = jump; }
  };
  const road = (len, dy = 0, o = {}) => {
    const g = o.f && !dy ? o.f : t => dy * (o.f || (dy ? easeF : flatF))(t), y0 = y;
    const p = add({ kind: 'line', x, y, z, h, cos: Math.cos(h), sin: Math.sin(h), len, hw: (o.w ?? W) / 2, f: g, bumpy: !!(dy || o.f), look: o.look || 'dirt', th: o.look === 'wood' ? dy + 0.6 : 1.2 });
    if (o.w && o.w !== W && o.look !== 'log') p.hw = o.w / 2;
    mark(p, o.jump, o.look === 'wood' ? y0 : undefined); x += p.cos * len; z += p.sin * len; y += g(1); return p;
  };
  const turn = (deg, r, dy = 0, o = {}) => {
    const sgn = Math.sign(deg), cx = x - Math.sin(h) * r * sgn, cz = z + Math.cos(h) * r * sgn;
    const p = add({ kind: 'arc', x, y, z, cx, cz, r, sgn, a0: Math.atan2(z - cz, x - cx), len: Math.abs(deg) * Math.PI / 180 * r, hw: (o.w ?? W) / 2, f: t => dy * easeF(t), bumpy: true, look: 'dirt' });
    mark(p, o.jump); const e = pointOn(p, p.len); x = e[0]; z = e[2]; y += dy; h += deg * Math.PI / 180; return p;
  };
  // Water across the trail. bank = height of the lower bank.
  const river = (len, bank, span = 34) => L.rivers.push({ x: x + Math.cos(h) * len / 2, z: z + Math.sin(h) * len / 2, h, cos: Math.cos(h), sin: Math.sin(h), half: len / 2, y: bank - 1.7, span });
  const hop = (len, dy = 0, arc = 0, n = 0, ground) => {
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; L.coins.push([x + Math.cos(h) * len * t, y + dy * t + 1.4 + 4 * arc * t * (1 - t), z + Math.sin(h) * len * t]); }
    for (let u = 0; u < len; u += 1) L.route.push({ p: [x + Math.cos(h) * u, y + dy * u / len, z + Math.sin(h) * u], g: ground ?? y + dy * u / len, hw: W / 2, spd, air: true });
    x += Math.cos(h) * len; z += Math.sin(h) * len; y += dy;
  };
  const gap = (len, dy = 0, arc = 0, n = 0, base = y) => { river(len, Math.min(base, y + dy)); hop(len, dy, arc, n, Math.min(base, y + dy)); };
  // Free-standing things, placed ahead (u) and to the right (w) of the pen.
  const at = (u, w, dy = 0) => [x + Math.cos(h) * u - Math.sin(h) * w, y + dy, z + Math.sin(h) * u + Math.cos(h) * w];
  const rock = (u, w, r, top, th = top + 1.5, look = 'rock') => { const q = at(u, w, top); return add({ kind: 'disc', x: q[0], y: q[1], z: q[2], r, th, look }); };
  const coin = (u, w, dy) => L.coins.push(at(u, w, dy));
  const star = (u, w, dy) => L.stars.push(at(u, w, dy));
  const pad = (u, w, dy = 0, power = 16) => { const q = at(u, w, dy); L.pads.push({ x: q[0], y: q[1], z: q[2], power }); };
  const check = () => L.checks.push({ x: x + Math.cos(h) * 1.5, y, z: z + Math.sin(h) * 1.5, h });
  const hint = (u, text) => { const q = at(u, 0); L.hints.push({ x: q[0], y: q[1], z: q[2], text }); };

  // 1. Learn to lean and steer.
  check(); W = 9; spd = 7;
  hint(1.5, 'Tilt forward to roll'); hint(17, 'Tilt left and right to steer');
  trail(road(34), t => 2.4 * Math.sin(t * 7), 2.2, 10);
  // Practice wall for wall bounces, beside the trail and angled so you can hit it at a slant.
  { const a = h + 0.95, q = at(-9, 8, 5.5); add({ kind: 'line', x: q[0], y: q[1], z: q[2], h: a, cos: Math.cos(a), sin: Math.sin(a), len: 12, hw: 0.6, f: flatF, look: 'wall', th: 9 });
    hint(-19, 'Jump at the stone wall, tap as you hit it'); }
  trail(turn(70, 22, 1.5), 0);
  trail(road(26, 0, { f: t => 1.3 * (1 - Math.cos(TAU * 2 * t)) / 2 }), 0);

  // 2. Learn to jump. Rocks to dodge or hop on, then small streams.
  check(); W = 8;
  hint(2, 'Tap to jump. Hold to go higher');
  rock(14, -2.7, 1.5, 0.8); rock(22, 2.7, 1.7, 1); rock(30, -2.5, 1.4, 0.8);
  coin(14, -2.7, 2); coin(22, 2.7, 2.2); coin(30, -2.5, 2);
  road(38, 0, { jump: 1 }); gap(3.5, 0, 1.3, 4);
  trail(road(15, 0, { jump: 1 })); gap(4.5, 0.4, 1.4, 5);
  hint(3, 'Tap again in the air to flip');
  trail(road(12)); trail(turn(-80, 18, 1));

  // 3. First ramp. Star one: boulders off to the left.
  check(); W = 7; spd = 10;
  hint(3, 'Lean in. You need speed for the ramp');
  rock(13, -7.5, 2.2, 0.9, 4); rock(19.5, -11, 2.1, 2, 5); rock(26, -14, 2.2, 3.1, 6);
  star(26, -14, 4.6); coin(13, -7.5, 2.2); coin(19.5, -11, 3.3);
  trail(road(28)); { const b = y; trail(road(9, 2.4, { f: kickF, look: 'wood', w: 4.5, jump: 1 })); gap(6, -2.4, 2.4, 5, b); }
  trail(road(18)); trail(turn(-50, 20));

  // 4. Stepping stones over a wide river. Too fast and you overshoot.
  check(); spd = 5.5;
  hint(1.5, 'Ease off. Small hops across the stones');
  road(10, 0, { jump: 0.8 });
  { const r = 2.4, gaps = [3, 3.1, 3.3, 3.4], last = 3.2; river(gaps.reduce((a, b) => a + b + r * 2, last), y, 42);
    const b = y; let k = 0;
    for (const g of gaps) { hop(g, k++ < 2 ? 0.25 : 0, 1.2, 3, b); rock(r, 0, r, 0, 6); mark({ kind: 'line', x, y, z, cos: Math.cos(h), sin: Math.sin(h), len: r * 2, hw: 2.2, f: flatF }, 0.8, b); x += Math.cos(h) * r * 2; z += Math.sin(h) * r * 2; }
    hop(last, b - y, 1.2, 3, b); }
  road(10);

  // 5. Switchbacks downhill. Brake or end up in the trees.
  check(); spd = 7.5;
  hint(2, 'Lean back to brake');
  trail(road(8, -1)); trail(turn(115, 13, -4, { w: 6 })); trail(road(8, -1, { w: 6 })); trail(turn(-115, 13, -4, { w: 6 })); trail(road(14, -1));

  // 6. Mushrooms. Star two is on top of the giant stump.
  check(); W = 8; spd = 8;
  hint(3, 'Mushrooms are bouncy');
  trail(road(20)); pad(-2, 0, 0, 17);
  gap(10, 0.8, 4.4, 7); road(18);
  pad(-3, -2.8, 0, 20); rock(12, -5.6, 3.6, 5.6, 8, 'stump'); star(12, -5.6, 7.2);
  trail(road(30), 2.4); trail(turn(75, 20));

  // 7. A fallen log, then a hill that needs a run-up.
  check(); spd = 7; W = 7;
  hint(1.5, 'Steady... stay on the log');
  road(8); river(15, y); trail(road(15, 0, { w: 1.9, look: 'log' }), 0, 2);
  spd = 12; hint(1, 'Run-up! Carry your speed up the hill');
  trail(road(24)); trail(road(16, 5.6)); road(12);

  // 8. The big one. Star three hangs above the arc.
  check(); spd = 16; W = 9;
  hint(2, 'Full send! Flip off the ramp');
  trail(road(50, -12)); road(5); { const b = y; trail(road(14, 3.8, { f: kickF, look: 'wood', w: 6, jump: 1.2 }));
  star(7.5, 0, 6.8); gap(12, -3.8, 4, 8, b); }
  spd = 9; W = 12; trail(road(30));
  L.finish = { x, y, z, h }; road(34, 0, { w: 14 });

  shapeLand(L); plantTrees(L); indexPieces(L);
  return L;
}

// ---- The land: a grid of heights that hugs the trail, digs out rivers and rolls into hills further away.
const CELL = 1.5, REACH = 46;
function shapeLand(L) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const r of L.route) { x0 = Math.min(x0, r.p[0]); x1 = Math.max(x1, r.p[0]); z0 = Math.min(z0, r.p[2]); z1 = Math.max(z1, r.p[2]); }
  x0 -= REACH + 4; z0 -= REACH + 4;
  const nx = Math.ceil((x1 + REACH + 4 - x0) / CELL), nz = Math.ceil((z1 + REACH + 4 - z0) / CELL), H = new Float32Array((nx + 1) * (nz + 1)), D = new Float32Array(H.length);
  const R = L.route, n = R.length, wave = (a, b) => Math.sin(a * 0.11 + Math.sin(b * 0.07) * 1.4) + Math.sin(b * 0.13 + 1.7 + Math.sin(a * 0.05)) + 0.5 * Math.sin((a + b) * 0.21);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const px = x0 + i * CELL, pz = z0 + j * CELL, k = j * (nx + 1) + i;
    let bd = 1e9, bi = 0, sw = 0, sy = 0;
    for (let q = 0; q < n; q++) {
      const p = R[q].p, d = (p[0] - px) ** 2 + (p[2] - pz) ** 2; if (d < bd) { bd = d; bi = q; }
      if (q % 3 === 0) { const w = 1 / ((d + 9) * (d + 9)); sw += w; sy += w * R[q].g; }
    }
    // exact trail height beside the nearest point
    const a = R[Math.max(0, bi - 1)], b = R[Math.min(n - 1, bi + 1)], dx = b.p[0] - a.p[0], dz = b.p[2] - a.p[2], l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((px - a.p[0]) * dx + (pz - a.p[2]) * dz) / l2)), near = a.g + (b.g - a.g) * t, e = Math.sqrt(bd) - R[bi].hw;
    let y = near + (sy / sw - near) * smooth(2, 10, e);
    const far = smooth(5, 32, e); y += far * (3.2 + 2 * wave(px, pz)) + Math.max(0, e - 26) * 0.35 + 0.12 * wave(px * 5, pz * 5) * smooth(1, 4, e);
    y -= 0.14 * (1 - smooth(-1.6, 0.4, e));
    for (const r of L.rivers) {
      const u = Math.abs((px - r.x) * r.cos + (pz - r.z) * r.sin) - r.half, w = Math.abs(-(px - r.x) * r.sin + (pz - r.z) * r.cos);
      const c = (1 - smooth(-0.8, 1.6, u)) * (1 - smooth(r.span - 9, r.span, w)); if (c > 0) y += (Math.min(y, r.y - 1.4) - y) * c;
    }
    H[k] = y; D[k] = e;
  }
  L.land = { x0, z0, nx, nz, H, D, cell: CELL };
}
// Same two triangles per square as the drawn mesh, so what you see is what you ride on.
export function landAt(g, x, z) {
  const fx = (x - g.x0) / g.cell, fz = (z - g.z0) / g.cell, i = Math.floor(fx), j = Math.floor(fz);
  if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return -99;
  const k = j * (g.nx + 1) + i, u = fx - i, v = fz - j, a = g.H[k], b = g.H[k + 1], c = g.H[k + g.nx + 1], d = g.H[k + g.nx + 2];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

// Takes out trees you could only see too late: on the banks of water, and where a ramp throws you.
export function thinTrees(L) {
  const g = L.land, wet = (x, z) => L.rivers.some(w => { const dx = x - w.x, dz = z - w.z; return Math.abs(dx * w.cos + dz * w.sin) < w.half + 3 && Math.abs(dz * w.cos - dx * w.sin) < w.span && landAt(g, x, z) < w.y; });
  const ramps = L.pieces.filter(p => p.kind === 'line' && p.look === 'wood' && p.f(1) > 1);
  L.trees = L.trees.filter(t => {
    for (let a = 0; a < 12; a++) for (const d of [2.5, 5]) if (wet(t.x + Math.cos(a * TAU / 12) * d, t.z + Math.sin(a * TAU / 12) * d)) return false;
    return !ramps.some(p => { const dx = t.x - p.x, dz = t.z - p.z, u = dx * p.cos + dz * p.sin; return u > 0 && u < p.len + 45 && Math.abs(dz * p.cos - dx * p.sin) < p.hw + 3; });
  });
}

function plantTrees(L) {
  const r = rng(7), g = L.land;
  for (let n = 0; n < 9000 && L.trees.length < 620; n++) {
    const x = g.x0 + r() * g.nx * CELL, z = g.z0 + r() * g.nz * CELL, k = Math.round((z - g.z0) / CELL) * (g.nx + 1) + Math.round((x - g.x0) / CELL), e = g.D[k];
    if (!(e > 2.6 && e < 34) || r() > 0.35 + e / 40) continue;
    if (L.rivers.some(q => Math.abs((x - q.x) * q.cos + (z - q.z) * q.sin) < q.half + 2.5 && Math.hypot(x - q.x, z - q.z) < q.span + 6)) continue;
    if (L.pieces.some(p => p.look === 'wall' && Math.hypot(p.x + p.cos * p.len / 2 - x, p.z + p.sin * p.len / 2 - z) < p.len / 2 + 9)) continue;
    if (L.pieces.some(p => p.kind === 'disc' && Math.hypot(p.x - x, p.z - z) < p.r + 5)) continue;
    if (L.trees.some(t => Math.hypot(t.x - x, t.z - z) < 2.8)) continue;
    const s = 0.8 + r() * 0.7, y = landAt(g, x, z); L.trees.push({ x, y, z, s, kind: r() < 0.72 ? 'pine' : 'round', turn: r() * 6 });
  }
  thinTrees(L);
  for (const t of L.trees) L.pieces.push({ kind: 'disc', x: t.x, y: t.y + 5, z: t.z, r: 0.3 * t.s, th: 6, look: 'tree' });
}

// Buckets, so the physics only looks at pieces close by.
const B = 8, key = (i, j) => i * 4096 + j;
export function indexPieces(L) {
  L.buckets = new Map();
  for (const p of L.pieces) {
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9; const hit = (x, z, r) => { a = Math.min(a, x - r); b = Math.max(b, x + r); c = Math.min(c, z - r); d = Math.max(d, z + r); };
    if (p.kind === 'disc') hit(p.x, p.z, p.r); else for (let u = 0; u <= p.len + 1; u += 1) { const q = pointOn(p, Math.min(u, p.len)); hit(q[0], q[2], p.hw); }
    for (let i = Math.floor(a / B); i <= Math.floor(b / B); i++) for (let j = Math.floor(c / B); j <= Math.floor(d / B); j++) { const k = key(i, j); if (!L.buckets.has(k)) L.buckets.set(k, []); L.buckets.get(k).push(p); }
  }
}
const NONE = [];
export const piecesNear = (L, x, z) => L.buckets.get(key(Math.floor(x / B), Math.floor(z / B))) || NONE;
