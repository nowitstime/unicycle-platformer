// The riding rules. No graphics, so scripted riders can test them.
// Input each step: steer and fwd (-1..1, from tilt), hold (finger down), press (true once per tap).
import { height, near, topOf, inside, clamp, mix, smooth, stars, coins, flags, gems, WATER, RING } from './level.js';
export const R = 0.42;
const STEP = 0.55, { cos, sin, hypot, abs, sign, PI } = Math;

export class Sim {
  constructor(tune, saved = {}) { this.T = tune; this.events = []; this.clock = 0; this.starGot = new Set(saved.stars); this.coinGot = new Set(saved.coins); this.gemGot = new Set(saved.gems); this.best = saved.best || {}; this.falls = 0; this.top = 0; this.fails = {}; this.run = { t: PI, v: 0, awake: false }; this.flag = flags[0]; this.toFlag(); }
  emit(type, d) { this.events.push({ type, ...d }); }
  put(x, z, h, v, y = null) {
    Object.assign(this, { mode: 'ride', x, z, h, v, lean: 0, leanV: 0, shaken: 0, risk: 0, charge: 0, side: 0, full: false, push: 0, vy: 0, ground: true, air: 0, buffer: 0, coyote: 0, held: 0, landT: 9, hops: 0, flip: null, flipped: false, wall: null, loan: 0, safe: 1.2, crashT: 0, trail: [], trailT: 0, saveT: 0 });
    this.y = this.ground_(x, z, y === null ? 99 : y + 1); this.vx = v * cos(h); this.vz = v * sin(h); this.slopes();
  }
  toFlag() { const f = this.flag; if (f.id === 'runaway') this.wakeRunner(f); this.put(f.x, f.z, f.h, f.v); this.emit('up', { flag: true }); }
  wakeRunner(f) { this.run.t = Math.atan2(f.z, f.x) + 0.42; this.run.v = 12; this.run.awake = true; }
  // Tap Retry: back to the run-up of whatever you were last trying.
  retry() { this.fail(); this.toFlag(); }
  fail() { const f = this.flag; if (this.starGot.has(f.id)) return; const n = this.fails[f.id] = (this.fails[f.id] || 0) + 1; if (n % 3 === 2) this.emit('tip', { text: f.tip }); }

  // Highest ground at or below y (plus a step), with how it leans in this.gx, this.gz.
  ground_(x, z, y) { let b = height(x, z); this.on = null; for (const o of near(x, z)) if (o.l && inside(o, x, z)) { const t = topOf(o, x, z); if (t > b && t <= y + STEP) { b = t; this.on = o; } } return b; }
  slopes() {
    const o = this.on; if (o) { const k = (o.y1 - o.y0) / (2 * o.l); this.gx = k * o.c; this.gz = k * o.s; } else { const e = 0.4; this.gx = (height(this.x + e, this.z) - height(this.x - e, this.z)) / (2 * e); this.gz = (height(this.x, this.z + e) - height(this.x, this.z - e)) / (2 * e); }
    const c = cos(this.h), s = sin(this.h); this.sl = this.gx * c + this.gz * s; this.cross = -this.gx * s + this.gz * c;
  }
  // Something solid at this spot whose side you would hit at height y: { o, nx, nz } or null.
  side_(x, z, y) {
    for (const o of near(x, z)) {
      if (o.rad) { const dx = x - o.x, dz = z - o.z, d = hypot(dx, dz) || 1; if (d < o.rad + 0.3 && y < o.y + 7 * o.s) return { o, nx: dx / d, nz: dz / d, out: o.rad + 0.3 - d }; continue; }
      if (!inside(o, x, z, 0.3)) continue; const t = topOf(o, x, z); if (t <= y + STEP || t - o.deep > y + 1.6) continue;
      const dx = x - o.x, dz = z - o.z, u = dx * o.c + dz * o.s, w = -dx * o.s + dz * o.c, pu = o.l + 0.3 - abs(u), pw = o.w + 0.3 - abs(w);
      return pu < pw ? { o, nx: o.c * sign(u), nz: o.s * sign(u), out: pu, top: t } : { o, nx: -o.s * sign(w), nz: o.c * sign(w), out: pw, top: t };
    }
    return null;
  }

  step(i, dt) {
    const T = this.T; this.clock += dt; this.runner(dt);
    if (this.mode === 'crash') { this.crashT += dt; this.v *= Math.exp(-3 * dt); const x = this.x + cos(this.h) * this.v * dt, z = this.z + sin(this.h) * this.v * dt; if (!this.side_(x, z, this.y)) { this.x = x; this.z = z; } this.y = Math.max(this.wet ? WATER - 1 : -9, this.ground_(this.x, this.z, this.y)); if (this.crashT > 0.85 || i.press && this.crashT > 0.25) this.back(); return; }
    let steer = clamp(i.steer, -1, 1); const fwd = clamp(i.fwd, -1, 1); this.fwd = fwd; this.safe -= dt; this.saveT -= dt;
    this.buffer = i.press ? 0.15 : this.buffer - dt; this.held = i.hold ? this.held + dt : 0;

    // BALANCE. The rider's lean chases the phone. Speed makes that firm. Going slow or taking a knock makes it loose and swaying,
    // and leaning hard while it sways tips you over. Straighten up and you save it.
    const slow = this.ground && this.safe < 0 ? 1 - smooth(1.2, T.steady, this.v) : 0, loose = clamp(Math.max(this.shaken, slow) * T.wobble, 0, 1.2), k = 200 * (1 - 0.72 * Math.min(1, loose)), sway = loose * (30 * sin(this.clock * 6.3) + 14 * sin(this.clock * 10.1 + 1));
    this.leanV += (k * (steer - this.lean) - (24 - 13 * Math.min(1, loose)) * this.leanV + sway + (slow * 110 + this.shaken * 55) * T.wobble * this.lean) * dt; this.lean += this.leanV * dt;
    if (this.shaken > 0) { this.shaken = Math.max(0, this.shaken - dt * 0.75); if (this.shaken < 0.12 && this.saveT > 0) { this.saveT = 0; this.emit('save'); } }
    if (abs(this.lean) > 1.38) { if (this.ground && this.safe < 0 && T.wobble > 0) return this.crash(slow > 0.5 ? 'slow' : 'tip'); this.lean = sign(this.lean) * 1.38; this.leanV = 0; }
    steer = clamp(this.lean, -1.1, 1.1);

    this.h += steer * T.turn / (1 + this.v / 22) * (this.ground ? smooth(0, 3, this.v) : 0.55) * dt;
    if (this.push > 0) { const p = Math.min(this.push, (this.push * 7 + 2) * dt); this.push -= p; this.v += p; }
    if (this.ground) this.roll(steer, fwd, dt); else this.fly(fwd, i.hold, dt);
    if (this.mode !== 'ride') return;
    this.v = Math.min(this.v, T.maxSpeed); this.top = Math.max(this.top, this.v);
    if (this.y < WATER - 0.25 && hypot(this.x, this.z) < 60) { this.wet = true; return this.crash('water'); }
    this.collect();
  }

  roll(steer, fwd, dt) {
    const T = this.T, a = abs(steer), s = sign(steer), v = this.v; this.landT += dt; if (this.landT > 0.2) this.hops = 0;
    // Carving.
    if (this.charge > 0 && s !== this.side && a > 0.05) this.release();
    if (a > 0.25 && this.shaken < 0.3) { this.side = s; this.charge = Math.min(1, this.charge + a ** 1.5 * T.charge * smooth(4, 9, v) * dt); } else this.charge = Math.max(0, this.charge - 1.1 * dt);
    if (this.charge >= 1 !== this.full) { this.full = this.charge >= 1; if (this.full) this.emit('full'); }
    const over = a - 0.78; this.risk = clamp(this.risk + (over > 0 && this.full ? (0.35 + over * 1.8) * T.risk * smooth(9, 16, v) : -2.5) * dt, 0, 1); if (this.risk >= 1) { this.risk = 0; this.charge = 0; this.knock(1); this.leanV += s * 5; this.emit('slip'); }

    const n = 1 / hypot(1, this.sl), hill = -T.gravity * this.sl * n * 0.85, d = T.drag * v * v + 0.035 * v;
    let acc; if (fwd > 0) acc = fwd * T.push * mix(0.55, 1, clamp(v / 7, 0, 1)) * clamp((T.pushTop - v) / 7, 0, 1) - d * (v > T.pushTop - 2 ? mix(1, T.keep, fwd) : 0.5); else acc = fwd * T.brake * (fwd < 0 ? 1 : 0) - d;
    acc += hill; if (fwd >= 0 && v < T.cruise) acc = Math.max(acc, (T.cruise - v) * (v < 4.5 ? 4 : 0.9));                 // the rider keeps pedalling, also uphill: never stuck
    this.v = Math.max(0, v + acc * dt); this.h -= clamp(this.cross, -1.2, 1.2) * T.gravity * 0.22 / Math.max(9, v) * dt;
    if (this.buffer > 0) return this.jump();

    const f = this.v * n; this.vx = f * cos(this.h); this.vz = f * sin(this.h); this.vy = f * this.sl;
    const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt, w = this.side_(nx, nz, this.y); if (w) return this.bump(w);
    const flyY = this.y + this.vy * dt; this.x = nx; this.z = nz; const g = this.ground_(nx, nz, this.y), q = 0.22;
    // Off an edge or over a crest: fly when the ground really falls away. Small dips are just ridden.
    if (flyY > g - 0.001) { const o = this.on, far = this.ground_(nx + this.vx * q, nz + this.vz * q, flyY + this.vy * q); this.on = o; if (flyY - g > 0.3 || flyY + this.vy * q - T.gravity * q * q / 2 - far > 0.25 && this.v > 7) { this.y = Math.max(g, flyY); this.takeoff(f); this.coyote = 0.15; this.emit('leave'); return; } }
    this.y = g; this.slopes(); this.keepTrail(dt);
  }
  release() {
    const c = this.charge, T = this.T; this.charge = 0; this.full = false; this.risk = 0; if (c < 0.15) return;
    this.swings = this.clock - (this.swingT || -9) < 2.6 && c > 0.4 ? this.swings + 1 : 1; this.swingT = this.clock;
    const gain = T.kick * c ** 1.7 * clamp((39 - this.v) / 18, 0, 1); this.push += gain; this.emit('kick', { power: c, side: this.side, n: this.swings });
  }
  knock(k) { if (this.safe > 0) k *= 0.4; this.shaken = Math.min(1.1, this.shaken + k); this.saveT = 3; }
  takeoff(v) { this.ground = false; this.v = v; this.air = 0; this.flip = null; this.flipped = false; this.wall = null; this.loan = 0; this.risk = 0; this.coyote = 0; this.jumped = false; }
  jump() {
    const T = this.T, f = this.v / hypot(1, this.sl), up = f * this.sl; if (this.charge > 0.15) this.release(); this.buffer = 0; let n = 0;
    // A timed hop: jumping again right as you land. The land decides what it pays.
    if (this.landT < 0.15 && this.fwd > -0.3) { const down = clamp(-this.landSl / 0.18, 0, 1), cap = mix(T.hopFlat, T.hopMax, down); this.push += T.hop * clamp((cap - this.v) / 5, 0, 1) * (this.landSl > 0.15 ? 0.3 : 1); n = ++this.hops; } else this.hops = 0;
    this.takeoff(f); this.vy = Math.max(0, up) * 0.8 + T.jump; this.jumped = true; this.landT = 9; this.emit(n ? 'hop' : 'jump', { n });
  }

  // What this flight meets first: seconds to the ground, or to a wall.
  ahead(t) { let { x, y, z, vy } = this; const q = 0.02; for (let k = q; k <= t; k += q) { vy -= this.T.gravity * q; x += this.vx * q; z += this.vz * q; y += vy * q; const w = this.side_(x, z, y); if (w && !(w.top < y + 0.95) && (w.nx * this.vx + w.nz * this.vz) < -2) return { wall: k, o: w.o }; if (y <= this.ground_(x, z, y + 0.3)) return { land: k }; } return {}; }
  fly(fwd, hold, dt) {
    const T = this.T; this.air += dt; this.coyote -= dt;
    if (this.wall && (this.wall.t += dt) > 0.2) this.wall = null;
    if (this.buffer > 0) {
      if (this.coyote > 0) { this.sl = this.v > 1 ? clamp(this.vy / this.v, -0.6, 0.6) : 0; return this.jump(); }
      if (this.wall && (this.wall.o.look === 'slab' || this.flipped || fwd >= -0.22)) return this.wallKick(this.wall);
      const a = this.ahead(0.2);
      // Near a wall the tap waits for it. Near the ground it is the next jump. Otherwise it is a flip.
      const back = fwd < -0.22, go = !this.flipped && back && a.wall && a.o.look !== 'slab';                              // leaning back at a rock means up, not off
      if (a.wall && !go) this.buffer = Math.max(this.buffer, 0.05); else if (a.land && (a.land < 0.17 || this.flipped)) this.buffer = Math.max(this.buffer, 0.05); else if (!this.flipped) this.doFlip(back ? -1 : 1);
    }
    const up = this.vy > 0, g = T.gravity * (up ? this.jumped && !this.flipped ? hold && this.air < T.holdTime ? 0.42 : hold ? 1 : 1.45 : 1 : this.flipped && this.flipDir > 0 ? 0.72 : 1.05 + 0.25 * Math.max(0, fwd) + 0.12 * Math.min(0, fwd));
    this.vy = Math.max(-34, this.vy - g * dt);
    this.v = clamp(this.v + (fwd > 0 ? this.v < T.pushTop ? fwd * 4 : 0 : fwd * (this.flipped && this.flipDir < 0 ? 0 : 7)) * dt, 0, T.maxSpeed);    // a little say over how far you go
    this.vx = this.v * cos(this.h); this.vz = this.v * sin(this.h);
    if (this.flip) { this.flip.t += dt; if (this.flip.t >= this.flip.len) this.flip = null; }
    const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt, ny = this.y + this.vy * dt, w = this.side_(nx, nz, ny);
    if (w && !(w.o.l && topOf(w.o, this.x, this.z) < this.y + 0.05 && inside(w.o, this.x, this.z))) {
      if (w.top - ny < 0.95 && this.vy < 7) { this.x = nx - w.nx * 0.35; this.z = nz - w.nz * 0.35; this.y = w.top; this.vy = 0; return this.land(true); }         // clip the lip: helped up
      const into = -(this.vx * w.nx + this.vz * w.nz); if (into > 0) {
        this.wall = { nx: w.nx, nz: w.nz, vx: this.vx, vz: this.vz, t: 0, v: this.v, o: w.o }; if (this.buffer > 0) return this.wallKick(this.wall);
        const tx = this.vx + w.nx * into, tz = this.vz + w.nz * into, sp = hypot(tx, tz); if (into > 5) { this.emit('bonk', { into }); if (w.o.look !== 'slab') this.knock(into / 30); } this.v = sp * 0.9; if (sp > 1.5) this.h = Math.atan2(tz, tx); else this.v = 0;
      }
      this.x += w.nx * Math.max(0.01, w.out * 0.3); this.z += w.nz * Math.max(0.01, w.out * 0.3); this.y = Math.max(ny, height(this.x, this.z));
    } else { this.x = nx; this.z = nz; this.y = ny; }
    const g0 = this.ground_(this.x, this.z, Math.max(this.y, this.y - this.vy * dt)); if (this.y <= g0) { this.y = g0; this.land(false); }
  }
  doFlip(dir) {
    const T = this.T; this.buffer = 0; this.flipped = true; this.flipDir = dir; this.flip = { dir, t: 0, len: dir > 0 ? 0.55 : 0.62 };
    if (dir > 0) { this.vy = Math.max(this.vy, T.frontUp); this.loan = Math.min(T.frontPush, Math.max(0, T.maxSpeed - this.v)); this.v += this.loan; } else { this.vy = Math.max(this.vy, T.backUp); this.v *= T.backKeep; }
    this.emit('flip', { dir });
  }
  wallKick(w) {
    const T = this.T; let vx = w.vx, vz = w.vz; const into = vx * w.nx + vz * w.nz; vx -= 2 * into * w.nx; vz -= 2 * into * w.nz; const sp = Math.max(10, w.v * T.wallKeep); this.h = Math.atan2(vz, vx); this.takeoff(sp); this.vy = T.wallUp; this.buffer = 0; this.x += w.nx * 0.1; this.z += w.nz * 0.1; this.vx = cos(this.h) * sp; this.vz = sin(this.h) * sp; this.leanV = 0; this.emit('wall', { nx: w.nx, nz: w.nz });
  }
  land(lip) {
    const T = this.T; this.ground_(this.x, this.z, this.y + 0.1); this.slopes(); const n = 1 / hypot(1, this.sl), down = clamp(-this.sl / 0.25, 0, 1), before = this.v; this.v -= this.loan * (1 - down); this.loan = 0;
    const hit = lip ? 2 : Math.max(0, (before * this.sl - this.vy) * n), run = lip ? this.v : Math.max(this.v * 0.55, (this.v + this.vy * this.sl) * n), gain = run - before, air = this.air; this.v = run; this.ground = true; this.vy = 0; this.wall = null;
    const f = this.flip; this.flip = null; let clean = true; if (f && f.t < f.len * 0.8) { clean = false; if (f.t < f.len * 0.45 && this.safe < 0) return this.crash('bail'); this.knock(0.7); }
    if (hit > 23) { clean = false; this.knock(clamp((hit - 23) / 12, 0.15, 0.95)); } this.landT = air > 0.25 ? 0 : 9; this.landSl = this.sl;
    if (air > 0.12) this.emit('land', { hit, air, clean, gain, flip: this.flipped ? this.flipDir : 0, smooth: clean && air > 0.35 && gain > 1.2 }); this.flipped = false;
  }
  // Riding into something. Things never kill you by brushing them: you slide along and wobble. Only a trunk hit square and fast throws you.
  bump(w) {
    const into = -(cos(this.h) * w.nx + sin(this.h) * w.nz), v = this.v; this.x += w.nx * w.out; this.z += w.nz * w.out; if (into <= 0) return;
    if (into > 0.82 && v > 19 && w.o.rad && this.safe < 0) return this.crash('hit');
    const tx = cos(this.h) + w.nx * into, tz = sin(this.h) + w.nz * into; if (into > 0.9) { if (v > 3) { this.emit('bonk', { into: v }); this.knock(0.3 + v / 45); } this.v = 2; this.h += (this.clock * 7 % 2 < 1 ? 1 : -1) * 0.9; } else { this.h = Math.atan2(tz + w.nz * 0.06, tx + w.nx * 0.06); this.v *= 1 - 0.35 * into; if (v * into > 4) { this.emit('bonk', { into: v * into }); this.knock(v * into / 32); } }
  }
  crash(kind) { this.falls++; this.mode = 'crash'; this.crashT = 0; this.emit('crash', { kind, side: sign(this.lean) || 1, v: this.v }); this.flip = null; this.push = 0; this.charge = 0; }
  keepTrail(dt) { if ((this.trailT += dt) < 0.2 || this.shaken > 0.2 || this.on && this.on.look !== 'rock' || height(this.x, this.z) < 0.4) return; this.trailT = 0; this.trail.push([this.x, this.z, this.h, this.v, this.y]); if (this.trail.length > 30) this.trail.shift(); }
  // After a fall: a moment before it, already rolling. Fall again right away and it goes further back.
  back() { this.wet = false; this.fail(); const again = this.clock - (this.backT || -99) < 5, t = this.trail; this.backT = this.clock; const p = t[Math.max(0, t.length - (again ? 16 : 7))]; if (!p) return this.toFlag(); const old = t.slice(0, Math.max(1, t.length - 7)); this.put(p[0], p[1], p[2], clamp(p[3], 8, 15), p[4]); this.trail = old; this.emit('up', {}); }

  // The runaway star keeps just ahead: it waits if you fall behind and bolts when you are close.
  runner(dt) {
    const s = stars.find(s => s.run !== undefined), r = this.run; if (this.starGot.has(s.id)) return; const x = cos(r.t) * RING, z = sin(r.t) * RING, d = hypot(x - this.x, z - this.z);
    if (!r.awake && d < 16) { r.awake = true; this.emit('bolt'); } const want = !r.awake ? 0 : d > 55 ? 3 : d > 28 ? 13 : 19; r.v += clamp(want - r.v, -14 * dt, 11 * dt); if (r.awake && d > 110) { r.awake = false; } r.t += r.v / RING * dt; r.hop = abs(sin(this.clock * (r.v > 1 ? 9 : 2.5))) * (r.v > 1 ? 0.7 : 0.25); s.x = x; s.z = z; s.y = height(x, z) + 1.3 + r.hop;
  }
  collect() {
    const y = this.y + 0.9, hit = (p, r) => abs(p[0] - this.x) < r && abs(p[2] - this.z) < r && abs(p[1] - y) < r + 0.5;
    for (let i = 0; i < coins.length; i++) if (!this.coinGot.has(i) && hit(coins[i], 1.7)) { this.coinGot.add(i); this.emit('coin', { i }); if (this.coinGot.size === 100) this.star(stars.find(s => s.id === 'coins')); }
    for (let i = 0; i < gems.length; i++) if (!this.gemGot.has(i) && hit(gems[i], 2.3)) { this.gemGot.add(i); this.emit('gem', { i, n: this.gemGot.size }); }
    for (const s of stars) if (!s.hidden && !this.starGot.has(s.id) && !(s.locked && this.gemGot.size < gems.length) && hit([s.x, s.y, s.z], 2.1)) this.star(s);
    for (const f of flags) if (f !== this.flag && this.ground && hypot(f.x - this.x, f.z - this.z) < 7) { this.flag = f; this.emit('flag', { f }); }
  }
  star(s) { if (this.starGot.has(s.id)) return; this.starGot.add(s.id); this.emit('star', { s, n: this.starGot.size }); }
}

