// Silah ve karakter modelleri: renkli kutulardan birleştirilmiş tek parça geometriler.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const paint = (g, color) => {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};
// [w, h, l, x, y, z, renk, x dönüşü]; w'si 'c' ise z ekseninde silindir: ['c', yarıçap, boy, ...]
const part = ([w, h, l, x, y, z, color, rx = 0]) => {
  let g;
  if (w === 'c') { g = new THREE.CylinderGeometry(h, h, l, 10); g.rotateX(Math.PI / 2); } else g = new THREE.BoxGeometry(w, h, l);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z); return paint(g, color);
};
const build = (parts) => mergeGeometries(parts.map(part));

const K = '#24282b', G = '#3b4145', S = '#6e757a', WOOD = '#8a5226', TAN = '#a58c5f', GRN = '#4d5a3c';
const pistol = (c, len, slide = K) => [[0.032, 0.04, len, 0, 0.02, -len / 2 + 0.05, slide], [0.028, 0.025, len * 0.85, 0, -0.01, -len / 2 + 0.05, c], [0.03, 0.12, 0.05, 0, -0.07, 0.02, c, 0.25], [0.012, 0.035, 0.05, 0, -0.035, -0.045, c], [0.006, 0.012, 0.01, 0, 0.046, -len + 0.06, S]];
const rifle = ({ body, stock, guard, mag, magC = G, barrel = 0.3, magRot = 0.25, magL = 0.2 }) => [
  [0.045, 0.07, 0.3, 0, 0, -0.08, body], [0.04, 0.05, 0.24, 0, 0.005, -0.34, guard], ['c', 0.011, barrel, 0, 0.012, -0.44 - barrel / 2, K], ['c', 0.017, 0.06, 0, 0.012, -0.44 - barrel, K],
  [0.035, 0.075, 0.22, 0, -0.02, 0.18, stock], [0.037, 0.115, 0.03, 0, -0.03, 0.29, stock], [0.032, 0.11, 0.045, 0, -0.085, 0.04, stock, 0.3],
  [0.03, magL, 0.06, 0, -0.12, -0.11, magC, -magRot], [0.012, 0.045, 0.012, 0, 0.055, -0.44, K], [0.022, 0.025, 0.04, 0, 0.047, -0.02, K], ...(mag || []),
];
const sniper = (c, len) => [
  [0.05, 0.075, 0.42, 0, 0, -0.1, c], [0.045, 0.11, 0.28, 0, -0.03, 0.22, c], [0.04, 0.1, 0.06, 0, -0.08, 0.06, c, 0.4], ['c', 0.014, len, 0, 0.012, -0.3 - len / 2, K], ['c', 0.024, 0.09, 0, 0.012, -0.32 - len, K],
  ['c', 0.026, 0.28, 0, 0.082, -0.08, K], ['c', 0.036, 0.07, 0, 0.082, -0.23, K], ['c', 0.034, 0.05, 0, 0.082, 0.07, K], [0.02, 0.04, 0.03, 0, 0.05, -0.16, K], [0.02, 0.04, 0.03, 0, 0.05, 0, K], [0.035, 0.08, 0.09, 0, -0.07, -0.1, K], [0.06, 0.012, 0.012, 0.045, 0.02, 0.02, S],
];
const GUNS = {
  knife: [[0.028, 0.035, 0.12, 0, 0, 0, K], [0.05, 0.05, 0.015, 0, 0, -0.065, S], [0.008, 0.035, 0.2, 0, 0.002, -0.17, '#c9d1d5'], [0.007, 0.022, 0.05, 0, 0.006, -0.29, '#c9d1d5']],
  glock: pistol(K, 0.2), usp: [...pistol(G, 0.21), ['c', 0.017, 0.17, 0, 0.02, -0.25, K]], deagle: pistol(K, 0.27, '#a9b0b3'),
  mp5: rifle({ body: K, stock: K, guard: G, barrel: 0.1, magRot: 0.12 }),
  p90: [[0.055, 0.12, 0.42, 0, -0.01, 0, G], [0.045, 0.03, 0.34, 0, 0.065, 0, TAN], ['c', 0.013, 0.12, 0, 0.01, -0.26, K], [0.03, 0.05, 0.09, 0, 0.1, -0.06, K], [0.04, 0.08, 0.06, 0, -0.08, -0.06, G, 0.3]],
  nova: [[0.045, 0.075, 0.26, 0, 0, -0.05, K], ['c', 0.014, 0.5, 0, 0.02, -0.42, K], ['c', 0.014, 0.4, 0, -0.012, -0.36, S], [0.05, 0.05, 0.16, 0, -0.012, -0.36, G], [0.038, 0.1, 0.26, 0, -0.035, 0.2, G, -0.1]],
  galil: rifle({ body: K, stock: G, guard: WOOD, barrel: 0.26 }), famas: rifle({ body: GRN, stock: GRN, guard: GRN, barrel: 0.18, magRot: 0, mag: [[0.018, 0.03, 0.3, 0, 0.09, -0.12, K]] }),
  ak47: rifle({ body: K, stock: WOOD, guard: WOOD, barrel: 0.3, magC: '#4a3222', magRot: 0.4, magL: 0.24 }), m4a1: rifle({ body: K, stock: K, guard: G, barrel: 0.24, magRot: 0.1, mag: [[0.016, 0.02, 0.2, 0, 0.075, -0.08, G]] }),
  ssg: sniper(TAN, 0.42), awp: sniper(GRN, 0.52),
  he: [[0.07, 0.09, 0.07, 0, 0, 0, GRN], [0.03, 0.03, 0.03, 0, 0.06, 0, S], [0.012, 0.07, 0.02, 0.035, 0.035, 0, S]],
  flash: [[0.055, 0.12, 0.055, 0, 0, 0, '#9aa3a6'], [0.03, 0.03, 0.03, 0, 0.075, 0, K], [0.012, 0.08, 0.02, 0.03, 0.04, 0, S]],
  smoke: [[0.06, 0.13, 0.06, 0, 0, 0, '#5c6b62'], [0.062, 0.025, 0.062, 0, 0.02, 0, '#d9d2b8'], [0.03, 0.03, 0.03, 0, 0.08, 0, K]],
  bomb: [[0.26, 0.08, 0.18, 0, 0, 0, '#5b4a34'], [0.1, 0.02, 0.09, -0.05, 0.05, 0, K], [0.07, 0.005, 0.03, -0.05, 0.062, -0.02, '#7dff8a'], [0.05, 0.02, 0.14, 0.07, 0.05, 0, '#b63a28']],
};
const cache = {};
const gunGeo = (id) => (cache[id] ??= build(GUNS[id]));
export const gunMesh = (id) => new THREE.Mesh(gunGeo(id), mat);
export const muzzleZ = (id) => { const g = gunGeo(id); if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox.min.z; };

/** Birinci şahıs kollar + silah. */
export function viewModel(id, sleeve) {
  const g = new THREE.Group(), gun = gunMesh(id); g.add(gun);
  const skin = '#c99a72', two = GUNS[id].length > 6 && id !== 'usp';
  const arm = (x, y, z, ry, rx) => { const a = new THREE.Mesh(build([[0.07, 0.07, 0.07, 0, 0, 0, '#2d2f30'], [0.055, 0.055, 0.06, 0, 0, 0.05, skin], [0.085, 0.085, 0.42, 0, 0, 0.29, sleeve]]), mat); a.position.set(x, y, z); a.rotation.set(rx, ry, 0, 'YXZ'); g.add(a); };
  arm(0.005, -0.085, 0.04, 0.2, 0.45);
  if (two) arm(-0.015, -0.045, id === 'p90' ? -0.12 : -0.33, -0.5, 0.55);
  return g;
}

const LOOK = {
  1: { shirt: '#a9824d', vest: '#5a4327', pants: '#6d5a3e', head: '#7a2f22' },
  2: { shirt: '#3e6078', vest: '#22323d', pants: '#34434c', head: '#2b4152' },
};
const ffaLook = (id) => { const h = (id * 0.381) % 1; const c = (s, l) => '#' + new THREE.Color().setHSL(h, s, l).getHexString(); return { shirt: c(0.5, 0.42), vest: c(0.35, 0.2), pants: '#4b4a44', head: c(0.55, 0.3) }; };

/** Üçüncü şahıs karakter. Ayaklar y=0, baş merkezi y≈1.63; isabet kutularıyla aynı ölçüler. */
export class Character {
  constructor(team, id) {
    const l = LOOK[team] || ffaLook(id);
    this.sleeve = l.shirt;
    this.root = new THREE.Group(); this.upper = new THREE.Group(); this.root.add(this.upper);
    const M = (parts) => { const m = new THREE.Mesh(build(parts), mat); m.castShadow = true; return m; };
    this.torso = M([[0.4, 0.5, 0.24, 0, 0.27, 0, l.shirt], [0.43, 0.38, 0.29, 0, 0.29, 0, l.vest], [0.1, 0.12, 0.06, -0.12, 0.16, -0.17, l.pants], [0.1, 0.12, 0.06, 0.02, 0.16, -0.17, l.pants], [0.42, 0.06, 0.27, 0, 0.03, 0, '#2a241c'], [0.26, 0.3, 0.12, 0, 0.32, 0.19, l.pants]]);
    this.head = M([[0.2, 0.24, 0.21, 0, 0, 0, '#c99a72'], [0.25, 0.13, 0.27, 0, 0.1, 0.01, l.head], [0.22, 0.09, 0.03, 0, -0.07, -0.11, l.head], [0.19, 0.045, 0.02, 0, 0.02, -0.11, '#15191c'], [0.1, 0.1, 0.1, 0, -0.15, 0.01, '#b88862']]);
    this.head.position.y = 0.78;
    this.arms = new THREE.Group(); this.arms.position.y = 0.46;
    const arm = (x, ry, rx, len) => { const a = M([[0.11, 0.11, len * 0.6, 0, 0, -len * 0.3, l.shirt], [0.09, 0.09, len * 0.35, 0, 0, -len * 0.75, l.shirt], [0.08, 0.08, 0.09, 0, 0, -len, '#2d2f30']]); a.position.x = x; a.rotation.set(rx, ry, 0, 'YXZ'); this.arms.add(a); };
    arm(0.23, 0.35, -0.3, 0.38); arm(-0.23, -0.55, -0.2, 0.52);
    this.gunSlot = new THREE.Group(); this.gunSlot.position.set(0.09, -0.04, -0.36); this.arms.add(this.gunSlot);
    this.upper.add(this.torso, this.head, this.arms); this.upper.position.y = 0.85;
    this.legs = [-1, 1].map((s) => { const m = M([[0.16, 0.45, 0.18, 0, -0.22, 0, l.pants], [0.14, 0.32, 0.16, 0, -0.58, 0, l.pants], [0.15, 0.1, 0.27, 0, -0.8, -0.04, '#25211c']]); m.position.set(s * 0.11, 0.85, 0); this.root.add(m); return m; });
    this.phase = 0; this.gunId = null; this.dead = 0; this.kick = 0;
  }
  setGun(id) { if (id === this.gunId) return; this.gunId = id; this.gunSlot.clear(); const m = gunMesh(id); m.castShadow = true; this.gunSlot.add(m); }
  update(dt, yaw, pitch, crouch, speed, fwd, ground) {
    this.root.rotation.y = yaw; this.phase += dt * speed * 2.1; this.kick = Math.max(0, this.kick - dt * 9);
    const amp = ground ? Math.min(0.75, speed * 0.14) : 0.3, hip = 0.85 - 0.5 * crouch, sw = ground ? Math.sin(this.phase) * amp : 0.35;
    const dir = Math.abs(fwd) < 0.2 ? 0.5 : Math.sign(fwd);
    this.legs.forEach((l, i) => { l.position.y = hip; l.scale.y = hip / 0.85; l.rotation.x = (i ? 1 : -1) * sw * dir; });
    this.upper.position.y = hip + Math.abs(Math.cos(this.phase)) * amp * 0.04;
    this.arms.rotation.x = pitch; this.arms.position.z = this.kick * 0.05; this.head.rotation.x = pitch * 0.7; this.torso.rotation.x = pitch * 0.15;
  }
  dispose() { this.root.traverse((o) => { if (o.isMesh && !Object.values(cache).includes(o.geometry)) o.geometry.dispose(); }); }
}

export function nameTag(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const g = c.getContext('2d', { willReadFrequently: true });
  g.font = '600 26px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#000b'; g.strokeText(text, 128, 32); g.fillStyle = color; g.fillText(text, 128, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false })); s.scale.set(1.3, 0.245, 1); return s;
}
