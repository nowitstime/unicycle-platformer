// Turns the course into meshes. Plain colours only: one shared material, vertex colours, few draw calls.
// Shadows, colour blends and soft shading are all worked out once here while loading and stored in the vertices,
// so they cost nothing while riding.
import * as THREE from 'three';
import { landAt, pointOn, rng } from './level.js';

export const PAL = {
  skyTop: '#3a93dc', skyMid: '#93cdef', skyLow: '#e3f2ea', skySun: '#eaf6f8', fog: '#c9e5e2', sun: '#ffedc4', grassA: '#63b548', grassB: '#3f9345', grassHigh: '#97c955',
  cliff: '#94765a', cliffLight: '#b0926c', cliffDark: '#735c49',
  dirtA: '#dcb072', dirtB: '#cc9a5b', dirtSide: '#94673c', woodA: '#d98d4a', woodB: '#c67a3b', log: '#8d5a34', logEnd: '#e3bd84', rock: '#9aa3a8', rockTop: '#bcc6c7',
  pine: ['#1f7a4d', '#2f8c50', '#17694a'], round: ['#3f9f47', '#5bb243', '#83bd3c'], trunk: '#7a4f30', water: '#37b2d6', deep: '#2092c4', shallow: '#74d6dc', foam: '#e2f8f6', cap: '#e8402f', capDot: '#fff6e6', stem: '#f3e3c4',
  coin: '#ffc928', star: '#ffe14a', flag: '#ff5a3c', flagOn: '#ffe14a',
  hillFar: '#a3cdd9', hillNear: '#82b9a8', lightSky: '#d6eeff', lightGround: '#86a05c',
};
const FOREST = { ...PAL };                                           // a level can swap any of these with L.colours
const col = {}; const C = h => col[h] || (col[h] = new THREE.Color(h));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], rgb = h => C(h).toArray(), times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const ramp = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const SUN = [-0.6, 1, -0.45];                                        // direction to the sun. Baked shadows fall the other way

// Collects triangles. tri, quad and geo give each triangle one colour and a hard-edged look.
// tri3 and soft take a colour and a direction per corner, for blended colours and rounded shapes.
export class Mesher {
  constructor() { this.p = []; this.c = []; this.n = []; this.crowns = []; }
  // Marks everything added by fn as one tree crown that can shrink to (x,y,z), so it never hides the rider. s is the tree's size.
  crown(x, y, z, s, fn) { const from = this.p.length / 3; fn(); this.crowns.push([from, this.p.length / 3, x, y, z, 1 + s]); }
  tri(a, b, c, color, k = 1) { const q = C(color), w = [q.r * k, q.g * k, q.b * k]; this.tri3(a, b, c, w, w, w); }
  quad(a, b, c, d, color, k) { this.tri(a, b, c, color, k); this.tri(a, c, d, color, k); }
  tri3(a, b, c, ca, cb, cc, na, nb, nc) {
    if (!na) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; na = nb = nc = [x / l, y / l, z / l]; }
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); this.c.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]); this.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
  }
  geo(g, color, m, k = 1) {                       // add a THREE geometry
    g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, v = new THREE.Vector3(), t = [];
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); t.push([v.x, v.y, v.z]); if (t.length === 3) { this.tri(t[0], t[1], t[2], color, k); t.length = 0; } }
    return this;
  }
  // Add a THREE geometry with its own rounded shading. color: '#hex' or a function of the untransformed point giving [r, g, b].
  soft(g, color, m) {
    const p = g.attributes.position, q = g.attributes.normal, v = new THREE.Vector3(), nm = new THREE.Matrix3(), at = [], cs = [], ns = [], flat = typeof color === 'string' && rgb(color); if (m) nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); cs.push(flat || color(v.x, v.y, v.z)); if (m) v.applyMatrix4(m); at.push([v.x, v.y, v.z]); v.fromBufferAttribute(q, i); if (m) v.applyMatrix3(nm).normalize(); ns.push([v.x, v.y, v.z]); }
    const id = g.index ? g.index.array : at.map((_, i) => i);
    for (let i = 0; i < id.length; i += 3) this.tri3(at[id[i]], at[id[i + 1]], at[id[i + 2]], cs[id[i]], cs[id[i + 1]], cs[id[i + 2]], ns[id[i]], ns[id[i + 1]], ns[id[i + 2]]);
    return this;
  }
  // Corners that match exactly are stored once, so the graphics chip works each one out once.
  build() {
    const N = this.p.length / 3, src = new Float32Array(N * 9), bits = new Uint32Array(src.buffer), size = 1 << Math.ceil(Math.log2(N * 2 + 2)), slot = new Int32Array(size).fill(-1), index = new Uint32Array(N); let n = 0;
    for (let i = 0; i < N; i++) {
      const w = n * 9; for (let k = 0; k < 3; k++) { src[w + k] = this.p[i * 3 + k]; src[w + 3 + k] = this.n[i * 3 + k]; src[w + 6 + k] = this.c[i * 3 + k]; }
      let h = 0; for (let k = 0; k < 9; k++) h = Math.imul(h ^ bits[w + k], 0x9E3779B1) ^ h >>> 15; h = (h ^ h >>> 13) & size - 1;
      for (;; h = h + 1 & size - 1) { const o = slot[h]; if (o < 0) { slot[h] = n; index[i] = n++; break; } let k = 0; while (k < 9 && bits[o * 9 + k] === bits[w + k]) k++; if (k === 9) { index[i] = o; break; } }
    }
    const g = new THREE.BufferGeometry(), part = o => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) a[i * 3 + k] = src[i * 9 + o + k]; return new THREE.BufferAttribute(a, 3); };
    g.setAttribute('position', part(0)); g.setAttribute('normal', part(3)); g.setAttribute('color', part(6)); if (this.crowns.length) { const h = new Float32Array(n * 4); for (const [a, b, ...hub] of this.crowns) for (let i = a; i < b; i++) h.set(hub, index[i] * 4); g.setAttribute('hub', new THREE.BufferAttribute(h, 4)); }
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(index) : index, 1)); g.computeBoundingSphere(); return g;
  }
}
export const M = (x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// Tree crowns that would cover the rider, or the ground just ahead, shrink to a tuft on their trunk. The trunk is the part you can hit, so it stays.
// This moves corners only, so no see-through drawing is needed and fewer pixels get painted. hub: where the crown shrinks to, and 1 + tree size (meshes without crowns read 1).
const rider = { value: new THREE.Vector3(0, -999, 0) };
const clearView = mat => { mat.onBeforeCompile = s => { s.uniforms.rider = rider; s.vertexShader = 'uniform vec3 rider; attribute vec4 hub;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  if (hub.w > 1.01) {
    vec2 way = rider.xz - cameraPosition.xz, off = hub.xz - cameraPosition.xz; float len = max(length(way), 0.1), wide = 1.9 * (hub.w - 1.0); way /= len;
    float ahead = dot(off, way), side = abs(off.x * way.y - off.y * way.x), room = wide + 0.4 + 0.42 * clamp(ahead, 3.5, len) * (1.0 - smoothstep(len, len + 6.0, ahead));
    float keep = max(smoothstep(room, room + 1.6, side), smoothstep(len + 5.0, len + 11.0, ahead));
    transformed = mix(hub.xyz, transformed, mix(0.2, 1.0, keep));
  }`); }; return mat; };

export function buildWorld(L, scene) {
  Object.assign(PAL, FOREST, L.colours);
  const mat = clearView(new THREE.MeshLambertMaterial({ vertexColors: true })), r = rng(3);
  // Everything goes into square chunks, so what is off screen costs nothing.
  const chunks = new Map(), SZ = 48;
  const chunk = (x, z) => { const k = Math.floor(x / SZ) + ',' + Math.floor(z / SZ); if (!chunks.has(k)) chunks.set(k, new Mesher()); return chunks.get(k); };

  const g = L.land, row = g.nx + 1, at = (i, j) => [g.x0 + i * g.cell, g.H[j * row + i], g.z0 + j * g.cell], far = (i, j) => g.D[j * row + i];
  // How much sun reaches each point of the ground: 1 is open, lower is in the shadow of a tree or a boulder.
  const lit = new Float32Array(g.H.length).fill(1);
  const cast = (x, z, len, rad, edge, dark) => {                    // a soft shape from (x,z), stretched len metres away from the sun
    const ex = -SUN[0] * len, ez = -SUN[2] * len, R = rad + edge, l2 = ex * ex + ez * ez || 1;
    for (let j = Math.max(0, Math.floor((Math.min(z, z + ez) - R - g.z0) / g.cell)); j <= Math.min(g.nz, Math.ceil((Math.max(z, z + ez) + R - g.z0) / g.cell)); j++) for (let i = Math.max(0, Math.floor((Math.min(x, x + ex) - R - g.x0) / g.cell)); i <= Math.min(g.nx, Math.ceil((Math.max(x, x + ex) + R - g.x0) / g.cell)); i++) {
      const dx = g.x0 + i * g.cell - x, dz = g.z0 + j * g.cell - z, t = Math.max(0, Math.min(1, (dx * ex + dz * ez) / l2)), k = j * row + i; lit[k] = Math.min(lit[k], 1 - dark * (1 - ramp(rad - edge, R, Math.hypot(dx - ex * t, dz - ez * t))));
    }
  };
  for (const t of L.trees) { const c = 3.2 * t.s; cast(t.x - SUN[0] * c, t.z - SUN[2] * c, 0.9 * t.s, 1.35 * t.s, 1.3, 0.42); cast(t.x, t.z, c, 0.2, 1.1, 0.3); }
  for (const p of L.pieces) if (p.kind === 'disc' && p.look !== 'tree') { const h = p.y - landAt(g, p.x, p.z); if (h > 0) cast(p.x, p.z, Math.min(h, 9), p.r, 1, 0.45); }
  const litAt = (x, z) => { const u = (x - g.x0) / g.cell, v = (z - g.z0) / g.cell, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return 1; const a = u - i, b = v - j, k = j * row + i; return (lit[k] * (1 - a) + lit[k + 1] * a) * (1 - b) + (lit[k + row] * (1 - a) + lit[k + row + 1] * a) * b; };
  const shade = (c, l) => [c[0] * l, c[1] * (l + (1 - l) * 0.12), c[2] * (l + (1 - l) * 0.3)];      // shadows lean blue, like the sky that lights them
  const drift = (x, z) => Math.sin(x * 0.09 + Math.sin(z * 0.05)) + Math.sin(z * 0.11 + 2) + 0.35 * Math.sin(x * 0.43 + z * 0.31) + 0.3 * Math.sin(z * 0.57 - x * 0.23);
  const [gA, gB, gH, cM, cL, cD, dA, dB] = [PAL.grassA, PAL.grassB, PAL.grassHigh, PAL.cliff, PAL.cliffLight, PAL.cliffDark, PAL.dirtA, PAL.dirtB].map(rgb);
  const speck = new Float32Array(g.H.length).map(() => 0.9 + r() * 0.2);
  const cliffAt = (x, y, z) => { const b = Math.sin(y * 0.95 + Math.sin(x * 0.12) + Math.sin(z * 0.14)); return b > 0 ? mix(cM, cL, b * 0.6) : mix(cM, cD, -b * 0.55); };       // layers of rock
  // Colour and direction of every corner of the ground.
  const near = new Array(g.H.length), corner = (i, j) => {
    const k = j * row + i; if (near[k]) return near[k];
    const p = at(i, j), h = (a, b) => g.H[Math.max(0, Math.min(g.nz, b)) * row + Math.max(0, Math.min(g.nx, a))], nx = h(i - 1, j) - h(i + 1, j), nz = h(i, j - 1) - h(i, j + 1), l = Math.hypot(nx, 2 * g.cell, nz), n = [nx / l, 2 * g.cell / l, nz / l];
    const t = drift(p[0], p[2]), hollow = Math.max(-0.1, Math.min(0.1, ((h(i - 1, j) + h(i + 1, j) + h(i, j - 1) + h(i, j + 1)) / 4 - p[1]) * 0.5)), q = speck[k] * (1 - hollow), e = g.P ? g.P[k] : 1;
    const grass = mix(mix(gB, gA, ramp(-1.3, 0.5, t)), gH, ramp(0.7, 1.9, t) * 0.85), mid = ramp(0.86, 0.72, n[1]) * 0.3;
    const c = shade(times(mix(grass, gB, mid), q), lit[k]), rock = shade(times(cliffAt(...p), q), lit[k]), dirt = shade(times(mix(mix(dB, dA, ramp(-1, 1, t)), dB, ramp(-1.6, 0, e) * 0.6), q), lit[k]);
    return near[k] = { p, n, c, rock, dirt, e };
  };
  const patch = v => { const q = r(); return q < 0.2 ? 1 - v : q > 0.8 ? 1 + v : 1; };          // odd triangles a touch lighter or darker, so you can see the ground rush by
  const face = (a, b, c) => {
    const [A, B, D] = [a.p, b.p, c.p], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, up = Math.abs(ny) / Math.hypot(nx, ny, nz), m = chunk(A[0], A[2]), V = [a, b, c];
    // Painted path: cut the triangle where the path's edge crosses it, so the edge is clean.
    if (g.P && up > 0.62 && Math.min(a.e, b.e, c.e) < 0) {
      if (Math.max(a.e, b.e, c.e) <= 0) { const q = patch(0.05); return m.tri3(A, B, D, times(a.dirt, q), times(b.dirt, q), times(c.dirt, q), a.n, b.n, c.n); }
      const inn = [], out = [], cutAt = (s, t) => { const q = s.e / (s.e - t.e); return { p: mix(s.p, t.p, q), n: mix(s.n, t.n, q), c: mix(s.c, t.c, q), dirt: mix(s.dirt, t.dirt, q) }; };
      for (let i = 0; i < 3; i++) { const s = V[i], t = V[(i + 1) % 3]; (s.e < 0 ? inn : out).push(s); if (s.e < 0 !== t.e < 0) { const q = cutAt(s, t); inn.push(q); out.push(q); } }
      for (let i = 2; i < inn.length; i++) m.tri3(inn[0].p, inn[i - 1].p, inn[i].p, inn[0].dirt, inn[i - 1].dirt, inn[i].dirt, inn[0].n, inn[i - 1].n, inn[i].n);
      for (let i = 2; i < out.length; i++) m.tri3(out[0].p, out[i - 1].p, out[i].p, out[0].c, out[i - 1].c, out[i].c, out[0].n, out[i - 1].n, out[i].n);
      return;
    }
    if (up < 0.66) m.tri3(A, B, D, a.rock, b.rock, c.rock); else { const q = patch(0.09); m.tri3(A, B, D, times(a.c, q), times(b.c, q), times(c.c, q), a.n, b.n, c.n); }       // rock keeps its hard facets, grass rolls
  };
  for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
    if (far(i, j) > 47) continue;
    const a = corner(i, j), b = corner(i + 1, j), c = corner(i, j + 1), d = corner(i + 1, j + 1); face(a, c, b); face(b, c, d);
  }

  const rockGeo = new THREE.CylinderGeometry(1, 1.16, 1, 9, 1, true).toNonIndexed(), lid = new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2); rockGeo.computeVertexNormals();
  for (const p of L.pieces) {
    if (p.look === 'tree') continue;
    if (p.kind === 'disc') {
      const m = chunk(p.x, p.z), stump = p.look === 'stump';
      const spin = r() * 6, base = rgb(stump ? PAL.log : PAL.rock), k = 0.94 + r() * 0.1, show = Math.max(0.5, p.y - landAt(g, p.x, p.z));
      m.soft(rockGeo, (x, y) => y > 0 ? times(base, k * 1.12) : times(base, k * Math.max(0.3, 1.12 - 0.5 * p.th / show)), M(p.x, p.y - p.th / 2, p.z, p.r, p.th, p.r, 0, spin));        // darker toward the ground
      const face = rgb(stump ? PAL.logEnd : PAL.rockTop); m.soft(lid, (x, y, z) => times(face, x * x + z * z > 0.5 ? 0.92 : 1.08), M(p.x, p.y, p.z, p.r, 1, p.r, 0, spin));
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
      if (wood) m.quad(a, b, c, d, top, 0.93 + r() * 0.14);
      else { const cut = Math.max(1, Math.round(p.hw * 2 / 2.3)), tone = rgb(top), dot = (u, k) => { const q = pointOn(p, u, (k / cut * 2 - 1) * p.hw), e = k % cut ? 1 : 0.94; return [q, shade(times(tone, e), stone ? 1 : litAt(q[0], q[2]))]; };
        for (let k = 0; k < cut; k++) { const A = dot(u0, k), B = dot(u0, k + 1), G = dot(u1, k + 1), D = dot(u1, k); m.tri3(A[0], B[0], G[0], A[1], B[1], G[1]); m.tri3(A[0], G[0], D[0], A[1], G[1], D[1]); } }
      m.quad(b, low(b), low(c), c, side, 0.9); m.quad(d, low(d), low(a), a, side, 0.9);
      if (i === 0) m.quad(a, low(a), low(b), b, side, 0.75); if (i === n - 1) m.quad(c, low(c), low(d), d, side, 0.75);
    }
  }

  // Trees: rounded shading, dark in the middle and underneath, sunlit at the tips.
  const cone = new THREE.ConeGeometry(1, 1, 7), stalk = new THREE.CylinderGeometry(0.75, 1, 1, 6, 1, true), trunk = new THREE.CylinderGeometry(0.75, 1, 1, 6), ball = new THREE.SphereGeometry(1, 7, 4), bark = rgb(PAL.trunk);
  for (const t of L.trees) {
    const m = chunk(t.x, t.z), s = t.s, pick = times(rgb(PAL[t.kind][Math.floor(r() * 3)]), 0.92 + r() * 0.16), warm = mix(pick, gH, 0.45);
    m.soft(stalk, (x, y) => times(bark, y > 0 ? 0.6 : 1), M(t.x, t.y + 0.7 * s, t.z, 0.28 * s, 2.4 * s, 0.28 * s));
    m.crown(t.x, t.y + 1.96 * s, t.z, s, () => {
    if (t.kind === 'pine') for (let k = 0; k < 3; k++) m.soft(cone, (x, y) => y > 0 ? times(pick, k === 2 ? 1.25 : 0.7) : x * x < 1e-6 ? times(pick, 0.45) : mix(pick, warm, 0.25 + k * 0.2), M(t.x, t.y + (2.5 + k * 1.35) * s, t.z, (1.75 - k * 0.45) * s, 2.3 * s, (1.75 - k * 0.45) * s, 0, t.turn + k));
    else { const leaf = lift => (x, y) => y < 0 ? times(pick, 0.62 + 0.38 * (y + 1) + lift) : mix(times(pick, 1 + lift), warm, y * 0.8); m.soft(ball, leaf(0), M(t.x, t.y + 3.4 * s, t.z, 1.9 * s, 1.7 * s, 1.9 * s, 0, t.turn)); m.soft(ball, leaf(0.06), M(t.x + 0.9 * s, t.y + 4.4 * s, t.z + 0.3, 1.2 * s, 1.1 * s, 1.2 * s, 0, t.turn)); }
    });
  }
  // Grass blades and flowers. No loose pebbles: anything that looks like a rock is one you can hit.
  const peb = new THREE.DodecahedronGeometry(1, 0), bud = new THREE.OctahedronGeometry(1, 0), UP = [0, 1, 0];
  const blade = (m, x, y, z, w, h, a, lean, low, tip) => { const c = Math.cos(a) * w, s = Math.sin(a) * w, A = [x - c, y - 0.06, z - s], B = [x + c, y - 0.06, z + s], T = [x - Math.sin(a) * lean, y + h, z + Math.cos(a) * lean]; m.tri3(A, B, T, low, low, tip, UP, UP, UP); m.tri3(B, A, T, low, low, tip, UP, UP, UP); };
  for (let n = 0; n < 4800; n++) {
    const x = g.x0 + r() * g.nx * g.cell, z = g.z0 + r() * g.nz * g.cell, i = Math.round((x - g.x0) / g.cell), j = Math.round((z - g.z0) / g.cell), e = far(i, j); if (e < 0.8 || e > 16) continue;
    const y = landAt(g, x, z), v = corner(i, j); if (v.n[1] < 0.8 || L.rivers.some(w => y < w.y + 0.4 && Math.hypot(x - w.x, z - w.z) < w.span + 4)) continue;
    const m = chunk(x, z), tip = mix(v.c, shade(gH, lit[j * row + i]), 0.75), flower = r() < 0.2, tint = ['#ffffff', '#ffd23d', '#ff7f9e', '#b79cff'][Math.floor(r() * 4)];
    for (let b = flower ? 3 : 5; b--;) { const px = x + r() * 0.7 - 0.35, pz = z + r() * 0.7 - 0.35, h = 0.28 + r() * 0.34, py = landAt(g, px, pz); blade(m, px, py, pz, 0.055, h, r() * 6.3, r() * 0.3, v.c, tip); if (flower) m.geo(bud, tint, M(px, py + h + 0.02, pz, 0.12, 0.08, 0.12, 0, r() * 3)); }
  }
  // Mushrooms to bounce on.
  const dome = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), pads = [];
  for (const p of L.pads) {
    const m = new Mesher(); m.geo(new THREE.CylinderGeometry(0.6, 0.75, 0.5, 9), PAL.stem, M(0, 0.05, 0)); m.soft(dome, (x, y) => times(rgb(PAL.cap), 0.75 + 0.3 * y), M(0, 0.15, 0, 1.6, 0.55, 1.6));
    for (let k = 0; k < 6; k++) m.geo(peb, PAL.capDot, M(Math.cos(k * 1.05) * 0.95, 0.56, Math.sin(k * 1.05) * 0.95, 0.24, 0.1, 0.24)); m.geo(peb, PAL.capDot, M(0, 0.68, 0, 0.32, 0.1, 0.32));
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

  // Water: pale where it meets the bank, deeper blue in the middle. Squares hidden under the ground are left out.
  const wm = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#0b4b66', emissiveIntensity: 0.35 }), tide = { value: 0 }, wet = new Mesher(), [wF, wS, wM, wD] = [PAL.foam, PAL.shallow, PAL.water, PAL.deep].map(rgb);
  wm.onBeforeCompile = s => { s.uniforms.tide = tide; s.vertexShader = 'uniform float tide;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= 1.0 + 0.07 * sin(tide * 1.7 + position.x * 0.8 + position.z * 0.5) + 0.06 * sin(tide * 1.1 - position.x * 0.45 + position.z * 1.1);'); };
  for (const w of L.rivers) { const a = w.half + 3, nu = Math.ceil(a / 1.3), nv = Math.ceil(w.span / 1.6), dots = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = (i / nu * 2 - 1) * a, v = (j / nv * 2 - 1) * w.span, x = w.x + w.cos * u - w.sin * v, z = w.z + w.sin * u + w.cos * v, d = w.y - landAt(g, x, z); dots.push({ d, p: [x, w.y, z], c: d < 0.5 ? mix(wF, wS, ramp(0, 0.5, d)) : d < 1.2 ? mix(wS, wM, ramp(0.5, 1.2, d)) : mix(wM, wD, ramp(1.2, 1.7, d)) }); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i, A = dots[k], B = dots[k + 1], G = dots[k + nu + 2], D = dots[k + nu + 1]; if (Math.max(A.d, B.d, G.d, D.d) < -0.8) continue; wet.tri3(A.p, G.p, B.p, A.c, G.c, B.c, UP, UP, UP); wet.tri3(A.p, D.p, G.p, A.c, D.c, G.c, UP, UP, UP); } }
  if (wet.p.length) scene.add(new THREE.Mesh(wet.build(), wm));

  // Sky dome, far hills and clouds.
  { const geo = new THREE.SphereGeometry(400, 24, 20), p = geo.attributes.position, c = new Float32Array(p.count * 3), [top, mid, low, glow] = [PAL.skyTop, PAL.skyMid, PAL.skyLow, PAL.skySun].map(rgb), sl = Math.hypot(...SUN);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 400, warm = Math.max(0, (p.getX(i) * SUN[0] + p.getY(i) * SUN[1] + p.getZ(i) * SUN[2]) / 400 / sl) ** 5; c.set(mix(y < 0.2 ? mix(low, mid, ramp(0, 0.2, y)) : mix(mid, top, ramp(0.2, 0.62, y)), glow, warm * 0.6), i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); sky.renderOrder = -2;
    const hm = new Mesher(), n = 48, haze = rgb(PAL.fog); for (const [rad, base, amp, color] of [[330, 26, 30, PAL.hillFar], [290, 8, 24, PAL.hillNear]]) for (let i = 0; i < n; i++) {
      const pt = k => { const t = (k % n) / n * Math.PI * 2, y = base + amp * (0.5 + 0.5 * Math.sin(t * 5 + rad) * Math.sin(t * 11 + 1)); return [Math.cos(t) * rad, y, Math.sin(t) * rad]; }, A = pt(i), B = pt(i + 1), a = [A[0], -30, A[2]], b = [B[0], -30, B[2]], q = rgb(color); hm.tri3(a, A, B, haze, q, q); hm.tri3(a, B, b, haze, q, haze); }
    const cl = new THREE.SphereGeometry(1, 8, 6), white = rgb('#ffffff'), under = rgb('#c3ddec'); for (let i = 0; i < cl.attributes.position.count; i++) cl.attributes.position.setY(i, Math.max(-0.35, cl.attributes.position.getY(i)));       // flat bottoms
    for (let i = 0; i < 14; i++) { const t = i / 14 * 6.28 + r(), y = 95 + r() * 70, big = 0.7 + r() * 0.6; [[-1.5, 9, 5], [-0.5, 14, 11], [0.6, 12, 8], [1.6, 8, 4]].forEach(([u, w, h]) => hm.soft(cl, (x, v) => mix(under, white, ramp(-0.35, 0.45, v)), M(Math.cos(t) * 270 - u * 14 * big * Math.sin(t), y + h * 0.35 * big, Math.sin(t) * 270 + u * 14 * big * Math.cos(t), w * big, h * big, w * big))); }
    const hills = new THREE.Mesh(hm.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); hills.renderOrder = -1; sky.add(hills); sky.frustumCulled = hills.frustumCulled = false; scene.add(sky); var back = sky; }

  scene.fog = new THREE.Fog(PAL.fog, 55, 210);
  scene.add(new THREE.HemisphereLight(PAL.lightSky, PAL.lightGround, 1.65)); const sun = new THREE.DirectionalLight(PAL.sun, 2.5); sun.position.set(...SUN); scene.add(sun);
  return { mat, pads, flags, back, tris, tick(t, x, y, z) { tide.value = t; if (x !== undefined) rider.value.set(x, y, z); } };
}

// The rider. Faces +x. Body leans around the wheel hub.
export function buildRider(mat, scene) {
  const S = '#ffcf9e', SHIRT = '#ff5a3c', PANTS = '#2b4c7e', HELM = '#ffd23d', DARK = '#26343a';
  const mesh = m => new THREE.Mesh(m.build(), mat), root = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(), uni = new THREE.Group(), wheel = new THREE.Group();
  const sph = new THREE.SphereGeometry(1, 14, 9), small = new THREE.SphereGeometry(1, 8, 5), cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
  let m = new Mesher(); m.soft(new THREE.TorusGeometry(0.36, 0.075, 8, 22), DARK); m.geo(new THREE.TorusGeometry(0.29, 0.025, 5, 20), '#e9eef0');
  for (let i = 0; i < 5; i++) m.geo(cyl, '#e9eef0', M(0, 0, 0, 0.014, 0.6, 0.014, 0, 0, i * Math.PI / 5)); m.geo(cyl, '#e9eef0', M(0, 0, 0, 0.06, 0.2, 0.06, Math.PI / 2));
  wheel.add(mesh(m));
  const crank = new THREE.Group(); m = new Mesher(); for (const s of [1, -1]) { m.geo(cyl, '#c9d2d6', M(0, 0.085 * s, 0.13 * s, 0.022, 0.17, 0.022)); m.geo(new THREE.BoxGeometry(0.16, 0.04, 0.13), DARK, M(0, 0.17 * s, 0.2 * s)); } crank.add(mesh(m)); uni.add(wheel, crank);
  m = new Mesher(); for (const s of [1, -1]) m.geo(cyl, SHIRT, M(0, 0.26, 0.1 * s, 0.028, 0.56, 0.028)); m.geo(cyl, SHIRT, M(0, 0.62, 0, 0.04, 0.24, 0.04)); m.soft(small, DARK, M(-0.02, 0.76, 0, 0.24, 0.07, 0.12)); uni.add(mesh(m));
  m = new Mesher(); m.soft(sph, PANTS, M(0, 0.9, 0, 0.23, 0.2, 0.24)); m.soft(sph, SHIRT, M(0.03, 1.2, 0, 0.24, 0.34, 0.27)); m.soft(new THREE.SphereGeometry(1.03, 14, 2, 0, 6.2832, 1.42, 0.32), '#ffffff', M(0.03, 1.2, 0, 0.24, 0.34, 0.27));
  m.soft(sph, S, M(0.05, 1.68, 0, 0.23, 0.24, 0.23)); m.soft(new THREE.SphereGeometry(1, 14, 7, 0, 6.2832, 0, 1.75), HELM, M(0.02, 1.73, 0, 0.28, 0.27, 0.27, 0, 0, 0.12));
  for (const s of [1, -1]) m.soft(small, DARK, M(0.25, 1.68, 0.09 * s, 0.03, 0.045, 0.03)); body.add(mesh(m));
  const arm = s => { const g = new THREE.Group(), q = new Mesher(); q.soft(cyl, SHIRT, M(0, 0, 0.2 * s, 0.07, 0.4, 0.07, Math.PI / 2)); q.soft(cyl, S, M(0, 0, 0.46 * s, 0.05, 0.24, 0.05, Math.PI / 2)); q.soft(small, S, M(0, 0, 0.6 * s, 0.085)); g.add(mesh(q)); g.position.set(0.02, 1.4, 0.2 * s); body.add(g); return g; };
  const arms = [arm(1), arm(-1)];
  const limb = (r, c) => { const o = mesh(new Mesher().soft(cyl, c, M(0, 0, 0, r, 1, r))); uni.add(o); return o; };
  const legs = [1, -1].map(s => ({ s, a: limb(0.085, PANTS), b: limb(0.065, PANTS), f: uni.add(mesh(new Mesher().soft(small, '#ffffff', M(0.05, 0.03, 0, 0.15, 0.07, 0.08)))) && uni.children[uni.children.length - 1] }));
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
