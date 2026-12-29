// İnsan oyuncunun sunucudaki yolu: komut kuyruğu, alışveriş, bomba, hile sınırları.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { B, MODES } from '../shared/constants.js';

const fakeWs = () => ({ bufferedAmount: 0, msgs: [], send(m) { this.msgs.push(m); } });
const make = (mode, fill = 0) => new Game('T', { name: 't', mode, map: 'surkapi', difficulty: 1, fill, limit: MODES[mode].limit.def, priv: false });
const ticks = (g, n, f) => { for (let i = 0; i < n; i++) { f?.(i); g.tick(); } };
const drive = (g, p, n, b, per = 2) => ticks(g, n, () => g.pushCmds(p, Array.from({ length: per }, () => [p.sq = (p.sq || 0) + 1, b, p.yaw, p.pitch, -1, g.time])));

function bombGame() {
  const g = make('bomb'), t = g.addHuman(fakeWs(), 'T'), ct = g.addHuman(fakeWs(), 'CT');
  g.setTeam(t, 1); g.setTeam(ct, 2);
  while (g.mode.phase !== 'live') g.tick();
  return { g, t, ct };
}
const put = (p, x, y, z) => Object.assign(p.sim, { x, y, z, vx: 0, vy: 0, vz: 0 });

test('insan oyuncu bombayı kurar, rakip imha eder', () => {
  const { g, t, ct } = bombGame();
  assert.equal(t.sim.inv[6], 'bomb');
  put(t, 78, 1.2, 14); put(ct, 62, 0, 38);
  drive(g, t, 60, B.USE); assert.equal(g.mode.bomb.st, 'carried', '2 saniyede kurulmamalı');
  drive(g, t, 40, B.USE); assert.equal(g.mode.bomb.st, 'planted'); assert.equal(g.mode.bomb.site, 'A');
  put(t, 48, 1.2, 70); put(ct, 78.5, 1.2, 14.5);
  drive(g, ct, 220, B.USE);
  assert.equal(g.mode.bomb.st, 'defused'); assert.equal(g.mode.scores[2], 1);
});

test('imha edilmeyen bomba patlar ve raundu Akıncılar alır', () => {
  const { g, t } = bombGame();
  put(t, 12, 0.6, 14); drive(g, t, 95, B.USE); put(t, 48, 1.2, 70);
  ticks(g, 41 * 30);
  assert.equal(g.mode.bomb.st, 'exploded'); assert.equal(g.mode.scores[1], 1);
});

test('bölge dışında bomba kurulamaz', () => {
  const { g, t } = bombGame(); drive(g, t, 100, B.USE); assert.equal(g.mode.bomb.st, 'carried');
});

test('alışveriş para düşer, parasız ve karşı takım silahı reddedilir', () => {
  const { g, t } = bombGame(); t.money = 3000;
  assert.equal(g.buy(t, 'm4a1'), false); assert.equal(g.buy(t, 'ak47'), true); assert.equal(t.money, 300);
  assert.equal(g.buy(t, 'awp'), false); assert.equal(g.buy(t, '__proto__'), false); assert.equal(g.buy(t, 'bomb'), false);
});

test('fazla komut göndermek oyuncuyu hızlandırmaz', () => {
  const run = (per) => { const g = make('dm'), p = g.addHuman(fakeWs(), 'x'); g.setTeam(p, 0); ticks(g, 20); put(p, 79.5, 0, 70); p.yaw = 0; p.sim.cs = 2; p.credit = 0; drive(g, p, 60, B.FWD, per); return 70 - p.sim.z; };
  const normal = run(2), hile = run(10); assert.ok(normal > 8, String(normal)); assert.ok(hile < normal * 1.1, `${hile} / ${normal}`);
});

test('bozuk komutlar yok sayılır', () => {
  const g = make('dm'), p = g.addHuman(fakeWs(), 'x'); g.setTeam(p, 0); ticks(g, 20);
  for (const c of [null, 'a', [null], [[1, 2]], [[1, 1, NaN, 0, 0, 0]], [['1', 0, 0, 0, 0, 0]], [[1, 0, 1e308, 9, 99, -5]]]) g.pushCmds(p, c);
  ticks(g, 5); assert.ok(Number.isFinite(p.sim.x) && Math.abs(p.pitch) < 1.6);
});

test('insan girince bot yer açar, çıkınca bot geri gelir', () => {
  for (const mode of Object.keys(MODES)) {
    const g = make(mode, 10); ticks(g, 400);
    const p = g.addHuman(fakeWs(), 'x'); g.setTeam(p, 1); assert.equal([...g.players.values()].length, 10, mode);
    ticks(g, 60); g.remove(p); g.balanceBots(); assert.equal([...g.players.values()].length, 10, mode); ticks(g, 60);
  }
});

test('rakip yokken raunt başlamaz, rakip gelince başlar, gidince ısınmaya döner', () => {
  const g = make('bomb'), a = g.addHuman(fakeWs(), 'a'); g.setTeam(a, 1); ticks(g, 600);
  assert.equal(g.mode.phase, 'warmup'); assert.ok(a.alive); assert.deepEqual(g.mode.scores, [0, 0, 0]);
  const b = g.addHuman(fakeWs(), 'b'); g.setTeam(b, 2); ticks(g, 13 * 30); assert.equal(g.mode.phase, 'live');
  g.remove(b); ticks(g, 5); assert.equal(g.mode.phase, 'warmup'); assert.equal(a.sim.inv[6], null); assert.equal(a.sim.lock, 0);
});

test('alım süresinde silah değiştirilebilir ama ateş edilemez', () => {
  const g = make('bomb', 2), a = g.addHuman(fakeWs(), 'a'); g.setTeam(a, 1);
  while (g.mode.phase !== 'freeze') g.tick();
  g.pushCmds(a, [[1, 0, 0, 0, 2, g.time]]); g.tick(); assert.equal(a.sim.cs, 2);
  g.pushCmds(a, [[2, 0, 0, 0, 1, g.time]]); ticks(g, 30, (i) => g.pushCmds(a, [[3 + i, i % 2 ? B.FIRE : 0, 0, 0, -1, g.time]]));
  assert.equal(a.sim.cs, 1); assert.equal(a.sim.am[1][0], 20);
});
