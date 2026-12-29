// Eksene hizalı kutulardan oluşan dünya için çarpışma ve ışın sorguları.
const BUCKET = 8;
const EPS = 1e-4;

export class World {
  constructor(map) {
    this.map = map;
    this.boxes = map.boxes;
    this.nx = Math.ceil(map.w / BUCKET); this.nz = Math.ceil(map.d / BUCKET);
    this.grid = Array.from({ length: this.nx * this.nz }, () => []);
    for (const b of this.boxes)
      for (let j = this.cz(b.z0); j <= this.cz(b.z1); j++)
        for (let i = this.cx(b.x0); i <= this.cx(b.x1); i++) this.grid[j * this.nx + i].push(b);
  }
  cx(x) { return Math.max(0, Math.min(this.nx - 1, Math.floor(x / BUCKET))); }
  cz(z) { return Math.max(0, Math.min(this.nz - 1, Math.floor(z / BUCKET))); }

  /** Oyuncu gövdesiyle kesişen kutular. */
  overlaps(x, y, z, half, h) {
    const out = [];
    const i1 = this.cx(x + half), j1 = this.cz(z + half);
    for (let j = this.cz(z - half); j <= j1; j++) for (let i = this.cx(x - half); i <= i1; i++)
      for (const b of this.grid[j * this.nx + i])
        if (b.x0 < x + half - EPS && b.x1 > x - half + EPS && b.z0 < z + half - EPS && b.z1 > z - half + EPS
          && b.y0 < y + h - EPS && b.y1 > y + EPS && !out.includes(b)) out.push(b);
    return out;
  }
  free(x, y, z, half, h) { return this.overlaps(x, y, z, half, h).length === 0; }

  /** En yakın isabet: {t, n:[x,y,z], box} ya da null. d birim vektör olmalı. */
  raycast(ox, oy, oz, dx, dy, dz, max = 200) {
    let best = max, hit = null, axis = 0, sign = 0;
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    for (const b of this.boxes) {
      let t0 = 0, t1 = best, ax = -1, sg = 0;
      if (dx !== 0) {
        let a = (b.x0 - ox) * ix, c = (b.x1 - ox) * ix, s = -1;
        if (a > c) { const q = a; a = c; c = q; s = 1; }
        if (a > t0) { t0 = a; ax = 0; sg = s; } if (c < t1) t1 = c;
      } else if (ox <= b.x0 || ox >= b.x1) continue;
      if (t0 > t1) continue;
      if (dz !== 0) {
        let a = (b.z0 - oz) * iz, c = (b.z1 - oz) * iz, s = -1;
        if (a > c) { const q = a; a = c; c = q; s = 1; }
        if (a > t0) { t0 = a; ax = 2; sg = s; } if (c < t1) t1 = c;
      } else if (oz <= b.z0 || oz >= b.z1) continue;
      if (t0 > t1) continue;
      if (dy !== 0) {
        let a = (b.y0 - oy) * iy, c = (b.y1 - oy) * iy, s = -1;
        if (a > c) { const q = a; a = c; c = q; s = 1; }
        if (a > t0) { t0 = a; ax = 1; sg = s; } if (c < t1) t1 = c;
      } else if (oy <= b.y0 || oy >= b.y1) continue;
      if (t0 > t1 || ax < 0 || t0 >= best) continue;
      best = t0; hit = b; axis = ax; sign = sg;
    }
    if (!hit) return null;
    const n = [0, 0, 0]; n[axis] = sign;
    return { t: best, n, box: hit };
  }

  /** İki nokta arasında engel yok mu? */
  los(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    return len < 1e-6 || !this.raycast(ax, ay, az, dx / len, dy / len, dz / len, len);
  }
}

/** Işının oyuncu isabet kutularıyla kesişimi: {t, part} ya da null. */
export function rayPlayer(ox, oy, oz, dx, dy, dz, px, py, pz, h, max) {
  let best = max, part = null;
  // Kafa: küre
  const hy = py + h - 0.17, r = 0.17;
  const lx = px - ox, ly = hy - oy, lz = pz - oz;
  const tc = lx * dx + ly * dy + lz * dz;
  const d2 = lx * lx + ly * ly + lz * lz - tc * tc;
  if (tc > 0 && d2 < r * r) {
    const t = tc - Math.sqrt(r * r - d2);
    if (t < best) { best = Math.max(0, t); part = 'head'; }
  }
  // Gövde ve bacaklar: dikey silindirler
  const cyl = (rad, y0, y1, name) => {
    const fx = ox - px, fz = oz - pz;
    const a = dx * dx + dz * dz;
    let t0 = 0, t1 = best;
    if (a > 1e-9) {
      const b = fx * dx + fz * dz, c = fx * fx + fz * fz - rad * rad;
      const disc = b * b - a * c;
      if (disc < 0) return;
      const q = Math.sqrt(disc);
      t0 = Math.max(t0, (-b - q) / a); t1 = Math.min(t1, (-b + q) / a);
    } else if (fx * fx + fz * fz > rad * rad) return;
    if (Math.abs(dy) > 1e-9) {
      let a0 = (y0 - oy) / dy, a1 = (y1 - oy) / dy;
      if (a0 > a1) [a0, a1] = [a1, a0];
      t0 = Math.max(t0, a0); t1 = Math.min(t1, a1);
    } else if (oy < y0 || oy > y1) return;
    if (t0 <= t1 && t0 < best) { best = t0; part = name; }
  };
  cyl(0.29, py + h * 0.46, py + h - 0.32, 'body');
  cyl(0.24, py, py + h * 0.46, 'legs');
  return part ? { t: best, part } : null;
}
