// Elle çalıştırılan denge ölçümü: node scripts/balance.mjs <zorluk 0-3> [maç sayısı]
// Her zorluk bağımsızdır; dördünü ayrı süreçlerde aynı anda çalıştırmak en hızlısı.
import { Game } from '../server/game.js';
const matches = Number(process.argv[3]) || 12;
for (const difficulty of [Number(process.argv[2]) || 0]) {
  const w = { 1: 0, 2: 0 }, why = {}; let plants = 0, t = 0, n = 0, sites = {};
  for (let m = 0; m < matches; m++) {
    const g = new Game('B', { name: 'b', mode: 'bomb', map: 'surkapi', difficulty, fill: 10, limit: 7 });
    let over = false; const emit = g.emit.bind(g);
    g.emit = (e) => { if (e.k === 'over') over = true; if (e.k === 'planted') { plants++; sites[e.site] = (sites[e.site] || 0) + 1; }
      if (e.k === 'roundEnd') { w[e.w]++; n++; const k = e.text.includes('imha') ? 'İmha' : e.text; why[k] = (why[k] || 0) + 1; } emit(e); };
    while (!over) { g.tick(); t++; }
  }
  console.log({ difficulty, akinci: w[1], muhafiz: w[2], kurma: plants, sites, ortRaunt: Math.round(t / 30 / n), why });
}
