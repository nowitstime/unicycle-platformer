// All game rules and physics. No graphics in here, so it can be tested on its own.
import { along, topAt, landAt, piecesNear } from './level.js';
export const R = 0.42;            // wheel radius
const STEP = 0.32;                // bumps lower than this are not even felt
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
      jumping: false, tuck: false, flipTo: null, lifted: false, sideV: 0, landT: 9, hops: 0, wallTap: 0, cling: null, brush: null, grazeT: 0, bonkT: 0, sy: c.y + R, loan: 0, flow: 0, flowT: 0, airTime: 0, safe: v ? 1.8 : 0, danger: false, crashT: 0, padT: 0,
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
  // What this flight meets first within t seconds, if it leaves now at vertical speed vy: { wall } or { land }, in seconds, or neither.
  // Follows the ground along the way, so a rising slope counts as a landing and not as a wall.
  ahead(t, vy = this.vy) {
    const n = Math.ceil(t / 0.02), d = Math.hypot(this.vx, this.vz) * 0.02, pb = this.y - R; let g = this.under(this.x, this.z, pb + 0.1) ? this.hit : -1e9;
    for (let k = 1; k <= n; k++) {
      const q = k * 0.02, x = this.x + this.vx * q, z = this.z + this.vz * q, b = pb + vy * q - 12 * q * q;
      g = this.under(x, z, Math.max(g + 0.3 + d * 1.2, b + 0.1)) ? this.hit : -1e9;
      if (g >= b) return { land: q };
      if (this.blocked(x, z, b, 1)) return { wall: q };
    }
    return {};
  }
  wallKick(n) {
    const T = this.T, into = Math.min(0, this.vx * n[0] + this.vz * n[1]);
    let vx = (this.vx - 2 * into * n[0]) * T.wallKeep, vz = (this.vz - 2 * into * n[1]) * T.wallKeep;
    const off = vx * n[0] + vz * n[1]; if (off < 4) { vx += n[0] * (4 - off); vz += n[1] * (4 - off); }   // always clear of the wall
    const sp = Math.hypot(vx, vz), k = Math.max(1, T.wallMin / sp); this.vx = vx * k; this.vz = vz * k; this.v = sp * k;
    this.h = Math.atan2(this.vz, this.vx); this.vy = T.wallJump; this.airTime = 0; this.jumping = true; this.held = 0.0001;
    this.wallTap = 0; this.buffer = 0; this.landT = 9; this.cling = null; this.loan = 0; this.flipTo = null; this.lifted = false; this.side = -this.side;
    this.brush = null; this.emit('wall', { nx: n[0], nz: n[1] });
  }
  // Can you roll straight on for this many metres? Decides how fast you may come back after a fall.
  clearAhead(len) {
    const c = Math.cos(this.h), s = Math.sin(this.h); let y = this.y - R;
    for (let d = 1; d <= len; d++) {
      const x = this.x + c * d, z = this.z + s * d; if (this.blocked(x, z, y + 0.3, 0.7) || !this.under(x, z, y + 1) || this.hit < y - 0.8) return false;
      y = this.hit; for (const r of this.level.rivers) { const dx = x - r.x, dz = z - r.z; if (y < r.y && Math.abs(dx * r.cos + dz * r.sin) < r.half + 2 && Math.abs(dz * r.cos - dx * r.sin) < r.span) return false; }
    }
    return true;
  }
  // Where this flight comes down if nothing changes, and how the ground slopes there. For the landing ring.
  landing(fwd, hold) {
    const q = 0.04; let x = this.x, z = this.z, b = this.y - R, vy = this.vy, t = this.airTime;
    for (let k = 0; k < 70; k++) {
      const pb = b; vy = Math.max(vy - this.gravity(vy, fwd, hold, t) * q, -32); t += q; b += vy * q; x += this.vx * q; z += this.vz * q;
      if (this.under(x, z, pb + 0.1 + (vy < 0 ? 0.5 : 0)) && b <= this.hit) { const y = this.hit, c = Math.cos(this.h), s = Math.sin(this.h); return { x, y, z, slope: this.slopeAt(x, z, y, c, s), t: k * q }; }
    }
    return null;
  }
  inWater() {
    for (const r of this.level.rivers) if (this.y - R < r.y - 0.15) {
      const dx = this.x - r.x, dz = this.z - r.z;
      if (Math.abs(dx * r.cos + dz * r.sin) < r.half + 2 && Math.abs(dz * r.cos - dx * r.sin) < r.span) return true;
    }
    return false;
  }
  // Measured over a longer stretch when fast, so small dents don't rattle you.
  slopeAt(x, z, y, c, s) {
    const e = 0.35 + Math.min(1, Math.abs(this.v) * 0.04), a = this.under(x + c * e, z + s * e, y + 0.6) && this.hit > y - 0.5 - e ? this.hit : NaN;
    const b = this.under(x - c * e, z - s * e, y + 0.6) && this.hit > y - 0.5 - e ? this.hit : NaN;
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
        this.mode = 'ride'; this.place(this.level.checks[this.check], 3.5); const v = this.clearAhead(18) ? T.respawnSpeed : 3.5; this.v = v; this.vx = v * Math.cos(this.h); this.vz = v * Math.sin(this.h); this.emit('respawn');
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
    this.buffer -= dt; this.safe -= dt; this.padT -= dt; this.grazeT -= dt; this.bonkT -= dt; if ((this.flowT -= dt) < 0) this.flow = 0;
    this.held = hold ? this.held + dt : 0;

    const quick = clamp(Math.abs(this.v) / 13, 0, 1);
    const rate = steer * mix(T.turnSlow, T.turnFast, quick) * Math.min(1, (16 / Math.max(1, Math.abs(this.v))) ** 0.6) * (this.ground ? 1 : T.airTurn);
    this.h += rate * dt;
    // Sideways balance: you bank into turns, sway when slow, and wash out if you yank a fast turn.
    const wob = this.safe > 0 || !this.started ? 0 : T.wobble, slow = 1 - quick;
    const bank = 0.85 * Math.tanh(rate * (2 + Math.abs(this.v)) * 0.053) + (this.ground ? wob * slow * slow * 0.09 * Math.sin(this.clock * 1.9 + Math.sin(this.clock * 0.7) * 2) : 0);
    this.sideV += (75 * (bank - this.side) - (13 - 3 * Math.min(1.5, wob) * quick) * this.sideV) * dt;
    this.side += this.sideV * dt;
    if (Math.abs(this.side) > 1.08) { if (this.ground && wob) return this.crash('slide'); this.side = Math.sign(this.side) * 1.08; this.sideV = 0; }

    if (this.ground) this.stepGround(fwd, dt); else this.stepAir(fwd, rate, hold, dt);
    if (this.mode === 'crash') return;
    if (this.inWater()) return this.crash('water');
    this.roll += this.v * dt / R;
    // sy is the height to draw: it follows y but soaks up steps and kinks, like a tyre and bent knees would.
    this.sy += this.vy * dt; this.sy += clamp(this.y - this.sy, -1.7, 1.7) * (1 - Math.exp(-(this.ground ? 20 : 26) * dt));
    this.collect();
  }

  stepGround(fwd, dt) {
    const T = this.T, c = Math.cos(this.h), s = Math.sin(this.h);
    // Balance. Slow = tippy, fast = steady.
    let st = clamp((this.v - 0.8) / (T.steadySpeed - 0.8), 0, 1); st = st * st * (3 - 2 * st);
    const kp = mix(9, 28, st), kd = mix(3.6, 5.8, st), w = this.safe > 0 ? 0 : T.wobble;
    const noise = Math.sin(this.clock * 2.3) + Math.sin(this.clock * 3.7 + 1) * 0.6 + Math.sin(this.clock * 0.83 + 2) * 1.3;
    // Standing still tips you over. Tilting to ride off steadies you at once.
    const tip = this.started && w ? mix((9 + 1.6 * w) * (1 - 0.75 * Math.min(1, Math.abs(fwd) * 3)), 5 * Math.min(w, 2.4), st) : 0;
    this.spin += (kp * (fwd * T.maxLean - this.lean) - kd * this.spin + tip * this.lean + (this.started ? (1.25 - 0.95 * st) * w * noise : 0)) * dt;
    this.lean += this.spin * dt;

    const y0 = this.y - R, sl = this.slope + (this.slopeAt(this.x, this.z, y0, c, s) - this.slope) * (1 - Math.exp(-dt / 0.045)), cos = 1 / Math.hypot(1, sl), sin = sl * cos;
    // Hitting a slope rocks you back, dropping into one tips you forward.
    this.spin -= clamp(sl - this.slope, -0.3, 0.3) * 0.8 * w * st; this.slope = sl;
    this.v += (this.drive(fwd, this.ground.land ? T.grassDrag : 1) + (this.lean - fwd * T.maxLean) * 2 - T.slopePull * sin * (sin > 0 && fwd > 0 && this.v < 7 ? mix(T.climbHelp, 1, Math.max(0, this.v) / 7) : 1)) * dt;
    if ((this.landT += dt) > T.hopWindow + 0.02) this.hops = 0;
    this.v = clamp(this.v, -3.5, T.maxSpeed);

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
    const wall = this.blocked(nx, nz, y0, STEP);
    if (wall) return this.bump(wall, this.hit - y0, nx, nz);
    const p = this.under(nx, nz, y0 + STEP), top = this.hit;
    this.x = nx; this.z = nz;
    if (!p || top < y0 - (this.v < 14 ? 0.4 : 0.25)) return this.leave();
    // Fast over a crest: fly off it, but only when the ground really falls away. Small dips are ridden.
    if (this.v > 6) {
      const s2 = this.slopeAt(nx + c * 0.5, nz + s * 0.5, top + sl * 0.5, c, s), bend = (sl - s2) / 0.5 * cos * cos * cos;
      if (bend < 1 && this.v * this.v * bend > T.gravFall * 1.25) {
        const t = 0.2, far = this.under(nx + this.vx * t, nz + this.vz * t, top + this.vy * t + 1) ? this.hit : -1e9;
        if (top + this.vy * t - 0.5 * T.gravFall * t * t - far > 0.3) { this.y = Math.max(top + R, this.y + this.vy * dt); return this.leave(); }
      }
    }
    this.ground = p; this.y = top + R;
    this.checkPads();
  }
  drag(v) { return this.T.drag * v + this.T.dragSq * v * Math.abs(v); }
  // Forward push for this much tilt. It starts gently, then builds, and fades out near top speed.
  push(fwd) {
    const T = this.T, v = Math.max(0, this.v);
    return fwd * Math.min(T.accel * mix(T.startPush, 1, clamp(v / 7, 0, 1)), this.drag(T.topSpeed) * T.topSpeed / Math.max(1, v));
  }
  // Tilt decides how hard you pull, not how fast you may go: speed from hills, flips and hops is yours until drag wears it off.
  drive(fwd, rough) {
    const d = this.drag(this.v) * rough;
    if (fwd < 0) return this.v > 0.3 ? fwd * this.T.brake - d : clamp((fwd * 2.5 - this.v) * 3, -4, 4);
    if (!fwd) return (-d - Math.sign(this.v) * Math.min(this.T.settle, Math.abs(this.v))) * mix(1, 0.6, clamp((this.v - 12) / 12, 0, 1));
    // Faster than this tilt could take you: that speed was won, so it fades slowly while you lean into it.
    const a = this.push(fwd) - d; return a < 0 ? a * mix(1, this.T.fade, Math.min(1, fwd * 2)) : a;
  }
  // Something is in the way. Low things are ridden over, sides are slid along, and only a fast head-on hit throws you.
  bump(p, h, nx, nz) {
    const T = this.T, c = Math.cos(this.h), s = Math.sin(this.h), dir = this.v < 0 ? -1 : 1, v = Math.abs(this.v);
    if (h <= T.climb && (h < 0.7 || v > 2 + h * 2)) {
      const cost = clamp((h - STEP) / (T.climb - STEP), 0, 1);
      this.x = nx; this.z = nz; this.y += h; this.floor = this.y - R; this.ground = p; this.slope *= 0.3;
      this.v *= 1 - 0.3 * cost; this.vx = this.v * c; this.vz = this.v * s; this.vy = 0; this.spin += (0.3 + 1.1 * cost) * T.wobble * dir;
      if (cost > 0.12) this.emit('stumble', { cost });
      if (h > 0.6 && v > 6) { this.leave(); this.vy = 1.5 + h * 1.5; }                  // hop up onto it
      return;
    }
    const n = this.wallNormal(p, this.x, this.z), into = -(c * n[0] + s * n[1]) * dir;
    if (into < (p.look === 'tree' ? T.glance + 0.1 : T.glance)) return this.graze(n, into, dir);   // trunks are thin, so they are kinder
    if (v > T.crashSpeed && this.safe <= 0) return this.crash('wall');
    this.v = -dir * Math.min(3, v * 0.3); this.spin += dir * -1.2 * T.wobble * Math.min(1, v / 2); if (v > 1 && this.bonkT <= 0) this.emit('bonk'); this.bonkT = 0.3;
  }
  // Slide along the side of a wall or trunk: turns you to follow it and costs a little speed.
  graze(n, into, dir) {
    let tx = Math.cos(this.h) * dir, tz = Math.sin(this.h) * dir; const k = tx * n[0] + tz * n[1]; if (k < 0) { tx -= k * n[0]; tz -= k * n[1]; }
    tx += n[0] * 0.04; tz += n[1] * 0.04; this.h = Math.atan2(tz * dir, tx * dir); this.v *= 1 - 0.3 * Math.max(0, into);
    this.x += n[0] * 0.03; this.z += n[1] * 0.03;
    const l = Math.hypot(tx, tz) || 1, v = Math.abs(this.v); this.vx = tx / l * v; this.vz = tz / l * v;
    if (this.grazeT <= 0 && into > 0.1) { this.emit('graze', { into }); this.sideV += (this.side < 0 ? -1 : 1) * into; } this.grazeT = 0.25;
  }
  leave() { this.loan = 0; this.ground = null; this.jumping = false; this.flipTo = null; this.lifted = false; this.emit('leave'); }
  doJump(fwd = 0) {
    // Jumping again right as you land keeps the bounce. What it pays depends on the ground you came down on:
    // a downslope pays up to a high speed, the flat only helps you up to riding speed, and a climb pays nothing.
    const T = this.T;
    if (T.hopBoost > 0 && this.landT <= T.hopWindow && fwd >= 0 && this.v > 4) {
      const down = clamp(-this.landSlope / 0.18, -1, 1), cap = mix(T.hopFlat, T.hopMax, Math.max(0, down));
      const v = this.v + T.hopBoost * Math.max(0, 1 + 2.5 * Math.min(0, down)) * clamp((cap - this.v) / 6, 0, 1), k = v / this.v; this.v = v; this.vx *= k; this.vz *= k; this.hops++; this.emit('hop', { n: this.hops, down });
    } else this.hops = 0;
    this.landT = 9;
    this.ground = null; this.buffer = 0; this.coyote = 0; this.jumping = true; this.tuck = false; this.flipTo = null; this.lifted = false; this.loan = 0; this.held = 0.0001;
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

  // Rising is floaty while you hold, falling is quick. Tilting forward brings you down sooner, tilting back floats a little.
  gravity(vy, fwd, hold, t) {
    const T = this.T; if (vy > 0) return this.jumping ? (hold && t < T.holdTime ? T.gravHold : hold ? T.gravFall : T.gravRise) : T.gravLaunch;
    return T.gravFall * (hold ? 0.88 : 1) * (1 + (fwd > 0 ? T.airDive : T.airFloat) * fwd);
  }
  // Front flip: long and flat. Its extra speed is on loan, and only a downhill landing lets you keep it.
  // Backflip: trades speed for height, so the faster you come in the higher it goes.
  flipKick(dir) {
    const T = this.T, c = Math.cos(this.h), s = Math.sin(this.h), f = Math.max(0, this.vx * c + this.vz * s); this.lifted = true; this.jumping = false;
    let d; if (dir > 0) { this.vy = this.liftTo(1); d = Math.min(T.flipDash, Math.max(0, T.maxSpeed - f)); this.loan += d; } else { this.vy = this.liftTo(-1); d = -f * T.backCost; }
    this.vx += c * d; this.vz += s * d; this.v = f + d;
  }
  // What a flip started now would meet, at the speed it leaves you with.
  aheadFlip(dir, lift) {
    const T = this.T, x = this.vx, z = this.vz, k = this.lifted ? 1 : dir < 0 ? 1 - T.backCost : 1 + T.flipDash / Math.max(4, this.v); this.vx *= k; this.vz *= k;
    const a = this.ahead(0.4, lift); this.vx = x; this.vz = z; return a;
  }
  liftTo(dir) { const T = this.T; return dir > 0 ? Math.max(this.vy, Math.min(this.vy + 9, T.flipLift)) : Math.max(this.vy, Math.min(T.backMax, T.backLift + 0.35 * Math.max(0, this.v))); }

  stepAir(fwd, rate, hold, dt) {
    const T = this.T;
    this.coyote -= dt; this.airTime += dt;
    if (this.buffer > 0 && this.coyote > 0) return this.doJump();
    // A tap saved for a wall or a landing that never came is looked at again.
    if (this.wallTap > 0 && (this.wallTap -= dt) <= 0 && !this.cling) this.buffer = T.buffer;
    // Touching a wall: a tap now kicks off it, otherwise you drop.
    if (this.cling) {
      const c = this.cling; c.t += dt; this.vy = Math.max(this.vy - 9 * dt, -4);
      if (this.buffer > 0 || this.wallTap > 0) { this.vx = c.vx; this.vz = c.vz; return this.wallKick(c.n); }
      const b = this.y - R + this.vy * dt, p = this.under(this.x, this.z, this.y - R + 0.08);
      if (c.t > T.wallWindow || p && b <= this.hit) {                    // no kick: bounce back off it, unless you slammed into it
        if (c.hit > T.crashSpeed + 3 && this.safe <= 0) return this.crash('wall');
        this.cling = null; this.vx = c.n[0] * 2.5; this.vz = c.n[1] * 2.5; this.v = this.vx * Math.cos(this.h) + this.vz * Math.sin(this.h); this.emit('bonk'); return;
      }
      this.y = b + R; return;
    }
    // Brushed along a wall a moment ago: a tap still kicks off it.
    if (this.brush && ((this.brush.t += dt) > T.wallWindow || T.wallJump <= 0)) this.brush = null;
    if (this.brush && (this.buffer > 0 || this.wallTap > 0)) { this.vx = this.brush.vx; this.vz = this.brush.vz; return this.wallKick(this.brush.n); }
    this.vy = Math.max(this.vy - this.gravity(this.vy, fwd, hold, this.airTime) * dt, -32);
    // Steering bends the flight path a little; leaning stretches or shortens it.
    const cr = Math.cos(rate * dt), sr = Math.sin(rate * dt), vx = this.vx * cr - this.vz * sr, vz = this.vx * sr + this.vz * cr;
    const c = Math.cos(this.h), s = Math.sin(this.h), f = vx * c + vz * s, push = fwd > 0 ? (f < T.topSpeed * 0.8 ? Math.min(fwd * T.airPush, this.push(fwd) * T.airDrive) * dt : 0) : this.flipTo !== null && this.flipDir < 0 ? 0 : -Math.min(Math.max(0, f - 2), -fwd * T.airBrake * dt);
    this.vx = vx + c * push; this.vz = vz + s * push; this.v = f + push;

    // Tap in the air = flip, the way you are leaning. Keep holding, or tap again, for another turn.
    if (this.buffer > 0) {
      const dir = fwd < 0 ? -1 : 1, next = this.ahead(0.3), lift = this.lifted ? this.vy : this.liftTo(dir);
      // Close to landing the tap is the next jump. So is one that comes too late to get a flip round.
      const late = this.vy < 0 && next.land <= T.earlyHop || this.flipTo === null && this.aheadFlip(dir, lift).land;
      if (T.wallJump > 0 && next.wall <= T.wallWindow) { this.buffer = 0; this.wallTap = next.wall + 0.06; }
      else if (late) { this.buffer = 0; this.wallTap = (this.ahead(0.6).land || 0.4) + 0.06; }
      else {
        this.buffer = 0;
        if (this.flipTo === null) {
          this.flipDir = dir; this.flipTo = (Math.round(this.lean / TAU) + dir) * TAU;
          if (!this.lifted) this.flipKick(dir);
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
      if (this.hit - b < 1) { this.x = nx; this.z = nz; this.y = this.hit + R; return this.land(wall); }
      const n = this.wallNormal(wall, this.x, this.z), hit = -(this.vx * n[0] + this.vz * n[1]), into = hit / (Math.hypot(this.vx, this.vz) || 1);
      if (this.wallTap > 0) return this.wallKick(n);
      if (into < T.glance) { this.brush = { t: 0, n, vx: this.vx, vz: this.vz }; this.y = b + R; return this.graze(n, into, this.v < 0 ? -1 : 1); }
      this.cling = { t: 0, n, hit, vx: this.vx, vz: this.vz }; this.vx = this.vz = this.v = 0; this.flipTo = null; this.emit('touch'); return;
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
    const before = this.v - this.loan, down = clamp(-sl / 0.25, 0, 1); this.v -= this.loan * (1 - down) * T.dashCost; this.loan = 0;
    const run = this.v * c + this.vy * sn, impact = Math.max(0, this.v * sn - this.vy * c);
    const turns = Math.round(this.lean / TAU), err = this.lean - turns * TAU, flips = Math.abs(turns), air = this.airTime;
    this.lean = err; this.brush = null; if (this.wallTap > 0) { this.wallTap = 0; this.buffer = Math.max(this.buffer, 0.03); }   // tapped just before landing: jump now
    if (Math.abs(err) > T.landOK && this.safe <= 0) return this.crash('bail');
    const perfect = Math.abs(err) < T.landPerfect;
    this.lean = clamp(err, -0.85, 0.85);
    this.ground = p; this.jumping = false; this.tuck = false; this.flipTo = null; this.slope = sl;
    this.v = Math.max(run, Math.min(this.v, 3));
    this.landT = perfect && air > 0.3 ? 0 : 9; this.landSlope = sl;
    if (perfect) this.spin *= 0.2; else { this.spin = clamp(err * 3, -2.5, 2.5); this.v *= 1 - 0.35 * clamp((Math.abs(err) - T.landPerfect) / (T.landOK - T.landPerfect), 0.1, 1); }
    // A heavy landing jolts you, so brace by leaning against it.
    if (this.safe <= 0) this.spin += clamp((impact - 12) * 0.07, 0, 0.9) * T.wobble * (this.v < 0 ? -1 : 1);
    if (flips) this.flips += flips;
    // Coming down along a slope turns the fall into speed. Say so, louder for each one in a row.
    const gain = this.v - before;
    if (perfect && air > 0.3 && sl < -0.06 && gain > 1.2) { this.flow++; this.flowT = 5; this.emit('smooth', { gain, n: this.flow }); } else if (!perfect || sl > 0.12) this.flow = 0;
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
