// All game rules and physics. No graphics in here, so it can be tested on its own.
import { along, topAt, landAt, piecesNear } from './level.js';
export const R = 0.42;            // wheel radius
const STEP = 0.32;                // bumps lower than this are rolled over
const LAND = { look: 'grass', land: true };
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;

export class Sim {
  constructor(level, tune) { this.level = level; this.T = tune; this.reset(); }

  reset() {
    Object.assign(this, {
      time: 0, falls: 0, flips: 0, coins: 0, stars: 0, mode: 'ride', started: false, check: 0, clock: 0, events: [], roll: 0,
      coinGot: new Uint8Array(this.level.coins.length), starGot: new Uint8Array(this.level.stars.length),
    });
    this.place(this.level.checks[0], 0);
  }
  place(c, v) {
    Object.assign(this, {
      x: c.x, y: c.y + R, z: c.z, h: c.h, v, vx: v * Math.cos(c.h), vz: v * Math.sin(c.h), vy: 0,
      lean: 0, spin: 0, side: 0, ground: null, slope: 0, floor: c.y, coyote: 0, buffer: 0, held: 0,
      jumping: false, tuck: false, airTime: 0, safe: v ? 1.8 : 0, danger: false, crashT: 0, padT: 0,
    });
    this.ground = this.under(c.x, c.z, c.y + 0.5);
  }
  emit(type, d = {}) { this.events.push({ type, x: this.x, y: this.y, z: this.z, ...d }); }

  // What is underfoot: the highest piece, or the land itself, at or below y. Its height is left in this.hit.
  under(x, z, y) {
    let best = null, by = landAt(this.level.land, x, z);
    if (by <= y) best = LAND; else by = -1e9;
    for (const p of piecesNear(this.level, x, z)) {
      const u = along(p, x, z); if (u < 0) continue;
      const t = topAt(p, u); if (t <= y && t > by) { by = t; best = p; }
    }
    this.hit = by; return best;
  }
  // Something whose side is in the way at wheel height b.
  blocked(x, z, b, step) {
    for (const p of piecesNear(this.level, x, z)) {
      const u = along(p, x, z); if (u < 0) continue;
      const t = topAt(p, u); if (t > b + step && t - p.th < b + 1.7) { this.hit = t; return p; }
    }
    const t = landAt(this.level.land, x, z);
    if (t > b + step) { this.hit = t; return LAND; }
    return null;
  }
  inWater() {
    for (const r of this.level.rivers) if (this.y - R < r.y - 0.15) {
      const dx = this.x - r.x, dz = this.z - r.z;
      if (Math.abs(dx * r.cos + dz * r.sin) < r.half + 2 && Math.abs(dz * r.cos - dx * r.sin) < r.span) return true;
    }
    return false;
  }
  slopeAt(x, z, y, c, s) {
    const e = 0.35, a = this.under(x + c * e, z + s * e, y + 0.6) && this.hit > y - 0.8 ? this.hit : NaN;
    const b = this.under(x - c * e, z - s * e, y + 0.6) && this.hit > y - 0.8 ? this.hit : NaN;
    if (a === a && b === b) return (a - b) / (2 * e);
    return a === a ? (a - y) / e : b === b ? (y - b) / e : 0;
  }

  // input: { fwd: -1..1, steer: -1..1, hold: bool, press: bool (true for one step) }
  step(input, dt) {
    this.clock += dt;
    const T = this.T;
    if (this.mode === 'crash') {
      this.crashT += dt;
      if (this.crashT > 1.1 || (input.press && this.crashT > 0.35)) {
        this.mode = 'ride'; this.place(this.level.checks[this.check], 3.5); this.emit('respawn');
      }
      return;
    }
    let fwd = clamp(input.fwd, -1, 1), steer = clamp(input.steer, -1, 1), hold = input.hold;
    if (this.mode === 'done') { fwd = this.v > 1.5 ? -0.4 : 0.1; steer = 0; hold = false; this.safe = 1; }
    else {
      if (!this.started && (Math.abs(fwd) > 0.2 || input.press)) this.started = true;
      if (this.started) this.time += dt;
      if (input.press) this.buffer = T.buffer;
    }
    this.buffer -= dt; this.safe -= dt; this.padT -= dt;
    this.held = hold ? this.held + dt : 0;

    const quick = clamp(Math.abs(this.v) / 13, 0, 1);
    const rate = steer * mix(T.turnSlow, T.turnFast, quick) * (this.ground ? 1 : T.airTurn);
    this.h += rate * dt;
    const bank = clamp(rate * (2 + Math.abs(this.v)) * 0.045, -0.6, 0.6);
    this.side += (bank - this.side) * Math.min(1, 9 * dt);

    if (this.ground) this.stepGround(fwd, dt); else this.stepAir(fwd, rate, hold, dt);
    if (this.mode === 'crash') return;
    if (this.inWater()) return this.crash('water');
    this.roll += this.v * dt / R;
    this.collect();
  }

  stepGround(fwd, dt) {
    const T = this.T, c = Math.cos(this.h), s = Math.sin(this.h);
    // Balance. Slow = tippy, fast = steady.
    let st = clamp((this.v - 0.8) / (T.steadySpeed - 0.8), 0, 1); st = st * st * (3 - 2 * st);
    const kp = mix(9, 40, st), kd = mix(3, 9, st), w = this.safe > 0 ? 0 : T.wobble;
    const noise = Math.sin(this.clock * 2.3) + Math.sin(this.clock * 3.7 + 1) * 0.7;
    const tip = this.started && w ? (1 - st) * (9 + 5 * w) : 0;
    this.spin += (kp * (fwd * T.maxLean - this.lean) - kd * this.spin + tip * this.lean + (this.started ? (1 - st) * w * noise * 1.5 : 0)) * dt;
    this.lean += this.spin * dt;

    const y0 = this.y - R, sl = this.slopeAt(this.x, this.z, y0, c, s), cos = 1 / Math.hypot(1, sl), sin = sl * cos;
    this.slope = sl;
    this.v += (this.lean * T.leanAccel - T.drag * (this.ground.land ? T.grassDrag : 1) * this.v - T.dragSq * this.v * Math.abs(this.v) - T.slopePull * sin) * dt;
    this.v = clamp(this.v, -3.5, 26);

    const a = Math.abs(this.lean);
    if (a > 0.8 && !this.danger) { this.danger = true; this.emit('danger'); }
    if (a < 0.4 && this.danger) { this.danger = false; if (this.time > 3 && this.safe < -1) this.emit('save'); }
    if (a > T.fallAngle) {
      if (this.safe > 0) { this.lean = Math.sign(this.lean) * T.fallAngle; this.spin = 0; } else return this.crash('fall');
    }
    this.vx = this.v * cos * c; this.vz = this.v * cos * s; this.vy = this.v * sin;
    this.coyote = T.coyote; this.airTime = 0; this.floor = y0;
    if (this.buffer > 0) return this.doJump();

    const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    if (this.blocked(nx, nz, y0, STEP)) {
      if (Math.abs(this.v) > 6 && this.safe <= 0) return this.crash('wall');
      this.v *= -0.35; this.spin += Math.sign(this.v) * -1.5; this.emit('bonk'); return;
    }
    const p = this.under(nx, nz, y0 + STEP), top = this.hit;
    this.x = nx; this.z = nz;
    if (!p || top < y0 - 0.25) return this.leave();
    // Fast over a crest: fly off it.
    if (this.v > 6) {
      const s2 = this.slopeAt(nx + c * 0.5, nz + s * 0.5, top + sl * 0.5, c, s), bend = (sl - s2) / 0.5 * cos * cos * cos;
      if (bend < 1 && this.v * this.v * bend > T.gravFall * 1.25) { this.y = Math.max(top + R, this.y + this.vy * dt); return this.leave(); }
    }
    this.ground = p; this.y = top + R;
    this.checkPads();
  }
  leave() { this.ground = null; this.jumping = false; this.emit('leave'); }
  doJump() {
    this.ground = null; this.buffer = 0; this.coyote = 0; this.jumping = true; this.tuck = false; this.held = 0.0001;
    this.vy = Math.max(this.vy, 0) * 0.75 + this.T.jump; this.airTime = 0; this.emit('jump');
  }
  checkPads() {
    if (this.padT > 0) return;
    for (const p of this.level.pads) if (Math.hypot(this.x - p.x, this.z - p.z) < 1.5 && Math.abs(this.y - R - p.y) < 0.6) {
      const c = Math.cos(this.h), s = Math.sin(this.h), v = Math.max(this.v, 9.5);
      this.ground = null; this.v = v; this.vx = v * c; this.vz = v * s; this.vy = p.power; this.jumping = false;
      this.padT = 0.4; this.coyote = 0; this.airTime = 0; this.emit('spring', { p }); return;
    }
  }

  stepAir(fwd, rate, hold, dt) {
    const T = this.T;
    this.coyote -= dt; this.airTime += dt;
    if (this.buffer > 0 && this.coyote > 0) return this.doJump();
    let g = T.gravFall;
    if (this.vy > 0) g = this.jumping ? (hold && this.airTime < T.holdTime ? T.gravHold : hold ? T.gravFall : T.gravRise) : T.gravLaunch;
    else if (hold) g *= 0.88;
    this.vy = Math.max(this.vy - g * dt, -32);
    // Steering bends the flight path a little; leaning stretches or shortens it.
    const cr = Math.cos(rate * dt), sr = Math.sin(rate * dt), vx = this.vx * cr - this.vz * sr, vz = this.vx * sr + this.vz * cr;
    const c = Math.cos(this.h), s = Math.sin(this.h), f = vx * c + vz * s, push = f > 20 && fwd > 0 || f < -2 && fwd < 0 ? 0 : fwd * T.airPush * dt;
    this.vx = vx + c * push; this.vz = vz + s * push; this.v = f + push;

    // Hold = tuck and spin the way you tilt. Let go = level out.
    this.tuck = hold && this.held > (this.jumping && this.airTime < 0.5 ? T.holdTime + 0.04 : 0.1);
    if (this.tuck && (Math.abs(fwd) > 0.25 || Math.abs(this.spin) > 4)) {
      const dir = Math.abs(fwd) > 0.25 ? Math.sign(fwd) : Math.sign(this.spin);
      this.spin += (dir * T.spin * mix(0.7, 1.08, Math.abs(fwd)) - this.spin) * Math.min(1, 13 * dt);
    } else {
      const to = Math.round((this.lean + this.spin * 0.12) / TAU) * TAU + fwd * 0.22;
      this.spin += (75 * (to - this.lean) - 15 * this.spin) * dt;
    }
    this.lean += this.spin * dt;

    const pb = this.y - R, nx = this.x + this.vx * dt, nz = this.z + this.vz * dt, b = pb + this.vy * dt;
    const wall = this.blocked(nx, nz, b, 0.02);
    if (wall && this.hit > pb + 0.06) {
      // Clip the lip of a ledge: a near miss gets helped up, a real miss bonks.
      if (this.hit - b < 0.7) { this.x = nx; this.z = nz; this.y = this.hit + R; return this.land(wall); }
      return this.crash('wall');
    }
    this.x = nx; this.z = nz; this.y = b + R;
    const p = this.under(nx, nz, pb + 0.08);
    if (p && b <= this.hit) {
      const top = this.hit, sl = this.slopeAt(nx, nz, top, c, s);
      if (this.vy <= this.v * sl + 0.01) { this.y = top + R; this.slope = sl; return this.land(p); }
      this.y = Math.max(this.y, top + R);
    }
    if (this.y < this.floor - 40) this.crash('drop');
  }

  land(p) {
    const T = this.T, sl = this.slopeAt(this.x, this.z, this.y - R, Math.cos(this.h), Math.sin(this.h)), c = 1 / Math.hypot(1, sl), sn = sl * c;
    const run = this.v * c + this.vy * sn, impact = Math.max(0, this.v * sn - this.vy * c);
    const turns = Math.round(this.lean / TAU), err = this.lean - turns * TAU, flips = Math.abs(turns), air = this.airTime;
    this.lean = err;
    if (Math.abs(err) > T.landOK && this.safe <= 0) return this.crash('bail');
    const perfect = Math.abs(err) < T.landPerfect;
    this.ground = p; this.jumping = false; this.tuck = false; this.slope = sl;
    this.v = Math.max(run, Math.min(this.v, 3));
    if (perfect) this.spin *= 0.2; else { this.spin = clamp(err * 1.5, -2, 2); this.v *= 0.85; }
    if (flips) { this.flips += flips; this.v = Math.min(this.v + 1 + flips, 24); }
    this.emit('land', { impact, flips, dir: Math.sign(turns), perfect, air });
    this.checkPads();
  }

  crash(kind) {
    this.falls++; this.mode = 'crash'; this.crashT = 0; this.danger = false; this.ground = null;
    this.emit('crash', { kind, vx: this.vx, vy: this.vy, vz: this.vz, lean: this.lean });
  }

  collect() {
    const L = this.level, cy = this.y + 0.9;
    const near = (q, r) => { const dx = q[0] - this.x, dz = q[2] - this.z, dy = Math.max(0, Math.abs(q[1] - cy) - 0.7); return dx * dx + dz * dz + dy * dy < r * r; };
    for (let i = 0; i < L.coins.length; i++) if (!this.coinGot[i] && near(L.coins[i], 1.25)) { this.coinGot[i] = 1; this.coins++; this.emit('coin', { i }); }
    for (let i = 0; i < L.stars.length; i++) if (!this.starGot[i] && near(L.stars[i], 1.8)) { this.starGot[i] = 1; this.stars++; this.emit('star', { i }); }
    if (!this.ground || this.mode !== 'ride') return;
    for (let i = this.check + 1; i < L.checks.length; i++) { const q = L.checks[i]; if (Math.hypot(this.x - q.x, this.z - q.z) < 6 && Math.abs(this.y - q.y) < 3) { this.check = i; this.emit('check', { i }); } }
    const f = L.finish;
    if ((this.x - f.x) * Math.cos(f.h) + (this.z - f.z) * Math.sin(f.h) > 0 && Math.hypot(this.x - f.x, this.z - f.z) < 12 && Math.abs(this.y - f.y) < 3) { this.mode = 'done'; this.emit('finish'); }
  }
}
