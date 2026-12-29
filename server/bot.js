// Bot zekâsı. Botlar da insanlar gibi komut (tuş + bakış açısı) üretir ve aynı simülasyondan geçer;
// zorluk yalnızca algı, tepki ve nişan kalitesini değiştirir.
import { B, CMD_DT, SMOKE_R, NADE_GRAVITY, NADE_SPEED, TEAM, eyeOf, heightOf } from '../shared/constants.js';
import { WEAPONS } from '../shared/weapons.js';
import { curWeapon, recoilOf, bestSlot } from '../shared/sim.js';

// react: tepki (sn), err: nişan hatası (rad), turn: dönüş hızı (rad/sn), head: kafaya nişan olasılığı,
// rec: geri tepme telafisi, hear: duyma çarpanı, fov: yarım görüş açısı, strafe: çatışmada hareket
const LEVELS = [
  { react: 0.75, err: 0.075, turn: 3.2, head: 0.05, rec: 0.3, hear: 0.5, fov: 0.85, strafe: 0.15, nade: 0.1, settle: 0.5 },
  { react: 0.45, err: 0.042, turn: 5.5, head: 0.2, rec: 0.6, hear: 0.75, fov: 1.0, strafe: 0.45, nade: 0.3, settle: 1 },
  { react: 0.27, err: 0.022, turn: 9, head: 0.42, rec: 0.8, hear: 1, fov: 1.15, strafe: 0.75, nade: 0.6, settle: 1.8 },
  { react: 0.16, err: 0.011, turn: 14, head: 0.65, rec: 0.92, hear: 1.25, fov: 1.3, strafe: 0.95, nade: 0.8, settle: 3 },
];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };

export class Bot {
  constructor(player, game) {
    this.p = player; this.g = game;
    this.lv = LEVELS[game.opts.difficulty] || LEVELS[1];
    this.seed = Math.random() * 1000;
    this.yaw = 0; this.pitch = 0; this.seq = 0;
    this.reset();
  }
  reset() {
    this.target = null; this.seenAt = 0; this.visible = false;
    this.last = null;               // son görülen/duyulan düşman konumu {x,y,z,t}
    this.path = null; this.goal = null; this.goalKey = '';
    this.lookAt = null; this.senseIn = Math.random() * 0.1;
    this.stuck = 0; this.ox = this.p.sim.x; this.oz = this.p.sim.z; this.stuckT = 0;
    this.strafeDir = 0; this.strafeT = 0; this.burst = 0; this.pause = 0;
    this.errX = 0; this.errY = 0; this.errT = 0;
    this.nade = null; this.nadeCd = rnd(4, 10); this.jump = 0; this.fireHeld = false;
    this.seed = Math.random() * 1000; this.roam = null; this.aimHead = false; this.wait = 0;
    this.yaw = this.p.yaw; this.pitch = 0; this.scan = 0; this.repathAt = 0;
  }

  // --- Algı ---
  canSee(e) {
    const s = this.p.sim, q = e.sim, ey = s.y + eyeOf(s);
    const dx = q.x - s.x, dz = q.z - s.z, dist = Math.hypot(dx, dz);
    if (dist > 2.5) {
      const diff = Math.abs(wrap(Math.atan2(-dx, -dz) - this.yaw));
      if (diff > (e === this.target ? 2 : this.lv.fov)) return false;
    }
    const h = heightOf(q);
    for (const fy of [h - 0.2, h * 0.55]) {
      const ty = q.y + fy;
      if (this.g.world.los(s.x, ey, s.z, q.x, ty, q.z) && !this.g.smokeBlocks(s.x, ey, s.z, q.x, ty, q.z)) return true;
    }
    return false;
  }
  sense() {
    const { p, g } = this, s = p.sim;
    if (g.time < p.blindUntil) { this.visible = false; return; }
    let best = null, bd = Infinity;
    for (const e of g.players.values()) {
      if (!e.alive || e === p || g.friendly(p, e)) continue;
      let d = Math.hypot(e.sim.x - s.x, e.sim.z - s.z);
      if (e === this.target) d *= 0.7;
      if (d < bd && this.canSee(e)) { best = e; bd = d; }
    }
    if (best) {
      if (best !== this.target || !this.visible) {
        // Kısa süre kaybolan aynı hedefte tepki daha hızlı
        const again = best === this.target && this.last && g.time - this.last.t < 1;
        // Duran ve açı tutan bot, koşarak gelene göre daha çabuk tepki verir
        const holding = Math.hypot(s.vx, s.vz) < 1 ? 0.55 : 1;
        this.seenAt = g.time + this.lv.react * rnd(0.8, 1.3) * (again ? 0.4 : holding);
        this.aimHead = Math.random() < this.lv.head;
        this.onAim = 0;
      }
      this.target = best; this.visible = true;
      this.last = { x: best.sim.x, y: best.sim.y, z: best.sim.z, t: g.time, seen: true };
      g.mode.onSpot?.(p, best);
    } else {
      this.visible = false;
      if (this.target && (!this.target.alive || !this.last || g.time - this.last.t > 4)) this.target = null;
    }
  }
  hear(x, y, z, range, src) {
    if (!this.p.alive || src === this.p || this.g.friendly(this.p, src) || this.visible) return;
    const s = this.p.sim, d = Math.hypot(x - s.x, z - s.z);
    if (d > range * this.lv.hear) return;
    const e = d * 0.12;
    this.last = { x: x + rnd(-e, e), y, z: z + rnd(-e, e), t: this.g.time, seen: false };
  }
  hurt(src) {
    if (!src || this.visible) return;
    this.last = { x: src.sim.x, y: src.sim.y, z: src.sim.z, t: this.g.time, seen: true };
  }

  // --- Hareket ---
  goTo(x, y, z, key) {
    if (this.goalKey === key && this.path) return;
    const nav = this.g.nav, s = this.p.sim;
    if (this.g.time < this.repathAt) return;
    this.repathAt = this.g.time + 0.4;
    this.goalKey = key; this.goal = { x, y, z };
    this.path = nav.path(nav.nodeAt(s.x, s.z, s.y), nav.nodeAt(x, z, y, 8), this.seed);
    this.pi = 1;
  }
  arrived() { return this.path && this.pi >= this.path.length; }
  stop() { this.path = null; this.goalKey = ''; }

  followDir() {
    if (!this.path || this.pi >= this.path.length) return null;
    const s = this.p.sim;
    let n = this.path[this.pi];
    if (Math.hypot(n.x - s.x, n.z - s.z) < 0.55) {
      this.pi++;
      if (this.pi >= this.path.length) return null;
      n = this.path[this.pi];
    }
    const dx = n.x - s.x, dz = n.z - s.z, l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  }

  /** Moda göre hedef belirler; {x,y,z,key,look?,use?} döner. */
  decide() {
    const { g, p } = this, s = p.sim;
    const goal = g.mode.botGoal?.(this);
    if (goal) return goal;
    if (this.last && g.time - this.last.t < 6) {
      const l = this.last;
      if (Math.hypot(l.x - s.x, l.z - s.z) > 2.5) return { ...l, key: 'hunt' + Math.round(l.t) };
      this.last = null;
    }
    if (!this.roam || this.arrived()) this.roam = pick(g.map.ffaSpawns);
    return { x: this.roam[0], y: 0.6, z: this.roam[1], key: 'r' + this.roam };
  }

  /** Bir tick'lik (iki komut) karar. */
  think(dt) {
    const { g, p, lv } = this, s = p.sim;
    this.senseIn -= dt;
    if (this.senseIn <= 0) { this.senseIn = 0.1; this.sense(); }

    let b = 0, slot = -1, move = null, wantYaw = this.yaw, wantPitch = 0, turn = lv.turn * 0.6;
    const blind = g.time < p.blindUntil;
    const engaged = this.visible && this.target?.alive;
    const w = curWeapon(s);
    const goal = this.decide();
    if (goal && !(goal.use && Math.hypot(goal.x - s.x, goal.z - s.z) < 0.9)) this.goTo(goal.x, goal.y, goal.z, goal.key);

    // Silah seçimi
    const best = bestSlot(s);
    const dry = (i) => s.am[i][0] === 0 && !s.inf && s.am[i][1] === 0;
    let want = best;
    if (best === 0 && dry(0)) want = s.inv[1] && !dry(1) ? 1 : 2;
    else if (best === 1 && dry(1)) want = 2;
    if (engaged && best === 0 && s.am[0][0] === 0 && s.inv[1] && s.am[1][0] > 0
      && Math.hypot(this.target.sim.x - s.x, this.target.sim.z - s.z) < 14) want = 1;
    if (this.nade) want = this.nade.slot;
    if (s.cs !== want && s.nf <= 0) slot = want;

    if (goal?.use && !engaged && Math.hypot(goal.x - s.x, goal.z - s.z) < 1.2) {
      b |= B.USE; this.stop();
      wantPitch = -0.9;
    } else if (engaged) {
      const q = this.target.sim, dist = Math.hypot(q.x - s.x, q.z - s.z);
      const h = heightOf(q);
      const ty = q.y + (this.aimHead ? h - 0.17 : h * 0.55);
      this.onAim = (this.onAim || 0) + dt;
      this.errT -= dt;
      if (this.errT <= 0) {
        this.errT = rnd(0.15, 0.4);
        const mag = lv.err * (0.45 + 1 / (1 + this.onAim * lv.settle)) * (1 + Math.hypot(q.vx, q.vz) * 0.08);
        const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * mag;
        this.errX = Math.cos(a) * r; this.errY = Math.sin(a) * r * 0.7;
      }
      const [up, side] = recoilOf(w, s.ri);
      const trueYaw = Math.atan2(-(q.x - s.x), -(q.z - s.z));
      const truePitch = Math.atan2(ty - (s.y + eyeOf(s)), dist);
      wantYaw = trueYaw + this.errX - side * lv.rec;
      wantPitch = truePitch + this.errY - up * lv.rec;
      turn = lv.turn;
      const off = Math.hypot(wrap(this.yaw - wantYaw), this.pitch - wantPitch);
      const ready = g.time >= this.seenAt;
      const tol = Math.max(0.025, Math.atan2(0.35, dist)) + (w.pellets > 1 ? 0.05 : 0);

      if (w.melee) {
        move = [(q.x - s.x) / (dist || 1), (q.z - s.z) / (dist || 1)];
        if (dist < 1.8 && ready) b |= B.FIRE;
      } else {
        // Dürbün
        const sniper = !!w.zoom;
        if (sniper && dist > 9 && !s.sc && s.nf < 0.2 && !(s.pb & B.ALT)) b |= B.ALT;
        const aimed = !sniper || s.sc || dist <= 9;
        const slow = Math.hypot(s.vx, s.vz) < (sniper ? 1.2 : 2.4) || dist < 9;
        // Seri atış kontrolü: uzak hedefe kısa seriler
        this.pause -= dt;
        const len = !w.auto ? 1 : dist < 8 ? 12 : dist < 18 ? 6 : 3;
        const firing = ready && aimed && slow && off < tol && this.pause <= 0 && !s.lock;
        if (firing) {
          if (w.auto) {
            b |= B.FIRE; this.burst += dt * w.rpm / 60;
            if (this.burst >= len) { this.burst = 0; this.pause = dist < 8 ? 0.1 : rnd(0.2, 0.45); }
          } else if (!(s.pb & B.FIRE) && s.nf <= 0) { b |= B.FIRE; this.pause = rnd(0.02, 0.35 - lv.strafe * 0.25); }
        }
        // Yana kaçış; ateş anında durur ki sapma artmasın
        this.strafeT -= dt;
        if (this.strafeT <= 0) {
          this.strafeT = rnd(0.25, 0.8);
          this.strafeDir = Math.random() < lv.strafe ? pick([-1, 1]) : 0;
        }
        const hold = dist > 9 && (firing || (ready && this.pause <= 0.08));
        if (this.strafeDir && !hold) {
          const mx = Math.cos(trueYaw) * this.strafeDir, mz = -Math.sin(trueYaw) * this.strafeDir;
          if (g.nav.cellNode(s.x + mx * 1.1, s.z + mz * 1.1, s.y)) move = [mx, mz]; else this.strafeDir *= -1;
        }
        const tooFar = w.pellets > 1 ? 9 : w.cat === 'Hafif' ? 22 : 60;
        if (dist > tooFar) { this.goTo(q.x, q.y, q.z, 'push' + Math.round(g.time)); move = this.followDir(); }
      }
    } else {
      move = this.wait > 0 ? null : this.followDir();
      this.wait -= dt;
      const fresh = this.last && g.time - this.last.t < 2.5 && !blind;
      if (fresh && Math.hypot(this.last.x - s.x, this.last.z - s.z) > 1.5) {
        const l = this.last;
        wantYaw = Math.atan2(-(l.x - s.x), -(l.z - s.z));
        wantPitch = Math.atan2(l.y + 1.3 - (s.y + eyeOf(s)), Math.hypot(l.x - s.x, l.z - s.z));
        turn = lv.turn * 0.8;
        if (w.zoom && !s.sc && l.seen && !move && !(s.pb & B.ALT)) b |= B.ALT;
      } else if (move) {
        const n = this.path[Math.min(this.pi, this.path.length - 1)];
        let dx = n.x - s.x, dz = n.z - s.z;
        const nn = this.path[this.pi + 1];
        if (nn && Math.hypot(dx, dz) < 3) { dx = nn.x - s.x; dz = nn.z - s.z; }
        wantYaw = Math.atan2(-dx, -dz);
        wantPitch = Math.max(-0.2, Math.min(0.2, (n.y - s.y) * 0.1));
      } else if (goal?.look) {
        this.scan += dt;
        wantYaw = Math.atan2(-(goal.look[0] - s.x), -(goal.look[1] - s.z)) + Math.sin(this.scan * 0.8 + this.seed) * 0.25;
      }
      if (s.sc && !fresh && !(s.pb & B.ALT)) b |= B.ALT;
      if (w.mag && s.am[w.slot][0] < w.mag * 0.5 && !s.rl && !fresh) b |= B.RELOAD;
      // Duyduğu yere sessiz yaklaş
      if (this.last && !this.last.seen && g.time - this.last.t < 3 && lv.hear >= 1
        && Math.hypot(this.last.x - s.x, this.last.z - s.z) < 14) b |= B.WALK;

      this.nadeCd -= dt;
      if (!this.nade && this.nadeCd <= 0 && this.last && g.time - this.last.t < 3 && !s.lock) {
        const d = Math.hypot(this.last.x - s.x, this.last.z - s.z);
        this.nadeCd = rnd(5, 12);
        const have = [4, 3].filter((i) => s.inv[i]);
        if (have.length && d > 9 && d < 20 && Math.random() < lv.nade) this.nade = { slot: pick(have), at: { ...this.last }, until: g.time + 2.5 };
      }
    }

    // Bomba atma: balistik açı
    if (this.nade) {
      const a = this.nade.at, d = Math.hypot(a.x - s.x, a.z - s.z);
      if (g.time > this.nade.until || !s.inv[this.nade.slot] || (engaged && Math.hypot(this.target.sim.x - s.x, this.target.sim.z - s.z) < 9)) this.nade = null;
      else {
        wantYaw = Math.atan2(-(a.x - s.x), -(a.z - s.z));
        wantPitch = 0.5 * Math.asin(Math.min(1, NADE_GRAVITY * d * 0.8 / NADE_SPEED ** 2));
        turn = lv.turn; b &= ~(B.FIRE | B.ALT);
        if (s.cs === this.nade.slot && s.nf <= 0 && Math.abs(wrap(this.yaw - wantYaw)) < 0.06
          && Math.abs(this.pitch - wantPitch) < 0.06 && !(s.pb & B.FIRE)) { b |= B.FIRE; this.nade = null; this.wait = 0.8; }
      }
    }
    if (blind) { b &= ~B.FIRE; turn = 2; wantYaw = this.yaw + Math.sin(g.time * 5 + this.seed) * 0.3; }

    // Takım arkadaşlarından ayrıl
    if (move) {
      let ax = move[0], az = move[1];
      for (const e of g.players.values()) {
        if (e === p || !e.alive) continue;
        const dx = s.x - e.sim.x, dz = s.z - e.sim.z, d = Math.hypot(dx, dz);
        if (d < 1 && d > 0.01) { ax += dx / d * 0.6; az += dz / d * 0.6; }
      }
      move = [ax, az];
    }

    // Takılma tespiti
    this.stuckT += dt;
    if (this.stuckT > 0.6) {
      const moved = Math.hypot(s.x - this.ox, s.z - this.oz);
      this.ox = s.x; this.oz = s.z; this.stuckT = 0;
      if (move && moved < 0.35 && !s.lock && !engaged) {
        this.stuck++;
        if (this.stuck === 2) this.jump = 1;
        if (this.stuck >= 3) { this.stop(); this.repathAt = 0; this.seed = Math.random() * 1000; this.stuck = 0; this.roam = null; }
      } else this.stuck = 0;
    }
    if (this.jump) { b |= B.JUMP; this.jump = 0; }

    const cmds = [];
    for (let i = 0; i < 2; i++) {
      const dy = wrap(wantYaw - this.yaw), dp = wantPitch - this.pitch, lim = turn * CMD_DT;
      const k = Math.min(1, CMD_DT * (4 + turn * 1.6));
      this.yaw = wrap(this.yaw + Math.max(-lim, Math.min(lim, dy * k)));
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + Math.max(-lim, Math.min(lim, dp * k))));
      let mb = b;
      if (move) {
        const fw = -Math.sin(this.yaw) * move[0] - Math.cos(this.yaw) * move[1];
        const rt = Math.cos(this.yaw) * move[0] - Math.sin(this.yaw) * move[1];
        if (fw > 0.38) mb |= B.FWD; else if (fw < -0.38) mb |= B.BACK;
        if (rt > 0.38) mb |= B.RIGHT; else if (rt < -0.38) mb |= B.LEFT;
      }
      cmds.push({ s: ++this.seq, b: mb, y: this.yaw, p: this.pitch, w: i ? -1 : slot, r: g.time });
    }
    return cmds;
  }
}

/** Raunt başında bot alışverişi. buy(id) başarılıysa true döner. */
export function botBuy(p, buy) {
  const s = p.sim, side = p.team;
  const keep = () => p.money;
  if (!s.inv[0]) {
    const rifles = side === TEAM.T ? ['ak47', 'galil'] : ['m4a1', 'famas'];
    const r = Math.random();
    if (keep() >= 5750 && r < 0.22) buy('awp');
    else if (keep() >= WEAPONS[rifles[0]].price + 650) buy(rifles[0]);
    else if (keep() >= WEAPONS[rifles[1]].price + 650) buy(rifles[1]);
    else if (keep() >= 2200) buy(pick(['mp5', 'mp5', 'nova', 'ssg']));
    else if (keep() >= 1700 && r < 0.4) buy('deagle');
  }
  if (keep() >= 1000 && p.armor < 60) buy('helmet');
  else if (keep() >= 650 && p.armor < 60) buy('kevlar');
  if (side === TEAM.CT && keep() >= 400 && Math.random() < 0.6) buy('kit');
  if (keep() >= 300 && Math.random() < 0.6) buy('he');
  if (keep() >= 200 && Math.random() < 0.5) buy('flash');
}
