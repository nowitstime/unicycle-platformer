// Turns the phone's tilt (or a thumb, or keys) into { steer, fwd, hold, press }.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), D = Math.PI / 180, wrap = d => d > 180 ? d - 360 : d < -180 ? d + 360 : d;

export class Input {
  constructor(el, tune) {
    this.T = tune; this.live = false; this.off = true; this.raw = { roll: 0, pitch: 0 }; this.f = { roll: 0, pitch: 0 }; this.zero = 0; this.set = false; this.keys = {}; this.k = { x: 0, y: 0 }; this.finger = null; this.thumb = null; this.tapped = false;
    el.addEventListener('pointerdown', e => { if (this.off) return; if (!this.live && e.pointerType !== 'mouse' && e.clientX < innerWidth / 2 && !this.thumb) { this.thumb = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; return; } this.tapped = true; this.finger = e.pointerId; });
    el.addEventListener('pointermove', e => { const t = this.thumb; if (t?.id === e.pointerId) { t.dx = clamp((e.clientX - t.x) / 60, -1, 1); t.dy = clamp((t.y - e.clientY) / 60, -1, 1); } });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (this.finger === e.pointerId) this.finger = null; if (this.thumb?.id === e.pointerId) this.thumb = null; });
    el.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => { if (e.repeat) return; this.keys[e.code] = 1; if (e.code === 'Space' && !this.off) { this.tapped = true; e.preventDefault(); } }); addEventListener('keyup', e => { this.keys[e.code] = 0; }); addEventListener('blur', () => this.clear());
  }
  clear() { this.keys = {}; this.finger = this.thumb = null; this.tapped = false; }
  listen() { if (this.on) return; this.on = true; addEventListener('deviceorientation', e => this.tilt(e)); }
  tilt(e) {
    if (e.beta == null || e.gamma == null) return;
    // Which way is up, as seen from the screen. Side tilt is measured against gravity itself, so it can't drift.
    const b = e.beta * D, g = e.gamma * D, x = -Math.cos(b) * Math.sin(g), y = Math.sin(b), z = Math.cos(b) * Math.cos(g), a = (screen.orientation?.angle ?? 0) * D, c = Math.cos(a), s = Math.sin(a), ux = x * c - y * s, uy = x * s + y * c;
    this.raw.roll = -Math.asin(clamp(ux, -1, 1)) / D; this.raw.pitch = Math.atan2(z, uy) / D; this.live = true; if (!this.set) this.center();
  }
  // However you hold the phone now is level.
  center() { this.zero = this.raw.pitch; this.f = { ...this.raw }; this.set = true; }

  read(dt, out) {
    const T = this.T; for (const k of ['roll', 'pitch']) { const d = wrap(this.raw[k] - this.f[k]); this.f[k] += d * (1 - Math.exp(-dt * (1 + Math.abs(d) * 1.2) / T.smooth)); }   // steady when still, instant when moving
    let steer = this.f.roll / T.steerDeg, fwd = wrap(this.f.pitch - this.zero) / T.fwdDeg;
    // Hands sink slowly while playing. Small offsets are taken as the new level over several seconds; a real lean never is.
    if (this.live && !this.off) { if (Math.abs(fwd) < T.neutral * 1.4) this.zero += (this.f.pitch - this.zero) * (1 - Math.exp(-dt / 7)); else if (Math.abs(fwd) > 1.8) this.zero += (Math.abs(fwd) - 1.8) * Math.sign(fwd) * T.fwdDeg; }
    out.gx = clamp(steer, -1, 1); out.gy = clamp(fwd, -1, 1);
    const cut = (v, d) => Math.abs(v) < d ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - d) / (1 - d)); steer = cut(steer, T.deadzone); fwd = cut(fwd, T.neutral);
    if (this.thumb) { steer = this.thumb.dx; fwd = this.thumb.dy; } if (T.invertSteer) steer = -steer; if (T.invertFwd) fwd = -fwd;
    const K = this.keys, kx = (K.ArrowRight || K.KeyD ? 1 : 0) - (K.ArrowLeft || K.KeyA ? 1 : 0), ky = (K.ArrowUp || K.KeyW ? 1 : 0) - (K.ArrowDown || K.KeyS ? 1 : 0); this.k.x += (kx - this.k.x) * Math.min(1, dt * 9); this.k.y += (ky - this.k.y) * Math.min(1, dt * 9);
    out.steer = clamp(steer + this.k.x, -1, 1); out.fwd = clamp(fwd + this.k.y, -1, 1); out.hold = this.finger !== null || !!K.Space; out.press = this.tapped; this.tapped = false; return out;
  }
}
