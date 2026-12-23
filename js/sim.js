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
      jumping: false, tuck: false, flipTo: null, lifted: false, sideV: 0, landT: 9, hops: 0, wallTap: 0, cling: null, airTime: 0, safe: v ? 1.8 : 0, danger: false, crashT: 0, padT: 0,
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
  // Which way a wall faces (flat, pointing out of it), seen from x,z.
  wallNormal(p, x, z) {
    let nx, nz;
    if (p.land) { const g = this.level.land, e = 0.6; nx = landAt(g, x - e, z) - landAt(g, x + e, z); nz = landAt(g, x, z - e) - landAt(g, x, z + e); }
    else if (p.kind === 'line') {
      const dx = x - p.x, dz = z - p.z, u = dx * p.cos + dz * p.sin, w = -dx * p.sin + dz * p.cos, out = Math.max(-u, u - p.len);
      if (out > Math.abs(w) - p.hw) { const s = u < p.len / 2 ? -1 : 1; nx = p.cos * s; nz = p.sin * s; } else { const s = w < 0 ? -1 : 1; nx = -p.sin * s; nz = p.cos * s; }
    } else { const cx = p.kind === 'disc' ? p.x : p.cx, cz = p.kind === 'disc' ? p.z : p.cz, s = p.kind === 'disc' || Math.hypot(x - cx, z - cz) > p.r ? 1 : -1; nx = (x - cx) * s; nz = (z - cz) * s; }
    const l = Math.hypot(nx, nz) || 1; return [nx / l, nz / l];
  }
  // Is there something to kick off within t seconds of flight?
  wallAhead(t) {
    for (let k = 1; k <= 5; k++) { const q = t * k / 5, b = this.y - R + this.vy * q - 12 * q * q; if (this.blocked(this.x + this.vx * q, this.z + this.vz * q, b, 0.7)) return true; }
    return false;
  }
  wallKick(n) {
    const T = this.T, into = Math.min(0, this.vx * n[0] + this.vz * n[1]);
    let vx = (this.vx - 2 * into * n[0]) * T.wallKeep, vz = (this.vz - 2 * into * n[1]) * T.wallKeep;
    const off = vx * n[0] + vz * n[1]; if (off < 4) { vx += n[0] * (4 - off); vz += n[1] * (4 - off); }   // always clear of the wall
    const sp = Math.hypot(vx, vz), k = Math.max(1, T.wallMin / sp); this.vx = vx * k; this.vz = vz * k; this.v = sp * k;
    this.h = Math.atan2(this.vz, this.vx); this.vy = T.wallJump; this.airTime = 0; this.jumping = true; this.held = 0.0001;
    this.wallTap = 0; this.buffer = 0; this.landT = 9; this.cling = null; this.flipTo = null; this.lifted = false; this.side = -this.side;
    this.emit('wall', { nx: n[0], nz: n[1] });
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
    // Sideways balance: you bank into turns, sway when slow, and wash out if you yank a fast turn.
    const wob = this.safe > 0 || !this.started ? 0 : T.wobble, slow = 1 - quick;
    const bank = rate * (2 + Math.abs(this.v)) * 0.045 + (this.ground ? wob * slow * slow * 0.09 * Math.sin(this.clock * 1.9 + Math.sin(this.clock * 0.7) * 2) : 0);
    this.sideV += (75 * (bank - this.side) - (13 - 3 * Math.min(1.5, wob) * quick) * this.sideV) * dt;
    this.side += this.sideV * dt;
    if (Math.abs(this.side) > 1.08) { if (this.ground && wob) return this.crash('slide'); this.side = Math.sign(this.side) * 1.08; this.sideV = 0; }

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
    const kp = mix(9, 28, st), kd = mix(3.6, 5.8, st), w = this.safe > 0 ? 0 : T.wobble;
    const noise = Math.sin(this.clock * 2.3) + Math.sin(this.clock * 3.7 + 1) * 0.6 + Math.sin(this.clock * 0.83 + 2) * 1.3;
    const tip = this.started && w ? mix(9 + 2.8 * w, 9 * Math.min(w, 2.4), st) : 0;
    this.spin += (kp * (fwd * T.maxLean - this.lean) - kd * this.spin + tip * this.lean + (this.started ? (1.25 - 0.95 * st) * w * noise : 0)) * dt;
    this.lean += this.spin * dt;

    const y0 = this.y - R, sl = this.slopeAt(this.x, this.z, y0, c, s), cos = 1 / Math.hypot(1, sl), sin = sl * cos;
    // Hitting a slope rocks you back, dropping into one tips you forward.
    this.spin -= clamp(sl - this.slope, -0.3, 0.3) * 1.2 * w * st; this.slope = sl;
    this.v += (this.drive(fwd, T.drag * (this.ground.land ? T.grassDrag : 1) * this.v + T.dragSq * this.v * Math.abs(this.v)) + (this.lean - fwd * T.maxLean) * 4 - T.slopePull * sin) * dt;
    if ((this.landT += dt) > T.hopWindow + 0.02) this.hops = 0;
    this.v = clamp(this.v, -3.5, 26);

    const a = Math.abs(this.lean);
    if (a > 0.8 && !this.danger) { this.danger = true; this.emit('danger'); }
    if (a < 0.4 && this.danger) { this.danger = false; if (this.time > 3 && this.safe < -1) this.emit('save'); }
    if (a > T.fallAngle) {
      if (this.safe > 0) { this.lean = Math.sign(this.lean) * T.fallAngle; this.spin = 0; } else return this.crash('fall');
    }
    this.vx = this.v * cos * c; this.vz = this.v * cos * s; this.vy = this.v * sin;
    this.coyote = T.coyote; this.airTime = 0; this.floor = y0;
    if (this.buffer > 0) return this.doJump(fwd);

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
  // Push along the ground for this much tilt. drag is what the ground takes away.
  drive(fwd, drag) {
    const T = this.T, want = fwd * T.topSpeed;
    if (fwd < 0) return this.v > 0.3 ? fwd * T.brake - drag : clamp((fwd * 2.5 - this.v) * 3, -4, 4);
    if (this.v < want) return Math.min(T.accel, (want - this.v) * 2.5);
    return -drag - Math.sign(this.v) * Math.min(T.settle, Math.abs(this.v - want) * 0.8);
  }
  leave() { this.ground = null; this.jumping = false; this.flipTo = null; this.lifted = false; this.emit('leave'); }
  doJump(fwd = 0) {
    // Jumping again right as you land cleanly keeps the bounce and adds a little speed.
    const T = this.T;
    if (T.hopBoost > 0 && this.landT <= T.hopWindow && fwd >= 0 && this.v > 4) {
      const v = Math.max(this.v, Math.min(this.v + T.hopBoost, T.hopMax)), k = v / this.v; this.v = v; this.vx *= k; this.vz *= k; this.hops++; this.emit('hop', { n: this.hops });
    } else this.hops = 0;
    this.landT = 9;
    this.ground = null; this.buffer = 0; this.coyote = 0; this.jumping = true; this.tuck = false; this.flipTo = null; this.lifted = false; this.held = 0.0001;
    this.vy = Math.max(this.vy, 0) * 0.75 + this.T.jump; this.airTime = 0; this.emit('jump');
  }
  checkPads() {
    if (this.padT > 0) return;
    for (const p of this.level.pads) if (Math.hypot(this.x - p.x, this.z - p.z) < 1.5 && Math.abs(this.y - R - p.y) < 0.6) {
      const c = Math.cos(this.h), s = Math.sin(this.h), v = Math.max(this.v, 9.5);
      this.ground = null; this.v = v; this.vx = v * c; this.vz = v * s; this.vy = p.power; this.jumping = false; this.flipTo = null; this.lifted = false;
      this.padT = 0.4; this.coyote = 0; this.airTime = 0; this.emit('spring', { p }); return;
    }
  }

  stepAir(fwd, rate, hold, dt) {
    const T = this.T;
    this.coyote -= dt; this.airTime += dt;
    if (this.buffer > 0 && this.coyote > 0) return this.doJump();
    // A tap saved for a wall that never came becomes a flip after all.
    if (this.wallTap > 0 && (this.wallTap -= dt) <= 0 && !this.cling) this.buffer = T.buffer;
    // Touching a wall: a tap now kicks off it, otherwise you drop.
    if (this.cling) {
      const c = this.cling; c.t += dt; this.vy = Math.max(this.vy - 9 * dt, -4);
      if (this.buffer > 0 || this.wallTap > 0) { this.vx = c.vx; this.vz = c.vz; return this.wallKick(c.n); }
      if (c.t > T.wallWindow) return this.crash('wall');
      const b = this.y - R + this.vy * dt, p = this.under(this.x, this.z, this.y - R + 0.08); if (p && b <= this.hit) return this.crash('wall');
      this.y = b + R; return;
    }
    let g = T.gravFall;
    if (this.vy > 0) g = this.jumping ? (hold && this.airTime < T.holdTime ? T.gravHold : hold ? T.gravFall : T.gravRise) : T.gravLaunch;
    else if (hold) g *= 0.88;
    this.vy = Math.max(this.vy - g * dt, -32);
    // Steering bends the flight path a little; leaning stretches or shortens it.
    const cr = Math.cos(rate * dt), sr = Math.sin(rate * dt), vx = this.vx * cr - this.vz * sr, vz = this.vx * sr + this.vz * cr;
    const c = Math.cos(this.h), s = Math.sin(this.h), f = vx * c + vz * s, push = fwd > 0 ? Math.min(Math.max(0, fwd * T.topSpeed - f), fwd * T.airPush * dt) : f < -2 ? 0 : fwd * T.airPush * dt;
    this.vx = vx + c * push; this.vz = vz + s * push; this.v = f + push;

    // Tap in the air = flip, the way you are leaning. Keep holding, or tap again, for another turn.
    if (this.buffer > 0) {
      const drop = this.under(this.x, this.z, this.y - R + 0.1) ? this.y - R - this.hit : 99;
      if (T.wallJump > 0 && this.wallTap <= 0 && this.wallAhead(T.wallWindow)) { this.buffer = 0; this.wallTap = T.wallWindow + 0.06; }
      else if (this.vy < 0 && drop < -this.vy * T.buffer) { /* about to land: this tap is the next jump */ }
      else {
        this.buffer = 0;
        if (this.flipTo === null) {
          const dir = fwd < -0.15 ? -1 : 1; this.flipDir = dir; this.flipTo = (Math.round(this.lean / TAU) + dir) * TAU;
          if (!this.lifted) { this.lifted = true; this.vy = Math.max(this.vy, Math.min(this.vy + 9, T.flipLift)); this.jumping = false; }
          this.emit('flip', { dir });
        } else if ((this.flipTo - this.lean) * this.flipDir < TAU) { this.flipTo += this.flipDir * TAU; this.emit('flip', { dir: this.flipDir }); }
      }
    }
    this.tuck = this.flipTo !== null;
    if (this.tuck) {
      const left = (this.flipTo - this.lean) * this.flipDir;
      if (left < 1 && hold && this.held > 0.25) { this.flipTo += this.flipDir * TAU; this.emit('flip', { dir: this.flipDir }); }
      else if (left < 0.75) { this.flipTo = null; this.tuck = false; }
      this.spin += (this.flipDir * T.spin - this.spin) * Math.min(1, 22 * dt);
    }
    if (!this.tuck) {
      const to = Math.round((this.lean + this.spin * 0.06) / TAU) * TAU + fwd * 0.3;
      this.spin += (110 * (to - this.lean) - 19 * this.spin) * dt;
    }
    this.lean += this.spin * dt;

    const pb = this.y - R, nx = this.x + this.vx * dt, nz = this.z + this.vz * dt, b = pb + this.vy * dt;
    const wall = this.blocked(nx, nz, b, 0.02);
    if (wall && this.hit > pb + 0.06) {
      // Clip the lip of a ledge: a near miss gets helped up, a real miss bonks.
      if (this.hit - b < 0.7) { this.x = nx; this.z = nz; this.y = this.hit + R; return this.land(wall); }
      if (!(T.wallJump > 0)) return this.crash('wall');
      const n = this.wallNormal(wall, this.x, this.z);
      if (this.wallTap > 0) return this.wallKick(n);
      this.cling = { t: 0, n, vx: this.vx, vz: this.vz }; this.vx = this.vz = this.v = 0; this.flipTo = null; this.emit('touch'); return;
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
    this.ground = p; this.jumping = false; this.tuck = false; this.flipTo = null; this.slope = sl;
    this.v = Math.max(run, Math.min(this.v, 3));
    this.landT = perfect && air > 0.3 ? 0 : 9;
    if (perfect) this.spin *= 0.2; else { this.spin = clamp(err * 3, -2.5, 2.5); this.v *= 0.85; }
    // A heavy landing jolts you, so brace by leaning against it.
    if (this.safe <= 0) this.spin += clamp((impact - 9) * 0.09, 0, 1.3) * T.wobble * (this.v < 0 ? -1 : 1);
    if (flips) { this.flips += flips; this.v = Math.min(this.v + T.flipBoost * Math.min(flips, 3), 24); }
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
