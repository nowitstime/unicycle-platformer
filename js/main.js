import * as THREE from 'three';
import { TUNE } from './tuning.js';
import { buildLevel, landAt, along, topAt, piecesNear } from './level.js';
import { Sim, R } from './sim.js';
import { buildOpenForest, OpenSim } from './openforest.js';
import { buildBigTree, BigTreeSim } from './bigtree.js';
import { buildCanyon, CanyonSim } from './canyon.js';
import { Input, SCHEMES } from './input.js';
import { Audio } from './audio.js';
import { handOver, startClock } from './clock.js';
import { buildWorld, buildRider, Mesher, M, PAL } from './world.js';

const $ = id => document.getElementById(id), touch = matchMedia('(pointer:coarse)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (r, dt) => 1 - Math.exp(-r * dt), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---- Settings: tuning defaults, changed by the panel and remembered on this phone.
const SLIDERS = [
  ['steerDeg', 'Steering: tilt needed', 10, 45, 1, 'deg'], ['fwdDeg', 'Forward: tilt needed', 8, 40, 1, 'deg'], ['dragPx', 'Forward: thumb travel', 30, 140, 5, 'px'],
  ['turnFast', 'Turning at speed', 0.6, 2.4, 0.05, ''], ['turnSlow', 'Turning when slow', 1.2, 4, 0.1, ''], ['wobble', 'Balance difficulty', 0, 3, 0.1, ''],
  ['steadySpeed', 'Speed where you steady up', 2, 12, 0.5, 'm/s'],
  ['topSpeed', 'Top speed on the flat', 10, 40, 0.5, 'm/s'], ['accel', 'Acceleration', 3, 20, 0.5, ''], ['brake', 'Braking', 4, 25, 0.5, ''], ['drag', 'Coasting: drag', 0, 0.6, 0.01, ''], ['fade', 'Won speed: how fast it fades', 0, 1, 0.03, ''], ['hopBoost', 'Timed hop: speed gained (0 = off)', 0, 5, 0.1, ''], ['hopFlat', 'Timed hop: stops paying on the flat at', 10, 38, 0.5, 'm/s'], ['slopePull', 'Hill pull', 5, 35, 1, ''],
  ['jump', 'Jump power', 6, 14, 0.25, ''], ['spin', 'Flip speed', 8, 22, 0.5, ''], ['flipLift', 'Front flip: height', 0, 10, 0.5, ''], ['flipDash', 'Front flip: extra reach', 0, 10, 0.5, ''], ['backLift', 'Backflip: height', 0, 12, 0.5, ''], ['backCost', 'Backflip: speed used up', 0, 0.9, 0.05, ''],
  ['wallJump', 'Wall bounce: height (0 = off)', 0, 14, 0.5, ''], ['wallKeep', 'Wall bounce: speed kept', 0.4, 1.3, 0.05, ''],
  ['airPush', 'Air control: forward', 0, 20, 0.5, ''], ['airBrake', 'Air control: back', 0, 20, 0.5, ''], ['airDive', 'Tilt forward in the air: drop faster', 0, 1, 0.05, ''], ['airTurn', 'Air control: turning', 0, 2, 0.05, ''],
  ['camBack', 'Camera distance', 3.5, 12, 0.1, 'm'], ['camUp', 'Camera height', 1.2, 7, 0.1, 'm'], ['camSide', 'Camera over shoulder', -2, 2, 0.1, 'm'],
];
const DEFAULTS = { ...TUNE, scheme: 'tilt', dragPx: 70, sound: true };
const T = { ...DEFAULTS }, saved = {};
// Round one had different riding physics, so only its camera and tilt settings carry over.
const oldSettings = () => { const o = JSON.parse(localStorage.getItem('uni.settings') || '{}'), r = {}; for (const k of ['steerDeg', 'fwdDeg', 'dragPx', 'camBack', 'camUp', 'camSide', 'sound']) if (k in o) r[k] = o[k]; return r; };
// Settings from an earlier speed model: its speed numbers don't fit this one, so they go back to the new defaults.
const read3 = () => { const o = JSON.parse(localStorage.getItem('uni.settings3') || 'null'); if (o) for (const k of ['topSpeed', 'accel', 'brake', 'drag', 'hopBoost']) delete o[k]; return o; };
// Round two's coasting number belonged to the old speed model, so it goes back to the new default.
const read2 = () => { const o = JSON.parse(localStorage.getItem('uni.settings2') || 'null'); if (o) delete o.drag; return o; };
const read4 = () => { const o = JSON.parse(localStorage.getItem('uni.settings4') || 'null'); if (o) for (const k of ['topSpeed', 'accel', 'drag', 'hopBoost', 'flipLift', 'airPush']) delete o[k]; return o; };
try { Object.assign(saved, JSON.parse(localStorage.getItem('uni.settings5') || 'null') || read4() || read3() || read2() || oldSettings()); for (const k in saved) if (k in T) T[k] = saved[k]; } catch {}
const save = (k, v) => { T[k] = v; saved[k] = v; try { localStorage.setItem('uni.settings5', JSON.stringify(saved)); } catch {} };

// ---- Scene
const renderer = new THREE.WebGLRenderer({ canvas: handOver($('c')), antialias: true, powerPreference: 'high-performance', stencil: false });
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 0.2, 700);
const LEVELS = { canyon: { name: 'Echo canyon', build: buildCanyon, Sim: CanyonSim }, bigtree: { name: 'Big tree valley', build: buildBigTree, Sim: BigTreeSim }, open: { name: 'Open forest', build: buildOpenForest, Sim: OpenSim }, trail: { name: 'Forest trail', build: buildLevel, Sim } };
let level, world, sim, stage, levelId = 'open'; try { levelId = localStorage.getItem('uni.level') || levelId; } catch {} if (!LEVELS[levelId]) levelId = 'open';
function buildStage() {
  if (stage) { scene.remove(stage); stage.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
  stage = new THREE.Group(); scene.add(stage); level = LEVELS[levelId].build(); world = buildWorld(level, stage); scene.fog = stage.fog; sim = new LEVELS[levelId].Sim(level, T); $('redo').textContent = sim.retry ? 'Retry' : 'Restart';
}
buildStage(); const rider = buildRider(world.mat, scene);
const audio = new Audio(); audio.on = T.sound; const input = new Input($('touch'), T);

let scale = 1, maxScale = 1, resized = false;                 // resizing clears the canvas, so it waits for the next frame to draw over it
function resize() {
  resized = false;
  const w = innerWidth, h = innerHeight; maxScale = Math.min(devicePixelRatio || 1, 2); renderer.setPixelRatio(maxScale * scale); renderer.setSize(w, h, false);
  cam.aspect = w / h; cam.baseFov = w > h ? 56 : 78; cam.updateProjectionMatrix();
}
addEventListener('resize', () => { resized = true; }); resize();

const coinGeo = new Mesher().geo(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 12), PAL.coin, M(0, 0, 0, 1, 1, 1, Math.PI / 2)).geo(new THREE.BoxGeometry(0.1, 0.32, 0.13), '#e59a12').build();
let coinMesh, coinT, stars, padAnim;                          // coinT: time since collected, for the pop
const starGeo = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 0.95, a = i * Math.PI / 5; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } return new Mesher().geo(new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 }), PAL.star, M(0, 0, -0.11)).build(); })();
const starMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#8a5a00', emissiveIntensity: 0.6 });
const coinMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#7a4600', emissiveIntensity: 0.55 });       // a little glow, so coins stay gold in the shade
function placePickups() {
  coinMesh = new THREE.InstancedMesh(coinGeo.clone(), coinMat, level.coins.length); coinMesh.frustumCulled = false; coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); stage.add(coinMesh);
  coinT = new Float32Array(level.coins.length); padAnim = level.pads.map(() => 0); update.done = false;
  stars = level.stars.map(p => { const o = new THREE.Mesh(starGeo.clone(), starMat); o.position.set(...p); stage.add(o); return o; }); drawStars();
}
// Up to three stars show as icons, more as a count.
function drawStars() {
  const n = level.stars.length, icons = n <= 3, i = [...sim.starGot], el = k => { const s = document.createElement('i'); s.className = 'star' + (k ? ' got' : ''); return s; }, b = document.createElement('b'); b.textContent = `${sim.stars}/${n}`;
  $('stars').replaceChildren(...(icons ? i.map(el) : [el(1), b]));
}
placePickups();

// Little flying bits: dust, sparkles, splashes.
const NP = 140, bits = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.12 }), NP), bit = Array.from({ length: NP }, () => ({ t: 1, l: 1 })), hue = new THREE.Color(); let nb = 0;
bits.frustumCulled = false; for (let i = 0; i < NP; i++) bits.setColorAt(i, hue.set('#fff')); scene.add(bits);
function burst(x, y, z, n, colors, sp, up, size = 0.12, life = 0.6) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = sp * (0.4 + Math.random() * 0.6), b = bit[nb]; Object.assign(b, { x, y, z, vx: Math.cos(a) * s, vy: up * (0.4 + Math.random() * 0.8), vz: Math.sin(a) * s, t: 0, l: life * (0.6 + Math.random() * 0.6), s: size * (0.6 + Math.random() * 0.8) }); bits.setColorAt(nb, hue.set(colors[i % colors.length])); nb = (nb + 1) % NP; }
  bits.instanceColor.needsUpdate = true;
}
// Shadow under the rider. It shows where you will land, so it stays crisp in the air.
const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.62, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0d2a1c', transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.98, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })); scene.add(shadow, ring);
// Scarf: a short rope drawn as a ribbon.
const SN = 9, rope = Array.from({ length: SN }, () => ({ p: new THREE.Vector3(), q: new THREE.Vector3() })), sg = new THREE.BufferGeometry(), sp = new Float32Array(SN * 6), si = []; for (let i = 0; i < SN - 1; i++) si.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
sg.setAttribute('position', new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage)); sg.setIndex(si); const scarf = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#2f6fd0', side: THREE.DoubleSide })); scarf.frustumCulled = false; scene.add(scarf);
const neck = new THREE.Vector3(); let ropeInit = false, ropeSeg = 0.14; const scarfPlain = new THREE.Color('#2f6fd0'), scarfGold = new THREE.Color('#ffd23e');
function updateScarf(dt, t) {
  rider.body.updateWorldMatrix(true, false); neck.set(-0.12, 1.46, 0).applyMatrix4(rider.body.matrixWorld);
  if (!ropeInit || neck.distanceToSquared(rope[0].p) > 25) { for (const n of rope) { n.p.copy(neck); n.q.copy(neck); } ropeInit = true; }
  // The scarf grows and turns gold with every smooth landing in a row.
  const flow = sim ? Math.min(6, sim.flow) : 0; ropeSeg += (0.14 * (1 + flow * 0.17) - ropeSeg) * ease(4, dt); scarf.material.color.lerpColors(scarfPlain, scarfGold, clamp((ropeSeg / 0.14 - 1) / 0.7, 0, 1));
  rope[0].p.copy(neck); const f = Math.min(dt, 0.02);
  for (let i = 1; i < SN; i++) { const n = rope[i], x = n.p.x, y = n.p.y, z = n.p.z, k = 0.94; n.p.x += (x - n.q.x) * k; n.p.y += (y - n.q.y) * k - 7 * f * f + Math.sin(t * 11 - i) * 0.0035; n.p.z += (z - n.q.z) * k + Math.sin(t * 9 - i * 0.8) * 0.004; n.q.set(x, y, z); }
  for (let k = 0; k < 3; k++) for (let i = 1; i < SN; i++) { const a = rope[i - 1].p, b = rope[i].p, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1, s = ropeSeg / l; if (l > ropeSeg) b.set(a.x + dx * s, a.y + dy * s, a.z + dz * s); }
  for (let i = 0; i < SN; i++) { const p = rope[i].p, w = 0.09; sp.set([p.x, p.y + w, p.z, p.x, p.y - w, p.z], i * 6); } sg.attributes.position.needsUpdate = true;
}

// ---- State shared by the loop and the menus
let state = 'menu', acc = 0, last = 0, clock = 0, combo = 0, comboT = 0, shake = 0, kick = 0, push = 0, squash = 0, squashV = 0, hintT = 0, yaw = 0, hinted = new Set(), air = 0, lastSec = -1, crashInfo = null, redoT = 0, ringOn = false;
const DT = 1 / 240, inp = { fwd: 0, steer: 0, hold: false, press: false }, prev = {}, cur = {}, view = { h: 0, x: 0, y: 0, z: 0, up: 0, look: 0, fov: 0, init: false };
const snap = o => { o.x = sim.x; o.y = sim.sy; o.z = sim.z; o.h = sim.h; o.lean = sim.lean; o.side = sim.side; o.roll = sim.roll; }; snap(prev); snap(cur);
const buzz = ms => { if (touch) try { navigator.vibrate?.(ms); } catch {} };
const pop = t => { const e = $('pop'); e.textContent = t; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); };
const hint = (t, s = 3.2) => { $('hint').textContent = t; $('hint').style.opacity = 1; hintT = s; };
const OUCH = { fall: ['Timber!', 'Whoops!', 'Gravity wins'], wall: ['Bonk!', 'Solid!', 'Ouch!'], water: ['Splash!', 'Bath time'], slide: ['Washed out!', 'Too sharp!'], bail: ['Upside down!', 'Bad landing'], drop: ['Bye!'] };

function handle(e) {
  switch (e.type) {
    case 'jump': audio.jump(); squashV = 5; burst(e.x, e.y - R, e.z, 6, [PAL.dirtA, '#fff'], 2, 1.5, 0.1, 0.4); break;
    case 'land': {
      audio.land(e.impact); squashV = -Math.min(9, 1.5 + e.impact * 0.45); shake = Math.max(shake, clamp((e.impact - 6) * 0.012, 0, 0.25)); if (e.impact > 9) buzz(18);
      burst(e.x, e.y - R, e.z, Math.min(14, 3 + e.impact * 0.6 | 0), [PAL.dirtA, '#f3e2c0'], 3, 2, 0.13, 0.5);
      if (e.flips) { const n = ['', '', 'Double ', 'Triple ', 'Quad '][Math.min(4, e.flips)]; pop(n + (e.dir > 0 ? 'Front flip!' : 'Backflip!')); audio.flip(e.flips); buzz(40); kick = 2.5; burst(e.x, e.y + 1, e.z, 24, [PAL.star, PAL.flag, '#fff', '#59c3ff'], 6, 6, 0.14, 0.8); }
      else if (e.air > 1.5 && e.perfect) pop('Big air!'); break; }
    case 'coin': combo = comboT > 0 ? combo + 1 : 0; comboT = 1.3; audio.coin(combo); $('coins').textContent = sim.coins; { const p = level.coins[e.i]; coinT[e.i] = 0.001; burst(p[0], p[1], p[2], 4, [PAL.coin, '#fff6c0'], 2.5, 2.5, 0.09, 0.35); } break;
    case 'star': audio.star(); buzz(60); pop(sim.stars === level.stars.length ? 'Every star!' : level.starNames ? level.starNames[e.i] + '!' : 'Star!'); stars[e.i].visible = false; drawStars(); { const p = level.stars[e.i]; burst(p[0], p[1], p[2], 34, [PAL.star, '#fff', '#ffb52e'], 7, 7, 0.17, 1); } break;
    case 'smooth': audio.smooth(e.n, e.gain); buzz(e.gain > 4 ? 35 : 20); kick = Math.max(kick, clamp(e.gain * 0.35, 0.6, 2.2)); burst(e.x, e.y - R, e.z, Math.min(26, 10 + e.gain * 2 | 0), ['#fff', '#ffe9a8', PAL.star], 6, 1.2, 0.13, 0.55); if (e.gain > 2.5 || e.n > 2) pop(e.n > 1 ? `Smooth x${e.n}` : 'Smooth!'); break;
    case 'hop': audio.hop(e.n); buzz(15); kick = Math.max(kick, 0.35); if (e.n > 2) pop(`Hop x${e.n}`); burst(e.x, e.y - R, e.z, 8 + Math.min(12, e.n * 2), ['#fff', PAL.star], 5, 1.5, 0.11, 0.4); break;
    case 'touch': audio.land(4); squashV = -5; break;
    case 'wall': audio.wall(); squashV = 8; kick = 2; shake = 0.08; buzz(25); pop('Wall kick!'); burst(e.x, e.y + 0.3, e.z, 16, ['#fff', PAL.rockTop, PAL.dirtA], 5, 3, 0.14, 0.5); break;
    case 'flip': audio.whoosh(e.dir); kick = 1; buzz(12); burst(e.x, e.y + 0.6, e.z, 10, ['#fff', '#bfe9ff'], 4, 1.5, 0.1, 0.4); break;
    case 'spring': audio.spring(); squashV = 9; padAnim[level.pads.indexOf(e.p)] = 1; buzz(30); burst(e.x, e.y, e.z, 12, [PAL.cap, '#fff'], 5, 4, 0.14, 0.5); break;
    case 'save': pop('Saved it!'); break;
    case 'bonk': audio.land(6); shake = 0.12; break;
    case 'stumble': audio.land(3 + e.cost * 6); squashV = -3 - e.cost * 5; shake = Math.max(shake, 0.03 + e.cost * 0.08); buzz(12); burst(e.x, e.y - R, e.z, 5 + e.cost * 8 | 0, [PAL.rockTop, PAL.dirtA], 3, 2, 0.12, 0.45); break;
    case 'graze': audio.land(2 + e.into * 6); shake = Math.max(shake, e.into * 0.08); buzz(10); burst(e.x, e.y + 0.3, e.z, 6, [PAL.dirtA, '#fff'], 3, 2, 0.1, 0.4); break;
    case 'check': audio.check(); world.flags[e.i].scale.setScalar(1.35); burst(world.flags[e.i].position.x, e.y + 2.5, world.flags[e.i].position.z, 14, [PAL.flag, '#fff', PAL.star], 4, 4, 0.13, 0.7); break;
    case 'crash': redoT = 2.5; $('redo').classList.add('now'); audio.crash(e.kind); buzz([30, 40, 60]); shake = e.kind === 'water' ? 0.1 : 0.4; { const w = OUCH[e.kind]; pop(w[Math.random() * w.length | 0]); }
      crashInfo = { ...e, t: 0, water: e.kind === 'water', by: 0, bv: Math.max(3.5, -e.vy * 0.3), uv: 2, bx: 0, ux: 0, v: Math.min(9, Math.hypot(e.vx, e.vz)) * (e.kind === 'wall' ? -0.35 : 0.7), uy: 0, spin: e.lean >= 0 ? 1 : -1 };
      burst(e.x, e.y, e.z, 26, crashInfo.water ? [PAL.foam, PAL.water, '#fff'] : [PAL.dirtA, '#fff', '#cfe3d0'], crashInfo.water ? 4 : 5, crashInfo.water ? 9 : 4, 0.17, 0.9); break;
    case 'respawn': crashInfo = null; view.init = false; snap(prev); snap(cur); squashV = 6; break;   // neutral stays put: you are often still tilted when you land back
    case 'finish': audio.finish(); burst(e.x, e.y + 3, e.z, 60, [PAL.star, PAL.flag, '#fff', '#59c3ff', '#7be07b'], 9, 10, 0.18, 1.6); setTimeout(showEnd, 1700); break;
  }
}
const mm = t => (t / 60 | 0) + ':' + String(t % 60 | 0).padStart(2, '0');

// ---- One frame. dt in seconds.
const m4 = new THREE.Matrix4(), qA = new THREE.Quaternion(), eA = new THREE.Euler(), vA = new THREE.Vector3(), vS = new THREE.Vector3(), look = new THREE.Vector3();
function update(dt) {
  clock += dt;
  input.read(dt, inp);
  if (state === 'play') {
    acc = Math.min(acc + dt, 0.1);
    while (acc >= DT) { snap(prev); sim.step(inp, DT); inp.press = false; acc -= DT; if (sim.events.length) { for (const e of sim.events) handle(e); sim.events.length = 0; } snap(cur); }
  }
  const k = state === 'play' ? acc / DT : 1, mixv = n => prev[n] + (cur[n] - prev[n]) * k;
  const x = mixv('x'), y = mixv('y'), z = mixv('z'), h = prev.h + wrap(cur.h - prev.h) * k, lean = Math.abs(cur.lean - prev.lean) > 3 ? cur.lean : mixv('lean'), side = mixv('side');

  push += ((state === 'play' ? inp.fwd : 0) - push) * ease(12, dt);        // the rider hunches forward or sits back with your tilt
  // Rider
  squashV += (-squash * 420 - squashV * 20) * Math.min(dt, 0.02); squash += squashV * Math.min(dt, 0.02);
  const inAir = !sim.ground && sim.mode !== 'crash', danger = clamp((Math.abs(wrap(lean)) - 0.3) / 0.6, 0, 1);
  air += ((inAir ? 1 : 0) - air) * ease(inAir ? 14 : 22, dt);
  rider.root.position.set(x, y, z); yaw = view.init ? yaw + wrap(h - yaw) * ease(28, dt) : h; rider.root.rotation.y = -yaw;
  if (crashInfo) {                                  // rider and unicycle part ways
    const c = crashInfo, f = state === 'play' ? dt : 0; c.t += f; const fl = c.water ? -9 : -0.75;
    c.bv -= 24 * f; c.by += c.bv * f; c.bx += c.v * f; if (c.by < fl && !c.water) { c.by = fl; c.bv *= -0.45; c.v *= 0.6; c.spin *= 0.5; }
    c.uv -= 24 * f; c.uy += c.uv * f; c.ux += c.v * 1.25 * f; if (c.uy < 0 && !c.water) { c.uy = 0; c.uv *= -0.4; }
    c.a = (c.a ?? c.lean) + c.spin * 9 * f; c.ua = (c.ua ?? c.lean) + c.spin * 2.2 * f * (Math.abs(c.ua ?? 0) < 1.5 ? 1 : 0);
    rider.tilt.rotation.set(0, 0, 0); rider.tilt.position.set(0, 0, 0); rider.tilt.scale.setScalar(1);
    rider.body.position.set(c.bx + Math.sin(c.a) * -1.1, c.by + 1.1 - Math.cos(c.a) * 1.1, 0.2); rider.body.rotation.z = -c.a; rider.uni.position.set(c.ux, c.uy, 0); rider.uni.rotation.z = -c.ua;
  } else {
    rider.body.position.set(0, 0, 0); rider.body.rotation.z = (-clamp(lean, -0.5, 0.5) * 0.25 - push * 0.3) * (1 - air); rider.uni.position.set(0, 0, 0); rider.uni.rotation.z = 0;
    rider.tilt.rotation.set(side, 0, -lean); const p = 0.85 * air; rider.tilt.position.set(-Math.sin(lean) * p, p - Math.cos(lean) * p, 0);
    const q = clamp(squash, -0.35, 0.35); rider.tilt.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5);
  }
  rider.pose(mixv('roll'), crashInfo ? 1 : danger, inAir, clock, sim.tuck);
  rider.root.visible = !(crashInfo?.water && crashInfo.t > 0.5);
  updateScarf(dt, clock); scarf.visible = rider.root.visible;

  // Shadow and landing ring
  sim.under(x, z, sim.y + 0.3); const gy = sim.hit, hgt = y - R - gy; let wy = gy;
  if (inAir) for (const r of level.rivers) { const dx = x - r.x, dz = z - r.z; if (r.y > wy && Math.abs(dx * r.cos + dz * r.sin) < r.half + 2 && Math.abs(dz * r.cos - dx * r.sin) < r.span) wy = r.y; }
  shadow.position.set(x, wy + 0.03, z); shadow.scale.setScalar(1 + clamp(hgt * 0.03, 0, 0.5)); shadow.rotation.set(0, -h, sim.ground ? Math.atan(sim.slope) : 0); shadow.visible = !crashInfo;
  // The ring marks where you will come down: white on level ground, green on a downslope that gives you speed, orange in water.
  const spot = inAir && hgt > 0.5 && !sim.cling ? sim.landing(inp.fwd, inp.hold) : null; ring.visible = !!spot && spot.t > 0.12;
  if (ring.visible) {
    let ry = spot.y, wet = false; for (const r of level.rivers) { const dx = spot.x - r.x, dz = spot.z - r.z; if (r.y > ry && Math.abs(dx * r.cos + dz * r.sin) < r.half + 2 && Math.abs(dz * r.cos - dx * r.sin) < r.span) { ry = r.y; wet = true; } }
    const near = ringOn ? ease(20, dt) : 1; ringOn = true; ring.position.x += (spot.x - ring.position.x) * near; ring.position.z += (spot.z - ring.position.z) * near; ring.position.y += (ry + 0.06 - ring.position.y) * near;
    ring.rotation.set(0, -h, wet ? 0 : Math.atan(spot.slope)); ring.scale.setScalar(1.1 + clamp(spot.t * 0.7, 0, 1.2)); ring.material.color.set(wet ? '#ff8a3c' : spot.slope < -0.1 ? '#8dff6a' : '#ffffff');
  } else ringOn = false;

  // Coins and stars
  let ch = false; for (let i = 0; i < level.coins.length; i++) {
    const p = level.coins[i], gone = sim.coinGot[i], dx = p[0] - x, dz = p[2] - z; if (!gone && dx * dx + dz * dz > 6400 && update.done) continue;
    if (gone && coinT[i] > 0.3) continue; let s = 1, yy = p[1] + Math.sin(clock * 2.4 + i * 0.5) * 0.08;
    if (gone) { coinT[i] += dt; s = Math.max(0, 1 - coinT[i] / 0.28); yy += coinT[i] * 5; if (coinT[i] > 0.28) { s = 0; coinT[i] = 1; } }
    m4.compose(vA.set(p[0], yy, p[2]), qA.setFromEuler(eA.set(0, clock * (gone ? 14 : 2.6) + i * 0.35, 0)), vS.setScalar(s)); coinMesh.setMatrixAt(i, m4); ch = true; }
  if (ch) coinMesh.instanceMatrix.needsUpdate = true; update.done = true;
  for (const s of stars) if (s.visible) { s.rotation.y = clock * 1.8; }
  padAnim.forEach((a, i) => { const o = world.pads[i]; if (a > 0) { padAnim[i] = Math.max(0, a - dt * 1.8); const w = Math.sin((1 - a) * 22) * a * 0.45; o.scale.set(1 + w * 0.5, 1 - w, 1 + w * 0.5); } });
  for (const f of world.flags) if (f.scale.x > 1.001) f.scale.multiplyScalar(1 - Math.min(0.5, dt * 1.5) * (f.scale.x - 1));
  for (let i = 0; i < NP; i++) { const b = bit[i]; if (b.t >= b.l) { if (b.off) continue; b.off = true; m4.makeScale(0, 0, 0); } else { b.off = false; b.t += dt; b.vy -= 13 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const s = b.s * Math.max(0, 1 - b.t / b.l); m4.compose(vA.set(b.x, b.y, b.z), qA.setFromEuler(eA.set(b.t * 9, i, b.t * 7)), vS.setScalar(s)); } bits.setMatrixAt(i, m4); bits.instanceMatrix.needsUpdate = true; }

  // Camera: over the shoulder, quick to turn, gentle up and down.
  const V = view, menu = state === 'menu'; if (!V.init) { V.init = true; V.vy = 0; V.h = h; V.x = x; V.y = y; V.z = z; }
  V.h += wrap(h - V.h) * ease(kick > 0.4 ? 9 : inAir ? 4 : 7, dt); V.x += (x - V.x) * ease(26, dt); V.z += (z - V.z) * ease(26, dt); V.vy += ((crashInfo ? 0 : inAir ? sim.vy * 0.55 : sim.vy) - V.vy) * ease(8, dt); V.y += state === 'play' ? V.vy * dt : 0; V.y += clamp(y - V.y, -4, 4) * ease(inAir ? 5 : 7, dt);
  const fast = clamp(sim.v / 28, 0, 1.25), rise = clamp(hgt / 6, 0, 1); V.up += ((inAir ? rise * 1.6 : 0) - V.up) * ease(4, dt); V.look += ((sim.ground ? clamp(sim.slope, -0.6, 0.6) : -rise * 0.32) - V.look) * ease(3, dt); kick *= Math.exp(-3.5 * dt); V.fov += (fast * 18 + (sim.tuck ? 7 : 0) + kick * 3 - V.fov) * ease(6, dt);
  const ang = menu ? V.h + 2.45 + Math.sin(clock * 0.25) * 0.25 : V.h, cx = Math.cos(ang), cz = Math.sin(ang), back = menu ? 4.6 : T.camBack + fast * 1.8 + push * 0.4, up = menu ? 1.5 : T.camUp + V.up - push * 0.25, sd = menu ? (innerWidth > innerHeight ? -1.7 : 0) : T.camSide; shake *= Math.exp(-7 * dt);
  let px = V.x - cx * back - cz * sd, pz = V.z - cz * back + cx * sd; let py = V.y + up; py = Math.max(py, landAt(level.land, px, pz) + 1);
  // Never let a wall come between the camera and the rider.
  let room = 1; if (!menu) for (let k = 2; k <= 10 && room === 1; k++) { const f = k / 10, ax = V.x + (px - V.x) * f, ay = V.y + 1 + (py - V.y - 1) * f, az = V.z + (pz - V.z) * f;
    for (const p of piecesNear(level, ax, az)) { if (p.look === 'tree') continue; const u = along(p, ax, az); if (u < 0) continue; const t = topAt(p, u); if (t > ay - 0.2 && t - p.th < ay) { room = Math.max(0.2, (k - 1.5) / 10); break; } } }
  V.room = V.room === undefined || room < V.room ? room : V.room + (room - V.room) * ease(3, dt);
  if (V.room < 0.999) { px = V.x + (px - V.x) * V.room; pz = V.z + (pz - V.z) * V.room; py = V.y + 1.4 + (py - V.y - 1.4) * V.room; }
  cam.position.set(px + (Math.random() - 0.5) * shake, py + (Math.random() - 0.5) * shake, pz);
  look.set(V.x + cx * 5 - cz * sd * 0.6, V.y + (menu ? 0.4 : 1.1 + V.look * 4), V.z + cz * 5 + cx * sd * 0.6); cam.up.set(0, 1, 0); cam.lookAt(look); if (!menu) cam.rotateZ(-side * 0.1);
  const fov = cam.baseFov + (menu ? -14 : V.fov); if (Math.abs(fov - cam.fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); }
  world.tick(clock, V.x, V.y, V.z); world.back.position.set(cam.position.x, cam.position.y - 12, cam.position.z);

  // HUD. The page is only touched when something changed.
  if (redoT > 0 && state === 'play' && (redoT -= dt) <= 0) $('redo').classList.remove('now');
  comboT -= dt; if (hintT > 0 && (hintT -= dt) <= 0) $('hint').style.opacity = 0;
  if (state === 'play') {
    audio.ride(sim.mode === 'crash' ? 0 : sim.v, !!sim.ground); const s = sim.time | 0; if (s !== lastSec) { lastSec = s; $('clock').textContent = mm(s); }
    for (const q of level.hints) if (!hinted.has(q) && Math.hypot(q.x - sim.x, q.z - sim.z) < 4.5) { hinted.add(q); let t = q.text; if (t === 'Tilt forward to roll' && SCHEMES[input.scheme].fwd === 'thumb') t = touch ? 'Drag up with your left thumb to roll' : 'Hold the up arrow to roll'; if (t.startsWith('Tilt left') && SCHEMES[input.scheme].steer === 'thumb') t = 'Steer left and right'; hint(t); }
    const st = input.stick; $('stick').hidden !== !st && ($('stick').hidden = !st);
    if (st) { $('stick').style.transform = `translate(${st.x0}px,${st.y0}px)`; $('stick').firstElementChild.style.transform = `translate(${SCHEMES[input.scheme].steer === 'thumb' ? st.x * 40 : 0}px,${-st.y * 40}px)`; }
    gauge();
  }
}

// The tilt gauge: a dot in a circle, up is forward. Beside it, a bar for speed and a mark for the speed your tilt asks for.
const G = { dot: $('dot').style, fill: $('fill').style, want: $('want').style, on: '', mph: -1 };
function gauge() {
  if (input.live) G.dot.transform = `translate(${(inp.gx * 36).toFixed(1)}px,${(-inp.gy * 36).toFixed(1)}px)`;
  const top = T.topSpeed * 1.35, on = inp.fwd > 0 ? 'go' : inp.fwd < 0 ? 'brake' : 'idle', n = Math.round(Math.max(0, sim.v));
  G.fill.transform = `scaleY(${clamp(sim.v / top, 0, 1).toFixed(3)})`; G.want.transform = `translateY(${(-88 * Math.max(0, inp.fwd) ** 0.45 * T.topSpeed / top).toFixed(1)}px)`;
  if (on !== G.on) $('gauge').dataset.on = G.on = on; if (n !== G.mph) $('speed').textContent = G.mph = n;
}

// ---- Frame timing. Resolution drops a little before the frame rate does.
const gaps = new Float32Array(120); let gi = 0, work = 0, fpsT = 0, slowT = 0, bestGap = 99, tries = 0, seen = 0, report = {}, ticker = null;
// Frames the graphics chip has not finished yet. With two waiting, skip a refresh: queueing more would only add lag to the controls.
const gl = renderer.getContext(), queue = []; let gpuSkips = 0;
function gpuBusy(now) {
  while (queue.length && (gl.getSyncParameter(queue[0].s, gl.SYNC_STATUS) === gl.SIGNALED || now - queue[0].t > 250)) gl.deleteSync(queue.shift().s);
  return queue.length >= 2;
}
// What is holding the frame rate back, in words a tester can read off the phone.
function limit(r) {
  if (r.fps >= 114 || r.fps >= r.hz * 0.95 && r.hz > 100) return '';
  if (r.work > r.target * 0.75) return 'game code is slow';
  if (r.skips > 0.05) return 'graphics are slow';
  if (!r.fast) return r.mid > 15.5 && r.mid < 18 ? 'Chrome page limit' : 'graphics are slow';
  if (r.fps < r.hz * 0.9) return 'graphics are slow';
  return r.hz < 100 ? 'screen is at ' + r.hz : 'uneven frames';
}
function measure(gap, w) {
  gaps[gi = (gi + 1) % 120] = gap; seen++; work += (w - work) * 0.05; fpsT += gap; if (fpsT < 500 || seen < 60) return;
  const n = Math.min(seen, 120), a = Array.from(gaps).filter((_, i) => (gi - i + 120) % 120 < n).sort((p, q) => p - q), avg = a.reduce((p, q) => p + q, 0) / n, mid = a[n >> 1], worst = a[n - 1]; bestGap = Math.min(bestGap, mid);
  const fast = ticker.fast, target = fast ? ticker.period : Math.max(8.3, Math.min(bestGap, 17));
  report = { fps: Math.round(1000 / avg), worst, mid, work, fast, target, hz: Math.round(1000 / target), skips: gpuSkips / (fpsT / target) }; report.limit = limit(report); fpsT = 0; gpuSkips = 0;
  $('fps').textContent = `${report.fps} fps${fast ? ' of ' + report.hz : ''}, slowest ${worst.toFixed(0)} ms${report.limit && touch ? ', ' + report.limit : ''}`;
  if (state !== 'play' || seen < 240) return;
  if (avg > target * 1.06 && work < target * 0.75) slowT += 0.5; else slowT = 0;       // fewer pixels can't help when the game code is the slow part
  if (slowT >= 1.5 && scale > 0.5 && tries < 5) { scale = Math.max(0.5, scale * 0.85); tries++; slowT = 0; seen = 0; resized = true; }
}
function frame(now) {
  if (window.__hold) return; const t0 = performance.now(); if (gpuBusy(t0)) { gpuSkips++; return; }
  const gap = last ? Math.max(0, now - last) : 8; last = now; if (resized) resize();
  update(Math.min(gap / 1000, 0.05)); renderer.render(scene, cam);
  const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) queue.push({ s, t: t0 }); gl.flush();
  measure(gap, performance.now() - t0);
}

// ---- Menus
const show = id => { for (const s of ['menu', 'tune', 'end']) $(s).hidden = s !== id; $('hud').hidden = id === 'menu'; document.body.className = id ? 'menu' : ''; input.off = !!id; input.clear(); };
const bestKey = () => levelId === 'trail' ? 'uni.best' : 'uni.best.' + levelId;
const best = () => { try { return JSON.parse(localStorage.getItem(bestKey())); } catch { return null; } };
// Ride the way the phone is being held, upright or sideways, and stop it rotating mid-turn. Menus may rotate.
const holdWay = on => { if (touch) try { if (on) screen.orientation.lock(screen.orientation.type).catch(() => {}); else screen.orientation.unlock(); } catch {} };
function play() { holdWay(true); state = 'play'; show(null); last = 0; seen = 0; tiltUi(); audio.start(); }
function tiltUi() { $('center').hidden = $('pad').hidden = !input.live; }
function restart() { sim.reset(); snap(prev); snap(cur); crashInfo = null; view.init = false; coinT.fill(0); update.done = false; hinted.clear(); stars.forEach(s => s.visible = true); drawStars(); $('coins').textContent = 0; lastSec = -1; }
// Restart without leaving the ride. Right after a fall one tap does it; while riding you hold it, so a stray thumb can't throw a run away.
const redo = $('redo'); let redoHold = 0;
function restartNow() { redoCancel(); redoT = 0; redo.classList.remove('now'); input.clear(); restart(); buzz(25); pop('Go!'); }
// Levels made of short lines can put you back at the start of the one you are on.
function retryLine() { if (!sim.retry?.()) return false; redoT = 0; redo.classList.remove('now'); input.clear(); buzz(25); return true; }
function redoCancel() { clearTimeout(redoHold); redoHold = 0; redo.classList.remove('hold'); }
redo.addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation(); if (state !== 'play') return; if (redoT > 0) { if (!retryLine()) restartNow(); return; }
  redoCancel(); redo.setPointerCapture(e.pointerId); redo.classList.add('hold'); redoHold = setTimeout(() => { if (state === 'play') restartNow(); else redoCancel(); }, 400);
});
for (const t of ['pointerup', 'pointercancel']) redo.addEventListener(t, () => { if (redoHold) { redoCancel(); if (!retryLine()) hint('Hold Restart to start over', 1.6); } });
addEventListener('keydown', e => { if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.metaKey && state === 'play') restartNow(); });
function showEnd() {
  if (sim.mode !== 'done' || state !== 'play') return; state = 'end'; const b = best(), nb = !b || sim.time < b; if (nb) try { localStorage.setItem(bestKey(), JSON.stringify(sim.time)); } catch {}
  const rows = [['Time', mm(sim.time) + '.' + (sim.time * 10 % 10 | 0) + (nb ? ' best!' : '')], ['Coins', `${sim.coins} of ${level.coins.length}`], ['Stars', `${sim.stars} of ${level.stars.length}`], ['Flips', sim.flips], ['Falls', sim.falls]];
  $('stats').replaceChildren(...rows.flatMap(([a, c]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = c; return [t, d]; })); $('keep').hidden = !level.open; missing('left'); show('end'); audio.ride(0, false);
}
// Names of the stars still out there, as clues.
function missing(id) { const m = (level.starNames || []).filter((_, i) => !sim.starGot[i]); $(id).textContent = !level.starNames ? '' : m.length ? 'Still hidden: ' + m.join(', ') : 'You found every star!'; }
function drawLevels() { $('levels').replaceChildren(...Object.keys(LEVELS).map(k => { const b = document.createElement('button'); b.textContent = LEVELS[k].name; b.className = levelId === k ? 'on' : ''; b.onclick = () => setLevel(k); return b; })); }
function setLevel(id) { if (id === levelId) return; levelId = id; try { localStorage.setItem('uni.level', id); } catch {} buildStage(); placePickups(); restart(); drawLevels(); }
function toMenu() { restart(); state = 'menu'; drawLevels(); show('menu'); }
function pause() { if (state !== 'play' || sim.mode === 'done') return; state = 'tune'; holdWay(false); audio.ride(0, false); drawTune(); missing('hunt'); show('tune'); }
function drawSchemes() {
  for (const id of ['schemeA', 'schemeB']) $(id).replaceChildren(...['tilt', 'drag'].map(k => { const b = document.createElement('button'); b.textContent = SCHEMES[k].name; b.className = T.scheme === k ? 'on' : ''; b.onclick = () => { save('scheme', k); drawSchemes(); }; return b; }));
  const s = canTilt ? T.scheme : 'thumb'; $('help').replaceChildren(...SCHEMES[s].help.map(t => { const l = document.createElement('li'); l.textContent = t; return l; })); $('schemeA').hidden = !canTilt;
}
function drawTune() {
  drawSchemes(); $('sound').textContent = 'Sound: ' + (T.sound ? 'on' : 'off');
  $('sliders').replaceChildren(...SLIDERS.map(([k, name, a, b, step, unit]) => { const l = document.createElement('label'), s = document.createElement('span'), v = document.createElement('b'), i = document.createElement('input'); s.textContent = name; i.type = 'range'; i.id = 's-' + k; i.min = a; i.max = b; i.step = step; i.value = T[k]; const f = () => v.textContent = +(+i.value).toFixed(2) + (unit ? ' ' + unit : ''); f(); i.oninput = () => { save(k, +i.value); f(); }; l.append(s, v, i); return l; }));
  const p = report.fps ? `Last ride: ${report.fps} fps, slowest frame ${report.worst.toFixed(1)} ms, game code uses ${report.work.toFixed(1)} ms of the 8.3 ms a frame has at 120.${report.limit ? ' Held back by: ' + report.limit + '.' : ''} Resolution ${Math.round(scale * 100)}%, ${renderer.info.render.triangles.toLocaleString()} triangles, ${renderer.info.render.calls} draw calls.` : '';
  $('perf').textContent = p;
}
$('keep').onclick = () => { sim.mode = 'ride'; play(); }; $('endMenu').onclick = $('toMenu').onclick = toMenu;
$('gear').onclick = pause; $('close').onclick = play; $('again').onclick = () => { restart(); play(); }; $('restart').onclick = () => { restart(); play(); };
// One tap while riding. It has its own spot, so it never counts as a jump.
$('center').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); input.center(); buzz(20); const c = $('gauge').classList; c.remove('set'); void $('gauge').offsetWidth; c.add('set'); });
$('recenter').onclick = () => { input.center(); $('recenter').textContent = 'Tilt center set'; setTimeout(() => $('recenter').textContent = 'Reset tilt center', 1200); };
$('respawn').onclick = () => { sim.mode = 'ride'; sim.place(level.checks[sim.check], 3.5); crashInfo = null; view.init = false; snap(prev); snap(cur); play(); };
$('sound').onclick = () => { save('sound', !T.sound); audio.mute(!T.sound); $('sound').textContent = 'Sound: ' + (T.sound ? 'on' : 'off'); };
$('defaults').onclick = () => { for (const k in saved) delete saved[k]; Object.assign(T, DEFAULTS); try { localStorage.removeItem('uni.settings'); localStorage.removeItem('uni.settings2'); localStorage.removeItem('uni.settings3'); localStorage.removeItem('uni.settings4'); localStorage.removeItem('uni.settings5'); } catch {} drawTune(); };
$('copy').onclick = async () => { const t = JSON.stringify(Object.fromEntries(Object.entries(T).filter(([k]) => T[k] !== DEFAULTS[k]))); try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Copied'; } catch { $('perf').textContent = t; } setTimeout(() => $('copy').textContent = 'Copy settings', 1200); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('keydown', e => { if (e.code === 'Escape') state === 'play' ? pause() : state === 'tune' && play(); });

// ---- Motion sensor. The page has to be allowed to read it; without it the thumb controls take over.
let perms = null, canTilt = touch, motion = 'unknown';
const wait = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise(r => setTimeout(() => r(null), ms))]);
const APP = window.claude ? 'Tilt is blocked here. It works in Chrome, but not inside the Claude app: open this page\'s link in Chrome. You can still ride with thumbs.' : 'No tilt signal. Open this page in Chrome and allow motion sensors for it (site settings, next to the address). You can still ride with thumbs.';
input.onLive = () => { canTilt = true; $('note').textContent = ''; if (state === 'menu') $('go').textContent = 'Ride'; drawSchemes(); if (state === 'play') tiltUi(); };
async function initMotion() {
  if (touch && window.claude?.use) { perms = await wait(window.claude.use('permissions'), 4000); if (perms?.state) motion = await wait(perms.state('motion'), 2000) || 'unknown'; if (typeof motion === 'object') motion = motion.state || 'unknown'; }
  if (motion === 'granted') input.listen();
  if (motion === 'unavailable' && !input.live) { canTilt = false; $('note').textContent = APP; } drawSchemes(); $('go').disabled = false; $('go').textContent = 'Ride';
}
$('go').onclick = async () => {
  audio.start();
  if (touch && canTilt && !input.live) {
    if (perms?.request && motion !== 'granted') { $('go').textContent = 'Allow motion to steer'; await wait(perms.request(['motion']), 60000); if (perms.state) motion = await wait(perms.state('motion'), 2000) || motion; }
    try { if (window.DeviceMotionEvent?.requestPermission) await DeviceMotionEvent.requestPermission(); if (window.DeviceOrientationEvent?.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch {}
    input.listen();
    for (let i = 0; i < 12 && !input.live; i++) await new Promise(r => setTimeout(r, 100));
    if (!input.live) { canTilt = false; drawSchemes(); $('note').textContent = motion === 'denied' ? 'Motion was not allowed, so tilt is off. You can turn it on in this page\'s Permissions menu, or ride with thumbs.' : APP; $('go').textContent = 'Ride with thumbs'; return; }
  }
  if (touch) try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch {}
  await new Promise(r => setTimeout(r, touch ? 250 : 0)); input.center(true); $('go').textContent = 'Ride'; play();
};
$('go').textContent = 'Getting ready'; drawSchemes(); drawLevels(); update(0.001); ticker = startClock(frame); initMotion();
window.__game = { scene, cam, get sim() { return sim; }, get level() { return level; }, get world() { return world; }, setLevel, input, inp, T, update, render: () => renderer.render(scene, cam), info: renderer.info, get report() { return { ...report, scale }; }, play, pause, view, get state() { return state; } };
