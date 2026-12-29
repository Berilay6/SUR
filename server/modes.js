// Oyun modları. Game sınıfı ortak işleri yapar; modlar kural, skor ve raunt akışını belirler.
import { B, TEAM } from '../shared/constants.js';
import { siteAt } from '../shared/map.js';
import { WEAPONS, GUNGAME_LADDER } from '../shared/weapons.js';
import { giveWeapon, bestSlot, selectSlot } from '../shared/sim.js';
import { botBuy } from './bot.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const T = TEAM.T, CT = TEAM.CT;
const END_TIME = 12;

class Base {
  constructor(game) { this.g = game; this.phase = 'live'; this.end = 0; this.scores = [0, 0, 0]; this.winner = null; }
  canBuy() { return false; }
  update() {}
  onKill() {}
  onSpawn() {}
  onLeave() {}
  onHumanJoin() {}
  respawnDelay() { return 2; }
  finish(winner, text) {
    this.phase = 'over'; this.end = this.g.time + END_TIME; this.winner = winner; this.text = text;
    for (const p of this.g.players.values()) p.sim.lock = 1;
    this.g.emit({ k: 'over', w: winner, text });
  }
  state() { return { ph: this.phase, end: this.end, sc: this.scores, text: this.text }; }
}

/** Herkes tek ya da takımlı, yeniden doğmalı ve süreli. */
export class Deathmatch extends Base {
  constructor(g, teams) {
    super(g); this.teams = teams;
    this.end = g.time + g.opts.limit * 60;
  }
  canBuy(p) { return this.phase === 'live' && p.alive; }
  freeBuy = true;
  loadout(p) {
    const s = p.sim, side = this.teams ? p.team : 0;
    s.inf = 1; p.armor = 100; p.helmet = true;
    if (p.bot) p.wish = { 0: pick(['ak47', 'm4a1', 'ak47', 'm4a1', 'galil', 'famas', 'mp5', 'p90', 'awp', 'nova']), 1: pick(['glock', 'usp', 'deagle']) };
    giveWeapon(s, p.wish?.[0] || (side === CT ? 'm4a1' : 'ak47'));
    giveWeapon(s, p.wish?.[1] || 'deagle');
    s.inv[3] = 'he'; s.cs = 0;
  }
  onSpawn(p) { this.loadout(p); p.protectUntil = this.g.time + 2; }
  onKill(att, vic) {
    if (att && att !== vic) {
      att.score++;
      if (this.teams) this.scores[att.team]++;
      const s = att.sim;
      for (const i of [0, 1]) if (s.inv[i]) s.am[i][0] = Math.max(s.am[i][0], WEAPONS[s.inv[i]].mag);
      att.hp = Math.min(100, att.hp + 25);
      s.inv[3] = 'he';
    }
  }
  update() {
    const g = this.g;
    if (g.time < this.end) return;
    if (this.phase === 'over') return g.restart();
    if (this.teams) {
      const [, a, b] = this.scores;
      this.finish(a === b ? 0 : a > b ? T : CT, a === b ? 'Berabere!' : null);
    } else {
      const top = [...g.players.values()].filter((p) => p.team !== TEAM.SPEC).sort((a, b) => b.score - a.score || a.d - b.d)[0];
      this.finish(top?.id ?? 0, top ? `${top.name} kazandı!` : 'Süre doldu');
    }
  }
}

export class GunGame extends Base {
  constructor(g) { super(g); this.end = 0; }
  gun(p) { return GUNGAME_LADDER[Math.min(p.level, GUNGAME_LADDER.length - 1)]; }
  onSpawn(p) {
    const s = p.sim, id = this.gun(p);
    s.inf = 1; p.armor = 100; p.helmet = true; p.protectUntil = this.g.time + 1.5;
    s.inv = [null, null, 'knife', null, null, null, null];
    if (id !== 'knife') giveWeapon(s, id);
    s.cs = bestSlot(s);
  }
  onKill(att, vic, weapon) {
    if (!att || att === vic || this.phase !== 'live') return;
    const cur = this.gun(att);
    if (weapon === 'knife' && cur !== 'knife' && vic.level > 0) { vic.level--; vic.levelKills = 0; }
    if (weapon !== cur && weapon !== 'knife') return;
    const need = cur === 'knife' ? 1 : this.g.opts.limit;
    if (++att.levelKills < need) return;
    att.levelKills = 0; att.level++; att.score = att.level;
    if (att.level >= GUNGAME_LADDER.length) return this.finish(att.id, `${att.name} kazandı!`);
    if (att.alive) {
      const s = att.sim, id = this.gun(att);
      s.inv = [null, null, 'knife', null, null, null, null];
      if (id !== 'knife') giveWeapon(s, id);
      s.cs = 6; s.inv[6] = 'bomb'; selectSlot(s, bestSlot(s)); s.inv[6] = null; s.ls = 2;
      this.g.priv(att, { k: 'level', n: att.level });
    }
  }
  update() { if (this.phase === 'over' && this.g.time >= this.end) this.g.restart(); }
  state() { return { ...super.state(), len: GUNGAME_LADDER.length }; }
}

const FREEZE = 8, BUY = 20, ROUND = 105, FUSE = 40, PLANT = 3, DEFUSE = 7, DEFUSE_KIT = 3.5, AFTER = 5;

export class BombMode extends Base {
  constructor(g) {
    super(g);
    this.round = 0; this.loss = [0, 0, 0]; this.swapped = false;
    this.bomb = { st: 'none' };
    this.fresh = true;
    this.phase = 'warmup'; this.end = g.time + 3;
  }
  respawnDelay() { return this.phase === 'warmup' ? 1 : Infinity; }
  canBuy(p) { return p.alive && (this.phase === 'freeze' || (this.phase === 'live' && this.g.time < this.buyEnd)); }
  onSpawn(p) {
    const s = p.sim;
    s.inf = 0;
    if (!s.inv[1]) giveWeapon(s, p.team === T ? 'glock' : 'usp');
    s.cs = bestSlot(s);
    if (this.phase === 'freeze') s.lock = 1;
  }
  startRound() {
    const g = this.g, half = g.opts.limit - 1;
    if (this.round === half && !this.swapped) this.swapSides();
    this.round++;
    g.clearField();
    this.phase = 'freeze'; this.end = g.time + FREEZE; this.buyEnd = g.time + FREEZE + BUY;
    this.bomb = { st: 'none' }; this.text = null; this.alert = null;
    for (const p of g.players.values()) {
      if (p.team !== T && p.team !== CT) continue;
      if (this.fresh) { p.money = 800; this.strip(p); }
      else if (!p.alive) this.strip(p);
      p.rk = 0;
      p.kit = p.alive && p.kit;
      p.sim.inv[6] = null;
      g.spawn(p, true);
    }
    this.fresh = false;
    const ts = g.team(T);
    if (ts.length) { const c = pick(ts); c.sim.inv[6] = 'bomb'; this.bomb = { st: 'carried', by: c.id }; g.priv(c, { k: 'msg', m: 'Bomba sende!' }); }
    for (const p of g.players.values()) if (p.bot && p.alive) botBuy(p, (id) => g.buy(p, id));
    this.plan = { site: pick(['A', 'B']), go: g.time + FREEZE };
    this.assignRoles();
    g.emit({ k: 'round', n: this.round });
  }
  strip(p) {
    p.armor = 0; p.helmet = false; p.kit = false;
    p.sim.inv = [null, null, 'knife', null, null, null, null];
  }
  assignRoles() {
    // Orta çoğu raunt boş bırakılır: tek başına duran bot kolay av oluyor
    const order = ['A', 'B', 'A', 'B', Math.random() < 0.25 ? 'mid' : pick(['A', 'B'])];
    const shift = Math.random() < 0.5 ? 1 : 0;
    this.g.team(CT).filter((p) => p.bot).forEach((p, i) => { p.role = order[(i + shift) % 5]; p.hold = null; });
    this.g.team(T).filter((p) => p.bot).forEach((p) => { p.hold = null; p.holdKey = null; p.delay = Math.random() * 5; });
  }
  swapSides() {
    this.swapped = true; this.fresh = true; this.loss = [0, 0, 0];
    this.scores = [0, this.scores[2], this.scores[1]];
    for (const p of this.g.players.values()) if (p.team === T || p.team === CT) p.team = 3 - p.team;
    this.g.emit({ k: 'swap' });
  }
  winRound(team, text, by, why) {
    if (this.phase !== 'live') return;
    const g = this.g, lose = 3 - team;
    this.scores[team]++;
    this.loss[team] = Math.max(0, this.loss[team] - 1);
    const bonus = 1400 + 500 * Math.min(4, this.loss[lose]);
    this.loss[lose]++;
    for (const p of g.players.values()) {
      if (p.team === team) g.addMoney(p, 3250);
      else if (p.team === lose) g.addMoney(p, bonus + (lose === T && this.bomb.plantedAt ? 800 : 0));
      p.action = null; p.sim.lock = 0;
    }
    const star = by || g.team(team).sort((a, b) => b.rk - a.rk || b.dmg - a.dmg)[0];
    g.emit({ k: 'roundEnd', w: team, text, mvp: star?.id || 0, why: by ? why : star?.rk ? `${star.rk} öldürme` : '' });
    for (const p of g.players.values()) if (p.alive) { const rp = g.report(p); if (rp.length) g.priv(p, { k: 'report', rp }); }
    if (this.scores[team] >= g.opts.limit) return this.finish(team, null);
    this.phase = 'after'; this.end = g.time + AFTER; this.text = text;
  }
  onKill(att, vic, weapon) {
    if (att && att !== vic) { att.score += 2; this.g.addMoney(att, WEAPONS[weapon]?.reward ?? 300); }
    if (this.phase !== 'warmup') this.dropAll(vic);
  }
  dropAll(p) {
    const s = p.sim;
    if (s.inv[6]) this.dropBomb(p);
    const i = s.inv[0] ? 0 : s.inv[1] && !['glock', 'usp'].includes(s.inv[1]) ? 1 : -1;
    if (i >= 0) this.g.drop(p, i);
  }
  dropBomb(p, thrown) {
    p.sim.inv[6] = null;
    if (p.sim.cs === 6) selectSlot(p.sim, bestSlot(p.sim));
    const d = this.g.addDrop('bomb', p, thrown);
    this.bomb = { st: 'dropped', x: d.x, y: d.y, z: d.z };
  }
  onLeave(p) { if (p.alive) this.dropAll(p); }

  update(dt) {
    const g = this.g;
    // Rakip takım boşsa raunt başlamaz; biri katılana kadar ısınma sürer
    if (this.phase !== 'over' && (!g.team(T).length || !g.team(CT).length)) {
      if (this.phase !== 'warmup') {
        g.clearField(); this.bomb = { st: 'none' }; this.fresh = true;
        for (const p of g.players.values()) { p.action = null; p.sim.lock = 0; p.sim.inv[6] = null; if (p.sim.cs === 6) selectSlot(p.sim, bestSlot(p.sim)); if (!p.alive) p.respawnAt = g.time + 1; }
      }
      this.phase = 'warmup'; this.end = g.time + 3;
      return;
    }
    if (this.phase === 'warmup') {
      if (g.time >= this.end) { for (const p of g.players.values()) p.alive = false; this.startRound(); }
      return;
    }
    if (this.phase === 'over') { if (g.time >= this.end) g.restart(); return; }
    if (this.phase === 'freeze') {
      if (g.time >= this.end) {
        this.phase = 'live'; this.end = g.time + ROUND;
        for (const p of g.players.values()) p.sim.lock = 0;
      }
      return;
    }
    if (this.bomb.st === 'planted') {
      if (g.time >= this.bomb.boom) {
        this.bomb.st = 'exploded';
        g.emit({ k: 'boom', x: this.bomb.x, y: this.bomb.y, z: this.bomb.z, big: 1 });
        const by = g.players.get(this.bomb.by) || null;
        this.winRound(T, 'Bomba patladı', by, 'Bombayı kurdu');
        g.blast(this.bomb, by, 'bomb', 380, 20);
        return;
      }
    }
    if (this.phase === 'after') { if (g.time >= this.end) this.startRound(); return; }

    for (const p of g.players.values()) if (p.alive) this.useKey(p, dt);
    if (this.phase !== 'live') return;

    const at = g.team(T).filter((p) => p.alive).length, ac = g.team(CT).filter((p) => p.alive).length;
    const planted = this.bomb.st === 'planted';
    if (!ac) this.winRound(T, 'Muhafızlar etkisiz');
    else if (!at && !planted) this.winRound(CT, 'Akıncılar etkisiz');
    else if (!planted && g.time >= this.end) this.winRound(CT, 'Süre doldu');
  }

  /** Bomba kurma ve imha. */
  useKey(p) {
    const g = this.g, s = p.sim, held = p.btn & B.USE || (p.btn & B.FIRE && s.cs === 6);
    let kind = null, dur = 0;
    if (held && s.gr) {
      if (p.team === T && s.inv[6] && siteAt(s.x, s.z, s.y)) { kind = 'plant'; dur = PLANT; }
      else if (p.team === CT && this.bomb.st === 'planted'
        && Math.hypot(s.x - this.bomb.x, s.z - this.bomb.z) < 1.7 && Math.abs(s.y - this.bomb.y) < 1.2) { kind = 'defuse'; dur = p.kit ? DEFUSE_KIT : DEFUSE; }
    }
    if (!kind) { if (p.action) { p.action = null; s.lock = 0; } return; }
    if (p.action?.kind !== kind) {
      p.action = { kind, start: g.time, dur };
      g.emit({ k: kind, id: p.id, x: s.x, y: s.y, z: s.z });
    }
    s.lock = 1;
    if (g.time < p.action.start + dur) return;
    p.action = null; s.lock = 0;
    if (kind === 'plant') {
      s.inv[6] = null; if (s.cs === 6) selectSlot(s, bestSlot(s));
      const site = siteAt(s.x, s.z, s.y);
      this.bomb = { st: 'planted', x: s.x, y: s.y, z: s.z, site, by: p.id, plantedAt: g.time, boom: g.time + FUSE };
      this.end = this.bomb.boom;
      g.addMoney(p, 300); p.score += 2;
      for (const q of g.players.values()) q.hold = null;
      g.emit({ k: 'planted', site, x: s.x, y: s.y, z: s.z });
    } else {
      this.bomb.st = 'defused';
      g.addMoney(p, 300); p.score += 2;
      this.winRound(CT, `${p.name} bombayı imha etti`, p, 'Bombayı imha etti');
    }
  }
  pickupBomb(p) { this.bomb = { st: 'carried', by: p.id }; p.sim.inv[6] = 'bomb'; this.g.priv(p, { k: 'msg', m: 'Bombayı aldın' }); }

  onSpot(bot) {
    if (bot.team !== CT || this.phase !== 'live') return;
    const s = bot.sim, site = s.x > 56 ? 'A' : s.x < 32 ? 'B' : null;
    if (site) this.alert = { site, t: this.g.time };
  }

  holdFor(p, site) {
    if (p.holdKey !== site || !p.hold) {
      p.holdKey = site;
      const spots = this.g.map.holds[site];
      const taken = new Set(this.g.team(p.team).filter((q) => q !== p && q.alive && q.holdKey === site).map((q) => q.hold));
      p.hold = pick(spots.filter((h) => !taken.has(h))) || pick(spots);
    }
    const h = p.hold;
    return { x: h[0], y: 1, z: h[1], look: [h[2], h[3]], key: `h${site}${h[0]},${h[1]}` };
  }

  botGoal(bot) {
    const { g } = this, p = bot.p, s = p.sim, bomb = this.bomb;
    if (this.phase === 'freeze' || this.phase === 'warmup') return { x: s.x, y: s.y, z: s.z, key: 'spawn', look: [48, 40] };
    if (bomb.st === 'planted') {
      if (p.team === CT) {
        const left = bomb.boom - g.time, need = p.kit ? DEFUSE_KIT : DEFUSE;
        const dist = Math.hypot(bomb.x - s.x, bomb.z - s.z);
        if (left < need + dist / 5 - 0.5) { // Yetişemez: silahını kurtar
          const [x, z] = g.map.spawns[2][2]; return { x, y: 0, z, key: 'save' };
        }
        const busy = g.team(CT).find((q) => q !== p && q.alive && q.action?.kind === 'defuse');
        if (busy) return { ...this.holdFor(p, bomb.site) };
        return { x: bomb.x, y: bomb.y, z: bomb.z, key: 'defuse', use: true };
      }
      return this.holdFor(p, bomb.site);
    }
    if (p.team === CT) {
      if (this.alert && g.time - this.alert.t < 12 && p.role !== this.alert.site) {
        // Yardıma git; her bölgede en az bir kişi kalsın
        const stay = p.role !== 'mid' && !g.team(CT).some((q) => q !== p && q.alive && q.bot && q.role === p.role);
        if (!stay) return this.holdFor(p, this.alert.site);
      }
      return this.holdFor(p, p.role || 'mid');
    }
    // Akıncılar
    if (bomb.st === 'dropped') {
      const near = g.team(T).filter((q) => q.alive && q.bot)
        .sort((a, b) => Math.hypot(a.sim.x - bomb.x, a.sim.z - bomb.z) - Math.hypot(b.sim.x - bomb.x, b.sim.z - bomb.z))[0];
      if (near === p) return { x: bomb.x, y: bomb.y, z: bomb.z, key: `bomb${bomb.x.toFixed(1)}` };
    }
    const carrier = bomb.st === 'carried' && g.players.get(bomb.by);
    if (carrier && !carrier.bot) {
      // Bombayı insan taşıyorsa plan ona uyar
      const site = carrier.sim.x > 62 ? 'A' : carrier.sim.x < 30 ? 'B' : null;
      if (site && carrier.sim.z < 60) this.plan.site = site;
    }
    const site = this.plan.site;
    if (g.time < this.plan.go + (carrier === p ? 3 : p.delay || 0)) return { x: s.x, y: s.y, z: s.z, key: 'wait', look: [48, 40] };
    if (carrier === p) {
      if (!p.plantSpot || p.plantRound !== this.round) { p.plantSpot = pick(g.map.sites[site].plants); p.plantRound = this.round; }
      return { x: p.plantSpot[0], y: g.map.sites[site].y, z: p.plantSpot[1], key: 'plant' + site, use: true };
    }
    return this.holdFor(p, site);
  }

  state() {
    const b = this.bomb;
    return {
      ...super.state(), rd: this.round, max: this.g.opts.limit,
      bomb: { st: b.st, by: b.by, site: b.site, boom: b.boom, x: b.x, y: b.y, z: b.z },
    };
  }
}

export function createMode(game) {
  switch (game.opts.mode) {
    case 'bomb': return new BombMode(game);
    case 'gungame': return new GunGame(game);
    case 'tdm': return new Deathmatch(game, true);
    default: return new Deathmatch(game, false);
  }
}
