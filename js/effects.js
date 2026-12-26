// Things that show speed and effort: the line behind you, dust, and specks rushing past.
import * as THREE from 'three';
import { rng } from './level.js';
const m4 = new THREE.Matrix4();

// The line you leave behind. Wide and bright where you leaned hard.
export class Trail {
  constructor(scene, n = 260) {
    this.n = n; this.pts = []; const g = this.g = new THREE.BufferGeometry(); this.p = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage); this.c = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.p); g.setAttribute('color', this.c);
    const I = []; for (let i = 0; i < n - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(I);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.mesh.frustumCulled = false; scene.add(this.mesh); this.a = new THREE.Color();
  }
  clear() { this.pts.length = 0; this.draw(); }
  // w: half width, 0 leaves a gap
  add(x, y, z, h, w, color, height) {
    const l = this.pts[this.pts.length - 1], d = l ? Math.hypot(x - l.x, z - l.z) : 9; if (l && d < 0.45) return; const s = Math.sin(h), c = Math.cos(h);
    this.pts.push({ x, z, w, ax: x + s * w, az: z - c * w, ay: height(x + s * w, z - c * w) + 0.05, bx: x - s * w, bz: z + c * w, by: height(x - s * w, z + c * w) + 0.05, r: color.r, g: color.g, b: color.b }); if (this.pts.length > this.n) this.pts.shift(); this.draw();
  }
  draw() { const P = this.p.array, C = this.c.array, m = this.pts.length; for (let i = 0; i < m; i++) { const q = this.pts[i], k = i * 6; P[k] = q.ax; P[k + 1] = q.ay; P[k + 2] = q.az; P[k + 3] = q.bx; P[k + 4] = q.by; P[k + 5] = q.bz; C[k] = C[k + 3] = q.r; C[k + 1] = C[k + 4] = q.g; C[k + 2] = C[k + 5] = q.b; } this.p.needsUpdate = this.c.needsUpdate = true; this.g.setDrawRange(0, Math.max(0, m - 1) * 6); }
}

// Bits of snow or sand thrown up by the wheel, and flakes that rush past to show speed.
export class Dust {
  constructor(scene, n = 220) { this.n = n; this.i = 0; this.b = Array.from({ length: n }, () => ({ t: 1, l: 0, off: true })); this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#fff' }), n); this.mesh.frustumCulled = false; for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, m4.makeScale(0, 0, 0)); this.white = new THREE.Color(); for (let i = 0; i < n; i++) this.mesh.setColorAt(i, this.white); scene.add(this.mesh); }
  puff(x, y, z, vx, vy, vz, s, l, color) { const i = this.i = (this.i + 1) % this.n; Object.assign(this.b[i], { x, y, z, vx, vy, vz, s, l, t: 0, off: false }); this.mesh.setColorAt(i, color); this.mesh.instanceColor.needsUpdate = true; }
  tick(dt) { let any = false; for (let i = 0; i < this.n; i++) { const b = this.b[i]; if (b.off) continue; any = true; b.t += dt; if (b.t >= b.l) { b.off = true; this.mesh.setMatrixAt(i, m4.makeScale(0, 0, 0)); continue; } b.vy -= 12 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const s = b.s * (1 - (b.t / b.l) ** 2); m4.makeScale(s, s, s).setPosition(b.x, b.y, b.z); this.mesh.setMatrixAt(i, m4); } if (any) this.mesh.instanceMatrix.needsUpdate = true; }
}
export class Flakes {
  constructor(scene, n = 170) { this.n = n; this.o = new Float32Array(n * 3); const r = rng(3); for (let i = 0; i < n * 3; i++) this.o[i] = r(); this.a = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage); const g = new THREE.BufferGeometry(); g.setAttribute('position', this.a); this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#fff', transparent: true, opacity: 0.75 })); this.mesh.frustumCulled = false; scene.add(this.mesh); }
  tick(t, c, vx, vy, vz) { const A = this.a.array, W = 34, H = 16; for (let i = 0; i < this.n; i++) { const w = (v, s) => ((v % s) + s) % s - s / 2, x = c.x + w(this.o[i * 3] * W - c.x + t * 0.6, W), y = c.y + w(this.o[i * 3 + 1] * H - c.y - t * 1.6, H), z = c.z + w(this.o[i * 3 + 2] * W - c.z, W), k = i * 6, q = 0.018; A[k] = x; A[k + 1] = y; A[k + 2] = z; A[k + 3] = x + 0.03 + vx * q; A[k + 4] = y + 0.05 + vy * q; A[k + 5] = z + vz * q; } this.a.needsUpdate = true; }
}
