// Sounds for the two toys, made in code on top of the first game's.
import { Audio } from '../../old/js/audio.js';
const NOTES = [0, 2, 4, 7, 9], note = n => 262 * 2 ** ((NOTES[n % 5] + 12 * Math.floor(n / 5)) / 12);
export class Sound extends Audio {
  start() { const had = this.c; super.start(); if (had || !this.c) return; this.air = this.wind; const c = this.c, g = this.hum = c.createGain(), o = this.osc = c.createOscillator(), o2 = this.osc2 = c.createOscillator(); g.gain.value = 0; o.type = 'triangle'; o2.type = 'sine'; o.connect(g); o2.connect(g); g.connect(this.out); o.start(); o2.start(); }
  // The sound of leaning: rises as you wind up, shivers when you are about to lose it.
  windUp(charge, risk, t) { if (!this.c) return; const n = this.c.currentTime, f = 110 * 2 ** (charge * 1.6) * (1 + (risk > 0.25 ? Math.sin(t * 70) * 0.05 * risk : 0)); this.osc.frequency.setTargetAtTime(f, n, 0.02); this.osc2.frequency.setTargetAtTime(f * 1.5, n, 0.02); this.hum.gain.setTargetAtTime(charge > 0.05 ? 0.02 + charge * 0.06 : 0, n, 0.03); }
  edge(lean, v, ground) { if (!this.c) return; const n = this.c.currentTime, s = Math.min(1, v / 34); this.tyre.g.gain.setTargetAtTime(ground ? s * (0.08 + lean * 0.4) : 0, n, 0.03); this.tyre.b.frequency.setTargetAtTime(500 + lean * 2200 + s * 500, n, 0.04); this.gust(s, ground); }
  gust(s, ground) { const n = this.c.currentTime; this.air.g.gain.setTargetAtTime(s * s * 0.2 + (ground ? 0 : 0.05), n, 0.1); this.air.b.frequency.setTargetAtTime(350 + s * 1100, n, 0.1); }
  kick(power, chain) { const f = note(Math.min(chain, 14)); this.tone(f, f, 0.3, 0.1 + power * 0.12, 'triangle'); this.tone(f * 1.5, f * 1.5, 0.38, 0.05 + power * 0.07, 'sine', 0.03); this.hiss(1200 + power * 4200, 0.18 + power * 0.25, 0.08 + power * 0.22); if (power > 0.9) this.tone(f * 2, f * 2, 0.5, 0.09, 'sine', 0.07); }
  full() { this.tone(1320, 1320, 0.07, 0.07, 'sine'); }
  close() { this.hiss(3000, 0.22, 0.3); this.tone(700, 1100, 0.12, 0.08, 'triangle'); }
  smooth(chain) { const f = note(Math.min(chain + 2, 14)); [1, 1.25, 1.5].forEach((k, i) => this.tone(f * k, f * k, 0.4, 0.11, 'triangle', i * 0.05)); this.hiss(2600, 0.35, 0.2); }
}
