// Rides the open forest without graphics. Checks the path, every star, getting unstuck, and that nobody leaves the map.
// node test/open.mjs [star name part]   Each star line is a run a player could make: waypoints, target speed, jump places.
import { buildOpenForest, OpenSim } from '../js/openforest.js';
import { landAt, along, topAt, piecesNear } from '../js/level.js';
import { TUNE } from '../js/tuning.js';
const L = buildOpenForest(), DT = 1 / 240, clamp = v => Math.max(-1, Math.min(1, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let seed = 5; const rnd = (a, b) => { seed = (seed * 1664525 + 1013904223) >>> 0; return a + (b - a) * seed / 4294967296; };
const only = process.argv[2], N = 40;
export { L, OpenSim };
// at: [x, z] start, h: heading, go: [x, z, speed, jump?] where jump = seconds held when that point is reached
export const LINES = {
  'Up for a hop': { at: [24, 8], go: [[42, 2.4, 9, 0.3], [60, -8, 9]] },
  'Lookout hill': { at: [62, 2], go: [[52, -14, 14], [49, -30, 19], [45, -68, 19], [45, -80, 8]] },
  'River leap': { at: [45, -68], go: [[70, -71, 15], [93, -72.6, 15], [101.3, -73.1, 15, 0.27], [125, -75, 15]] },
  'Log bridge': { at: [80, 12], go: [[96, 18, 7], [103, 18, 7], [126, 18, 7]] },
  Island: { at: [70, 74], go: [[80, 78, 6], [88.6, 78, 6, 0.1], [94, 78, 6, 0.1], [101, 78, 6.5, 0.2], [112, 78, 7]] },
  'Hidden hollow': { at: [52, 28], go: [...[[50, 34], [41, 48], [26, 53], [17, 66], [22, 80], [33, 84]].map(p => [...p, 7])] },
  'Giant stump': { at: [160, 8], go: [[173, 8, 8], [185, 8, 8], [198, 8, 8]] },
  'Out of the bowl': { at: [190, 58], go: [[188, 72, 14], [188, 90, 18], [188, 105.8, 18, 0.27], [188, 112, 14]] },
  'Boulder steps': { at: [236, 26], go: [[241.8, 13.5, 8, 0.27], [246, 6, 7], [247.6, 3.7, 8, 0.27], [252, -2.5, 7], [252.4, -5.2, 8, 0.27], [253.5, -12.5, 7], [252.4, -15, 8, 0.27], [248, -24, 6]] },
  'Summit jump': { at: [225, -46], go: [[217, -59, 12], [212, -64.6, 14, 0.27], [195, -84, 10]] },
};
export function ride(name, k = 0) {
  const o = LINES[name], s = new OpenSim(L, TUNE), i = L.starNames.indexOf(name), v = rnd(0.9, 1.12), late = rnd(-0.5, 0.5), off = rnd(-0.5, 0.5), g = o.go; let n = 0, t = 0, hold = 0;
  s.started = true; s.under(o.at[0], o.at[1], 99); s.place({ x: o.at[0], y: s.hit, z: o.at[1], h: Math.atan2(g[0][1] - o.at[1], g[0][0] - o.at[0]) }, 6); let why = '';
  const inp = () => {
    const q = g[n], dx = q[0] - s.x, dz = q[1] - s.z, d = dx * Math.cos(s.h) + dz * Math.sin(s.h), dist = Math.hypot(dx, dz); let press = false;
    if (q[3] ? d < 0.2 + late && dist < 5 : dist < 2.5) { if (q[3] && s.ground) { press = true; hold = q[3]; } if (n < g.length - 1) n++; }
    hold -= DT; const w = g[n], far = Math.hypot(w[0] - s.x, w[1] - s.z);
    return { fwd: clamp((w[2] * v - s.v) * 0.5), steer: clamp(wrap(Math.atan2(w[1] + off * Math.min(1, far / 9) - s.z, w[0] - s.x) - s.h) * 2.2), hold: hold > 0, press };
  };
  return { s, inp, i, run() { while (t < 25 && !s.falls && !s.starGot[i]) { s.step(inp(), DT); t += DT; for (const e of s.events) if (e.type === 'crash') why = `${e.kind}@${e.x.toFixed(0)},${e.z.toFixed(0)}`; s.events.length = 0; } return s.starGot[i] ? '' : why || `slow@${s.x.toFixed(0)},${s.z.toFixed(0)} v${s.v.toFixed(0)} n${n}`; } };
}
if (process.argv[1]?.endsWith('open.mjs')) {
  let bad = 0;
  for (const name of L.starNames) if (!only || name.toLowerCase().includes(only)) { const why = {}; let ok = 0; for (let k = 0; k < N; k++) { const r = ride(name).run(); if (r) why[r] = (why[r] || 0) + 1; else ok++; } if (ok < N * 0.3) bad++; console.log(name.padEnd(18), `${ok}/${N}`, Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e.join(' x')).join('  ')); }
  if (!only) {
    // Every coin sits above what you ride on, and no rock or tree stands in a line of coins or close to the path.
    const hidden = L.coins.filter(([x, y, z]) => y < Math.max(landAt(L.land, x, z), ...piecesNear(L, x, z).filter(p => along(p, x, z) >= 0).map(p => topAt(p, along(p, x, z)))) + 0.6);
    const props = L.pieces.filter(p => p.kind === 'disc' && (p.look === 'tree' || p.y - landAt(L.land, p.x, p.z) < 0.9 && p.y > 0.5)), trips = props.filter(p => L.coins.some(c => Math.hypot(c[0] - p.x, c[2] - p.z) < p.r + 2.5) || L.route.some(q => Math.hypot(q.p[0] - p.x, q.p[2] - p.z) < p.r + 4.5));
    if (hidden.length || trips.length) bad++; console.log(`coins under something: ${hidden.length}, props in the riding line: ${trips.length}`, trips.map(p => `${p.look}@${p.x.toFixed(0)},${p.z.toFixed(0)}`).join(' '));
    // Ride the path. No star or trick is needed to reach the arch.
    for (const spd of [7, 10, 13]) { const s = new OpenSim(L, TUNE); let t = 0, i = 0; const w = []; while (t < 200 && s.mode !== 'done' && s.falls < 15) { let bd = 1e9; for (let k = Math.max(0, i - 25); k < Math.min(L.route.length, i + 25); k++) { const p = L.route[k].p, d = Math.hypot(p[0] - s.x, p[2] - s.z); if (d < bd) { bd = d; i = k; } } const q = L.route[Math.min(L.route.length - 1, i + 4 + Math.round(s.v * 0.3))].p; s.step({ fwd: clamp((spd - s.v) * 0.5), steer: clamp(wrap(Math.atan2(q[2] - s.z, q[0] - s.x) - s.h) * 2.2), hold: false, press: false }, DT); t += DT; for (const e of s.events) if (e.type === 'crash') w.push(`${e.kind}@${e.x.toFixed(0)},${e.z.toFixed(0)}`); s.events.length = 0; } if (s.mode !== 'done') bad++; console.log(`path at ${spd} m/s: ${s.mode} ${s.time.toFixed(0)}s falls ${s.falls} coins ${s.coins}/${L.coins.length} stars ${s.stars}`, w.slice(0, 6).join(' ')); }
    // From a standstill in low places, can you ride out?
    for (const [n, x, z, tx, tz] of [['bowl', 188, 90, 190, 62], ['hollow end', 33, 84, 50, 34], ['island (mushroom)', 107, 78, 138, 78]]) { const s = new OpenSim(L, TUNE), line = n === 'hollow end' ? [[22, 80], [17, 66], [26, 53], [41, 48], [50, 34]] : [[tx, tz]]; let t = 0, k = 0, ok = 0; s.started = true; s.under(x, z, 99); s.place({ x, y: s.hit, z, h: Math.atan2(line[0][1] - z, line[0][0] - x) }, 2); while (t < 25 && !ok) { const q = line[k]; if (Math.hypot(q[0] - s.x, q[1] - s.z) < 3.5) { if (k === line.length - 1) ok = 1; else k++; } s.step({ fwd: clamp((9 - s.v) * 0.5), steer: clamp(wrap(Math.atan2(q[1] - s.z, q[0] - s.x) - s.h) * 2.2), hold: false, press: false }, DT); t += DT; } if (!ok) bad++; console.log(`way out of ${n}: ${ok ? 'yes, ' + t.toFixed(0) + 's' : 'NO, at ' + s.x.toFixed(0) + ',' + s.z.toFixed(0)}, falls ${s.falls}`); }
    // Wild riders: charge at the cliffs from everywhere.
    let out = 0, falls = 0, wet = 0, fallsNear = 0; const g = L.land; for (let k = 0; k < 60; k++) { const s = new OpenSim(L, TUNE); s.started = true; const x = rnd(10, 250), z = rnd(-90, 105); s.under(x, z, 99); s.place({ x, y: s.hit, z, h: rnd(0, 6.28) }, 8); const st = rnd(-0.08, 0.08); let last = -9, c = 0; for (let t = 0; t < 20; t += DT) { const j = rnd(0, 1) < 0.002; s.step({ fwd: 0.9, steer: st, hold: true, press: j }, DT); for (const e of s.events) if (e.type === 'crash') { falls++; if (t - last < 3) fallsNear++; last = t; if (e.kind === 'water') wet++; } s.events.length = 0; if (landAt(g, s.x, s.z) < -50 || !(s.y > -30)) { out++; break; } } } if (out) bad++; console.log(`wild riders: left the map ${out}/60, falls ${falls} (${wet} water), quick repeat falls ${fallsNear}`);
  }
  console.log(bad ? `${bad} PROBLEMS` : 'all good'); process.exitCode = bad ? 1 : 0;
}
