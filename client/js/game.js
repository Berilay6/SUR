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
import { buildWorld, SUN } from './world.js';
import { Character, viewModel, animateView, gunMesh, muzzleZ, nameTag } from './models.js';
import { Effects } from './effects.js';
import { Post } from './post.js';
import * as hud from './hud.js';

const { $ } = hud;
const world = new World(MAP);
export const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = false; renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has('debug'); // hata denetimi GPU'yu bekletir
 renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1, 0.05, 700); camera.rotation.order = 'YXZ';
const vScene = new THREE.Scene(), vCam = new THREE.PerspectiveCamera(60, 1, 0.01, 10), vSun = new THREE.DirectionalLight(0xffe2b4, 3);
const { sun, setDetail } = buildWorld(scene, renderer), fx = new Effects(scene); vScene.environment = scene.environment; vScene.add(vSun, vSun.target);
const post = new Post(renderer);

const lerp = (a, b, k) => a + (b - a) * k;
const angLerp = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

export const G = {
  active: false, id: 0, room: '', opts: { mode: 'dm' }, st: { sc: [0, 0, 0] }, me: { al: 0 }, sim: null, board: new Map(), remote: new Map(), now: 0, rtt: 0, fps: 0, myTeam: 3, viewer: null, site: null, sites: MAP.sites,
  isMate(id) { const p = this.board.get(id); return MODES[this.opts.mode].teams && p?.team === this.myTeam; },
};
export const input = { keys: 0, tap: 0, yaw: 0, pitch: 0, slot: -1, on: false };

const V3 = new THREE.Vector3(), Q4 = new THREE.Quaternion();
const project = (p) => { V3.set(...p).project(camera); return V3.z < 1 && Math.abs(V3.x) < 1.1 ? [(V3.x + 1) / 2 * innerWidth, (1 - V3.y) / 2 * innerHeight] : null; };
let offset = null, seq = 0, pending = [], outbox = [], acc = 0, prev = null, err = { x: 0, y: 0, z: 0 }, eyeY = null, vm = null, vmId = '', vmKick = 0, lit = 1, skyVis = 1, vFlash = null, vFlashT = 0, menuChars = null, hitPos = new Map(), bob = 0, punch = [0, 0], sway = [0, 0], specId = 0, killer = 0, beepAt = 0;
const snaps = [], drops = new Map(), nades = new Map(), corpses = [], tags = new Map();
let bombMesh = null;

let dyn = 1; // otomatik çözünürlük çarpanı
export function applyVideo() {
  const q = settings, size = [1024, 2048, 4096][q.shadows]; dyn = 1; renderer.toneMappingExposure = 0.82 * q.bright; setDetail(q.detail);
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; } renderer.shadowMap.autoUpdate = q.shadows > 1; renderer.shadowMap.needsUpdate = true; resize();
}
function resize() { renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * settings.scale * dyn); renderer.setSize(innerWidth, innerHeight, false); post.set(settings.aa > 1 ? 4 : 0); camera.aspect = vCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vCam.updateProjectionMatrix(); }
/** Saniyede bir bakar: 50 FPS'in altında çözünürlüğü azaltır; uzun süre rahatsa geri artırır, tutmazsa bir sonraki denemeyi geciktirir. */
let dynN = 0, dynT = 0, calm = 0, patience = 6, raised = false;
function autoRes(dt) {
  if (!settings.autoRes || !G.active || dt >= 0.1) { dynN = dynT = 0; return; } dynN++; dynT += dt; if (dynT < 1) return; const fps = dynN / dynT, cap = [999, 60, 120, 144][settings.fps]; dynN = dynT = 0;
  if (fps < Math.min(50, cap * 0.85) && dyn > 0.6) { if (raised) patience = Math.min(60, patience * 2); raised = false; calm = 0; dyn = Math.max(0.6, dyn - (fps < 35 ? 0.2 : 0.1)); resize(); }
  else if (fps > 57 && dyn < 1 && ++calm >= patience) { calm = 0; raised = true; dyn = Math.min(1, dyn + 0.1); resize(); } else if (fps <= 57) calm = 0; else if (calm > 3) raised = false;
}
addEventListener('resize', resize); applyVideo(); setTimeout(() => { renderer.shadowMap.needsUpdate = true; }, 4000); // modeller yüklendikten sonra düşük kalitede de gölge düşsün

function setBoard(bd) {
  G.board = new Map(bd.map(([id, name, team, bot, k, a, d, score, ping, alive, level, dmg, hs]) => [id, { id, name, team, bot, k, a, d, score, ping, alive, level, dmg, hs }]));
  const t = G.board.get(G.id)?.team ?? 3; if (t !== G.myTeam) { G.myTeam = t; for (const p of G.remote.values()) removeRemote(p); tags.clear(); vmId = ''; }
  if (!$('#board').hidden) hud.drawBoard(G);
}
export function enter(m) {
  leave(); Object.assign(G, { active: true, id: m.id, room: m.room, opts: m.opts, st: m.st, myTeam: 3, me: { al: 0 } });
  offset = m.time - performance.now() / 1000; G.now = m.time; seq = 0; setBoard(m.board); for (const s of m.smokes) fx.smoke(s, m.time);
}
export function leave() {
  G.active = false; G.sim = null; prev = null; pending = []; outbox = []; snaps.length = 0; for (const p of [...G.remote.values()]) removeRemote(p);
  for (const m of [drops, nades]) { for (const o of m.values()) scene.remove(o); m.clear(); } for (const c of corpses) scene.remove(c.root); corpses.length = 0; hitPos.clear(); hud.hideReport(); if (bombMesh) scene.remove(bombMesh); bombMesh = null; fx.clear(); G.viewer = null; specId = 0;
}
function removeRemote(p) { scene.remove(p.ch.root); if (p.tag) { scene.remove(p.tag); p.tag.material.map.dispose(); } p.ch.dispose(); G.remote.delete(p.id); }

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
  if (e.k === 'spawn') { input.yaw = e.y; input.pitch = 0; specId = 0; killer = 0; hud.hideReport(); }
  else if (e.k === 'hm') {
    hud.hitmark(e.h, e.x); play('hit', null, e.h); const p = G.remote.get(e.v), q = p ? [p.x, p.y + (e.h ? 1.75 : 1.3) - 0.5 * p.cr, p.z] : hitPos.get(e.v); if (q) { hitPos.set(e.v, q); hud.damageNumber(e.v, q, e.d, e.h, e.x); }
    if (e.x) { play(e.h ? 'headkill' : 'killed'); hud.killCard(G.board.get(e.v)?.name || '', e.w, !!e.h); }
  } else if (e.k === 'report') hud.report(G, e.rp);
  else if (e.k === 'hurt') { const v = G.sim || camera.position; hud.hurtFrom(input.yaw - Math.atan2(-(e.x - v.x), -(e.z - v.z))); play('hurt'); punch[0] += 0.012; }
  else if (e.k === 'blind') { hud.blind(e.d); play('ring', null, Math.min(2.5, e.d)); }
  else if (e.k === 'dead') { hud.report(G, e.rp, e); killer = e.by; specId = e.by; setTimeout(() => { if (specId === killer) specId = 0; }, 2500); }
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
    case 'kill': { const v = G.board.get(e.v), a = G.board.get(e.a); if (e.v !== G.id && G.remote.has(e.v)) { const q = G.remote.get(e.v); fx.bloodDecal([q.x, q.y + 0.01, q.z], [0, 1, 0], 1.1); } if (v) hud.killLine(a, v, e, e.a === G.id || e.v === G.id, G.board.get(e.as)); fall(e); return; }
    case 'planted': hud.banner('Bomba kuruldu', `${e.site} bölgesi, 40 saniye`, 't1'); play('beep', e); return;
    case 'round': hud.resetStreak(); hitPos.clear(); hud.banner(`Raunt ${e.n}`, '', '', 2000); play('start'); return;
    case 'roundEnd': hud.banner(`${TEAM_NAMES[e.w]} raundu kazandı`, e.text + (e.mvp && G.board.has(e.mvp) ? ` · Raundun yıldızı ${G.board.get(e.mvp).name}${e.why ? ` (${e.why})` : ''}` : ''), 't' + e.w, 4500); play(e.w === G.myTeam ? 'win' : 'lose'); return;
    case 'swap': hud.toast('Devre arası: taraflar değişti'); return;
    case 'over': { const teams = MODES[G.opts.mode].teams; hud.banner(e.text || `${TEAM_NAMES[e.w]} maçı kazandı`, 'Yeni maç birazdan başlıyor', teams ? 't' + e.w : '', 9000); play((teams ? e.w === G.myTeam : e.w === G.id) ? 'win' : 'lose'); G.showBoard?.(true); return; }
    case 'restart': G.showBoard?.(false); return;
  }
}
function shotFx(from, to, kind) {
  fx.tracer(from, to); if (!kind) return; const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], l = Math.hypot(dx, dy, dz) || 1;
  if (kind === 2) { fx.spray(to, [-dx / l, -dy / l, -dz / l], settings.blood ? 9 : 0, 0x4a0805, 2.4, 0.012); fx.mist(to); const h = world.raycast(...to, dx / l, dy / l, dz / l, 3.2); if (h) fx.bloodDecal([to[0] + dx / l * h.t, to[1] + dy / l * h.t, to[2] + dz / l * h.t], h.n, 0.5 + Math.random() * 0.6); return; }
  const h = world.raycast(...from, dx / l, dy / l, dz / l, l + 0.3); if (h) fx.impact([from[0] + dx / l * h.t, from[1] + dy / l * h.t, from[2] + dz / l * h.t], h.n, h.box.mat);
}
function fall(e) {
  const p = G.remote.get(e.v); let ch;
  if (p) { ch = p.ch; scene.remove(ch.root); if (p.tag) scene.remove(p.tag); G.remote.delete(e.v); p.gone = true; } else { ch = new Character(G.board.get(e.v)?.team, e.v); }
  ch.root.position.set(e.x, e.y, e.z); ch.root.rotation.set(0, e.yw, 0, 'YXZ'); ch.dead = 0.001; ch.side = e.v % 2 ? 1 : -1; scene.add(ch.root); corpses.push(ch);
  if (corpses.length > 8) { const c = corpses.shift(); scene.remove(c.root); c.dispose(); }
}

// --- Kendi olaylarımız (öngörü) ---
function localEvent(e) {
  if (e.k === 'shot') {
    play('shot', null, e.w); vmKick = 1; vFlashT = 0.045; const w = WEAPONS[e.w], d0 = dirFrom(input.yaw, input.pitch), r = [Math.cos(input.yaw), 0, -Math.sin(input.yaw)];
    const mz = [e.o[0] + d0[0] * 0.8 + r[0] * 0.13, e.o[1] + d0[1] * 0.8 - 0.1, e.o[2] + d0[2] * 0.8 + r[2] * 0.13]; fx.glow(...mz, 14); if (w.pellets === 1) fx.casing([e.o[0] + d0[0] * 0.35 + r[0] * 0.18, e.o[1] + d0[1] * 0.35 - 0.12, e.o[2] + d0[2] * 0.35 + r[2] * 0.18], r);
    for (const d of e.d) {
      const h = world.raycast(...e.o, ...d, 150); let t = h ? h.t : 150, kind = h ? 1 : 0;
      for (const p of G.remote.values()) { const q = rayPlayer(...e.o, ...d, p.x, p.y, p.z, 1.8 - 0.5 * p.cr, t); if (q) { t = q.t; kind = 2; } }
      shotFx(mz, [e.o[0] + d[0] * t, e.o[1] + d[1] * t, e.o[2] + d[2] * t], kind);
    }
  } else if (e.k === 'knife') { play('knife'); vmKick = -1.6; const h = world.raycast(...e.o, ...e.d, 1.9); if (h) fx.spray([e.o[0] + e.d[0] * h.t, e.o[1] + e.d[1] * h.t, e.o[2] + e.d[2] * h.t], h.n, 4, 0xcbb48a); }
  else if (['step', 'reload', 'switch', 'empty', 'zoom', 'throw'].includes(e.k)) play(e.k); else if (e.k === 'land' && e.v > 4) play('land');
}
function tickInput() {
  const c = { s: ++seq, b: input.on ? input.keys | input.tap : 0, y: input.yaw, p: input.pitch, w: input.slot, r: G.now - INTERP_DELAY }; input.slot = -1; input.tap = 0; // tap: iki komut arasında basılıp bırakılan tuş kaybolmasın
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
    p.ch.setGun(p.gun); p.ch.root.position.set(x, y, z); p.ch.update(dt, p.yaw, p.pitch, p.cr, p.speed, -Math.sin(p.yaw) * vx - Math.cos(p.yaw) * vz, q[7] & 1, Math.cos(p.yaw) * vx - Math.sin(p.yaw) * vz); p.ch.root.visible = !(q[7] & 8 && Math.floor(G.now * 10) % 3 === 0);
    if (p.tag) { p.tag.visible = settings.names; p.tag.position.set(x, y + 2.05 - 0.5 * p.cr, z); const d = camera.position.distanceTo(p.tag.position); p.tag.scale.set(1.3, 0.245, 1).multiplyScalar(Math.max(0.4, d * 0.15)); }
  }
  for (const p of [...G.remote.values()]) if (!b.p.has(p.id)) removeRemote(p);
}

export function cycleSpec(dir) { const l = specList(); if (l.length) { const i = l.findIndex((p) => p.id === specId); specId = l[(i + dir + l.length) % l.length].id; killer = 0; } }
const specList = () => { const all = [...G.remote.values()]; const m = MODES[G.opts.mode].teams && G.myTeam < 3 ? all.filter((p) => G.isMate(p.id)) : all; return m.length ? m : all; };

function updateCamera(dt, t) {
  let fov = settings.fov; G.specName = ''; if (menuChars && G.active) for (const c of menuChars) c.root.visible = false;
  if (G.active && G.sim) {
    const s = G.sim, k = acc / CMD_DT, d = Math.exp(-dt * 12); err.x *= d; err.y *= d; err.z *= d;
    const px = (prev ? lerp(prev.x, s.x, k) : s.x) + err.x, py = (prev ? lerp(prev.y, s.y, k) : s.y) + err.y, pz = (prev ? lerp(prev.z, s.z, k) : s.z) + err.z;
    // Basamaklarda göz yüksekliğini yumuşat
    eyeY = eyeY === null || Math.abs(eyeY - py) > 1 ? py : s.gr ? lerp(eyeY, py, Math.min(1, dt * 16)) : py;
    const w = curWeapon(s), [up, side] = recoilOf(w, s.ri), q = Math.min(1, dt * 22); punch[0] = lerp(punch[0], up * 0.55, q); punch[1] = lerp(punch[1], side * 0.55, q);
    camera.position.set(px, eyeY + eyeOf(s), pz); camera.rotation.set(Math.min(1.56, input.pitch + punch[0]), input.yaw + punch[1], 0); if (w.zoom && s.sc) fov = w.zoom[s.sc - 1];
    G.viewer = { x: px, z: pz, yaw: input.yaw, fov: 1 }; G.site = siteAt(s.x, s.z, s.y);
  } else {
    const list = G.active ? specList() : []; let p = G.remote.get(specId) || null; if (!p && list.length && G.myTeam !== 3) { p = list[0]; specId = p.id; }
    if (p && G.myTeam !== 3) {
      G.specName = G.board.get(p.id)?.name || ''; const f = dirFrom(p.yaw, p.pitch * 0.5 - 0.12), y = p.y + 1.75 - 0.5 * p.cr, h = world.raycast(p.x, y, p.z, -f[0], -f[1], -f[2], 3.2), r = (h ? h.t : 3.2) - 0.25;
      camera.position.set(p.x - f[0] * r, y - f[1] * r, p.z - f[2] * r); camera.rotation.set(p.pitch * 0.5 - 0.12, p.yaw, 0); G.viewer = { x: p.x, z: p.z, yaw: p.yaw };
    } else if (!G.active) { // Ana menü: A bölgesinde duran iki asker
      if (!menuChars) { menuChars = [[1, 'ak47', 79.35, 23.5, 2.75], [2, 'm4a1', 80.35, 22.7, 3.5]].map(([tm, g, x, z, y], i) => { const c = new Character(tm, i); c.setGun(g); c.root.position.set(x, 1.2, z); c.yaw = y; scene.add(c.root); return c; }); }
      menuChars.forEach((c, i) => { c.root.visible = true; c.update(1 / 60, c.yaw + Math.sin(t * 0.4 + i) * 0.05, -0.28 + Math.sin(t * 0.9 + i * 2) * 0.015, 0.04 + Math.sin(t * 1.3 + i) * 0.015, 0, 0, 1); }); camera.position.set(78.3 + Math.sin(t * 0.17) * 0.12, 2.65 + Math.sin(t * 0.23) * 0.05, 26.9); camera.rotation.set(-0.06, 0.04, 0); G.viewer = null; fov = 46;
    } else { // Takım seçimi: harita üzerinde yavaş tur
      const a = t * 0.05; camera.position.set(48 + Math.cos(a) * 52, 30, 40 + Math.sin(a) * 46); camera.lookAt(48, 0, 40); G.viewer = null; fov = 60;
    }
  }
  const nf = Math.abs(camera.fov - fov) > 0.1 ? lerp(camera.fov, fov, Math.min(1, dt * 25)) : fov; if (nf !== camera.fov) { camera.fov = nf; camera.updateProjectionMatrix(); }
  listener(camera.position.x, camera.position.y, camera.position.z, camera.rotation.y);
}

function updateViewModel(dt) {
  const s = G.sim; if (!s) { if (vm) vm.visible = false; return false; }
  const w = curWeapon(s), id = w.id; if (vmId !== id + G.myTeam) { if (vm) vScene.remove(vm); vm = viewModel(id, G.myTeam || 1); vScene.add(vm); vmId = id + G.myTeam; vFlash = null; }
  const sp = Math.hypot(s.vx, s.vz), big = w.slot === 0, cyc = w.rpm ? 60 / w.rpm : 0.45; bob += dt * (s.gr ? sp : 0) * 1.7; vmKick = lerp(vmKick, 0, Math.min(1, dt * (w.zoom || w.pellets > 1 ? 3 : 13))); for (const i of [0, 1]) sway[i] = lerp(sway[i], 0, Math.min(1, dt * 9));
  const amp = settings.bob ? Math.min(1, sp / 5) * 0.009 : 0, draw = Math.max(0, Math.min(1, s.rl ? 0 : (s.nf - cyc) / 0.3)), rt = s.rl > 0 ? 1 - s.rl / w.reload : -1, tilt = rt < 0 ? 0 : Math.min(1, rt * 7, (1 - rt) * 7), k = Math.min(1, Math.abs(vmKick)) * Math.sign(vmKick), side = settings.leftHand ? -1 : 1;
  vm.visible = !(w.zoom && s.sc); vm.scale.x = side; vm.position.set(((big ? 0.125 : 0.11) + settings.vmX) * side + Math.sin(bob) * amp + sway[0], (big ? -0.165 : -0.15) + settings.vmY - Math.abs(Math.cos(bob)) * amp + sway[1] - draw * 0.24 + tilt * 0.025 - (s.gr ? 0 : 0.012), (big ? -0.36 : id === 'bomb' ? -0.5 : -0.43) + settings.vmZ + k * (big ? 0.045 : 0.03));
  vm.rotation.set(k * (big ? 0.035 : 0.11) - draw * 0.7 + tilt * 0.16, 0.035 * side, (draw * 0.25 + tilt * -0.32) * side); if (id === 'knife' && vmKick < 0) { vm.position.x -= -k * 0.13 * side; vm.position.z += k * 0.14; vm.rotation.y += -k * 0.7 * side; } animateView(vm, rt, Math.max(0, vmKick));
  // Namlu alevi ve gölgede kararma
  if (vFlashT > 0 && w.mag && !vFlash) { vFlash = fx.star(big ? 0.36 : 0.26); vFlash.position.set(0, big ? 0.03 : 0.035, -muzzleZ(id) - 0.05); vm.add(vFlash); } else if (vFlashT <= 0 && vFlash) { vm.remove(vFlash); vFlash = null; } vFlashT -= dt;
  const c = camera.position; lit = lerp(lit, world.raycast(c.x, c.y, c.z, SUN.x, SUN.y, SUN.z, 60) ? 0 : 1, Math.min(1, dt * 9)); skyVis = lerp(skyVis, world.raycast(c.x, c.y, c.z, 0, 1, 0, 20) ? 0.65 : 1, Math.min(1, dt * 5));
  V3.copy(SUN).applyQuaternion(Q4.copy(camera.quaternion).invert()); vSun.position.copy(V3); vSun.intensity = 3.2 * lit; vScene.environmentIntensity = 0.75 * skyVis * (0.6 + 0.4 * lit); vScene.environmentRotation.setFromQuaternion(Q4); return vm.visible;
}

export function mouse(dx, dy) { const z = camera.fov / settings.fov, s = 0.022 * Math.PI / 180 * settings.sens * (z < 0.98 ? z * settings.zoomSens : 1); input.yaw -= dx * s; input.pitch = Math.max(-1.55, Math.min(1.55, input.pitch - dy * s * (settings.invertY ? -1 : 1))); sway[0] = Math.max(-0.03, Math.min(0.03, sway[0] - dx * 0.00012)); sway[1] = Math.max(-0.03, Math.min(0.03, sway[1] + dy * 0.00012)); }

// --- Isınma: oyunda çıkacak malzemeler menünün ilk karelerinde görünmeyecek kadar küçük çizilir ---
let warm = 4; const warmG = new THREE.Group(), warmV = new THREE.Group();
warmG.add(...fx.samples(), nameTag('A', '#fff'), new Character(0, 1).root, ...['ak47', 'awp', 'knife', 'he', 'bomb'].map((w) => gunMesh(w))); warmV.add(...fx.samples(), ...[1, 2].flatMap((t) => ['ak47', 'awp', 'deagle', 'knife', 'he', 'bomb'].map((w) => viewModel(w, t))));
for (const g of [warmG, warmV]) { g.scale.setScalar(1e-4); g.traverse((o) => { o.frustumCulled = false; }); } scene.add(warmG); warmV.position.z = -1; vScene.add(warmV);
function warmStep() { if (!warm) return false; warmG.position.set(0, 0, -2).applyMatrix4(camera.matrixWorld); if (!--warm) { scene.remove(warmG); vScene.remove(warmV); } return true; }

// --- Ana döngü ---
let odd = 0, last = performance.now(), hudT = 0, frames = 0, fpsT = 0;
function frame() {
  requestAnimationFrame(frame); const t = performance.now(), cap = [0, 60, 120, 144][settings.fps]; if (cap && t - last < 1000 / cap - 1.5) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; frames++; if (t - fpsT > 1000) { G.fps = Math.round(frames * 1000 / (t - fpsT)); frames = 0; fpsT = t; }
  if (G.active) {
    G.now = t / 1000 + offset; G.rtt = net.rtt; acc += dt; while (acc >= CMD_DT) { acc -= CMD_DT; tickInput(); } if (outbox.length) { net.send({ t: 'c', c: outbox.slice(-40) }); outbox = []; }
    updateRemote(dt); for (const o of nades.values()) { o.position.lerp(o.userData.to, Math.min(1, dt * 20)); o.rotation.x += dt * 9; }
    for (const c of corpses) if (c.dead < 1) { c.dead = Math.min(1, c.dead + dt * 2.6); c.root.rotation.x = c.side * (Math.PI / 2) * c.dead ** 1.6; c.root.position.y += dt * 0.35 * (1 - c.dead); }
    const b = G.st.bomb, planted = b?.st === 'planted'; if (planted && !bombMesh) { bombMesh = gunMesh('bomb'); bombMesh.scale.setScalar(1.5); bombMesh.position.set(b.x, b.y + 0.06, b.z); scene.add(bombMesh); } else if (!planted && bombMesh) { scene.remove(bombMesh); bombMesh = null; }
    if (planted && G.now > beepAt) { play('beep', b); fx.glow(b.x, b.y + 0.4, b.z, 3); beepAt = G.now + Math.max(0.12, Math.min(1, (b.boom - G.now) / 32)); }
  }
  updateCamera(dt, t / 1000); fx.update(dt); const showVm = [G.active && updateViewModel(dt), warmStep()].some(Boolean);
  if (Math.abs(vCam.fov - settings.vmFov) > 0.01) { vCam.fov = settings.vmFov; vCam.updateProjectionMatrix(); }
  autoRes(dt); if (settings.post || settings.aa) post.render(scene, camera, showVm && [vScene, vCam], settings.post, +settings.aa === 1); else { renderer.clear(); renderer.render(scene, camera); if (showVm) { renderer.clearDepth(); renderer.render(vScene, vCam); } }
  if (settings.shadows === 1) renderer.shadowMap.needsUpdate = ++odd % 2 === 0; // orta kalitede gölge iki karede bir
  hud.updateNumbers(project);
  if (G.active) {
    const s = G.sim, w = s && curWeapon(s), scoped = !!(w?.zoom && s.sc); $('#scope').classList.toggle('on', scoped);
    hud.crosshair(!!s && !scoped && (!w.zoom || settings.chSniper), s && w.mag ? Math.max(0, spreadOf(s, w) - w.sp * 0.75) / (camera.fov * Math.PI / 180) * innerHeight : 0);
    if (t - hudT > 66) {
      hudT = t; G.nearDrop = null; if (s) for (const o of drops.values()) { const q = WEAPONS[o.userData.w]; if (q.mag && s.inv[q.slot] && Math.hypot(o.position.x - s.x, o.position.z - s.z) < 1.1) G.nearDrop = o.userData.w; }
      hud.drawHud(G); hud.drawRadar(G);
    }
  }
}
requestAnimationFrame(frame);
