// Rides Echo canyon without graphics: every star from its flag, the easy way, wild riders, retries and pickup placement.
// node test/canyon.mjs [star name part]
import { buildCanyon, CanyonSim, SLABS, SHELF, STONE, DROP, LEAP } from '../js/canyon.js';
import { landAt, along, topAt } from '../js/level.js';
import { TUNE } from '../js/tuning.js';
const L = buildCanyon(), DT = 1 / 240, clamp = v => Math.max(-1, Math.min(1, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), only = process.argv[2], N = 40;
let seed = 5, bad = 0; const rnd = (a, b) => { seed = (seed * 1664525 + 1013904223) >>> 0; return a + (b - a) * seed / 4294967296; };
const flagNear = (x, z) => { let b = 0, d = 1e9; L.checks.forEach((q, i) => { const e = Math.hypot(q.x - x, q.z - z); if (e < d) { d = e; b = i; } }); return b; };
// Each line starts at a flag, at the speed Retry gives. Steps: [x, z, speed, what to do there].
// jump: hold time. flip: 1 forward, -1 back, a moment after the jump. kick: bounce off this slab.
const S = SLABS, hitAt = i => [S[i].x, S[i].z];
export const LINES = {
  'Big drop': { from: [-12, DROP.z], go: [[DROP.x - 1.2, DROP.z, 27, { jump: 0.27, flip: 1 }], [90, -3, 20]] },
  'First echo': { from: [66, -2], go: [[116.5, -1, 18, { jump: 0.27, kick: 0 }], [...hitAt(0), 18], [122, 25, 16]] },
  'Creek jump': { from: [119.5, 18], go: [[119, 34, 17, { jump: 0.27 }], [119, 60, 16]] },
  'Behind the falls': { from: [119.5, 18], go: [[119, 34, 16, { jump: 0.27 }], [119.5, 56, 6], [135.5, 65, 5]] },
  'High shelf': { from: [SHELF.x + 2, 51], go: [[SHELF.x, 60, 23], [SHELF.x, SHELF.lip - 0.4, 23, { jump: 0.27, flip: -1 }], [SHELF.x, 98, 12], [SHELF.x, 111, 12], [SHELF.x + 6, 125, 12]] },
  'Corner kick': { from: [SHELF.x, 89], go: [[SHELF.x, 111, 19, { jump: 0.27, kick: 1 }], [...hitAt(1), 19], [150, 124, 16]] },
  'Echo stairs': { from: [158, 119.5], go: [[170, 118, 16], [194, 118, 16, { jump: 0.27, kick: 2 }], [...hitAt(2), 16], [204, 104, 15], [204, 93, 16, { jump: 0.27, kick: 3 }], [...hitAt(3), 16], [224, 84, 14]] },
  'Balanced rock': { from: [211, STONE.z], go: [[STONE.lip + 0.4, STONE.z, 23, { jump: 0.27, flip: -1 }], [STONE.x, STONE.z, 3], [STONE.x - 3, STONE.z, 1]] },
  'Long leap': { from: [217, 84], go: [[LEAP.lip - 1.2, 84, 27, { jump: 0.27, flip: 1 }], [LEAP.far + 6, 84, 14], [LEAP.far + 16, 78, 12]] },
  'Pool jump': { from: [290, 88], go: [[290, 52, 22, { jump: 0.27 }], [290, 30, 16]] },
};
function drive(s, go) {                                              // speed, line and timing vary from rider to rider
  const late = rnd(-0.5, 1.4), off = rnd(-0.7, 0.7), kickT = rnd(-0.08, 0.12), flipT = rnd(0.2, 0.42), v = rnd(0.93, 1.07); let n = 0, hold = 0, act = null, t = 0;
  return () => {
    const q = go[n], dx = q[0] - s.x, dz = q[1] - s.z, d = dx * Math.cos(s.h) + dz * Math.sin(s.h), dist = Math.hypot(dx, dz); let press = false, fwd = null; t += DT; hold -= DT;
    if (q[3] ? d < 0.2 + late && dist < 7 : dist < 2.5 || (d < 0 && dist < 9)) { if (!q[3] || s.ground || s.coyote > 0) { if (q[3]) { press = true; hold = q[3].jump; act = { ...q[3] }; t = 0; } if (n < go.length - 1) n++; } }
    if (act?.flip && t > 0.12) { fwd = act.flip > 0 ? 0.7 : -0.7; if (t > flipT) { press = true; hold = 0.1; act = { done: act.flip }; } }
    else if (act?.done && !s.ground) fwd = act.done > 0 ? 0.6 : 0;
    if (act && 'kick' in act) { const w = S[act.kick], a = [Math.cos(w.to * Math.PI / 180) - Math.cos(w.from * Math.PI / 180), Math.sin(w.to * Math.PI / 180) - Math.sin(w.from * Math.PI / 180)], l = Math.hypot(...a), gap = ((s.x - w.x) * a[0] + (s.z - w.z) * a[1]) / l, close = -(s.vx * a[0] + s.vz * a[1]) / l; act.eta ??= null; if (act.eta === null && close > 1 && gap / close < 0.12 + Math.max(0, -kickT)) act.eta = gap / close + kickT; if (act.eta !== null && (act.eta -= DT) <= 0) { press = true; hold = 0.27; act = null; n = Math.min(n + (n < go.length - 1 && go[n][0] === w.x), go.length - 1); } }
    const w = go[n], far = Math.hypot(w[0] - s.x, w[1] - s.z); return { fwd: fwd ?? clamp((w[2] * v - s.v) * 0.5), steer: clamp(wrap(Math.atan2(w[1] + off * Math.min(1, far / 9) - s.z, w[0] - s.x) - s.h) * 2.2), hold: hold > 0, press };
  };
}
const begin = (s, i) => { s.started = true; s.check = i; s.lastRetry = -9; s.retry(); s.events.length = 0; };
const trace = process.argv[3] === 'trace';
for (const name of L.starNames) if (!only || name.toLowerCase().includes(only.toLowerCase())) {
  const o = LINES[name], i = L.starNames.indexOf(name), why = {}; let ok = 0, vs = 0, secs = 0;
  for (let k = 0; k < (trace ? 3 : N); k++) { const s = new CanyonSim(L, TUNE); begin(s, flagNear(...o.from)); const inp = drive(s, o.go); let t = 0, w = '', after = 0, log = 0;
    while (t < 14 && !s.falls && after < 1.4) { s.step(inp(), DT); t += DT; if (s.starGot[i]) { if (!after) { vs += s.v; secs += t; } after += DT; }
      for (const e of s.events) { if (e.type === 'crash') w = `${after ? 'after star ' : ''}${e.kind}@${e.x.toFixed(0)},${e.z.toFixed(0)}`; if (trace && !['coin'].includes(e.type)) console.log('   ', t.toFixed(2), e.type, e.kind || e.dir || '', [s.x, s.y - 0.42, s.z].map(q => q.toFixed(1)).join(','), 'v', s.v.toFixed(1)); } s.events.length = 0; if (trace && !s.ground && t > log) { log = t + 0.15; console.log('       ', [s.x, s.y - 0.42, s.z].map(q => q.toFixed(1)).join(','), 'v', s.v.toFixed(1)); } }
    if (trace) console.log('  --', s.starGot[i] ? 'got' : 'missed', w);
    if (s.starGot[i] && !s.falls) ok++; else { w ||= `missed, at ${s.x.toFixed(0)},${s.z.toFixed(0)}`; why[w] = (why[w] || 0) + 1; } }
  if (ok < N * 0.6) bad++; console.log(name.padEnd(17), `${ok}/${N}`, `v${(vs / N).toFixed(0)} ${(secs / N).toFixed(1)}s`, Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 4).map(e => e.join(' x')).join('  '));
}
// The moves have to be needed: the same lines with only a held jump, or with the other flip, should mostly miss.
if (!only) for (const [name, swap] of [['Big drop', { flip: 0 }], ['High shelf', { flip: 0 }], ['High shelf', { flip: 1 }], ['Balanced rock', { flip: 0 }], ['Balanced rock', { flip: 1 }], ['Long leap', { flip: 0 }], ['Long leap', { flip: -1 }], ['First echo', { kick: undefined }], ['Echo stairs', { kick: undefined }], ['Corner kick', { kick: undefined }]]) {
  const o = LINES[name], i = L.starNames.indexOf(name); let ok = 0; for (let k = 0; k < N; k++) { const s = new CanyonSim(L, TUNE); begin(s, flagNear(...o.from)); const inp = drive(s, o.go.map(q => { if (!q[3]) return q; const a = { ...q[3], ...swap }; if (a.kick === undefined) delete a.kick; return [q[0], q[1], q[2], a]; })); for (let t = 0; t < 12 && !s.falls && !s.starGot[i]; t += DT) s.step(inp(), DT); ok += s.starGot[i]; }
  if (ok > N * 0.25) bad++; console.log(`${name} with ${'flip' in swap ? ['a backflip', 'only a jump', 'a front flip'][swap.flip + 1] : 'no bounce'}: ${ok}/${N}${ok > N * 0.25 ? '  too easy' : ''}`);
}
const HOPS = [[119, 35.6, 90], [222.6, 142.6, -15], [290, 51.5, -90]];         // where the easy way asks for a jump
if (!only) {
  for (const spd of [11, 16, 24]) for (const jumps of [true, false]) { const s = new CanyonSim(L, TUNE); let t = 0, i = 0, hold = 0; const w = [];
    while (t < 150 && s.mode !== 'done' && s.falls < 8) { let bd = 1e9; const lo = s.mode === 'crash' ? 0 : Math.max(0, i - 30), hi = s.mode === 'crash' ? L.route.length : Math.min(L.route.length, i + 30); for (let k = lo; k < hi; k++) { const p = L.route[k].p, d = Math.hypot(p[0] - s.x, p[2] - s.z); if (d < bd) { bd = d; i = k; } }
      const q = L.route[Math.min(L.route.length - 1, i + 4 + Math.round(s.v * 0.35))].p, go = jumps && s.ground && HOPS.some(h => { const u = (h[0] - s.x) * Math.cos(h[2] * Math.PI / 180) + (h[1] - s.z) * Math.sin(h[2] * Math.PI / 180); return u > 0 && u < 0.25 + s.v * 0.05 && Math.hypot(h[0] - s.x, h[1] - s.z) < 10; }); if (go) hold = 0.27; hold -= DT;
      s.step({ fwd: clamp((Math.max(spd, jumps && HOPS.some(h => Math.hypot(h[0] - s.x, h[1] - s.z) < 25) ? 13 : 0) - s.v) * 0.5), steer: clamp(wrap(Math.atan2(q[2] - s.z, q[0] - s.x) - s.h) * 2.2), hold: hold > 0, press: go }, DT); t += DT; for (const e of s.events) if (e.type === 'crash') w.push(`${e.kind}@${e.x.toFixed(0)},${e.z.toFixed(0)}`); s.events.length = 0; }
    if (jumps && (s.mode !== 'done' || s.falls > 1) || !jumps && s.mode === 'done') bad++; console.log(`easy way at ${spd} m/s ${jumps ? 'with 3 jumps' : 'never jumping'}: ${s.mode} ${s.time.toFixed(0)}s falls ${s.falls} at ${s.x.toFixed(0)},${s.z.toFixed(0)}`, w.slice(0, 6).join(' ')); }
  // Full tilt toward the arch without thinking must not win.
  { const s = new CanyonSim(L, TUNE); let t = 0; while (t < 60 && s.mode !== 'done') { s.step({ fwd: 1, steer: clamp(wrap(Math.atan2(L.finish.z - s.z, L.finish.x - s.x) - s.h) * 2), hold: false, press: false }, DT); t += DT; } if (s.mode === 'done') bad++; console.log('full tilt straight at the arch:', s.mode, `${s.x.toFixed(0)},${s.z.toFixed(0)}`, 'falls', s.falls); }
  // Retry after a near miss goes back to the star's own flag. A second tap goes to the latest flag.
  for (const [name, swap] of [['Big drop', { flip: 0 }], ['First echo', { kick: undefined }], ['Echo stairs', { kick: undefined }], ['High shelf', { flip: 0 }], ['Corner kick', { kick: undefined }], ['Long leap', { flip: 0 }], ['Balanced rock', { flip: 1 }]]) { const o = LINES[name], f = flagNear(...o.from); let n = 0, back = 0;
    for (let k = 0; k < N; k++) { const s = new CanyonSim(L, TUNE); begin(s, f); const inp = drive(s, o.go.map(q => { if (!q[3]) return q; const a = { ...q[3], ...swap }; if (a.kick === undefined) delete a.kick; return [q[0], q[1], q[2], a]; })); let t = 0, down = 0; while (t < 12 && down < 1.2 && !s.starGot[L.starNames.indexOf(name)]) { s.step(inp(), DT); t += DT; if (s.aim && (s.ground || s.mode === 'crash')) down += DT; } if (s.starGot[L.starNames.indexOf(name)] || !down) continue; n++; s.clock += 1; s.retry(); const q = L.checks[s.check]; back += q.star === L.checks[f].star; }
    if (back < n * 0.8) bad++; console.log(`retry after missing ${name}: back at its run-up ${back}/${n}`); }
  // The mesa is only for those who climb the slabs, take the ramp or bounce: never by riding or hopping up its sides.
  { let up = 0; const where = {}, on = s => s.x > 128 && s.x < 268 && s.z > 26 && s.z < 100 && s.ground && s.y > 12 && s.cliff().s < 0.6; for (let k = 0; k < 160; k++) { const s = new CanyonSim(L, TUNE), i = [1, 2, 5, 6, 7, 8, 13, 15][k % 8]; begin(s, i); const tap = k % 16 < 8 ? 0 : 0.012; let st = 0, x = 0, z = 0, kicked = false; for (let t = 0; t < 9 && !on(s); t += DT) { if (rnd(0, 1) < 0.01) st = rnd(-0.8, 0.8); if (s.ground) { x = s.x; z = s.z; } const ramp = s.x > 226 && s.x < 252; if (ramp && s.z < 124 && s.z > 90) break; s.step({ fwd: 1, steer: st, hold: true, press: rnd(0, 1) < tap }, DT); kicked ||= s.events.some(e => e.type === 'wall'); s.events.length = 0; } if (on(s) && !kicked) { up++; const w = `flag ${i} ${tap ? 'hopping' : 'riding'} at ${x.toFixed(0)},${z.toFixed(0)}`; where[w] = (where[w] || 0) + 1; } } if (up > 8) bad++; console.log(`onto the mesa up its sides: ${up}/160`, JSON.stringify(where)); }
  // Every flag: coming back there and holding on must be calm for two seconds.
  L.checks.forEach((q, i) => { const s = new CanyonSim(L, TUNE); begin(s, i); let t = 0, low = 99; while (t < 0.5 && !s.falls) { s.step({ fwd: 0.4, steer: 0, hold: false, press: false }, DT); t += DT; low = Math.min(low, s.v); } if (s.falls || low < q.v * 0.7) { bad++; console.log(`retry at flag ${i} (${q.x.toFixed(0)},${q.z.toFixed(0)}) is rough: falls ${s.falls}, slows to ${low.toFixed(0)}`); } });
  let out = 0, falls = 0, stuck = 0; const kinds = {}; for (let k = 0; k < 80; k++) { const s = new CanyonSim(L, TUNE); begin(s, k % L.checks.length); s.h += rnd(-1, 1); let st = 0, px = 0, pz = 0, still = 0; for (let t = 0; t < 20; t += DT) { if (rnd(0, 1) < 0.006) st = rnd(-0.6, 0.6); s.step({ fwd: 0.8, steer: st, hold: true, press: rnd(0, 1) < 0.004 }, DT); const m = Math.hypot(s.x - px, s.z - pz); px = s.x; pz = s.z; still = m < 0.3 * DT && s.mode === 'ride' ? still + DT : 0; if (still > 3) { stuck++; kinds[`stuck@${s.x.toFixed(0)},${s.z.toFixed(0)}`] = 1; break; } for (const e of s.events) if (e.type === 'crash') { falls++; kinds[e.kind] = (kinds[e.kind] || 0) + 1; } s.events.length = 0; if (landAt(L.land, s.x, s.z) < -50 || !(s.y > -30)) { out++; kinds[`gone@${s.x.toFixed(0)},${s.z.toFixed(0)}`] = 1; break; } } }
  if (out) bad++; console.log(`wild riders: left the map ${out}/80, stuck ${stuck}, falls ${falls}`, JSON.stringify(kinds));
  const hid = [...L.coins, ...L.stars].filter(c => c[1] < landAt(L.land, c[0], c[2]) + 0.6 || L.pieces.some(p => { const u = along(p, c[0], c[2]); return u >= 0 && topAt(p, u) > c[1] - 0.5; })); if (hid.length) bad++; console.log(`pickups under or inside something: ${hid.length}`, hid.slice(0, 5).map(c => c.map(v => v.toFixed(0)).join(',')).join(' '));
  console.log(`easy way ${L.route.length} m, trees ${L.trees.length}, cacti ${L.cacti.length}, coins ${L.coins.length}, flags ${L.checks.length}`);
}
console.log(bad ? `${bad} PROBLEMS` : 'all good'); process.exitCode = bad ? 1 : 0;
