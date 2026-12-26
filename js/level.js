// The forest valley as maths: the land, the solid things on it, the stars and the coins. No graphics.
// x is east, z is south, y is up. Angles are in radians from +x toward +z. The lake is at 0,0 and a path rings it.
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rng = seed => { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const { cos, sin, hypot, PI } = Math, at = (deg, r) => [cos(deg * PI / 180) * r, sin(deg * PI / 180) * r];
// Distance along a line from a toward b, and sideways off it.
const line = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]), c = (b[0] - a[0]) / l, s = (b[1] - a[1]) / l; return { a, b, l, c, s, h: Math.atan2(s, c), at: (u, w = 0) => [a[0] + c * u - s * w, a[1] + s * u + c * w], of: (x, z, out) => { const dx = x - a[0], dz = z - a[1]; out[0] = dx * c + dz * s; out[1] = -dx * s + dz * c; return out; } }; };

export const WATER = -0.6, RING = 76, SIZE = 214;
// Every challenge starts high near the rim and runs down toward the lake, so the land gives you speed.
const DIVE = line(at(145, 168), at(145, 20)), HUMPS = line(at(72, 172), at(108, 80)), PIPE = line(at(-46, 176), at(-58, 80)), GAP = line(at(-142, 180), at(-150, 66));
const PADS = [[...at(12, 106), 3.2], [...at(-94, 108), 3.2]];
const uw = [0, 0];

export function height(x, z) {
  const r = hypot(x, z);
  let h = 2.6 + 13 * smooth(88, 178, r) + 2.2 * sin(x * 0.024 + 1) * sin(z * 0.027) * smooth(60, 110, r) + 0.9 * sin(x * 0.061 + z * 0.043) * smooth(84, 120, r);
  const e = Math.max(0, r - 184), m = Math.min(e, 24); h += 0.021 * m * m + (e - m) * 1.01;                       // the rim turns you back like a bowl
  h = mix(h, 2.4 + 0.5 * sin(Math.atan2(z, x) * 6), smooth(15, 7, Math.abs(r - RING)));                             // the ring path
  h += 13 * Math.exp(-((x - DIVE.a[0]) ** 2 + (z - DIVE.a[1]) ** 2) / 1700);                                        // the hill you start on
  DIVE.of(x, z, uw); if (Math.abs(uw[1]) < 16) h -= (h - mix(29, 2, smooth(4, 84, uw[0]))) * smooth(16, 6, Math.abs(uw[1])) * smooth(120, 104, uw[0]) * smooth(-16, 2, uw[0]);
  HUMPS.of(x, z, uw); if (Math.abs(uw[1]) < 14 && uw[0] > -8) { const on = smooth(14, 6, Math.abs(uw[1])) * smooth(-8, 6, uw[0]) * smooth(98, 84, uw[0]); h = mix(h, mix(17, 3, clamp(uw[0] / 88, 0, 1)) + 1.05 * sin((uw[0] - 14) * PI / 12) * smooth(6, 16, uw[0]) * smooth(76, 70, uw[0]), on); }
  PIPE.of(x, z, uw); if (Math.abs(uw[1]) < 32 && uw[0] > -12) { const d = Math.abs(uw[1]), on = smooth(32, 21, d) * smooth(-12, 4, uw[0]) * smooth(104, 84, uw[0]); h = mix(h, mix(12, 1.6, clamp(uw[0] / 96, 0, 1)) + 9.5 * smooth(2, 22, d) * smooth(104, 72, uw[0]), on); }
  GAP.of(x, z, uw); if (Math.abs(uw[1]) < 18) h = mix(h, mix(19, 1.5, smooth(36, 62, uw[0])), smooth(18, 9, Math.abs(uw[1])) * smooth(-14, 0, uw[0]) * smooth(118, 100, uw[0]));
  for (const [px, pz, py] of PADS) h = mix(h, py, smooth(34, 20, hypot(x - px, z - pz)));                            // level ground where the moves need a clean run-up
  h = mix(h, -5, smooth(47, 36, r)); return mix(h, 1.6, smooth(20, 12, r));                                          // the lake and its island
}

// Solid things: turned boxes whose top may slope from y0 (back) to y1 (front), and round posts.
const box = (look, [x, z], a, l, w, y0, y1 = y0, deep = 12) => ({ look, x, z, a, c: cos(a), s: sin(a), l, w, y0, y1, deep, r: hypot(l, w) });
const solids = [], stars = [], coins = [], flags = [], gems = [];
const coin = (x, z, up = 1) => coins.push([x, height(x, z) + up, z]);
const flag = (id, x, z, h, v, tip) => { flags.push({ id, x, z, h, v, tip }); };

// 1. The leap: the opening dive runs straight at a ramp over the water. The log on the far side is the slow way.
{ const [x, z] = DIVE.at(121); flag('leap', ...DIVE.at(4), DIVE.h, 9, 'Lean away from you all the way down, then jump off the ramp'); solids.push(box('wood', [x, z], DIVE.h, 6, 3.6, 1.7, 4.2, 5));
  stars.push({ id: 'leap', name: 'Lake leap', x: 0, y: 3.4, z: 0 }); for (let u = 20; u < 112; u += 5) coin(...DIVE.at(u, 2.6 * sin(u * 0.075)));
  solids.push(box('log', at(-82, 26.5), -82 * PI / 180, 17.5, 0.85, 1.75, 2.2, 1.7)); for (let r = 14; r < 42; r += 4) { const p = at(-82, r); coins.push([p[0], 3.1, p[1]]); } }
// 2. The humps: jump again right as you land and each one throws you further. The last ramp only pays off at speed.
{ flag('humps', ...HUMPS.at(2), HUMPS.h, 10, 'Jump off a hump, then tap again right as you land'); const [x, z] = HUMPS.at(80); solids.push(box('wood', [x, z], HUMPS.h, 4, 3.4, 3.7, 6.2, 4)); const p = HUMPS.at(106); stars.push({ id: 'humps', name: 'Over the humps', x: p[0], y: 11.8, z: p[1] });
  for (let k = 0; k < 5; k++) { const u = 20 + k * 24 / 2; coin(...HUMPS.at(u), 1.6); coin(...HUMPS.at(u + 3), 2); } }
// 3. The high rock: too tall for a jump. A backflip goes up instead of forward.
{ const c = at(12, 117), a = 12 * PI / 180, y = height(...c); const y0 = y + 4.4; solids.push(box('rock', c, a, 8, 7, y0)); const d = at(12, 121); solids.push(box('rock', d, a, 4, 4.5, y0 + 2.4)); const f = at(12, 82); flag('rock', ...f, a, 10, 'Jump, tilt toward you, and tap again: a backflip goes up');
  const q = at(12, 121); stars.push({ id: 'rock', name: 'High rock', x: q[0], y: y0 + 4, z: q[1] }); for (let r = 88; r < 108; r += 4) coin(...at(12, r)); for (const w of [-4.5, 0, 4.5]) { const p = at(12, 111.5); coins.push([p[0] - sin(a) * w, y0 + 1, p[1] + cos(a) * w]); } }
// 4. The gully: swing from wall to wall. Gems high on alternate sides.
{ flag('gully', ...PIPE.at(3), PIPE.h, 9, 'Swing from wall to wall. Each swing pushes you on'); for (let k = 0; k < 6; k++) { const p = PIPE.at(18 + k * 12.5, (k % 2 ? -1 : 1) * 11.5); gems.push([p[0], height(...p) + 1, p[1]]); } const p = PIPE.at(97); stars.push({ id: 'gully', name: 'Six blue gems', x: p[0], y: height(...p) + 1.6, z: p[1], locked: true }); }
// 5. The slabs: pale stone always means "kick off here". The first turns you toward a shelf you can't jump to.
{ const h = -100 * PI / 180, f = at(-88, 84), run = line(f, [f[0] + cos(h) * 60, f[1] + sin(h) * 60]), y = height(...run.at(30)); flag('slabs', ...f, h, 11, 'Jump at the pale stone and tap as you touch it');
  const p = run.at(34, -0.6); solids.push(box('slab', p, h - PI / 4, 0.7, 7, y + 11)); const q = run.at(33, 15); solids.push(box('rock', q, h, 6.5, 6, y + 5.7)); stars.push({ id: 'slabs', name: 'The pale stone', x: q[0], y: y + 7.2, z: q[1] }); for (let u = 6; u < 24; u += 4) coin(...run.at(u)); }
// 6. The gap: a shelf, a long drop, and a far platform. A front flip goes the distance. Falling short just lands you in the grass.
{ flag('gap', ...GAP.at(2), GAP.h, 10, 'Jump at the very edge, then tap again: a front flip goes far'); solids.push(box('wood', GAP.at(34), GAP.h, 5, 4, 18.7, 19.9, 8)); const p = GAP.at(80); solids.push(box('rock', p, GAP.h, 9.5, 6.5, 13.4)); stars.push({ id: 'gap', name: 'The long gap', x: p[0], y: 15, z: p[1] }); for (let u = 10; u < 34; u += 5) coin(...GAP.at(u)); }
// 7. The runaway: a star that rolls round the ring path. Catch it.
stars.push({ id: 'runaway', name: 'The runaway', x: -RING, y: 4, z: 0, run: 180 * PI / 180 }); flag('runaway', ...at(162, RING), 162 * PI / 180 + PI / 2, 12, 'You are fastest when you swing from side to side');
// 8. A hundred coins.
stars.push({ id: 'coins', name: 'A hundred coins', x: 0, y: 0, z: 0, hidden: true });
for (let d = 0; d < 360; d += 6) if (Math.abs(((d - 145 + 540) % 360) - 180) > 8) coin(...at(d, RING + 3 * sin(d * 0.105)));
for (const [d, r, n] of [[45, 130, 8], [110, 135, 8], [-15, 150, 8], [-110, 150, 8], [175, 130, 8]]) for (let k = 0; k < n; k++) { const [x, z] = at(d, r); coin(x + cos(k * 2 * PI / n) * 7, z + sin(k * 2 * PI / n) * 7); }

// Trees stay out of every line, landing and view.
const trees = [], q = rng(21), lanes = [[DIVE, 13, -14, 135], [HUMPS, 14, -10, 125], [PIPE, 23, -10, 110], [GAP, 14, -12, 116]];
for (let n = 0; n < 2600 && trees.length < 330; n++) {
  const [x, z] = at(q() * 360, 60 + Math.sqrt(q()) * 150), r = hypot(x, z), s = 0.85 + q() * 0.65;
  if (Math.abs(r - RING) < 10 || r > 206 || lanes.some(([l, w, a, b]) => { l.of(x, z, uw); return Math.abs(uw[1]) < w && uw[0] > a && uw[0] < b; }) || coins.some(c => hypot(c[0] - x, c[2] - z) < 4.5) || gems.some(c => hypot(c[0] - x, c[2] - z) < 6)) continue;
  if (solids.some(o => hypot(o.x - x, o.z - z) < o.r + 9) || flags.some(f => hypot(f.x + cos(f.h) * 12 - x, f.z + sin(f.h) * 12 - z) < 17) || trees.some(t => hypot(t.x - x, t.z - z) < (sin(x * 0.05) + sin(z * 0.06) > 0.4 ? 4 : 8.5))) continue;
  trees.push({ look: 'tree', x, z, y: height(x, z), s, rad: 0.34 * s, turn: q() * 6, kind: q() < 0.6 ? 0 : 1 });
}
// The old oak on the island: seen from everywhere.
trees.push({ look: 'tree', x: 5.5, z: -5.5, y: 1.6, s: 3.4, rad: 1.1, turn: 1, kind: 1 });

// Grid of what is near, so the rider only checks a few things.
const CELL = 12, grid = new Map(), key = (i, j) => i * 1000 + j;
for (const o of [...solids, ...trees]) { const r = (o.r || o.rad) + 1.5; for (let i = Math.floor((o.x - r) / CELL); i <= Math.floor((o.x + r) / CELL); i++) for (let j = Math.floor((o.z - r) / CELL); j <= Math.floor((o.z + r) / CELL); j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); } }
const NONE = []; export const near = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || NONE;
export const topOf = (o, x, z) => { const u = (x - o.x) * o.c + (z - o.z) * o.s; return mix(o.y0, o.y1, clamp((u / o.l + 1) / 2, 0, 1)); };
export const inside = (o, x, z, pad = 0) => { const dx = x - o.x, dz = z - o.z; return Math.abs(dx * o.c + dz * o.s) < o.l + pad && Math.abs(-dx * o.s + dz * o.c) < o.w + pad; };
// How far a point is from the dirt path's edge. Below 0 is on it.
export const path = (x, z) => { let d = Math.abs(hypot(x, z) - RING) - 3.4; for (const [l, , , b] of lanes) { l.of(x, z, uw); if (uw[0] > -4 && uw[0] < Math.min(b, 96)) d = Math.min(d, Math.abs(uw[1] + 0.8 * sin(uw[0] * 0.13)) - 2.6); } return d; };
export { solids, stars, coins, flags, gems, trees };
