// Haritayı çizer: PBR dokular, köşe başına önceden hesaplanan ortam ışığı, gökyüzü ve eşya modelleri.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MAP, areaName } from '/shared/map.js';

export const SUN = new THREE.Vector3(0.45, 0.78, 0.38).normalize();
const loader = new THREE.TextureLoader();
const texture = (name, srgb) => { const t = loader.load(`/assets/tex/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
export const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d', { willReadFrequently: true }), w, h); // CPU'da tutulur, GPU sıfırlansa da kaybolmaz
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};

// Doku tekrarı (m), renk çarpanı, pürüz, normal şiddeti
const MATS = {
  sand: [3.2, [1.95, 1.72, 1.42], 1, 0.9], tile: [2.6, [1.75, 1.5, 1.18], 0.85, 1], plaster: [2.4, [1.95, 1.75, 1.5], 0.92, 0.8], plaster2: [3.6, [1.55, 1.45, 1.35], 0.92, 1],
  stone: [3, [1.3, 1.18, 1], 0.88, 1], rampart: [3.4, [1.08, 0.97, 0.8], 0.92, 1.2], plank: [1.5, [1.05, 0.92, 0.8], 0.8, 1], frame: [1.2, [2.1, 1.75, 1.35], 0.8, 1], shutter: [1.4, [1.1, 1.1, 1.1], 0.75, 1], metal: [1.8, [0.75, 0.72, 0.95], 0.6, 1],
};
const TINTS = [[1, 1, 1], [1.06, 0.98, 0.86], [0.97, 0.88, 0.76], [1.08, 1.04, 0.98], [0.92, 0.93, 0.9], [1.05, 0.9, 0.78], [1, 0.96, 0.86]];
const noise = (x, y, z) => { const v = Math.sin(x * 0.31 + z * 0.17) * Math.sin(z * 0.23 - y * 0.29 + 1.7) + 0.5 * Math.sin(x * 0.83 + y * 0.6) * Math.sin(z * 0.71 + 0.4); return 1 + v * 0.055; };

// --- Ortam ışığı: her köşeden yarım küreye ışın gönderilir ---
const DIRS = Array.from({ length: 22 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 22), a = i * 2.399963; return [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r)]; });
const REACH = 9;
const solids = MAP.boxes.filter((b) => !b.hidden && !b.model);
function rayDist(list, ox, oy, oz, dx, dy, dz) {
  let best = REACH; const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  for (const b of list) {
    let a = (b.x0 - ox) * ix, c = (b.x1 - ox) * ix, t0 = a < c ? a : c, t1 = a < c ? c : a;
    a = (b.y0 - oy) * iy; c = (b.y1 - oy) * iy; t0 = Math.max(t0, a < c ? a : c); t1 = Math.min(t1, a < c ? c : a);
    a = (b.z0 - oz) * iz; c = (b.z1 - oz) * iz; t0 = Math.max(t0, a < c ? a : c); t1 = Math.min(t1, a < c ? c : a);
    if (t1 > 0 && t0 <= t1 && t0 < best) best = Math.max(0, t0);
  }
  return best;
}

const clear = (l, x, y, z, dx, dy, dz, d) => rayDist(l, x, y, z, dx, dy, dz) >= Math.min(REACH, d) - 0.01;

class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.a = []; this.i = []; this.w = []; }
  /** o köşesinden U ve V boyunca uzanan dikdörtgen; step metrede bir bölünür. */
  face(o, U, V, lu, lv, n, scale, tint, opt = {}) {
    const step = opt.step || 1.1, nu = Math.max(1, Math.ceil(lu / step)), nv = Math.max(1, Math.ceil(lv / step)), base = this.p.length / 3;
    const end = [0, 1, 2].map((k) => o[k] + U[k] * lu + V[k] * lv);
    const near = opt.flat ? null : solids.filter((b) => b.x1 > Math.min(o[0], end[0]) - REACH && b.x0 < Math.max(o[0], end[0]) + REACH && b.z1 > Math.min(o[2], end[2]) - REACH && b.z0 < Math.max(o[2], end[2]) + REACH && b.y1 > Math.min(o[1], end[1]) - 1);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = lu * i / nu, t = lv * j / nv, x = o[0] + U[0] * s + V[0] * t, y = o[1] + U[1] * s + V[1] * t, z = o[2] + U[2] * s + V[2] * t;
      this.p.push(x, y, z); this.n.push(...n);
      if (scale) { const h = Math.abs(n[1]) > 0.5; this.u.push((h ? x : n[0] ? z * -n[0] : x * n[2]) / scale, (h ? -z : y) / scale); } else this.u.push(opt.rot ? j / nv : i / nu, opt.rot ? i / nu : j / nv);
      let k = opt.flat ? 1 : noise(x, y, z); if (opt.grime !== undefined) k *= 1 - 0.3 * Math.exp(-(y - opt.grime) * 1.5);
      this.c.push(tint[0] * k, tint[1] * k, tint[2] * k);
      let ao = 1, warm = 0;
      if (near) for (const [lx, ly, lz] of MAP.lights) { const dx = lx - x, dy = ly - 0.3 - y, dz = lz - z, d = Math.hypot(dx, dy, dz); if (d > 13) continue; const cos = (dx * n[0] + dy * n[1] + dz * n[2]) / d; if (cos <= 0 || !clear(near, x + n[0] * 0.05, y + n[1] * 0.05, z + n[2] * 0.05, dx / d, dy / d, dz / d, d)) continue; warm += cos * 9 / (1 + d * d) * (1 - d / 13); }
      this.w.push(warm);
      if (near) {
        const e = 0.06, ss = Math.min(lu - e, Math.max(e, s)), tt = Math.min(lv - e, Math.max(e, t)), px = o[0] + U[0] * ss + V[0] * tt + n[0] * 0.03, py = o[1] + U[1] * ss + V[1] * tt + n[1] * 0.03, pz = o[2] + U[2] * ss + V[2] * tt + n[2] * 0.03; ao = 0;
        for (const [a, b, c] of DIRS) { const d = rayDist(near, px, py, pz, U[0] * a + V[0] * b + n[0] * c, U[1] * a + V[1] * b + n[1] * c, U[2] * a + V[2] * b + n[2] * c); ao += d >= REACH ? 1 : 0.16 + 0.5 * d / REACH; }
        ao /= DIRS.length;
      }
      this.a.push(ao);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1; this.i.push(a, b, c, a, c, d); }
  }
  box({ x0, y0, z0, x1, y1, z1 }, scale, tint = [1, 1, 1], o = {}) {
    const X = x1 - x0, Y = y1 - y0, Z = z1 - z0, side = { ...o };
    if (!o.topOnly) {
      this.face([x0, y0, z1], [1, 0, 0], [0, 1, 0], X, Y, [0, 0, 1], scale, tint, side); this.face([x1, y0, z0], [-1, 0, 0], [0, 1, 0], X, Y, [0, 0, -1], scale, tint, side);
      this.face([x1, y0, z1], [0, 0, -1], [0, 1, 0], Z, Y, [1, 0, 0], scale, tint, side); this.face([x0, y0, z0], [0, 0, 1], [0, 1, 0], Z, Y, [-1, 0, 0], scale, tint, side);
    }
    this.face([x0, y1, z1], [1, 0, 0], [0, 0, -1], X, Z, [0, 1, 0], scale, tint, { ...o, grime: undefined, step: o.topStep || o.step });
    if (o.bottom) this.face([x0, y0, z0], [1, 0, 0], [0, 0, 1], X, Z, [0, -1, 0], scale, tint, { ...o, grime: undefined });
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute;
    g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('uv', new F(this.u, 2)); g.setAttribute('color', new F(this.c, 3)); g.setAttribute('sky', new F(this.a, 1)); g.setAttribute('lamp', new F(this.w, 1)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
  }
}
// Köşe ortam ışığı yalnız dolaylı ışığı karartır; güneş ve lambalar etkilenmez
function bakeAO(mat) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sky, lamp; varying float vSky, vLamp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSky = sky; vLamp = lamp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSky, vLamp;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vSky * mix(vec3(1.18, .98, .78), vec3(1.), vSky); reflectedLight.indirectSpecular *= vSky * vSky; reflectedLight.indirectDiffuse += diffuseColor.rgb * vLamp * vec3(1., .56, .24);');
  };
  return mat;
}

function crate(B, b) {
  const { x0, y0, z0, x1, y1, z1 } = b, s = Math.min(x1 - x0, y1 - y0), e = Math.max(0.07, s * 0.085), i = 0.025, g = 0.85 + ((x0 * 7 + z0 * 3) % 1) * 0.3, ft = MATS.frame[1].map((v) => v * g), O = { step: 0.6, bottom: true };
  B.plank.box({ x0: x0 + i, x1: x1 - i, z0: z0 + i, z1: z1 - i, y0: y0 + 0.01, y1: y1 - i }, 1.1, MATS.plank[1].map((v) => v * g), { step: 0.6 });
  const f = (a) => B.frame.box(a, 0.9, ft, O);
  for (const x of [x0, x1 - e]) for (const z of [z0, z1 - e]) f({ x0: x, x1: x + e, z0: z, z1: z + e, y0, y1 });
  for (const y of [y0, y1 - e]) { for (const z of [z0, z1 - e]) f({ x0: x0 + e, x1: x1 - e, y0: y, y1: y + e, z0: z, z1: z + e }); for (const x of [x0, x1 - e]) f({ x0: x, x1: x + e, y0: y, y1: y + e, z0: z0 + e, z1: z1 - e }); }
}

/** Kapı, pencere, süpürgelik gibi cephe ayrıntıları. */
function facades(B) {
  const floorAt = (x, z) => MAP.rooms.find((r) => x >= r[0] && x < r[2] && z >= r[1] && z < r[3])?.[4];
  const blocked = (x, z, r) => MAP.boxes.some((b) => !b.floor && !b.block && b.y0 < 2.5 && b.x0 < x + r && b.x1 > x - r && b.z0 < z + r && b.z1 > z - r) || MAP.deco.some((d) => Math.hypot(d[1] - x, d[3] - z) < 1.6);
  const cloths = []; let n = 0;
  for (const b of MAP.boxes) {
    if (!b.block) continue;
    const wall = b.mat === 'stone';
    for (const [ax, at, dir, l0, l1] of [['x', b.z1, 1, b.x0, b.x1], ['x', b.z0, -1, b.x0, b.x1], ['z', b.x1, 1, b.z0, b.z1], ['z', b.x0, -1, b.z0, b.z1]]) {
      // Duvardan d kadar taşan kutu; l boyunca, a..c yüksekliğinde
      const put = (B2, l, w, a, c, d0, d1, tint, sc, o) => { const q0 = at + dir * d0, q1 = at + dir * d1, m = Math.min(q0, q1), M = Math.max(q0, q1); B2.box(ax === 'x' ? { x0: l - w, x1: l + w, y0: a, y1: c, z0: m, z1: M } : { z0: l - w, z1: l + w, y0: a, y1: c, x0: m, x1: M }, sc, tint, { step: 1.2, bottom: true, ...o }); };
      const pos = (l) => (ax === 'x' ? [l, at + dir * 0.5] : [at + dir * 0.5, l]);
      for (let l = l0 + 1; l < l1; l += 2) { const y = floorAt(...pos(l)); if (y !== undefined) put(B.stone, l, 1, y, y + 0.32, 0, 0.05, MATS.stone[1].map((v) => v * 0.85), 3); }
      if (wall) continue;
      for (let l = l0 + 2; l < l1 - 1; l += 4) {
        const [px, pz] = pos(l), y = floorAt(px, pz); if (y === undefined) continue; n++;
        const st = MATS.stone[1], wood = [[0.45, 0.85, 0.95], [1.1, 0.95, 0.8], [0.6, 0.85, 0.6]][b.tint % 3], wy = y + 3.4;
        if (n % 3 === 0 && !blocked(px, pz, 1.1)) { // Kapı
          put(B.stone, l - 0.72, 0.13, y, y + 2.35, 0, 0.1, st, 3); put(B.stone, l + 0.72, 0.13, y, y + 2.35, 0, 0.1, st, 3); put(B.stone, l, 0.98, y + 2.35, y + 2.62, 0, 0.13, st, 3);
          put(B.shutter, l, 0.59, y, y + 2.35, 0, 0.045, wood, 1.3); for (const h of [0.45, 1.85]) put(B.dark, l, 0.55, y + h, y + h + 0.06, 0.04, 0.056, [0.13, 0.12, 0.11], 1); put(B.dark, l + 0.42, 0.025, y + 1.05, y + 1.2, 0.04, 0.09, [0.3, 0.25, 0.16], 1);
          if (n % 2) cloths.push([ax, at, dir, l, y + 3.05, n]);
        }
        if (wy + 1.3 > b.y1 - 0.4) continue; // Pencere
        put(B.dark, l, 0.5, wy, wy + 1.2, 0, 0.02, [0.035, 0.045, 0.05], 1); put(B.stone, l, 0.72, wy - 0.13, wy, 0, 0.16, st, 3); put(B.stone, l, 0.66, wy + 1.2, wy + 1.36, 0, 0.1, st, 3);
        for (const s of [-1, 1]) { put(B.stone, l + s * 0.56, 0.06, wy, wy + 1.2, 0, 0.07, st, 3); if (n % 4) put(B.shutter, l + s * 0.9, 0.27, wy + 0.02, wy + 1.18, 0.01, 0.06, wood, 1.1); }
        for (const q of [-0.25, 0, 0.25]) put(B.dark, l + q, 0.012, wy, wy + 1.2, 0.03, 0.05, [0.12, 0.11, 0.1], 1); put(B.dark, l, 0.5, wy + 0.58, wy + 0.61, 0.03, 0.055, [0.12, 0.11, 0.1], 1);
      }
    }
  }
  return cloths;
}

const SKY = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, r = 0.; for (int i = 0; i < 5; i++) { r += a * ns(p); p = p * 2.03 + 7.1; a *= .5; } return r; }
  vec3 skyCol(vec3 n, vec3 s){
    float h = max(n.y, 0.), q = max(dot(n, s), 0.); vec3 c = mix(vec3(.86,.84,.78), vec3(.16,.34,.66), pow(h, .5));
    if (n.y > .01) { vec2 p = n.xz / (n.y + .12) * 1.1; float d = smoothstep(.5, .85, fbm(p + fbm(p * .6) * .6)) * smoothstep(.01, .22, n.y); c = mix(c, vec3(1.05,1.02,.98), d * .75); }
    c += vec3(1., .85, .6) * (pow(q, 10.) * .22 + pow(q, 220.) * .7);
    return n.y < 0. ? mix(c, vec3(.52,.42,.29), smoothstep(0., -.12, n.y)) : c; }`;
const skyMesh = (disc) => new THREE.Mesh(new THREE.SphereGeometry(420, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: SUN } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `varying vec3 d; uniform vec3 s; ${SKY}
    void main(){ vec3 n = normalize(d); vec3 c = skyCol(n, s); ${disc ? 'c += vec3(1.,.9,.7) * 14. * smoothstep(.99945, .9997, dot(n, s));' : ''} gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));

function palms(scene) {
  const frond = canvasTex(128, 512, (g, w, h) => {
    g.lineCap = 'round';
    for (let i = 0; i < 74; i++) { const y = h - 20 - i * 6.3, l = 62 * Math.sin(Math.min(1, (i + 6) / 40) * 1.57) * (1 - (i / 74) ** 3 * 0.75); for (const s of [-1, 1]) { g.strokeStyle = `hsl(${74 + (i * 7) % 16} ${38 + (i * 5) % 14}% ${24 + (i * 11) % 14}%)`; g.lineWidth = 4.2; g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * l * 0.5, y - 9, 64 + s * l, y - 26); g.stroke(); } }
    g.strokeStyle = '#8b8548'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, h); g.lineTo(64, 14); g.stroke();
  });
  const leaf = new THREE.MeshStandardMaterial({ map: frond, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.75 }), LG = new THREE.PlaneGeometry(1.1, 3.1, 2, 8); LG.translate(0, 1.55, 0);
  { const p = LG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -0.15 * y * y - Math.abs(p.getX(i)) * 0.35); } LG.computeVertexNormals(); }
  const bark = canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#7a6448'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 13) { g.fillStyle = '#4c3b28'; g.fillRect(0, y, w, 4); g.fillStyle = '#978059'; g.fillRect(0, y + 4, w, 3); for (let i = 0; i < 9; i++) { g.fillStyle = '#5c4932'; g.fillRect((i * 29 + y * 3) % w, y + 5, 2, 8); } } }), barkM = new THREE.MeshStandardMaterial({ map: bark, roughness: 1 });
  const L = new THREE.InstancedMesh(LG, leaf, MAP.palms.length * 17), T = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.24, 5.2, 12, 8), barkM, MAP.palms.length), o = new THREE.Object3D(); let k = 0;
  MAP.palms.forEach(([x, z, y], j) => {
    o.position.set(x, y + 2.6, z); o.rotation.set(0, j, 0); o.scale.setScalar(1); o.updateMatrix(); T.setMatrixAt(j, o.matrix);
    for (let i = 0; i < 17; i++) { o.position.set(x, y + 5.15, z); o.rotation.set(0.35 + (i % 4) * 0.3, i * 2.4 + j, 0, 'YXZ'); o.scale.setScalar(0.85 + ((i * 7) % 5) * 0.07); o.updateMatrix(); L.setMatrixAt(k++, o.matrix); }
  });
  for (const m of [L, T]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
}

function props(scene) {
  const list = {}, add = (n, x, y, z, r, s) => (list[n] ??= []).push([x, y, z, r, s]);
  for (const b of MAP.boxes) if (b.model) add(b.model, (b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2, b.x0 * 5, 1); for (const [n, x, y, z, r, s] of MAP.deco) add(n, x, y, z, r, s);
  const gl = new GLTFLoader(), o = new THREE.Object3D(), M = new THREE.Matrix4();
  for (const [name, at] of Object.entries(list)) gl.load(`/assets/models/${name}.gltf`, ({ scene: g }) => {
    g.updateMatrixWorld(true);
    g.traverse((m) => {
      if (!m.isMesh) return; const inst = new THREE.InstancedMesh(m.geometry, m.material, at.length);
      at.forEach(([x, y, z, r, s], i) => { o.position.set(x, y, z); o.rotation.set(0, r, 0); o.scale.setScalar(s); o.updateMatrix(); inst.setMatrixAt(i, M.multiplyMatrices(o.matrix, m.matrixWorld)); });
      inst.castShadow = inst.receiveShadow = true; inst.frustumCulled = false; scene.add(inst);
    });
  });
}

export function buildWorld(scene, renderer) {
  const mats = { dark: bakeAO(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 })) }, normals = {}, B = { dark: new Builder() };
  for (const [k, [, , rough, ns]] of Object.entries(MATS)) { normals[k] = texture(k + '_n'); mats[k] = bakeAO(new THREE.MeshStandardMaterial({ map: texture(k + '_d', true), normalMap: normals[k], normalScale: new THREE.Vector2(ns, ns), roughness: rough, vertexColors: true })); B[k] = new Builder(); }
  const use = (k, b, tint = [1, 1, 1], o) => B[k].box(b, MATS[k][0], MATS[k][1].map((v, i) => v * tint[i]), o);
  for (const b of solids) {
    if (b.floor) use(b.mat, b, undefined, { step: 1, topOnly: b.mat === 'sand' && b.y1 === 0 }); else if (b.mat === 'wood') crate(B, b); else if (b.mat === 'metal') B.metal.box(b, 1.6, MATS.metal[1], { step: 0.7 });
    else if (b.block) use(b.mat === 'stone' ? 'rampart' : b.tint % 3 === 1 ? 'plaster2' : 'plaster', { ...b, y0: 0 }, b.mat === 'stone' ? undefined : TINTS[b.tint], { grime: 0, topStep: 5 }); else use('stone', b, undefined, { bottom: b.y0 > 0.5, step: 0.9 });
  }
  const cloths = facades(B), R = (b) => use('rampart', b, undefined, { step: 5, flat: true });
  for (const b of solids) {
    if (!b.block) continue;
    if (b.mat !== 'stone') { use('stone', { x0: b.x0 - 0.14, x1: b.x1 + 0.14, z0: b.z0 - 0.14, z1: b.z1 + 0.14, y0: b.y1 - 0.02, y1: b.y1 + 0.26 }, undefined, { step: 3, flat: true, bottom: true }); continue; }
    for (let x = b.x0 + 0.5; x < b.x1; x += 2) for (const z of [b.z0, b.z1 - 0.6]) R({ x0: x, x1: x + 1, y0: b.y1, y1: b.y1 + 1.1, z0: z, z1: z + 0.6 });
    for (let z = b.z0 + 0.5; z < b.z1; z += 2) for (const x of [b.x0, b.x1 - 0.6]) R({ x0: x, x1: x + 0.6, y0: b.y1, y1: b.y1 + 1.1, z0: z, z1: z + 1 });
  }
  for (const [x, z] of [[0, 0], [MAP.w, 0], [0, MAP.d], [MAP.w, MAP.d], [32, -1], [66, -1], [MAP.w + 1, 40], [-1, 38], [33, MAP.d + 1], [66, MAP.d + 1]]) {
    const r = 5; R({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: 10, y1: 15 }); for (let i = -r; i < r; i += 2) for (const [a, c] of [[i, -r], [i, r - 0.7], [-r, i], [r - 0.7, i]]) R({ x0: x + a, x1: x + a + 1, z0: z + c, z1: z + c + 0.7, y0: 15, y1: 16.2 });
  }
  for (const [k, b] of Object.entries(B)) if (b.p.length) scene.add(b.mesh(mats[k]));

  // Tenteler ve sokak üstü kablolar
  const cols = [['#9c3b2c', '#d8c8a8'], ['#2f5f73', '#d8c8a8'], ['#a97a2c', '#6e2f22'], ['#5d6b3a', '#d3c49c']], V = new THREE.Vector3();
  const clothM = cols.map(([a, b]) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, map: canvasTex(256, 128, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 32, 0, 32, h); } for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(40,25,10,${(i % 7) * 0.018})`; g.fillRect((i * 53) % w, (i * 97) % h, 9, 2); } }) }));
  for (const [ax, at, dir, l, y, n] of cloths) {
    const g = new THREE.PlaneGeometry(2.3, 1.35, 10, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = 0.5 - p.getY(i) / 1.35; p.setXYZ(i, u, -v * 0.62 - Math.sin(v * 3.14) * 0.05 - (v > 0.95 ? Math.abs(Math.sin(u * 5.5)) * 0.06 : 0), v * 1.2 + 0.03); } g.computeVertexNormals();
    const m = new THREE.Mesh(g, clothM[n % 4]); m.position.set(ax === 'x' ? l : at, y, ax === 'x' ? at : l); m.rotation.y = ax === 'x' ? (dir > 0 ? 0 : Math.PI) : dir * Math.PI / 2; m.castShadow = m.receiveShadow = true; scene.add(m);
  }
  const cable = new THREE.LineBasicMaterial({ color: 0x16130f });
  for (const [a, b, z0, z1, y] of [[44, 52, 38, 40, 6], [44, 52, 48, 46, 6.2], [76, 88, 50, 53, 6.4], [76, 88, 60, 57, 6.3], [60, 66, 24, 22, 6.4], [10, 16, 36, 38, 6.2], [38, 62, 12, 9, 6.6]]) for (const o of [0, 0.35]) scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 21 }, (_, i) => { const k = i / 20; return new THREE.Vector3(a + (b - a) * k, y + o - Math.sin(k * Math.PI) * (0.5 + o), z0 + (z1 - z0) * k); })), cable));

  for (const [k, s] of Object.entries(MAP.sites)) {
    const t = canvasTex(256, 256, (g, n) => { g.strokeStyle = g.fillStyle = 'rgba(168,40,22,.86)'; g.lineWidth = 13; g.beginPath(); g.arc(n / 2, n / 2, n * 0.42, 0, 7); g.stroke(); g.font = `bold ${n * 0.6}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, n / 2, n * 0.53); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 700; i++) { g.globalAlpha = (i % 9) / 11; g.beginPath(); g.arc((i * 71) % n, (i * 131) % n, 1 + (i % 4), 0, 7); g.fill(); } });
    const decal = (x, y, z, size, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4 })); m.position.set(x, y, z); if (ry === undefined) m.rotation.x = -Math.PI / 2; else m.rotation.y = ry; m.receiveShadow = true; scene.add(m); };
    decal(s.plants[0][0], s.y + 0.02, s.plants[0][1], 3); if (k === 'A') { decal(85, 4.2, 8.04, 2.6, 0); decal(68.04, 2.7, 26, 1.6, Math.PI / 2); } else { decal(12, 3.6, 8.04, 2.6, 0); decal(4.04, 3.6, 20, 2.6, Math.PI / 2); }
  }
  palms(scene); props(scene);
  for (const [x, y, z] of MAP.lights) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.18, 0.28, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.3, 1.6) })); m.position.set(x, y + 0.15, z); scene.add(m); }

  const gt = texture('sand_d', true); gt.repeat.set(160, 160); const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 48), new THREE.MeshStandardMaterial({ map: gt, color: new THREE.Color(1.9, 1.65, 1.35), roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.set(48, -2.1, 40); scene.add(ground);
  const sky = skyMesh(true); sky.position.set(48, 0, 40); scene.add(sky); scene.fog = new THREE.Fog(0xd9cdb6, 55, 340);
  const es = new THREE.Scene(); es.add(skyMesh(false)); const pm = new THREE.PMREMGenerator(renderer), env = () => pm.fromScene(es, 0, 1, 1000).texture; scene.environment = env(); scene.environmentIntensity = 0.95;
  renderer.domElement.addEventListener('webglcontextrestored', () => { scene.environment = env(); });

  const dir = new THREE.DirectionalLight(0xffe2b4, 3.9); dir.position.set(48 + SUN.x * 110, SUN.y * 110, 40 + SUN.z * 110); dir.target.position.set(48, 0, 40); dir.castShadow = true;
  Object.assign(dir.shadow.camera, { left: -66, right: 66, top: 60, bottom: -60, near: 10, far: 220 }); dir.shadow.bias = -0.0004; dir.shadow.normalBias = 0.045; scene.add(dir, dir.target);
  return { sun: dir, setDetail(on) { for (const k of Object.keys(normals)) { const v = on ? normals[k] : null; if (mats[k].normalMap !== v) { mats[k].normalMap = v; mats[k].needsUpdate = true; } } } };
}

/** Radar için kuş bakışı harita çizimi. */
export function radarImage(k) {
  const c = document.createElement('canvas'); c.width = MAP.w * k; c.height = MAP.d * k; const g = c.getContext('2d', { willReadFrequently: true });
  const R = (x0, z0, x1, z1, f) => { g.fillStyle = f; g.fillRect(x0 * k, z0 * k, (x1 - x0) * k, (z1 - z0) * k); };
  for (const r of [...MAP.rooms, ...MAP.stairs]) R(r[0] - 0.5, r[1] - 0.5, r[2] + 0.5, r[3] + 0.5, '#d7dcd8');
  for (const r of MAP.rooms) R(r[0], r[1], r[2], r[3], r[4] > 0 ? '#7d8a86' : '#5d6a68'); for (const r of MAP.stairs) R(r[0], r[1], r[2], r[3], '#6d7a77');
  for (const s of Object.values(MAP.sites)) R(s.x0, s.z0, s.x1, s.z1, '#b5523c80');
  for (const b of MAP.boxes) if (!b.floor && !b.block && !b.hidden && b.y0 < 2 && b.y1 > 1) R(b.x0, b.z0, b.x1, b.z1, '#28322f');
  return c;
}
