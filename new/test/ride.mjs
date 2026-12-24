// Scripted riders. They can't say what is fun, only that skill pays, laziness doesn't, and nothing breaks.
import { Ride } from '../js/sim.js'; import { TUNE } from '../js/tuning.js'; import { rng } from '../js/land.js'; import assert from 'assert';
const DT = 1 / 120;
function ride(toy, secs, bot, tune = {}, bare) {
  const r = new Ride(toy, { ...TUNE, ...tune }), n = { fly: 0, air: 0, top: 0, best: 0 }; r.bot = {}; if (bare) r.land.place = () => ({ trees: [], rocks: [], coins: [] });
  for (let i = 0; i < secs / DT; i++) {
    const [s, hold, press] = bot(r, i * DT); r.step(s, !!hold, !!press, DT);
    assert([r.x, r.y, r.z, r.v, r.vy, r.h].every(Number.isFinite), 'numbers stay sane'); assert(r.y >= r.land.height(r.x, r.z) - 0.02, 'never under the ground');
    if (!r.ground) n.air += DT; for (const e of r.events) { n[e.type] = (n[e.type] || 0) + 1; if (e.chain) n.best = Math.max(n.best, e.chain); if (process.argv.includes('-v') && e.type === 'crash') console.log(toy, 'crash', e.kind, e.run | 0, e.v | 0); } r.events.length = 0;
  }
  return Object.assign(n, { dist: Math.round(r.x - 8), avg: (r.x - 8) / secs, top: r.top, falls: r.falls, coins: r.coins });
}
const show = (name, n) => (console.log(name.padEnd(34), `${n.dist} m, average ${n.avg.toFixed(1)}, top ${n.top.toFixed(1)} m/s, falls ${n.falls}, chain ${n.best}, air ${n.air.toFixed(1)} s, coins ${n.coins}`), n);
// Swings with the phone, back toward the middle of the valley, letting go once wound up this far.
const swing = (at, depth = 0.85) => (r) => {
  const b = r.bot; b.s ??= 1; if (r.mode !== 'ride') return [0]; const d = r.z - r.land.mid(r.x);
  if (r.charge >= at && r.side === b.s || Math.abs(d) > 9 && Math.sign(d) === b.s && r.h * b.s > 0.2) b.s = -b.s;
  return [b.s * depth];
};
const still = () => [0];
const open = (toy, secs, bot, tune) => ride(toy, secs, bot, tune, true);      // no trees: only the riding itself
const a = show('snow: hands still', open('snow', 60, still, { risk: 1 })), lazy = show('snow: tiny quick wiggles', open('snow', 60, (r, t) => [0.4 * Math.sin(t * 14)])), half = show('snow: half wind-ups', open('snow', 60, swing(0.5))), full = show('snow: full wind-ups', open('snow', 60, swing(0.97, 0.95)));
const held = show('snow: leaning right all the time', open('snow', 20, () => [1]));
assert(full.avg > half.avg && half.avg > a.avg * 1.2, 'deeper carving is faster'); assert(lazy.avg < half.avg, 'shaking the phone does not beat carving'); assert(held.falls > 3, 'you can fall');
const flat = new Ride('snow', TUNE); flat.land.height = () => 0; const fb = swing(0.9, 0.9); flat.bot = {}; let at20 = 0; for (let i = 0; i < 10 / DT; i++) { flat.step(fb(flat)[0], false, false, DT); if (!at20 && flat.v > 20) at20 = i * DT; } console.log('dead flat snow, carving: 20 m/s after', at20.toFixed(1), 's, at 10 s', flat.v.toFixed(1)); assert(flat.v > 20, 'carving alone makes speed on the flat');
const d0 = show('dunes: never holding', ride('dunes', 60, still)), d1 = show('dunes: always holding', ride('dunes', 60, () => [0, true]));
// Where a dive started now would come down, and whether that is a slope worth landing on.
const good = r => { if (r.ground) return [0, r.sl < -0.03]; let { x, y, vy } = r; for (let t = 0; t < 3; t += 0.03) { vy -= 22 * 2.3 * 0.03; y += vy * 0.03; x += r.vx * 0.03; if (y < r.land.height(x, r.z)) break; } return [0, r.land.height(x + 1, r.z) - r.land.height(x - 1, r.z) < -0.35]; };
const d2 = show('dunes: holding on the way down', ride('dunes', 60, good)), rnd = rng(4); let h = false; const d3 = show('dunes: random holding', ride('dunes', 60, () => { if (rnd() < 0.02) h = !h; return [0, h]; }));
assert(d2.avg > d0.avg * 1.2 && d2.avg > d1.avg * 1.2 && d2.avg > d3.avg, 'timing pays'); assert(d2.best >= 3, 'good landings chain');
for (let s = 0; s < 12; s++) { const q = rng(s); let k = 0, w = 0; ride(s % 2 ? 'snow' : 'dunes', 40, () => { if (q() < 0.03) k = q() * 2 - 1; if (q() < 0.03) w = !w; return [k, w, q() < 0.01]; }); }
console.log('new toys: all checks passed');
