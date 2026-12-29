// Silah ve karakter modelleri. Silahlar profiles.js'teki çizimlerden pahlı katılara dönüştürülür.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GUNS } from './profiles.js';
import { canvasTex } from './world.js';

const std = (color, roughness, metalness = 0, o) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
// Metal ve polimerde ince yüzey kiri
const scratch = (a) => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(0,0,0,${((i * 37) % 10) / 10 * a})`; g.fillRect((i * 97) % w, (i * 61) % h, 1 + (i % 2), 1); } });
const woodT = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#8a4a20'; g.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { const y = (i * 67) % h; g.strokeStyle = i % 3 ? `rgba(52,22,6,${0.1 + (i % 5) * 0.06})` : 'rgba(205,130,70,.16)'; g.lineWidth = 1 + (i % 3) * 0.7; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + (i % 7) - 3, 170, y - (i % 5), w, y + (i % 3)); g.stroke(); } });
const metalT = scratch(0.22), polT = scratch(0.12); for (const t of [woodT, metalT, polT]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); }
const MAT = {
  blk: std(0x34373a, 0.42, 0.75, { map: metalT }), gry: std(0x8b9094, 0.34, 0.9, { map: metalT }), stl: std(0x9a9ea1, 0.24, 1, { map: metalT }), pol: std(0x25272a, 0.72, 0, { map: polT }), wod: std(0xffffff, 0.45, 0, { map: woodT }),
  tan: std(0x78663f, 0.75, 0, { map: polT }), grn: std(0x343d26, 0.72, 0, { map: polT }), mgz: std(0x2c2620, 0.18, 0.1, { transparent: true, opacity: 0.92 }), gls: std(0x16305a, 0.05, 0.9), red: std(0xb02a1c, 0.5), blu: std(0x2a5aa0, 0.5), yel: std(0xd8b433, 0.5), lcd: std(0x203a20, 0.3, 0, { emissive: 0x4dff6a, emissiveIntensity: 0.9 }), brs: std(0xc9973f, 0.3, 1),
};
const plain = (g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); q.clearGroups?.(); return q; };

function partGeo(q) {
  let g;
  if (q.p) {
    const s = new THREE.Shape(q.p.map(([f, y]) => new THREE.Vector2(f, y))), b = Math.min(0.0022, q.w * 0.16);
    g = new THREE.ExtrudeGeometry(s, { depth: q.w - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.7, bevelOffset: -b * 0.7, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -(q.w - 2 * b) / 2); g.rotateY(Math.PI / 2);
  } else if (q.c) { const [a, b, y, r] = q.c; g = new THREE.CylinderGeometry(r, r, b - a, 18); g.rotateX(Math.PI / 2); g.translate(0, y, -(a + b) / 2); }
  else if (q.r) { const [f, y, r, a, b] = q.r; g = new THREE.CylinderGeometry(r, r, b - a, 12); g.rotateZ(Math.PI / 2); g.translate((a + b) / 2, y, -f); }
  else { g = new THREE.LatheGeometry(q.l.map(([r, y]) => new THREE.Vector2(r, y)), 22); const [f, y] = q.at || [0, 0]; g.translate(0, y, -f); }
  if (q.x) g.translate(q.x, 0, 0); return plain(g);
}
/** Malzemeye göre gruplanmış tek mesh. */
function bundle(items) {
  const by = {}; for (const [m, g] of items) (by[m] ??= []).push(g); const keys = Object.keys(by);
  return [mergeGeometries(keys.map((k) => mergeGeometries(by[k])), true), keys.map((k) => MAT[k] || SKIN[k])];
}
// Dünyadaki silah ve karakterler tek malzemeyle çizilir (renk köşelerde): çizim çağrısı sayısını düşürür
const FLAT = std(0xffffff, 0.82, 0.05, { vertexColors: true, map: polT }), FGUN = std(0xffffff, 0.45, 0.45, { vertexColors: true, map: metalT }), WOODC = new THREE.Color(0x7a3d1c);
function flat(items, keep = [], one = FLAT) {
  const by = {}; for (const [m, g] of items) { const c = keep.includes(m) ? null : m === 'wod' ? WOODC : (MAT[m] || SKIN[m]).color, n = g.attributes.position.count, a = new Float32Array(n * 3).fill(1); if (c) for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); const q = g.clone(); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); (by[c ? '*' : m] ??= []).push(q); }
  const keys = Object.keys(by); return keys.length === 1 ? [mergeGeometries(by[keys[0]]), keys[0] === '*' ? one : SKIN[keys[0]]] : [mergeGeometries(keys.map((k) => mergeGeometries(by[k])), true), keys.map((k) => (k === '*' ? one : SKIN[k]))];
}
const cache = {};
function gunParts(id) {
  if (cache[id]) return cache[id]; const all = GUNS[id].map((q) => [q.m, partGeo(q), q.g]), pick = (g) => all.filter((a) => a[2] === g), out = { all: flat(all, [], FGUN) };
  for (const [k, g] of [['body', undefined], ['mag', 'mag'], ['bolt', 'bolt']]) { const l = pick(g); if (l.length) out[k] = bundle(l); } return (cache[id] = out);
}
export const gunMesh = (id) => { const m = new THREE.Mesh(...gunParts(id).all); m.castShadow = true; return m; };
export const muzzleZ = (id) => { const g = gunParts(id).all[0]; if (!g.boundingBox) g.computeBoundingBox(); return -g.boundingBox.min.z; };

// --- Kumaş ve deri ---
const camo = (cols, seed) => { const t = canvasTex(256, 256, (g, w, h) => { let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = cols[0]; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = cols[1 + (i % (cols.length - 1))]; const x = r() * w, y = r() * h; for (let k = 0; k < 6; k++) for (const dx of [-w, 0, w]) { g.beginPath(); g.ellipse(x + dx + (r() - 0.5) * 34, y + (r() - 0.5) * 20, 5 + r() * 14, 3 + r() * 7, r() * 3, 0, 7); g.fill(); } } for (let y = 0; y < h; y += 2) { g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(0, y, w, 1); } for (let x = 0; x < w; x += 2) { g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(x, 0, 1, h); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const SKIN = {
  glove: std(0x2b2a27, 0.85), palm: std(0x4a4136, 0.9), skin: std(0xb98a66, 0.6), tshirt: std(0xffffff, 0.95, 0, { map: camo(['#80694a', '#6b5638', '#93805c', '#54442b'], 11) }), ctshirt: std(0xffffff, 0.95, 0, { map: camo(['#3c4d5c', '#2c3a47', '#4d6070', '#25303a'], 23) }),
  tpants: std(0x453823, 0.95), ctpants: std(0x2b343c, 0.95), tvest: std(0x4a3d29, 0.9), ctvest: std(0x1f262c, 0.85), pouchT: std(0x463a25, 0.9), pouchCT: std(0x2c353c, 0.88), boot: std(0x1f1a15, 0.7), strap: std(0x16150f, 0.8), scarf: std(0x55190f, 0.95), thead: std(0x2a2622, 0.95), helmet: std(0x2f3d4a, 0.55, 0.15), lens: std(0x0c1216, 0.08, 0.7), steel: MAT.gry,
};
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const rb = (m, w, h, d, x, y, z, r = 0.02, rx = 0, ry = 0, rz = 0) => { const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return [m, plain(g)]; };
const ell = (m, a, b, c, x, y, z, th = Math.PI) => { const g = new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, th); g.scale(a, b, c); g.translate(x, y, z); return [m, plain(g)]; };
/** İki nokta arasında konik uzuv. */
const limb = (m, a, b, ra, rbb, uv = 1) => { const d = V().subVectors(b, a), l = d.length(), g = new THREE.CapsuleGeometry(1, 1, 5, 12); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), top = y > 0, r = top ? rbb : ra, e = top ? y - 0.5 : y + 0.5; p.setXYZ(i, p.getX(i) * r, (top ? l / 2 : -l / 2) + e * r, p.getZ(i) * r); } g.computeVertexNormals(); const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setY(i, t.getY(i) * uv); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return [m, plain(g)]; };
const mesh = (items) => { const m = new THREE.Mesh(...bundle(items)); m.castShadow = true; return m; };

/** Eldivenli el. Orijin avuç içi; parmaklar -z'ye uzanıp curl kadar kıvrılır. side: 1 sağ, -1 sol. */
function hand(side, curl = 1) {
  const it = [rb('glove', 0.078, 0.034, 0.085, 0, 0, 0, 0.014), rb('palm', 0.06, 0.012, 0.05, 0, 0.018, 0.005, 0.005), rb('strap', 0.074, 0.04, 0.022, 0, 0, 0.05, 0.01)];
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.0195, len = [0.03, 0.034, 0.032, 0.026][i]; let p = V(x, 0.002, -0.036), a = 0.15; for (let k = 0; k < 3; k++) { const q = p.clone().add(V(0, -Math.sin(a) * len * (1 - k * 0.15), -Math.cos(a) * len * (1 - k * 0.15))); it.push(limb('glove', p, q, 0.0102 - k * 0.0008, 0.0096 - k * 0.0008)); if (!k) it.push(ell('palm', 0.0095, 0.006, 0.011, p.x, p.y + 0.009, p.z)); p = q; a += curl * (k ? 1.05 : 1.15); } }
  const t0 = V(-side * 0.036, -0.004, 0.012), t1 = V(-side * 0.056, -0.018, -0.02), t2 = V(-side * 0.047, -0.03, -0.05); it.push(limb('glove', t0, t1, 0.0125, 0.0112), limb('glove', t1, t2, 0.0112, 0.0095)); return it;
}
// Ön kol: elden geriye, ele göre +z yönünde
const forearm = (cloth, len) => [limb(cloth, V(0, -0.002, 0.085), V(0, -0.01, len), 0.041, 0.058, 2), rb('strap', 0.088, 0.078, 0.02, 0, -0.002, 0.078, 0.03)];
const armCache = {};
function arm(side, cloth, curl) { const k = side + cloth + curl; const [g, m] = (armCache[k] ??= bundle([...hand(side, curl), ...forearm(cloth, 0.46)])); return new THREE.Mesh(g, m); }
const place = (o, x, y, z, rx, ry, rz) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.userData.home = { p: o.position.clone(), r: o.rotation.clone() }; return o; };

// Sol elin tutuş noktası: [ileri, y] (uzun silahlar)
const SUPPORT = { mp5: [0.29, -0.03], p90: [0.1, -0.06], nova: [0.36, -0.03], galil: [0.31, -0.035], famas: [0.19, -0.035], ak47: [0.31, -0.04], m4a1: [0.28, -0.018], ssg: [0.24, -0.035], awp: [0.25, -0.05] };
const SMALL = ['knife', 'he', 'flash', 'smoke', 'bomb'];

/** Birinci şahıs görünüm: silah, hareketli parçalar ve kollar. */
export function viewModel(id, team) {
  const root = new THREE.Group(), cloth = team === 2 ? 'ctshirt' : 'tshirt', parts = gunParts(id), u = { id }; root.userData = u;
  for (const k of ['body', 'mag', 'bolt']) if (parts[k]) { u[k] = new THREE.Mesh(...parts[k]); root.add(u[k]); }
  if (id === 'bomb') { u.right = place(arm(1, cloth, 0.5), 0.1, -0.05, 0.03, 0.35, 0.35, -1.1); u.left = place(arm(-1, cloth, 0.5), -0.1, -0.05, 0.03, 0.35, -0.35, 1.1); }
  else if (SMALL.includes(id)) { u.right = place(arm(1, cloth, 1.15), 0.034, id === 'knife' ? 0 : -0.01, 0.03, 0.35, 0.35, -1.45); if (id === 'knife') { u.body.rotation.set(0.25, 0.25, 0.1); u.body.position.set(0, 0.0, -0.02); } }
  else {
    u.right = place(arm(1, cloth, 1), 0.026, -0.062, 0.03, 0.42, 0.28, -1.35);
    if (SUPPORT[id]) { const [f, y] = SUPPORT[id]; u.left = place(arm(-1, cloth, 0.95), -0.012, y - 0.012, -f + 0.03, 0.62, -0.62, 2.75); }
    else u.left = place(arm(-1, cloth, 0.9), -0.03, -0.074, 0.01, 0.5, -0.5, 1.5);
  }
  for (const h of [u.right, u.left]) if (h) root.add(h); return root;
}
const ease = (t) => t * t * (3 - 2 * t), ramp = (t, a, b) => ease(Math.max(0, Math.min(1, (t - a) / (b - a))));
/** t: şarjör ilerlemesi 0..1 ya da -1, kick: son atıştan kalan 0..1 */
export function animateView(vm, t, kick) {
  const u = vm.userData, gun = u.mag || u.bolt; if (!gun && t < 0) return; const out = t < 0 ? 0 : ramp(t, 0.12, 0.3) - ramp(t, 0.5, 0.68), pull = t < 0 ? 0 : ramp(t, 0.76, 0.84) - ramp(t, 0.86, 0.92), sniper = u.id === 'awp' || u.id === 'ssg', pump = u.id === 'nova';
  if (u.mag) { u.mag.position.set(-out * 0.04, -out * 0.3, out * 0.05); u.mag.rotation.x = out * 0.5; u.mag.visible = out < 0.97; }
  const cycle = sniper || pump ? Math.max(0, Math.sin(Math.min(1, Math.max(0, 1 - kick) * 1.6) * Math.PI)) * (kick > 0.01 ? 1 : 0) : kick; if (u.bolt) { u.bolt.position.z = Math.max(cycle, pull) * (pump ? 0.09 : sniper ? 0.07 : 0.035); if (sniper) u.bolt.rotation.z = 0; }
  if (u.left) { const h = u.left.userData.home, m = Math.max(out, pull * 0.6), long = !!SUPPORT[u.id]; u.left.position.copy(h.p); u.left.position.y -= m * 0.26; u.left.position.z += (long ? 0.14 : 0.05) * (t < 0 ? 0 : ramp(t, 0.04, 0.16) - ramp(t, 0.92, 1)) + (pump ? u.bolt.position.z : 0); u.left.position.x -= m * 0.05; }
}

// --- Üçüncü şahıs karakter ---
const Q = new THREE.Quaternion(), D = V(), E = V(), PL = V();
/** İki kemikli ters kinematik: a kökten t hedefine, eklem pole yönüne bükülür. */
function ik(up, lo, a, t, l1, l2, pole) {
  D.subVectors(t, a); const d = Math.min(D.length(), l1 + l2 - 0.002) || 0.01; D.normalize(); const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), s = Math.sqrt(Math.max(0, 1 - c * c));
  PL.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); E.copy(a).addScaledVector(D, l1 * c).addScaledVector(PL, l1 * s);
  up.position.copy(a); up.quaternion.setFromUnitVectors(UP, PL.subVectors(a, E).normalize()); lo.position.copy(E); lo.quaternion.setFromUnitVectors(UP, PL.subVectors(E, t).normalize());
}
const bodyCache = {};
function bodyGeo(ct) {
  if (bodyCache[ct]) return bodyCache[ct]; const sh = ct ? 'ctshirt' : 'tshirt', ve = ct ? 'ctvest' : 'tvest', po = ct ? 'pouchCT' : 'pouchT', pa = ct ? 'ctpants' : 'tpants';
  const torso = [rb(sh, 0.4, 0.42, 0.23, 0, 0.33, 0.005, 0.09), rb(pa, 0.34, 0.17, 0.215, 0, 0.05, 0.005, 0.07), rb('strap', 0.352, 0.045, 0.228, 0, 0.125, 0.005, 0.02), rb(ve, 0.37, 0.34, 0.285, 0, 0.33, 0, 0.05), rb(ve, 0.26, 0.09, 0.25, 0, 0.5, 0, 0.03), rb('strap', 0.055, 0.12, 0.27, -0.12, 0.5, 0, 0.02), rb('strap', 0.055, 0.12, 0.27, 0.12, 0.5, 0, 0.02),
    ...[-0.12, -0.04, 0.04, 0.12].map((x) => rb(po, 0.068, 0.12, 0.05, x, 0.24, -0.16, 0.012)), ...[-0.12, -0.04, 0.04, 0.12].map((x) => rb('strap', 0.02, 0.09, 0.054, x, 0.262, -0.161, 0.005)), rb(po, 0.1, 0.075, 0.03, 0.08, 0.41, -0.152, 0.01), rb(po, 0.05, 0.11, 0.045, -0.13, 0.42, -0.15, 0.01), rb('strap', 0.008, 0.12, 0.008, -0.145, 0.53, -0.15, 0.003), rb(po, 0.06, 0.14, 0.13, 0.2, 0.1, 0.02, 0.015), rb(ct ? ve : po, 0.28, 0.3, 0.11, 0, 0.35, 0.185, 0.035), rb('strap', 0.24, 0.05, 0.12, 0, 0.44, 0.187, 0.01), limb(ct ? 'thead' : 'scarf', V(0, 0.5, 0), V(0, 0.61, 0.0), 0.085, 0.064)];
  const head = ct
    ? [ell('thead', 0.094, 0.118, 0.108, 0, 0.005, 0), rb('skin', 0.128, 0.04, 0.05, 0, 0.018, -0.082, 0.015), ell('helmet', 0.126, 0.125, 0.142, 0, 0.032, 0.008, 1.75), rb('helmet', 0.17, 0.018, 0.06, 0, 0.058, -0.122, 0.008), rb('helmet', 0.03, 0.09, 0.09, -0.112, -0.005, 0.02, 0.012), rb('helmet', 0.03, 0.09, 0.09, 0.112, -0.005, 0.02, 0.012), rb('strap', 0.15, 0.036, 0.03, 0, 0.082, -0.125, 0.012), rb('lens', 0.134, 0.03, 0.032, 0, 0.082, -0.128, 0.012), rb('thead', 0.07, 0.05, 0.04, 0, -0.055, -0.088, 0.02), rb('strap', 0.012, 0.13, 0.012, 0.09, -0.05, -0.03, 0.005), rb('strap', 0.012, 0.13, 0.012, -0.09, -0.05, -0.03, 0.005), rb('strap', 0.04, 0.03, 0.05, 0, 0.14, -0.06, 0.008)]
    : [ell('thead', 0.1, 0.128, 0.115, 0, 0.012, 0), rb('skin', 0.132, 0.036, 0.05, 0, 0.022, -0.086, 0.015), ell('scarf', 0.109, 0.105, 0.124, 0, 0.045, 0.006, 1.35), rb('scarf', 0.2, 0.036, 0.225, 0, 0.066, 0, 0.018), rb('scarf', 0.05, 0.12, 0.02, 0.03, -0.01, 0.122, 0.008, 0.2, 0, 0.2), rb('scarf', 0.17, 0.07, 0.17, 0, -0.082, -0.012, 0.03), rb('thead', 0.06, 0.05, 0.04, 0, -0.045, -0.09, 0.02)];
  for (const x of [-0.034, 0.034]) head.push(ell('lens', 0.012, 0.0075, 0.006, x, 0.02, -0.108));
  const parts = { torso, head, uarm: [limb(sh, V(0, 0, 0), V(0, -0.27, 0), 0.066, 0.05, 1), rb(ve, 0.09, 0.1, 0.12, 0, -0.03, 0, 0.03)], larm: [limb(sh, V(0, 0, 0), V(0, -0.2, 0), 0.05, 0.036, 1), rb('strap', 0.085, 0.07, 0.085, 0, 0, 0, 0.03), rb('glove', 0.07, 0.08, 0.075, 0, -0.255, 0, 0.028), rb('strap', 0.08, 0.025, 0.08, 0, -0.205, 0, 0.012)],
    uleg: [limb(pa, V(0, 0, 0), V(0, -0.42, 0), 0.092, 0.066, 1)], lleg: [limb(pa, V(0, 0, 0), V(0, -0.33, 0), 0.066, 0.05, 1), rb('strap', 0.12, 0.13, 0.08, 0, 0.0, -0.04, 0.03), rb('boot', 0.105, 0.15, 0.115, 0, -0.35, 0, 0.03)], foot: [rb('boot', 0.105, 0.085, 0.27, 0, 0.043, -0.045, 0.03), rb('strap', 0.11, 0.022, 0.28, 0, 0.011, -0.045, 0.01)], holster: [rb('strap', 0.05, 0.17, 0.09, 0.115, -0.16, 0, 0.02)] };
  return (bodyCache[ct] = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, flat(v, ['tshirt', 'ctshirt'])])));
}

/** Ayaklar y=0, baş merkezi y≈1.63: sunucudaki isabet kutularıyla aynı ölçüler. */
export class Character {
  constructor(team, id) {
    const ct = team === 2 || (team !== 1 && id % 2), g = bodyGeo(+!!ct), M = (k) => { const m = new THREE.Mesh(...g[k]); m.castShadow = true; m.receiveShadow = true; return m; };
    this.root = new THREE.Group(); this.upper = new THREE.Group(); this.root.add(this.upper); this.torso = M('torso'); this.head = M('head'); this.head.position.y = 0.72; this.aim = new THREE.Group(); this.aim.position.y = 0.47;
    if (!team) { const hue = new THREE.Color().setHSL((id * 0.381) % 1, 0.75, 0.45), b = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.06, 0.05, 14), std(hue, 0.8)); b.position.y = -0.13; this.band = b; }
    this.gunSlot = new THREE.Group(); this.gunSlot.position.set(0.1, -0.02, -0.3); this.aim.add(this.gunSlot);
    this.arms = [1, -1].map((s) => { const u = M('uarm'), l = M('larm'); this.aim.add(u, l); if (this.band && s > 0) u.add(this.band); return { s, u, l }; });
    this.upper.add(this.torso, this.head, this.aim); this.legs = [1, -1].map((s) => { const u = M('uleg'), l = M('lleg'), f = M('foot'); if (s > 0) u.add(M('holster')); this.root.add(u, l, f); return { s, u, l, f }; });
    this.phase = 0; this.gunId = null; this.dead = 0; this.kick = 0; this.hip = V(); this.ank = V();
  }
  setGun(id) {
    if (id === this.gunId) return; this.gunId = id; this.gunSlot.clear(); this.gunSlot.add(gunMesh(id)); const small = !SUPPORT[id]; this.gunSlot.position.set(small ? 0.03 : 0.1, small ? 0.04 : -0.02, small ? -0.47 : -0.27);
    const o = this.gunSlot.position, sp = SUPPORT[id]; for (const a of this.arms) { const t = a.s > 0 ? V(o.x + 0.02, o.y - 0.07, o.z + 0.03) : sp ? V(o.x - 0.02, o.y + sp[1] - 0.02, o.z - sp[0] + 0.06) : V(o.x - 0.03, o.y - 0.08, o.z + 0.03); ik(a.u, a.l, V(a.s * 0.205, -0.01, 0), t, 0.27, 0.25, V(a.s * 0.75, -1, 0.35)); }
  }
  update(dt, yaw, pitch, crouch, speed, fwd, ground, side = 0) {
    this.root.rotation.y = yaw; this.phase += dt * Math.max(speed, 0.01) * 2.05; this.kick = Math.max(0, this.kick - dt * 9);
    const run = Math.min(1, speed / 5), hipY = 0.91 - 0.45 * crouch - run * 0.03 + Math.abs(Math.sin(this.phase)) * run * 0.025, sp = speed || 1, df = -fwd / sp, ds = side / sp, stride = Math.min(0.36, speed * 0.085);
    for (const l of this.legs) {
      const a = this.phase + (l.s > 0 ? 0 : Math.PI), sw = Math.sin(a) * stride, lift = ground ? Math.max(0, Math.cos(a)) * run * 0.2 : 0.28 + l.s * 0.08; this.hip.set(l.s * 0.095, hipY, 0.01);
      this.ank.set(l.s * (0.11 + crouch * 0.05) + sw * ds, 0.1 + lift, (ground ? sw * df : l.s * 0.14) - crouch * l.s * 0.17); ik(l.u, l.l, this.hip, this.ank, 0.43, 0.41, V(l.s * 0.18, 0, -1)); l.f.position.set(this.ank.x, this.ank.y - 0.1, this.ank.z); l.f.rotation.x = -lift * 1.6;
    }
    this.upper.position.y = hipY - 0.02; const lean = run * 0.1 * Math.sign(fwd || 1) + crouch * 0.12; this.torso.rotation.x = -lean + pitch * 0.18; this.torso.rotation.y = Math.sin(this.phase) * run * 0.05; this.head.position.z = -lean * 0.4 - 0.01; this.head.rotation.x = pitch * 0.75;
    this.aim.rotation.x = pitch; this.aim.position.z = this.kick * 0.03 - lean * 0.35; this.gunSlot.rotation.x = this.kick * 0.05;
  }
  dispose() { if (this.band) { this.band.geometry.dispose(); } }
}

export function nameTag(text, color) {
  const t = canvasTex(256, 48, (g) => { g.font = '600 26px "Saira Semi Condensed", sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#000b'; g.strokeText(text, 128, 32); g.fillStyle = color; g.fillText(text, 128, 32); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false, toneMapped: false })); s.scale.set(1.3, 0.245, 1); return s;
}
