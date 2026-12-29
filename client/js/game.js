// İstemci oyun döngüsü: girdi, öngörü, ara değerleme ve çizim.
import * as THREE from 'three';
import { B, CMD_DT, INTERP_DELAY, HALF, MODES, TEAM_NAMES, heightOf, eyeOf } from '/shared/constants.js';
import { WEAPONS, WEAPON_IDS } from '/shared/weapons.js';
import { MAP, siteAt } from '/shared/map.js';
import { World, rayPlayer } from '/shared/world.js';
import { step, cloneSim, recoilOf, spreadOf, curWeapon, dirFrom } from '/shared/sim.js';
import { net } from './net.js';
import { settings } from './settings.js';
import { play, listener } from './audio.js';
import { buildWorld } from './world.js';
import { Character, viewModel, gunMesh, muzzleZ, nameTag } from './models.js';
import { Effects } from './effects.js';
import * as hud from './hud.js';

const { $ } = hud;
const world = new World(MAP);
const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: settings.quality > 0, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 1, 0.05, 600); camera.rotation.order = 'YXZ';
const vScene = new THREE.Scene(), vCam = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
vScene.add(new THREE.HemisphereLight(0xdfeaf2, 0xa88a60, 2)); { const l = new THREE.DirectionalLight(0xffe7bd, 2); l.position.set(1, 2, 1); vScene.add(l); }
const { sun } = buildWorld(scene), fx = new Effects(scene);

const lerp = (a, b, k) => a + (b - a) * k;
const angLerp = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

export const G = {
  active: false, id: 0, room: '', opts: { mode: 'dm' }, st: { sc: [0, 0, 0] }, me: { al: 0 }, sim: null, board: new Map(), remote: new Map(), now: 0, rtt: 0, fps: 0, myTeam: 3, viewer: null, site: null,
  isMate(id) { const p = this.board.get(id); return MODES[this.opts.mode].teams && p?.team === this.myTeam; },
};
export const input = { keys: 0, yaw: 0, pitch: 0, slot: -1, on: false };

let offset = null, seq = 0, pending = [], outbox = [], acc = 0, prev = null, err = { x: 0, y: 0, z: 0 }, eyeY = null, vm = null, vmId = '', vmKick = 0, bob = 0, punch = [0, 0], sway = [0, 0], specId = 0, killer = 0, beepAt = 0;
const snaps = [], drops = new Map(), nades = new Map(), corpses = [], tags = new Map();
let bombMesh = null;

export function applyQuality() {
  const q = settings.quality; renderer.setPixelRatio(Math.min(devicePixelRatio, [0.75, 1, 2][q])); const size = [1024, 2048, 4096][q];
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  renderer.shadowMap.autoUpdate = q > 0; renderer.shadowMap.needsUpdate = true; resize();
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = vCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vCam.updateProjectionMatrix(); }
addEventListener('resize', resize); applyQuality();

function setBoard(bd) {
  G.board = new Map(bd.map(([id, name, team, bot, k, a, d, score, ping, alive, level]) => [id, { id, name, team, bot, k, a, d, score, ping, alive, level }]));
  const t = G.board.get(G.id)?.team ?? 3; if (t !== G.myTeam) { G.myTeam = t; for (const p of G.remote.values()) removeRemote(p); tags.clear(); vmId = ''; }
  if (!$('#board').hidden) hud.drawBoard(G);
}
export function enter(m) {
  leave(); Object.assign(G, { active: true, id: m.id, room: m.room, opts: m.opts, st: m.st, myTeam: 3, me: { al: 0 } });
  offset = m.time - performance.now() / 1000; G.now = m.time; seq = 0; setBoard(m.board); for (const s of m.smokes) fx.smoke(s, m.time);
}
export function leave() {
  G.active = false; G.sim = null; prev = null; pending = []; outbox = []; snaps.length = 0; for (const p of [...G.remote.values()]) removeRemote(p);
  for (const m of [drops, nades]) { for (const o of m.values()) scene.remove(o); m.clear(); } for (const c of corpses) scene.remove(c.root); corpses.length = 0; if (bombMesh) scene.remove(bombMesh); bombMesh = null; fx.clear(); G.viewer = null; specId = 0;
}
function removeRemote(p) { scene.remove(p.ch.root); if (p.tag) scene.remove(p.tag); p.ch.dispose(); G.remote.delete(p.id); }

// --- Snapshot ---
export function onSnapshot(m) {
  if (!G.active) return;
  const s = m.tm - performance.now() / 1000; offset = Math.abs(s - offset) > 1 ? s : offset + (s - offset) * (s > offset ? 0.2 : 0.02);
  snaps.push({ t: m.tm, p: new Map(m.p.map((a) => [a[0], a])) }); while (snaps.length > 40) snaps.shift();
  if (m.st) G.st = m.st; if (m.bd) setBoard(m.bd);
  const me = m.me, was = G.me.al; G.me = me;
  if (me.s) {
    pending = pending.filter((c) => c.s > me.a);
    const old = was && G.sim; const sim = me.s; const trash = [];
    for (const c of pending) step(sim, c, world, trash);
    if (old) { const dx = old.x - sim.x, dy = old.y - sim.y, dz = old.z - sim.z; if (Math.hypot(dx, dy, dz) < 2) { err.x += dx; err.y += dy; err.z += dz; if (prev) { prev.x -= dx; prev.y -= dy; prev.z -= dz; } } else { prev = null; err = { x: 0, y: 0, z: 0 }; } } else { prev = null; eyeY = null; err = { x: 0, y: 0, z: 0 }; }
    G.sim = sim;
  } else { G.sim = null; pending = []; }
  syncItems(drops, m.d || [], (d) => { const o = gunMesh(d[1]); o.scale.setScalar(1.15); o.rotation.set(0, d[0], d[1] === 'bomb' ? 0 : Math.PI / 2); o.position.set(d[2], d[3] + 0.06, d[4]); o.userData = { w: d[1] }; o.castShadow = true; return o; });
  syncItems(nades, m.n || [], (d) => { const o = gunMesh(d[1]); o.position.set(d[2], d[3], d[4]); o.userData = { to: new THREE.Vector3() }; return o; }, (o, d) => o.userData.to.set(d[2], d[3], d[4]));
  for (const e of me.e || []) onPrivate(e); for (const e of m.e || []) onEvent(e);
}
function syncItems(map, list, make, upd) {
  const ids = new Set(); for (const d of list) { ids.add(d[0]); let o = map.get(d[0]); if (!o) { o = make(d); map.set(d[0], o); scene.add(o); } upd?.(o, d); }
  for (const [id, o] of map) if (!ids.has(id)) { scene.remove(o); map.delete(id); }
}
function onPrivate(e) {
  if (e.k === 'spawn') { input.yaw = e.y; input.pitch = 0; specId = 0; killer = 0; }
  else if (e.k === 'hm') { hud.hitmark(e.h, e.x); play('hit', null, e.h); if (e.x) play('killed'); }
  else if (e.k === 'hurt') { const v = G.sim || camera.position; hud.hurtFrom(input.yaw - Math.atan2(-(e.x - v.x), -(e.z - v.z))); play('hurt'); punch[0] += 0.012; }
  else if (e.k === 'blind') { hud.blind(e.d); play('ring', null, Math.min(2.5, e.d)); }
  else if (e.k === 'dead') { killer = e.by; specId = e.by; setTimeout(() => { if (specId === killer) specId = 0; }, 2500); }
  else if (e.k === 'msg') hud.banner(e.m, '', 't1', 2200); else if (e.k === 'level') { hud.banner(`Seviye ${e.n + 1}`, '', '', 1300); play('start'); }
}
const at = (id) => (id === G.id ? null : G.remote.get(id));
function onEvent(e) {
  const p = e.id !== undefined ? at(e.id) : null; if (e.id !== undefined && e.id !== G.id && !p) return;
  switch (e.k) {
    case 'shot': if (!p) return; {
      p.shotT = G.now; p.ch.kick = 1; const o = [p.x, p.y + 1.45 - 0.5 * p.cr, p.z], f = dirFrom(p.yaw, p.pitch), mz = [o[0] + f[0] * 0.9, o[1] + f[1] * 0.9 - 0.05, o[2] + f[2] * 0.9];
      play('shot', p, e.w); fx.muzzle(...mz); for (const q of e.e) shotFx(mz, q, q[3]); } return;
    case 'knife': if (p) play('knife', p); return; case 'throw': if (p) play('throw', p); return; case 'step': if (p) play('step', p); return; case 'land': if (p) play('land', p); return; case 'reload': if (p) play('reload', p); return;
    case 'plant': play('plant', p); return; case 'defuse': play('defuse', p); return;
    case 'bounce': play('bounce', e); return; case 'boom': fx.boom(e.x, e.y, e.z, e.big); play('boom', e, e.big); { const d = Math.hypot(camera.position.x - e.x, camera.position.z - e.z); if (d < (e.big ? 60 : 14)) punch[0] += e.big ? 0.08 : 0.03; } return;
    case 'flash': fx.flash(e.x, e.y, e.z); play('flash', e); return; case 'smoke': fx.smoke(e, G.now); play('smoke', e); return;
    case 'clear': fx.clear(); for (const c of corpses) { scene.remove(c.root); c.dispose(); } corpses.length = 0; return;
    case 'kill': { const v = G.board.get(e.v), a = G.board.get(e.a); if (v) hud.killLine(a, v, e, e.a === G.id || e.v === G.id, G.board.get(e.as)); fall(e); return; }
    case 'planted': hud.banner('Bomba kuruldu', `${e.site} bölgesi, 40 saniye`, 't1'); play('beep', e); return;
    case 'round': hud.banner(`Raunt ${e.n}`, '', '', 2000); play('start'); return;
    case 'roundEnd': hud.banner(`${TEAM_NAMES[e.w]} raundu kazandı`, e.text, 't' + e.w, 4500); play(e.w === G.myTeam ? 'win' : 'lose'); return;
    case 'swap': hud.toast('Devre arası: taraflar değişti'); return;
    case 'over': { const teams = MODES[G.opts.mode].teams; hud.banner(e.text || `${TEAM_NAMES[e.w]} maçı kazandı`, 'Yeni maç birazdan başlıyor', teams ? 't' + e.w : '', 9000); play((teams ? e.w === G.myTeam : e.w === G.id) ? 'win' : 'lose'); G.showBoard?.(true); return; }
    case 'restart': G.showBoard?.(false); return;
  }
}
function shotFx(from, to, kind) {
  fx.tracer(from, to); if (!kind) return; const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], l = Math.hypot(dx, dy, dz) || 1;
  if (kind === 2) { fx.spray(to, [-dx / l, -dy / l, -dz / l], 7, 0x9c1f16, 2.2, 0.03); return; }
  const h = world.raycast(...from, dx / l, dy / l, dz / l, l + 0.3); if (h) fx.impact([from[0] + dx / l * h.t, from[1] + dy / l * h.t, from[2] + dz / l * h.t], h.n, h.box.mat);
}
function fall(e) {
  const p = G.remote.get(e.v); let ch;
  if (p) { ch = p.ch; scene.remove(ch.root); if (p.tag) scene.remove(p.tag); G.remote.delete(e.v); p.gone = true; } else { ch = new Character(G.board.get(e.v)?.team, e.v); }
  ch.root.position.set(e.x, e.y, e.z); ch.root.rotation.set(0, e.yw, 0, 'YXZ'); ch.dead = 0.001; ch.side = e.v % 2 ? 1 : -1; scene.add(ch.root); corpses.push(ch);
  if (corpses.length > 14) { const c = corpses.shift(); scene.remove(c.root); c.dispose(); }
}

// --- Kendi olaylarımız (öngörü) ---
function localEvent(e) {
  if (e.k === 'shot') {
    play('shot', null, e.w); vmKick = 1; const w = WEAPONS[e.w], d0 = dirFrom(input.yaw, input.pitch), r = [Math.cos(input.yaw), 0, -Math.sin(input.yaw)];
    const mz = [e.o[0] + d0[0] * 0.8 + r[0] * 0.13, e.o[1] + d0[1] * 0.8 - 0.1, e.o[2] + d0[2] * 0.8 + r[2] * 0.13]; if (!w.zoom) fx.muzzle(...mz); else fx.glow(...mz, 14);
    for (const d of e.d) {
      const h = world.raycast(...e.o, ...d, 150); let t = h ? h.t : 150, kind = h ? 1 : 0;
      for (const p of G.remote.values()) { const q = rayPlayer(...e.o, ...d, p.x, p.y, p.z, 1.8 - 0.5 * p.cr, t); if (q) { t = q.t; kind = 2; } }
      shotFx(mz, [e.o[0] + d[0] * t, e.o[1] + d[1] * t, e.o[2] + d[2] * t], kind);
    }
  } else if (e.k === 'knife') { play('knife'); vmKick = -1.6; const h = world.raycast(...e.o, ...e.d, 1.9); if (h) fx.spray([e.o[0] + e.d[0] * h.t, e.o[1] + e.d[1] * h.t, e.o[2] + e.d[2] * h.t], h.n, 4, 0xcbb48a); }
  else if (['step', 'reload', 'switch', 'empty', 'zoom', 'throw'].includes(e.k)) play(e.k); else if (e.k === 'land' && e.v > 4) play('land');
}
function tickInput() {
  const c = { s: ++seq, b: input.on ? input.keys : 0, y: input.yaw, p: input.pitch, w: input.slot, r: G.now - INTERP_DELAY }; input.slot = -1;
  outbox.push([c.s, c.b, +c.y.toFixed(5), +c.p.toFixed(5), c.w, +c.r.toFixed(3)]); c.y = +c.y.toFixed(5); c.p = +c.p.toFixed(5);
  if (!G.sim) return; prev = { x: G.sim.x, y: G.sim.y, z: G.sim.z }; pending.push(c); if (pending.length > 90) pending.shift();
  const out = []; step(G.sim, c, world, out); for (const e of out) localEvent(e);
}

// --- Diğer oyuncular ---
function updateRemote(dt) {
  const rt = G.now - INTERP_DELAY; let i = snaps.length - 1; while (i > 0 && snaps[i].t > rt) i--; const a = snaps[i], b = snaps[Math.min(i + 1, snaps.length - 1)]; if (!a) return;
  const k = b === a ? 0 : Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t))), latest = snaps[snaps.length - 1];
  for (const [id, q] of b.p) {
    if (id === G.id || !G.board.has(id)) continue; const o = a.p.get(id) || q; let p = G.remote.get(id);
    if (!p) { if (!latest.p.has(id)) continue; const info = G.board.get(id); p = { id, ch: new Character(info.team, id), shotT: -9, x: q[1], y: q[2], z: q[3], cr: 0 }; scene.add(p.ch.root); if (G.isMate(id)) { p.tag = nameTag(info.name, '#a9efb8'); scene.add(p.tag); } G.remote.set(id, p); }
    const far = Math.hypot(q[1] - o[1], q[3] - o[3]) > 3, kk = far ? 1 : k, x = lerp(o[1], q[1], kk), y = lerp(o[2], q[2], kk), z = lerp(o[3], q[3], kk);
    const vx = (q[1] - o[1]) / (b.t - a.t || 1), vz = (q[3] - o[3]) / (b.t - a.t || 1), sp = far ? 0 : Math.hypot(vx, vz);
    p.x = x; p.y = y; p.z = z; p.yaw = angLerp(o[4], q[4], k); p.pitch = lerp(o[5], q[5], k); p.cr = lerp(o[6], q[6], k); p.flags = q[7]; p.gun = WEAPON_IDS[q[8]]; p.speed = lerp(p.speed || 0, sp, Math.min(1, dt * 12));
    p.ch.setGun(p.gun); p.ch.root.position.set(x, y, z); p.ch.update(dt, p.yaw, p.pitch, p.cr, p.speed, -Math.sin(p.yaw) * vx - Math.cos(p.yaw) * vz, q[7] & 1); p.ch.root.visible = !(q[7] & 8 && Math.floor(G.now * 10) % 3 === 0);
    if (p.tag) { p.tag.position.set(x, y + 2.05 - 0.5 * p.cr, z); const d = camera.position.distanceTo(p.tag.position); p.tag.scale.set(1.3, 0.245, 1).multiplyScalar(Math.max(0.8, d * 0.075)); }
  }
  for (const p of [...G.remote.values()]) if (!b.p.has(p.id)) removeRemote(p);
}

export function cycleSpec(dir) { const l = specList(); if (l.length) { const i = l.findIndex((p) => p.id === specId); specId = l[(i + dir + l.length) % l.length].id; killer = 0; } }
const specList = () => { const all = [...G.remote.values()]; const m = MODES[G.opts.mode].teams && G.myTeam < 3 ? all.filter((p) => G.isMate(p.id)) : all; return m.length ? m : all; };

function updateCamera(dt, t) {
  let fov = settings.fov; G.specName = '';
  if (G.active && G.sim) {
    const s = G.sim, k = acc / CMD_DT, d = Math.exp(-dt * 12); err.x *= d; err.y *= d; err.z *= d;
    const px = (prev ? lerp(prev.x, s.x, k) : s.x) + err.x, py = (prev ? lerp(prev.y, s.y, k) : s.y) + err.y, pz = (prev ? lerp(prev.z, s.z, k) : s.z) + err.z;
    // Basamaklarda göz yüksekliğini yumuşat
    eyeY = eyeY === null || Math.abs(eyeY - py) > 1 ? py : s.gr ? lerp(eyeY, py, Math.min(1, dt * 16)) : py;
    const w = curWeapon(s), [up, side] = recoilOf(w, s.ri), q = Math.min(1, dt * 22); punch[0] = lerp(punch[0], up * 0.55, q); punch[1] = lerp(punch[1], side * 0.55, q);
    camera.position.set(px, eyeY + eyeOf(s), pz); camera.rotation.set(Math.min(1.56, input.pitch + punch[0]), input.yaw + punch[1], 0); if (w.zoom && s.sc) fov = w.zoom[s.sc - 1];
    G.viewer = { x: px, z: pz, yaw: input.yaw }; G.site = siteAt(s.x, s.z, s.y);
  } else {
    const list = G.active ? specList() : []; let p = G.remote.get(specId) || null; if (!p && list.length && G.myTeam !== 3) { p = list[0]; specId = p.id; }
    if (p && G.myTeam !== 3) {
      G.specName = G.board.get(p.id)?.name || ''; const f = dirFrom(p.yaw, p.pitch * 0.5 - 0.12), y = p.y + 1.75 - 0.5 * p.cr, h = world.raycast(p.x, y, p.z, -f[0], -f[1], -f[2], 3.2), r = (h ? h.t : 3.2) - 0.25;
      camera.position.set(p.x - f[0] * r, y - f[1] * r, p.z - f[2] * r); camera.rotation.set(p.pitch * 0.5 - 0.12, p.yaw, 0); G.viewer = { x: p.x, z: p.z, yaw: p.yaw };
    } else { // Menü ve takım seçimi: harita üzerinde yavaş tur
      const a = t * 0.05; camera.position.set(48 + Math.cos(a) * 52, 30, 40 + Math.sin(a) * 46); camera.lookAt(48, 0, 40); G.viewer = null; fov = 60;
    }
  }
  const nf = Math.abs(camera.fov - fov) > 0.1 ? lerp(camera.fov, fov, Math.min(1, dt * 25)) : fov; if (nf !== camera.fov) { camera.fov = nf; camera.updateProjectionMatrix(); }
  listener(camera.position.x, camera.position.y, camera.position.z, camera.rotation.y);
}

function updateViewModel(dt) {
  const s = G.sim; if (!s) { if (vm) vm.visible = false; return false; }
  const w = curWeapon(s); const id = w.id; if (vmId !== id + G.myTeam) { if (vm) vScene.remove(vm); vm = viewModel(id, G.myTeam === 2 ? '#3e6078' : '#a9824d'); vScene.add(vm); vmId = id + G.myTeam; }
  const sp = Math.hypot(s.vx, s.vz); bob += dt * (s.gr ? sp : 0) * 1.7; vmKick = lerp(vmKick, 0, Math.min(1, dt * 13)); sway[0] = lerp(sway[0], 0, Math.min(1, dt * 9)); sway[1] = lerp(sway[1], 0, Math.min(1, dt * 9));
  const big = w.slot === 0, amp = Math.min(1, sp / 5) * 0.011, draw = Math.max(0, Math.min(1, s.rl ? 0 : (s.nf - (w.rpm ? 60 / w.rpm : 0.45)) / 0.3)) + (s.rl > 0 ? Math.min(1, Math.min(s.rl, w.reload - s.rl) * 4) * 0.6 : 0);
  vm.visible = !(w.zoom && s.sc); vm.position.set((big ? 0.15 : 0.14) + Math.sin(bob) * amp + sway[0], -0.155 - Math.abs(Math.cos(bob)) * amp + sway[1] - draw * 0.22, (big ? -0.3 : -0.42) + vmKick * 0.05); vm.rotation.set(vmKick * 0.05 - draw * 0.6, 0.03, draw * 0.25);
  if (id === 'bomb') vm.position.z = -0.5; return vm.visible;
}

export function mouse(dx, dy) { const s = 0.0022 * settings.sens * (camera.fov / settings.fov); input.yaw -= dx * s; input.pitch = Math.max(-1.55, Math.min(1.55, input.pitch - dy * s)); sway[0] = Math.max(-0.03, Math.min(0.03, sway[0] - dx * 0.00012)); sway[1] = Math.max(-0.03, Math.min(0.03, sway[1] + dy * 0.00012)); }

// --- Ana döngü ---
let last = performance.now(), hudT = 0, frames = 0, fpsT = 0;
function frame() {
  requestAnimationFrame(frame); const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t; frames++; if (t - fpsT > 1000) { G.fps = Math.round(frames * 1000 / (t - fpsT)); frames = 0; fpsT = t; }
  if (G.active) {
    G.now = t / 1000 + offset; G.rtt = net.rtt; acc += dt; while (acc >= CMD_DT) { acc -= CMD_DT; tickInput(); } if (outbox.length) { net.send({ t: 'c', c: outbox.slice(-40) }); outbox = []; }
    updateRemote(dt); for (const o of nades.values()) { o.position.lerp(o.userData.to, Math.min(1, dt * 20)); o.rotation.x += dt * 9; }
    for (const c of corpses) if (c.dead < 1) { c.dead = Math.min(1, c.dead + dt * 2.6); c.root.rotation.x = c.side * (Math.PI / 2) * c.dead ** 1.6; c.root.position.y += dt * 0.35 * (1 - c.dead); }
    const b = G.st.bomb, planted = b?.st === 'planted'; if (planted && !bombMesh) { bombMesh = gunMesh('bomb'); bombMesh.scale.setScalar(1.5); bombMesh.position.set(b.x, b.y + 0.06, b.z); scene.add(bombMesh); } else if (!planted && bombMesh) { scene.remove(bombMesh); bombMesh = null; }
    if (planted && G.now > beepAt) { play('beep', b); fx.glow(b.x, b.y + 0.4, b.z, 3); beepAt = G.now + Math.max(0.12, Math.min(1, (b.boom - G.now) / 32)); }
  }
  updateCamera(dt, t / 1000); fx.update(dt); const showVm = G.active && updateViewModel(dt);
  renderer.clear(); renderer.render(scene, camera); if (showVm) { renderer.clearDepth(); renderer.render(vScene, vCam); }
  if (G.active) {
    const s = G.sim, w = s && curWeapon(s), scoped = !!(w?.zoom && s.sc); $('#scope').classList.toggle('on', scoped);
    if (s) hud.crosshair(!scoped && !w.zoom, 3 + (w.mag ? spreadOf(s, w) : 0.004) / (camera.fov * Math.PI / 180) * innerHeight, settings.cross); else hud.crosshair(false);
    if (t - hudT > 66) {
      hudT = t; G.nearDrop = null; if (s) for (const o of drops.values()) { const q = WEAPONS[o.userData.w]; if (q.mag && s.inv[q.slot] && Math.hypot(o.position.x - s.x, o.position.z - s.z) < 1.1) G.nearDrop = o.userData.w; }
      hud.drawHud(G); hud.drawRadar(G);
    }
  }
}
requestAnimationFrame(frame);
