// Big tree valley: a round valley with one giant tree in the middle, built for speed.
// Rules it follows: the tree is visible from everywhere, so you always know where you are. Lanes are wide and curve gently.
// Every side line leads back to the path. A missed jump lands on lower ground, not in a trap (the lake is the one exception).
// Nothing small stands in a lane, and no coin or star sits underneath anything.
//
// Places are written as [angle, distance from the tree, height]. Angles are degrees, metres for the rest, and riding the path goes up in angle.
// The path is the easy way round. Outside it runs a faster line: high road > gully > lake leap > rollers > lookout > back to the start.
import { thinTrees, landAt, rng, indexPieces, pointOn, along } from './level.js';
import { OpenSim } from './openforest.js';
import { R } from './sim.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, RAD = Math.PI / 180;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const at = (deg, r) => [Math.cos(deg * RAD) * r, Math.sin(deg * RAD) * r];

// ---- The map
const EDGE = 160, CELL = 2, WATER = -1.6;
const PATH = [[197, 150, 26], [198.5, 139, 26], [204, 131, 26], [214, 127, 25.5], [232, 121, 17], [250, 115, 12.5], [272, 112, 12], [298, 107, 6.5], [325, 99, 3], [350, 91, 3], [380, 87, 1.5], [410, 85, 1.5], [440, 85, 5], [465, 83, 9], [483, 79, 9], [505, 71, 3], [530, 63, 1.2], [560, 58, 1.2], [590, 51, 3], [620, 41, 6.4], [645, 32, 8], [665, 27, 8]];
// Lanes: points, half width, how far the ground takes to blend into the land around it, painted as dirt or not.
const LANES = [
  { pts: PATH, hw: 4.5, blend: 14, dirt: true },
  { pts: [[204, 137, 26], [212, 140, 26], [235, 141, 25.5], [262, 141, 23], [280, 140, 19], [287, 139, 18], [294, 138, 18]], hw: 4, blend: 9, dirt: true },        // high road
  { pts: [[352, 125, 3], [368, 121, 2], [382, 119, 1.5], [389, 118, 1.5]], hw: 4.5, blend: 10, dirt: true },                                                    // run-up to the lake
  { pts: [[400, 117, 1.5], [410, 112, 1.5], [414, 110, 2]], hw: 6, blend: 10, dirt: true },                                                                     // landing after it
  { pts: [[414, 110, 2], [430, 107, 3], [450, 107, 5.5], [462, 107, 7]], hw: 5, blend: 9, dirt: true, waves: { len: 17, amp: 1.7 } },                             // rollers
  { pts: [[462, 107, 7], [472, 112, 9.5], [490, 121, 16], [507, 125, 22], [514, 126, 23], [535, 131, 24], [553, 136, 26]], hw: 3.6, blend: 12, dirt: true },      // lookout and the way back up
];
const GULLY = { pts: [[306, 129, 8], [318, 128, 6.5], [335, 127, 4.5], [352, 125, 3]], half: 13, high: 5 };
// Height of the valley's outer slope at each angle. The floor is at 1.
const RIM = [[0, 3], [20, 1.5], [50, 1.5], [80, 4], [110, 9], [140, 15], [170, 23], [200, 25.5], [230, 22], [260, 16], [290, 12], [320, 7], [350, 3], [360, 3]];
const LEAP = { from: at(198, 134), h: 43 }, MOUND = { top: 36, foot: 64, h: 8 };
const LAKE_LIP = 26.6, GROVE = { p: at(112, 137), y: 9.5, r: 11 };
const FLATS = [[...at(198, 137), 26, 11, 12], [...GROVE.p, GROVE.y, GROVE.r, 10], [...at(510, 125.5), 23, 7, 14]];   // x, z, height, flat radius, blend
const TRUNK = 4.6;

// A lane as points every 3 metres, with the height at each.
function trace(pts, waves) {
  const n = pts.length, fine = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)];
    for (let k = 0; k < 20 + (i === n - 2); k++) { const t = k / 20, [x, z] = at(cr(a[0], b[0], c[0], d[0], t), cr(a[1], b[1], c[1], d[1], t)); fine.push([x, lerp(b[2], c[2], (1 - Math.cos(Math.PI * t)) / 2), z]); } }
  const out = []; let need = 0, s = 0;
  for (let i = 1; i < fine.length; i++) { const a = fine[i - 1], b = fine[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]); for (; need <= l; need += 3) { const t = need / l; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]); } need -= l; s += l; }
  // Round the height changes off, so slopes flow into each other.
  const ys = out.map(p => p[1]); out.forEach((p, i) => { let q = 0, c = 0; for (let k = -3; k <= 3; k++) { q += ys[clamp(i + k, 0, ys.length - 1)]; c++; } p[1] = q / c; if (waves) p[1] += waves.amp * (1 - Math.cos(i * 3 / waves.len * 2 * Math.PI)) / 2 ; });
  return out;
}
// Nearest point of a lane: distance, height there.
const near = { d: 0, y: 0 };
function nearest(line, x, z) {
  let bd = 1e9, y = 0;
  for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[2] - a[2]; if (Math.abs(a[0] - x) > 40 || Math.abs(a[2] - z) > 40) continue; const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz), 0, 1), d = (x - a[0] - dx * t) ** 2 + (z - a[2] - dz * t) ** 2; if (d < bd) { bd = d; y = a[1] + (b[1] - a[1]) * t; } }
  near.d = Math.sqrt(bd); near.y = y; return near;
}
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
function wild(x, z) {
  const r = Math.hypot(x, z), a = (Math.atan2(z, x) / RAD + 360) % 360; let i = 1; while (RIM[i][0] < a) i++;
  const hi = lerp(RIM[i - 1][1], RIM[i][1], (1 - Math.cos(Math.PI * (a - RIM[i - 1][0]) / (RIM[i][0] - RIM[i - 1][0]))) / 2), roll = 0.7 * (Math.sin(x * 0.11 + Math.sin(z * 0.07)) + Math.sin(z * 0.12 + 1.7));
  return lerp(1, hi, smooth(55, 126, r)) + roll * smooth(48, 70, r) + (MOUND.h - 1) * (1 - smooth(MOUND.top, MOUND.foot, r));
}

export function buildBigTree() {
  const L = { id: 'bigtree', name: 'Big tree valley', open: true, pieces: [], coins: [], stars: [], starNames: [], pads: [], checks: [], hints: [], route: [], rivers: [], trees: [], finish: null };
  const add = p => { p.th ??= 1.2; L.pieces.push(p); return p; };
  const line = (x, z, y, deg, len, w, look, f = () => 0, th = 1.2) => { const h = deg * RAD; return add({ kind: 'line', x, y, z, h, cos: Math.cos(h), sin: Math.sin(h), len, hw: w / 2, f, look, th, bumpy: true }); };
  const lanes = LANES.map(l => ({ ...l, line: trace(l.pts, l.waves) })), gully = trace(GULLY.pts);
  // The lake sits in line with its ramp, so the leap is dead straight.
  const lip = at(LAKE_LIP, 118.3), lh = (LAKE_LIP + 88) * RAD, lake = { x: lip[0] + Math.cos(lh) * 10, z: lip[1] + Math.sin(lh) * 10, r: 7.5 };
  L.rivers.push({ x: lake.x, z: lake.z, h: 0, cos: 1, sin: 0, half: lake.r, y: WATER, span: lake.r + 2 });
  const leapAt = s => [LEAP.from[0] + Math.cos(LEAP.h * RAD) * s, LEAP.from[1] + Math.sin(LEAP.h * RAD) * s];
  const main = lanes[0].line;
  for (let i = 1; i < main.length; i++) for (let k = 0; k < 3; k++) { const t = k / 3, p = [0, 1, 2].map(q => lerp(main[i - 1][q], main[i][q], t)); L.route.push({ p, g: p[1], hw: LANES[0].hw, spd: 16 }); }

  shape(L, lanes, gully, lake, [...leapAt(62), 5, 7, 16]);
  const ground = (x, z) => landAt(L.land, x, z), over = (p, lift) => [p[0], ground(p[0], p[1]) + lift, p[1]];
  // Coins every few metres along a line of [x, z] points.
  const trail = (pts, step = 4, lift = 1.1) => { let left = step / 2; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; left < l; left += step) L.coins.push(over([lerp(a[0], b[0], left / l), lerp(a[1], b[1], left / l)], lift)); left -= l; } };
  const lane = (l, a, b, side = () => 0) => l.slice(a, b).map((p, i) => { const q = l[Math.min(l.length - 1, a + i + 1)], o = l[Math.max(0, a + i - 1)], dx = q[0] - o[0], dz = q[2] - o[2], d = Math.hypot(dx, dz) || 1, w = side(i); return [p[0] - dz / d * w, p[2] + dx / d * w]; });
  const star = (name, p) => { L.stars.push(p); L.starNames.push(name); };
  const flag = (p, deg) => L.checks.push({ x: p[0], y: ground(...p), z: p[1], h: deg * RAD });
  const hint = (p, text) => L.hints.push({ x: p[0], y: ground(...p), z: p[1], text });
  // A wooden ramp that gets steeper toward its end. Returns a point past the lip: d metres on, dy above it.
  const ramp = (p, deg, len, rise, w) => { const y = ground(...p) - 0.02, q = line(p[0], p[1], y, deg, len, w, 'wood', t => rise * t * t, rise + 0.6); return (d, dy) => { const e = pointOn(q, len); return [e[0] + q.cos * d, e[1] + dy, e[2] + q.sin * d]; }; };
  const arc = (from, deg, n, gap, up, drop) => { for (let i = 0; i < n; i++) { const d = 3 + i * gap, t = d / (n * gap + 3), q = from(d, 1.2 + 4 * up * t * (1 - t) - drop * t * t); L.coins.push(q); } };

  // The start looks straight at the tree. Left is the path, straight on is the leap, right is the lookout.
  flag(at(197.4, 146), 197 + 180); hint(at(197.6, 143), 'Tilt forward to roll'); hint(at(198.5, 135), 'Ride anywhere! 10 stars are hidden around the big tree');

  // The path
  for (const [a, b] of [[14, 30], [44, 60], [78, 96], [112, 124], [140, 156], [172, 184], [196, 210]]) trail(lane(main, a, b, i => 2.4 * Math.sin(i * 0.5)));
  star('First drop', over(at(252, 114.6), 4.3)); hint(at(238, 119), 'Tap to jump. Hold to go higher');
  flag(at(243, 117.3), 335); flag(at(306, 105), 35); flag(at(353, 90.3), 85); flag(at(50, 85), 138); flag(at(103, 83.4), 193); flag(at(170, 63), 262); flag(at(240, 47), -20);

  // Straight on from the start: down the whole valley side and off a ramp.
  trail([leapAt(12), leapAt(50)]); { const e = ramp(leapAt(58), LEAP.h, 9, 2.4, 8); star('Valley leap', e(6, 4.6)); arc(e, 0, 6, 4, 2.5, 7); hint(leapAt(4), 'Straight down for a huge jump'); }

  // The high road along the rim, and the leap off its end into the gully.
  { const h = lanes[1].line, a = h[h.length - 5], b = h[h.length - 2], deg = Math.atan2(b[2] - a[2], b[0] - a[0]) / RAD; trail(lane(h, 6, h.length - 8), 5); flag(at(282, 139.8), 12); const e = ramp([a[0], a[2]], deg, 10, 2, 8); star('High road', e(6, 3.9)); arc(e, 0, 5, 5, 2, 9); }

  // The gully: swing from wall to wall. The star is up on the outer wall.
  { const n = gully.length; trail(lane(gully, 4, n - 3, i => 8 * Math.sin(i * 0.42)), 4); const s = lane(gully, n - 9, n - 8, () => -9.5)[0]; star('Gully wall', over(s, 1.5)); hint([gully[1][0], gully[1][2]], 'Swing up the walls'); flag([gully[n - 2][0], gully[n - 2][2]], 82); }

  // The lake
  { const deg = LAKE_LIP + 88, e = ramp([lip[0] - Math.cos(lh) * 9, lip[1] - Math.sin(lh) * 9], deg, 9, 2.2, 8); trail(lane(lanes[2].line, 3, lanes[2].line.length - 5), 5); star('Lake leap', e(9, 4.6)); arc(e, 0, 6, 4, 3, 4); hint(at(2, 122.5), 'Go fast to clear the lake!'); flag(at(47, 113.4), 140); }

  // Rollers for chained hops. The star hangs over the last crest.
  { const r = lanes[4], l = r.line, crest = k => Math.round((k + 0.5) * r.waves.len / 3); hint(at(52, 111), 'Hop again right as you land to go faster'); const last = Math.floor(l.length * 3 / r.waves.len - 0.5); for (let k = 0; k <= last; k++) { const c = l[crest(k)]; if (k < last) L.coins.push(over([c[0], c[2]], 2.6), ...[-1, 1].map(o => { const q = l[crest(k) + o]; return over([q[0], q[2]], 2.4); })); else star('Rollers', over([c[0], c[2]], 4.1)); } }

  // A clearing ringed by trees, with one way in.
  { const g = GROVE, inn = at(102, 123); trail([at(98, 112), inn, g.p], 4); star('Hidden grove', over(g.p, 1.5)); hint(at(97, 110), 'Something is behind those trees...'); g.gate = Math.atan2(inn[1] - g.p[1], inn[0] - g.p[0]); }

  // The lookout, and the trail along the rim back to the start.
  { const l = lanes[5].line; trail(lane(l, 5, 22), 5); star('Lookout', over(at(150, 125.5), 1.6)); flag(at(155, 126.5), 247); trail([at(151, 116), at(153, 80)], 5); trail(lane(l, 32, l.length - 5), 6); }

  // A fallen giant: one huge log from the terrace to the foot of the tree.
  { const a = at(278, 103), b = at(278, 50), ya = ground(...a) + 0.12, yb = ground(...b) + 0.12, len = 53; line(a[0], a[1], ya, 98, len, 5.6, 'log', t => (yb - ya) * t); for (let u = 4; u < len - 2; u += 4) if (Math.abs(u - 26) > 3) { const t = u / len; L.coins.push([lerp(a[0], b[0], t), lerp(ya, yb, t) + 1.1, lerp(a[1], b[1], t)]); } star('Fallen giant', [lerp(a[0], b[0], 0.5), (ya + yb) / 2 + 4, lerp(a[1], b[1], 0.5)]); hint(at(274, 111), 'The log is a shortcut to the tree'); }

  // Round and round the giant tree.
  { const a0 = 335 * RAD, r = 10.5, len = 255 * RAD * r, y = MOUND.h; add({ kind: 'arc', x: Math.cos(a0) * r, y, z: Math.sin(a0) * r, cx: 0, cz: 0, r, sgn: 1, a0, len, hw: 2.7, f: t => 6.5 * smooth(-0.15, 1.1, t) - 6.5 * smooth(-0.15, 1.1, 0), look: 'wood', bumpy: true, th: 7 });
    const p = L.pieces[L.pieces.length - 1]; for (let u = 4; u < len - 6; u += 4) { const q = pointOn(p, u); L.coins.push([q[0], q[1] + 1.1, q[2]]); } const q = pointOn(p, len - 3); star('Big tree', [q[0], q[1] + 1.5, q[2]]); hint(at(310, 24), 'Ride up around the big tree'); }
  add({ kind: 'disc', x: 0, y: 46, z: 0, r: TRUNK, th: 40, look: 'tree' });
  { const n = main.length, a = main[n - 6], b = main[n - 5]; L.finish = { x: a[0], y: ground(a[0], a[2]), z: a[2], h: Math.atan2(b[2] - a[2], b[0] - a[0]) }; }

  plant(L, lanes, gully, lake, [[LEAP.from, leapAt(190), 10], [at(278, 112), at(278, 40), 9], [at(150, 126), at(154, 70), 8], [at(97, 104), at(104, 124), 7], [at(292, 138), at(312, 128), 14]]); indexPieces(L);
  L.extra = giant; return L;
}

function shape(L, lanes, gully, lake, shelf) {
  const x0 = -EDGE - 30, nx = Math.ceil((EDGE + 30) * 2 / CELL), nz = nx, z0 = x0, H = new Float32Array((nx + 1) * (nz + 1)), D = new Float32Array(H.length), P = new Float32Array(H.length), flats = [...FLATS, shelf];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * CELL, z = z0 + j * CELL, k = j * (nx + 1) + i, r = Math.hypot(x, z), e = r - EDGE; let y = wild(x, z), pd = 60;
    for (const [fx, fz, fy, fr, b] of flats) y = lerp(fy, y, smooth(fr, fr + b, Math.hypot(x - fx, z - fz)));
    if (r > 90) { nearest(gully, x, z); const t = near.d / GULLY.half; if (t < 1.8) y = lerp(near.y + GULLY.high * Math.min(t, 1.15) ** 2, y, smooth(1, 1.8, t)); }
    for (let q = lanes.length - 1; q >= 0; q--) { const l = lanes[q]; nearest(l.line, x, z); const d = near.d - l.hw; y = lerp(near.y, y, smooth(0.8, l.blend, d)); if (l.dirt) pd = Math.min(pd, d); }
    y = lerp(Math.min(y, WATER - 1.6), y, smooth(-1, 2.2, Math.hypot(x - lake.x, z - lake.z) - lake.r));
    if (e > 0) y += Math.min(32, 1.4 * Math.max(0, e - 1.5)) + 2 * Math.sin(x * 0.2) * Math.sin(z * 0.23) * smooth(4, 12, e);
    H[k] = y; P[k] = pd; D[k] = e > 27 ? 60 : clamp(pd, 0, 15);
  }
  L.land = { x0, z0, nx, nz, H, D, P, cell: CELL };
}

// Trees stand in clumps with open grass between them, well back from every lane.
function plant(L, lanes, gully, lake, clear) {
  const r = rng(23), g = L.land, solid = L.pieces.filter(p => p.look !== 'tree');
  const put = (x, z, s, kind) => L.trees.push({ x, y: landAt(g, x, z), z, s, kind, turn: r() * 6 });
  for (let i = 0; i < 26; i++) { const a = GROVE.gate + 0.42 + (i / 25) * (Math.PI * 2 - 0.84), d = GROVE.r + 4 + (i % 2) * 2.5; put(GROVE.p[0] + Math.cos(a) * d, GROVE.p[1] + Math.sin(a) * d, 1.35 + r() * 0.3, 'pine'); }
  const ok = (x, z, e) => {
    if (e < -8 && (Math.hypot(x, z) < 40 || nearest(gully, x, z).d < GULLY.half + 3)) return false;
    if (lanes.some(l => nearest(l.line, x, z).d < l.hw + 5) || Math.hypot(x - lake.x, z - lake.z) < lake.r + 8 || Math.hypot(x - GROVE.p[0], z - GROVE.p[1]) < GROVE.r + 9) return false;
    if (clear.some(c => segDist(x, z, c[0], c[1]) < c[2]) || solid.some(p => Math.hypot(p.x - x, p.z - z) < 12 || along(p, x, z) >= 0)) return false;
    return !L.trees.some(t => Math.hypot(t.x - x, t.z - z) < 4);
  };
  for (let n = 0; n < 15000 && L.trees.length < 560; n++) {
    const a = r() * 360, d = Math.sqrt(r()) * (EDGE + 18), [x, z] = at(a, d), e = d - EDGE, clump = Math.sin(x * 0.075 + 1) + Math.sin(z * 0.08 + Math.sin(x * 0.03) * 2);
    if ((e < -9 && clump < 0.55) || !ok(x, z, e)) continue;
    put(x, z, 1.05 + r() * 0.8, r() < 0.6 ? 'pine' : 'round');
  }
  thinTrees(L);
  for (const t of L.trees) L.pieces.push({ kind: 'disc', x: t.x, y: t.y + 5, z: t.z, r: 0.3 * t.s, th: 6, look: 'tree' });
}

// The giant tree itself: a flared trunk, big branches and a crown you can see from anywhere in the valley.
function giant(chunk, M, PAL, blob) {
  const m = chunk(0, 0), n = 12, ring = (y, r) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2, k = r * (1 + 0.1 * Math.cos(a * 5) * (y < 12 ? 1 : 0.4)); return [Math.cos(a) * k, y, Math.sin(a) * k]; });
  const rings = [[7.2, 6], [9, 4.9], [12, 4.3], [20, 3.9], [30, 3.4], [44, 1.6]].map(([y, r]) => ring(y, r));
  for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) m.quad(rings[k - 1][i], rings[k][i], rings[k][i + 1], rings[k - 1][i + 1], PAL.trunk, i % 2 ? 1.08 : 0.94);
  const r = rng(5), crown = [[0, 47, 0, 11], [0, 38, 0, 12]];
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + r() * 0.4, d = 10 + r() * 3, y = 30 + (i % 3) * 3.5, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 0.7;
    const s = [Math.cos(a) * 2, y - 8, Math.sin(a) * 2], e = [x, y, z], sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    for (const [p, q] of [[[sx, 0, sz], [0, w * 1.5, 0]], [[0, w * 1.5, 0], [-sx, 0, -sz]], [[-sx, 0, -sz], [0, -w * 1.5, 0]], [[0, -w * 1.5, 0], [sx, 0, sz]]]) { const A = s.map((v, k) => v + p[k]), B = s.map((v, k) => v + q[k]), C = e.map((v, k) => v + q[k]), E = e.map((v, k) => v + p[k]); m.quad(A, B, C, E, PAL.trunk, 0.98); }
    crown.push([x, y + 3, z, 7 + r() * 2]); }
  for (const [x, y, z, s] of crown) m.geo(blob, PAL.round[Math.floor(r() * 3)], M(x, y, z, s, s * 0.78, s, r(), r() * 6, 0), 0.9 + (y - 30) * 0.012);
}

// Same rules as the open forest, with this valley's round edge.
const FENCE = 17;
export class BigTreeSim extends OpenSim {
  fence() {
    const d = Math.hypot(this.x, this.z), e = d - EDGE; if (e <= FENCE || this.mode === 'crash') return;
    const nx = this.x / d, nz = this.z / d; this.x -= nx * (e - FENCE); this.z -= nz * (e - FENCE);
    const out = this.vx * nx + this.vz * nz; if (out > 0) { this.vx -= nx * out; this.vz -= nz * out; }
    const go = this.vx * Math.cos(this.h) + this.vz * Math.sin(this.h); if (Math.abs(go) < Math.abs(this.v)) this.v = go;
    if (this.ground) { this.under(this.x, this.z, this.y + 1); this.y = this.hit + R; }
  }
}
