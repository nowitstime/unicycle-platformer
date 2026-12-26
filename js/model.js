// Turns simple shapes into meshes with colours in the corners, and builds the rider. No textures anywhere.
import * as THREE from 'three';
const col = {}, C = h => col[h] || (col[h] = new THREE.Color(h)); export const rgb = h => C(h).toArray();

// tri, quad and geo give each triangle one colour and a hard edge. tri3 and soft blend colours and round the shading.
export class Mesher {
  constructor() { this.p = []; this.c = []; this.n = []; }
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
    g.setAttribute('position', part(0)); g.setAttribute('normal', part(3)); g.setAttribute('color', part(6));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(index) : index, 1)); g.computeBoundingSphere(); return g;
  }
}
export const M = (x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// The rider. Faces +x. The body leans around the wheel hub.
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
