// Taps a second time at every moment around a landing, on flat, rising and falling ground, and says what each tap did.
import { Sim } from '../js/sim.js'; import { TUNE } from '../js/tuning.js'; import { indexPieces } from '../js/level.js';
const DT = 1 / 240, N = 400, SLOPES = { flat: 0, 'uphill 25%': 0.25, 'downhill 25%': -0.25 };
let bad = 0;
const world = k => { const H = new Float32Array((N + 1) * 5); for (let j = 0; j < 5; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = (i * 2 - 20) * k;
  const L = { pieces: [], coins: [], stars: [], pads: [], rivers: [], checks: [{ x: 0, y: 0, z: 0, h: 0 }], finish: { x: 1e9, y: 0, z: 0, h: 0 }, land: { x0: -20, z0: -4, nx: N, nz: 4, cell: 2, H, D: new Float32Array(H.length) } };
  if (globalThis.WALL) L.pieces.push(globalThis.WALL); indexPieces(L); return L; };
const start = (L, v) => { const s = new Sim(L, TUNE); s.started = true; s.v = v; s.safe = 0; for (let i = 0, g = 0; i < 2000 && g < 60; i++) { s.step({ fwd: 0.6, steer: 0, hold: false, press: false }, DT); g = s.ground ? g + 1 : 0; } s.v = v; s.events.length = 0; return s; };
function run(L, v, hold, tapAt, stop) {           // tapAt: seconds after takeoff for the second tap. null = never
  const s = start(L, v), ev = []; let landed = null;
  for (let i = 0, t = 0; t < 4; i++, t += DT) {
    const second = tapAt !== null && Math.abs(t - tapAt) < DT / 2;
    s.step({ fwd: 0.6, steer: 0, hold: t < hold || (tapAt !== null && t >= tapAt && t < tapAt + 0.05), press: i === 0 || second }, DT);
    for (const e of s.events) { if (e.type === 'land' && landed === null) landed = t; if (e.type !== 'leave') ev.push([e.type, t]); } s.events.length = 0;
    if (s.mode !== 'ride' || stop && landed !== null) break;
  }
  return { ev, landed, s };
}
const label = r => { const e = r.ev.map(x => x[0]).slice(1), i = e.indexOf('land'); return e.includes('crash') ? 'CRASH' : e[0] === 'flip' ? 'flip' : i >= 0 && e.slice(i + 1, i + 3).join() === 'hop,jump' ? (e.slice(i + 3).includes('flip') ? 'HOP+FLIP' : 'hop') : e.slice(i + 1)[0] === 'jump' ? (e.slice(i + 2).includes('flip') ? 'JUMP+FLIP' : 'jump') : 'NOTHING'; };
for (const [name, k] of Object.entries(SLOPES)) for (const v of [8, 16, 26]) for (const [jn, hold] of [['tap', 0.05], ['held', 0.3]]) {
  const L = world(k), T = run(L, v, hold, null, true).landed; let last = '', out = [];
  for (let d = -0.6; d <= 0.3; d += 0.02) { if (T + d < 0.08) continue; const r = label(run(L, v, hold, Math.round((T + d) / DT) * DT)); if (/[A-Z]/.test(r)) bad++; if (r !== last) { out.push(`${d.toFixed(2)} ${r}`); last = r; } }
  console.log(`${name}, ${v} m/s, ${jn} jump:`.padEnd(38), out.join(' | '));
}
// A real wall must still kick, from a tap a moment before touching it or just after.
globalThis.WALL = { kind: 'line', x: 30, y: 12, z: -9, h: Math.PI / 2, cos: 0, sin: 1, len: 18, hw: 0.6, f: () => 0, look: 'wall', th: 20 };
for (const v of [10, 16]) { const L = world(0), out = []; let last = '';
  for (let d = -0.4; d <= 0.25; d += 0.03) {
    const s = start(L, v); let t = 0, n = 0; while (s.x < 29.4 - v * 0.6 && n++ < 9999) { s.v = v; s.step({ fwd: 0.6, steer: 0, hold: false, press: false }, DT); } s.events.length = 0;
    const T = (29.4 - s.x) / v, e = []; for (; t < 1.5 && s.mode === 'ride'; t += DT) { s.step({ fwd: 0, steer: 0, hold: t < 0.3, press: t === 0 || Math.abs(t - T - d) < DT / 2 }, DT); for (const q of s.events) e.push(q.type); s.events.length = 0; }
    const r = e.includes('wall') ? 'kick' : e.includes('flip') ? 'flip' : 'no kick'; if (Math.abs(d) < 0.14 && r !== 'kick') bad++; if (r !== last) { out.push(`${d.toFixed(2)} ${r}`); last = r; } }
  console.log(`wall at ${v} m/s:`.padEnd(38), out.join(' | ')); }
console.log(bad ? `${bad} taps did nothing or something unwanted` : 'every tap did what it should'); process.exitCode = bad ? 1 : 0;
