// The riding rules for both toys. No graphics, so scripted riders can test them.
// Tilt gives one number, steer (-1 left .. 1 right). The other input is one finger: press and hold.
import { Snow, Dunes, CHUNK, clamp, mix } from './land.js';
export const R = 0.42;
const g2 = [0, 0];

export class Ride {
  constructor(toy, tune) { this.T = tune; this.toy = toy; this.land = toy === 'dunes' ? new Dunes() : new Snow(); this.events = []; this.best = 0; this.reset(); }
  reset() { this.x = 8; this.z = 0; this.coins = 0; this.falls = 0; this.top = 0; this.got = new Set(); this.passed = new Set(); this.up(9); this.from = this.x; }
  // Back on the wheel, rolling, right where you are.
  up(v) {
    Object.assign(this, { mode: 'ride', h: 0, v, lean: 0, leanV: 0, charge: 0, side: 0, risk: 0, chain: 0, chainT: 0, push: 0, air: 0, vy: 0, ground: true, buffer: 0, coyote: 0, held: 0, safe: 2.5, crashT: 0, flip: null, roll: this.roll || 0, heavy: false, from: this.x, full: false });
    if (this.toy === 'snow') this.z = clamp(this.z, this.land.mid(this.x) - 22, this.land.mid(this.x) + 22);
    this.y = this.land.height(this.x, this.z); this.vx = v; this.vz = 0; this.read();
  }
  get run() { return Math.max(0, this.x - this.from); }
  emit(type, d) { this.events.push({ type, ...d }); }
  // Slope along the way you are going, and across it.
  read() { this.land.slope(this.x, this.z, g2); const c = Math.cos(this.h), s = Math.sin(this.h); this.sl = g2[0] * c + g2[1] * s; this.cross = -g2[0] * s + g2[1] * c; }

  step(steer, hold, press, dt) {
    const T = this.T; this.safe -= dt;
    if (this.mode === 'crash') {
      this.crashT += dt; this.v *= Math.exp(-3 * dt); this.x += this.v * Math.cos(this.h) * dt; this.z += this.v * Math.sin(this.h) * dt; this.y = this.land.height(this.x, this.z); this.risk = 0;
      if (this.crashT > 0.95 || press && this.crashT > 0.3) { this.up(10); this.emit('up'); } return;
    }
    // The rider's lean chases the phone, with a little weight to it.
    this.leanV += (210 * (steer - this.lean) - 25 * this.leanV) * dt; this.lean += this.leanV * dt;
    if (press) this.buffer = 0.13; this.buffer -= dt;
    const wasHeld = this.held; this.held = hold ? this.held + dt : 0;
    if (this.toy === 'snow') this.carve(dt); else this.dune(dt, hold, wasHeld);
    if (this.mode === 'crash') return;
    this.chainT -= dt; if (this.chain && this.chainT < 0 && this.ground) { this.chain = 0; this.emit('chainEnd'); }
    if (this.push > 0) { const p = Math.min(this.push, (this.push * 7 + 2) * dt); this.push -= p; this.v += p; }      // a kick arrives as a shove, not a jump in speed
    this.v = clamp(this.v, 0, T.maxSpeed); this.top = Math.max(this.top, this.v); this.roll += this.v * dt / R;
    if (this.ground) this.stepGround(dt, hold); else this.stepAir(dt, hold);
    if (this.mode === 'ride') { this.touch(); if (this.run > this.best) { this.best = this.run; } }
  }

  // CARVE. Leaning winds you up. Swinging to the other side lets it go as speed. A tap spends it on height.
  carve(dt) {
    const T = this.T, a = Math.abs(this.lean), s = Math.sign(this.lean), grip = this.ground ? 1 : 0.45;
    // Turning away from downhill gets harder and harder, so a long lean runs out of turn by itself.
    const room = s === Math.sign(this.h) ? clamp((1.3 - Math.abs(this.h)) / 0.45, 0, 1) : 1;
    this.h += this.lean * T.turn / (1 + this.v / 24) * 1.35 * room * grip * dt;
    this.h -= this.h * 0.5 * (1 - Math.min(1, a * 1.5)) * dt;
    if (!this.ground) return;
    this.h -= clamp(this.cross, -1, 1) * T.gravity * 0.5 / Math.max(8, this.v) * dt;
    if (this.charge > 0 && s !== this.side && a > 0.05) this.release();
    if (a > 0.22) { this.side = s; this.charge = Math.min(1, this.charge + a ** 1.5 * T.charge * mix(0.45, 1, room) * dt); } else this.charge = Math.max(0, this.charge - 0.9 * dt);
    if (this.charge >= 1 !== this.full) { this.full = this.charge >= 1; if (this.full) this.emit('full'); }
    // Speed holds you up. The slower you go, the less lean you can carry, and a deep lean only lasts so long.
    const over = a - mix(0.5, 0.8, clamp((this.v - 4) / 12, 0, 1));
    this.risk = clamp(this.risk + (over > 0 ? (0.45 + over * 2.6) * (this.full ? 1 : 0.3) * T.risk : -3) * dt, 0, 1);
    if (this.risk >= 1) { if (this.safe > 0) this.risk = 0.99; else return this.crash('slide'); }
    if (this.buffer > 0) this.jump();
  }
  release() {
    const c = this.charge; this.charge = 0; this.full = false; if (c < 0.12) return;
    const good = c > 0.5; if (good) { this.chain++; this.chainT = 2.4; }
    const gain = this.T.kick * c ** 1.8 * (1 + Math.min(this.chain, 10) * 0.03) * clamp((this.T.maxSpeed - this.v) / 22, 0, 1);
    this.push += gain; this.emit('kick', { power: c, gain, side: this.side, chain: this.chain });
  }
  jump() {
    const T = this.T, c = this.charge, fwd = this.v / Math.hypot(1, this.sl); this.buffer = 0; this.charge = 0; this.full = false; this.risk = 0;
    this.launch(fwd * this.sl * 0.8 + T.jump + T.jumpCharge * c); this.jumped = true;
    if (c > 0.45) this.spin(c > 0.95 ? 2 : 1, this.side || 1); this.emit('jump', { power: c });
  }

  // DUNES. Hold to be heavy, let go to be light.
  dune(dt, hold, was) {
    const T = this.T, grip = this.ground ? 1 : 0.6; this.heavy = hold;
    this.h += this.lean * 1.15 / (1 + this.v / 40) * clamp(1 - Math.max(0, this.h * Math.sign(this.lean)) / 0.8, 0, 1) * grip * dt; this.h -= this.h * 0.8 * (1 - Math.min(1, Math.abs(this.lean) * 1.5)) * dt;
    if (this.ground) { this.h -= clamp(this.cross, -1, 1) * T.gravity * 0.2 / Math.max(10, this.v) * dt; if (!hold && was > 0.12) this.launch(this.v * this.sl / Math.hypot(1, this.sl) + T.spring * (0.5 + Math.min(0.5, was))), this.emit('spring'); }
  }

  launch(vy) { const f = this.v / Math.hypot(1, this.sl); this.ground = false; this.v = f; this.vy = vy; this.air = 0; this.jumped = false; this.flip = null; }
  // Where this flight comes down if nothing changes, and how the ground leans there.
  landing(hold, out) {
    let { x, y, z, vy } = this; const g = this.T.gravity * (this.toy === 'dunes' ? hold ? this.T.dive : 0.9 : 1), q = 0.05;
    for (let t = 0; t < 3.5; t += q) { vy -= g * q; y += vy * q; x += this.vx * q; z += this.vz * q; const h = this.land.height(x, z); if (y < h) { this.land.slope(x, z, g2); return Object.assign(out, { x, y: h, z, sx: g2[0], sz: g2[1], t, down: g2[0] * Math.cos(this.h) + g2[1] * Math.sin(this.h) < -0.12 }); } }
    return null;
  }
  // Turns that always finish in time. The rider does them by himself when a jump is big enough.
  spin(n, dir) { let y = this.y, vy = this.vy, t = 0, x = this.x, z = this.z; const c = Math.cos(this.h) * this.v, s = Math.sin(this.h) * this.v; while (t < 4) { t += 0.05; vy -= this.T.gravity * 0.05; y += vy * 0.05; x += c * 0.05; z += s * 0.05; if (y < this.land.height(x, z)) break; } this.flip = { n, dir, len: Math.max(0.35, t * 0.86), t: 0 }; }

  stepGround(dt, hold) {
    const T = this.T, dune = this.toy === 'dunes', k = 1 / Math.hypot(1, this.sl), pull = -T.gravity * this.sl * k * (dune ? hold ? T.heavy : 1 : 0.62);
    let a = pull - T.drag * this.v * this.v - 0.02 * this.v; if (this.v < T.pedal) a = Math.max(a, 0) + (T.pedal - this.v) * 1.2;
    this.v = Math.max(3, this.v + a * dt);
    const sl0 = this.sl, vy = this.v * sl0 * k, f = this.v * k; this.vx = f * Math.cos(this.h); this.vz = f * Math.sin(this.h); this.vy = vy;
    this.x += this.vx * dt; this.z += this.vz * dt; const fly = this.y + vy * dt; this.y = this.land.height(this.x, this.z); this.read();
    // Leave the ground only when it really drops away. Small dips are ridden.
    const g = T.gravity * (dune && hold ? T.dive : 1), t = 0.24;
    if (this.v > 7 && fly >= this.y - 0.001 && fly + vy * t - g * t * t / 2 - this.land.height(this.x + this.vx * t, this.z + this.vz * t) > 0.22) { this.v = f; this.ground = false; this.air = 0; this.jumped = false; this.flip = null; this.y = Math.max(this.y, fly); this.coyote = 0.12; this.emit('leave'); }
  }
  stepAir(dt, hold) {
    const T = this.T, dune = this.toy === 'dunes'; this.air += dt; this.coyote -= dt;
    if (!dune && !this.jumped && this.coyote > 0 && this.buffer > 0) return this.jump();
    const g = T.gravity * (dune ? hold ? T.dive : 0.9 : this.jumped && hold && this.air < 0.3 && this.vy > 0 ? 0.45 : 1);
    this.vy = Math.max(-34, this.vy - g * dt); this.vx = this.v * Math.cos(this.h); this.vz = this.v * Math.sin(this.h);
    this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
    if (this.flip) this.flip.t += dt; else if (this.air > 0.25 && this.vy > 5 && this.vy > 0 && !this.jumped) { this.spin(1, this.lean < 0 ? -1 : 1); if (this.flip.len < 0.75) this.flip = { ...this.flip, n: 0 }; }
    if (this.y <= this.land.height(this.x, this.z)) this.touchdown();
  }
  touchdown() {
    this.y = this.land.height(this.x, this.z); this.read(); const k = 1 / Math.hypot(1, this.sl), before = this.v, along = (this.v + this.vy * this.sl) * k, hit = Math.max(0, (this.v * this.sl - this.vy) * k), air = this.air, dune = this.toy === 'dunes';
    if (dune && hit > this.T.splat && this.safe <= 0) return this.crash('splat');
    const clean = dune ? air > 0.45 && this.sl < -0.12 && hit < 18 : air > 0.7;
    this.ground = true; this.air = 0; this.v = dune ? Math.max(4, along) : Math.max(before * 0.96, along); this.held = Math.min(this.held, 0.1); const spun = this.flip ? this.flip.n : 0; this.flip = null;
    if (clean) { this.chain++; this.chainT = dune ? 4.5 : 2.4; this.push += dune ? 1.5 + Math.min(this.chain, 6) * 0.35 : 1.5; } else if (dune && air > 0.45 && this.sl > 0.08) { if (this.chain) this.emit('chainEnd'); this.chain = 0; }
    if (air > 0.12) this.emit('land', { hit, air, clean, chain: this.chain, spun, gain: this.v - before });
  }

  touch() {
    const i = Math.floor(this.x / CHUNK);
    for (let j = i - 1; j <= i + 1; j++) {
      const q = this.land.things(j);
      for (let k = 0; k < q.coins.length; k++) { const c = q.coins[k], id = j * 64 + k; if (Math.abs(c.x - this.x) < 1.7 && Math.abs(c.z - this.z) < 1.7 && Math.abs(c.y - this.y - 0.9) < 2 && !this.got.has(id)) { this.got.add(id); this.coins++; this.push += 0.12; this.emit('coin', { id }); } }
      for (const list of [q.trees, q.rocks]) for (const o of list) {
        const dx = o.x - this.x, dz = o.z - this.z; if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue; const d = Math.hypot(dx, dz), tall = o.tall || 6;
        if (d < o.r + 0.2 && this.y < o.y + tall) { if (this.safe <= 0) return this.crash('hit'); continue; }
        if (dx < 0 && d < o.r + 1.7 && this.v > 14 && !this.passed.has(o)) { this.passed.add(o); if (this.passed.size > 60) this.passed.clear(); this.charge = this.toy === 'snow' ? Math.min(0.99, this.charge + 0.3) : 0; if (this.toy === 'snow' && !this.side) this.side = 1; this.emit('close', { side: Math.sign(dz * Math.cos(this.h) - dx * Math.sin(this.h)) }); }
      }
    }
  }
  crash(kind) { this.falls++; this.mode = 'crash'; this.crashT = 0; const run = this.run; this.emit('crash', { kind, run, side: Math.sign(this.lean) || 1, v: this.v }); this.chain = 0; this.ground = true; this.push = 0; this.flip = null; }
}
