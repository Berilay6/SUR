// HUD, skor tablosu, satın alma menüsü.
import { MODES, TEAM_NAMES, DIFFICULTIES } from '/shared/constants.js';
import { WEAPONS, EQUIPMENT, BUY_CATS } from '/shared/weapons.js';
import { areaName } from '/shared/map.js';
import { radarImage } from './world.js';

export const $ = (s) => document.querySelector(s);
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const text = (s, v) => { const e = typeof s === 'string' ? $(s) : s; if (e.textContent !== String(v)) e.textContent = v; };
const MK = 3, map = radarImage(MK), rctx = $('#radar').getContext('2d', { willReadFrequently: true });
let toastT, bannerT;

export function toast(m) { $('#toast').textContent = m; $('#toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('#toast').classList.remove('on'), 3200); }
export function banner(m, sub = '', cls = '', ms = 3500) { const b = $('#banner'); b.replaceChildren(m); if (sub) b.append(el('small', { textContent: sub })); b.className = `on ${cls}`; clearTimeout(bannerT); bannerT = setTimeout(() => { b.className = ''; }, ms); }

export function chatLine(name, cls, m) {
  const log = $('#chatlog'), d = name ? el('div', {}, el('b', { className: cls, textContent: name + ': ' }), m) : el('div', { className: 'sys', textContent: m });
  log.append(d); while (log.children.length > 7) log.firstChild.remove(); setTimeout(() => d.remove(), 14000);
}
const wname = (id) => WEAPONS[id]?.name || id;
export function killLine(a, v, e, mine, assist) {
  const d = el('div', { className: mine ? 'me' : '' });
  if (a && a !== v) d.append(el('span', { className: 't' + a.team, textContent: a.name })); if (assist) d.append(el('em', { textContent: '+ ' + assist.name }));
  d.append(el('em', { textContent: wname(e.w) })); if (e.hs) d.append(el('em', { className: 'hs', textContent: 'KAFA' }));
  d.append(el('span', { className: 't' + v.team, textContent: v.name })); $('#feed').append(d); while ($('#feed').children.length > 6) $('#feed').firstChild.remove(); setTimeout(() => d.remove(), 6000);
}
export function hurtFrom(angle) { const i = el('i'); i.style.transform = `rotate(${angle}rad)`; $('#dirs').append(i); i.animate([{ opacity: 1 }, { opacity: 0 }], 1100).onfinish = () => i.remove(); $('#hurtfx').animate([{ opacity: 0.75 }, { opacity: 0 }], 450); }
export function hitmark(head, kill) { const h = $('#hitmark'); h.style.color = kill ? '#ff5a48' : head ? '#ffd45c' : '#fff'; h.getAnimations().forEach((a) => a.cancel()); h.animate([{ opacity: 1, transform: 'scale(1.35)' }, { opacity: 1, transform: 'scale(1)', offset: 0.3 }, { opacity: 0 }], kill ? 450 : 260); }
export function blind(d) { $('#blind').getAnimations().forEach((a) => a.cancel()); $('#blind').animate([{ opacity: 1 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], d * 1000); }

const crossI = [...$('#cross').querySelectorAll('i')];
export function crosshair(show, gap, color) {
  const c = $('#cross'); c.style.display = show ? '' : 'none'; if (!show) return; c.style.color = color; const g = gap.toFixed(1);
  crossI[0].style.transform = `translateX(${g}px)`; crossI[1].style.transform = `translateX(${-g - 7}px)`; crossI[2].style.transform = `translateY(${g}px)`; crossI[3].style.transform = `translateY(${-g - 7}px)`;
}

const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function drawHud(G) {
  const { me, st, sim, now } = G, w = sim && WEAPONS[sim.inv[sim.cs]], teams = MODES[G.opts.mode].teams, bomb = st.bomb;
  $('#vitals').hidden = $('#ammo').hidden = !me.al;
  if (me.al) {
    text('#hp', me.hp); $('#hp').className = me.hp <= 25 ? 'low' : ''; text('#ar', me.ar + (me.he ? ' +kask' : '')); text('#money', G.opts.mode === 'bomb' ? `$${me.mo}${me.kt ? ' · imha kiti' : ''}` : '');
    const am = w?.mag ? sim.am[w.slot] : null; text('#mag', am ? am[0] : ''); text('#res', am ? (sim.inf ? '/ ∞' : `/ ${am[1]}`) : ''); text('#wname', w ? w.name + (sim.rl > 0 ? ' (dolduruluyor)' : '') : '');
    const key = sim.inv.join() + sim.cs; if (G.slotKey !== key) { G.slotKey = key; $('#slots').replaceChildren(...sim.inv.map((id, i) => id && el('div', { className: i === sim.cs ? 'on' : '', textContent: `${WEAPONS[id].name}  ${i + 1}` })).filter(Boolean)); }
  }
  const planted = bomb?.st === 'planted'; $('#clock').className = planted ? 'bomb' : ''; text('#clock', planted ? 'BOMBA' : st.end > 0 && st.ph !== 'over' ? mmss(st.end - now) : st.ph === 'over' ? 'Bitti' : '');
  text('#scT', teams ? st.sc[1] : ''); text('#scCT', teams ? st.sc[2] : '');
  const mine = G.board.get(G.id);
  text('#round', st.ph === 'warmup' ? ([1, 2].every((t) => [...G.board.values()].some((p) => p.team === t)) ? 'Isınma' : 'Rakip bekleniyor') : st.ph === 'freeze' ? `Raunt ${st.rd} · alım süresi` : bomb ? `Raunt ${st.rd} · ilk ${st.max}` : G.opts.mode === 'gungame' ? `Seviye ${Math.min(me.lv + 1, st.len)}/${st.len}` : teams ? '' : `Skorun ${mine?.score ?? 0}`);
  let hint = '';
  if (me.al && !me.ac) {
    if (G.myTeam === 1 && sim?.inv[6] && G.site && st.ph === 'live') hint = 'Bombayı kurmak için E tuşunu basılı tut'; else if (G.myTeam === 2 && planted && Math.hypot(sim.x - bomb.x, sim.z - bomb.z) < 1.7) hint = 'İmha etmek için E tuşunu basılı tut';
    else if (me.bu && G.opts.mode === 'bomb' && st.ph === 'freeze') hint = 'Satın almak için B'; else if (G.nearDrop) hint = `${wname(G.nearDrop)} almak için E`;
  } else if (!me.al && G.myTeam !== 3 && me.rs > now) hint = `Yeniden doğuş: ${Math.max(0, me.rs - now).toFixed(1)}`;
  text('#hint', hint);
  $('#action').classList.toggle('on', !!me.ac); if (me.ac) { text($('#action span'), me.ac[0] === 'plant' ? 'Bomba kuruluyor' : 'İmha ediliyor'); $('#action i').style.width = `${Math.min(100, (now - me.ac[1]) / me.ac[2] * 100)}%`; }
  text('#spec', !me.al && G.specName ? `İzleniyor: ${G.specName} (değiştirmek için tıkla)` : ''); text('#net', `${Math.round(G.rtt)} ms · ${G.fps} FPS`);
  const v = G.viewer; if (v) text('#area', areaName(v.x, v.z));
}
export function drawRadar(G) {
  const v = G.viewer, g = rctx, k = 2.6; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 200, 200); if (!v) return;
  g.save(); g.beginPath(); g.arc(100, 100, 100, 0, 7); g.clip(); g.translate(100, 100); g.rotate(v.yaw); g.scale(k, k); g.translate(-v.x, -v.z); g.drawImage(map, 0, 0, map.width / MK, map.height / MK);
  const dot = (x, z, c, yaw, r = 1.5) => { g.fillStyle = c; g.beginPath(); if (yaw === undefined) g.arc(x, z, r, 0, 7); else { const s = -Math.sin(yaw), q = -Math.cos(yaw); g.moveTo(x + s * 2.8, z + q * 2.8); g.arc(x, z, r, Math.atan2(q, s) + 0.7, Math.atan2(q, s) - 0.7); } g.fill(); };
  for (const p of G.remote.values()) { if (p.gone) continue; if (G.isMate(p.id)) dot(p.x, p.z, p.flags & 32 ? '#ffb03a' : '#8fe0a0', p.yaw); else if (G.now - p.shotT < 1.6) dot(p.x, p.z, '#ff4d3a'); }
  const b = G.st.bomb; if (b && ((b.st === 'dropped' && G.myTeam === 1) || b.st === 'planted')) dot(b.x, b.z, G.now % 0.6 < 0.3 ? '#ff3b26' : '#ffb03a', undefined, 1.9);
  dot(v.x, v.z, '#ffffff', v.yaw); g.restore();
}

export function drawBoard(G) {
  const rows = [...G.board.values()].filter((p) => p.team !== 3).sort((a, b) => b.score - a.score || b.k - a.k || a.d - b.d), teams = MODES[G.opts.mode].teams;
  const table = (list, title, cls) => el('table', {}, el('tr', {}, ...[title, 'Öldürme', 'Asist', 'Ölüm', G.opts.mode === 'gungame' ? 'Seviye' : 'Skor', 'Ping'].map((t, i) => el('th', { textContent: t, className: i ? '' : cls }))),
    ...list.map((p) => el('tr', { className: `${p.id === G.id ? 'me' : ''} ${p.alive ? '' : 'dead'}` }, ...[p.name, p.k, p.a, p.d, p.score, p.bot ? 'BOT' : p.ping].map((t) => el('td', { textContent: t })))));
  $('#board').replaceChildren(el('h2', { textContent: `${G.opts.name} · ${MODES[G.opts.mode].name}` }), el('p', { textContent: `Oda kodu ${G.room} · Botlar: ${DIFFICULTIES[G.opts.difficulty]}`, style: 'color:var(--dim);margin:.3rem 0 1rem' }),
    ...(teams ? [1, 2].map((t) => table(rows.filter((p) => p.team === t), `${TEAM_NAMES[t]} (${G.st.sc[t]})`, 't' + t)) : [table(rows, 'Oyuncu', '')]));
}

export function drawBuy(G, buy) {
  const free = G.opts.mode !== 'bomb', s = G.sim, me = G.me, root = $('#buy'); let n = 0;
  const cats = BUY_CATS.map((cat) => {
    const items = [...Object.entries(WEAPONS), ...Object.entries(EQUIPMENT)].filter(([, w]) => w.cat === cat && (free ? w.mag : !w.side || w.side === G.myTeam)); if (!items.length) return null;
    return el('div', {}, el('h3', { textContent: cat }), ...items.map(([id, w]) => {
      const price = id === 'helmet' && me.ar >= 100 ? 350 : w.price, own = w.slot !== undefined ? s?.inv[w.slot] === id : id === 'kit' ? me.kt : id === 'kevlar' ? me.ar >= 100 : me.he && me.ar >= 100;
      const b = el('button', { className: own ? 'own' : '', disabled: !me.bu || !!own || (!free && me.mo < price) }, w.name, el('span', { textContent: free ? 'Bedava' : `$${price}` })); b.onclick = () => buy(id); n++; return b;
    }));
  }).filter(Boolean);
  root.replaceChildren(el('div', { className: 'row' }, el('h2', { textContent: free ? 'Silah seç' : `Satın al · $${me.mo}` }), el('span', { textContent: me.bu ? 'Kapatmak için B' : 'Alım süresi bitti', style: 'color:var(--dim)' })), el('div', { className: 'cats' }, ...cats));
}
