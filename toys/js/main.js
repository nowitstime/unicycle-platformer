// Two tiny toys on one page: Carve (snow) and Dunes (sand). This file joins the riding rules to the screen, the sound and the phone.
import * as THREE from 'three';
import { TUNE } from './tuning.js';
import { Ride, R } from './sim.js';
import { World, Trail, Dust, Flakes, LOOK } from './view.js';
import { Sound } from './sound.js';
import { Input } from '../../old/js/input.js';
import { handOver, startClock } from '../../old/js/clock.js';
import { buildRider } from '../../old/js/world.js';

const $ = id => document.getElementById(id), touch = matchMedia('(pointer:coarse)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (r, dt) => 1 - Math.exp(-r * dt);
const store = { get(k) { try { return JSON.parse(localStorage.getItem('toys.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('toys.' + k, JSON.stringify(v)); } catch {} } };

const SLIDERS = [['steerDeg', 'Tilt for a full lean', 12, 45, 1], ['camRoll', 'How much the world tips', 0, 1, 0.05], ['camBack', 'Camera distance', 4, 10, 0.2], ['turn', 'Carve: turning', 1, 4, 0.1], ['charge', 'Carve: how fast you wind up', 0.5, 3, 0.05], ['kick', 'Carve: speed from letting go', 2, 14, 0.5], ['risk', 'Carve: danger of a deep lean', 0, 3, 0.1], ['jump', 'Carve: jump', 3, 12, 0.2], ['heavy', 'Dunes: weight while holding', 1, 3, 0.1], ['dive', 'Dunes: dive in the air', 1, 4, 0.1], ['splat', 'Dunes: hardest landing you survive', 15, 60, 1], ['gravity', 'Gravity', 12, 36, 1], ['drag', 'Air drag', 0.001, 0.01, 0.0005]];
const saved = store.get('tune') || {}, T = { ...TUNE, ...saved, scheme: 'tilt', fwdDeg: 90, neutral: 0.5, invertFwd: false, dragPx: 70 };
const save = (k, v) => { T[k] = saved[k] = v; store.set('tune', saved); };

const renderer = new THREE.WebGLRenderer({ canvas: handOver($('c')), antialias: true, powerPreference: 'high-performance', stencil: false }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70, 1, 0.2, 900);
let scale = 1, resized = false, baseFov = 70;
function resize() { resized = false; const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * scale); renderer.setSize(w, h, false); cam.aspect = w / h; baseFov = w > h ? 54 : 72; cam.fov = baseFov; cam.updateProjectionMatrix(); }
addEventListener('resize', () => { resized = true; }); resize();

const audio = new Sound(), input = new Input($('touch'), T), inp = { steer: 0, hold: false, press: false }, buzz = p => { if (touch) try { navigator.vibrate?.(p); } catch {} };
const riderMat = new THREE.MeshLambertMaterial({ vertexColors: true }), rider = buildRider(riderMat, scene), trail = new Trail(scene), dust = new Dust(scene), flakes = new Flakes(scene);
const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.6, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1b2a55', transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })); const ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.28, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.95, depthTest: false })), spot = {}; scene.add(shadow, ring);

let state = 'menu', ride, world, toy = '', time = 0, last = 0, kick = 0, shake = 0, squash = 0, squashV = 0, hintT = 0, tumble = null, sprayT = 0, told = {}, rolling = 0;
const view = { x: 0, y: 0, z: 0, h: 0, roll: 0, up: 0, set: false }, look = new THREE.Vector3(), normal = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), hue = new THREE.Color(), cold = new THREE.Color(), warm = new THREE.Color('#e8549c'), hot = new THREE.Color('#ffb400'), white = new THREE.Color(), slope = [0, 0];
const rides = {};
function setToy(id) {
  if (id !== toy) {
    world?.remove(); toy = id; document.body.dataset.toy = id; if (!rides[id]) { rides[id] = new Ride(id, T); rides[id].best = store.get('best.' + id) || 0; } ride = rides[id];
    world = new World(scene, ride.land, id); cold.set(LOOK[id].trail); white.set(LOOK[id].dust); flakes.mesh.material.color.set(LOOK[id].dust); flakes.mesh.material.opacity = id === 'snow' ? 0.8 : 0.45;
  }
  const best = ride.best; ride.reset(); ride.best = demo = best; tumble = null; trail.clear(); view.set = false; world.follow(ride.x, Infinity, ride.got); hud.run = hud.best = -1; $('pop').classList.remove('go'); $('hint').style.opacity = 0;
}

const hint = (t, s = 2.6) => { $('hint').textContent = t; $('hint').style.opacity = 1; hintT = s; }, pop = t => { const p = $('pop'); p.textContent = t; p.classList.remove('go'); void p.offsetWidth; p.classList.add('go'); };
const puffs = (n, sp, up, size, color) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = sp * (0.3 + Math.random() * 0.7); dust.puff(ride.x, ride.y + 0.15, ride.z, Math.cos(a) * s + ride.vx * 0.5, up * (0.3 + Math.random()), Math.sin(a) * s + ride.vz * 0.5, size * (0.5 + Math.random() * 0.8), 0.35 + Math.random() * 0.4, color); } };
function handle(e) {
  const chain = e.chain > 1 ? ' x' + e.chain : '';
  if (e.type === 'kick') { audio.kick(e.power, e.chain); kick = Math.max(kick, e.power * 1.1); if (e.power > 0.35) { buzz(10 + e.power * 22 | 0); puffs(4 + e.power * 16 | 0, 5, 4, 0.13, e.power > 0.9 ? hot : white); } if (e.power > 0.9) pop('Full send' + chain); else if (e.chain > 2 && e.power > 0.5) pop('x' + e.chain); told.kick = true; }
  if (e.type === 'full') { audio.full(); buzz(8); }
  if (e.type === 'jump') { audio.jump(); squashV += 5; if (e.power > 0.45) { audio.whoosh(1); kick = Math.max(kick, 0.5); } }
  if (e.type === 'spring') { audio.jump(); squashV += 4; }
  if (e.type === 'land') { squashV -= clamp(e.hit * 0.45, 1, 8); shake = Math.max(shake, clamp((e.hit - 9) * 0.012, 0, 0.25)); audio.land(clamp(e.hit * 0.5, 1, 10)); puffs(clamp(e.hit, 4, 22) | 0, 5, 3, 0.14, white); if (e.clean) { audio.smooth(e.chain); kick = Math.max(kick, 0.7); buzz(18); pop((toy === 'dunes' ? 'Smooth' : e.spun > 1 ? 'Double flip' : e.spun ? 'Flip' : 'Air') + chain); } }
  if (e.type === 'coin') { world.take(e.id); audio.coin(coinRun = time - coinT < 1 ? coinRun + 1 : 0); coinT = time; }
  if (e.type === 'close') { audio.close(); buzz(12); pop('Close!'); }
  if (e.type === 'crash') { audio.crash('hit'); audio.windUp(0, 0, 0); buzz([30, 30, 50]); shake = 0.5; puffs(34, 8, 7, 0.2, white); tumble = { t: 0, side: e.side, y: 0.2, vy: 6, a: 0 }; hint(e.kind === 'slide' ? (e.v < 12 ? 'Too slow to lean that far' : 'Leaned too long. Swing across sooner') : e.kind === 'splat' ? 'Land on a slope that goes down' : 'Ouch', 1.6); store.set('best.' + toy, ride.best); }
  if (e.type === 'up') { tumble = null; trail.clear(); }
}
let demo = 0, coinT = 0, coinRun = 0; const hud = { run: -1, best: -1, v: -1 };

function step(dt) {
  time += dt; input.read(dt, inp);
  if (state === 'play') { const n = Math.ceil(dt / 0.0084); for (let i = 0; i < n; i++) { ride.step(inp.steer, inp.hold, inp.press, dt / n); inp.press = false; } for (const e of ride.events) handle(e); ride.events.length = 0; }
  else if (state === 'menu') { ride.step(0.8 * Math.sin(time * 2.2), false, false, dt); ride.safe = 3; ride.best = demo; ride.passed.clear(); for (const e of ride.events) { if (e.type === 'coin') world.take(e.id); } ride.events.length = 0; }
  const r = ride, L = r.land, live = state !== 'tune', fast = clamp(r.v / 36, 0, 1.2), snow = toy === 'snow'; if (!live) dt = 0;

  // Rider
  squashV += (-squash * 380 - squashV * 19) * Math.min(dt, 0.02); squash += squashV * Math.min(dt, 0.02); const crouch = r.heavy && r.mode === 'ride' ? -0.24 : -0.1 * r.charge, q = clamp(squash, -0.35, 0.35) + (view.crouch = mix(view.crouch || 0, crouch, ease(18, dt)));
  rider.root.position.set(r.x, r.y + R, r.z); rider.root.rotation.y = -r.h;
  view.pitch = mix(view.pitch || 0, r.ground ? Math.atan(r.sl) * 0.3 : clamp(r.vy * 0.018, -0.35, 0.3), ease(12, dt));
  if (tumble) { const c = tumble; c.t += dt; c.vy -= 24 * dt; c.y = Math.max(0, c.y + c.vy * dt); if (c.y === 0 && c.vy < 0) c.vy *= -0.4; c.a += dt * 9 * Math.exp(-c.t * 1.6); rider.body.position.set(c.t * 1.5, c.y - 0.2, c.side * c.t); rider.body.rotation.set(c.a * c.side, 0, -c.a); rider.uni.position.set(c.t * 2, Math.max(0, c.y * 0.5 - 0.2), -c.side * c.t * 1.4); rider.uni.rotation.set(clamp(c.t * 5, 0, 1.45), 0, 0); rider.tilt.rotation.set(0, 0, 0); rider.tilt.position.y = 0; rider.tilt.scale.setScalar(1); }
  else {
    rider.body.position.set(0, 0, 0); rider.uni.position.set(0, 0, 0); rider.uni.rotation.set(0, 0, 0); const shiver = r.risk > 0.2 ? Math.sin(time * 75) * 0.09 * r.risk : 0; rider.body.rotation.set(-r.lean * 0.3 + shiver, 0, -0.12 - fast * 0.18 - (r.heavy ? 0.45 : 0));
    let turn = 0; if (r.flip?.n) { const t = clamp(r.flip.t / r.flip.len, 0, 1); turn = r.flip.n * 6.2832 * (t * t * (3 - 2 * t)); }
    rider.tilt.rotation.set(r.lean * (r.ground ? 0.95 : 0.5) + shiver, 0, view.pitch + turn); rider.tilt.position.set(Math.sin(view.pitch + turn) * 0.8 * (turn ? 1 : 0), turn ? 0.8 - Math.cos(turn) * 0.8 : 0, 0); rider.tilt.scale.set(1 - q * 0.45, 1 + q, 1 - q * 0.45);
  }
  if (live) rolling += r.v * dt / R; rider.pose(rolling, tumble ? 1 : r.risk, !r.ground, time, !!r.flip?.n);
  L.slope(r.x, r.z, slope); normal.set(-slope[0], 1, -slope[1]).normalize(); const gy = L.height(r.x, r.z); shadow.position.set(r.x, gy + 0.05, r.z); shadow.quaternion.setFromUnitVectors(UP, normal); shadow.scale.setScalar(1 + clamp((r.y - gy) * 0.05, 0, 0.8)); shadow.visible = !tumble;
  // Where you will come down: green on a slope that carries you on.
  const land = !snow && !r.ground && r.mode === 'ride' && r.air > 0.12 && r.landing(inp.hold, spot); ring.visible = !!land && spot.t > 0.1; if (ring.visible) { ring.position.set(spot.x, spot.y + 0.1, spot.z); ring.quaternion.setFromUnitVectors(UP, normal.set(-spot.sx, 1, -spot.sz).normalize()); ring.scale.setScalar(1.1 + spot.t * 0.9); ring.material.color.set(spot.down ? '#7dff5a' : '#ffffff'); }

  // The line behind you and the spray off the wheel: blue at first, then pink, and gold when you are fully wound up.
  const power = snow ? r.charge : r.heavy && r.ground && r.sl < 0 ? 0.6 : 0, a = Math.abs(r.lean); if (!snow) hue.copy(power ? hot : cold); else if (power < 0.6) hue.copy(cold).lerp(warm, clamp((power - 0.25) / 0.35, 0, 1)); else hue.copy(warm).lerp(hot, (power - 0.6) / 0.4);
  if (live && r.mode === 'ride') {
    trail.add(r.x, r.y, r.z, r.h, r.ground ? 0.07 + (snow ? a * 0.13 + power * 0.12 : power * 0.2) : 0, hue, L);
    sprayT += dt * (r.ground ? (snow ? a * a * 95 : power * 90) * clamp(r.v / 14, 0.2, 1.4) : 0);
    while (sprayT > 1) { sprayT--; const out = -Math.sign(r.lean || 1), s = Math.sin(r.h), c = Math.cos(r.h), w = snow ? 2.5 + Math.random() * 5 * a : (Math.random() - 0.5) * 6; dust.puff(r.x - c * 0.3, r.y + 0.1, r.z - s * 0.3, r.vx * 0.45 - s * out * w, 1.5 + Math.random() * (2 + a * 3), r.vz * 0.45 + c * out * w, 0.05 + Math.random() * 0.1, 0.3 + Math.random() * 0.35, power > 0.5 && Math.random() < power * 0.55 ? hue : white); }
  }

  // Camera: low behind the shoulder. It tips with you, as if you were holding the horizon in your hands.
  const V = view, menu = state === 'menu'; if (!V.set) { V.set = true; V.y = r.y; V.h = r.h; V.roll = V.sl = 0; }
  V.y += (r.y - V.y) * ease(r.ground ? 13 : 9, dt); V.h += (r.h - V.h) * ease(3.4, dt); V.roll += ((tumble ? 0 : r.lean) * T.camRoll * 0.62 - V.roll) * ease(11, dt); V.sl += ((r.ground ? clamp(r.sl, -0.55, 0.4) : clamp((L.height(r.x + r.vx, r.z + r.vz) - r.y) / Math.max(8, r.v), -0.8, 0.2)) - V.sl) * ease(3.5, dt);
  kick *= Math.exp(-3.2 * dt); shake *= Math.exp(-7 * dt); const cx = Math.cos(V.h), cz = Math.sin(V.h), back = T.camBack + fast * 1.4 - kick * 0.7, up = (snow ? 2.9 : 5.2) - V.sl * 2.6, px = r.x - cx * back - cz * 0.5, pz = r.z - cz * back + cx * 0.5, py = Math.max(V.y + up, L.height(px, pz) + 1.1);
  cam.position.set(px + (Math.random() - 0.5) * shake, py + (Math.random() - 0.5) * shake, pz); look.set(r.x + cx * 6, V.y + (snow ? 1.1 : 0.2) + V.sl * 5 + (menu ? -2.6 : 0), r.z + cz * 6); cam.up.copy(UP); cam.lookAt(look); cam.rotateZ(-V.roll);
  const fov = Math.min(102, baseFov + fast * 17 + kick * 9); if (Math.abs(fov - cam.fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); }
  world.follow(r.x, 5, r.got); world.tick(time, dt, cam.position); dust.tick(dt); flakes.tick(time, cam.position, r.vx, r.ground ? 0 : r.vy, r.vz);

  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').style.opacity = 0;
  if (state !== 'play') return;
  if (r.mode === 'ride') { audio.windUp(snow && r.ground ? r.charge : 0, r.risk, time); audio.edge(snow ? a : power * 0.4, r.v, r.ground); }
  const m = Math.floor(r.run), b = Math.floor(r.best), v = Math.round(r.v); if (m !== hud.run) $('dist').textContent = hud.run = m; if (b !== hud.best && (b > m || hud.best < 0 || b % 10 === 0)) { hud.best = b; $('best').textContent = b > m ? 'best ' + b : 'best yet'; } if (v !== hud.v) $('mps').textContent = hud.v = v;
  // Said once, only to someone who has not found it alone.
  if (snow && !told.kick && !told.a && r.run > 45) { told.a = 1; hint('Tilt left, then right, and keep swinging'); }
  if (!snow && inp.hold) told.hold = true; if (!snow && !told.hold && !told.b && r.run > 45) { told.b = 1; hint('Hold a finger down on the way downhill'); }
}

// ---- Frame timing, as in the first game: never queue frames, and drop resolution before the frame rate drops.
const gl = renderer.getContext(), queue = [], gaps = []; let work = 0, fpsT = 0, slow = 0, ticker = null;
function frame(now) {
  if (window.__hold) return; const t0 = performance.now();
  while (queue.length && (gl.getSyncParameter(queue[0].s, gl.SYNC_STATUS) === gl.SIGNALED || t0 - queue[0].t > 250)) gl.deleteSync(queue.shift().s);
  if (queue.length >= 2) return;
  const gap = last ? Math.max(0, now - last) : 8; last = now; if (resized) resize();
  step(Math.min(gap / 1000, 0.05)); renderer.render(scene, cam);
  const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) queue.push({ s, t: t0 }); gl.flush();
  work += (performance.now() - t0 - work) * 0.05; gaps.push(gap); if (gaps.length > 120) gaps.shift(); if ((fpsT += gap) < 500 || gaps.length < 60) return; fpsT = 0;
  const avg = gaps.reduce((p, q) => p + q, 0) / gaps.length, want = ticker?.fast ? ticker.period : 8.33; $('fps').textContent = `${Math.round(1000 / avg)} fps, slowest ${Math.max(...gaps).toFixed(0)} ms`;
  if (state === 'play' && ticker?.fast && avg > want * 1.06 && work < want * 0.75) slow += 0.5; else slow = 0; if (slow >= 1.5 && scale > 0.5) { scale = Math.max(0.5, scale * 0.85); slow = 0; gaps.length = 0; resized = true; }
}

// ---- Menus
const show = id => { $('menu').hidden = id !== 'menu'; $('tune').hidden = id !== 'tune'; document.body.classList.toggle('menu', !!id); input.off = !!id; input.clear(); };
const lock = on => { if (touch) try { if (on) screen.orientation.lock(screen.orientation.type).catch(() => {}); else screen.orientation.unlock(); } catch {} };
function play() { state = 'play'; show(null); lock(true); last = 0; gaps.length = 0; }
function pause() { if (state !== 'play') return; state = 'tune'; lock(false); audio.windUp(0, 0, 0); audio.edge(0, 0, true); store.set('best.' + toy, ride.best); drawTune(); show('tune'); }
function drawTune() {
  $('score').textContent = `${toy === 'snow' ? 'Carve' : 'Dunes'}: longest ride ${Math.floor(ride.best)} m, top speed ${Math.round(ride.top)} m/s, ${ride.falls} falls.`; $('sound').textContent = 'Sound: ' + (audio.on ? 'on' : 'off');
  $('sliders').replaceChildren(...SLIDERS.filter(([, n]) => !n.includes(':') || n.startsWith(toy === 'snow' ? 'Carve' : 'Dunes')).map(([k, name, a, b, st]) => { const l = document.createElement('label'), s = document.createElement('span'), v = document.createElement('b'), i = document.createElement('input'); s.textContent = name; Object.assign(i, { type: 'range', min: a, max: b, step: st }); i.value = T[k]; const f = () => v.textContent = +(+i.value).toFixed(4); f(); i.oninput = () => { save(k, +i.value); f(); }; l.append(s, v, i); return l; }));
  $('perf').textContent = `Game code uses ${work.toFixed(1)} ms of the 8.3 ms a frame has at 120. Resolution ${Math.round(scale * 100)}%, ${renderer.info.render.triangles.toLocaleString()} triangles.`;
}
let asked = false;
async function begin(id) {
  audio.start(); setToy(id);
  if (touch && !input.live && !asked) {
    asked = true; try { await DeviceOrientationEvent.requestPermission?.(); } catch {}
    input.listen(); for (let i = 0; i < 12 && !input.live; i++) await new Promise(r => setTimeout(r, 100));
  }
  if (touch && !document.fullscreenElement) { try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch {} await new Promise(r => setTimeout(r, 250)); }
  input.center(true); setToy(id); play(); if (touch && !input.live) hint('No tilt signal. Open this in Chrome and allow motion. For now: left thumb steers', 5);
}
$('snow').onclick = () => begin('snow'); $('dunes').onclick = () => begin('dunes');
$('swap').onclick = () => { store.set('best.' + toy, ride.best); setToy(toy === 'snow' ? 'dunes' : 'snow'); input.clear(); pop(toy === 'snow' ? 'Carve' : 'Dunes'); };
$('gear').onclick = pause; $('close').onclick = play; $('toMenu').onclick = () => { state = 'menu'; setToy(toy); show('menu'); };
$('center').onclick = () => { input.center(); $('center').textContent = 'Tilt center set'; setTimeout(() => $('center').textContent = 'Reset tilt center', 1200); };
$('flipSteer').onclick = () => { save('invertSteer', !T.invertSteer); $('flipSteer').textContent = 'Steering reversed'; setTimeout(() => $('flipSteer').textContent = 'Reverse steering', 1200); };
$('sound').onclick = () => { audio.mute(audio.on); drawTune(); };
$('defaults').onclick = () => { for (const k in saved) delete saved[k]; Object.assign(T, TUNE); store.set('tune', saved); drawTune(); };
$('copy').onclick = async () => { const t = JSON.stringify(saved); try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Copied'; } catch { $('perf').textContent = t; } setTimeout(() => $('copy').textContent = 'Copy settings', 1200); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('keydown', e => { if (e.code === 'Escape') state === 'play' ? pause() : state === 'tune' && play(); });

setToy('snow'); show('menu'); step(0.001); ticker = startClock(frame); $('snow').disabled = $('dunes').disabled = false; $('note').textContent = touch ? 'Hold the phone upright. Sound on is better.' : 'On a computer: arrow keys and space.';
window.__toy = { get ride() { return ride; }, get world() { return world; }, input, inp, T, step, begin, setToy, renderer, render: () => renderer.render(scene, cam), get state() { return state; } };
