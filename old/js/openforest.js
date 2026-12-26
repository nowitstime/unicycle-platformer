// The open forest: one valley to explore. A dirt path runs from the start to the arch, and most stars are off it.
// Distances are metres. x runs along the valley (start is low x, summit is high x), z goes right from the start.
// Everything placed by hand is in the lists below, so a jump can be moved or resized in one line.
import { thinTrees, landAt, rng, indexPieces, pointOn, along, topAt } from './level.js';
import { Sim, R } from './sim.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeF = t => (1 - Math.cos(Math.PI * t)) / 2, wave = (a, b) => Math.sin(a * 0.07 + Math.sin(b * 0.05) * 1.4) + Math.sin(b * 0.08 + 1.7 + Math.sin(a * 0.04));

// ---- The map
const EDGE = { x0: -8, x1: 264, z0: -104, z1: 120, r: 34 };          // past this the ground turns into cliffs
const PATH = [[2, 8], [24, 8], [44, 2], [62, -10], [78, -28], [92, -39, 0.4], [100, -40, 0.4], [126, -40, 0.4], [136, -38, 0.6], [156, -22], [163, 2], [159, 28], [174, 49], [200, 56], [226, 45], [237, 22, 5.6], [236, -6, 7.6], [230, -32, 10.6], [219, -56, 13.4], [209, -68, 13.4], [195, -84, 13.4], [186, -95, 13.4]];
const PATH_W = 3.4;                                                  // half width
const WATER = -2, LAKE = { x: 112, z: 78, r: 22 }, ISLE = { x: 112, z: 78, r: 6.5, y: 0 };
const RIVER = [[[103, -128], [115, -20]], [[115, -20], [112, 64]]], RIVER_HALF = 5.2;
const HILL = { x: 45, z: -68, r: 35, h: 7.5 }, MESA = { x: 204, z: -73, top: 25, r: 50, y: 13.4 }, BOWL = { x: 188, z: 90, r: 17, depth: 4.8, lip: 1.4 };
const HOLLOW = { x: 27, z: 74, r: 36, h: 10, half: 3.2, end: 6.5, line: [[50, 34], [41, 48], [26, 53], [17, 66], [22, 80], [33, 84]] };
// Ground made level under the hand-built spots: x, z, height, flat radius.
const FLATS = [[94, -72, 0, 9], [124, -78, 0, 13], [100, 18, 0, 6], [127, 18, 0, 6], [86, 78, 0, 5], [138, 78, 0, 8], [172, 8, 3, 7], [185, 8, 3, 9], [198, 8, 3, 9], [212, 8, 3, 7], [243, 12, 6.8, 5], [252, 0, 7, 8], [250, -16, 7, 8], [10, 8, 0, 12]];
// Lines that stay free of trees, so every jump has a run-up and a landing: from, to, half width.
const CLEAR = [[[50, -18], [45, -100], 9], [[45, -68], [150, -78], 8], [[60, 0], [100, 18], 6], [[100, 18], [160, 14], 6], [[60, 6], [70, 70], 5], [[70, 78], [150, 78], 6], [[160, 8], [222, 8], 8], [[190, 50], [188, 112], 16], [[237, 22], [250, -20], 10], [[50, 5], [50, 36], 5], [[204, -73], [130, -78], 7]];

const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const lineDist = (x, z, pts) => { let d = 1e9; for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(x, z, pts[i - 1], pts[i])); return d; };
const edgeDist = (x, z) => { const cx = (EDGE.x0 + EDGE.x1) / 2, cz = (EDGE.z0 + EDGE.z1) / 2, a = Math.abs(x - cx) - (EDGE.x1 - cx - EDGE.r), b = Math.abs(z - cz) - (EDGE.z1 - cz - EDGE.r); return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - EDGE.r; };

// The land before the path, water and flat spots are pressed into it.
function wild(x, z) {
  let y = 0.55 * wave(x, z) + 0.12 * wave(x * 5, z * 5) + smooth(135, 235, x) * 4.6, d;
  d = Math.hypot(x - HILL.x, z - HILL.z); if (d < HILL.r) y = lerp(y, 0, easeF(1 - d / HILL.r)) + HILL.h * easeF(1 - d / HILL.r);
  d = Math.hypot(x - HOLLOW.x, z - HOLLOW.z); y += HOLLOW.h * (1 - smooth(HOLLOW.r - 15, HOLLOW.r, d));
  d = Math.hypot(x - MESA.x, z - MESA.z); y = lerp(MESA.y, y, smooth(MESA.top, MESA.r, d));
  d = Math.hypot(x - BOWL.x, z - BOWL.z); if (d < BOWL.r + 11) { const base = 3.4, t = d / BOWL.r; y = t < 1 ? base + BOWL.lip + BOWL.depth * (t * t - 1) : lerp(base + BOWL.lip, y, smooth(BOWL.r + 0.5, BOWL.r + 11, d));
    if (z < BOWL.z) y = lerp(Math.min(y, base + BOWL.lip - BOWL.depth + 0.21 * d), y, smooth(3, 7, Math.abs(x - BOWL.x))); }   // the gentle way in and out
  return y;
}

export function buildOpenForest() {
  const L = { id: 'open', name: 'Open forest', open: true, pieces: [], coins: [], stars: [], starNames: [], pads: [], checks: [], hints: [], route: [], rivers: [], trees: [], finish: null };
  const add = p => { p.th ??= 1.2; L.pieces.push(p); return p; };
  const line = (x, z, y, deg, len, w, look, f = () => 0, th = 1.2) => { const h = deg * Math.PI / 180; return add({ kind: 'line', x, y, z, h, cos: Math.cos(h), sin: Math.sin(h), len, hw: w / 2, f, look, th, bumpy: true }); };
  const rock = (x, z, r, top, th = top + 4, look = 'rock') => add({ kind: 'disc', x, y: top, z, r, th, look });
  const ramp = (x, z, y, deg, len, rise, w) => line(x, z, y, deg, len, w, 'wood', t => rise * t * t, rise + 0.6);
  const pad = (x, z, y, power) => L.pads.push({ x, y, z, power });
  const star = (name, x, y, z) => { L.stars.push([x, y, z]); L.starNames.push(name); };
  for (const [a, b] of RIVER) { const h = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]); L.rivers.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, h, cos: Math.cos(h), sin: Math.sin(h), half: RIVER_HALF, y: WATER, span: l / 2 + 3 }); }
  L.rivers.push({ x: LAKE.x, z: LAKE.z, h: 0, cos: 1, sin: 0, half: LAKE.r, y: WATER, span: LAKE.r + 2 });

  layPath(L); shape(L);
  const g = L.land, ground = (x, z) => landAt(g, x, z);
  const deck = (x, z) => { let y = ground(x, z); for (const p of L.pieces) { const u = along(p, x, z); if (u >= 0) y = Math.max(y, topAt(p, u)); } return y; };   // the top of a bridge or stone, if there is one: build those before their coins
  const trail = (pts, step = 2.6, lift = 1.1) => { let left = step / 2; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; left < l; left += step) { const x = lerp(a[0], b[0], left / l), z = lerp(a[1], b[1], left / l); L.coins.push([x, deck(x, z) + lift, z]); } left -= l; } };
  const air = (x0, z0, y0, x1, z1, y1, arc, n) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; L.coins.push([lerp(x0, x1, t), lerp(y0, y1, t) + 4 * arc * t * (1 - t) + 1.2, lerp(z0, z1, t)]); } };
  const check = (x, z, deg) => L.checks.push({ x, y: ground(x, z), z, h: deg * Math.PI / 180 });
  const hint = (x, z, text) => L.hints.push({ x, y: ground(x, z), z, text });

  // On the path
  check(4, 8, 0); hint(5.5, 8, 'Tilt forward to roll'); hint(20, 8, 'Explore! 10 stars are hidden around the forest');
  L.route.forEach((q, i) => { if (i > 9 && i % 44 < 24 && i % 3 === 0 && i < L.route.length - 48 && !(q.p[0] > 98 && q.p[0] < 128 && q.p[2] < -30)) { const n = L.route[i + 1].p, dx = n[0] - q.p[0], dz = n[2] - q.p[2], w = 1.9 * Math.sin(i * 0.14); L.coins.push([q.p[0] - dz * w, q.p[1] + 1.1, q.p[2] + dx * w]); } });
  star('Up for a hop', 44, ground(44, 2) + 4.4, 2); hint(34, 5, 'Tap to jump. Hold to go higher');
  check(74, -23, -52); check(134, -38.5, 10); check(161.5, 14, 95); check(205, 55, -5); check(236, 0, -92);
  line(102, -40, 0.42, 0, 22, 5.5, 'wood', () => 0, 0.7); trail([[104, -40], [122, -40]]);

  // Lookout hill, then roll off it and leap the river.
  trail([[49, -26], [47, -46], [45, -63]]); star('Lookout hill', 45, ground(45, -68) + 1.4, -68); check(45, -73, -2); hint(49, -30, 'Steep! Bring some speed');
  hint(52, -69, 'Roll down and leap the river'); trail([[56, -69], [82, -72]]); ramp(93.5, -72.6, ground(93.5, -72.6), -4, 8, 2.3, 5.5); star('River leap', 108.6, 7.5, -73.6); air(102, -73.2, 2.3, 119, -74.6, 0, 5.2, 6);

  // The log bridge
  trail([[68, 4], [84, 14], [100, 18]]); line(103, 18, 0.15, 0, 22, 1.9, 'log'); star('Log bridge', 114, 1.75, 18); trail([[128, 18], [146, 16]]); hint(97, 18, 'Steady... stay on the log');

  // The island: stones out, big mushroom back.
  trail([[66, 34], [72, 62], [85, 78]]); rock(92.6, 78, 2.3, 0, 5); rock(99.6, 78, 2.3, 0.15, 5); star('Island', 110, 1.5, 78); pad(115.5, 78, 0, 25); air(117, 78, 0, 137, 78, 0, 11.5, 9); hint(83, 78, 'Small hops across the stones'); check(80, 74, 45);

  // The hidden hollow
  trail(HOLLOW.line.slice(1)); star('Hidden hollow', 33, ground(33, 84) + 1.3, 84); rock(48, 48.2, 2.2, 3); rock(37, 40.5, 1.8, 2.2);

  // Mushrooms up to the giant stump
  trail([[164, 8], [171, 8]]); pad(173, 8, 3, 17); rock(185, 8, 3.2, 7, 8); pad(185, 8, 7, 18.5); rock(198.4, 8, 5, 12, 13, 'stump'); star('Giant stump', 199.5, 13.4, 8); air(174, 8, 3, 184, 8, 7, 5, 5); air(186, 8, 7, 197, 8, 12, 5.5, 5); hint(166, 8, 'Mushrooms are bouncy. Go gently');

  // The bowl: drop in, fly out.
  { const { x, z, r } = BOWL; trail([[190, 62], [x, z], [x, z + r - 2]]); star('Out of the bowl', x, ground(x, z + r) + 4.2, z + r + 1.5); check(192, 61, 98); hint(192, 65, 'Drop in, jump at the far lip'); }

  // Boulder steps
  rock(246, 6, 3.3, 8.4); rock(252, -2.5, 3.2, 10); rock(253.5, -12.5, 3.2, 11.6); rock(248, -24, 5, 13.2, 12); star('Boulder steps', 247.4, 14.7, -25.5); L.coins.push([246, 9.7, 6], [252, 11.3, -2.5], [253.5, 12.9, -12.5]);

  // Summit: one last ramp in front of the arch.
  { const a = Math.atan2(-16, -14), c = Math.cos(a), s = Math.sin(a), x = 217, z = -59, y = MESA.y; check(222, -50, -122); hint(224, -44, 'Last ramp! Hold for a big jump');
    const p = ramp(x, z, y - 0.02, a * 180 / Math.PI, 8, 2.4, 5.5), e = pointOn(p, 8); star('Summit jump', e[0] + c * 6, y + 6.6, e[2] + s * 6); air(e[0], e[2], e[1], e[0] + c * 13, e[2] + s * 13, y, 2.6, 6); L.finish = { x: x + c * 32, y, z: z + s * 32, h: a }; }

  plant(L); indexPieces(L);
  // The waterfall that feeds the river, and stones around it.
  L.extra = (chunk, M, PAL, geo) => { const n = 5; for (let i = 0; i < n; i++) { const w = 9.5 / n, x = 99.2 + i * w, m = chunk(104, -113); m.quad([x, WATER, -109.5], [x + w, WATER, -109.5], [x + w * 0.95, 19, -121], [x + w * 0.05, 19, -121], i % 2 ? PAL.foam : PAL.water, 1.05); }
    for (const [x, z, s] of [[97.5, -110, 2.6], [110.8, -110.5, 2.9], [98, -114, 3.4], [111, -115, 3.6], [101, -108.6, 1.1], [107.5, -108.8, 1.3]]) chunk(x, z).geo(geo, PAL.rock, M(x, WATER + s * 0.4, z, s, s * 1.2, s, 0.2, x)); };
  return L;
}

function layPath(L) {
  const P = PATH, n = P.length, pts = [], h = P.map(p => p[2] ?? wild(p[0], p[1]));
  for (let i = 0; i < n - 1; i++) { const a = Math.max(0, i - 1), d = Math.min(n - 1, i + 2), m = 24;
    for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t, f = (u, v, w, q) => 0.5 * (2 * v + (w - u) * t + (2 * u - 5 * v + 4 * w - q) * t2 + (3 * v - u - 3 * w + q) * t3); pts.push([f(P[a][0], P[i][0], P[i + 1][0], P[d][0]), lerp(h[i], h[i + 1], easeF(t)), f(P[a][1], P[i][1], P[i + 1][1], P[d][1])]); } }
  let need = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]); for (; need <= l; need += 1) { const t = need / l, p = [0, 1, 2].map(k => lerp(a[k], b[k], t)); L.route.push({ p, g: p[1], hw: PATH_W, spd: 10 }); } need -= l; }
  const ys = L.route.map(r => r.p[1]); L.route.forEach((r, i) => { let s = 0, c = 0; for (let k = -6; k <= 6; k++) if (ys[i + k] !== undefined) { s += ys[i + k]; c++; } r.p[1] = r.g = s / c; });
}

const CELL = 1.6;
function shape(L) {
  const x0 = EDGE.x0 - 30, z0 = EDGE.z0 - 30, nx = Math.ceil((EDGE.x1 + 30 - x0) / CELL), nz = Math.ceil((EDGE.z1 + 30 - z0) / CELL), H = new Float32Array((nx + 1) * (nz + 1)), D = new Float32Array(H.length), P = new Float32Array(H.length);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * CELL, z = z0 + j * CELL, k = j * (nx + 1) + i, e = edgeDist(x, z);
    let y = wild(x, z), bd = 1e9, bi = 0;
    for (let q = 0; q < L.route.length; q++) { const p = L.route[q].p, d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < bd) { bd = d; bi = q; } }
    const pd = Math.sqrt(bd) - PATH_W; y = lerp(L.route[bi].g, y, smooth(0.5, 9, pd));
    for (const [fx, fz, fy, r] of FLATS) y = lerp(fy, y, smooth(r, r + 7, Math.hypot(x - fx, z - fz)));
    // The gully through the hollow's rocks
    const hd = Math.min(lineDist(x, z, HOLLOW.line) - HOLLOW.half, Math.hypot(x - 33, z - 84) - HOLLOW.end); y = lerp(Math.min(y, 0.2), y, smooth(0, 2.6, hd));
    if (e > 0) y += Math.min(34, 1.45 * Math.max(0, e - 1.5) + 0.8 * wave(x * 3, z * 3) * smooth(3, 12, e));
    const wet = Math.min(...RIVER.map(([a, b]) => segDist(x, z, a, b) - RIVER_HALF), Math.hypot(x - LAKE.x, z - LAKE.z) - LAKE.r), isle = Math.hypot(x - ISLE.x, z - ISLE.z);
    if (z > -112) y = lerp(Math.min(y, WATER - 1.6), y, smooth(-1, 2.2, wet));
    if (isle < ISLE.r + 3.5) y = lerp(ISLE.y, WATER - 1.6, smooth(ISLE.r - 0.8, ISLE.r + 2.4, isle));
    H[k] = y; P[k] = pd; D[k] = e > 27 ? 60 : Math.max(0, Math.min(pd, 15));
  }
  L.land = { x0, z0, nx, nz, H, D, P, cell: CELL };
}

function plant(L) {
  const r = rng(11), g = L.land, starts = L.pieces.length;
  const ok = (x, z, gap) => {
    const k = Math.round((z - g.z0) / CELL) * (g.nx + 1) + Math.round((x - g.x0) / CELL), y = landAt(g, x, z), hy = Math.abs(landAt(g, x + 1, z) - y) + Math.abs(landAt(g, x, z + 1) - y);
    if (y < -0.9 || g.P[k] < gap || hy > 1.5 || edgeDist(x, z) > 22) return false;
    if (CLEAR.some(c => segDist(x, z, c[0], c[1]) < c[2]) || lineDist(x, z, HOLLOW.line) < 5.5 || Math.hypot(x - 33, z - 84) < 9 || Math.hypot(x - BOWL.x, z - BOWL.z) < BOWL.r + 5 || Math.hypot(x - ISLE.x, z - ISLE.z) < ISLE.r + 4) return false;
    for (let i = 0; i < starts; i++) { const p = L.pieces[i]; if (p.kind === 'disc' && Math.hypot(p.x - x, p.z - z) < p.r + 4) return false; }
    if (L.coins.some(c => Math.hypot(c[0] - x, c[2] - z) < 4.5) || L.checks.some(c => Math.hypot(c.x - x, c.z - z) < 7)) return false;
    return !L.trees.some(t => Math.hypot(t.x - x, t.z - z) < 3.4);
  };
  for (let n = 0; n < 16000 && L.trees.length < 640; n++) {
    const x = EDGE.x0 - 20 + r() * (EDGE.x1 - EDGE.x0 + 40), z = EDGE.z0 - 20 + r() * (EDGE.z1 - EDGE.z0 + 40);
    // Thick woods and open glades, by a slow noise. The rim is always wooded.
    const thick = 0.5 + 0.3 * wave(x * 1.3 + 9, z * 1.3), e = edgeDist(x, z); if (r() > (e > -8 ? 0.8 : clamp(thick, 0.05, 0.8)) || !ok(x, z, 2.4)) continue;
    const s = 0.85 + r() * 0.85; L.trees.push({ x, y: landAt(g, x, z), z, s, kind: r() < (x > 130 ? 0.85 : 0.5) ? 'pine' : 'round', turn: r() * 6 });
  }
  for (let n = 0, c = 0; n < 900 && c < 14; n++) { const x = r() * 256, z = -96 + r() * 208; if (!ok(x, z, 7)) continue; const y = landAt(g, x, z), s = 1.9 + r() * 1.1; L.pieces.push({ kind: 'disc', x, y: y + 0.9 + s * 0.4, z, r: s, th: 4, look: 'rock' }); /* boulders only: nothing low enough to trip on */ c++; }
  thinTrees(L);
  for (const t of L.trees) L.pieces.push({ kind: 'disc', x: t.x, y: t.y + 5, z: t.z, r: 0.3 * t.s, th: 6, look: 'tree' });
}

// Same riding, different rules: flags count in any order, a fall puts you back a few metres instead of at the last flag,
// and riding off the path is not slower.
const MEADOW = { look: 'grass', land: false };
export class OpenSim extends Sim {
  reset() { this.spots = []; this.spotT = 0; this.lastFall = -99; this.finished = false; this.seen = new Uint8Array(this.level.checks.length); this.seen[0] = 1; super.reset(); }
  under(x, z, y) { const p = super.under(x, z, y); return p && p.land ? MEADOW : p; }
  step(input, dt) {
    const down = this.mode === 'crash'; this.recover = down;
    super.step(input, dt); this.recover = false; this.fence();
    if (!down && this.mode === 'crash') { this.quick = this.clock - this.lastFall < 5; this.lastFall = this.clock; }
    if (this.mode !== 'ride') return;
    // Remember calm, level places to come back to.
    this.spotT -= dt; if (this.spotT > 0 || !this.ground || this.ground.look === 'log' || this.ground.look === 'wood') return;
    if (Math.abs(this.slope) < 0.3 && Math.abs(this.lean) < 0.6 && this.safe < 0 && !this.nearDrop()) { this.spotT = 0.5; this.spots.push({ x: this.x, y: this.y - R, z: this.z, h: this.h, t: this.clock }); if (this.spots.length > 12) this.spots.shift(); }
  }
  // Nobody gets over the cliffs: high up on them, anything still heading outward stops and slides back in.
  fence() {
    const e = edgeDist(this.x, this.z); if (e <= FENCE || this.mode === 'crash') return;
    let nx = edgeDist(this.x + 0.1, this.z) - e, nz = edgeDist(this.x, this.z + 0.1) - e; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    this.x -= nx * (e - FENCE); this.z -= nz * (e - FENCE);
    const out = this.vx * nx + this.vz * nz; if (out > 0) { this.vx -= nx * out; this.vz -= nz * out; }
    const along = this.vx * Math.cos(this.h) + this.vz * Math.sin(this.h); if (Math.abs(along) < Math.abs(this.v)) this.v = along;
    if (this.ground) { this.under(this.x, this.z, this.y + 1); this.y = this.hit + R; }
  }
  nearDrop() { for (let a = 0; a < 8; a++) { this.under(this.x + Math.cos(a * 0.785) * 2.5, this.z + Math.sin(a * 0.785) * 2.5, this.y + 1); if (this.hit < this.y - R - 1.6) return true; } return false; }
  // The spot from a moment before the fall. Falling again straight away sends you to the last flag.
  place(c, v) {
    if (this.recover && !this.quick) { const now = this.lastFall; for (let i = this.spots.length - 1; i >= 0; i--) if (now - this.spots[i].t > 1.4) { c = this.spots[i]; break; } }
    this.spots = []; this.flew = false; this.past = undefined; super.place(c, v);
  }
  collect() {
    const L = this.level, f = L.finish, keep = L.checks; let got = -1;
    L.checks = NONE; if (this.finished) L.finish = FAR;                 // the shared rules handle coins, stars and the arch
    super.collect(); L.checks = keep; L.finish = f;
    // Flying through or over the arch counts too, once you land upright.
    const past = (this.x - f.x) * Math.cos(f.h) + (this.z - f.z) * Math.sin(f.h), side = Math.abs((this.z - f.z) * Math.cos(f.h) - (this.x - f.x) * Math.sin(f.h));
    if (this.past < 0 && past >= 0 && past < 2 && side < 7 && this.y > f.y - 1 && this.y < f.y + 12) this.flew = true;
    this.past = past; if (this.flew && this.ground && this.mode === 'ride' && !this.finished) { this.mode = 'done'; this.emit('finish'); }
    if (this.mode === 'done') this.finished = true;
    if (!this.ground || this.mode !== 'ride') return;
    keep.forEach((q, i) => { if (i !== this.check && Math.hypot(this.x - q.x, this.z - q.z) < 6 && Math.abs(this.y - q.y) < 3) got = i; });
    if (got >= 0) { this.check = got; if (!this.seen[got]) { this.seen[got] = 1; this.emit('check', { i: got }); } }
  }
}
const FENCE = 18, NONE = [], FAR = { x: 1e6, y: 0, z: 1e6, h: 0 };
