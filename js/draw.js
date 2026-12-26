// Draws the valley. Everything that never moves is built once at load, with light and shade stored in its corners.
import * as THREE from 'three';
import { Mesher, M, rgb } from './model.js';
import { height, path, solids, trees, coins, gems, stars, flags, WATER, SIZE, mix, smooth, rng, inside } from './level.js';

const SUN = new THREE.Vector3(-0.5, 0.8, -0.42).normalize(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), eu = new THREE.Euler();
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const P = { grass: rgb('#4ba244'), deepGrass: rgb('#2f8241'), light: rgb('#a3cf57'), dirt: rgb('#dcae6d'), dirt2: rgb('#c08f53'), sand: rgb('#ead9a0'), bed: rgb('#3b8f9c'), rock: rgb('#8c8f97') };
const FOG = '#cfe8e6';

export class World {
  constructor(scene) {
    const mat = this.mat = new THREE.MeshLambertMaterial({ vertexColors: true }); this.focus = { value: new THREE.Vector3() };
    this.land(scene, mat); this.props(scene, mat); this.forest(scene); this.lake(scene); this.sky(scene);
    scene.fog = new THREE.Fog(FOG, 90, 330); scene.add(new THREE.HemisphereLight('#d9efff', '#7f9c58', 1.7)); const sun = new THREE.DirectionalLight('#ffeec6', 2.3); sun.position.copy(SUN); scene.add(sun);
  }
  land(scene, mat) {
    const CELL = 2, SQ = 24, n = Math.ceil((SIZE + 16) / (CELL * SQ)), shade = new Map(), K = 2;
    // Soft shadows under trees and beside rocks, worked out here so they are free later.
    const dark = (x, z, r, k) => { for (let i = Math.floor((x - r) / K); i <= Math.ceil((x + r) / K); i++) for (let j = Math.floor((z - r) / K); j <= Math.ceil((z + r) / K); j++) { const d = Math.hypot(i * K - x, j * K - z) / r; if (d < 1) { const id = i * 4096 + j; shade.set(id, Math.min(shade.get(id) ?? 1, 1 - k * (1 - d * d))); } } };
    for (const t of trees) dark(t.x + 1.6 * t.s, t.z + 1.4 * t.s, 3 * t.s, 0.42); for (const o of solids) if (o.look !== 'log') { const h = o.y1 - height(o.x, o.z); for (let u = -o.l; u <= o.l; u += 3) for (let w = -o.w; w <= o.w; w += 3) dark(o.x + u * o.c - w * o.s + h * 0.45, o.z + u * o.s + w * o.c + h * 0.4, 4, 0.4); }
    const colour = (x, z, y, ny) => {
      const w = Math.sin(x * 0.07 + Math.sin(z * 0.05)) + Math.sin(z * 0.09 + 2) + 0.4 * Math.sin(x * 0.33 + z * 0.27), f = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453, speck = 0.94 + (f - Math.floor(f)) * 0.12; let c = mix3(mix3(P.deepGrass, P.grass, smooth(-1.4, 0.6, w)), P.light, smooth(0.5, 2, w) * 0.8);
      c = mix3(c, P.rock, smooth(0.74, 0.6, ny)); const p = path(x, z); if (p < 1.2) c = mix3(c, mix3(P.dirt, P.dirt2, 0.5 + 0.5 * Math.sin(x * 0.4 + z * 0.3)), smooth(1.2, -0.6, p)); if (Math.hypot(x, z) < 60) c = mix3(c, y < WATER ? P.bed : P.sand, smooth(1.5, 0.3, y));
      const i = Math.round(x / K), j = Math.round(z / K), s = shade.get(i * 4096 + j) ?? 1, k = speck * (0.9 + 0.1 * Math.min(1, ny * 1.1)); return [c[0] * k * s, c[1] * k * (s * 0.9 + 0.1), c[2] * k * (s * 0.75 + 0.25)];
    };
    for (let a = -n; a < n; a++) for (let b = -n; b < n; b++) {
      const x0 = a * CELL * SQ, z0 = b * CELL * SQ; if (Math.hypot(x0 + 24, z0 + 24) > SIZE + 45) continue; const N = SQ + 1, p = new Float32Array(N * N * 3), nn = new Float32Array(N * N * 3), c = new Float32Array(N * N * 3), I = new Uint16Array(SQ * SQ * 6); let q = 0;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = x0 + i * CELL, z = z0 + j * CELL, y = height(x, z), e = 0.8, gx = (height(x + e, z) - height(x - e, z)) / (2 * e), gz = (height(x, z + e) - height(x, z - e)) / (2 * e), l = 1 / Math.hypot(gx, 1, gz), k = (i * N + j) * 3; p.set([x, y, z], k); nn.set([-gx * l, l, -gz * l], k); c.set(colour(x, z, y, l), k); if (i < SQ && j < SQ) { const A = i * N + j, B = A + N; if (i + j & 1) I.set([A, A + 1, B, B, A + 1, B + 1], q); else I.set([A, A + 1, B + 1, A, B + 1, B], q); q += 6; } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); const o = new THREE.Mesh(g, mat); o.matrixAutoUpdate = false; scene.add(o);
    }
    // Grass and flowers: they show how fast the ground goes by.
    const r = rng(5), tufts = new Map(); for (let k = 0; k < 5200; k++) {
      const t = r() * 6.283, d = 52 + Math.sqrt(r()) * 135, x = Math.cos(t) * d, z = Math.sin(t) * d; if (path(x, z) < 0.9 || solids.some(o => inside(o, x, z, 1))) continue; const y = height(x, z); if (y < 0.8) continue; const id = Math.floor(x / 64) + ',' + Math.floor(z / 64); if (!tufts.has(id)) tufts.set(id, new Mesher()); const m = tufts.get(id), base = colour(x, z, y, 1), tip = mix3(base, P.light, 0.7), fl = r() < 0.16;
      for (let b = 0; b < 3; b++) { const px = x + r() * 0.8 - 0.4, pz = z + r() * 0.8 - 0.4, a = r() * 6.3, h = 0.3 + r() * 0.4, c = Math.cos(a) * 0.07, s = Math.sin(a) * 0.07, N = [0, 1, 0], A = [px - c, y - 0.1, pz - s], B = [px + c, y - 0.1, pz + s], T = [px + s * 3, y + h, pz - c * 3]; m.tri3(A, B, T, base, base, tip, N, N, N); m.tri3(B, A, T, base, base, tip, N, N, N); if (fl && b < 2) m.geo(new THREE.OctahedronGeometry(0.13), ['#fff', '#ffd23d', '#ff7f9e'][k % 3], M(px + s * 3, y + h, pz - c * 3)); }
    }
    for (const m of tufts.values()) { const o = new THREE.Mesh(m.build(), mat); o.matrixAutoUpdate = false; scene.add(o); }
  }
  props(scene, mat) {
    const m = new Mesher(), r = rng(8);
    for (const o of solids) {
      const at = (u, w, dy = 0) => { const x = o.x + u * o.c - w * o.s, z = o.z + u * o.s + w * o.c; return [x, mix(o.y0, o.y1, (u / o.l + 1) / 2) + dy, z]; }, L = o.l, W = o.w;
      if (o.look === 'log') { const N = 10, ring = u => Array.from({ length: N }, (_, k) => { const t = k / N * 6.283; return at(u, Math.sin(t) * W * 1.12, Math.cos(t) * W * 0.9 - W * 0.82); }); for (let i = 0; i < 9; i++) { const A = ring(-L + i * 2 * L / 9), B = ring(-L + (i + 1) * 2 * L / 9); for (let k = 0; k < N; k++) { const l = (k + 1) % N; m.quad(A[k], A[l], B[l], B[k], '#8d5a34', k === 0 || k === 9 ? 1.25 : 0.95 + (i % 2) * 0.08); } } for (const u of [-L, L]) { const A = ring(u); for (let k = 1; k < N - 1; k++) { m.tri(A[0], A[k], A[k + 1], '#e3bd84'); m.tri(A[0], A[k + 1], A[k], '#e3bd84'); } } continue; }
      const low = p => [p[0], Math.max(p[1] - o.deep, height(p[0], p[2]) - 1.5), p[2]];
      if (o.look === 'wood') { const n = Math.round(L * 2 / 0.8); for (let i = 0; i < n; i++) { const u0 = -L + i * 2 * L / n + 0.04, u1 = -L + (i + 1) * 2 * L / n - 0.04; m.quad(at(u0, -W), at(u0, W), at(u1, W), at(u1, -W), i % 2 ? '#d98d4a' : '#c67a3b', 0.95 + r() * 0.12); } const c = [at(-L, -W, -0.05), at(-L, W, -0.05), at(L, W, -0.05), at(L, -W, -0.05)]; for (let k = 0; k < 4; k++) { const A = c[k], B = c[(k + 1) % 4]; m.quad(B, A, low(A), low(B), '#96602f', 0.85 + (k % 2) * 0.15); } for (const w of [-W, W]) m.quad(at(-L, w - 0.12, 0.05), at(-L, w + 0.12, 0.05), at(L, w + 0.12, 0.05), at(L, w - 0.12, 0.05), '#fff3d6'); continue; }
      const slab = o.look === 'slab', top = slab ? '#fff6dd' : '#a9c26a', side = slab ? '#f4e2b8' : '#8f939c', n = 4, edge = []; if (slab) edge.push(...[[-L, -W], [-L, W], [L, W], [L, -W]].map(([u, w]) => at(u, w))); else for (const [a, b] of [[[-L, -W], [-L, W]], [[-L, W], [L, W]], [[L, W], [L, -W]], [[L, -W], [-L, -W]]]) for (let i = 0; i < n; i++) { const t = i / n; edge.push(at(mix(a[0], b[0], t), mix(a[1], b[1], t))); }
      const C = at(0, 0, slab ? 0 : 0.02); edge.forEach((A, i) => { const B = edge[(i + 1) % edge.length], j = slab ? 1.7 : 0.88 + r() * 0.2, a = low(A), b = low(B), mA = [mix(A[0], a[0], 0.14), mix(A[1], a[1], 0.14), mix(A[2], a[2], 0.14)], mB = [mix(B[0], b[0], 0.14), mix(B[1], b[1], 0.14), mix(B[2], b[2], 0.14)]; m.tri(C, A, B, top, 1); m.quad(B, A, mA, mB, slab ? '#fffdf2' : '#7fa04f', j); m.quad(mB, mA, a, b, side, j * 0.95); });
      if (slab) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const y = 2.4 + k * 1.5 - (o.y0 - height(o.x, o.z)), u = s * (L + 0.04), a = at(u, -2.2 + k * 0.8, y), b = at(u, 0.6 + k * 0.8, y + 0.6), c = at(u, 0.6 + k * 0.8, y + 0.95), d = at(u, -2.2 + k * 0.8, y + 0.35); m.quad(a, b, c, d, '#c98f5a'); m.quad(d, c, b, a, '#c98f5a'); }      // tyre marks: others kicked off here
    }
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 6); this.flags = flags.map(f => { const g = new Mesher(), o = 3.4, x = f.x - Math.sin(f.h) * o, z = f.z + Math.cos(f.h) * o, y = height(x, z); m.geo(cyl, '#fff8e6', M(x, y + 1.7, z, 0.08, 3.6, 0.08)); g.tri([0, 0, 0], [-1.7, -0.5, 0], [0, -1, 0], '#fff'); g.tri([0, 0, 0], [0, -1, 0], [-1.7, -0.5, 0], '#fff'); const mesh = new THREE.Mesh(g.build(), new THREE.MeshBasicMaterial({ color: '#ff5a3c' })); mesh.position.set(x, y + 3.4, z); mesh.rotation.y = -f.h; scene.add(mesh); return mesh; });
    const all = new THREE.Mesh(m.build(), mat); all.matrixAutoUpdate = false; scene.add(all);
    this.coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.46, 0.46, 0.13, 12).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#ffc928', emissive: '#c26f00', emissiveIntensity: 0.55 }), coins.length); this.coins.frustumCulled = false; scene.add(this.coins); this.taken = new Float32Array(coins.length).fill(-1);
    const s = new Mesher(), pt = k => { const t = Math.PI / 2 + k * Math.PI / 5, d = k % 2 ? 0.52 : 1.15; return [Math.cos(t) * d, Math.sin(t) * d, 0]; }; for (let k = 0; k < 10; k++) for (const z of [0.36, -0.36]) { const a = pt(k), b = pt(k + 1); if (z > 0) s.tri([0, 0, z], a, b, k % 2 ? '#ffd52e' : '#fff07a'); else s.tri([0, 0, z], b, a, k % 2 ? '#ffd52e' : '#fff07a'); }
    const sg = s.build(); this.stars = stars.map(d => { const o = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#d08a00', emissiveIntensity: 0.6 })); o.visible = !d.hidden; scene.add(o); return o; });
    const gm = new THREE.MeshLambertMaterial({ color: '#3f9bff', emissive: '#0b48c8', emissiveIntensity: 0.7, flatShading: true }), gg = new THREE.OctahedronGeometry(0.8).scale(0.8, 1.15, 0.8); this.gems = gems.map(([x, y, z]) => { const o = new THREE.Mesh(gg, gm); o.position.set(x, y + 0.3, z); scene.add(o); return o; });
    // A beam over each star still out there, so the next goal can be seen from across the valley.
    const bg = new THREE.CylinderGeometry(0.5, 0.9, 60, 8, 1, true).translate(0, 31, 0); this.beams = stars.map(d => { const o = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0.26, depthWrite: false, fog: false })); o.visible = !d.hidden; scene.add(o); return o; });
  }
  forest(scene) {
    const trunk = new Mesher().soft(new THREE.CylinderGeometry(0.24, 0.36, 2.6, 7), '#7a4f30', M(0, 1.1, 0)).build(), cone = new THREE.ConeGeometry(1, 1, 8), ball = new THREE.SphereGeometry(1, 9, 6), pine = new Mesher(), round = new Mesher();
    [['#1f7a4d', 1.8, 2.5, 2.6], ['#2a8850', 1.4, 2.2, 3.9], ['#3a9a55', 0.95, 1.9, 5.1]].forEach(([c, w, h, y]) => { const a = rgb(c); pine.soft(cone, (x, v) => times(a, 0.75 + (v + 0.5) * 0.55), M(0, y, 0, w, h, w)); });
    [[0, 3.6, 0, 2], [1, 4.5, 0.5, 1.35], [-0.8, 4.6, -0.6, 1.2]].forEach(([x, y, z, s]) => { const a = rgb('#58b045'); round.soft(ball, (px, v) => times(mix3(a, P.light, Math.max(0, v) * 0.6), 0.72 + (v + 1) * 0.2), M(x, y, z, s, s * 0.88, s)); });
    // Leaves that would hide the rider shrink onto their trunk. The trunk is what you can hit, so it stays.
    const leaf = new THREE.MeshLambertMaterial({ vertexColors: true }), focus = this.focus; leaf.onBeforeCompile = s => { s.uniforms.focus = focus; s.vertexShader = 'uniform vec3 focus;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 at = instanceMatrix[3].xyz; float big = length(instanceMatrix[0].xyz); vec2 way = focus.xz - cameraPosition.xz, off = at.xz - cameraPosition.xz; float len = max(length(way), 0.1); way /= len; float far = dot(off, way), side = abs(off.x * way.y - off.y * way.x), room = 2.2 * big + 0.4 + 0.4 * clamp(far, 3.0, len);
      float keep = max(smoothstep(room, room + 1.8, side), smoothstep(len + 4.0, len + 10.0, far)); transformed = mix(vec3(0.0, 2.2, 0.0), transformed, mix(0.18, 1.0, keep));`); };
    // Split into squares so trees behind you cost nothing.
    const sq = new Map(); for (const t of trees) { const k = Math.floor(t.x / 110) + ',' + Math.floor(t.z / 110) + ',' + t.kind; if (!sq.has(k)) sq.set(k, []); sq.get(k).push(t); }
    const pg = pine.build(), rg = round.build(), tint = new THREE.Color(), r = rng(4); for (const list of sq.values()) for (const [g, m] of [[trunk, this.mat], [list[0].kind ? rg : pg, leaf]]) { const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((t, i) => { o.setMatrixAt(i, m4.compose(v1.set(t.x, t.y - 0.1, t.z), q4.setFromEuler(eu.set(0, t.turn, 0)), v2.setScalar(t.s))); if (m === leaf) { const k = 0.85 + r() * 0.3; o.setColorAt(i, tint.setRGB(k, k, k * 0.95)); } }); o.computeBoundingSphere(); scene.add(o); }
  }
  lake(scene) {
    const m = new Mesher(), N = 40, RR = [0, 14, 22, 30, 37, 42, 47], shallow = rgb('#8fe0dd'), deep = rgb('#2795c6'), pt = (r, k) => { const t = k / N * 6.283, x = Math.cos(t) * r, z = Math.sin(t) * r; return { p: [x, WATER, z], c: mix3(shallow, deep, smooth(0.2, 3.4, WATER - height(x, z))) }; }, U = [0, 1, 0];
    for (let i = 1; i < RR.length; i++) for (let k = 0; k < N; k++) { const a = pt(RR[i - 1], k), b = pt(RR[i], k), c = pt(RR[i], k + 1), d = pt(RR[i - 1], k + 1); m.tri3(a.p, c.p, b.p, a.c, c.c, b.c, U, U, U); m.tri3(a.p, d.p, c.p, a.c, d.c, c.c, U, U, U); }
    const w = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.86, emissive: '#0b4b66', emissiveIntensity: 0.3 }); this.tide = { value: 0 }; w.onBeforeCompile = s => { s.uniforms.tide = this.tide; s.vertexShader = 'uniform float tide;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= 1.0 + 0.08 * sin(tide * 1.6 + position.x * 0.6 + position.z * 0.4);'); }; scene.add(new THREE.Mesh(m.build(), w));
  }
  sky(scene) {
    const root = this.back = new THREE.Group(), g = new THREE.SphereGeometry(700, 20, 16), p = g.attributes.position, c = new Float32Array(p.count * 3), [top, mid, low, fog] = ['#3d95de', '#9ad3f1', '#eaf5ea', FOG].map(rgb); for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 700; c.set(y < 0.04 ? mix3(fog, low, smooth(-0.05, 0.04, y)) : y < 0.28 ? mix3(low, mid, smooth(0.04, 0.28, y)) : mix3(mid, top, smooth(0.28, 0.8, y)), i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const flat = () => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, side: THREE.DoubleSide }), dome = new THREE.Mesh(g, flat()); dome.renderOrder = -3; root.add(dome); const m = new Mesher(), r = rng(12), N = 40, white = rgb('#fff'), grey = rgb('#c3dcea');
    for (const [rad, base, amp, col] of [[600, 60, 50, '#a8d0d8'], [540, 35, 40, '#86bda9']]) { const h = Array.from({ length: N }, () => base + amp * r()), q = rgb(col), P = k => [Math.cos(k / N * 6.283) * rad, h[k % N], Math.sin(k / N * 6.283) * rad]; for (let i = 0; i < N; i++) { const A = P(i), B = P(i + 1), a = [A[0], -120, A[2]], b = [B[0], -120, B[2]]; m.tri3(a, A, B, fog, q, q); m.tri3(a, B, b, fog, q, fog); } }
    const puff = new THREE.SphereGeometry(1, 8, 6); for (let i = 0; i < 13; i++) { const t = i / 13 * 6.283 + r(), y = 170 + r() * 130; for (const [u, w, h] of [[-1.4, 26, 13], [-0.2, 38, 24], [1.2, 28, 15]]) m.soft(puff, (x, v) => mix3(grey, white, smooth(-0.4, 0.4, v)), M(Math.cos(t) * 500 - u * 30 * Math.sin(t), y, Math.sin(t) * 500 + u * 30 * Math.cos(t), w, h, w)); }
    const far = new THREE.Mesh(m.build(), flat()); far.renderOrder = -2; root.add(far); for (const o of root.children) o.frustumCulled = false; scene.add(root);
  }
  tick(t, dt, sim, camera) {
    this.focus.value.set(sim.x, sim.y, sim.z); this.tide.value = t; this.back.position.set(camera.x, 0, camera.z);
    for (let i = 0; i < coins.length; i++) { const c = coins[i], got = sim.coinGot.has(i); let s = 1, y = c[1], a = t * 2.6 + i * 0.35; if (got) { if (this.taken[i] < 0) this.taken[i] = this.ready ? 0 : 1; this.taken[i] += dt; s = Math.max(0, 1 - this.taken[i] / 0.26); y += this.taken[i] * 6; a += this.taken[i] * 20; if (s === 0) y = -99; } else this.taken[i] = -1; const C = Math.cos(a) * s, S = Math.sin(a) * s; m4.set(C, 0, S, c[0], 0, s, 0, y, -S, 0, C, c[2], 0, 0, 0, 1); this.coins.setMatrixAt(i, m4); } this.coins.instanceMatrix.needsUpdate = true; this.ready = true;
    stars.forEach((d, i) => { if (d.hidden) return; const o = this.stars[i], b = this.beams[i], got = sim.starGot.has(d.id), wait = d.locked && sim.gemGot.size < gems.length; o.visible = !got; b.visible = !got && !wait; if (got) return; o.position.set(d.x, d.y + (d.run === undefined ? Math.sin(t * 2 + i) * 0.15 : 0), d.z); o.rotation.y = t * 1.9 + i; o.scale.setScalar(wait ? 0.45 : 1.15); o.material.opacity = wait ? 0.4 : 1; b.position.copy(o.position); b.material.opacity = 0.26 * smooth(12, 45, Math.hypot(d.x - sim.x, d.z - sim.z)); });
    this.gems.forEach((o, i) => { o.visible = !sim.gemGot.has(i); o.rotation.y = t * 2 + i; }); this.flags.forEach((o, i) => { const on = sim.flag === flags[i]; o.material.color.set(sim.starGot.has(flags[i].id) ? '#ffd23e' : on ? '#ffffff' : '#ff5a3c'); o.rotation.y = -flags[i].h + Math.sin(t * 3 + i) * 0.25; });
  }
}
