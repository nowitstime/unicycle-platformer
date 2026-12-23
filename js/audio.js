// Every sound is made in code. No files to load.
export class Audio {
  constructor() { this.on = true; }
  start() {
    if (this.c) { this.c.resume?.(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.c = new A({ latencyHint: 'interactive' }); this.out = c.createGain(); this.out.gain.value = this.on ? 0.7 : 0;
    const lim = c.createDynamicsCompressor(); this.out.connect(lim); lim.connect(c.destination);
    const n = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(this.out); s.start(); return { b, g }; };
    this.tyre = loop('bandpass', 240, 0.8); this.wind = loop('bandpass', 700, 0.6);
  }
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.7, this.c.currentTime, 0.03); }
  ride(v, ground) {
    if (!this.c) return; const t = this.c.currentTime, s = Math.min(1, Math.abs(v) / 16);
    this.tyre.g.gain.setTargetAtTime(ground ? s * 0.22 : 0, t, 0.03); this.tyre.b.frequency.setTargetAtTime(160 + s * 420, t, 0.05);
    this.wind.g.gain.setTargetAtTime(s * s * 0.13 + (ground ? 0 : 0.03), t, 0.1); this.wind.b.frequency.setTargetAtTime(400 + s * 900, t, 0.1);
  }
  tone(f0, f1, len, vol = 0.2, type = 'sine', at = 0) {
    if (!this.c) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + len + 0.02);
  }
  hiss(freq, len, vol, at = 0) {
    if (!this.c) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; b.type = 'lowpass'; b.frequency.setValueAtTime(freq, t); b.frequency.exponentialRampToValueAtTime(80, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random() * 0.4, len);
  }
  coin(n) { const S = [0, 2, 4, 7, 9], k = Math.min(n, 14), f = 660 * 2 ** ((S[k % 5] + 12 * Math.floor(k / 5)) / 12); this.tone(f, f, 0.09, 0.12, 'triangle'); this.tone(f * 1.5, f * 1.5, 0.22, 0.11, 'triangle', 0.05); }
  jump() { this.tone(240, 560, 0.16, 0.16, 'triangle'); this.hiss(1800, 0.1, 0.08); }
  land(i) { this.hiss(500 + i * 60, 0.14, Math.min(0.5, 0.08 + i * 0.03)); this.tone(120, 55, 0.13, Math.min(0.4, 0.08 + i * 0.03)); }
  spring() { this.tone(140, 900, 0.35, 0.26, 'sine'); this.tone(210, 1200, 0.3, 0.1, 'triangle', 0.02); }
  flip(n) { [0, 4, 7, 12, 16].slice(0, 3 + n).forEach((s, i) => this.tone(523 * 2 ** (s / 12), 523 * 2 ** (s / 12), 0.28, 0.13, 'triangle', i * 0.055)); }
  wall() { this.tone(190, 620, 0.18, 0.24, 'triangle'); this.hiss(1400, 0.12, 0.35); }
  hop(n) { const f = 392 * 2 ** (Math.min(n, 8) * 2 / 12); this.tone(f, f * 1.5, 0.16, 0.2, 'triangle'); this.tone(f * 2, f * 2, 0.12, 0.08, 'sine', 0.05); }
  smooth(n, g) { const f = 330 * 2 ** (Math.min(n - 1, 7) * 2 / 12), v = Math.min(0.22, 0.1 + g * 0.02); this.tone(f, f * 2, 0.32, v, 'triangle'); this.tone(f * 1.5, f * 3, 0.36, v * 0.6, 'sine', 0.05); this.hiss(5200, 0.45, 0.14); }
  whoosh(d) { this.tone(d > 0 ? 300 : 620, d > 0 ? 760 : 260, 0.34, 0.12, 'triangle'); this.hiss(2600, 0.32, 0.16); }
  star() { [0, 4, 7, 12, 7, 12, 16, 19].forEach((s, i) => this.tone(392 * 2 ** (s / 12), 392 * 2 ** (s / 12), 0.4, 0.14, 'triangle', i * 0.075)); }
  crash(k) { if (k === 'water') { this.hiss(3500, 0.7, 0.5); this.tone(300, 60, 0.4, 0.2); return; } this.hiss(1600, 0.22, 0.45); this.tone(420, 70, 0.5, 0.2, 'sawtooth'); this.tone(180, 160, 0.09, 0.2, 'square', 0.24); }
  check() { this.tone(587, 587, 0.14, 0.12, 'triangle'); this.tone(880, 880, 0.3, 0.12, 'triangle', 0.1); }
  finish() { [0, 4, 7, 12].forEach((s, i) => this.tone(523 * 2 ** (s / 12), 523 * 2 ** (s / 12), 0.7, 0.15, 'triangle', i * 0.13)); this.hiss(4000, 1.2, 0.1, 0.5); }
}
