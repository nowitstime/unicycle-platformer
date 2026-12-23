// Turns the course into meshes. Plain colours only: one shared material, vertex colours, few draw calls.
import * as THREE from 'three';
import { pointOn, rng } from './level.js';

export const PAL = {
  skyTop: '#3f9fe0', skyLow: '#d9f0ee', fog: '#c3e4e2', sun: '#fff1cf', grassA: '#5fb548', grassB: '#4a9d43', grassHigh: '#8cc653', cliff: '#8a6a48',
  dirtA: '#d9ab6a', dirtB: '#cd9c5a', dirtSide: '#94673c', woodA: '#e58a3c', woodB: '#d4762b', log: '#8d5a34', logEnd: '#e3bd84', rock: '#9aa3a8', rockTop: '#b9c2c4',
  pine: ['#1f7a4d', '#2a8a4f', '#17694a'], round: ['#3fa34a', '#57b244', '#77bd3f'], trunk: '#7a4f30', water: '#37b2d6', foam: '#c9f2f6', cap: '#e8402f', capDot: '#fff6e6', stem: '#f3e3c4',
  coin: '#ffc928', star: '#ffe14a', flag: '#ff5a3c', flagOn: '#ffe14a',
};
const col = {}; const C = h => col[h] || (col[h] = new THREE.Color(h));

// Collects triangles with a colour each.
export class Mesher {
  constructor() { this.p = []; this.c = []; this.n = []; this.smooth = false; }
  tri(a, b, c, color, k = 1) { const q = C(color); for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.c.push(q.r * k, q.g * k, q.b * k); } }
  quad(a, b, c, d, color, k) { this.tri(a, b, c, color, k); this.tri(a, c, d, color, k); }
  geo(g, color, m, k = 1) {                       // add a THREE geometry
    g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, v = new THREE.Vector3(), q = C(color);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z); this.c.push(q.r * k, q.g * k, q.b * k); }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
}
export const M = (x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

export function buildWorld(L, scene) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), r = rng(3);
  // Everything goes into square chunks, so what is off screen costs nothing.
  const chunks = new Map(), SZ = 48;
  const chunk = (x, z) => { const k = Math.floor(x / SZ) + ',' + Math.floor(z / SZ); if (!chunks.has(k)) chunks.set(k, new Mesher()); return chunks.get(k); };

  const g = L.land, at = (i, j) => [g.x0 + i * g.cell, g.H[j * (g.nx + 1) + i], g.z0 + j * g.cell], far = (i, j) => g.D[j * (g.nx + 1) + i];
  const face = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, up = Math.abs(ny) / Math.hypot(nx, ny, nz);
    const m = chunk(a[0], a[2]), t = Math.sin(a[0] * 0.09) + Math.sin(a[2] * 0.11 + 2);
    // Painted path: cut the triangle where the path's edge crosses it, so the edge is clean.
    if (g.P && up > 0.62) {
      const e = [a, b, c].map(v => g.P[Math.round((v[2] - g.z0) / g.cell) * (g.nx + 1) + Math.round((v[0] - g.x0) / g.cell)]), dirt = t > 0 ? PAL.dirtA : PAL.dirtB;
      if (Math.max(...e) <= 0) return m.tri(a, b, c, dirt, 0.96 + r() * 0.06);
      if (Math.min(...e) < 0) {
        const V = [a, b, c], cut = (i, j) => { const q = e[i] / (e[i] - e[j]); return [0, 1, 2].map(k => V[i][k] + (V[j][k] - V[i][k]) * q); }, A = [], B = [];
        for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; (e[i] < 0 ? A : B).push(V[i]); if (e[i] < 0 !== e[j] < 0) { const q = cut(i, j); A.push(q); B.push(q); } }
        for (const [w, color] of [[A, dirt], [B, PAL.grassA]]) for (let i = 2; i < w.length; i++) m.tri(w[0], w[i - 1], w[i], color);
        return;
      }
    }
    m.tri(a, b, c, up < 0.62 ? PAL.cliff : t > 0.9 ? PAL.grassHigh : t > -0.2 ? PAL.grassA : PAL.grassB, 0.95 + r() * 0.1);
  };
  for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
    if (far(i, j) > 47) continue;
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); face(a, c, b); face(b, c, d);
  }

  const rockGeo = new THREE.CylinderGeometry(1, 1.16, 1, 9, 1);
  for (const p of L.pieces) {
    if (p.look === 'tree') continue;
    if (p.kind === 'disc') {
      const m = chunk(p.x, p.z), stump = p.look === 'stump';
      m.geo(rockGeo, stump ? PAL.log : PAL.rock, M(p.x, p.y - p.th / 2, p.z, p.r, p.th, p.r, 0, r() * 6));
      m.geo(new THREE.CircleGeometry(1, stump ? 18 : 9), stump ? PAL.logEnd : PAL.rockTop, M(p.x, p.y + 0.01, p.z, p.r * 0.94, p.r * 0.94, 1, -Math.PI / 2, 0, 0));
      if (stump) for (const [k, q] of [[0.7, PAL.log], [0.62, PAL.logEnd], [0.36, PAL.log], [0.28, PAL.logEnd]]) m.geo(new THREE.CircleGeometry(1, 18), q, M(p.x, p.y + 0.02 + (1 - k) * 0.03, p.z, p.r * k, p.r * k, 1, -Math.PI / 2));
      continue;
    }
    const stone = p.look === 'wall', log = p.look === 'log', wood = p.look === 'wood', step = wood ? 0.9 : p.bumpy ? 1 : 2, n = Math.max(1, Math.ceil(p.len / step));
    for (let i = 0; i < n; i++) {
      const u0 = p.len * i / n, u1 = p.len * (i + 1) / n, a = pointOn(p, u0, -p.hw), b = pointOn(p, u0, p.hw), c = pointOn(p, u1, p.hw), d = pointOn(p, u1, -p.hw), m = chunk(a[0], a[2]);
      const band = Math.floor(i * step / (wood ? 0.9 : 2)) % 2, top = stone ? '#f3e6c8' : log ? PAL.log : wood ? (band ? PAL.woodA : PAL.woodB) : band ? PAL.dirtA : PAL.dirtB, side = stone ? (band ? '#e8d3a4' : '#dcc18a') : log ? PAL.log : wood ? PAL.woodB : PAL.dirtSide;
      const low = q => [q[0], q[1] - (wood ? Math.max(0.2, q[1] - p.y + 0.4) : p.th), q[2]];
      if (log) {                                  // half-round trunk
        const ring = u => [-1, -0.6, 0, 0.6, 1, 0.7, 0, -0.7].map((w, k) => { const q = pointOn(p, u, w * p.hw); q[1] -= [0.45, 0.08, 0, 0.08, 0.45, 1.3, 1.6, 1.3][k]; return q; }), A = ring(u0), B = ring(u1);
        for (let k = 0; k < 8; k++) { const l = (k + 1) % 8; m.quad(A[k], A[l], B[l], B[k], PAL.log, band ? 1.05 : 0.95); }
        for (const [e, f] of [[i === 0, A], [i === n - 1, B]]) if (e) for (let k = 1; k < 7; k++) { m.tri(f[0], f[k], f[k + 1], PAL.logEnd); m.tri(f[0], f[k + 1], f[k], PAL.logEnd); }
        continue;
      }
      m.quad(a, b, c, d, top); m.quad(b, low(b), low(c), c, side, 0.9); m.quad(d, low(d), low(a), a, side, 0.9);
      if (i === 0) m.quad(a, low(a), low(b), b, side, 0.75); if (i === n - 1) m.quad(c, low(c), low(d), d, side, 0.75);
    }
  }

  const cone = new THREE.ConeGeometry(1, 1, 7), trunk = new THREE.CylinderGeometry(0.75, 1, 1, 6), ball = new THREE.IcosahedronGeometry(1, 0);
  for (const t of L.trees) {
    const m = chunk(t.x, t.z), s = t.s, pick = PAL[t.kind][Math.floor(r() * 3)];
    m.geo(trunk, PAL.trunk, M(t.x, t.y + 0.7 * s, t.z, 0.28 * s, 2.4 * s, 0.28 * s));
    if (t.kind === 'pine') for (let k = 0; k < 3; k++) m.geo(cone, pick, M(t.x, t.y + (2.5 + k * 1.35) * s, t.z, (1.75 - k * 0.45) * s, 2.3 * s, (1.75 - k * 0.45) * s, 0, t.turn + k), 0.88 + k * 0.12);
    else { m.geo(ball, pick, M(t.x, t.y + 3.4 * s, t.z, 1.9 * s, 1.7 * s, 1.9 * s, 0, t.turn)); m.geo(ball, pick, M(t.x + 0.9 * s, t.y + 4.4 * s, t.z + 0.3, 1.2 * s, 1.1 * s, 1.2 * s, 0, t.turn), 1.1); }
  }
  // Small stuff on the grass: tufts, pebbles, flowers.
  const tuft = new THREE.ConeGeometry(0.09, 0.5, 3), peb = new THREE.DodecahedronGeometry(1, 0);
  for (let n = 0; n < 2600; n++) {
    const i = Math.floor(r() * g.nx), j = Math.floor(r() * g.nz), e = far(i, j); if (e < 0.8 || e > 16) continue;
    const q = at(i, j); if (L.rivers.some(w => q[1] < w.y + 0.4 && Math.hypot(q[0] - w.x, q[2] - w.z) < w.span + 4)) continue;
    const m = chunk(q[0], q[2]), k = r();
    if (k < 0.7) for (let b = 0; b < 3; b++) m.geo(tuft, PAL.grassHigh, M(q[0] + r() * 0.5, q[1] + 0.2, q[2] + r() * 0.5, 1, 0.7 + r() * 0.7, 1, r() * 0.5 - 0.25, r() * 3, r() * 0.5 - 0.25));
    else if (k < 0.85) m.geo(peb, PAL.rock, M(q[0], q[1] + 0.05, q[2], 0.18 + r() * 0.25, 0.14 + r() * 0.15, 0.2 + r() * 0.2, 0, r() * 3));
    else { m.geo(tuft, PAL.grassB, M(q[0], q[1] + 0.2, q[2])); m.geo(peb, ['#ffffff', '#ffd23d', '#ff7f9e'][Math.floor(r() * 3)], M(q[0], q[1] + 0.48, q[2], 0.13, 0.1, 0.13)); }
  }
  // Mushrooms to bounce on.
  const dome = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), pads = [];
  for (const p of L.pads) {
    const m = new Mesher(); m.geo(new THREE.CylinderGeometry(0.6, 0.75, 0.5, 9), PAL.stem, M(0, 0.05, 0)); m.geo(dome, PAL.cap, M(0, 0.15, 0, 1.6, 0.55, 1.6));
    for (let k = 0; k < 6; k++) m.geo(peb, PAL.capDot, M(Math.cos(k * 1.05) * 0.95, 0.52, Math.sin(k * 1.05) * 0.95, 0.24, 0.1, 0.24)); m.geo(peb, PAL.capDot, M(0, 0.68, 0, 0.32, 0.1, 0.32));
    const o = new THREE.Mesh(m.build(), mat); o.position.set(p.x, p.y, p.z); scene.add(o); pads.push(o);
  }
  // Checkpoint flags and the finish arch.
  const flags = L.checks.map((q, i) => {
    const c = Math.cos(q.h), s = Math.sin(q.h), m = new Mesher(), w = 4.6;
    m.geo(trunk, '#ffffff', M(0, 1.6, 0, 0.07, 3.6, 0.07)); m.tri([0, 3.3, 0], [-1.5, 2.85, 0], [0, 2.4, 0], PAL.flag); m.tri([0, 3.3, 0], [0, 2.4, 0], [-1.5, 2.85, 0], PAL.flag);
    const o = new THREE.Mesh(m.build(), mat); o.position.set(q.x - s * w, q.y - 0.2, q.z + c * w); o.rotation.y = -q.h + Math.PI / 2; if (i) scene.add(o); return o;
  });
  { const f = L.finish, c = Math.cos(f.h), s = Math.sin(f.h), m = new Mesher(), box = new THREE.BoxGeometry(1, 1, 1);
    for (const w of [-6.4, 6.4]) m.geo(box, PAL.flag, M(0, 3, w, 0.6, 7, 0.6));
    for (let i = 0; i < 13; i++) for (let j = 0; j < 2; j++) m.geo(box, (i + j) % 2 ? '#ffffff' : '#26343a', M(0, 5.6 + j, -6 + i, 0.4, 1, 1));
    const o = new THREE.Mesh(m.build(), mat); o.position.set(f.x, f.y, f.z); o.rotation.y = -f.h; scene.add(o); }

  L.extra?.(chunk, M, PAL, peb);
  let tris = 0; for (const m of chunks.values()) { const o = new THREE.Mesh(m.build(), mat); o.matrixAutoUpdate = false; tris += m.p.length / 9; scene.add(o); }

  // Water: one flat sheet per river, with a pale rim.
  const wm = new THREE.MeshLambertMaterial({ color: PAL.water, emissive: '#0b4b66', emissiveIntensity: 0.5 }), waters = [];
  for (const w of L.rivers) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w.half * 2 + 6, w.span * 2), wm); o.rotation.set(-Math.PI / 2, 0, -w.h); o.position.set(w.x, w.y, w.z); scene.add(o); waters.push(o); }

  // Sky dome and far hills.
  { const geo = new THREE.SphereGeometry(400, 32, 26), p = geo.attributes.position, c = new Float32Array(p.count * 3), a = C(PAL.skyTop), b = C(PAL.skyLow), q = new THREE.Color();
    for (let i = 0; i < p.count; i++) { q.copy(b).lerp(a, Math.max(0, Math.min(1, p.getY(i) / 210))); c.set([q.r, q.g, q.b], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); sky.renderOrder = -2;
    const hm = new Mesher(), n = 48; for (const [rad, base, amp, color] of [[330, 26, 30, '#a9d3d6'], [290, 8, 24, '#8cc2b8']]) for (let i = 0; i < n; i++) {
      const pt = k => { const t = (k % n) / n * Math.PI * 2, y = base + amp * (0.5 + 0.5 * Math.sin(t * 5 + rad) * Math.sin(t * 11 + 1)); return [Math.cos(t) * rad, y, Math.sin(t) * rad]; }, A = pt(i), B = pt(i + 1); hm.quad([A[0], -90, A[2]], A, B, [B[0], -90, B[2]], color); }
    const cl = new THREE.IcosahedronGeometry(1, 1); for (let i = 0; i < 14; i++) { const t = i / 14 * 6.28 + r(), y = 95 + r() * 70; for (let k = 0; k < 4; k++) hm.geo(cl, '#ffffff', M(Math.cos(t) * 270 + (k - 1.5) * 14 * -Math.sin(t), y + r() * 6, Math.sin(t) * 270 + (k - 1.5) * 14 * Math.cos(t), 13 + r() * 8, 6 + r() * 4, 13)); }
    const hills = new THREE.Mesh(hm.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); hills.renderOrder = -1; sky.add(hills); sky.frustumCulled = hills.frustumCulled = false; scene.add(sky); var back = sky; }

  scene.fog = new THREE.Fog(PAL.fog, 55, 210);
  scene.add(new THREE.HemisphereLight('#dff3ff', '#7c9a5a', 1.7)); const sun = new THREE.DirectionalLight(PAL.sun, 2.3); sun.position.set(-0.6, 1, -0.45); scene.add(sun);
  return { mat, pads, flags, back, waters, tris };
}

// The rider. Faces +x. Body leans around the wheel hub.
export function buildRider(mat, scene) {
  const S = '#ffcf9e', SHIRT = '#ff5a3c', PANTS = '#2b4c7e', HELM = '#ffd23d', DARK = '#26343a';
  const mesh = m => new THREE.Mesh(m.build(), mat), root = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(), uni = new THREE.Group(), wheel = new THREE.Group();
  const sph = new THREE.IcosahedronGeometry(1, 2), cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
  let m = new Mesher(); m.geo(new THREE.TorusGeometry(0.36, 0.075, 8, 22), DARK); m.geo(new THREE.TorusGeometry(0.29, 0.025, 5, 20), '#e9eef0');
  for (let i = 0; i < 5; i++) m.geo(cyl, '#e9eef0', M(0, 0, 0, 0.014, 0.6, 0.014, 0, 0, i * Math.PI / 5)); m.geo(cyl, '#e9eef0', M(0, 0, 0, 0.06, 0.2, 0.06, Math.PI / 2));
  wheel.add(mesh(m));
  const crank = new THREE.Group(); m = new Mesher(); for (const s of [1, -1]) { m.geo(cyl, '#c9d2d6', M(0, 0.085 * s, 0.13 * s, 0.022, 0.17, 0.022)); m.geo(new THREE.BoxGeometry(0.16, 0.04, 0.13), DARK, M(0, 0.17 * s, 0.2 * s)); } crank.add(mesh(m)); uni.add(wheel, crank);
  m = new Mesher(); for (const s of [1, -1]) m.geo(cyl, SHIRT, M(0, 0.26, 0.1 * s, 0.028, 0.56, 0.028)); m.geo(cyl, SHIRT, M(0, 0.62, 0, 0.04, 0.24, 0.04)); m.geo(sph, DARK, M(-0.02, 0.76, 0, 0.24, 0.07, 0.12)); uni.add(mesh(m));
  m = new Mesher(); m.geo(sph, PANTS, M(0, 0.9, 0, 0.23, 0.2, 0.24)); m.geo(sph, SHIRT, M(0.03, 1.2, 0, 0.24, 0.34, 0.27)); m.geo(cyl, '#ffffff', M(0.03, 1.18, 0, 0.243, 0.09, 0.272));
  m.geo(sph, S, M(0.05, 1.68, 0, 0.23, 0.24, 0.23)); m.geo(new THREE.SphereGeometry(1, 14, 7, 0, 6.3, 0, 1.75), HELM, M(0.02, 1.73, 0, 0.28, 0.27, 0.27, 0, 0, 0.12)); m.geo(cyl, SHIRT, M(0.02, 1.86, 0, 0.27, 0.035, 0.06, 0, 0, 0.12));
  for (const s of [1, -1]) m.geo(sph, DARK, M(0.25, 1.68, 0.09 * s, 0.03, 0.045, 0.03)); body.add(mesh(m));
  const arm = s => { const g = new THREE.Group(), q = new Mesher(); q.geo(cyl, SHIRT, M(0, 0, 0.2 * s, 0.07, 0.4, 0.07, Math.PI / 2)); q.geo(cyl, S, M(0, 0, 0.46 * s, 0.05, 0.24, 0.05, Math.PI / 2)); q.geo(sph, S, M(0, 0, 0.6 * s, 0.085)); g.add(mesh(q)); g.position.set(0.02, 1.4, 0.2 * s); body.add(g); return g; };
  const arms = [arm(1), arm(-1)];
  const limb = (r, c) => { const o = mesh(new Mesher().geo(cyl, c, M(0, 0, 0, r, 1, r))); uni.add(o); return o; };
  const legs = [1, -1].map(s => ({ s, a: limb(0.085, PANTS), b: limb(0.065, PANTS), f: uni.add(mesh(new Mesher().geo(sph, '#ffffff', M(0.05, 0.03, 0, 0.15, 0.07, 0.08)))) && uni.children[uni.children.length - 1] }));
  tilt.add(uni, body); root.add(tilt); scene.add(root);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), K = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3();
  const span = (o, a, b) => { V.subVectors(b, a); const l = V.length(); o.position.addVectors(a, b).multiplyScalar(0.5); o.scale.y = l; o.quaternion.setFromUnitVectors(up, V.divideScalar(l || 1)); };
  return { root, tilt, body, uni, wheel, crank, arms, legs,
    pose(roll, danger, air, t, tuck) {
      wheel.rotation.z = -roll; const c = roll * 0.55; crank.rotation.z = -c;
      for (const l of legs) { const h = 0.17 * l.s; A.set(0, 0.86, 0.13 * l.s); B.set(Math.sin(c) * h, Math.cos(c) * h + 0.03, 0.2 * l.s); K.addVectors(A, B).multiplyScalar(0.5); K.x += 0.22; span(l.a, A, K); span(l.b, K, B); l.f.position.copy(B); }
      const flap = Math.sin(t * (9 + danger * 16)) * (0.1 + danger * 0.95), lift = tuck ? -0.9 : air ? 0.55 : 0.12;
      arms[0].rotation.x = -(lift + flap); arms[1].rotation.x = lift - flap; arms[0].rotation.y = tuck ? -0.9 : Math.cos(t * 7) * danger * 0.5; arms[1].rotation.y = tuck ? 0.9 : Math.cos(t * 8) * danger * 0.5;
    } };
}
