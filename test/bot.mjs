// Plays the course without graphics: checks it can be finished, each star can be reached, and no road overlaps another.
import { buildLevel, pointOn, landAt } from '../js/level.js';
import { Sim } from '../js/sim.js';
import { TUNE } from '../js/tuning.js';
const L = buildLevel(), DT = 1 / 240, clamp = v => Math.max(-1, Math.min(1, v)), rnd = (a, b) => a + Math.random() * (b - a);
console.log('route', L.route.length, 'm, pieces', L.pieces.length, 'coins', L.coins.length);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function bot(sim, o = {}) {
  let i = 0, hold = 0, ease = 0;
  return () => {
    if (o.reset) { i = 0; }
    let bd = 1e9, bi = i; const from = sim.mode === 'crash' ? 0 : Math.max(0, i - 3), to = sim.mode === 'crash' || !i ? L.route.length : i + 25;
    for (let k = from; k < Math.min(to, L.route.length); k++) { const p = L.route[k].p, d = (p[0] - sim.x) ** 2 + (p[2] - sim.z) ** 2 + 4 * (p[1] - sim.y) ** 2; if (d < bd) { bd = d; bi = k; } }
    i = bi; const ahead = L.route[Math.min(L.route.length - 1, i + 3 + Math.round(sim.v * 0.25))].p;
    let press = false;
    if (sim.ground && hold <= 0) for (let k = i; k <= i + 1 && k < L.route.length; k++) if (L.route[k].jump && sim.v > 1) {
      const p = L.route[k].p, d = (p[0] - sim.x) * Math.cos(sim.h) + (p[2] - sim.z) * Math.sin(sim.h);
      if (d < 0.3 + (o.early || 0)) { press = true; hold = L.route[k].jump * 0.27; }
    }
    hold -= DT;
    const tgt = o.target && o.target(sim), q = tgt || ahead, spd = (o.speed || 1) * L.route[i].spd;
    return { fwd: sim.ground ? (ease += (Math.max(-0.7, Math.min(0.9, (spd - sim.v) * 0.7 + 0.15)) * Math.min(1, 0.45 + sim.v * 0.12) - ease) * 0.04) - (Math.abs(sim.lean) > 0.6 ? Math.sign(sim.lean) * 0.7 : 0) : 0.1, steer: clamp(wrap(Math.atan2(q[2] - sim.z, q[0] - sim.x) - sim.h) * 2.2), hold: hold > 0, press };
  };
}
if (process.argv[1].endsWith('bot.mjs')) {
  for (const [speed, early] of [[1, 0], [1, 0.6], [0.85, 0], [1.15, 0], [1.3, 0.3]]) {
    const s = new Sim(L, TUNE), b = bot(s, { speed, early }); let t = 0; const log = []; if (process.argv[2] === "stars") continue;
    while (t < 150 && s.falls < 12 && s.mode !== 'done') { s.step(b(), DT); t += DT; for (const e of s.events) if (e.type === 'crash') log.push(`${e.kind}@cp${s.check + 1}+${Math.hypot(e.x - L.checks[s.check].x, e.z - L.checks[s.check].z).toFixed(0)}m`); s.events.length = 0; }
    console.log(`speed x${speed} early ${early}: ${s.mode} ${s.time.toFixed(1)}s falls ${s.falls} coins ${s.coins}/${L.coins.length} stars ${s.stars}`, log.slice(0, 8).join(' '));
  }
  L.stars.forEach((q, e) => {
    let ok = 0; const N = 120; let c = 0; L.checks.forEach((k, i) => { if (Math.hypot(k.x - q[0], k.z - q[2]) < 85) c = i; });
    if (e === 0) c = 2; if (e === 1) c = 5; if (e === 2) c = 7;
    for (let k = 0; k < N; k++) {
      const s = new Sim(L, TUNE); s.check = c; s.started = true; s.place(L.checks[c], 4);
      const spd = rnd(5, 17), p = rnd(0.5, 2.5), w = rnd(-1, 1) * 3, from = rnd(5, 60), b = bot(s, {}); let hold = 0, t = 0;
      const rocks = L.pieces.filter(p => p.look === 'rock' && p.th >= 4 && p.th < 6.1 && p.r < 2.3); let ri = 0;
      while (t < 14 && !s.falls && !s.starGot[e]) {
        const i = b(); let press = i.press;
        if (e === 0) { const r = rocks[ri] || rocks[2]; if (s.ground === r) ri++; const d = Math.hypot(r.x - s.x, r.z - s.z);
          i.steer = clamp(wrap(Math.atan2(r.z - s.z, r.x - s.x) - s.h) * 2.5); i.fwd = clamp(((spd - 5) / 3 + 3.5 - s.v) * 0.5); press = false; if (s.ground && d < p + 4 && hold <= 0) { press = true; hold = 0.3; } }
        if (e === 1 && s.x > L.pads[0].x - 99) { const P = L.pads[1], d = Math.hypot(P.x - s.x, P.z - s.z), g = s.ground && d < 22 && !s.hitPad ? [P.x, 0, P.z] : s.hitPad ? q : null; if (d < 1.4 && s.ground) s.hitPad = 1; if (g) { i.steer = clamp(wrap(Math.atan2(g[2] - s.z, g[0] - s.x) - s.h) * 2.5); i.fwd = clamp((spd - s.v) * 0.5); } }
        if (e === 2) i.fwd = 1;
        if (press && hold <= 0) hold = 0.3; hold -= DT;
        s.step({ ...i, press, hold: hold > 0 || i.hold }, DT); t += DT; s.events.length = 0;
      }
      ok += s.starGot[e];
    }
    console.log(`star ${e + 1}: scripted tries reach it ${ok}/${N}`);
  });
  { const s = new Sim(L, TUNE); s.started = true; let t = 0; while (s.mode === 'ride' && t < 60) { s.step({ fwd: 0, steer: 0 }, DT); t += DT; } console.log('hands off, standing still: falls after', t.toFixed(1), 's'); }
  { const s = new Sim(L, TUNE); let t = 0; while (s.mode === 'ride' && t < 2.5) { s.step({ fwd: 1, steer: 0 }, DT); t += DT; } console.log('full tilt from standstill:', s.mode, 'v', s.v.toFixed(1)); }
  const wet = L.route.filter(r => !r.air && L.rivers.some(q => Math.abs((r.p[0] - q.x) * q.cos + (r.p[2] - q.z) * q.sin) < q.half - 1 && Math.hypot(r.p[0] - q.x, r.p[2] - q.z) < q.span && Math.hypot(r.p[0] - q.x, r.p[2] - q.z) > q.half + 1));
  console.log('trail points in the wrong river', wet.length);
  let close = 1e9; L.route.forEach((a, i) => L.route.forEach((b, j) => { if (j > i + 45) close = Math.min(close, Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2])); })); console.log('closest two parts of the trail get', close.toFixed(0), 'm');
  let poke = 0; for (const p of L.pieces) if (p.kind !== 'disc') for (let u = 0; u < p.len; u += 0.5) for (const w of [-p.hw, 0, p.hw]) { const q = pointOn(p, u, w); poke = Math.max(poke, landAt(L.land, q[0], q[2]) - q[1]); } console.log('land pokes through trail by at most', poke.toFixed(2));
  console.log('land grid', L.land.nx, L.land.nz, 'trees', L.trees.length);
}
