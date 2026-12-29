// HUD, skor tablosu, satın alma menüsü, öldürme ve hasar bildirimleri.
import { MODES, TEAM_NAMES, DIFFICULTIES } from '/shared/constants.js';
import { WEAPONS, EQUIPMENT, BUY_CATS } from '/shared/weapons.js';
import { areaName } from '/shared/map.js';
import { radarImage } from './world.js';
import { settings, drawCross } from './settings.js';
import { icon, UI } from './profiles.js';

export const $ = (s) => document.querySelector(s);
export const el = (tag, props = {}, ...kids) => { const { style, ...rest } = props, e = Object.assign(document.createElement(tag), rest); if (style) e.style.cssText = style; e.append(...kids); return e; };
/** Yalnız koddaki sabit simgeler için; oyuncu metni buraya verilmez. */
export const svg = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstChild; };
const text = (s, v) => { const e = typeof s === 'string' ? $(s) : s; if (e.textContent !== String(v)) e.textContent = v; };
const MK = 4, map = radarImage(MK), rctx = $('#radar').getContext('2d', { willReadFrequently: true });
let toastT, bannerT;

export function applyHud() { const r = document.documentElement.style; r.setProperty('--hs', settings.hudScale); r.setProperty('--hud', settings.hudColor); r.setProperty('--rs', settings.radarSize); $('#chatlog').hidden = !settings.chatOn; $('#net').hidden = !settings.showNet; }
export function toast(m) { $('#toast').textContent = m; $('#toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('#toast').classList.remove('on'), 3200); }
export function banner(m, sub = '', cls = '', ms = 3500) { const b = $('#banner'); b.replaceChildren(m); if (sub) b.append(el('small', { textContent: sub })); b.className = `on ${cls}`; clearTimeout(bannerT); bannerT = setTimeout(() => { b.className = ''; }, ms); }
export function chatLine(name, cls, m) { const log = $('#chatlog'), d = name ? el('div', {}, el('b', { className: cls, textContent: name + ': ' }), m) : el('div', { className: 'sys', textContent: m }); log.append(d); while (log.children.length > 7) log.firstChild.remove(); setTimeout(() => d.remove(), 14000); }
const wname = (id) => WEAPONS[id]?.name || id;

export function killLine(a, v, e, mine, assist) {
  const d = el('div', { className: mine ? 'me' : '' }); if (a && a !== v) d.append(el('span', { className: 't' + a.team, textContent: a.name })); if (assist) d.append(el('em', { textContent: '+ ' }, el('span', { className: 't' + assist.team, textContent: assist.name })));
  const w = svg(icon(e.w)); w.setAttribute('aria-label', wname(e.w)); d.append(w); if (e.hs) d.append(svg(UI.head)); d.append(el('span', { className: 't' + v.team, textContent: v.name }));
  $('#feed').append(d); while ($('#feed').children.length > 6) $('#feed').firstChild.remove(); setTimeout(() => d.remove(), 6500);
}
export function hurtFrom(angle) { const i = el('i'); i.style.transform = `rotate(${angle}rad)`; $('#dirs').append(i); i.animate([{ opacity: 0.95 }, { opacity: 0 }], 1300).onfinish = () => i.remove(); $('#hurtfx').animate([{ opacity: 0.8 }, { opacity: 0 }], 500); }
let hitUntil = 0;
export function hitmark(head, kill) { hitUntil = performance.now() + 160; if (!settings.hitmarker) return; const h = $('#hitmark'); h.style.color = kill ? '#ff4a36' : head ? '#ffcf4d' : '#fff'; h.getAnimations().forEach((a) => a.cancel()); h.animate([{ opacity: 1, transform: 'scale(1.5)' }, { opacity: 1, transform: 'scale(1)', offset: 0.3 }, { opacity: 0, transform: 'scale(1)' }], kill ? 480 : 280); }
export function blind(d) { $('#blind').getAnimations().forEach((a) => a.cancel()); $('#blind').animate([{ opacity: 1 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], d * 1000); }

const X = $('#cross'), xg = X.getContext('2d', { willReadFrequently: true });
export function crosshair(show, extra) { const r = devicePixelRatio || 1, n = Math.round(240 * r); if (X.width !== n) X.width = X.height = n; xg.setTransform(1, 0, 0, 1, 0, 0); xg.clearRect(0, 0, n, n); if (!show) return; xg.setTransform(r, 0, 0, r, 0, 0); drawCross(xg, 120, 120, Math.min(80, extra), settings.chHitColor && performance.now() < hitUntil ? '#ff3b26' : undefined); }

// --- Hasar sayıları: vurulan noktada doğar, yukarı süzülür ---
let nums = [];
export function damageNumber(id, pos, d, head, kill) {
  if (!settings.dmgNum) return; const now = performance.now(), last = settings.dmgNum === 2 && nums.findLast((n) => n.id === id && now - n.t < 1100);
  if (last) { last.sum += d; last.t = now; last.pos = pos; last.head ||= head; last.kill ||= kill; fill(last); return; }
  const n = { id, pos, sum: d, head, kill, t: now, dx: (Math.random() - 0.5) * 46, e: el('b') }; fill(n); $('#nums').append(n.e); nums.push(n); if (nums.length > 14) nums.shift().e.remove();
}
const fill = (n) => { n.e.className = `${n.head ? 'hs' : ''} ${n.kill ? 'kill' : ''}`; n.e.replaceChildren(...(n.head ? [svg(UI.head)] : []), String(n.sum)); };
export function updateNumbers(project) {
  const now = performance.now(); nums = nums.filter((n) => { const k = (now - n.t) / 1100; if (k >= 1) { n.e.remove(); return false; } const p = project(n.pos); n.e.style.opacity = p ? Math.min(1, (1 - k) * 2.2) : 0; if (p) n.e.style.transform = `translate(${(p[0] + n.dx).toFixed(1)}px, ${(p[1] - 34 - k * 46).toFixed(1)}px) translate(-50%, -50%) scale(${1 + Math.max(0, 0.12 - k) * 4})`; return true; });
}
// --- Öldürme kartı ---
let streak = [], streakT = 0;
export function resetStreak() { streak = []; }
export function killCard(name, weapon, head) {
  const now = performance.now(); if (now - streakT > 9000) streak = []; streakT = now; streak.push(head); if (!settings.killCard) return; const c = $('#killcard'), multi = ['', '', 'İki öldürme', 'Üç öldürme', 'Dört öldürme', 'Beş öldürme'][Math.min(5, streak.length)];
  c.className = head ? 'hs' : ''; c.replaceChildren(el('div', { className: 'icons' }, ...streak.slice(-5).map((h) => el('span', { className: h ? 'hs' : '' }, svg(h ? UI.head : UI.skull)))), el('b', { textContent: head ? 'Kafadan vuruş' : 'Öldürme' }), el('small', {}, name, multi ? ` · ${multi}` : ''));
  c.getAnimations().forEach((a) => a.cancel()); c.animate([{ opacity: 0, transform: 'translateX(-50%) scale(1.45)' }, { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: 0.07 }, { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: 0.8 }, { opacity: 0, transform: 'translateX(-50%) scale(1)' }], { duration: 2400, easing: 'ease-out' });
}
// --- Hasar raporu ---
export function hideReport() { $('#report').className = ''; }
export function report(G, rows, death) {
  if (!settings.deathReport || !(rows.length || death?.by)) return; const r = $('#report'), who = (id) => G.board.get(id)?.name || 'Ayrılan oyuncu', bar = (d, h, c) => el('i', { style: `--v:${Math.min(100, d)}%;--c:${c}`, textContent: d ? `${d} (${h} isabet)` : '0' });
  const head = death ? el('div', { className: 'rh' }, death.by ? who(death.by) : 'Kendini öldürdün', svg(icon(death.w)), ...(death.hs ? [el('div', { className: 'hsx' }, svg(UI.head), ' Kafadan vuruldun')] : []), ...(death.by ? [el('span', { textContent: `Kalan canı ${death.hp}` })] : [])) : el('div', { className: 'rh' }, 'Raunt hasar raporu');
  r.replaceChildren(head, ...(rows.length ? [el('div', { className: 'rr h' }, el('b', { textContent: 'Rakip' }), el('div', { textContent: 'Verdiğin' }), el('div', { textContent: 'Aldığın' }))] : []), ...rows.map(([id, g, gh, t, th]) => el('div', { className: 'rr' }, el('b', { textContent: who(id) }), bar(g, gh, '#5f9a3f'), bar(t, th, '#a93426')))); r.className = death ? 'on' : 'on side'; clearTimeout(report.t); if (!death) report.t = setTimeout(hideReport, 6500);
}

const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
let vKey = '', aKey = '', mKey = '';
function avatars(G) {
  const teams = MODES[G.opts.mode].teams, ps = [...G.board.values()].filter((p) => p.team !== 3), key = ps.map((p) => p.id + p.name + p.team + p.alive + (teams ? '' : p.score)).join() + G.id; if (key === aKey) return; aKey = key; // yalnız değişince çiz
  const av = (p, c) => el('div', { className: `${p.alive ? '' : 'dead'} ${p.id === G.id ? 'me' : ''}`, style: `--c:${c}` }, p.alive || !teams ? (teams ? p.name.replace('BOT ', '').slice(0, 2) : String(p.score)) : svg(UI.skull), el('small', { textContent: p.name.replace('BOT ', '') }));
  if (teams) { $('#avT').replaceChildren(...ps.filter((p) => p.team === 1).map((p) => av(p, 'var(--t1)'))); $('#avCT').replaceChildren(...ps.filter((p) => p.team === 2).map((p) => av(p, 'var(--t2)'))); }
  else { const top = ps.sort((a, b) => b.score - a.score || a.d - b.d); $('#avT').replaceChildren(...top.slice(0, 3).map((p) => av({ ...p, alive: 1 }, 'var(--gold)'))); $('#avCT').replaceChildren(...top.filter((p) => p.id === G.id).map((p) => av({ ...p, alive: 1 }, '#fff'))); }
}
export function drawHud(G) {
  const { me, st, sim, now } = G, w = sim && WEAPONS[sim.inv[sim.cs]], teams = MODES[G.opts.mode].teams, bomb = st.bomb; $('#vitals').hidden = $('#ammo').hidden = !me.al;
  if (me.al) {
    const vk = [me.hp, me.ar, me.he].join(); if (vk !== vKey) { vKey = vk; const cell = (ic, v, low) => el('div', { className: low ? 'low' : '' }, svg(ic), el('b', { textContent: v }), el('i', { style: `--v:${v}%` })); $('#vitals').replaceChildren(cell(UI.hp, me.hp, me.hp <= 25), cell(me.he ? UI.helmet : UI.armor, me.ar)); }
    const am = w?.mag ? sim.am[w.slot] : null; text('#mag', am ? am[0] : ''); $('#mag').className = am && am[0] <= w.mag * 0.2 ? 'low' : ''; text('#res', am ? (sim.rl > 0 ? 'dolduruluyor' : sim.inf ? '/ ∞' : `/ ${am[1]}`) : '');
    const key = sim.inv.join() + sim.cs; if (G.slotKey !== key) { G.slotKey = key; $('#slots').replaceChildren(...sim.inv.map((id, i) => id && el('div', { className: i === sim.cs ? 'on' : '', title: WEAPONS[id].name }, svg(icon(id)), el('small', { textContent: i + 1 }))).filter(Boolean)); }
  }
  const mk = G.opts.mode === 'bomb' && G.myTeam !== 3 ? me.mo + '|' + me.kt : ''; if (mk !== mKey) { mKey = mk; $('#money').replaceChildren(...(mk ? [`$${me.mo}`, ...(me.kt ? [svg(UI.kit)] : [])] : [])); }
  const planted = bomb?.st === 'planted'; $('#clock').className = planted ? 'bomb' : ''; text('#clock', planted ? 'C4' : st.end > 0 && st.ph !== 'over' ? mmss(st.end - now) : st.ph === 'over' ? 'Bitti' : ''); text('#scT', teams ? st.sc[1] : ''); text('#scCT', teams ? st.sc[2] : ''); avatars(G);
  text('#round', st.ph === 'warmup' ? ([1, 2].every((t) => [...G.board.values()].some((p) => p.team === t)) ? 'Isınma' : 'Rakip bekleniyor') : st.ph === 'freeze' ? `Raunt ${st.rd} · alım` : bomb ? `Raunt ${st.rd} · ilk ${st.max}` : G.opts.mode === 'gungame' ? `Seviye ${Math.min((me.lv || 0) + 1, st.len)}/${st.len}` : MODES[G.opts.mode].name);
  let hint = ''; const K = (k) => keyName(settings.binds[k]);
  if (me.al && !me.ac) {
    if (G.myTeam === 1 && sim?.inv[6] && G.site && st.ph === 'live') hint = `Bombayı kurmak için ${K('use')} tuşunu basılı tut`; else if (G.myTeam === 2 && planted && Math.hypot(sim.x - bomb.x, sim.z - bomb.z) < 1.7) hint = `İmha etmek için ${K('use')} tuşunu basılı tut`;
    else if (me.bu && G.opts.mode === 'bomb' && st.ph === 'freeze') hint = `Satın almak için ${K('buy')}`; else if (G.nearDrop) hint = `${wname(G.nearDrop)} almak için ${K('use')}`;
  } else if (!me.al && G.myTeam !== 3 && me.rs > now) hint = `Yeniden doğuş: ${(me.rs - now).toFixed(1)}`;
  text('#hint', hint); $('#action').classList.toggle('on', !!me.ac); if (me.ac) { text($('#action span'), me.ac[0] === 'plant' ? 'Bomba kuruluyor' : 'İmha ediliyor'); $('#action i').style.width = `${Math.min(100, (now - me.ac[1]) / me.ac[2] * 100)}%`; }
  text('#spec', !me.al && G.specName ? `İzleniyor: ${G.specName} (değiştirmek için tıkla)` : ''); text('#net', `${Math.round(G.rtt)} ms · ${G.fps} FPS`); const v = G.viewer; if (v) text('#area', areaName(v.x, v.z));
}
export function drawRadar(G) {
  const v = G.viewer, g = rctx, S = 440, h = S / 2, k = 5.4 * settings.radarZoom, rot = settings.radarRotate ? v?.yaw : 0; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); if (!v) return; g.translate(h, h); g.rotate(rot); g.scale(k, k); g.translate(-v.x, -v.z); g.drawImage(map, 0, 0, map.width / MK, map.height / MK);
  const q = 1 / settings.radarZoom, letter = (n, x, z) => { g.save(); g.translate(x, z); g.rotate(-rot); g.fillStyle = '#fff'; g.font = `700 ${7 * q}px "Saira Semi Condensed", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 0, 0); g.restore(); }; for (const [n, s] of Object.entries(G.sites)) letter(n, (s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2);
  const dot = (x, z, c, yaw, r = 1.5) => { r *= q; g.fillStyle = c; g.strokeStyle = '#000'; g.lineWidth = 0.35 * q; g.beginPath(); if (yaw === undefined) g.arc(x, z, r, 0, 7); else { const s = -Math.sin(yaw), t = -Math.cos(yaw), a = Math.atan2(t, s); g.moveTo(x + s * 2.7 * q, z + t * 2.7 * q); g.arc(x, z, r, a + 0.75, a - 0.75 + Math.PI * 2); g.closePath(); } g.stroke(); g.fill(); };
  if (v.fov) { g.fillStyle = '#ffffff1f'; const a = Math.atan2(-Math.cos(v.yaw), -Math.sin(v.yaw)); g.beginPath(); g.moveTo(v.x, v.z); g.arc(v.x, v.z, 60, a - 0.75, a + 0.75); g.fill(); }
  for (const p of G.remote.values()) { if (p.gone) continue; if (G.isMate(p.id)) dot(p.x, p.z, p.flags & 32 ? '#ff9a2a' : G.myTeam === 1 ? '#f1cf7b' : '#8cc8ff', p.yaw); else if (G.now - p.shotT < 1.6) dot(p.x, p.z, '#ff3a28'); }
  const b = G.st.bomb; if (b && ((b.st === 'dropped' && G.myTeam === 1) || b.st === 'planted')) dot(b.x, b.z, G.now % 0.6 < 0.3 ? '#ff3b26' : '#ffb03a', undefined, 1.9); dot(v.x, v.z, '#fff', v.yaw);
}

export function drawBoard(G) {
  const rows = [...G.board.values()].filter((p) => p.team !== 3).sort((a, b) => b.score - a.score || b.k - a.k || a.d - b.d), teams = MODES[G.opts.mode].teams, bomb = G.opts.mode === 'bomb', rounds = Math.max(1, (G.st.rd || 1) - (G.st.ph === 'freeze' ? 1 : 0));
  const heads = ['Oyuncu', 'Öldürme', 'Asist', 'Ölüm', 'Kafa %', bomb ? 'Raunt hasarı' : 'Hasar', G.opts.mode === 'gungame' ? 'Seviye' : 'Skor', 'Ping'];
  const table = (list) => el('table', {}, el('tr', {}, ...heads.map((t) => el('th', { textContent: t }))), ...list.map((p) => el('tr', { className: `${p.id === G.id ? 'me' : ''} ${p.alive ? '' : 'dead'}` }, ...[p.name, p.k, p.a, p.d, p.k ? Math.round(p.hs / p.k * 100) : 0, bomb ? Math.round(p.dmg / rounds) : p.dmg, p.score, p.bot ? 'BOT' : p.ping].map((t) => el('td', { textContent: t })))));
  $('#board').replaceChildren(el('div', { className: 'bh' }, el('h2', { textContent: MODES[G.opts.mode].name }), el('span', { textContent: `Surkapı · ${G.opts.name}` }), el('span', { textContent: `Oda kodu ${G.room} · Botlar: ${DIFFICULTIES[G.opts.difficulty]}` })),
    ...(teams ? [1, 2].map((t) => el('div', { className: 'tm' }, el('div', { className: 'big t' + t }, String(G.st.sc[t]), el('small', { textContent: TEAM_NAMES[t] })), table(rows.filter((p) => p.team === t)))) : [el('div', { className: 'tm solo' }, table(rows))]));
}

let hover = null;
function stats(id) {
  const w = WEAPONS[id]; if (!w?.mag) return id && (w || EQUIPMENT[id]) ? [el('b', { textContent: (w || EQUIPMENT[id]).name })] : [el('span', { textContent: 'Ayrıntı için bir silahın üzerine gel', style: 'color:var(--dim)' })]; const bar = (n, v) => el('div', { className: 'bar' }, n, el('i', { style: `--v:${Math.max(4, Math.min(100, v))}%` }));
  return [el('b', { textContent: `${w.name} · ${w.mag} mermi` }), bar('Hasar', w.dmg * Math.min(w.pellets, 4) / 1.15), bar('Atış hızı', w.rpm / 9), bar('Zırh delme', w.ap * 100), bar('İsabet', 100 - (w.zoomSp ?? w.sp) * 2200)];
}
export function drawBuy(G, buy) {
  const free = G.opts.mode !== 'bomb', s = G.sim, me = G.me, info = el('div', { className: 'info' }, ...stats(hover)); const show = (id) => { hover = id; info.replaceChildren(...stats(id)); };
  const cats = BUY_CATS.map((cat) => {
    const items = [...Object.entries(WEAPONS), ...Object.entries(EQUIPMENT)].filter(([, w]) => w.cat === cat && (free ? w.mag : !w.side || w.side === G.myTeam)); if (!items.length) return null;
    return el('div', {}, el('h3', { textContent: cat }), ...items.map(([id, w]) => {
      const price = id === 'helmet' && me.ar >= 100 ? 350 : w.price, own = w.slot !== undefined ? s?.inv[w.slot] === id : id === 'kit' ? me.kt : id === 'kevlar' ? me.ar >= 100 : me.he && me.ar >= 100;
      const b = el('button', { className: own ? 'own' : '', disabled: !me.bu || !!own || (!free && me.mo < price) }, el('div', { className: 'pic' }, svg(w.slot !== undefined ? icon(id) : id === 'kit' ? UI.kit : id === 'helmet' ? UI.helmet : UI.armor)), el('b', { textContent: w.name }), el('span', { textContent: free ? '' : `$${price}` })); b.onclick = () => buy(id); b.onmouseenter = () => show(id); b.onfocus = () => show(id); return b;
    }));
  }).filter(Boolean);
  $('#buy').replaceChildren(el('div', { className: 'row' }, el('h2', { textContent: free ? 'Silah seç' : `Satın al · $${me.mo}` }), el('span', { textContent: me.bu ? `Kapatmak için ${keyName(settings.binds.buy)}` : 'Alım süresi bitti', style: 'color:var(--dim)' })), el('div', { className: 'cats' }, ...cats), info);
}
const KN = { Space: 'Boşluk', ShiftLeft: 'Sol Shift', ShiftRight: 'Sağ Shift', ControlLeft: 'Sol Ctrl', ControlRight: 'Sağ Ctrl', AltLeft: 'Sol Alt', AltRight: 'Sağ Alt', Mouse0: 'Sol tık', Mouse1: 'Orta tık', Mouse2: 'Sağ tık', Mouse3: 'Yan tuş 1', Mouse4: 'Yan tuş 2', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Tab: 'Tab', CapsLock: 'Caps Lock' };
export const keyName = (c) => KN[c] || (c ? c.replace(/^(Key|Digit|Numpad)/, '') : 'Boş');
