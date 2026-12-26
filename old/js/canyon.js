// Echo canyon: a horseshoe canyon around a flat-topped mesa. The third level, built from what the first two got wrong.
// Rules it follows: a pale stone slab always means "bounce here" and is used for nothing else. The easy way asks for a few honest jumps.
// Faster lines leave it in plain sight, each a short run of linked moves, and each move has a place only it is good for:
// drop-off or wide gap = front flip, tall ledge after a lip = backflip, row of humps = hops, pale slab = wall bounce.
// Miss a line and you land on the easy way. Coins show how a line starts and then stop.
//
// x runs from the start toward the finish side, z to the right of the start, y up. Metres. Angles are degrees, 0 = +x, 90 = +z.
// Every flag is also a run-up: falling, or tapping Retry, puts you back at the last one, rolling at its speed.
import { landAt, rng, indexPieces, pointOn, along } from './level.js';
import { OpenSim } from './openforest.js';
import { R } from './sim.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, RAD = Math.PI / 180;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- The map
const CELL = 2, RIM = 24, MESA = 12;
// The canyon floor: x, z, height, half width.
const FLOOR = [[-26, 0, 26.6, 14], [-14, 0, 26.2, 14], [6, 0, 24, 14], [20, 0, 24, 14], [45, 0, 16.5, 13], [72, 0, 9.4, 12], [92, 0, 8.6, 12], [109, 5, 8.2, 12], [118, 20, 8, 12], [118, 40, 7.6, 11], [118, 60, 7, 12], [116, 84, 6.2, 14], [116, 104, 5.6, 14], [125, 118, 5.2, 13], [142, 124, 4.6, 12], [163, 128, 4, 11], [186, 139, 3.6, 10], [212, 145, 3.4, 10], [236, 138, 3, 11], [258, 127, 2.6, 12], [277, 116, 2.2, 12], [288, 102, 1.9, 12], [290, 84, 1.5, 12], [290, 62, 0.8, 12], [290, 38, -1.5, 12], [290, 10, -3, 12], [290, -16, -3, 13], [290, -44, -3, 13]];
// The easy way, painted on the floor. It keeps clear of the high shelf.
const PATH = [[-22, -6], [-10, -5], [2, 0], [16, 6], [45, 6], [72, 3], [92, 0], [109, 5], [117.5, 19], [119, 40], [121, 62], [122, 84], [122, 104], [128, 117], [143, 124], [163, 128], [186, 139], [212, 145], [236, 138], [258, 127], [277, 116], [287.5, 102], [290, 84], [290, 62], [290, 38], [290, 10], [290, -30]];
const PATH_W = 4;
// Lanes cut into the rock: points [x, z, height], half width, how far the ground takes to blend back.
const LANES = [
  { pts: [[150, 121, 4.4], [170, 118, 3.7], [204, 118, 3.5], [204, 111, 3.5]], hw: 4, blend: 2.5 },                                          // into the slot
  { pts: [[204, 100, 7.4], [204, 84, 7.4]], hw: 4, blend: 2.5 },                                                                             // its second floor
  { pts: [[244, 130, 2.9], [241, 119, 5], [234, 101, 11], [231, 94, 12]], hw: 4, blend: 6 },                                               // the slow way up the mesa
  { pts: [[224, 84, 12], [240, 84, 11.4], [256, 84, 10.6]], hw: 6, blend: 7, waves: { from: 0, to: 24, len: 12, amp: 1.1 } },       // humps across the mesa
];
export const LEAP = { lip: 270, far: 300, y: 3.6, z: 84 };          // the long leap over the last stretch: where it leaves the mesa, where the shelf over there begins
const DOWN = { pts: [[LEAP.far + 15.5, 82, LEAP.y - 1], [LEAP.far + 15, 70, 1.6], [LEAP.far + 8, 48, -0.8], [296, 27, -2.2], [291, 12, -3]], hw: 4.5, blend: 6 };
export const SHELF = { x: 108.5, z0: 84, z1: 112, up: 7.4, lip: 73 };          // the high shelf, for backflips
export const STONE = { x: 158, z: 62, r: 5, up: 6.9, lip: 174 };                // the same idea again, up on the mesa
export const DROP = { x: 26, z: -6 };                                 // the drop-off straight ahead of the start
// gap is half the jump from bank to bank. Banks sit on the grid of the ground, so their edges stay crisp.
const CREEK = { x: 118, z: 40, half: 3, gap: 4, y: 5.4 }, POOL = { x: 290, z: 45, half: 4, gap: 5, y: -2.8 }, NOOK = { x: 134.5, z: 65, r: 5, y: 7.2 };
// The slabs: where a rider meets it, floor height, direction in, direction out, length, height.
export const SLABS = [
  { x: 124.5, z: -1, y: 8.2, from: 0, to: 88, len: 17, up: 10 },
  { x: SHELF.x, z: 125.5, y: 5.2, from: 90, to: 0, len: 17, up: 15 },
  { x: 204, z: 118, y: 3.5, from: 0, to: -90, len: 12, up: 10 },
  { x: 204, z: 84, y: 7.4, from: -90, to: 0, len: 12, up: 10 },
  { x: LEAP.far + 16, z: 84, y: LEAP.y - 1.5, from: 0, to: -90, len: 14, up: 9 },
];
const STEP = { x: 224, z: 142.2, deg: -15, up: 1.45, len: 15 };        // a rock step right across the easy way
const face = s => { const a = [Math.cos(s.to * RAD) - Math.cos(s.from * RAD), Math.sin(s.to * RAD) - Math.sin(s.from * RAD)], l = Math.hypot(...a); return [a[0] / l, a[1] / l]; };

// Points joined by a smooth curve, every 3 metres. All the numbers in a point are blended.
function trace(pts, waves) {
  const n = pts.length, fine = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)]; for (let k = 0; k < 20 + (i === n - 2); k++) fine.push(b.map((_, q) => q < 2 ? cr(a[q], b[q], c[q], d[q], k / 20) : lerp(b[q], c[q], k / 20))); }
  const out = []; let need = 0; for (let i = 1; i < fine.length; i++) { const a = fine[i - 1], b = fine[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; need <= l; need += 3) out.push(a.map((v, q) => lerp(v, b[q], need / l))); need -= l; }
  out.push([...fine[fine.length - 1]]);
  const ys = out.map(p => p[2]); out.forEach((p, i) => { let q = 0, c = 0; for (let k = -2; k <= 2; k++) { q += ys[clamp(i + k, 0, ys.length - 1)]; c++; } p[2] = q / c; });
  if (waves) out.forEach((p, i) => { const u = i * 3 - waves.from; if (u > 0 && u < waves.to) p[2] += waves.amp * (1 - Math.cos(u / waves.len * 2 * Math.PI)) / 2; });
  return out;
}
const near = { d: 0, y: 0, w: 0 };
function nearest(line, x, z) {
  let bd = 1e9; near.y = near.w = 0;
  for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2; if (d < bd) { bd = d; near.y = lerp(a[2] ?? 0, b[2] ?? 0, t); near.w = lerp(a[3] ?? 0, b[3] ?? 0, t); } }
  near.d = Math.sqrt(bd); return near;
}
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const onMesa = (x, z) => x > 118 && x < 290 && z > 6 && z < 130;
// Straight ahead of the start the rim ends in a lip, a sheer drop and a long downhill to land on.
const dropAt = x => x < DROP.x ? 24 + 2.4 * smooth(6, -18, x) + 0.9 * clamp((x - DROP.x + 10) / 10, 0, 1) ** 2 : x < DROP.x + 2 ? lerp(24.9, 19, (x - DROP.x) / 2) : lerp(19, 9.3, smooth(0, 1, (x - DROP.x - 2) / 52) * 0.35 + clamp((x - DROP.x - 2) / 52, 0, 1) * 0.65);

const COLOURS = {
  skyTop: '#3f8fd6', skyMid: '#a5d0ea', skyLow: '#f6e6cd', skySun: '#fff3dc', fog: '#f0dcc2', sun: '#ffe6bd', grassA: '#dfa668', grassB: '#cc8a50', grassHigh: '#ebc07f',
  cliff: '#b65f3f', cliffLight: '#d58a5c', cliffDark: '#8f4531', dirtA: '#b9754a', dirtB: '#a8653f', dirtSide: '#c4714c', rock: '#b06a4c', rockTop: '#d89a6e',
  pine: ['#4f7a45', '#64894a', '#456f46'], round: ['#7f9f45', '#94ad4e', '#a9b557'], trunk: '#7d5238', water: '#2fb5c4', deep: '#1d8fae', shallow: '#7fd9d2', hillFar: '#d9b7a6', hillNear: '#cf9478', lightGround: '#c99a72',
};

export function buildCanyon() {
  const L = { id: 'canyon', name: 'Echo canyon', open: true, colours: COLOURS, pieces: [], coins: [], stars: [], starNames: [], pads: [], checks: [], hints: [], route: [], rivers: [], trees: [], cacti: [], finish: null };
  const add = p => { p.th ??= 1.2; L.pieces.push(p); return p; };
  const line = (x, z, y, deg, len, w, look, f = () => 0, th = 1.2) => { const h = deg * RAD; return add({ kind: 'line', x, y, z, h, cos: Math.cos(h), sin: Math.sin(h), len, hw: w / 2, f, look, th, bumpy: true }); };
  const rock = (x, z, r, top, th) => add({ kind: 'disc', x, y: top, z, r, th, look: 'rock' });
  for (const w of [CREEK, POOL]) L.rivers.push({ x: w.x, z: w.z, h: Math.PI / 2, cos: 0, sin: 1, half: w.half, y: w.y, span: 15 });
  const floor = trace(FLOOR), path = trace(PATH), lanes = [...LANES, DOWN].map(l => ({ ...l, line: trace(l.pts, l.waves) }));
  L.floor = floor; L.lanes = lanes; shape(L, floor, path, lanes);
  const ground = (x, z) => landAt(L.land, x, z), over = (x, z, lift) => [x, ground(x, z) + lift, z];
  for (let i = 1; i < path.length; i++) for (let k = 0; k < 3; k++) { const x = lerp(path[i - 1][0], path[i][0], k / 3), z = lerp(path[i - 1][1], path[i][1], k / 3); if (z < -12 && x > 200) break; L.route.push({ p: [x, ground(x, z), z], g: ground(x, z), hw: PATH_W, spd: 16 }); }

  // Coins every few metres along [x, z] points. They mark the start of a line and leave the rest to the rider.
  const trail = (pts, step = 4, lift = 1.1) => { let left = step / 2; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; left < l; left += step) L.coins.push(over(lerp(a[0], b[0], left / l), lerp(a[1], b[1], left / l), lift)); left -= l; } };
  const star = (name, x, y, z) => { L.stars.push([x, y, z]); L.starNames.push(name); };
  // A flag and run-up: speed you come back with, how near counts, and what to say after three falls from here.
  const run = (x, z, deg, v, r, tip, y) => L.checks.push({ x, y: y ?? ground(x, z), z, h: deg * RAD, v, r, tip });
  // Every slab, with its face where the rider meets it.
  for (const s of SLABS) { const n = face(s), dx = -n[1], dz = n[0], deg = Math.atan2(dz, dx) / RAD; line(s.x - n[0] * 0.6 - dx * s.len / 2, s.z - n[1] * 0.6 - dz * s.len / 2, s.y + s.up, deg, s.len, 1.2, 'wall', () => 0, s.up + 3); }

  // 1. The start looks straight over the edge at the balanced rock. The painted way goes round to the right.
  run(-12, DROP.z, 0, 9, 9, 'Lean forward and flip to fly further');
  L.hints.push({ x: -11, y: 26, z: DROP.z, text: 'Tilt forward to roll' });
  trail([[8, DROP.z], [22, DROP.z]], 4); for (const o of [-6.5, 6.5]) rock(DROP.x - 2, DROP.z + o, 1.1, 27.4, 5); star('Big drop', DROP.x + 34, 17.6, DROP.z);

  // 2. The first slab turns you round the corner. The star hangs above the way out.
  run(66, -2, 0, 15, 11, 'Jump at the pale slab, tap as you hit');
  trail([[78, -1], [108, -1]], 5); star('First echo', 124.5, 15.4, 7);

  // 3. Over the creek. Someone left one coin in front of the waterfall.
  run(119.5, 18, 90, 14, 10, 'Hold the jump to clear the water'); L.hints.push({ x: 119.5, y: 8, z: 18, text: 'Tap to jump. Hold to go higher' });
  star('Creek jump', 119, ground(119, 33) + 4.2, 40); L.coins.push(over(127.5, NOOK.z, 1.1)); for (const o of [-6, 6]) rock(130.5, NOOK.z + o, 1.7, 15.5, 10); star('Behind the falls', NOOK.x + 1, NOOK.y + 1.5, NOOK.z);

  // 4. The high shelf: a lip, a tall ledge, humps on top, then off the end at the next slab.
  run(SHELF.x + 2, 51, 90, 20, 7, 'Lean back and flip to go higher');
  { const y = ground(SHELF.x, SHELF.z0), top = y + SHELF.up; trail([[SHELF.x, 53], [SHELF.x, 64]], 4);
    line(SHELF.x, SHELF.lip - 6, ground(SHELF.x, SHELF.lip - 6) - 0.05, 90, 6, 8, 'dirt', t => 1.1 * t * t, 1.6);
    const p = line(SHELF.x, SHELF.z0, top, 90, SHELF.z1 - SHELF.z0, 9, 'dirt', t => t < 0.2 || t > 0.74 ? 0 : 0.7 * (1 - Math.cos((t - 0.2) / 0.27 * 2 * Math.PI)) / 2, SHELF.up + 2.5), q = pointOn(p, 13); star('High shelf', q[0], q[1] + 1.9, q[2]);
    run(SHELF.x, SHELF.z0 + 5, 90, 15, 5, 'Off the end, bounce off the pale slab', top); star('Corner kick', 118, top + 3.6, 125.5); }
  run(120, 92, 90, 14, 6);

  // 5. The slot: the canyon splits. Two slabs climb it, floor by floor, up onto the mesa.
  run(158, 119.5, -3, 15, 5, 'Bounce off the slab, up onto the ledge');
  trail([[166, 118.5], [192, 118]], 5); line(204, 111, 7.5, -90, 24, 13, 'dirt', () => 0, 6); line(209, 84, 12, 0, 10, 15, 'dirt', () => 0, 6);
  run(204, 106, -90, 13, 5, 'Bounce off the slab, up onto the ledge', 7.5); star('Echo stairs', 207, 14.8, 84);

  // The easy way goes round the outside, over a step in the rock.
  run(172, 132, 25, 13, 7); run(200, 143.5, 5, 14, 8, 'Tap to jump up the step');
  { const y = ground(STEP.x, STEP.z); line(STEP.x, STEP.z, y + STEP.up, STEP.deg, STEP.len, 34, 'dirt', t => (ground(STEP.x + 14.4, STEP.z - 3.9) - 0.1 - y - STEP.up) * t, 4); }
  for (const [a, b] of [[117, 128], [142, 152], [172, 182], [192, 214], [262, 276], [292, 304], [318, 326], [376, 396]]) trail([a, b].flatMap((u, i) => i ? [] : L.route.slice(a, b).map(q => [q.p[0], q.p[2]])), 5);     // round the bends, so the easy way is never in doubt

  // 6. On the mesa: humps and the long leap one way, the balanced rock the other.
  run(217, 84, 0, 14, 6, 'Lean forward and flip to fly further'); trail([[224, 84], [246, 84]], 3.2, 1.6);
  { line(256, LEAP.z, 10.55, 0, LEAP.lip - 256, 9, 'dirt', t => 0.9 * t * t, 5); const far = line(LEAP.far, LEAP.z, LEAP.y, 0, 13, 18, 'dirt', t => -1.4 * t, 7), q = pointOn(far, 6); star('Long leap', q[0] - 1, q[1] + 3.4, q[2]); for (const o of [-6.5, 6.5]) rock(LEAP.lip - 3, LEAP.z + o, 1.2, 14.5, 6); }
  run(211, STONE.z, 180, 20, 7, 'Lean back and flip to go higher');
  line(STONE.lip + 6, STONE.z, MESA - 0.05, 180, 6, 8, 'dirt', t => 1.1 * t * t, 1.6); rock(STONE.x, STONE.z, STONE.r, MESA + STONE.up, STONE.up + 3); star('Balanced rock', STONE.x - 1, MESA + STONE.up + 1.7, STONE.z); trail([[202, STONE.z], [188, STONE.z]], 5);
  // The rock itself, seen from the start.
  { const [x, z] = [146, 46]; for (const [r, top, th] of [[6, 24, 14], [4.4, 31, 7.2], [2.6, 35, 4.2], [7, 42, 7.2]]) rock(x, z, r, top, th); }

  // 7. The last stretch: a pool to clear, then the arch between two pillars.
  run(259, 126.5, -30, 15, 9); run(290, 88, -90, 16, 9, 'Hold the jump to clear the water'); star('Pool jump', 290, 5.4, 45); trail([[290, 80], [290, 66]], 5);
  run(LEAP.far + 4, LEAP.z, 0, 12, 4, 'Bounce off the pale slab', LEAP.y - 0.4); L.checks[L.checks.length - 1].tall = 0.9; trail([[LEAP.far + 15.3, 74], [LEAP.far + 12, 60]], 5); run(290, 22, -90, 14, 8);
  for (const [x, r, top] of [[276, 4.5, 20], [304, 5, 26]]) { rock(x, -15, r, top - 7, top + 1); rock(x, -15, r * 0.7, top - 3, 4.5); rock(x, -15, r * 1.15, top, 3.4); }
  // Undersides for the capped rocks: x, z, cap, neck, where the cap starts, how far it tapers.
  L.caps = [[146, 46, 7, 2.6, 34.8, 2.4], [276, -15, 5.18, 3.15, 16.6, 1.5], [304, -15, 5.75, 3.5, 22.6, 1.5]];
  L.finish = { x: 290, y: ground(290, -14), z: -14, h: -Math.PI / 2 };

  for (const [x, z, name] of [[-12, DROP.z, 'Big drop'], [66, -2, 'First echo'], [119.5, 18, 'Creek jump'], [SHELF.x + 2, 51, 'High shelf'], [SHELF.x, SHELF.z0 + 5, 'Corner kick'], [158, 119.5, 'Echo stairs'], [204, 106, 'Echo stairs'], [217, 84, 'Long leap'], [211, STONE.z, 'Balanced rock'], [290, 88, 'Pool jump']]) L.checks.find(q => q.x === x && q.z === z).star = L.starNames.indexOf(name);
  plant(L, floor, lanes); indexPieces(L); L.extra = scenery; return L;
}

function shape(L, floor, path, lanes) {
  const x0 = -62, z0 = -62, nx = Math.ceil(418 / CELL), nz = Math.ceil(254 / CELL), H = new Float32Array((nx + 1) * (nz + 1)), D = new Float32Array(H.length), P = new Float32Array(H.length), O = new Float32Array(H.length);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * CELL, z = z0 + j * CELL, k = j * (nx + 1) + i, mesa = onMesa(x, z), roll = Math.sin(x * 0.09 + Math.sin(z * 0.07)) + Math.sin(z * 0.11 + 1.7);
    nearest(floor, x, z); const { y: fy, w } = near, d = near.d - w - 0.8 * Math.sin(x * 0.19 + z * 0.13);
    // Walls go up in two steps, like layers of rock. The mesa is lower than the outer rim.
    const top = mesa ? lerp(RIM, MESA, smooth(6, 14, z)) + 0.15 * roll + 4.5 * smooth(20, 9, d) * (x > 230 ? smooth(8, 18, Math.abs(z - LEAP.z)) : 1) : RIM + roll + 9 * smooth(12, 34, d), t = d / (mesa ? 5 : 9), climb = mesa ? smooth(0, 1, t) : t < 0.38 ? 0.5 * smooth(0, 0.38, t) : t < 0.62 ? 0.5 + 0.06 * (t - 0.38) / 0.24 : 0.56 + 0.44 * smooth(0.62, 1, t);
    let y = d < 0 ? fy + 1.1 * smooth(-4, 0, d) : lerp(fy + 1.1, Math.max(top, fy + 1.1), climb);
    if (x < 86 && d < 2) y = lerp(dropAt(x) + 1.1 * smooth(-3, 1, d), y, Math.max(smooth(-2, 1.5, z), smooth(76, 86, x)));
    for (const s of SLABS) { const n = face(s); y = lerp(s.y, y, smooth(s.len * 0.5, s.len * 0.5 + 3, Math.hypot(x - s.x - n[0] * 3, z - s.z - n[1] * 3))); }
    y = lerp(LEAP.y - 2.2, y, smooth(9, 13, Math.max(Math.abs(x - LEAP.far - 9), Math.abs(z - LEAP.z) - 1)));
    for (const l of lanes) { nearest(l.line, x, z); y = lerp(near.y, y, smooth(0.6, l.blend, near.d - l.hw)); }
    y = lerp(NOOK.y, y, smooth(0, 2.5, Math.min(Math.hypot(x - NOOK.x, z - NOOK.z) - NOOK.r, segDist(x, z, [122, NOOK.z], [NOOK.x, NOOK.z]) - 3.5)));
    for (const q of [CREEK, POOL]) if (Math.abs(x - q.x) < 14.5) y = lerp(Math.min(y, q.y - 1.5), y, smooth(q.gap - 1.8, q.gap - 0.1, Math.abs(z - q.z)));
    nearest(path, x, z); H[k] = y; P[k] = near.d - PATH_W; D[k] = !mesa && d > 40 && !(x > 100 && x < 310 && z < 20 && z > -44) ? 60 : clamp(Math.min(P[k], 15), 0, 15); O[k] = mesa ? -1 : x > 118 && x < 290 && z <= 6 ? Math.min(d, 8 - z) : d;
  }
  L.land = { x0, z0, nx, nz, H, D, P, O, cell: CELL };
}

// A few low trees where there is water, and cacti everywhere else. All of it stands well back from the riding lines.
function plant(L, floor, lanes) {
  const r = rng(31), solid = L.pieces.slice(), open = [[[214, STONE.z], [150, STONE.z], 9], [[214, 84], [270, 84], 11], [[231, 96], [222, 66], 7], [[270, 84], [320, 84], 14]];
  const ok = (x, z, gap) => { nearest(floor, x, z); const d = near.d - near.w; if (d < 9 || lanes.some(l => nearest(l.line, x, z).d < l.hw + gap) || open.some(o => segDist(x, z, o[0], o[1]) < o[2]) || Math.hypot(x - NOOK.x, z - NOOK.z) < 9) return false;
    if (!onMesa(x, z) && d > 30 || solid.some(p => p.kind === 'disc' ? Math.hypot(p.x - x, p.z - z) < p.r + 5 : along(p, x, z) >= 0 || Math.hypot(p.x - x, p.z - z) < 10)) return false; const y = landAt(L.land, x, z); if (Math.abs(landAt(L.land, x + 2, z) - y) + Math.abs(landAt(L.land, x, z + 2) - y) > 1.6) return false; return ![...L.trees, ...L.cacti].some(t => Math.hypot(t.x - x, t.z - z) < 6); };
  for (let n = 0; n < 9000 && L.trees.length + L.cacti.length < 190; n++) {
    const x = -30 + r() * 370, z = -50 + r() * 230; if (!ok(x, z, 7)) continue; const y = landAt(L.land, x, z), wet = Math.hypot(x - CREEK.x, z - CREEK.z) < 60 || Math.hypot(x - POOL.x, z - POOL.z) < 45;
    if (wet ? r() < 0.7 : r() < 0.25) L.trees.push({ x, y, z, s: 0.7 + r() * 0.5, kind: r() < 0.5 ? 'round' : 'pine', turn: r() * 6 }); else L.cacti.push({ x, y, z, s: 0.9 + r() * 0.7, turn: r() * 6 });
  }
  for (const t of L.trees) L.pieces.push({ kind: 'disc', x: t.x, y: t.y + 5, z: t.z, r: 0.3 * t.s, th: 6, look: 'tree' });
  for (const t of L.cacti) L.pieces.push({ kind: 'disc', x: t.x, y: t.y + 3.4 * t.s, z: t.z, r: 0.38 * t.s, th: 5, look: 'tree' });
}

// Things only this level has: cacti, the waterfall and a stone arch over the easy way.
function scenery(chunk, M, PAL, geo) {
  const L = this;
  for (const t of L.cacti) { const m = chunk(t.x, t.z), post = (dx, y, h, r, k) => { const x = t.x + Math.cos(t.turn) * dx * t.s, z = t.z + Math.sin(t.turn) * dx * t.s, n = 6; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, p = (q, v, w) => [x + Math.cos(q) * r * w * t.s, t.y + v * t.s, z + Math.sin(q) * r * w * t.s]; m.quad(p(a, y, 1), p(a, y + h, 1), p(b, y + h, 1), p(b, y, 1), '#5c9a50', k * (i % 2 ? 1.06 : 0.92)); m.tri(p(a, y + h, 1), [x, t.y + (y + h + r * 0.8) * t.s, z], p(b, y + h, 1), '#7db35c', k); } };
    post(0, -0.3, 3.3, 0.34, 1); post(0.75, 1.3, 1.2, 0.2, 1); post(0.4, 1.3, 0.3, 0.2, 0.9); post(-0.7, 1.7, 0.9, 0.18, 1); post(-0.36, 1.7, 0.3, 0.18, 0.9); }
  for (const [x, z, r1, r0, y, h] of L.caps) for (let i = 0, m = chunk(x, z); i < 9; i++) { const a = i / 9 * 6.2832, b = (i + 1) / 9 * 6.2832, p = (q, r, v) => [x + Math.cos(q) * r, v, z + Math.sin(q) * r]; m.quad(p(a, r1 * 1.1, y), p(b, r1 * 1.1, y), p(b, r0, y - h), p(a, r0, y - h), PAL.cliffDark, 0.85); }
  // The waterfall pours over a stone lintel in front of its nook.
  { const z0 = NOOK.z - 5, z1 = NOOK.z + 5, box = (x0, x1, y0, y1, za, zb, c) => { const m = chunk(x0, za), P = (a, b, d) => [a ? x1 : x0, b ? y1 : y0, d ? zb : za]; for (const [a, b, d, e, k] of [[[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0], 1], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1], 0.9], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0], 1.1], [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1], 0.7]]) m.quad(P(...a), P(...b), P(...d), P(...e), c, k); };
    box(129.2, 133, 13.4, 16.4, z0 - 1.6, z1 + 1.6, PAL.cliffLight); box(129, 130.4, 16.42, 16.5, z0 + 0.8, z1 - 0.8, PAL.water);
    const r = rng(8), sheet = (x, a, b, y0, y1, c, k) => { const m = chunk(129, a); m.quad([x, y0, a], [x, y0, b], [x, y1, b], [x, y1, a], c, k); m.quad([x, y1, a], [x, y1, b], [x, y0, b], [x, y0, a], c, k); };
    for (let y = 16.5; y > NOOK.y; y -= 1.6) sheet(128.95, z0, z1, y, Math.max(NOOK.y - 0.1, y - 1.6), PAL.water, 1.02 + (16.5 - y) * 0.035);
    for (let i = 0; i < 26; i++) { const a = z0 + 0.2 + r() * (z1 - z0 - 0.7), top = 16.5 - r() * 7; sheet(128.88 - r() * 0.05, a, a + 0.1 + r() * 0.25, top, Math.max(NOOK.y, top - 1.5 - r() * 4), r() < 0.5 ? PAL.foam : PAL.shallow, 1); }
    for (let i = 0; i < 14; i++) chunk(129, z0).geo(geo, '#ffffff', M(128.7 - r() * 0.7, NOOK.y + 0.05, z0 + r() * (z1 - z0), 0.5 + r() * 0.5, 0.3 + r() * 0.25, 0.5 + r() * 0.4, 0, r() * 3), 0.95); }
  // Slab faces stay pale whichever way they look, and carry the tyre marks of everyone who bounced there before.
  for (const s of SLABS) { const n = face(s), t = [-n[1], n[0]], m = chunk(s.x, s.z), k = 1.12 + 0.75 * (1 - Math.max(0, (-0.6 * n[0] - 0.45 * n[1]) / 0.75)), P = (u, y, d) => [s.x + n[0] * d + t[0] * u, s.y + y, s.z + n[1] * d + t[1] * u], w = s.len / 2, out = Math.cos(s.to * RAD) * t[0] + Math.sin(s.to * RAD) * t[1] > 0 ? 1 : -1;
    const plate = (u0, y0, u1, y1, d, color, q) => { m.quad(P(u0, y0, d), P(u0, y1, d), P(u1, y1, d), P(u1, y0, d), color, q); m.quad(P(u1, y0, d), P(u1, y1, d), P(u0, y1, d), P(u0, y0, d), color, q); };
    plate(-w, -1, w, s.up, 0.02, '#f3e6c8', k); plate(-w, s.up - 0.5, w, s.up, 0.04, '#fff6e0', k); plate(-w, s.up * 0.28, w, s.up * 0.28 + 0.12, 0.04, '#dcc18a', k);
    for (const [u, y, l] of [[-1.6, 2, 2.2], [0.3, 2.7, 2.6], [1.7, 1.7, 1.8], [-0.2, 3.7, 2]]) for (let i = 0; i < 5; i++) { const g = q => [out * (u + (q - 0.5) * l), y + 0.55 * (q * q)], [a, b] = g(i / 5), [c, d] = g((i + 1) / 5); m.quad(P(a, b, 0.06), P(a, b + 0.2, 0.06), P(c, d + 0.2, 0.06), P(c, d, 0.06), '#6b4a3a', 0.9); m.quad(P(c, d, 0.06), P(c, d + 0.2, 0.06), P(a, b + 0.2, 0.06), P(a, b, 0.06), '#6b4a3a', 0.9); } }
  // Layers of rock on the sides of the ledges.
  for (const p of L.pieces) if (p.kind === 'line' && p.look === 'dirt' && p.th > 2) for (const [y0, y1, c] of [[0, 0.45, PAL.cliffLight], [1.5, 1.8, PAL.cliffLight], [2.9, 3.5, PAL.cliffDark], [4.8, 5, PAL.cliffLight]]) { if (y1 > p.th) continue;
    const n = Math.ceil(p.len / 2), strip = (a, b) => { const A = [a[0], a[1] - y0, a[2]], B = [b[0], b[1] - y0, b[2]], C = [b[0], b[1] - y1, b[2]], D = [a[0], a[1] - y1, a[2]], m = chunk(a[0], a[2]); m.quad(A, B, C, D, c, 1); };
    const e = p.hw + 0.03, f = q => pointOn(p, 0, q).map((v, i) => v - [p.cos, 0, p.sin][i] * 0.03); strip(f(e), f(-e)); for (let i = 0; i < n; i++) { strip(pointOn(p, p.len * (i + 1) / n, e), pointOn(p, p.len * i / n, e)); strip(pointOn(p, p.len * i / n, -e), pointOn(p, p.len * (i + 1) / n, -e)); } }
  // The arch spans from the mesa to the outer rim, in the same layers.
  { const n = 16, x = 208, at = i => { const t = i / n; return [x + 3 * Math.sin(t * 5), 8 + 14 * t + 18 * Math.sin(Math.PI * t) ** 0.7, 125 + 42 * t]; }, w = i => 6 - 2.6 * Math.sin(Math.PI * i / n) + 0.5 * Math.sin(i * 2.3), layer = [PAL.cliff, PAL.cliffLight, PAL.cliff, PAL.cliffDark];
    const ring = i => { const c = at(i), a = at(Math.max(0, i - 1)), b = at(Math.min(n, i + 1)), l = Math.hypot(b[1] - a[1], b[2] - a[2]), ty = (b[1] - a[1]) / l, tz = (b[2] - a[2]) / l, s = w(i); return Array.from({ length: 7 }, (_, k) => { const q = k / 7 * 6.2832 + 0.4, u = Math.cos(q) * s, v = Math.sin(q) * s * 0.75; return [c[0] + u, c[1] + v * tz, c[2] - v * ty]; }); };
    for (let i = 0; i < n; i++) { const A = ring(i), B = ring(i + 1), m = chunk(x, A[0][2]); for (let k = 0; k < 7; k++) { const q = (k + 1) % 7; m.quad(A[k], B[k], B[q], A[q], layer[((A[k][1] + B[q][1]) / 5 | 0) % 4], 1); } } }
}

// The open levels' rules, with three differences: walls of rock shed you, flags are run-ups, and Retry goes back to the last one.
export class CanyonSim extends OpenSim {
  reset() { this.tries = {}; this.aim = null; this.lastRetry = -9; this.level.hints = this.level.hints.filter(q => !q.late); super.reset(); }
  // Back to the run-up of the line you are on, facing it and rolling. Coins and stars stay yours.
  // If you only just missed a flag's star, that flag comes first. A second tap goes to the latest flag.
  retry() {
    if (this.mode === 'done') return false; const aim = this.aim, again = this.clock - this.lastRetry < 2.5; this.lastRetry = this.clock;
    if (aim && !again && this.clock - aim.t < 8 && !this.starGot[this.level.checks[aim.i].star]) this.check = aim.i;
    const i = this.check, c = this.level.checks[i]; this.aim = null; this.mode = 'ride'; this.recover = false; this.place(c, c.v ?? 9); this.emit('respawn');
    if (c.tip && (this.tries[i] = (this.tries[i] || 0) + 1) === 2) this.level.hints.push({ x: c.x, y: c.y, z: c.z, text: c.tip, late: true });
    return true;
  }
  // How steep the ground is here, and how squarely the rider faces up it.
  cliff() {
    const g = this.level.land, e = 0.8, gx = (landAt(g, this.x + e, this.z) - landAt(g, this.x - e, this.z)) / (2 * e), gz = (landAt(g, this.x, this.z + e) - landAt(g, this.x, this.z - e)) / (2 * e), s = Math.hypot(gx, gz) || 1e-6;
    return { s, nx: -gx / s, nz: -gz / s, up: (gx * Math.cos(this.h) + gz * Math.sin(this.h)) / s };
  }
  step(input, dt) {
    if (this.mode === 'crash' && (this.crashT + dt > 1.1 || input.press && this.crashT > 0.35)) { this.clock += dt; this.retry(); return; }
    // Cliffs are not for riding up: they turn you along their foot, take the climb out of your speed, and give no grip to jump from.
    if (this.mode === 'ride' && this.ground?.look === 'grass') { const c = this.cliff(); if (c.s > 1.05 && c.up > 0) {
      const hard = Math.min(1, (c.s - 1.05) / 0.35); if (c.up > 0.25 && hard > 0.5) input = { ...input, press: false };
      if (this.v > 0) { let tx = Math.cos(this.h), tz = Math.sin(this.h); const k = 1 - Math.exp(-30 * hard * dt); this.v *= 1 - c.up * c.up * k * 0.8; tx += c.nx * c.up * k * 1.15; tz += c.nz * c.up * k * 1.15; this.h = Math.atan2(tz, tx); } } }
    super.step(input, dt); if (this.mode !== 'ride' || this.ground) return;
    // Flying close past a star you came for: Retry will remember it.
    const q = this.level.checks[this.check], i = this.aim && this.clock - this.aim.t < 3 ? this.aim.i : q.star === undefined ? -1 : this.check, p = i < 0 ? null : this.level.stars[this.level.checks[i].star];
    if (p && !this.starGot[this.level.checks[i].star] && Math.hypot(p[0] - this.x, p[2] - this.z) < 13) this.aim = { i, t: this.clock };
  }
  // Coming down on a cliff face is the same: no foothold, you slide off along it.
  land(p) { super.land(p); if (this.mode !== 'ride' || p.look !== 'grass') return; const c = this.cliff(); if (c.s < 1.05 || c.up <= 0) return; this.h = Math.atan2(Math.sin(this.h) + c.nz * c.up * 1.2, Math.cos(this.h) + c.nx * c.up * 1.2); this.v *= 1 - 0.7 * c.up; this.buffer = 0; }
  // Riding into a slab never throws you. You slide along it, or bump off when flying at it.
  bump(p, h, nx, nz) { if (p.look !== 'wall') return super.bump(p, h, nx, nz); const n = this.wallNormal(p, this.x, this.z), dir = this.v < 0 ? -1 : 1, into = -(Math.cos(this.h) * n[0] + Math.sin(this.h) * n[1]) * dir; this.graze(n, Math.min(into, 0.8), dir); }
  crash(kind) {
    if (kind === 'wall' && SLABS.some(s => Math.hypot(s.x - this.x, s.z - this.z) < s.len / 2 + 1.5)) { const n = this.cling?.n ?? [-Math.cos(this.h), -Math.sin(this.h)]; this.cling = null; this.vx = n[0] * 3; this.vz = n[1] * 3; this.v = this.vx * Math.cos(this.h) + this.vz * Math.sin(this.h); this.emit('bonk'); return; }
    super.crash(kind);
  }
  // Only the pale slabs are for bouncing. A tap in front of a ledge is still a flip, so it can take you up and over.
  ahead(t, vy = this.vy) {
    const q = super.ahead(t, vy); if (!q.wall) return q;
    const p = this.blocked(this.x + this.vx * q.wall, this.z + this.vz * q.wall, this.y - R + vy * q.wall - 12 * q.wall * q.wall, 1); return p?.look === 'wall' ? q : {};
  }
  collect() {
    super.collect();
    // Stars are forgiving sideways, but not in height: height is what the moves are for.
    this.level.stars.forEach((q, i) => { if (!this.starGot[i] && this.mode === 'ride' && Math.hypot(q[0] - this.x, q[2] - this.z) < 3 && Math.abs(q[1] - this.y - 0.9) < 2.2) { this.starGot[i] = 1; this.stars++; this.emit('star', { i }); } });
    if (!this.ground || this.mode !== 'ride') return;
    // Flags count from further away than usual, as long as you are heading their way.
    let got = -1, best = 1; this.level.checks.forEach((q, i) => { const d = Math.hypot(this.x - q.x, this.z - q.z) / (q.r ?? 6); if (d < best && Math.abs(this.y - R - q.y) < (q.tall ?? 2.5) && Math.cos(this.h - q.h) > 0.2) { best = d; got = i; } });
    if (got >= 0) { this.check = got; if (!this.seen[got]) { this.seen[got] = 1; this.emit('check', { i: got }); } }
  }
  fence() {
    if (this.mode === 'crash') return; const g = this.level.land, at = (x, z) => { const i = clamp(Math.round((x - g.x0) / g.cell), 0, g.nx), j = clamp(Math.round((z - g.z0) / g.cell), 0, g.nz); return g.O[j * (g.nx + 1) + i]; };
    const e = at(this.x, this.z); if (e < 14) return; let nx = at(this.x + 2, this.z) - at(this.x - 2, this.z), nz = at(this.x, this.z + 2) - at(this.x, this.z - 2); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const out = this.vx * nx + this.vz * nz; if (out > 0) { this.vx -= nx * out; this.vz -= nz * out; } this.x -= nx * 0.12; this.z -= nz * 0.12;
    const go = this.vx * Math.cos(this.h) + this.vz * Math.sin(this.h); if (Math.abs(go) < Math.abs(this.v)) this.v = go;
    if (this.ground) { this.under(this.x, this.z, this.y + 1); this.y = this.hit + R; }
  }
}
