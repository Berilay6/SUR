// Kısa ömürlü efektler: mermi izi, delik, parçacık, patlama, sis.
import * as THREE from 'three';
import { SMOKE_R } from '/shared/constants.js';
import { canvasTex } from './world.js';
import { settings } from './settings.js';

const soft = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d', { willReadFrequently: true }), q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  q.addColorStop(0, '#ffff'); q.addColorStop(0.5, '#fff9'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
})();
const star = canvasTex(128, 128, (g) => { g.translate(64, 64); const q = g.createRadialGradient(0, 0, 0, 0, 0, 60); q.addColorStop(0, '#fff'); q.addColorStop(0.25, '#ffe6a8'); q.addColorStop(1, '#ff9a2a00'); g.fillStyle = q; for (let i = 0; i < 11; i++) { const a = i * 0.571, l = 34 + (i * 17) % 28; g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, -8); g.lineTo(l, 0); g.lineTo(0, 8); g.fill(); g.restore(); } g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill(); });
const hole = canvasTex(128, 128, (g) => { g.translate(64, 64); for (let i = 0; i < 26; i++) { const a = i * 0.9, r = 16 + (i * 13) % 24; g.fillStyle = `rgba(${i % 2 ? '225,210,180' : '60,48,34'},${0.16 + (i % 4) * 0.07})`; g.beginPath(); g.ellipse(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, 6 + (i % 5) * 2.5, 4 + (i % 3) * 2, a, 0, 7); g.fill(); } const q = g.createRadialGradient(0, 0, 3, 0, 0, 17); q.addColorStop(0, '#050403'); q.addColorStop(0.65, '#15100cee'); q.addColorStop(1, '#15100c00'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 18, 0, 7); g.fill(); });
const blood = canvasTex(256, 256, (g) => { g.translate(128, 128); for (let i = 0; i < 95; i++) { const a = i * 2.4, r = ((i * 37) % 100) / 100, d = r * r * 112, s = (1 - r) * 25 + 2.5; g.fillStyle = `rgba(${70 + (i % 4) * 11},4,3,${0.6 + (i % 3) * 0.13})`; g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, s * (1 + r), s, a, 0, 7); g.fill(); } });
const BLOODS = 60, DECALS = 160, BITS = 260;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), ONE = new THREE.Vector3(1, 1, 1), C = new THREE.Color();

export class Effects {
  constructor(scene) {
    this.scene = scene; this.items = []; this.smokes = [];
    this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshStandardMaterial({ map: hole, roughness: 1, transparent: true, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false }), DECALS);
    this.bloods = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: blood, roughness: 0.35, transparent: true, polygonOffset: true, polygonOffsetFactor: -3, depthWrite: false }), BLOODS); this.bl = 0; this.bloods.receiveShadow = true;
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), BITS);
    M.makeScale(0, 0, 0);
    for (const m of [this.decals, this.bloods, this.bits]) { for (let i = 0; i < m.count; i++) m.setMatrixAt(i, M); m.frustumCulled = false; scene.add(m); }
    for (let i = 0; i < BITS; i++) this.bits.setColorAt(i, C.set(0xffffff));
    this.di = 0; this.bi = 0; this.bit = Array.from({ length: BITS }, () => ({ life: 0 }));
    this.tracerG = new THREE.CylinderGeometry(0.012, 0.012, 1, 4); this.tracerG.rotateX(Math.PI / 2);
    this.light = new THREE.PointLight(0xffc36b, 0, 14, 1.8); scene.add(this.light); this.lightV = 0;
  }
  add(obj, life, update) { this.scene.add(obj); this.items.push({ obj, life, t: 0, update }); }
  sprite(x, y, z, size, color, opacity = 1, add = false) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color, opacity, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.position.set(x, y, z); s.scale.setScalar(size); return s;
  }
  tracer(a, b) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (d < 3) return;
    const m = new THREE.Mesh(this.tracerG, new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.75, fog: false }));
    const len = Math.min(5, d * 0.4), dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).divideScalar(d); m.scale.z = len; m.quaternion.setFromUnitVectors(Z, dir);
    this.add(m, Math.max(0.03, (d - len) / 260), (o, t, k) => { const q = len / 2 + (d - len) * k; o.position.set(a[0] + dir.x * q, a[1] + dir.y * q, a[2] + dir.z * q); });
  }
  bloodDecal(p, n, size) {
    if (!settings.blood) return; Q.setFromUnitVectors(Z, V.set(...n)); const R = new THREE.Quaternion().setFromAxisAngle(Z, Math.random() * 6.28); M.compose(V.set(p[0] + n[0] * 0.008, p[1] + n[1] * 0.008, p[2] + n[2] * 0.008), Q.multiply(R), new THREE.Vector3(size, size, 1));
    this.bloods.setMatrixAt(this.bl = (this.bl + 1) % BLOODS, M); this.bloods.instanceMatrix.needsUpdate = true;
  }
  mist(p) { if (settings.blood) for (let i = 0; i < 3; i++) this.add(this.sprite(p[0] + (Math.random() - 0.5) * 0.15, p[1] + (Math.random() - 0.5) * 0.15, p[2] + (Math.random() - 0.5) * 0.15, 0.2, 0x6e0d08, 0.75), 0.28, (o, t, k) => { o.scale.setScalar(0.2 + k * 0.55); o.material.opacity = 0.75 * (1 - k); }); }
  star(size) { const s = this.sprite(0, 0, 0, size, 0xffffff, 1, true); s.material.map = star; s.material.color.setRGB(3, 2.3, 1.4); s.material.rotation = Math.random() * 6.28; return s; }
  muzzle(x, y, z) { const s = this.star(0.6); s.position.set(x, y, z); this.add(s, 0.045); this.glow(x, y, z, 14); }
  glow(x, y, z, v) { if (v < this.lightV) return; this.light.position.set(x, y, z); this.lightV = v; }
  decal(p, n) {
    Q.setFromUnitVectors(Z, V.set(...n)); M.compose(V.set(p[0] + n[0] * 0.006, p[1] + n[1] * 0.006, p[2] + n[2] * 0.006), Q, ONE);
    this.decals.setMatrixAt(this.di = (this.di + 1) % DECALS, M); this.decals.instanceMatrix.needsUpdate = true;
  }
  spray(p, n, count, color, speed = 3, size = 0.035) {
    count = Math.ceil(count * [0.35, 1, 1.6][settings.particles]);
    for (let i = 0; i < count; i++) {
      this.bi = (this.bi + 1) % BITS; const r = () => (Math.random() - 0.5) * speed;
      this.bit[this.bi] = { life: 0.35 + Math.random() * 0.35, x: p[0], y: p[1], z: p[2], vx: n[0] * speed * 0.6 + r(), vy: n[1] * speed * 0.6 + r() + 1.2, vz: n[2] * speed * 0.6 + r(), s: size * (0.6 + Math.random()) };
      this.bits.setColorAt(this.bi, C.set(color));
    }
    this.bits.instanceColor.needsUpdate = true;
  }
  /** Kovan: sağa doğru fırlayan pirinç parça. */
  casing(p, r) { if (!settings.particles) return; this.bi = (this.bi + 1) % BITS; this.bit[this.bi] = { life: 0.7, x: p[0], y: p[1], z: p[2], vx: r[0] * 2.2 + Math.random() - 0.5, vy: 1.7 + Math.random(), vz: r[2] * 2.2 + Math.random() - 0.5, s: 0.006, l: 2.6 }; this.bits.setColorAt(this.bi, C.set(0xd9a441)); this.bits.instanceColor.needsUpdate = true; }
  impact(p, n, matName) {
    this.decal(p, n); const col = matName === 'wood' ? 0x9a6b3a : matName === 'metal' ? 0xffd08a : 0xcbb48a; this.spray(p, n, 5, col);
    this.add(this.sprite(p[0] + n[0] * 0.1, p[1] + n[1] * 0.1, p[2] + n[2] * 0.1, 0.25, 0xcdbb98, 0.5), 0.35, (o, t, k) => { o.scale.setScalar(0.25 + k * 0.6); o.material.opacity = 0.5 * (1 - k); });
  }
  boom(x, y, z, big) {
    const s = big ? 5 : 1; this.glow(x, y + 0.6, z, big ? 900 : 160);
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, r = Math.random() * 1.2 * s; this.add(this.sprite(x + Math.cos(a) * r, y + 0.4 + Math.random() * s, z + Math.sin(a) * r, 2 * s, i % 2 ? 0xffa53a : 0xffdd88, 0.9, true), 0.25 + Math.random() * 0.15 * s, (o, t, k) => { o.material.opacity = 0.9 * (1 - k); }); }
    for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28, r = Math.random() * 1.3 * s, up = 0.8 + Math.random(); this.add(this.sprite(x + Math.cos(a) * r, y + 0.5, z + Math.sin(a) * r, 2.2 * s, 0x5c5247, 0.6), 1.2 + Math.random() * s * 0.5, (o, t, k) => { o.position.y = y + 0.5 + up * t * s * 0.5; o.material.opacity = 0.6 * (1 - k); }); }
    this.spray([x, y + 0.2, z], [0, 1, 0], big ? 80 : 30, 0x6b5b45, 9, 0.07);
  }
  flash(x, y, z) { this.glow(x, y + 0.3, z, 400); this.add(this.sprite(x, y + 0.2, z, 5, 0xffffff, 1, true), 0.18, (o, t, k) => { o.material.opacity = 1 - k; }); }
  smoke(s, now) {
    const g = new THREE.Group(), left = s.until - now, age = 15 - left;
    for (let i = 0; i < 34; i++) {
      const a = i * 2.4, r = SMOKE_R * 0.72 * Math.sqrt((i + 0.5) / 34), y = 0.4 + ((i * 7) % 10) / 10 * 2.1, p = this.sprite(0, 0, 0, 3.1, i % 3 ? 0xc9cbc7 : 0xb4b7b4, 0);
      p.userData = [Math.cos(a) * r, y, Math.sin(a) * r, i]; g.add(p);
    }
    g.position.set(s.x, s.y, s.z);
    const it = { obj: g, life: left, t: 0, smoke: true, update: (o, t) => {
      const grow = Math.min(1, (t + age) / 0.8), fade = Math.min(1, (left - t) / 1.5);
      for (const p of o.children) { const [x, y, z, i] = p.userData; p.position.set(x * grow + Math.sin(t * 0.5 + i) * 0.12, y * grow, z * grow + Math.cos(t * 0.4 + i) * 0.12); p.material.opacity = 0.9 * grow * fade; }
    } };
    this.scene.add(g); this.items.push(it);
  }
  // Malzemeler bilerek dispose edilmez: türünün sonuncusu silinirse three.js derlenmiş shader'ı da atar, sonraki mermide yeniden derleyip kareyi dondurur
  free(it) { this.scene.remove(it.obj); }
  /** Oyunda ilk kez görünecek malzemelerin örnekleri; menüde bir kez çizilince shader'ları hazır olur. */
  samples() { return [this.sprite(0, 0, 0, 1, 0xffffff), this.sprite(0, 0, 0, 1, 0xffffff, 1, true), this.star(1), new THREE.Mesh(this.tracerG, new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.75, fog: false }))]; }
  clear() {
    for (const it of this.items) this.free(it); this.items = [];
    M.makeScale(0, 0, 0); for (let i = 0; i < DECALS; i++) this.decals.setMatrixAt(i, M); for (let i = 0; i < BLOODS; i++) this.bloods.setMatrixAt(i, M); this.decals.instanceMatrix.needsUpdate = this.bloods.instanceMatrix.needsUpdate = true;
  }
  update(dt) {
    this.items = this.items.filter((it) => { it.t += dt; if (it.t >= it.life) { this.free(it); return false; } it.update?.(it.obj, it.t, it.t / it.life); return true; });
    this.lightV *= Math.exp(-dt * 16); if (this.lightV < 0.05) this.lightV = 0; this.light.intensity = this.lightV;
    for (let i = 0; i < BITS; i++) {
      const b = this.bit[i]; if (b.life <= 0) continue; b.life -= dt;
      if (b.life <= 0) M.makeScale(0, 0, 0); else { b.vy -= 14 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; M.makeScale(b.s, b.s, b.s * (b.l || 1)).setPosition(b.x, b.y, b.z); }
      this.bits.setMatrixAt(i, M);
    }
    this.bits.instanceMatrix.needsUpdate = true;
  }
}
