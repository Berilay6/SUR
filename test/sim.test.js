import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, nav, world } from '../server/game.js';
import { MAP } from '../shared/map.js';
import { MODES, B, HALF, STAND_H } from '../shared/constants.js';
import { newSim, step, giveWeapon } from '../shared/sim.js';
import { rayPlayer } from '../shared/world.js';

const opts = (mode, difficulty = 2, limit) => ({ name: 't', mode, map: 'surkapi', difficulty, fill: MODES[mode].maxPlayers, limit: limit ?? MODES[mode].limit.values[0], priv: false });

test('haritadaki bütün önemli noktalar yürünebilir ve birbirine bağlı', () => {
  const start = nav.nodeAt(48, 70, 1.2);
  const pts = [
    ...MAP.spawns[1], ...MAP.spawns[2], ...MAP.ffaSpawns,
    ...Object.values(MAP.holds).flat(), ...Object.values(MAP.sites).flatMap((s) => s.plants),
  ];
  for (const [x, z] of pts) {
    const n = nav.nodeAt(x, z, 0.6);
    assert.ok(n && Math.hypot(n.x - x, n.z - z) < 1.2, `${x},${z} yakınında düğüm yok`);
    assert.ok(nav.path(start, n) || n === start, `${x},${z} erişilemez`);
    assert.ok(nav.path(n, start) || n === start, `${x},${z} çıkışı yok`);
  }
});

test('doğma noktaları engelin içinde değil', () => {
  for (const [x, z] of [...MAP.spawns[1], ...MAP.spawns[2], ...MAP.ffaSpawns]) {
    const y = nav.nodeAt(x, z, 0.6).y;
    assert.ok(world.free(x, y, z, HALF, STAND_H), `${x},${z} dolu`);
  }
});

test('hareket: düz koşu hedef hıza ulaşır, duvardan geçmez', () => {
  const s = newSim(); s.x = 48; s.z = 52;
  for (let i = 1; i <= 60; i++) step(s, { s: i, b: B.FWD, y: Math.PI / 2, p: 0, w: -1 }, world, []);
  assert.ok(s.x >= 44 + HALF - 1e-6);
  const q = newSim(); q.x = 82; q.z = 52;
  for (let i = 1; i <= 60; i++) step(q, { s: i, b: B.FWD, y: 0, p: 0, w: -1 }, world, []);
  assert.ok(Math.abs(Math.hypot(q.vx, q.vz) - 6.4) < 0.3);
});

test('silah: AK dakikada 600 mermi atar ve şarjör değiştirir', () => {
  const s = newSim(); s.x = 48; s.z = 52; giveWeapon(s, 'ak47'); s.cs = 0;
  let shots = 0;
  for (let i = 1; i <= 60; i++) { const o = []; step(s, { s: i, b: B.FIRE, y: 0, p: 0, w: -1 }, world, o); shots += o.filter((e) => e.k === 'shot').length; }
  assert.ok(shots >= 10 && shots <= 11, String(shots));
  for (let i = 61; i <= 420; i++) step(s, { s: i, b: i % 400 ? 0 : B.RELOAD, y: 0, p: 0, w: -1 }, world, []);
  for (let i = 421; i <= 600; i++) step(s, { s: i, b: i === 421 ? B.RELOAD : 0, y: 0, p: 0, w: -1 }, world, []);
  assert.equal(s.am[0][0], 30);
});

test('ışın kafa ve gövdeyi ayırt eder', () => {
  assert.equal(rayPlayer(0, 1.63, 10, 0, 0, -1, 0, 0, 0, 1.8, 50).part, 'head');
  assert.equal(rayPlayer(0, 1.1, 10, 0, 0, -1, 0, 0, 0, 1.8, 50).part, 'body');
  assert.equal(rayPlayer(0, 0.3, 10, 0, 0, -1, 0, 0, 0, 1.8, 50).part, 'legs');
  assert.equal(rayPlayer(2, 1.1, 10, 0, 0, -1, 0, 0, 0, 1.8, 50), null);
});

for (const mode of Object.keys(MODES)) {
  test(`yalnız botlarla ${mode} maçı baştan sona oynanır`, () => {
    const g = new Game('X', opts(mode));
    const stat = { kills: 0, over: 0, plants: 0, rounds: 0, wins: {}, texts: {} };
    const emit = g.emit.bind(g);
    g.emit = (e) => {
      if (e.k === 'kill') stat.kills++;
      if (e.k === 'over') stat.over++;
      if (e.k === 'planted') stat.plants++;
      if (e.k === 'roundEnd') { stat.rounds++; stat.wins[e.w] = (stat.wins[e.w] || 0) + 1; const t = e.text.includes('imha') ? 'imha' : e.text; stat.texts[t] = (stat.texts[t] || 0) + 1; }
      emit(e);
    };
    const t0 = performance.now();
    let ticks = 0;
    for (; ticks < 30 * 60 * 25 && !stat.over; ticks++) {
      g.tick();
      if (ticks % 30 === 0) for (const p of g.players.values()) assert.ok(p.sim.y > -1 && Number.isFinite(p.sim.x), 'oyuncu harita dışında');
    }
    console.log(mode, JSON.stringify(stat), `oyun süresi ${Math.round(ticks / 30)} sn, tick ${((performance.now() - t0) / ticks).toFixed(2)} ms`);
    assert.equal(stat.over, 1);
    assert.ok(stat.kills > 10);
  });
}

test('zor botlar kolay botları yener', () => {
  const g = new Game('Y', { ...opts('tdm'), difficulty: 0 });
  for (const p of g.team(1)) p.bot.lv = new Game('Z', { ...opts('tdm'), difficulty: 3 }).team(1)[0].bot.lv;
  for (let i = 0; i < 30 * 120; i++) g.tick();
  console.log('uzman-kolay skoru', g.mode.scores[1], g.mode.scores[2]);
  assert.ok(g.mode.scores[1] > g.mode.scores[2] * 2);
});
