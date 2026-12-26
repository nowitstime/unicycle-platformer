// Joins the riding rules to the screen, the sound and the phone.
import * as THREE from 'three';
import { TUNE } from './tuning.js';
import { Sim, R } from './sim.js';
import { height, near, topOf, inside, stars, coins, gems, flags, clamp, mix } from './level.js';
import { World } from './draw.js';
import { Trail, Dust, Flakes } from './effects.js';
import { buildRider } from './model.js';
import { Sound } from './sound.js';
import { Input } from './input.js';
import { handOver, startClock } from './clock.js';

const $ = id => document.getElementById(id), touch = matchMedia('(pointer:coarse)').matches, ease = (r, dt) => 1 - Math.exp(-r * dt), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const store = { get(k) { try { return JSON.parse(localStorage.getItem('valley.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('valley.' + k, JSON.stringify(v)); } catch {} } };

const SLIDERS = [['steerDeg', 'Side tilt for a full lean', 12, 45, 1], ['fwdDeg', 'Forward tilt for a full push', 8, 40, 1], ['wobble', 'Balance difficulty', 0, 2, 0.1], ['steady', 'Speed where you steady up', 1, 10, 0.5], ['push', 'Push', 2, 12, 0.2], ['pushTop', 'Speed from pushing alone', 12, 32, 1], ['keep', 'How fast won speed fades', 0.1, 1.5, 0.05], ['brake', 'Braking', 5, 25, 1], ['turn', 'Turning', 1.5, 4.5, 0.1], ['charge', 'Swinging: how fast you wind up', 0.5, 3, 0.05], ['kick', 'Swinging: speed gained', 0, 12, 0.5], ['risk', 'Swinging: danger of a long lean', 0, 3, 0.1], ['jump', 'Jump', 6, 14, 0.2], ['hop', 'Timed hop: speed gained', 0, 6, 0.2], ['backUp', 'Backflip: height', 6, 18, 0.2], ['frontPush', 'Front flip: reach', 0, 12, 0.5], ['wallUp', 'Wall kick: height', 6, 18, 0.2], ['gravity', 'Gravity', 15, 36, 1], ['camBack', 'Camera distance', 4, 11, 0.2], ['camRoll', 'How much the view tips', 0, 1, 0.05]];
const saved = store.get('tune') || {}, T = { ...TUNE, ...saved }, save = (k, v) => { T[k] = saved[k] = v; store.set('tune', saved); };

const renderer = new THREE.WebGLRenderer({ canvas: handOver($('c')), antialias: true, powerPreference: 'high-performance', stencil: false }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70, 1, 0.2, 1000);
let scale = 1, resized = false, baseFov = 70;
function resize() { resized = false; const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * scale); renderer.setSize(w, h, false); cam.aspect = w / h; baseFov = w > h ? 54 : 72; cam.fov = baseFov; cam.updateProjectionMatrix(); }
addEventListener('resize', () => { resized = true; }); resize();

const world = new World(scene), rider = buildRider(new THREE.MeshLambertMaterial({ vertexColors: true }), scene), trail = new Trail(scene, 200), dust = new Dust(scene), flakes = new Flakes(scene, 90), audio = new Sound(), input = new Input($('touch'), T), inp = {};
flakes.mesh.material.color.set('#f4ffd8'); flakes.mesh.material.opacity = 0.5;
const flat = (geo, color, opacity, order) => { const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: order, polygonOffsetUnits: order })); scene.add(m); return m; }, shadow = flat(new THREE.CircleGeometry(0.6, 18), '#0d2a1c', 0.42, -5), ring = flat(new THREE.RingGeometry(0.9, 1.15, 26), '#fff', 0.9, -6);

const sim = new Sim(T, store.get('found') || {}), buzz = p => { if (touch) try { navigator.vibrate?.(p); } catch {} };
const keep = () => store.set('found', { stars: [...sim.starGot], coins: [...sim.coinGot], gems: [...sim.gemGot] });
let state = 'menu', time = 0, last = 0, kick = 0, shake = 0, squash = 0, squashV = 0, hintT = 0, tumble = null, sprayT = 0, rolling = 0, coinT = 0, coinRun = 0, fails = 0;
const V = { set: false }, look = new THREE.Vector3(), n3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), hue = new THREE.Color(), cold = new THREE.Color('#efe6c0'), warm = new THREE.Color('#ff7a59'), hot = new THREE.Color('#ffd02e'), dirt = new THREE.Color('#d9b57a'), white = new THREE.Color('#ffffff'), hud = {};

const hint = (t, s = 3) => { $('hint').textContent = t; $('hint').style.opacity = 1; hintT = s; }, pop = (t, big) => { const p = $('pop'); p.textContent = t; p.classList.remove('go'); p.classList.toggle('big_', !!big); void p.offsetWidth; p.classList.add('go'); };
const puffs = (n, sp, up, size, color) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = sp * (0.3 + Math.random() * 0.7); dust.puff(sim.x, sim.y + 0.15, sim.z, Math.cos(a) * s + sim.vx * 0.4, up * (0.3 + Math.random()), Math.sin(a) * s + sim.vz * 0.4, size * (0.5 + Math.random() * 0.8), 0.35 + Math.random() * 0.4, color); } };
const on = {
  kick(e) { audio.kick(e.power, e.n); kick = Math.max(kick, e.power); if (e.power > 0.4) { buzz(8 + e.power * 18 | 0); puffs(3 + e.power * 10 | 0, 4, 4, 0.12, e.power > 0.9 ? hot : dirt); } if (e.n > 2 && e.power > 0.5) pop('Swing x' + e.n); },
  full() { audio.tone(1320, 1320, 0.07, 0.06, 'sine'); buzz(8); },
  slip() { audio.bonk(5); buzz(40); }, save() { audio.save(); pop('Saved!'); },
  jump() { audio.jump(); squashV += 5; }, hop(e) { audio.hop(e.n); squashV += 6; kick = Math.max(kick, 0.4); buzz(14); if (e.n > 1) pop('Hop x' + e.n); },
  flip(e) { audio.flip(e.dir); kick = Math.max(kick, 0.5); puffs(8, 3, 1, 0.12, white); },
  wall() { audio.wall(); buzz(30); shake = 0.15; kick = Math.max(kick, 0.6); puffs(14, 5, 4, 0.15, white); },
  bonk(e) { audio.bonk(Math.min(10, e.into)); shake = Math.max(shake, Math.min(0.35, e.into * 0.02)); buzz(25); },
  land(e) { squashV -= clamp(e.hit * 0.45, 1, 8); audio.land(clamp(e.hit * 0.5, 1, 10)); shake = Math.max(shake, clamp((e.hit - 14) * 0.012, 0, 0.25)); puffs(clamp(e.hit * 0.8, 3, 16) | 0, 4, 3, 0.13, dirt); if (e.smooth) { audio.smooth(); kick = Math.max(kick, 0.6); buzz(16); pop('Smooth!'); } },
  coin() { audio.coin(coinRun = time - coinT < 1.2 ? coinRun + 1 : 0); coinT = time; drawFound(); },
  gem(e) { audio.gem(e.n); buzz(20); pop(e.n < gems.length ? `${e.n} of ${gems.length}` : 'The star is ready!'); keep(); },
  flag() { audio.flag(); keep(); }, bolt() { audio.tone(600, 1500, 0.3, 0.15); pop('Catch it!'); }, tip(e) { hint(e.text, 6); },
  star(e) { audio.star(); buzz([40, 40, 80]); kick = 1.2; puffs(40, 9, 9, 0.2, hot); const all = e.n === stars.length; pop(all ? 'Every star!' : 'Star!', true); hint(all ? 'You found all eight' : `${e.s.name}: ${e.n} of ${stars.length}`, 3.5); drawFound(); keep(); },
  crash(e) { audio.crash(e.kind === 'water'); audio.ride(0, true, 0, 0, 0, time); buzz([30, 30, 50]); shake = 0.4; tumble = { t: 0, side: e.side, y: 0.2, vy: 6, a: 0, wet: e.kind === 'water' }; puffs(24, 7, 7, 0.18, e.kind === 'water' ? white : dirt); $('retry').classList.add('now'); if (++fails < 5 && e.kind === 'slow') hint('Too slow to balance', 1.6); if (fails < 5 && e.kind === 'tip') hint('Wobbling? Straighten up', 1.6); },
  up(e) { tumble = null; trail.clear(); $('retry').classList.remove('now'); if (e.flag) V.set = false; },
};

function step(dt) {
  time += dt; input.read(dt, inp); const s = sim, live = state !== 'tune';
  if (state === 'play') { const n = Math.ceil(dt / 0.0084); for (let i = 0; i < n; i++) { s.step(inp, dt / n); inp.press = false; } const list = s.events.splice(0); for (const e of list) on[e.type]?.(e); }
  if (!live) dt = 0; const v = state === 'menu' ? 0 : s.v, fast = clamp(v / 36, 0, 1.2), a = Math.abs(s.lean), sm = V.sy === undefined || !s.ground ? s.y : V.sy + (s.y - V.sy) * ease(26, dt); V.sy = Math.abs(sm - s.y) > 1 ? s.y : sm; const y = V.sy;

  // The rider. Leans with you in every direction, so the picture always shows what the phone is doing.
  squashV += (-squash * 380 - squashV * 19) * Math.min(dt, 0.02); squash += squashV * Math.min(dt, 0.02); const q = clamp(squash, -0.35, 0.35) - 0.08 * s.charge, danger = clamp(Math.max(s.shaken, s.risk, a - 0.9), 0, 1), fwd = s.fwd || 0;
  rider.root.position.set(s.x, y + R, s.z); rider.root.rotation.y = -s.h; V.lean = mix(V.lean || 0, fwd * (s.ground ? 0.3 : 0.15), ease(14, dt)); V.pitch = mix(V.pitch || 0, s.ground ? Math.atan(s.sl) * 0.35 : clamp(s.vy * 0.015, -0.3, 0.25), ease(12, dt));
  if (tumble) { const c = tumble; c.t += dt; c.vy -= 24 * dt; c.y = c.wet ? c.y + c.vy * dt : Math.max(0, c.y + c.vy * dt); if (c.y === 0 && c.vy < 0) c.vy *= -0.4; c.a += dt * 9 * Math.exp(-c.t * 1.6); rider.body.position.set(c.t * 1.5, c.y - 0.2, c.side * c.t); rider.body.rotation.set(c.a * c.side, 0, -c.a); rider.uni.position.set(c.t * 2, Math.max(0, c.y * 0.5 - 0.2), -c.side * c.t * 1.4); rider.uni.rotation.set(clamp(c.t * 5, 0, 1.45), 0, 0); rider.tilt.rotation.set(0, 0, 0); rider.tilt.position.set(0, 0, 0); rider.tilt.scale.setScalar(1); }
  else { rider.body.position.set(0, 0, 0); rider.uni.position.set(0, 0, 0); rider.uni.rotation.set(0, 0, 0); rider.body.rotation.set(-s.lean * 0.25 + Math.sin(time * 40) * 0.05 * danger, 0, -V.lean * 1.1); let turn = 0; if (s.flip) { const t = clamp(s.flip.t / s.flip.len, 0, 1); turn = -s.flip.dir * 6.2832 * (t * t * (3 - 2 * t)); } const r = V.pitch - V.lean + turn; rider.tilt.rotation.set(s.lean * (s.ground ? 0.9 : 0.5), 0, r); rider.tilt.position.set(turn ? Math.sin(turn) * 0.8 : 0, turn ? 0.8 - Math.cos(turn) * 0.8 : 0, 0); rider.tilt.scale.set(1 - q * 0.45, 1 + q, 1 - q * 0.45); }
  rolling += v * dt / R; rider.pose(rolling, tumble ? 1 : danger, !s.ground, time, !!s.flip);

  // Shadow, and a ring where you will come down: green where the slope will carry you on.
  const under = s.on, gy = s.ground_(s.x, s.z, s.y + 0.1), o = s.on; s.on = under; tiltTo(shadow, s.x, gy, s.z, o); shadow.scale.setScalar(1 + clamp((s.y - gy) * 0.05, 0, 0.8)); shadow.visible = !tumble; ring.visible = false;
  if (!s.ground && !tumble && s.air > 0.1) { let { x, z, vy } = s, h = s.y; for (let t = 0; t < 2.5; t += 0.04) { vy -= T.gravity * 1.05 * 0.04; x += s.vx * 0.04; z += s.vz * 0.04; const p = h; h += vy * 0.04; const g = s.ground_(x, z, p); if (h <= g) { const on_ = s.on; ring.visible = t > 0.12; tiltTo(ring, x, Math.max(g, -0.6), z, on_); ring.scale.setScalar(1 + t * 0.9); const c = Math.cos(s.h), d = Math.sin(s.h), sl = on_ ? 0 : (height(x + c, z + d) - height(x - c, z - d)) / 2; ring.material.color.set(g < -0.6 ? '#ff7a3c' : sl < -0.12 ? '#8dff5a' : '#ffffff'); break; } } s.on = under; }

  // The line behind you and the dust off the wheel: plain, then orange, then gold when fully wound up.
  if (s.charge < 0.6) hue.copy(cold).lerp(warm, clamp((s.charge - 0.2) / 0.4, 0, 1)); else hue.copy(warm).lerp(hot, (s.charge - 0.6) / 0.4);
  if (live && s.mode === 'ride' && state === 'play') { trail.add(s.x, y, s.z, s.h, s.ground && !s.on ? 0.05 + a * 0.08 + s.charge * 0.14 : 0, hue, height); sprayT += dt * (s.ground ? (a * a * 60 + (fwd < -0.3 ? 40 : 0)) * clamp(v / 14, 0, 1.4) : 0); while (sprayT > 1) { sprayT--; const out = -Math.sign(s.lean || 1), S = Math.sin(s.h), C = Math.cos(s.h), w = 2 + Math.random() * 4; dust.puff(s.x - C * 0.3, y + 0.1, s.z - S * 0.3, s.vx * 0.4 - S * out * w, 1.5 + Math.random() * 3, s.vz * 0.4 + C * out * w, 0.05 + Math.random() * 0.08, 0.3 + Math.random() * 0.3, s.charge > 0.5 && Math.random() < 0.5 ? hue : dirt); } }

  // Camera, behind the right shoulder.
  const menu = state === 'menu'; if (!V.set) { V.set = true; V.y = y; V.h = s.h; V.roll = V.sl = 0; V.room = 1; } V.y += (y - V.y) * ease(s.ground ? 12 : 8, dt); V.h += wrap(s.h - V.h) * ease(kick > 0.5 ? 6 : 4.6, dt); V.roll += ((tumble || menu ? 0 : s.lean) * T.camRoll * 0.6 - V.roll) * ease(10, dt);
  const gap = s.y - gy; V.sl += ((s.ground ? clamp(s.sl, -0.55, 0.35) : -clamp(gap * 0.07, 0, 0.6)) - V.sl) * ease(3.5, dt); kick *= Math.exp(-3.2 * dt); shake *= Math.exp(-7 * dt);
  const ch = menu ? V.h + 2.5 + Math.sin(time * 0.25) * 0.3 : V.h, cx = Math.cos(ch), cz = Math.sin(ch), back = menu ? 5 : T.camBack + fast * 1.6 - kick * 0.6, up = menu ? 1.9 : 3 - V.sl * 2.4 - fwd * 0.25; let room = 1; if (!menu) for (let k = 3; k <= 10; k++) { const f = k / 10, X = s.x - cx * back * f, Z = s.z - cz * back * f, Y = V.y + 1 + (up - 1) * f; if (near(X, Z).some(o => o.l && inside(o, X, Z, 0.3) && topOf(o, X, Z) > Y - 0.3 && topOf(o, X, Z) - o.deep < Y)) { room = (k - 1) / 10; break; } } V.room = room < V.room ? room : V.room + (room - V.room) * ease(3, dt);
  const px = s.x - (cx * back + cz * 0.6) * V.room, pz = s.z - (cz * back - cx * 0.6) * V.room, py = Math.max(V.y + up + (1 - V.room) * 1.5, height(px, pz) + 1); cam.position.set(px + (Math.random() - 0.5) * shake, py + (Math.random() - 0.5) * shake, pz); look.set(s.x + cx * 6, V.y + (menu ? -1.6 : 1.1 + V.sl * 5 - fwd * 0.3), s.z + cz * 6); cam.lookAt(look); cam.rotateZ(-V.roll);
  const fov = Math.min(100, baseFov + fast * 17 + kick * 8); if (Math.abs(fov - cam.fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); } world.tick(time, dt, s, cam.position); dust.tick(dt); flakes.tick(time, cam.position, v ? s.vx : 0, s.ground ? 0 : s.vy, v ? s.vz : 0);

  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').style.opacity = 0; if (state !== 'play') return; if (s.mode === 'ride') audio.ride(v, s.ground, Math.min(1, a), s.ground ? s.charge : 0, danger, time);
  const n = Math.round(v); if (n !== hud.v) $('mps').textContent = hud.v = n; if (input.live) $('dot').style.transform = `translate(${(inp.gx * 26).toFixed(1)}px,${(-inp.gy * 26).toFixed(1)}px)`;
}
// Lay a flat shape on whatever is there.
function tiltTo(m, x, y, z, o) { if (o) { const k = (o.y1 - o.y0) / (2 * o.l); n3.set(-k * o.c, 1, -k * o.s); } else n3.set(height(x - 0.5, z) - height(x + 0.5, z), 1, height(x, z - 0.5) - height(x, z + 0.5)); m.position.set(x, y + 0.06, z); m.quaternion.setFromUnitVectors(UP, n3.normalize()); }
function drawFound() { $('coins').textContent = sim.coinGot.size; $('stars').replaceChildren(...stars.map(s => { const i = document.createElement('i'); if (sim.starGot.has(s.id)) i.className = 'got'; return i; })); }

// ---- Frame timing. See clock.js for how this reaches 120. Never queue frames, and drop resolution before the frame rate drops.
const gl = renderer.getContext(), queue = [], gaps = []; let work = 0, fpsT = 0, slow = 0, ticker = null;
function frame(now) {
  if (window.__hold) return; const t0 = performance.now(); while (queue.length && (gl.getSyncParameter(queue[0].s, gl.SYNC_STATUS) === gl.SIGNALED || t0 - queue[0].t > 250)) gl.deleteSync(queue.shift().s); if (queue.length >= 2) return;
  const gap = last ? Math.max(0, now - last) : 8; last = now; if (resized) resize(); step(Math.min(gap / 1000, 0.05)); renderer.render(scene, cam); const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (f) queue.push({ s: f, t: t0 }); gl.flush();
  work += (performance.now() - t0 - work) * 0.05; gaps.push(gap); if (gaps.length > 120) gaps.shift(); if ((fpsT += gap) < 500 || gaps.length < 60) return; fpsT = 0;
  const avg = gaps.reduce((p, c) => p + c, 0) / gaps.length, want = ticker?.fast ? ticker.period : 8.33; $('fps').textContent = `${Math.round(1000 / avg)} fps, slowest ${Math.max(...gaps).toFixed(0)} ms`; if (state === 'play' && ticker?.fast && avg > want * 1.06 && work < want * 0.75) slow += 0.5; else slow = 0; if (slow >= 1.5 && scale > 0.5) { scale = Math.max(0.5, scale * 0.85); slow = 0; gaps.length = 0; resized = true; }
}

// ---- Menus
const show = id => { $('menu').hidden = id !== 'menu'; $('tune').hidden = id !== 'tune'; document.body.className = id ? 'menu' : ''; input.off = !!id; input.clear(); }, lock = on => { if (touch) try { if (on) screen.orientation.lock(screen.orientation.type).catch(() => {}); else screen.orientation.unlock(); } catch {} };
function play() { state = 'play'; show(null); lock(true); last = 0; gaps.length = 0; V.set = false; drawFound(); }
function pause() { if (state !== 'play') return; state = 'tune'; lock(false); audio.quiet(); keep(); drawPause(); show('tune'); }
function drawPause() {
  $('list').replaceChildren(...stars.map(s => { const l = document.createElement('li'); l.textContent = s.name; if (sim.starGot.has(s.id)) l.className = 'got'; return l; })); $('sound').textContent = 'Sound: ' + (audio.on ? 'on' : 'off');
  $('sliders').replaceChildren(...SLIDERS.map(([k, name, a, b, st]) => { const l = document.createElement('label'), s = document.createElement('span'), v = document.createElement('b'), i = document.createElement('input'); s.textContent = name; Object.assign(i, { type: 'range', min: a, max: b, step: st }); i.value = T[k]; const f = () => v.textContent = +(+i.value).toFixed(3); f(); i.oninput = () => { save(k, +i.value); f(); }; l.append(s, v, i); return l; }));
  $('perf').textContent = `Coins ${sim.coinGot.size} of ${coins.length}, falls ${sim.falls}, top speed ${Math.round(sim.top)} m/s. Game code uses ${work.toFixed(1)} ms of the 8.3 ms a frame has at 120. Resolution ${Math.round(scale * 100)}%, ${renderer.info.render.triangles.toLocaleString()} triangles.`;
}
let asked = false;
$('go').onclick = async () => {
  audio.start(); if (touch && !input.live && !asked) { asked = true; try { await DeviceOrientationEvent.requestPermission?.(); } catch {} input.listen(); for (let i = 0; i < 12 && !input.live; i++) await new Promise(r => setTimeout(r, 100)); }
  if (touch && !document.fullscreenElement) { try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch {} await new Promise(r => setTimeout(r, 250)); }
  input.center(); play(); if (touch && !input.live) hint('No tilt signal. Open this in Chrome and allow motion. For now, steer with your left thumb', 6);
};
const said = (id, t, was) => { $(id).textContent = t; setTimeout(() => $(id).textContent = was, 1200); };
$('pause').onclick = pause; $('close').onclick = play; $('retry').addEventListener('pointerdown', e => { e.preventDefault(); if (state === 'play') { input.clear(); buzz(15); sim.retry(); } });
$('level').addEventListener('pointerdown', e => { e.preventDefault(); input.center(); buzz(20); const c = $('level').classList; c.remove('set'); void $('level').offsetWidth; c.add('set'); }); $('center').onclick = () => { input.center(); said('center', 'Centered', 'Center the tilt'); };
$('flipSteer').onclick = () => { save('invertSteer', !T.invertSteer); said('flipSteer', 'Steering reversed', 'Reverse steering'); }; $('flipFwd').onclick = () => { save('invertFwd', !T.invertFwd); said('flipFwd', 'Push and brake reversed', 'Reverse push and brake'); }; $('sound').onclick = () => { audio.mute(audio.on); drawPause(); };
let sure = 0; $('wipe').onclick = () => { if (Date.now() - sure > 3000) { sure = Date.now(); $('wipe').textContent = 'Tap again to lose your stars'; setTimeout(() => $('wipe').textContent = 'Start over', 3000); return; } sim.starGot.clear(); sim.coinGot.clear(); sim.gemGot.clear(); sim.fails = {}; sim.falls = sim.top = 0; sim.flag = flags[0]; sim.toFlag(); keep(); play(); };
$('defaults').onclick = () => { for (const k in saved) delete saved[k]; Object.assign(T, TUNE); store.set('tune', saved); drawPause(); }; $('copy').onclick = async () => { const t = JSON.stringify(saved); try { await navigator.clipboard.writeText(t); said('copy', 'Copied', 'Copy settings'); } catch { $('perf').textContent = t; } };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); addEventListener('keydown', e => { if (e.code === 'Escape') state === 'play' ? pause() : state === 'tune' && play(); if (e.code === 'KeyR' && !e.repeat && state === 'play') sim.retry(); });

drawFound(); show('menu'); step(0.001); ticker = startClock(frame); $('go').disabled = false; $('go').textContent = 'Ride'; $('note').textContent = touch ? '' : 'On a computer: arrow keys and space.';
window.__game = { sim, world, input, inp, T, step, play, pause, renderer, cam, V, render: () => renderer.render(scene, cam), get state() { return state; } };
