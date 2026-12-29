// Tek bir oda: oyuncular, fizik, hasar, bombalar ve snapshot yayını. Bütün kararlar burada verilir.
import {
  B, TEAM, MODES, TICK_RATE, CMD_DT, MAX_REWIND, SMOKE_R, SMOKE_TIME, NADE_GRAVITY, NADE_SPEED, heightOf, eyeOf,
} from '../shared/constants.js';
import { WEAPONS, WEAPON_IDS, EQUIPMENT } from '../shared/weapons.js';
import { MAP } from '../shared/map.js';
import { World, rayPlayer } from '../shared/world.js';
import { newSim, step, giveWeapon, selectSlot, bestSlot, curWeapon } from '../shared/sim.js';
import { Nav } from './nav.js';
import { Bot } from './bot.js';
import { createMode } from './modes.js';

// Harita değişmediği için dünya ve navigasyon bütün odalarda ortak
export const world = new World(MAP);
export const nav = new Nav(world);

const DT = 1 / TICK_RATE;
const MAX_CREDIT = 30;
const BOT_NAMES = ['Baybars', 'Tomris', 'Alparslan', 'Umay', 'Kürşad', 'Selcen', 'Bozkurt', 'Asena', 'Tuğrul', 'Aybike', 'Demir', 'Pars', 'Yaman', 'Ilgaz', 'Toprak', 'Kaan', 'Doruk', 'Ece'];
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

export class Game {
  constructor(id, opts) {
    this.id = id; this.opts = opts;
    this.world = world; this.nav = nav; this.map = MAP;
    this.time = 1; this.tickNo = 0; this.nextId = 1;
    this.players = new Map();
    this.nades = []; this.smokes = []; this.drops = []; this.events = [];
    this.def = MODES[opts.mode];
    this.mode = createMode(this);
    this.lastState = ''; this.lastBoard = '';
    this.balanceBots();
  }

  // --- Oyuncu yönetimi ---
  team(t) { return [...this.players.values()].filter((p) => p.team === t); }
  humans() { return [...this.players.values()].filter((p) => p.ws); }
  friendly(a, b) { return a === b || (this.def.teams && a.team === b.team); }

  makePlayer(name, team, ws) {
    const p = {
      id: this.nextId++, name, team, ws, bot: null, sim: newSim(), alive: false, hp: 0, armor: 0, helmet: false, kit: false,
      money: 800, k: 0, a: 0, d: 0, score: 0, level: 0, levelKills: 0, yaw: 0, pitch: 0, btn: 0, ack: 0, queue: [], credit: 0,
      hist: [], dmgBy: new Map(), hitsBy: new Map(), dmg: 0, hs: 0, rk: 0, respawnAt: this.time + 0.5, protectUntil: 0, blindUntil: 0, pe: [], ping: 0, wish: null, action: null,
    };
    this.players.set(p.id, p);
    return p;
  }
  addHuman(ws, name) {
    const p = this.makePlayer(name, TEAM.SPEC, ws);
    return p;
  }
  addBot(team) {
    const used = new Set([...this.players.values()].map((p) => p.name));
    const free = BOT_NAMES.filter((n) => !used.has('BOT ' + n));
    const name = 'BOT ' + (free[Math.floor(Math.random() * free.length)] || this.nextId);
    const p = this.makePlayer(name, team, null);
    p.bot = new Bot(p, this);
    return p;
  }
  remove(p) {
    if (!this.players.has(p.id)) return;
    this.mode.onLeave(p);
    this.players.delete(p.id);
  }
  setTeam(p, want) {
    if (this.def.teams) {
      const size = this.def.maxPlayers / 2;
      const cnt = (t) => this.team(t).filter((q) => q.ws && q !== p).length;
      if (want !== TEAM.T && want !== TEAM.CT) want = cnt(TEAM.T) <= cnt(TEAM.CT) ? TEAM.T : TEAM.CT;
      if (cnt(want) >= size) want = 3 - want;
      if (cnt(want) >= size) return false;
    } else want = TEAM.NONE;
    if (p.team === want) return true;
    if (p.alive) { this.mode.onLeave(p); p.alive = false; }
    p.team = want;
    p.sim = newSim();
    // Yerine geçilecek bot varsa onun canı, silahı ve konumu devralınır
    const bots = this.team(want).filter((q) => q.bot);
    const full = this.team(want).length > this.quota(want);
    const bot = full && (bots.find((q) => q.alive) || bots[0]);
    if (bot) {
      if (this.opts.mode === 'bomb' && bot.alive) {
        Object.assign(p, { sim: bot.sim, hp: bot.hp, armor: bot.armor, helmet: bot.helmet, kit: bot.kit, alive: true, yaw: bot.yaw, money: bot.money });
        p.sim.lock = this.mode.phase === 'freeze' ? 1 : 0;
        if (this.mode.bomb.by === bot.id) this.mode.bomb.by = p.id;
        this.players.delete(bot.id);
        this.priv(p, { k: 'spawn', y: p.yaw });
      } else this.remove(bot);
    }
    p.respawnAt = this.time + 0.3;
    this.balanceBots();
    return true;
  }
  quota(team) {
    const { fill } = this.opts;
    if (!this.def.teams) return fill;
    return team === TEAM.T ? Math.ceil(fill / 2) : Math.floor(fill / 2);
  }
  /** Boş yerleri botla doldurur, fazlasını çıkarır. */
  balanceBots() {
    for (const t of this.def.teams ? [TEAM.T, TEAM.CT] : [TEAM.NONE]) {
      const list = this.team(t);
      let extra = list.length - this.quota(t);
      for (const p of list) if (extra > 0 && p.bot) { this.remove(p); extra--; }
      for (; extra < 0; extra++) this.addBot(t);
    }
  }
  restart() {
    this.clearField();
    for (const p of this.players.values()) {
      Object.assign(p, { k: 0, a: 0, d: 0, score: 0, level: 0, levelKills: 0, dmg: 0, hs: 0, rk: 0, money: 800, alive: false, respawnAt: this.time + 0.2, action: null, kit: false, armor: 0 });
      p.sim.lock = 0; p.sim.inv = [null, null, 'knife', null, null, null, null];
    }
    this.mode = createMode(this);
    this.emit({ k: 'restart' });
  }
  clearField() { this.nades = []; this.smokes = []; this.drops = []; this.emit({ k: 'clear' }); }

  spawn(p, keep) {
    let x, z, yaw;
    if (keep || this.opts.mode === 'bomb') {
      const list = this.map.spawns[p.team], i = this.team(p.team).indexOf(p);
      [x, z, yaw] = list[i % list.length];
    } else {
      // Düşmanlardan uzak ve görüş dışında bir nokta
      let best = -Infinity;
      for (const [sx, sz] of this.map.ffaSpawns) {
        let score = Math.random() * 12, near = 60;
        for (const e of this.players.values()) {
          if (!e.alive || e === p) continue;
          const d = Math.hypot(e.sim.x - sx, e.sim.z - sz);
          if (this.friendly(p, e)) { score -= d * 0.08; continue; }
          near = Math.min(near, d);
          if (d < 45 && this.world.los(e.sim.x, e.sim.y + 1.6, e.sim.z, sx, this.floor(sx, sz) + 1.4, sz)) score -= 40;
        }
        score += Math.min(near, 25);
        if (score > best) { best = score; x = sx; z = sz; }
      }
      yaw = Math.atan2(-(48 - x), -(40 - z));
    }
    const old = p.sim;
    p.sim = newSim();
    if (keep) {
      p.sim.inv = old.inv; p.sim.am = old.am;
      for (const i of [0, 1]) if (p.sim.inv[i]) { const w = WEAPONS[p.sim.inv[i]]; p.sim.am[i] = [w.mag, w.res]; }
    }
    p.sim.pb = old.pb;
    p.sim.x = x; p.sim.z = z; p.sim.y = this.floor(x, z);
    p.alive = true; p.hp = 100; p.dmgBy.clear(); p.hitsBy.clear(); p.hist = []; p.blindUntil = 0; p.action = null; p.yaw = yaw; p.protectUntil = 0;
    this.mode.onSpawn(p);
    if (this.mode.phase === 'over') p.sim.lock = 1;
    p.bot?.reset();
    this.priv(p, { k: 'spawn', y: yaw });
  }
  floor(x, z) { return this.nav.nodeAt(x, z, 0.6)?.y ?? 0; }

  // --- Ekonomi ---
  addMoney(p, n) { p.money = Math.max(0, Math.min(16000, p.money + n)); }
  buy(p, id) {
    if (!this.mode.canBuy(p)) return false;
    const w = Object.hasOwn(WEAPONS, id) ? WEAPONS[id] : null;
    const e = Object.hasOwn(EQUIPMENT, id) ? EQUIPMENT[id] : null;
    if (!w?.cat && !e) return false;
    const s = p.sim;
    if (this.mode.freeBuy) {
      if (!w || w.nade) return false;
      p.wish = { ...p.wish, [w.slot]: id };
      giveWeapon(s, id); selectSlot(s, w.slot);
      return true;
    }
    const it = w || e;
    if (it.side && it.side !== p.team) return false;
    let price = it.price;
    if (id === 'kevlar' && p.armor >= 100) return false;
    if (id === 'helmet') { if (p.helmet && p.armor >= 100) return false; if (p.armor >= 100) price = 350; }
    if (id === 'kit' && p.kit) return false;
    if (w && s.inv[w.slot] === id) return false;
    if (p.money < price) return false;
    p.money -= price;
    if (w) {
      if (!w.nade && w.slot === 0 && s.inv[0]) this.drop(p, 0);
      giveWeapon(s, id);
      if (!w.nade) selectSlot(s, w.slot);
    } else if (id === 'kit') p.kit = true;
    else { p.armor = 100; if (id === 'helmet') p.helmet = true; }
    return true;
  }

  // --- Yerdeki eşyalar ---
  addDrop(w, p, thrown, am) {
    let { x, y, z } = p.sim;
    if (thrown) {
      const dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw);
      const hit = this.world.raycast(x, y + 1, z, dx, 0, dz, 2.4);
      const t = Math.max(0, (hit ? hit.t : 2.4) - 0.4); x += dx * t; z += dz * t;
    }
    const down = this.world.raycast(x, y + 1, z, 0, -1, 0, 20);
    if (down) y = y + 1 - down.t;
    const d = { id: this.nextId++, w, x: r2(x), y: r2(y), z: r2(z), am, lockId: p.id, lockT: this.time + 1.2 };
    this.drops.push(d);
    if (this.drops.length > 24) { const i = this.drops.findIndex((q) => q.w !== 'bomb'); this.drops.splice(i, 1); }
    return d;
  }
  drop(p, slot, thrown) {
    const s = p.sim, id = s.inv[slot];
    if (!id) return;
    s.inv[slot] = null;
    this.addDrop(id, p, thrown, [...s.am[slot]]);
    if (s.cs === slot) selectSlot(s, bestSlot(s));
  }
  updateDrops() {
    for (const d of [...this.drops]) for (const p of this.players.values()) {
      if (!p.alive || (d.lockId === p.id && this.time < d.lockT)) continue;
      const s = p.sim;
      if (Math.abs(s.x - d.x) > 1.1 || Math.abs(s.z - d.z) > 1.1 || Math.abs(s.y - d.y) > 1.3) continue;
      if (d.w === 'bomb') {
        if (p.team !== TEAM.T) continue;
        this.mode.pickupBomb(p);
      } else {
        const slot = WEAPONS[d.w].slot;
        const swap = p.btn & B.USE && !(p.prevUse) && !p.action;
        if (s.inv[slot] && !swap) continue;
        if (s.inv[slot]) this.drop(p, slot);
        s.inv[slot] = d.w; s.am[slot] = d.am;
        if (slot < s.cs || swap) selectSlot(s, slot);
      }
      this.drops.splice(this.drops.indexOf(d), 1);
      break;
    }
  }

  // --- Hasar ---
  emit(e) { this.events.push(e); }
  priv(p, e) { if (p.ws) p.pe.push(e); }
  noise(p, range) {
    const { x, y, z } = p.sim;
    for (const q of this.players.values()) q.bot?.hear(x, y, z, range, p);
  }
  damage(att, vic, amount, weapon, part, ap = 1) {
    if (!vic.alive || this.mode.phase === 'over') return;
    if (att && att !== vic && this.friendly(att, vic)) return;
    if (this.time < vic.protectUntil) return;
    if (vic.armor > 0 && part !== 'legs' && (part !== 'head' || vic.helmet)) {
      const through = amount * ap;
      vic.armor = Math.max(0, vic.armor - (amount - through) * 0.5);
      amount = through;
    }
    amount = Math.min(vic.hp, Math.max(1, Math.round(amount)));
    vic.hp -= amount;
    if (att && att !== vic) {
      vic.dmgBy.set(att.id, (vic.dmgBy.get(att.id) || 0) + amount);
      vic.hitsBy.set(att.id, (vic.hitsBy.get(att.id) || 0) + 1); att.dmg += amount;
      this.priv(att, { k: 'hm', v: vic.id, h: part === 'head' ? 1 : 0, d: amount, x: vic.hp <= 0 ? 1 : 0, w: weapon });
    }
    const src = att || vic;
    this.priv(vic, { k: 'hurt', x: r2(src.sim.x), z: r2(src.sim.z), d: amount });
    vic.bot?.hurt(att !== vic ? att : null);
    if (vic.hp <= 0) this.kill(att, vic, weapon, part === 'head');
  }
  kill(att, vic, weapon, hs) {
    vic.alive = false; vic.hp = 0; vic.d++; vic.action = null;
    vic.respawnAt = this.time + this.mode.respawnDelay();
    let assist = 0;
    for (const [id, d] of vic.dmgBy) if (d >= 40 && id !== att?.id) { const q = this.players.get(id); if (q) { q.a++; assist = id; if (this.def.teams) q.score++; } }
    if (att && att !== vic) { att.k++; att.rk++; if (hs) att.hs++; }
    this.emit({ k: 'kill', a: att?.id || 0, v: vic.id, w: weapon, hs: hs ? 1 : 0, as: assist, x: r2(vic.sim.x), y: r2(vic.sim.y), z: r2(vic.sim.z), yw: r2(vic.yaw) });
    this.priv(vic, { k: 'dead', by: att?.id || 0, w: weapon, hs: hs ? 1 : 0, hp: att && att !== vic ? att.hp : 0, rp: this.report(vic) });
    this.mode.onKill(att, vic, weapon);
  }
  /** Oyuncunun bu yaşamındaki hasar dökümü: [rakip, verilen, isabet, alınan, isabet] */
  report(p) {
    const out = [];
    for (const e of this.players.values()) {
      const gave = e.dmgBy.get(p.id) || 0, took = p.dmgBy.get(e.id) || 0;
      if (e !== p && (gave || took)) out.push([e.id, gave, e.hitsBy.get(p.id) || 0, took, p.hitsBy.get(e.id) || 0]);
    }
    return out.sort((a, b) => b[1] + b[3] - a[1] - a[3]).slice(0, 6);
  }
  blast(pos, att, weapon, dmg, radius) {
    for (const p of [...this.players.values()]) {
      if (!p.alive) continue;
      const s = p.sim, cy = s.y + 0.9, d = Math.hypot(s.x - pos.x, cy - pos.y, s.z - pos.z);
      if (d > radius) continue;
      if (weapon !== 'bomb' && !this.world.los(pos.x, pos.y + 0.15, pos.z, s.x, cy, s.z)
        && !this.world.los(pos.x, pos.y + 0.15, pos.z, s.x, s.y + 1.6, s.z)) continue;
      const k = 1 - d / radius;
      if (weapon === 'bomb') {
        // C4 dost düşman ayırmaz
        p.hp -= Math.round(dmg * k * (p.armor > 0 ? 0.6 : 1));
        if (p.hp <= 0) this.kill(null, p, 'bomb', false);
      } else this.damage(att, p, dmg * k ** 1.3, weapon, 'body', 0.6);
    }
  }

  /** Oyuncunun t anındaki konumu (gecikme telafisi). */
  rewind(p, t) {
    const h = p.hist, s = p.sim;
    if (!h.length || t >= h[h.length - 1].t) return { x: s.x, y: s.y, z: s.z, h: heightOf(s) };
    for (let i = h.length - 1; i > 0; i--) {
      const a = h[i - 1], b = h[i];
      if (a.t <= t) {
        const k = (t - a.t) / (b.t - a.t || 1);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, h: a.h + (b.h - a.h) * k };
      }
    }
    return h[0];
  }
  trace(p, o, d, max, when) {
    const wall = this.world.raycast(...o, ...d, max);
    let t = wall ? wall.t : max, vic = null, part = null;
    for (const e of this.players.values()) {
      if (e === p || !e.alive) continue;
      const q = this.rewind(e, when);
      const hit = rayPlayer(...o, ...d, q.x, q.y, q.z, q.h, t);
      if (hit) { t = hit.t; vic = e; part = hit.part; }
    }
    return { t, vic, part, wall: !vic && !!wall };
  }

  handle(p, out, cmd) {
    const s = p.sim;
    const when = Math.max(this.time - MAX_REWIND, Math.min(this.time, cmd.r));
    for (const e of out) {
      if (e.k === 'shot') {
        const w = WEAPONS[e.w];
        p.protectUntil = 0;
        const ends = [], dmg = new Map();
        for (const d of e.d) {
          const h = this.trace(p, e.o, d, 150, when);
          ends.push([r2(e.o[0] + d[0] * h.t), r2(e.o[1] + d[1] * h.t), r2(e.o[2] + d[2] * h.t), h.vic ? 2 : h.wall ? 1 : 0]);
          if (h.vic) {
            const base = w.dmg * w.rm ** (h.t / 12.7) * (h.part === 'head' ? w.hs : h.part === 'legs' ? 0.75 : 1);
            const c = dmg.get(h.vic) || { d: 0, part: h.part };
            c.d += base; if (h.part === 'head') c.part = 'head';
            dmg.set(h.vic, c);
          }
        }
        this.emit({ k: 'shot', id: p.id, w: e.w, e: ends });
        this.noise(p, w.quiet ? 22 : 45);
        for (const [v, c] of dmg) this.damage(p, v, c.d, e.w, c.part, w.ap);
      } else if (e.k === 'knife') {
        p.protectUntil = 0;
        const h = this.trace(p, e.o, e.d, 1.9, when);
        this.emit({ k: 'knife', id: p.id, h: h.vic ? 2 : h.wall ? 1 : 0 });
        if (h.vic) {
          const v = h.vic, back = Math.cos(v.yaw - p.yaw) > 0.5;
          this.damage(p, v, e.heavy ? (back ? 180 : 65) : (back ? 90 : 40), 'knife', 'body', 0.85);
        }
      } else if (e.k === 'throw') {
        const v = NADE_SPEED * e.pow;
        const wall = this.world.raycast(...e.o, ...e.d, 0.6);
        const off = wall ? Math.max(0, wall.t - 0.15) : 0.5;
        this.nades.push({
          id: this.nextId++, w: e.w, by: p, x: e.o[0] + e.d[0] * off, y: e.o[1] + e.d[1] * off, z: e.o[2] + e.d[2] * off,
          vx: e.d[0] * v + s.vx * 0.5, vy: e.d[1] * v + 1.5, vz: e.d[2] * v + s.vz * 0.5,
          at: this.time + (e.w === 'smoke' ? 2.2 : 1.7),
        });
        this.emit({ k: 'throw', id: p.id });
      } else if (e.k === 'step') { this.emit({ k: 'step', id: p.id }); this.noise(p, 15); }
      else if (e.k === 'land' && e.v > 4) { this.emit({ k: 'land', id: p.id }); this.noise(p, 15); }
      else if (e.k === 'reload') this.emit({ k: 'reload', id: p.id });
    }
  }

  updateNades(dt) {
    for (const n of this.nades) {
      n.vy -= NADE_GRAVITY * dt;
      let left = dt;
      for (let i = 0; i < 3 && left > 1e-4; i++) {
        const sp = Math.hypot(n.vx, n.vy, n.vz);
        if (sp < 1e-3) break;
        const hit = this.world.raycast(n.x, n.y, n.z, n.vx / sp, n.vy / sp, n.vz / sp, sp * left + 0.08);
        if (!hit) { n.x += n.vx * left; n.y += n.vy * left; n.z += n.vz * left; break; }
        const t = Math.max(0, hit.t - 0.08) / sp;
        n.x += n.vx * t; n.y += n.vy * t; n.z += n.vz * t; left -= t;
        const dot = n.vx * hit.n[0] + n.vy * hit.n[1] + n.vz * hit.n[2];
        n.vx = (n.vx - 1.45 * dot * hit.n[0]) * 0.72;
        n.vy = (n.vy - 1.45 * dot * hit.n[1]) * 0.72;
        n.vz = (n.vz - 1.45 * dot * hit.n[2]) * 0.72;
        if (sp > 2.5) this.emit({ k: 'bounce', x: r2(n.x), y: r2(n.y), z: r2(n.z) });
        if (hit.n[1] > 0.5 && Math.hypot(n.vx, n.vy, n.vz) < 0.9) { n.vx = n.vy = n.vz = 0; break; }
      }
    }
    const done = this.nades.filter((n) => this.time >= n.at || n.y < -5);
    if (!done.length) return;
    this.nades = this.nades.filter((n) => !done.includes(n));
    for (const n of done) {
      const pos = { x: r2(n.x), y: r2(n.y), z: r2(n.z) };
      if (n.w === 'he') { this.emit({ k: 'boom', ...pos }); this.blast(pos, n.by, 'he', 105, 8); }
      else if (n.w === 'smoke') { const s = { ...pos, until: this.time + SMOKE_TIME }; this.smokes.push(s); this.emit({ k: 'smoke', ...s }); }
      else { this.emit({ k: 'flash', ...pos }); this.flash(pos); }
    }
  }
  flash(pos) {
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const s = p.sim, ey = s.y + eyeOf(s), dx = pos.x - s.x, dy = pos.y + 0.1 - ey, dz = pos.z - s.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > 35 || !this.world.los(s.x, ey, s.z, pos.x, pos.y + 0.1, pos.z) || this.smokeBlocks(s.x, ey, s.z, pos.x, pos.y, pos.z)) continue;
      const c = Math.cos(p.pitch), dot = (-Math.sin(p.yaw) * c * dx + Math.sin(p.pitch) * dy - Math.cos(p.yaw) * c * dz) / (d || 1);
      const facing = dot > 0.5 ? 1 : dot > 0 ? 0.6 : 0.2;
      const dur = 3.8 * facing * (1 - d / 45);
      if (dur < 0.3) continue;
      p.blindUntil = Math.max(p.blindUntil, this.time + dur * 0.75);
      this.priv(p, { k: 'blind', d: r2(dur) });
    }
  }
  smokeBlocks(ax, ay, az, bx, by, bz) {
    if (!this.smokes.length) return false;
    const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz || 1;
    for (const s of this.smokes) {
      const cy = s.y + 1.2;
      const t = Math.max(0, Math.min(1, ((s.x - ax) * dx + (cy - ay) * dy + (s.z - az) * dz) / l2));
      if (Math.hypot(ax + dx * t - s.x, ay + dy * t - cy, az + dz * t - s.z) < SMOKE_R * 0.8) return true;
    }
    return false;
  }

  // --- İstemci girdisi ---
  pushCmds(p, list) {
    if (!Array.isArray(list) || list.length > 40) return;
    for (const c of list) {
      if (!Array.isArray(c) || c.length < 6 || !c.every(Number.isFinite)) return;
      if (c[0] <= (p.queue.at(-1)?.s ?? p.ack)) continue;
      p.queue.push({ s: c[0] | 0, b: c[1] | 0, y: c[2] % (Math.PI * 2), p: Math.max(-1.55, Math.min(1.55, c[3])), w: c[4] | 0, r: c[5] });
    }
    if (p.queue.length > 90) p.queue.splice(0, p.queue.length - 90);
  }

  run(p, cmd) {
    p.yaw = cmd.y; p.pitch = cmd.p;
    p.prevUse = p.btn & B.USE;
    const pressed = cmd.b & ~p.btn;
    p.btn = cmd.b;
    if (!p.alive) return;
    if (pressed & B.DROP && this.opts.mode === 'bomb' && !p.action) {
      if (p.sim.cs === 6) this.mode.dropBomb(p, true); else if (p.sim.cs < 2) this.drop(p, p.sim.cs, true);
    }
    const out = [];
    step(p.sim, cmd, this.world, out);
    if (out.length) this.handle(p, out, cmd);
  }

  // --- Ana döngü ---
  tick() {
    this.time += DT; this.tickNo++;
    for (const p of [...this.players.values()]) {
      if (p.bot) { if (p.alive) for (const c of p.bot.think(DT)) this.run(p, c); continue; }
      // Kredi, hızlandırılmış istemcilerin fazla komut işletmesini engeller
      p.credit = Math.min(MAX_CREDIT, p.credit + DT / CMD_DT * 1.03);
      while (p.queue.length && p.credit >= 1) { const c = p.queue.shift(); p.credit--; p.ack = c.s; this.run(p, c); }
    }
    this.updateNades(DT);
    this.smokes = this.smokes.filter((s) => s.until > this.time);
    this.updateDrops();
    this.mode.update(DT);
    for (const p of this.players.values()) {
      if (!p.alive) {
        if (p.team !== TEAM.SPEC && this.mode.phase !== 'over' && this.time >= p.respawnAt && Number.isFinite(this.mode.respawnDelay())) this.spawn(p);
        continue;
      }
      p.hist.push({ t: this.time, x: p.sim.x, y: p.sim.y, z: p.sim.z, h: heightOf(p.sim) });
      if (p.hist.length > TICK_RATE) p.hist.shift();
    }
    this.broadcast();
  }

  board() {
    return [...this.players.values()].map((p) => [p.id, p.name, p.team, p.ws ? 0 : 1, p.k, p.a, p.d, p.score, p.ping, p.alive ? 1 : 0, p.level, p.dmg, p.hs]);
  }
  welcome(p) {
    return { t: 'welcome', id: p.id, room: this.id, opts: this.opts, map: this.map.id, time: this.time, board: this.board(), st: this.mode.state(), smokes: this.smokes };
  }
  broadcast() {
    const humans = this.humans();
    if (humans.length) {
      const ps = [];
      for (const p of this.players.values()) {
        if (!p.alive) continue;
        const s = p.sim;
        const fl = (s.gr ? 1 : 0) | (s.sc ? 2 : 0) | (s.rl ? 4 : 0) | (this.time < p.protectUntil ? 8 : 0) | (p.action ? 16 : 0) | (s.inv[6] ? 32 : 0);
        ps.push([p.id, r3(s.x), r3(s.y), r3(s.z), r3(p.yaw), r3(p.pitch), r2(s.cr), fl, WEAPON_IDS.indexOf(curWeapon(s).id)]);
      }
      const msg = { t: 's', tm: r3(this.time), p: ps };
      if (this.nades.length) msg.n = this.nades.map((n) => [n.id, n.w, r2(n.x), r2(n.y), r2(n.z)]);
      if (this.drops.length) msg.d = this.drops.map((d) => [d.id, d.w, d.x, d.y, d.z]);
      if (this.events.length) msg.e = this.events;
      const st = JSON.stringify(this.mode.state());
      if (st !== this.lastState) { this.lastState = st; msg.st = this.mode.state(); }
      if (this.tickNo % 6 === 0 || this.events.some((e) => e.k === 'kill')) {
        const bd = this.board(), js = JSON.stringify(bd);
        if (js !== this.lastBoard) { this.lastBoard = js; msg.bd = bd; }
      }
      const head = JSON.stringify(msg).slice(0, -1);
      for (const p of humans) {
        const me = {
          a: p.ack, al: p.alive ? 1 : 0, hp: p.hp, ar: Math.ceil(p.armor), he: p.helmet ? 1 : 0, kt: p.kit ? 1 : 0, mo: p.money,
          bu: this.mode.canBuy(p) ? 1 : 0, rs: p.alive || !Number.isFinite(p.respawnAt) ? 0 : r2(p.respawnAt), lv: p.level, lk: p.levelKills,
        };
        if (p.alive) me.s = p.sim;
        if (p.action) me.ac = [p.action.kind, r2(p.action.start), p.action.dur];
        if (p.pe.length) me.e = p.pe;
        // Yavaş bağlantıda tampon şişmesin; olay taşıyan paketler yine de gider
        if (p.ws.bufferedAmount < 256 * 1024) p.ws.send(`${head},"me":${JSON.stringify(me)}}`);
        p.pe = [];
      }
    }
    this.events = [];
  }
}
