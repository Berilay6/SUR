// HTTP (statik dosyalar) + WebSocket (lobi ve oyun) sunucusu.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { MODES, DIFFICULTIES, TICK_RATE } from '../shared/constants.js';
import { Game } from './game.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 20;
const EMPTY_TTL = 30_000;

// --- Statik dosyalar ---
const MOUNTS = [
  ['/shared/', path.join(ROOT, 'shared')],
  ['/three/addons/', path.join(ROOT, 'node_modules/three/examples/jsm')],
  ['/three/', path.join(ROOT, 'node_modules/three/build')],
  ['/', path.join(ROOT, 'client')],
];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream' };

const zip = promisify(gzip), cache = new Map();
async function load(file) {
  const { mtimeMs } = await stat(file);
  let c = cache.get(file);
  if (c?.mtimeMs !== mtimeMs) { const data = await readFile(file); c = { mtimeMs, data, gz: await zip(data) }; cache.set(file, c); }
  return c;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    let url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/healthz') { res.writeHead(200).end('ok'); return; }
    if (url === '/') url = '/index.html';
    const [prefix, dir] = MOUNTS.find(([p]) => url.startsWith(p));
    const file = path.resolve(dir, url.slice(prefix.length));
    const type = TYPES[path.extname(file)];
    if (!file.startsWith(dir + path.sep) || !type) { res.writeHead(404).end('Bulunamadı'); return; }
    const c = await load(file), gz = /\bgzip\b/.test(req.headers['accept-encoding'] || ''), data = gz ? c.gz : c.data;
    res.writeHead(200, {
      'Content-Type': type, 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding', ...(gz && { 'Content-Encoding': 'gzip' }),
      'Cache-Control': prefix.startsWith('/three') || url.startsWith('/assets/') ? 'public, max-age=86400' : 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 400).end();
  }
});

// --- Odalar ---
const rooms = new Map();
const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => { let c; do c = Array.from({ length: 5 }, () => CODE[randomInt(CODE.length)]).join(''); while (rooms.has(c)); return c; };
const clean = (v, max, def) => (typeof v === 'string' ? v.replace(/[\p{C}<>]/gu, '').trim().slice(0, max) : '') || def;
const int = (v, lo, hi, def) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : def);

function createRoom(o, name) {
  const mode = Object.hasOwn(MODES, o.mode) ? o.mode : 'bomb', def = MODES[mode];
  const opts = {
    name: clean(o.name, 28, `${name} odası`), mode, map: 'surkapi',
    difficulty: int(o.difficulty, 0, DIFFICULTIES.length - 1, 1),
    fill: int(o.fill, 0, def.maxPlayers, def.maxPlayers),
    limit: def.limit.values.includes(o.limit) ? o.limit : def.limit.def,
    priv: !!o.priv,
  };
  const g = new Game(newCode(), opts);
  g.emptySince = Date.now();
  rooms.set(g.id, g);
  return g;
}
const roomList = () => [...rooms.values()].filter((g) => !g.opts.priv).map((g) => ({
  id: g.id, name: g.opts.name, mode: g.opts.mode, map: g.map.name, diff: g.opts.difficulty,
  n: g.humans().length, max: g.def.maxPlayers,
}));

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };

function join(ws, g) {
  if (g.humans().length >= g.def.maxPlayers) return send(ws, { t: 'err', m: 'Oda dolu.' });
  leave(ws);
  ws.game = g;
  ws.player = g.addHuman(ws, ws.name);
  ws.player.ping = ws.ping_ || 0;
  g.emptySince = 0;
  send(ws, g.welcome(ws.player));
  sys(g, `${ws.name} odaya katıldı`);
}
function leave(ws) {
  const g = ws.game;
  if (!g) return;
  g.remove(ws.player); g.balanceBots();
  if (!g.humans().length) g.emptySince = Date.now();
  sys(g, `${ws.name} ayrıldı`);
  ws.game = ws.player = null;
}
const toRoom = (g, m) => { for (const p of g.humans()) send(p.ws, m); };
const sys = (g, m) => toRoom(g, { t: 'chat', sys: 1, m });

const handlers = {
  hello(ws, m) { ws.name = clean(m.name, 16, 'Oyuncu'); send(ws, { t: 'rooms', list: roomList() }); },
  list(ws) { send(ws, { t: 'rooms', list: roomList() }); },
  create(ws, m) {
    const now = Date.now();
    if (now - (ws.lastCreate || 0) < 2000) return;
    if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'err', m: 'Sunucuda oda sınırına ulaşıldı. Var olan bir odaya katılabilirsin.' });
    ws.lastCreate = now;
    join(ws, createRoom(m.opts && typeof m.opts === 'object' ? m.opts : {}, ws.name));
  },
  quick(ws, m) {
    const mode = Object.hasOwn(MODES, m.mode) ? m.mode : null;
    const open = [...rooms.values()].filter((g) => !g.opts.priv && (!mode || g.opts.mode === mode) && g.humans().length < g.def.maxPlayers)
      .sort((a, b) => b.humans().length - a.humans().length)[0];
    if (!open && rooms.size >= MAX_ROOMS) return send(ws, { t: 'err', m: 'Şu an boş yer yok.' });
    join(ws, open || createRoom({ mode: mode || 'dm' }, ws.name));
  },
  join(ws, m) {
    const g = rooms.get(String(m.id || '').toUpperCase());
    if (!g) return send(ws, { t: 'err', m: 'Oda bulunamadı. Kapanmış olabilir.' });
    join(ws, g);
  },
  leave(ws) { leave(ws); send(ws, { t: 'left' }); },
  team(ws, m) { if (ws.game && !ws.game.setTeam(ws.player, m.team)) send(ws, { t: 'err', m: 'Takımlar dolu.' }); },
  c(ws, m) { if (ws.game) ws.game.pushCmds(ws.player, m.c); },
  buy(ws, m) { if (ws.game && typeof m.id === 'string') send(ws, { t: 'bought', id: m.id, ok: ws.game.buy(ws.player, m.id) }); },
  chat(ws, m) {
    const now = Date.now(), text = clean(m.m, 120, '');
    if (!ws.game || !text || now - (ws.lastChat || 0) < 500) return;
    ws.lastChat = now;
    toRoom(ws.game, { t: 'chat', id: ws.player.id, m: text });
  },
  ping(ws, m) {
    ws.ping_ = int(m.rtt, 0, 999, 0);
    if (ws.player) ws.player.ping = ws.ping_;
    send(ws, { t: 'pong', c: m.c });
  },
};

wss.on('connection', (ws) => {
  ws.name = 'Oyuncu'; ws.alive = true; ws.budget = 200;
  ws._socket?.setNoDelay(true);
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => leave(ws));
  ws.on('message', (raw) => {
    if (--ws.budget < 0) return ws.terminate();
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || !Object.hasOwn(handlers, m.t)) return;
    try { handlers[m.t](ws, m); } catch (e) { console.error('Mesaj hatası', m.t, e); }
  });
});

setInterval(() => { for (const ws of wss.clients) ws.budget = Math.min(300, ws.budget + 120); }, 1000).unref();
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
}, 20_000).unref();

// Sabit adımlı döngü; kısa takılmaları telafi eder, uzun olanları atlar
let next = performance.now();
function loop() {
  const now = performance.now(), dt = 1000 / TICK_RATE;
  if (now - next > 250) next = now;
  while (now >= next) {
    next += dt;
    for (const g of rooms.values()) {
      if (g.emptySince) { if (Date.now() - g.emptySince > EMPTY_TTL) rooms.delete(g.id); continue; }
      try { g.tick(); } catch (e) {
        console.error('Oda hatası', g.id, e);
        for (const p of g.humans()) { send(p.ws, { t: 'left' }); send(p.ws, { t: 'err', m: 'Oda bir hata yüzünden kapandı.' }); p.ws.game = p.ws.player = null; }
        rooms.delete(g.id);
      }
    }
  }
  setTimeout(loop, Math.max(1, next - performance.now()));
}
loop();

server.listen(PORT, () => console.log(`SUR hazır: http://localhost:${PORT}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => process.exit(0));
