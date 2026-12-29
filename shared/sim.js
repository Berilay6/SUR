// Oyuncu simülasyonu. Aynı kod sunucuda (otorite) ve istemcide (öngörü) çalışır;
// bu yüzden yalnızca duruma ve komuta bağlı olmalı, Math.random kullanılmamalı.
import { B, CMD_DT, HALF, STEP_H, GRAVITY, JUMP_V, heightOf, eyeOf } from './constants.js';
import { WEAPONS } from './weapons.js';

export function newSim() {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, gr: 1, cr: 0,
    inv: [null, null, 'knife', null, null, null, null],
    am: [[0, 0], [0, 0]],
    cs: 2, ls: 2,          // seçili / önceki yuva
    nf: 0, rl: 0,          // atış ve şarjör sayaçları
    ri: 0, rt: 0,          // geri tepme indeksi, toparlanma bekleme süresi
    sc: 0,                 // dürbün seviyesi
    pb: 0,                 // önceki tuşlar
    lock: 0,               // 1: hareket ve ateş kilitli (alım süresi, kurma, imha)
    inf: 0,                // 1: yedek mermi sınırsız
    st: 0,                 // ayak sesi mesafesi
  };
}
export const cloneSim = (s) => ({ ...s, inv: [...s.inv], am: [[...s.am[0]], [...s.am[1]]] });
export const curWeapon = (s) => WEAPONS[s.inv[s.cs]] || WEAPONS.knife;

export function giveWeapon(s, id) {
  const w = WEAPONS[id];
  s.inv[w.slot] = id;
  if (w.mag) s.am[w.slot] = [w.mag, w.res];
  if (s.cs === w.slot) { s.rl = 0; s.sc = 0; s.ri = 0; }
}
export function selectSlot(s, slot) {
  if (slot === s.cs || !s.inv[slot]) return false;
  s.ls = s.cs; s.cs = slot;
  s.nf = curWeapon(s).draw; s.rl = 0; s.sc = 0; s.ri = 0;
  return true;
}
export const bestSlot = (s) => (s.inv[0] ? 0 : s.inv[1] ? 1 : 2);

function hash(a, b) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
export function dirFrom(yaw, pitch) {
  const c = Math.cos(pitch);
  return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
}
/** Geri tepmenin nişana eklediği [yukarı, yana] açı. */
export function recoilOf(w, ri) {
  if (!w.rv || ri <= 0) return [0, 0];
  const up = w.rv * (1 - Math.exp(-ri / 5));
  const side = w.rh * Math.sin(ri * 0.55) * Math.min(1, Math.max(0, (ri - 3) / 5));
  return [up, side];
}
export function spreadOf(s, w) {
  const spd = Math.hypot(s.vx, s.vz);
  let sp = w.zoom && s.sc ? w.zoomSp : w.sp;
  sp += w.mv * Math.max(0, Math.min(1, (spd - 1.6) / 4));
  if (!s.gr) sp += w.mv * 1.2 + 0.02;
  if (s.cr > 0.5 && s.gr) sp *= 0.75;
  return sp + Math.min(s.ri, 12) * 0.0006;
}
export function moveSpeed(s) {
  const w = curWeapon(s);
  return w.speed * (s.sc ? 0.55 : 1);
}

function slide(s, world, axis, d, h) {
  if (!d) return;
  const v = axis === 'x' ? 'vx' : 'vz';
  const nx = axis === 'x' ? s.x + d : s.x, nz = axis === 'z' ? s.z + d : s.z;
  const hits = world.overlaps(nx, s.y, nz, HALF, h);
  if (!hits.length) { s.x = nx; s.z = nz; return; }
  if (s.gr) {
    let top = s.y;
    for (const b of hits) top = Math.max(top, b.y1);
    if (top - s.y <= STEP_H && world.free(nx, top, nz, HALF, h)) { s.x = nx; s.z = nz; s.y = top; return; }
  }
  let edge = d > 0 ? Infinity : -Infinity;
  for (const b of hits) {
    if (axis === 'x') edge = d > 0 ? Math.min(edge, b.x0 - HALF) : Math.max(edge, b.x1 + HALF);
    else edge = d > 0 ? Math.min(edge, b.z0 - HALF) : Math.max(edge, b.z1 + HALF);
  }
  // Zaten iç içeyse geri fırlatma
  if (Math.abs(edge - s[axis]) <= Math.abs(d) + 0.01) s[axis] = edge;
  s[v] = 0;
}

/**
 * Tek komutluk (CMD_DT) adım.
 * c: {s: sıra no, b: tuşlar, y: yaw, p: pitch, w: istenen yuva ya da -1}
 * out: olay listesi -> shot, knife, throw, jump, land, step, reload, switch, empty
 */
export function step(s, c, world, out) {
  const dt = CMD_DT;
  let b = c.b;
  if (s.lock) b &= B.CROUCH;
  const pressed = b & ~s.pb;

  // --- Çömelme ---
  if (b & B.CROUCH) s.cr = Math.min(1, s.cr + dt * 8);
  else if (s.cr > 0) {
    const old = s.cr;
    s.cr = Math.max(0, s.cr - dt * 7);
    if (!world.free(s.x, s.y, s.z, HALF, heightOf(s))) s.cr = old;
  }
  const h = heightOf(s);

  // --- Yatay hareket ---
  let f = (b & B.FWD ? 1 : 0) - (b & B.BACK ? 1 : 0);
  let r = (b & B.RIGHT ? 1 : 0) - (b & B.LEFT ? 1 : 0);
  if (f && r) { f *= Math.SQRT1_2; r *= Math.SQRT1_2; }
  const sin = Math.sin(c.y), cos = Math.cos(c.y);
  const wx = -sin * f + cos * r, wz = -cos * f - sin * r;
  let max = (f || r) ? moveSpeed(s) : 0;
  if (s.cr > 0.5) max *= 0.38; else if (b & B.WALK) max *= 0.52;

  if (s.gr) {
    const sp = Math.hypot(s.vx, s.vz);
    if (sp > 0) {
      const k = Math.max(0, sp - Math.max(sp, 2.2) * 7 * dt) / sp;
      s.vx *= k; s.vz *= k;
    }
  }
  if (max) {
    const cap = s.gr ? max : Math.min(max, 0.8);
    const add = cap - (s.vx * wx + s.vz * wz);
    if (add > 0) {
      const a = Math.min(add, (s.gr ? 11 : 14) * max * dt);
      s.vx += wx * a; s.vz += wz * a;
    }
  }

  // --- Dikey hareket ---
  const wasGround = s.gr;
  let jumped = false;
  if (s.gr && pressed & B.JUMP) {
    s.vy = JUMP_V; s.gr = 0; jumped = true; out.push({ k: 'jump' });
  }
  slide(s, world, 'x', s.vx * dt, h);
  slide(s, world, 'z', s.vz * dt, h);
  if (!s.gr) s.vy -= GRAVITY * dt;

  let ny = s.y + (s.gr ? -0.02 : s.vy * dt);
  let hits = world.overlaps(s.x, ny, s.z, HALF, h);
  if (hits.length) {
    if (s.vy <= 0 || s.gr) {
      let top = -Infinity;
      for (const q of hits) if (q.y1 <= s.y + 0.05) top = Math.max(top, q.y1);
      if (top > -Infinity) {
        if (!wasGround) out.push({ k: 'land', v: -s.vy });
        s.y = top; s.gr = 1; s.vy = 0;
      }
    } else {
      let bot = Infinity;
      for (const q of hits) bot = Math.min(bot, q.y0);
      s.y = Math.max(s.y, bot - h); s.vy = 0;
    }
  } else if (s.gr && !jumped) {
    // Basamaktan inerken zemine yapış
    hits = world.overlaps(s.x, s.y - STEP_H, s.z, HALF, h);
    if (hits.length) {
      let top = -Infinity;
      for (const q of hits) top = Math.max(top, q.y1);
      s.y = Math.min(s.y, top);
    } else { s.gr = 0; s.vy = 0; s.y = ny; }
  } else s.y = ny;

  const spd = Math.hypot(s.vx, s.vz);
  if (s.gr) {
    s.st += spd * dt;
    if (s.st > 2.3) { s.st = 0; if (spd > 3.6) out.push({ k: 'step' }); }
  }

  // --- Silah ---
  s.nf = Math.max(-dt, s.nf - dt); // kalan süre taşınır ki atış hızı komut süresine yuvarlanmasın
  if (s.rt > 0) s.rt -= dt; else s.ri = Math.max(0, s.ri - dt * 16);
  if (c.w >= 0 && c.w <= 6 && selectSlot(s, c.w)) out.push({ k: 'switch' });

  const w = curWeapon(s);
  if (s.rl > 0) {
    s.rl -= dt;
    if (s.rl <= 0) {
      s.rl = 0;
      const am = s.am[w.slot];
      const need = w.mag - am[0], take = s.inf ? need : Math.min(need, am[1]);
      am[0] += take; if (!s.inf) am[1] -= take;
    }
  }
  const am = w.mag ? s.am[w.slot] : null;
  const canReload = am && !s.rl && am[0] < w.mag && (s.inf || am[1] > 0);
  const reload = () => { s.rl = w.reload; s.sc = 0; out.push({ k: 'reload', w: w.id }); };
  if (canReload && pressed & B.RELOAD) reload();
  if (w.zoom && pressed & B.ALT && !s.rl && s.nf < 0.5) { s.sc = (s.sc + 1) % (w.zoom.length + 1); out.push({ k: 'zoom' }); }

  const eye = [s.x, s.y + eyeOf(s), s.z];
  if (w.melee) {
    if (s.nf <= 0 && b & (B.FIRE | B.ALT)) {
      const heavy = !(b & B.FIRE);
      s.nf = heavy ? 1 : 0.45;
      out.push({ k: 'knife', heavy, o: eye, d: dirFrom(c.y, c.p) });
    }
  } else if (w.nade) {
    if (s.nf <= 0 && pressed & (B.FIRE | B.ALT)) {
      const pow = pressed & B.FIRE ? 1 : 0.45;
      out.push({ k: 'throw', w: w.id, o: eye, d: dirFrom(c.y, c.p), pow });
      s.inv[w.slot] = null;
      selectSlot(s, bestSlot(s));
    }
  } else if (am && s.nf <= 1e-6 && !s.rl && (w.auto ? b : pressed) & B.FIRE) {
    if (am[0] > 0) {
      am[0]--;
      s.nf = Math.min(0, s.nf) + 60 / w.rpm;
      const [up, side] = recoilOf(w, s.ri);
      const sp = spreadOf(s, w);
      const dirs = [];
      for (let i = 0; i < w.pellets; i++) {
        const a = hash(c.s, i * 2) * Math.PI * 2, q = Math.sqrt(hash(c.s, i * 2 + 1)) * sp;
        dirs.push(dirFrom(c.y + side + Math.cos(a) * q, c.p + up + Math.sin(a) * q));
      }
      s.ri += 1; s.rt = 60 / w.rpm + 0.04;
      out.push({ k: 'shot', w: w.id, o: eye, d: dirs });
      if (w.zoom) s.sc = 0;
    } else if (canReload) reload();
    else if (pressed & B.FIRE) out.push({ k: 'empty' });
  } else if (am && am[0] === 0 && canReload && s.nf <= 0) reload();

  s.pb = b;
}
