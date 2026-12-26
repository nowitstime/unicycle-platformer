// Every sound is made in code. Good riding climbs a scale, so a clean run turns into a tune.
const SCALE = [0, 2, 4, 7, 9], note = (n, base = 262) => base * 2 ** ((SCALE[n % 5] + 12 * Math.floor(n / 5)) / 12);
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.c) { this.c.resume?.(); return; } const A = window.AudioContext; if (!A) return; const c = this.c = new A({ latencyHint: 'interactive' }), out = this.out = c.createGain(), lim = c.createDynamicsCompressor(); out.gain.value = this.on ? 0.7 : 0; out.connect(lim); lim.connect(c.destination);
    const n = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = f => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 0.7; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(out); s.start(); return { b, g }; }; this.tyre = loop(300); this.air = loop(600);
    const g = this.hum = c.createGain(); g.gain.value = 0; g.connect(out); this.osc = ['triangle', 'sine'].map(t => { const o = c.createOscillator(); o.type = t; o.connect(g); o.start(); return o; });
  }
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.7, this.c.currentTime, 0.03); }
  // Called every frame: wheel and wind, the rising hum of a lean, and its shiver when you are about to lose it.
  ride(v, ground, lean, charge, danger, t) {
    if (!this.c) return; const n = this.c.currentTime, s = Math.min(1, v / 34), set = (p, x, k = 0.04) => p.setTargetAtTime(x, n, k); set(this.tyre.g.gain, ground ? s * (0.12 + lean * 0.25) : 0); set(this.tyre.b.frequency, 200 + s * 450 + lean * 900); set(this.air.g.gain, s * s * 0.2 + (ground ? 0 : 0.04), 0.1); set(this.air.b.frequency, 350 + s * 1000, 0.1);
    const f = 105 * 2 ** (charge * 1.5) * (1 + Math.sin(t * 65) * 0.06 * danger); set(this.osc[0].frequency, f, 0.02); set(this.osc[1].frequency, f * 1.5, 0.02); set(this.hum.gain, charge > 0.06 ? 0.015 + charge * 0.05 : danger > 0.3 ? 0.03 : 0, 0.03);
  }
  quiet() { this.ride(0, true, 0, 0, 0, 0); }
  tone(a, b, len, vol = 0.15, type = 'triangle', at = 0) { if (!this.c) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + len + 0.02); }
  hiss(f, len, vol, at = 0) { if (!this.c) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = 'lowpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(80, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random() * 0.4, len); }
  chord(root, steps, gap, len, vol) { steps.forEach((s, i) => { const f = root * 2 ** (s / 12); this.tone(f, f, len, vol, 'triangle', i * gap); }); }
  coin(n) { const f = note(Math.min(n, 14), 660); this.tone(f, f, 0.09, 0.1); this.tone(f * 1.5, f * 1.5, 0.2, 0.09, 'triangle', 0.05); }
  kick(p, n) { const f = note(Math.min(n, 14)); this.tone(f, f, 0.3, 0.08 + p * 0.1); this.tone(f * 1.5, f * 1.5, 0.35, 0.04 + p * 0.06, 'sine', 0.03); this.hiss(900 + p * 3000, 0.2 + p * 0.2, 0.06 + p * 0.16); }
  jump() { this.tone(240, 560, 0.16, 0.15); this.hiss(1600, 0.1, 0.07); }
  hop(n) { const f = note(Math.min(n + 2, 14)); this.tone(f, f * 1.5, 0.16, 0.18); this.tone(f * 2, f * 2, 0.12, 0.07, 'sine', 0.05); }
  flip(d) { this.tone(d > 0 ? 300 : 600, d > 0 ? 760 : 1250, 0.36, 0.13); this.hiss(2600, 0.32, 0.15); }
  wall() { this.tone(190, 660, 0.18, 0.24); this.hiss(1400, 0.12, 0.3); }
  land(k) { this.hiss(450 + k * 50, 0.14, 0.06 + k * 0.025); this.tone(120, 55, 0.13, 0.06 + k * 0.025, 'sine'); }
  smooth() { this.chord(440, [0, 4, 7], 0.045, 0.4, 0.11); this.hiss(3200, 0.4, 0.12); }
  bonk(k) { this.hiss(700, 0.12, 0.15 + k * 0.02); this.tone(170, 90, 0.12, 0.2, 'square'); }
  save() { this.tone(500, 900, 0.14, 0.12, 'sine'); }
  gem(n) { this.chord(523 * 2 ** (n / 6), [0, 7, 12], 0.05, 0.35, 0.12); }
  flag() { this.chord(587, [0, 7], 0.09, 0.25, 0.1); }
  star() { this.chord(392, [0, 4, 7, 12, 7, 12, 16, 19], 0.08, 0.5, 0.14); }
  crash(wet) { if (wet) { this.hiss(3500, 0.7, 0.45); this.tone(300, 60, 0.4, 0.18, 'sine'); } else { this.hiss(1600, 0.22, 0.4); this.tone(420, 70, 0.45, 0.16, 'sawtooth'); this.tone(180, 160, 0.09, 0.18, 'square', 0.24); } }
}
