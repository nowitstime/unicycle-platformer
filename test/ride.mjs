// Scripted riders in the valley. They can't say what is fun, only that every star can be won the way it was meant,
// that the wrong move misses, that balance is a real risk but a fair one, and that nothing breaks.
import assert from 'assert';
import { Sim } from '../js/sim.js';
import { TUNE } from '../js/tuning.js';
import { height, stars, coins, gems, flags, solids, clamp, rng } from '../js/level.js';

const DT = 1 / 120, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), star = id => stars.find(s => s.id === id), dist = (m, s) => Math.hypot(s.x - m.x, s.z - m.z);
const aim = (m, x, z, k = 0.7) => clamp(wrap(Math.atan2(z - m.z, x - m.x) - m.h) * 3, -k, k), to = (m, id, k) => ({ steer: aim(m, star(id).x, star(id).z, k) });
function ride(m, secs, bot, until) {
  m.bot ??= {}; for (let i = 0; i < secs / DT; i++) {
    m.step({ steer: 0, fwd: 1, hold: true, press: false, ...bot(m, i * DT) }, DT);
    assert([m.x, m.y, m.z, m.v, m.vy, m.h, m.lean].every(Number.isFinite), 'numbers stay sane'); if (m.mode === 'ride') assert(m.y >= height(m.x, m.z) - 0.05, 'never under the ground'); assert(Math.hypot(m.x, m.z) < 260, 'stays in the valley');
    m.events.length = 0; if (until?.(m)) return i * DT;
  }
  return -1;
}
const at = id => { const m = new Sim({ ...TUNE }); m.flag = flags.find(f => f.id === id); m.toFlag(); return m; };
const wins = (id, bot, secs = 14) => { const m = at(id), t = ride(m, secs, bot, m => m.starGot.has(id) || m.falls > 0 && secs < 15); return m.starGot.has(id) ? t : -1; };
const say = (name, t) => (console.log(name.padEnd(44), t < 0 ? 'missed' : `won in ${t.toFixed(1)} s`), t >= 0);

// Every star, with the move it is about, and without it.
const leap = press => m => ({ ...to(m, 'leap'), press: press && m.ground && dist(m, star('leap')) < 42.5 && dist(m, star('leap')) > 38 });
assert(say('Lake leap: full speed and a jump', wins('leap', leap(true)))); assert(!say('Lake leap: at a crawl', wins('leap', m => ({ ...leap(true)(m), fwd: dist(m, star('leap')) > 44 && m.v > 9 ? -0.5 : 0 }))));
const humps = hop => m => { const d = dist(m, star('humps')); return { ...to(m, 'humps'), press: hop && m.ground && (m.on && d < 23.5 || m.sl > 0.02 && d > 32 && m.landT < 0.1 || m.sl > 0.1 && d > 35 && m.landT > 0.5) }; };
assert(say('Over the humps: hopping', wins('humps', humps(true)))); assert(!say('Over the humps: never jumping', wins('humps', humps(false))));
const rock = (start, flip) => m => { const d = dist(m, star('rock')), wall = m.y < 6.5 ? d - 12 : d - 4, q = to(m, 'rock'); if (m.y < 6.5 && wall > 12 && m.v > 13) q.fwd = 0; if (m.ground && wall < start && wall > 1) q.press = true; if (flip && !m.ground && !m.flipped && m.vy < 5) { q.fwd = -1; q.press = true; } return q; };
assert([9, 8, 7, 6].filter(s => say(`High rock: backflip from ${s} m`, wins('rock', rock(s, true)))).length >= 3, 'the backflip has a fair window'); assert(!say('High rock: jumping only', wins('rock', rock(7, false))));
const slab = solids.find(o => o.look === 'slab'), kick = (from, tap) => m => { const q = { steer: m.bot.off ? 0 : aim(m, slab.x, slab.z) }; if (!m.bot.off) q.press = m.ground && dist(m, slab) < from || tap && !m.ground && (!!m.wall || !!m.ahead(0.05).wall); if (!m.ground && Math.abs(wrap(m.h + 1.745)) > 0.7) m.bot.off = true; if (m.bot.off) q.fwd = 0; return q; };
assert([8, 7, 6, 5].filter(s => say(`Pale stone: wall kick, jumping from ${s} m`, wins('slabs', kick(s, true)))).length >= 3, 'the wall kick has a fair window'); assert(!say('Pale stone: no kick', wins('slabs', kick(7, false))));
const gap = flip => m => { const d = dist(m, star('gap')); return { ...to(m, 'gap'), press: m.ground && d < 42.5 && d > 38 || flip && !m.ground && !m.flipped && d < 36 && m.vy < 2 }; };
assert(say('Long gap: front flip', wins('gap', gap(true)))); assert(!say('Long gap: jumping only', wins('gap', gap(false))));
assert(say('Runaway star: carving after it', wins('runaway', (m, t) => { const r = Math.hypot(m.x, m.z), want = Math.atan2(m.z, m.x) + Math.PI / 2 + clamp((r - 76) * 0.03, -0.6, 0.6) + Math.sin(t * 3) * 0.4; return { steer: clamp(wrap(want - m.h) * 3, -0.95, 0.95) }; }, 40)));
const F = flags.find(f => f.id === 'gully'), along = (m, x, z) => (x - m.x) * Math.cos(F.h) + (z - m.z) * Math.sin(F.h), gully = m => { let g = gems.findIndex((p, i) => !m.gemGot.has(i) && along(m, p[0], p[2]) > 1); const t = g < 0 ? star('gully') : { x: gems[g][0], z: gems[g][2] }; if (along(m, star('gully').x, star('gully').z) < -4) m.toFlag(); return { steer: aim(m, t.x, t.z, 0.95), fwd: 0.4 }; };
assert(say('Six blue gems, then the star', wins('gully', gully, 60)));

// A hundred coins, by wandering from one to the next.
{ const m = at(flags[0].id); m.bot = { no: new Set(), t: 0 }; const t = ride(m, 900, (m, now) => { const b = m.bot; if (b.i === undefined || m.coinGot.has(b.i) || now - b.t > 14) { if (b.i !== undefined && !m.coinGot.has(b.i)) b.no.add(b.i); let d = 1e9; b.t = now; b.i = undefined; coins.forEach((c, i) => { if (m.coinGot.has(i) || b.no.has(i)) return; const q = Math.hypot(c[0] - m.x, c[2] - m.z) + Math.abs(wrap(Math.atan2(c[2] - m.z, c[0] - m.x) - m.h)) * 12; if (q < d) { d = q; b.i = i; } }); if (b.i === undefined) b.no.clear(); } const c = coins[b.i ?? 0], e = Math.hypot(c[0] - m.x, c[2] - m.z); return { steer: aim(m, c[0], c[2], 0.75), fwd: m.v > 11 ? 0 : 0.5, press: m.ground && c[1] - m.y > 2.2 && e < 5 }; }, m => m.starGot.has('coins')); say(`A hundred coins, wandering (${m.falls} falls)`, t); console.log('  coins', m.coinGot.size); assert(t > 0); }

// Balance: slowing to a stop drops you, a knock can be saved by straightening and not by leaning on.
const put = v => { const m = at(flags[0].id); m.put(-76, 0, -Math.PI / 2, v); m.safe = -1; return m; }, down = m => m.mode === 'crash';
const stop = ride(put(10), 12, () => ({ fwd: -1 }), down); console.log('Braking to a stop: falls after', stop.toFixed(1), 's'); assert(stop > 1 && stop < 6);
for (const [k, s, falls] of [[1, 0, false], [1, 0.4, false], [0.4, 0.8, false], [1, 1, true]]) { const m = put(15); m.knock(k); const t = ride(m, 2, () => ({ steer: s, fwd: 0.5 }), down); console.log(`Knock ${k}, then lean ${s}:`, t < 0 ? 'saved' : 'fell'); assert.equal(t >= 0, falls); }
const ring = (m, k = 0.6) => { const r = Math.hypot(m.x, m.z); return clamp(wrap(Math.atan2(m.z, m.x) + Math.PI / 2 + (r - 76) * 0.03 - m.h) * 3, -k, k); };
for (const [name, f, lo, hi] of [['Hands level', 0, 6, 11], ['Full push', 1, 18, 26]]) { const m = at(flags[0].id); m.put(-76, 0, -Math.PI / 2, 0); ride(m, 10, m => ({ steer: ring(m), fwd: f })); console.log(`${name}: ${m.v.toFixed(1)} m/s after 10 s, falls ${m.falls}`); assert(m.v > lo && m.v < hi && !m.falls); }

// Riders who press anything, anywhere.
let falls = 0; for (let n = 0; n < 8; n++) { const r = rng(n + 1), m = at(flags[n % flags.length].id), b = { steer: 0, fwd: 1, hold: false }; ride(m, 60, () => { if (r() < 0.02) b.steer = r() * 2 - 1; if (r() < 0.01) b.fwd = r() * 2 - 0.6; if (r() < 0.02) b.hold = !b.hold; if (r() < 0.0005) m.retry(); return { ...b, press: r() < 0.01 }; }); falls += m.falls; } console.log('Random riders, 8 minutes:', falls, 'falls'); assert(falls > 4, 'you can fall');
console.log('Valley: all good');
