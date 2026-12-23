// Rides Big tree valley without graphics: every star at several speeds, the path, wild riders and pickup placement.
// node test/bigtree.mjs [star name part]
import { buildBigTree, BigTreeSim, at } from '../js/bigtree.js';
import { landAt, along, topAt } from '../js/level.js';
import { TUNE } from '../js/tuning.js';
const L = buildBigTree(), DT = 1 / 240, clamp = v => Math.max(-1, Math.min(1, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), only = process.argv[2], N = 40;
let seed = 5, bad = 0; const rnd = (a, b) => { seed = (seed * 1664525 + 1013904223) >>> 0; return a + (b - a) * seed / 4294967296; };
const S = n => { const s = L.stars[L.starNames.indexOf(n)]; return [s[0], s[2]]; }, before = (n, a, d) => { const s = S(n); return [s[0] - Math.cos(a) * d, s[1] - Math.sin(a) * d]; };
const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), ramps = L.pieces.filter(p => p.look === 'wood' && p.kind === 'line'), mouth = i => [ramps[i].x, ramps[i].z], lipOf = (i, v) => [ramps[i].x + ramps[i].cos * (ramps[i].len - 1), ramps[i].z + ramps[i].sin * (ramps[i].len - 1), v, 0.27], arcp = d => at(335 + d, 10.5);
// at: start point; go: [x, z, speed as a share of top speed, hold a jump this long when reached]
const j = (n, a, d, hold, v) => [...before(n, a, d), v, hold], T = TUNE.topSpeed;
export const LINES = {
  'First drop': { at: at(214, 127), go: [[...at(232, 121), 0.7], [...at(246, 116.5), 0.7], j('First drop', ang(at(246, 116.5), S('First drop')), 5.5, 0.27, 0.7), [...S('First drop'), 0.7], [...at(272, 112), 0.7]] },
  'Valley leap': { at: at(198, 134), go: [[...mouth(0), 1], [...S('Valley leap'), 1], [...at(140, 60), 1]] },
  'High road': { at: at(220, 140.5), go: [...[235, 250, 262, 272, 280, 287].map((a, i) => [...at(a, [141, 141, 141, 140.5, 140, 139][i]), 0.8]), [...mouth(1), 0.8], lipOf(1, 0.8), [...S('High road'), 0.8], [...at(318, 128), 0.8]] },
  'Gully wall': { at: at(308, 129), go: [[...at(318, 128), 0.7], [...at(326, 129), 0.7], [...S('Gully wall'), 0.7], [...at(350, 125), 0.7]] },
  'Lake leap': { at: at(356, 124), go: [[...at(8, 121), 1], [...mouth(2), 1], lipOf(2, 1), [...S('Lake leap'), 1], [...at(41, 117), 1]] },
  Rollers: { at: at(49, 112.4), go: [...[54, 60, 66, 72, 78, 84, 90].map((a, i) => [...at(a, 107 + Math.max(0, 3 - i)), 0.6]), j('Rollers', ang(at(90, 107), S('Rollers')), 5, 0.27, 0.6), [...S('Rollers'), 0.6], [...at(108, 107), 0.6]] },
  'Hidden grove': { at: at(96, 107), go: [[...at(102, 123), 0.5], [...S('Hidden grove'), 0.5]] },
  Lookout: { at: at(106, 109), go: [[...at(112, 112), 0.8], [...at(130, 121), 0.9], [...at(142, 124), 0.9], [...S('Lookout'), 0.8], [...at(165, 128), 0.7]] },
  'Fallen giant': { at: at(278, 114), go: [[...at(278, 103), 0.6], j('Fallen giant', ang(at(278, 103), at(278, 50)), 6, 0.27, 0.6), [...S('Fallen giant'), 0.6], [...at(278, 50), 0.6]] },
  'Big tree': { at: at(300, 25), go: [[...at(322, 12), 0.45], ...[0, 25, 50, 75, 100, 125, 150, 175, 200, 225].map(d => [...arcp(d), 0.45]), [...S('Big tree'), 0.45]] },
};
function drive(s, g, k) {                                            // rider number k: speed, line and timing vary
  const v = rnd(0.9, 1.1), late = rnd(-0.6, 0.6), off = rnd(-0.6, 0.6); let n = 0, hold = 0;
  return () => {
    const q = g[n], dx = q[0] - s.x, dz = q[1] - s.z, d = dx * Math.cos(s.h) + dz * Math.sin(s.h), dist = Math.hypot(dx, dz); let press = false;
    if (q[3] ? d < 0.2 + late && dist < 6 : dist < 3 || (d < 0 && dist < 9)) { if (q[3] && s.ground) { press = true; hold = q[3]; } if (n < g.length - 1) n++; }
    hold -= DT; const w = g[n], far = Math.hypot(w[0] - s.x, w[1] - s.z);
    return { fwd: clamp((w[2] * T * v - s.v) * 0.5), steer: clamp(wrap(Math.atan2(w[1] + off * Math.min(1, far / 9) - s.z, w[0] - s.x) - s.h) * 2.2), hold: hold > 0, press };
  };
}
const start = (s, p, h) => { s.started = true; s.under(p[0], p[1], 99); s.place({ x: p[0], y: s.hit, z: p[1], h }, 8); };
for (const name of L.starNames) if (!only || name.toLowerCase().includes(only)) {
  const why = {}, o = LINES[name], i = L.starNames.indexOf(name); let ok = 0, vs = 0;
  for (let k = 0; k < N; k++) { const s = new BigTreeSim(L, TUNE), inp = drive(s, o.go, k); let t = 0, w = '', after = 0; start(s, o.at, ang(o.at, o.go[0]));
    // A star only counts if the rider also survives the next moment.
    while (t < 30 && !s.falls && after < 1.6) { s.step(inp(), DT); t += DT; if (s.starGot[i]) { if (!after) vs += s.v; after += DT; } for (const e of s.events) if (e.type === 'crash') w = `${after ? 'after star ' : ''}${e.kind}@${e.x.toFixed(0)},${e.z.toFixed(0)}`; s.events.length = 0; }
    if (s.starGot[i] && !s.falls) ok++; else { w ||= `missed, at ${s.x.toFixed(0)},${s.z.toFixed(0)} v${s.v.toFixed(0)}`; why[w] = (why[w] || 0) + 1; } }
  if (ok < N * 0.5) bad++; console.log(name.padEnd(14), `${ok}/${N}`, `v${(vs / N).toFixed(0)}`, Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 4).map(e => e.join(' x')).join('  '));
}
if (!only) {
  for (const share of [0.45, 0.7, 1]) { const s = new BigTreeSim(L, TUNE), spd = share * T; let t = 0, i = 0, top = 0; const w = []; while (t < 240 && s.mode !== 'done' && s.falls < 15) { let bd = 1e9; for (let k = Math.max(0, i - 25); k < Math.min(L.route.length, i + 25); k++) { const p = L.route[k].p, d = Math.hypot(p[0] - s.x, p[2] - s.z); if (d < bd) { bd = d; i = k; } } const q = L.route[Math.min(L.route.length - 1, i + 4 + Math.round(s.v * 0.3))].p; s.step({ fwd: clamp((spd - s.v) * 0.5), steer: clamp(wrap(Math.atan2(q[2] - s.z, q[0] - s.x) - s.h) * 2.2), hold: false, press: false }, DT); t += DT; top = Math.max(top, s.v); for (const e of s.events) if (e.type === 'crash') w.push(`${e.kind}@${e.x.toFixed(0)},${e.z.toFixed(0)}`); s.events.length = 0; } if (s.mode !== 'done' || s.falls > 1) bad++; console.log(`path at ${spd.toFixed(0)} m/s: ${s.mode} ${s.time.toFixed(0)}s top ${top.toFixed(0)} falls ${s.falls} coins ${s.coins}/${L.coins.length}`, w.slice(0, 6).join(' ')); }
  let out = 0, falls = 0; const kinds = {}; for (let k = 0; k < 60; k++) { const s = new BigTreeSim(L, TUNE), p = at(rnd(0, 360), rnd(40, 140)); start(s, p, rnd(0, 6.28)); const st = rnd(-0.08, 0.08); for (let t = 0; t < 20; t += DT) { s.step({ fwd: 0.9, steer: st, hold: true, press: rnd(0, 1) < 0.002 }, DT); for (const e of s.events) if (e.type === 'crash') { falls++; kinds[e.kind] = (kinds[e.kind] || 0) + 1; } s.events.length = 0; if (landAt(L.land, s.x, s.z) < -50 || !(s.y > -30)) { out++; break; } } } if (out) bad++; console.log(`wild riders: left the map ${out}/60, falls ${falls} in 20 minutes`, JSON.stringify(kinds));
  // Nothing to collect may sit under a bridge or ramp, or inside the ground.
  const hid = [...L.coins, ...L.stars].filter(c => c[1] < landAt(L.land, c[0], c[2]) + 0.6 || L.pieces.some(p => { const u = along(p, c[0], c[2]); return u >= 0 && topAt(p, u) > c[1] - 0.5; })); if (hid.length) bad++; console.log(`pickups under or inside something: ${hid.length}`, hid.slice(0, 5).map(c => c.map(v => v.toFixed(0)).join(',')).join(' '));
  let steep = 0; for (const [i, q] of L.route.entries()) if (i) steep = Math.max(steep, Math.abs(q.p[1] - L.route[i - 1].p[1])); console.log(`path ${L.route.length} m, steepest ${steep.toFixed(2)}, trees ${L.trees.length}, coins ${L.coins.length}`);
}
console.log(bad ? `${bad} PROBLEMS` : 'all good'); process.exitCode = bad ? 1 : 0;
