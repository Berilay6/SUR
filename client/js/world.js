// Harita kutularını tek parça geometrilere çevirir; dokular canvas ile üretilir.
import * as THREE from 'three';
import { MAP, areaName } from '/shared/map.js';

let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  // CPU'da tutulan canvas, GPU sıfırlansa da içeriğini korur
  draw(c.getContext('2d', { willReadFrequently: true }), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const speckle = (g, s, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = rand() < 0.5 ? `rgba(0,0,0,${a * rand()})` : `rgba(255,255,255,${a * rand()})`; const r = 1 + rand() * 3; g.fillRect(rand() * s, rand() * s, r, r); } };
const blotch = (g, s, n, a, rgb) => { for (let i = 0; i < n; i++) { const x = rand() * s, y = rand() * s, r = s * (0.05 + rand() * 0.16); const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); } };

// Malzeme başına: doku çizimi ve bir tekrarın kapladığı metre
const TEX = {
  sand: [4, (g, s) => { g.fillStyle = '#cdb083'; g.fillRect(0, 0, s, s); blotch(g, s, 26, 0.13, '110,80,45'); blotch(g, s, 18, 0.14, '255,235,190'); speckle(g, s, 5000, 0.16); }],
  tile: [3, (g, s) => {
    g.fillStyle = '#8f8069'; g.fillRect(0, 0, s, s); const n = 4, c = s / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = rand() * 22 - 11; g.fillStyle = `rgb(${190 + v},${172 + v},${140 + v})`; g.fillRect(i * c + 2, j * c + 2, c - 4, c - 4); }
    blotch(g, s, 14, 0.12, '90,70,45'); speckle(g, s, 3500, 0.14);
  }],
  plaster: [5, (g, s) => {
    g.fillStyle = '#e6d6b8'; g.fillRect(0, 0, s, s); blotch(g, s, 24, 0.12, '140,105,65'); blotch(g, s, 14, 0.2, '255,250,235'); speckle(g, s, 4500, 0.09);
    for (let k = 0; k < 3; k++) { // dökülmüş sıva altında tuğla
      const x = rand() * s * 0.8, y = rand() * s * 0.8;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) if (rand() < 0.7) { g.fillStyle = `rgba(${165 + rand() * 25},${115 + rand() * 20},75,.75)`; g.fillRect(x + i * 27 + (j % 2) * 13, y + j * 12, 24, 9); }
    }
    g.strokeStyle = 'rgba(90,65,40,.35)'; for (let k = 0; k < 5; k++) { let x = rand() * s, y = rand() * s; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 6; i++) g.lineTo(x += rand() * 30 - 15, y += rand() * 24); g.stroke(); }
  }],
  stone: [4, (g, s) => {
    g.fillStyle = '#80694a'; g.fillRect(0, 0, s, s); const rows = 8, h = s / rows;
    for (let j = 0; j < rows; j++) { const cols = 4, w = s / cols, off = (j % 2) * w / 2; for (let i = -1; i <= cols; i++) { const v = ((i + cols) % cols * 7 + j * 13) % 11 * 4 - 20; g.fillStyle = `rgb(${188 + v},${160 + v},${118 + v})`; g.fillRect(i * w + off + 2, j * h + 2, w - 4, h - 4); g.fillStyle = 'rgba(255,240,205,.16)'; g.fillRect(i * w + off + 2, j * h + 2, w - 4, 4); g.fillStyle = 'rgba(50,30,10,.2)'; g.fillRect(i * w + off + 2, j * h + h - 7, w - 4, 5); } }
    blotch(g, s, 16, 0.13, '70,50,25'); speckle(g, s, 5500, 0.18);
  }],
  wood: [0, (g, s) => {
    const n = 6; for (let i = 0; i < n; i++) { const v = rand() * 24 - 12; g.fillStyle = `rgb(${156 + v},${111 + v},${62 + v})`; g.fillRect(0, i * s / n, s, s / n); g.fillStyle = 'rgba(40,22,8,.7)'; g.fillRect(0, i * s / n, s, 3); for (let k = 0; k < 12; k++) { g.fillStyle = `rgba(60,34,12,${rand() * 0.25})`; g.fillRect(rand() * s, i * s / n + rand() * s / n, 60 + rand() * 180, 2); } }
    const b = s * 0.1; g.fillStyle = '#7d552c'; g.fillRect(0, 0, s, b); g.fillRect(0, s - b, s, b); g.fillRect(0, 0, b, s); g.fillRect(s - b, 0, b, s);
    g.save(); g.translate(s / 2, s / 2); g.rotate(Math.PI / 4); g.fillRect(-s * 0.6, -b / 2, s * 1.2, b); g.restore();
    g.strokeStyle = 'rgba(35,18,6,.75)'; g.lineWidth = 3; g.strokeRect(b, b, s - 2 * b, s - 2 * b); g.strokeRect(1, 1, s - 2, s - 2);
    g.fillStyle = '#3a3027'; for (const x of [b / 2, s - b / 2]) for (const y of [b / 2, s - b / 2]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  }],
  metal: [0, (g, s) => {
    g.fillStyle = '#5f7a72'; g.fillRect(0, 0, s, s); for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.08)'; g.fillRect(i * s / 10, 0, s / 10, s); }
    blotch(g, s, 12, 0.35, '120,62,28'); speckle(g, s, 2000, 0.2); g.strokeStyle = '#33443f'; g.lineWidth = 16; g.strokeRect(0, 0, s, s);
  }],
};
const TINTS = [[1, 1, 1], [1, 0.93, 0.82], [0.95, 0.86, 0.74], [1, 0.97, 0.9], [0.9, 0.9, 0.86], [1, 0.88, 0.76], [0.97, 0.94, 0.85]];

class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, uv, col) {
    const k = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d); for (let q = 0; q < 4; q++) this.n.push(...n);
    this.u.push(...uv); this.c.push(...col[0], ...col[0], ...col[1], ...col[1]); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  box(b, scale, tint = [1, 1, 1], bottom = false) {
    const { x0, y0, z0, x1, y1, z1 } = b;
    const U = (l0, l1, m0, m1) => (scale ? [l0 / scale, m0 / scale, l1 / scale, m0 / scale, l1 / scale, m1 / scale, l0 / scale, m1 / scale] : [0, 0, 1, 0, 1, 1, 0, 1]);
    // Duvar dipleri hafif koyu: ucuz ortam gölgesi
    const dk = b.prop || b.block ? 0.78 : 1, lo = tint.map((v) => v * dk), side = [lo, tint], top = [tint, tint];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], U(x0, x1, y0, y1), side);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], U(x1, x0, y0, y1), side);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], U(z1, z0, y0, y1), side);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], U(z0, z1, y0, y1), side);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], U(x0, x1, z1, z0), top);
    if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], U(x0, x1, z0, z1), top);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false;
    return m;
  }
}

export function buildWorld(scene) {
  const mats = {}, builders = {};
  for (const [k, [, draw]] of Object.entries(TEX)) {
    mats[k] = new THREE.MeshLambertMaterial({ map: canvasTex(512, draw), vertexColors: true });
    builders[k] = new Builder();
  }
  for (const b of MAP.boxes) {
    if (b.hidden) continue;
    builders[b.mat].box(b, TEX[b.mat][0], b.block && b.mat === 'plaster' ? TINTS[b.tint] : undefined, !b.floor && !b.block);
  }

  // Sur mazgalları ve pencereler
  const stone = builders.stone, flat = new Builder();
  for (const b of MAP.boxes) {
    if (!b.block) continue;
    if (b.mat === 'stone') {
      for (let x = b.x0 + 0.5; x < b.x1; x += 2) for (const z of [b.z0, b.z1 - 0.6]) stone.box({ x0: x, x1: x + 1, y0: b.y1, y1: b.y1 + 1.1, z0: z, z1: z + 0.6 }, 4);
      for (let z = b.z0 + 0.5; z < b.z1; z += 2) for (const x of [b.x0, b.x1 - 0.6]) stone.box({ x0: x, x1: x + 0.6, y0: b.y1, y1: b.y1 + 1.1, z0: z, z1: z + 1 }, 4);
      continue;
    }
    // Saçak
    stone.box({ x0: b.x0 - 0.12, x1: b.x1 + 0.12, z0: b.z0 - 0.12, z1: b.z1 + 0.12, y0: b.y1, y1: b.y1 + 0.3 }, 4, [1.05, 1, 0.92], true);
    const wood = [[0.24, 0.42, 0.44], [0.45, 0.29, 0.16], [0.3, 0.38, 0.28]][b.tint % 3], y = 4.4;
    const win = (x, z, ax) => {
      const w = 0.55, h = 1.25, t = 0.07;
      const bx = (l0, l1, a, c, d, col) => flat.box(ax === 'x' ? { x0: x + l0, x1: x + l1, y0: a, y1: c, z0: z - d, z1: z + d } : { z0: z + l0, z1: z + l1, y0: a, y1: c, x0: x - d, x1: x + d }, 1, col, true);
      bx(-w, w, y, y + h, t * 0.5, [0.07, 0.09, 0.1]); bx(-w - 0.5, -w, y, y + h, t, wood); bx(w, w + 0.5, y, y + h, t, wood);
      bx(-w - 0.6, w + 0.6, y - 0.14, y, t * 2.2, [0.72, 0.62, 0.47]);
    };
    for (let x = b.x0 + 2; x < b.x1 - 1; x += 4) { if (areaName(x, b.z0 - 0.5)) win(x, b.z0, 'x'); if (areaName(x, b.z1 + 0.5)) win(x, b.z1, 'x'); }
    for (let z = b.z0 + 2; z < b.z1 - 1; z += 4) { if (areaName(b.x0 - 0.5, z)) win(b.x0, z, 'z'); if (areaName(b.x1 + 0.5, z)) win(b.x1, z, 'z'); }
  }
  // Köşe burçları
  for (const [x, z] of [[0, 0], [MAP.w, 0], [0, MAP.d], [MAP.w, MAP.d], [32, -1], [66, -1], [MAP.w + 1, 40], [-1, 38], [33, MAP.d + 1], [66, MAP.d + 1]]) {
    const r = 5; stone.box({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: 10, y1: 15 }, 4);
    for (let i = -r; i < r; i += 2) for (const [a, c] of [[i, -r], [i, r - 0.7], [-r, i], [r - 0.7, i]]) stone.box({ x0: x + a, x1: x + a + 1, z0: z + c, z1: z + c + 0.7, y0: 15, y1: 16.2 }, 4);
  }
  for (const [k, b] of Object.entries(builders)) if (b.p.length) scene.add(b.mesh(mats[k]));
  scene.add(flat.mesh(new THREE.MeshLambertMaterial({ vertexColors: true })));

  // Bölge harfleri ve kurma alanı çerçevesi
  for (const [k, s] of Object.entries(MAP.sites)) {
    const t = canvasTex(256, (g, n) => { g.clearRect(0, 0, n, n); g.strokeStyle = g.fillStyle = 'rgba(176,44,26,.8)'; g.lineWidth = 12; g.beginPath(); g.arc(n / 2, n / 2, n * 0.42, 0, 7); g.stroke(); g.font = `bold ${n * 0.6}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, n / 2, n * 0.53); });
    const decal = (x, y, z, size, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x, y, z); if (ry === undefined) m.rotation.x = -Math.PI / 2; else m.rotation.y = ry; m.receiveShadow = true; scene.add(m); };
    decal(s.plants[0][0], s.y + 0.02, s.plants[0][1], 3);
    if (k === 'A') { decal(80, 4.2, 8.03, 3, 0); decal(68.03, 2.7, 26, 1.7, Math.PI / 2); } else { decal(12, 4, 8.03, 3, 0); decal(4.03, 4, 18, 3, Math.PI / 2); }
  }

  // Palmiyeler
  const trunk = new THREE.MeshLambertMaterial({ color: 0x80603c }), leaf = new THREE.MeshLambertMaterial({ color: 0x5d8238, side: THREE.DoubleSide });
  const leafG = new THREE.PlaneGeometry(0.6, 2.6, 1, 4); leafG.translate(0, 1.3, 0);
  { const p = leafG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -0.17 * y * y); p.setX(i, p.getX(i) * (1 - (y / 3) ** 2)); } leafG.computeVertexNormals(); }
  for (const [x, z, y] of MAP.palms) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 5.2, 8), trunk); t.position.y = 2.6; t.castShadow = true; g.add(t);
    for (let i = 0; i < 11; i++) { const l = new THREE.Mesh(leafG, leaf); l.position.y = 5.15; l.rotation.set(0.75 + (i % 3) * 0.22, i * 0.571, 0, 'YXZ'); l.castShadow = true; g.add(l); }
    scene.add(g);
  }
  // Tünel lambaları
  for (const [x, y, z] of MAP.lights) {
    const l = new THREE.PointLight(0xffb566, 28, 15, 1.6); l.position.set(x, y - 0.3, z); scene.add(l);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 0.3, 8), new THREE.MeshBasicMaterial({ color: 0xffdca0 })); m.position.set(x, y + 0.1, z); scene.add(m);
  }
  // Uzak zemin ve gökyüzü
  const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 32), new THREE.MeshLambertMaterial({ color: 0xc4a677 })); ground.rotation.x = -Math.PI / 2; ground.position.set(48, -2.1, 40); scene.add(ground);
  const sun = new THREE.Vector3(0.45, 0.78, 0.38).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: sun } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 s; void main(){ vec3 n = normalize(d); float h = max(n.y, 0.);
      vec3 c = mix(vec3(.93,.83,.66), vec3(.33,.58,.80), pow(h, .45)); float q = max(dot(n, s), 0.);
      c += vec3(1.,.85,.55) * (pow(q, 900.) * 2. + pow(q, 12.) * .22); gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
  }));
  sky.position.set(48, 0, 40); scene.add(sky);
  scene.fog = new THREE.Fog(0xdcc9a4, 60, 260);

  scene.add(new THREE.HemisphereLight(0xcfe2f2, 0xb08a58, 1.55));
  const dir = new THREE.DirectionalLight(0xffe7bd, 2.9);
  dir.position.set(48 + sun.x * 110, sun.y * 110, 40 + sun.z * 110); dir.target.position.set(48, 0, 40);
  dir.castShadow = true;
  Object.assign(dir.shadow.camera, { left: -66, right: 66, top: 60, bottom: -60, near: 10, far: 220 });
  dir.shadow.bias = -0.0006; dir.shadow.normalBias = 0.05;
  scene.add(dir, dir.target);
  return { sun: dir };
}

/** Radar için kuş bakışı harita çizimi. */
export function radarImage(k) {
  const c = document.createElement('canvas'); c.width = MAP.w * k; c.height = MAP.d * k;
  const g = c.getContext('2d', { willReadFrequently: true });
  const R = (x0, z0, x1, z1, f) => { g.fillStyle = f; g.fillRect(x0 * k, z0 * k, (x1 - x0) * k, (z1 - z0) * k); };
  for (const r of MAP.rooms) R(r[0], r[1], r[2], r[3], r[4] > 0 ? '#8b9c97' : '#6d807d');
  for (const r of MAP.stairs) R(r[0], r[1], r[2], r[3], '#7b8d89');
  for (const s of Object.values(MAP.sites)) R(s.x0, s.z0, s.x1, s.z1, '#b5624a90');
  for (const b of MAP.boxes) if (!b.floor && !b.block && !b.hidden && b.y0 < 2 && b.y1 > 1) R(b.x0, b.z0, b.x1, b.z1, '#2b3a40');
  g.fillStyle = '#fff'; g.font = `bold ${7 * k}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [n, s] of Object.entries(MAP.sites)) g.fillText(n, (s.x0 + s.x1) / 2 * k, (s.z0 + s.z1) / 2 * k);
  return c;
}
