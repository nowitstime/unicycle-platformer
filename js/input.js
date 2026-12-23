// Turns phone, thumb or keyboard input into { fwd, steer, hold, press }.
// The riding physics never knows which control scheme is in use, so new schemes only need a new entry in SCHEMES.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const D = Math.PI / 180;

export const SCHEMES = {
  drag: { name: 'Tilt + drag', fwd: 'thumb', steer: 'tilt', help: ['Tilt left and right to steer', 'Left thumb: drag up to go, down to brake', 'Right thumb: tap to jump, again in the air to flip'] },
  tilt: { name: 'All tilt', fwd: 'tilt', steer: 'tilt', help: ['Tilt left and right to steer', 'Tilt away to go, toward you to brake', 'Tap to jump, hold to go higher', 'Tap again in the air to flip'] },
  // Used by itself when there is no motion sensor.
  thumb: { name: 'Thumb only', fwd: 'thumb', steer: 'thumb', help: ['Left thumb: drag up to go, sideways to steer', 'Right thumb: tap to jump, hold to go higher', 'Keyboard: arrows or WASD, space to jump'] },
};

export class Input {
  constructor(el, opts) {
    this.el = el; this.o = opts;                 // opts: live settings object
    this.live = false; this.raw = { roll: 0, pitch: 0 }; this.f = { roll: 0, pitch: 0 }; this.zero = null;
    this.keys = {}; this.pressed = false; this.jumpId = null; this.stick = null; this.keyJump = false;
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => { if (this.stick && e.pointerId === this.stick.id) this.drag(e); });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => this.up(e));
    el.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => { if (e.repeat) return; this.keys[e.code] = 1; if (e.code === 'Space' && !this.off) { this.pressed = true; this.keyJump = true; e.preventDefault(); } });
    addEventListener('keyup', e => { this.keys[e.code] = 0; if (e.code === 'Space') this.keyJump = false; });
    addEventListener('blur', () => this.clear());
  }
  listen() { if (!this.listening) { this.listening = true; addEventListener('deviceorientation', e => this.onTilt(e)); } }
  clear() { this.keys = {}; this.keyJump = false; this.jumpId = null; this.stick = null; this.pressed = false; }
  get scheme() { return this.live ? (SCHEMES[this.o.scheme] ? this.o.scheme : 'drag') : 'thumb'; }

  onTilt(e) {
    if (e.beta == null || e.gamma == null) return;
    // Which way is up, seen from the screen. Works in portrait and landscape, upright or flat.
    const b = e.beta * D, g = e.gamma * D, dx = -Math.cos(b) * Math.sin(g), dy = Math.sin(b), dz = Math.cos(b) * Math.cos(g);
    const a = (screen.orientation?.angle ?? window.orientation ?? 0) * D, c = Math.cos(a), s = Math.sin(a);
    const ux = dx * c - dy * s, uy = dx * s + dy * c;
    const roll = -Math.asin(clamp(ux, -1, 1)) / D, pitch = Math.atan2(dz, uy) / D;
    if (this.angle !== a) { this.angle = a; this.zero = null; }
    this.raw.roll = roll; this.raw.pitch = pitch;
    if (!this.live) { this.f.roll = roll; this.f.pitch = pitch; }
    const first = !this.live; this.live = true; if (first) this.onLive?.();
    if (!this.zero) this.center();
  }
  center() { this.zero = { roll: clamp(this.raw.roll, -15, 15), pitch: this.raw.pitch }; this.f = { ...this.raw }; }

  down(e) {
    if (this.off) return;
    const thumb = SCHEMES[this.scheme].fwd === 'thumb', left = e.clientX < innerWidth * 0.5;
    if (thumb && left && !this.stick && e.pointerType !== 'mouse') { this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 }; return; }
    this.pressed = true; this.jumpId = e.pointerId;
  }
  drag(e) {
    const k = this.stick, r = this.o.dragPx;
    k.x = clamp((e.clientX - k.x0) / r, -1, 1); k.y = clamp((k.y0 - e.clientY) / r, -1, 1);
    // The base follows a thumb that runs past the end, so reversing always answers at once.
    k.y0 = clamp(k.y0, e.clientY - r, e.clientY + r); k.x0 = clamp(k.x0, e.clientX - r, e.clientX + r);
  }
  up(e) { if (this.stick?.id === e.pointerId) this.stick = null; if (this.jumpId === e.pointerId) this.jumpId = null; }

  read(dt, out) {
    const T = this.o, S = SCHEMES[this.scheme];
    // Smooth hard when the phone is still, hardly at all when it moves: steady hands without the lag.
    for (const k of ['roll', 'pitch']) {
      let d = this.raw[k] - this.f[k]; if (d > 180) d -= 360; if (d < -180) d += 360;
      const tau = T.tiltSmooth / (1 + Math.abs(d) * 1.2); this.f[k] += d * (1 - Math.exp(-dt / tau));
    }
    const curve = v => { const a = Math.abs(v), d = T.deadzone; return a < d ? 0 : Math.sign(v) * Math.min(1, (a - d) / (1 - d)) ** 1.15; };
    let fwd = 0, steer = 0; const z = this.zero || this.f;
    if (S.steer === 'tilt') steer = curve((this.f.roll - z.roll) / T.steerDeg);
    if (S.fwd === 'tilt') fwd = curve((this.f.pitch - z.pitch) / T.fwdDeg);
    if (this.stick) { if (S.fwd === 'thumb') fwd = curve(this.stick.y); if (S.steer === 'thumb') steer = curve(this.stick.x); }
    if (T.invertSteer) steer = -steer; if (T.invertFwd) fwd = -fwd;
    const K = this.keys, kx = (K.ArrowRight || K.KeyD ? 1 : 0) - (K.ArrowLeft || K.KeyA ? 1 : 0), ky = (K.ArrowUp || K.KeyW ? 1 : 0) - (K.ArrowDown || K.KeyS ? 1 : 0);
    this.kx = (this.kx || 0) + (kx - (this.kx || 0)) * Math.min(1, dt * 9); this.ky = (this.ky || 0) + (ky - (this.ky || 0)) * Math.min(1, dt * 9);
    out.fwd = clamp(fwd + this.ky, -1, 1); out.steer = clamp(steer + this.kx, -1, 1);
    out.hold = this.jumpId !== null || this.keyJump; out.press = this.pressed; this.pressed = false;
    return out;
  }
}
