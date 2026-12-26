// Draws the land and everything on it. A fixed set of strips is reused forever: when one falls behind you it is
// rebuilt ahead, a few rows per frame, so no single frame has to do much.
import * as THREE from 'three';
import { Mesher, M } from '../../old/js/world.js';
import { CHUNK, mix, smooth, rng } from './land.js';

export const LOOK = {
  snow: { sky: ['#4d8fd6', '#a9d3f2', '#f6e3e6'], fog: '#dbe8f4', sun: '#fff0d2', up: '#dcecff', down: '#a9b9d8', lo: '#a9c4ea', mid: '#e6effb', hi: '#ffffff', trail: '#7fa6dd', dust: '#ffffff', far: '#b9cfe9', near: '#9dbadd' },
  dunes: { sky: ['#2f8fb8', '#9fd3d4', '#ffe3b0'], fog: '#f6d9ab', sun: '#fff0c8', up: '#ffe9c4', down: '#c98a5a', lo: '#a9502b', mid: '#e58d47', hi: '#ffdc98', trail: '#b9612f', dust: '#ffd59a', far: '#e8b888', near: '#dc9d69' },
};
const SUN = new THREE.Vector3(-0.35, 0.72, -0.6).normalize(), rgb = h => new THREE.Color(h).toArray(), m4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const AHEAD = 6, BEHIND = 2, STRIPS = AHEAD + BEHIND + 1, CELL = 2, NX = CHUNK / CELL, NZ = 78, COINS = 24, ROCKS = 4;

export class World {
  constructor(scene, land, toy) {
    this.scene = scene; this.land = land; this.look = LOOK[toy]; this.toy = toy; this.root = new THREE.Group(); scene.add(this.root); const L = this.look; this.cl = [L.lo, L.mid, L.hi].map(rgb);
    const mat = this.mat = new THREE.MeshLambertMaterial({ vertexColors: true }), idx = new Uint16Array(NX * NZ * 6); let q = 0;
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { const a = i * (NZ + 1) + j, b = a + NZ + 1; if ((i + j) & 1) idx.set([a, a + 1, b, b, a + 1, b + 1], q); else idx.set([a, a + 1, b + 1, a, b + 1, b], q); q += 6; }
    const index = new THREE.BufferAttribute(idx, 1), n = (NX + 1) * (NZ + 1);
    this.strips = Array.from({ length: STRIPS }, () => { const g = new THREE.BufferGeometry(), at = k => { const a = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; const s = { p: at('position'), nn: at('normal'), c: at('color'), i: null, row: -1 }; g.setIndex(index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 140); s.mesh = new THREE.Mesh(g, mat); s.mesh.matrixAutoUpdate = false; this.root.add(s.mesh); return s; });
    const TREES = this.nt = toy === 'snow' ? 48 : 10, inst = (geo, count, material = mat) => { const o = new THREE.InstancedMesh(geo, material, count * STRIPS); o.frustumCulled = false; for (let i = 0; i < count * STRIPS; i++) o.setMatrixAt(i, m4.makeScale(0, 0, 0)); this.root.add(o); return o; };
    this.trees = inst(toy === 'snow' ? pine() : cactus(), TREES); this.rocks = inst(boulder(), ROCKS); this.shade = inst(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), TREES + ROCKS, new THREE.MeshBasicMaterial({ color: toy === 'snow' ? '#5f7fb8' : '#8a4a28', transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.coins = inst(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12).rotateX(Math.PI / 2).rotateY(Math.PI / 2), COINS, new THREE.MeshLambertMaterial({ color: '#ffc928', emissive: '#c26f00', emissiveIntensity: 0.55 })); this.coinAt = new Map();
    scene.fog = new THREE.Fog(L.fog, 70, 265); this.back = backdrop(L); this.root.add(this.back);
    this.root.add(new THREE.HemisphereLight(L.up, L.down, 1.75)); const sun = new THREE.DirectionalLight(L.sun, 2.1); sun.position.copy(SUN); this.root.add(sun);
  }
  remove() { this.scene.remove(this.root); this.root.traverse(o => { o.geometry?.dispose(); o.dispose?.(); }); this.mat.dispose(); }

  // Keep strips around x. rows: how many rows of ground to build now.
  follow(x, rows, got) {
    const i0 = Math.floor(x / CHUNK) - BEHIND;
    for (const s of this.strips) if (s.i === null || s.i < i0 || s.i >= i0 + STRIPS) s.want = null; else s.want = s.i;
    const have = new Set(this.strips.map(s => s.want));
    for (let i = i0; i < i0 + STRIPS && rows > 0; i++) if (!have.has(i)) { const s = this.strips.find(s => s.want === null); if (!s) break; s.i = s.want = i; s.row = 0; s.mesh.visible = false; }
    for (let k = 0; k < STRIPS && rows > 0; k++) for (const s of this.strips) if (s.i === i0 + k && s.row >= 0) { while (s.row <= NX && rows-- > 0) this.row(s, s.row++); if (s.row > NX) { s.row = -1; this.finish(s, got); } }
  }
  row(s, i) {
    const L = this.land, x = s.i * CHUNK + i * CELL, r = [0, 0], [lo, mid, hi] = this.cl, dune = this.toy === 'dunes';
    for (let j = 0; j <= NZ; j++) {
      // Narrow squares where you ride, wide ones out at the sides.
      const u = j / NZ * 2 - 1, z = 60 * u + 45 * u * u * u, k = (i * (NZ + 1) + j) * 3, y = L.height(x, z); L.slope(x, z, r);
      const l = 1 / Math.hypot(r[0], 1, r[1]), speck = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453, f = speck - Math.floor(speck);
      s.p.array.set([x, y, z], k); s.nn.array.set([-r[0] * l, l, -r[1] * l], k);
      // Snow: lit faces pale, shaded faces blue. Sand: the pale side of a dune is the way down, the dark side the way up.
      const lit = (-r[0] * SUN.x + SUN.y - r[1] * SUN.z) * l, t = dune ? smooth(-0.6, 0.6, -r[0] + r[1] * 0.25) : smooth(0.35, 0.95, lit), w = 0.955 + f * 0.09 - (dune && i & 1 ? 0.05 : 0);          // sand has ripples, so you can see it rush by
      for (let q = 0; q < 3; q++) s.c.array[k + q] = (t < 0.5 ? mix(lo[q], mid[q], t * 2) : mix(mid[q], hi[q], t * 2 - 1)) * w;
    }
  }
  finish(s, got) {
    const TREES = this.nt, L = this.land, t = L.things(s.i), x = (s.i + 0.5) * CHUNK, z = 0, r = [0, 0], q = new THREE.Quaternion(), e = new THREE.Euler(), n = new THREE.Vector3(), p = new THREE.Vector3(), v = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0), base = (s.i % STRIPS + STRIPS) % STRIPS;
    s.mesh.geometry.boundingSphere.center.set(x, L.height(x, z), z); for (const a of [s.p, s.nn, s.c]) a.needsUpdate = true; s.mesh.visible = true;
    const put = (mesh, count, list) => { for (let i = 0; i < count; i++) { const o = list[i]; if (!o) mesh.setMatrixAt(base * count + i, zero); else mesh.setMatrixAt(base * count + i, m4.compose(p.set(o.x, o.y - 0.15, o.z), q.setFromEuler(e.set(0, o.turn, 0)), v.setScalar(o.s))); } mesh.instanceMatrix.needsUpdate = true; };
    put(this.trees, TREES, t.trees); put(this.rocks, ROCKS, t.rocks);
    const all = [...t.trees, ...t.rocks]; for (let i = 0; i < TREES + ROCKS; i++) { const o = all[i], id = base * (TREES + ROCKS) + i; if (!o) { this.shade.setMatrixAt(id, zero); continue; } const sx = o.x + 0.7 * o.s, sz = o.z + 1.1 * o.s; L.slope(sx, sz, r); n.set(-r[0], 1, -r[1]).normalize(); this.shade.setMatrixAt(id, m4.compose(p.set(sx, L.height(sx, sz) + 0.07, sz), q.setFromUnitVectors(UP, n), v.set(1.7 * o.s, 1, 1.9 * o.s))); } this.shade.instanceMatrix.needsUpdate = true;
    for (const [id, c] of this.coinAt) if (c.slot === base) this.coinAt.delete(id);
    for (let i = 0; i < COINS; i++) { const c = t.coins[i], id = s.i * 64 + i; this.coins.setMatrixAt(base * COINS + i, zero); if (c && !got.has(id)) this.coinAt.set(id, { ...c, slot: base, k: base * COINS + i, t: -1 }); }
  }
  tick(time, dt, camera) {
    for (const [id, c] of this.coinAt) { let s = 1, y = c.y, a = time * 2.6 + id * 0.4; if (c.t >= 0) { c.t += dt; s = Math.max(0, 1 - c.t / 0.25); y += c.t * 6; a += c.t * 20; } const C = Math.cos(a) * s, S = Math.sin(a) * s; m4.set(C, 0, S, c.x, 0, s, 0, y, -S, 0, C, c.z, 0, 0, 0, 1); this.coins.setMatrixAt(c.k, m4); if (c.t > 0.25) this.coinAt.delete(id); }
    this.coins.instanceMatrix.needsUpdate = true; this.back.position.copy(camera);
  }
  take(id) { const c = this.coinAt.get(id); if (c) c.t = 0; }
}

function pine() { const m = new Mesher(), cone = new THREE.ConeGeometry(1, 1, 8), g = ['#2c6e63', '#2f7a68', '#38876f']; m.geo(new THREE.CylinderGeometry(0.2, 0.28, 1.6, 6), '#6b4a3a', M(0, 0.6, 0)); [[1.7, 2.2, 2], [1.35, 1.9, 3.3], [0.95, 1.7, 4.5]].forEach(([w, h, y], i) => { m.soft(cone, g[i], M(0, y, 0, w, h, w)); m.soft(cone, '#f4f9ff', M(0, y + h * 0.17, 0, w * 0.68, h * 0.7, w * 0.68)); }); return m.build(); }
function cactus() { const m = new Mesher(), c = new THREE.CapsuleGeometry(1, 3, 4, 8), G = '#3f8a5b', H = '#4b9b64'; m.soft(c, G, M(0, 1.9, 0, 0.42, 0.85, 0.42)); for (const s of [1, -1]) { m.soft(c, H, M(0, 1.9 + s * 0.3, s * 0.6, 0.2, 0.2, 0.26, Math.PI / 2)); m.soft(c, H, M(0, 2.5 + s * 0.3, s * 1, 0.24, 0.36, 0.24)); } m.geo(new THREE.OctahedronGeometry(0.22), '#ff7f9e', M(0, 4.1, 0)); return m.build(); }
function boulder() { const m = new Mesher(), g = new THREE.DodecahedronGeometry(1, 0); m.geo(g, '#7d8ca6', M(0, 0.3, 0, 1, 0.75, 0.9)); m.geo(g, '#f4f9ff', M(0, 0.72, 0, 0.75, 0.38, 0.68)); return m.build(); }

function backdrop(L) {
  const root = new THREE.Group(), g = new THREE.SphereGeometry(600, 20, 16), p = g.attributes.position, c = new Float32Array(p.count * 3), [top, mid, low] = L.sky.map(rgb), fog = rgb(L.fog);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 600; for (let k = 0; k < 3; k++) c[i * 3 + k] = y < 0.05 ? mix(fog[k], low[k], smooth(-0.05, 0.05, y)) : y < 0.3 ? mix(low[k], mid[k], smooth(0.05, 0.3, y)) : mix(mid[k], top[k], smooth(0.3, 0.8, y)); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const basic = o => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, side: THREE.DoubleSide, ...o }), sky = new THREE.Mesh(g, basic()); sky.renderOrder = -3; root.add(sky);
  const m = new Mesher(), r = rng(12), N = 44; for (const [rad, base, amp, color] of [[520, 12, 58, L.far], [470, -4, 38, L.near]]) { const h = Array.from({ length: N }, () => base + amp * r() ** 1.4), q = rgb(color); for (let i = 0; i < N; i++) { const pt = k => { const t = (k % N) / N * Math.PI * 2; return [Math.cos(t) * rad, h[k % N], Math.sin(t) * rad]; }, A = pt(i), B = pt(i + 1), a = [A[0], -120, A[2]], b = [B[0], -120, B[2]]; m.tri3(a, A, B, fog, q, q); m.tri3(a, B, b, fog, q, fog); } }
  const hills = new THREE.Mesh(m.build(), basic()); hills.renderOrder = -2; root.add(hills); for (const o of root.children) o.frustumCulled = false; return root;
}

// The line you leave behind. Wide and bright where you leaned hard.
export class Trail {
  constructor(scene, n = 260) {
    this.n = n; this.pts = []; const g = this.g = new THREE.BufferGeometry(); this.p = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage); this.c = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.p); g.setAttribute('color', this.c);
    const I = []; for (let i = 0; i < n - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(I);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.mesh.frustumCulled = false; scene.add(this.mesh); this.a = new THREE.Color();
  }
  clear() { this.pts.length = 0; this.draw(); }
  // w: half width, 0 leaves a gap
  add(x, y, z, h, w, color, land) {
    const l = this.pts[this.pts.length - 1], d = l ? Math.hypot(x - l.x, z - l.z) : 9; if (l && d < 0.45) return; const s = Math.sin(h), c = Math.cos(h);
    this.pts.push({ x, z, w, ax: x + s * w, az: z - c * w, ay: land.height(x + s * w, z - c * w) + 0.05, bx: x - s * w, bz: z + c * w, by: land.height(x - s * w, z + c * w) + 0.05, r: color.r, g: color.g, b: color.b }); if (this.pts.length > this.n) this.pts.shift(); this.draw();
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
