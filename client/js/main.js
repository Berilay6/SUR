// Menü akışı, ayar ekranı, klavye/fare girdisi ve panel yönetimi.
import { B, MODES, DIFFICULTIES } from '/shared/constants.js';
import { net } from './net.js';
import { settings, save, DEF, TABS, BINDS, PRESETS, CROSS_PRESETS, crossCode, loadCross, drawCross } from './settings.js';
import { initAudio, setVolume, play } from './audio.js';
import { G, input, enter, leave, onSnapshot, mouse, cycleSpec, applyVideo } from './game.js';
import { $, el, svg, toast, chatLine, drawBoard, drawBuy, applyHud, keyName } from './hud.js';
import { icon } from './profiles.js';

const show = (id, v) => { $(id).hidden = !v; }, isOpen = (id) => !$(id).hidden, view = $('#view');

// --- Ana menü ---
$('#name').value = settings.name ||= 'Oyuncu' + Math.floor(100 + Math.random() * 900);
$('#name').onchange = () => { settings.name = $('#name').value.trim() || settings.name; $('#name').value = settings.name; save(); net.send({ t: 'hello', name: settings.name }); };
const tabBtns = [...document.querySelectorAll('[data-tab]')]; for (const b of tabBtns) b.onclick = () => { for (const q of tabBtns) { q.setAttribute('aria-pressed', q === b); show('#tab-' + q.dataset.tab, q === b); } if (b.dataset.tab === 'help') help(); };
const help = () => $('#helpkeys').replaceChildren(...Object.entries(BINDS).filter(([k]) => !/^s\d/.test(k)).flatMap(([k, [n]]) => [el('dt', { textContent: keyName(settings.binds[k]) }), el('dd', { textContent: n })]), el('dt', { textContent: '1–7, tekerlek' }), el('dd', { textContent: 'Silah seç' }));
const ART = { bomb: ['bomb', '#6d4a22'], dm: ['ak47', '#5c2a22'], tdm: ['m4a1', '#26465e'], gungame: ['deagle', '#4b4d26'] }, SHORT = { bomb: '5v5, raunt ve ekonomi', dm: 'Herkes tek, süreli', tdm: 'İki takım, süreli', gungame: 'Her öldürme yeni silah' };
$('#quick').append(...Object.entries(MODES).map(([k, m]) => { const b = el('button', { type: 'button', style: `--c:${ART[k][1]}` }, svg(icon(ART[k][0])), el('b', { textContent: m.name }), el('small', { textContent: SHORT[k] })); b.onclick = () => start({ t: 'quick', mode: k }); return b; }));

const radio = (name, value, checked, ...kids) => el('label', {}, el('input', { type: 'radio', name, value, checked }), ...kids);
$('#modes').append(...Object.entries(MODES).map(([k, m], i) => radio('mode', k, !i, el('b', { textContent: m.name }), el('small', { textContent: m.desc })))); $('#diffs').append(...DIFFICULTIES.map((d, i) => radio('difficulty', i, i === 1, d)));
const form = $('#create');
function syncForm() { const m = MODES[form.elements.mode.value]; $('#limitlabel').textContent = m.limit.label; form.elements.limit.replaceChildren(...m.limit.values.map((v) => el('option', { value: v, textContent: v, selected: v === m.limit.def }))); form.elements.fill.max = m.maxPlayers; form.elements.fill.value = m.maxPlayers; fillText(); }
const fillText = () => { const v = +form.elements.fill.value; $('#fillout').textContent = v ? v : 'bot yok'; }; $('#modes').onchange = syncForm; form.elements.fill.oninput = fillText; syncForm();
form.onsubmit = (e) => { e.preventDefault(); const f = form.elements; start({ t: 'create', opts: { name: f.rname.value, mode: f.mode.value, difficulty: +f.difficulty.value, limit: +f.limit.value, fill: +f.fill.value, priv: f.priv.checked } }); };
$('#codeform').onsubmit = (e) => { e.preventDefault(); if ($('#code').value.trim()) start({ t: 'join', id: $('#code').value.trim() }); };
function start(m) { initAudio(); if (!net.open) return toast('Sunucuya bağlanılıyor, birazdan tekrar dene.'); settings.name = $('#name').value.trim() || settings.name; save(); net.send({ t: 'hello', name: settings.name }); net.send(m); }
function drawRooms(list) { $('#rooms').replaceChildren(...(list.length ? list.map((r) => { const b = el('button', { type: 'button' }, el('b', { textContent: r.name }), el('span', { textContent: MODES[r.mode].name }), el('span', { textContent: `Bot: ${DIFFICULTIES[r.diff]}` }), el('span', { textContent: `${r.n}/${r.max}` })); b.onclick = () => start({ t: 'join', id: r.id }); return b; }) : [el('p', { textContent: 'Açık oda yok. Bir mod seç, oda senin için kurulsun.' })])); }
setInterval(() => { if (!G.active) net.send({ t: 'list' }); }, 2500);

// --- Sunucu mesajları ---
// Davet bağlantısı: kod hazır gelir, oyuncu adını yazıp katılır
const invited = new URLSearchParams(location.search).get('oda'); if (invited) { $('#code').value = invited.slice(0, 5).toUpperCase(); $('#codeform button').className = 'main'; $('#codeform button').textContent = 'Davete katıl'; $('#name').select(); }
net.on('open', () => net.send({ t: 'hello', name: settings.name })); net.on('close', () => { if (G.active) { toMenu(); toast('Bağlantı koptu. Yeniden bağlanılıyor.'); } else drawRooms([]); });
net.on('rooms', (m) => drawRooms(m.list)); net.on('err', (m) => toast(m.m)); net.on('left', toMenu); net.on('s', (m) => { onSnapshot(m); if (isOpen('#buy')) refreshBuy(); });
net.on('chat', (m) => { if (m.sys) return chatLine('', '', m.m); const p = G.board.get(m.id); chatLine(p?.name || '?', 't' + p?.team, m.m); });
net.on('bought', (m) => { if (!m.ok) toast('Bu alınamadı.'); else { play('switch'); if (settings.autoBuyClose && isOpen('#buy')) toggleBuy(); } });
net.on('welcome', (m) => { enter(m); show('#menu', false); show('#hud', true); history.replaceState(null, '', `?oda=${m.room}`); if (MODES[m.opts.mode].teams) pickTeam(); else { net.send({ t: 'team', team: 0 }); lock(); } });
function pickTeam() { for (const t of [1, 2]) { const l = [...G.board.values()].filter((p) => p.team === t); $(`#teampick [data-team="${t}"] em`).textContent = `${l.filter((p) => !p.bot).length} oyuncu, ${l.filter((p) => p.bot).length} bot`; } show('#teampick', true); }
function toMenu() { leave(); input.on = false; for (const p of ['#pause', '#teampick', '#buy', '#board', '#settings', '#hud']) show(p, false); closeChat(); show('#menu', true); history.replaceState(null, '', location.pathname); if (document.pointerLockElement) document.exitPointerLock(); net.send({ t: 'list' }); }

// --- Paneller ve fare kilidi ---
async function lock() {
  initAudio(); const fail = () => { if (G.active && !document.pointerLockElement && !isOpen('#teampick')) show('#pause', true); };
  try { await view.requestPointerLock(settings.rawMouse ? { unadjustedMovement: true } : undefined); } catch (e) { if (e?.name !== 'NotSupportedError') return fail(); try { await view.requestPointerLock(); } catch { fail(); } }
}
document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === view; input.on = on; input.keys = 0; if (on) { for (const p of ['#pause', '#buy', '#settings']) show(p, false); } else if (G.active && !isOpen('#buy') && !isOpen('#teampick') && $('#chatin').hidden) show('#pause', true); });
$('#resume').onclick = lock; view.onclick = () => { if (G.active && !document.pointerLockElement && !isOpen('#teampick') && !isOpen('#settings')) lock(); };
$('#teampick').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; net.send({ t: 'team', team: +b.dataset.team }); show('#teampick', false); lock(); };
$('#switch').onclick = () => { if (!MODES[G.opts.mode].teams) return toast('Bu modda takım yok.'); show('#pause', false); pickTeam(); }; $('#quit').onclick = () => net.send({ t: 'leave' });
$('#invite').onclick = async () => { const url = `${location.origin}/?oda=${G.room}`; try { await navigator.clipboard.writeText(url); toast('Davet bağlantısı kopyalandı.'); } catch { toast(url); } };
G.showBoard = (v) => { if (v) drawBoard(G); show('#board', v); };
let buyKey = ''; function refreshBuy() { const k = JSON.stringify([G.me.mo, G.me.bu, G.me.ar, G.me.he, G.me.kt, G.sim?.inv]); if (k !== buyKey) { buyKey = k; drawBuy(G, (id) => net.send({ t: 'buy', id })); } }
function toggleBuy() { if (isOpen('#buy')) { show('#buy', false); lock(); return; } if (!G.me.bu) return toast(G.opts.mode === 'gungame' ? 'Bu modda silahlar sırayla gelir.' : 'Şu an satın alamazsın.'); buyKey = ''; refreshBuy(); show('#buy', true); document.exitPointerLock(); }

// --- Ayar ekranı ---
let tab = TABS[0], waiting = null, prevRaf = 0;
function changed(key) { if (tab.id === 'video' && key !== 'quality' && key in PRESETS[0]) { settings.quality = 3; } save(); applyHud(); setVolume(); if (tab.id === 'video') applyVideo(); }
function openSettings() { show('#settings', true); renderSettings(); }
function row(it) {
  if (it.type === 'binds') return el('div', { className: 'binds' }, ...Object.entries(BINDS).map(([k, [n]]) => { const b = el('button', { type: 'button', textContent: keyName(settings.binds[k]) }); b.onclick = () => { if (waiting) renderSettings(); waiting = k; b.className = 'wait'; b.textContent = 'Tuşa bas'; }; return el('label', {}, n, b); }));
  const id = 'o-' + it.key, name = el('label', { htmlFor: id }, it.label, ...(it.tip ? [el('small', { textContent: it.tip })] : [])), v = settings[it.key]; let i, o = '';
  if (it.type === 'range') { o = el('output', { textContent: it.fmt(v) }); i = el('input', { id, type: 'range', min: it.min, max: it.max, step: it.step }); i.value = v; i.oninput = () => { settings[it.key] = +i.value; o.textContent = it.fmt(+i.value); if (it.key !== 'scale') changed(it.key); }; if (it.key === 'scale') i.onchange = () => changed('scale'); if (/^vol/.test(it.key)) i.onchange = () => { initAudio(); play(it.key === 'volHit' ? 'headkill' : it.key === 'volStep' ? 'step' : 'hit', null, 1); }; }
  else if (it.type === 'toggle') { i = el('input', { id, type: 'checkbox', checked: v }); i.onchange = () => { settings[it.key] = i.checked; changed(it.key); }; }
  else if (it.type === 'color') { i = el('input', { id, type: 'color', value: v }); i.oninput = () => { settings[it.key] = i.value; changed(it.key); }; }
  else { i = el('select', { id }, ...it.options.map((t, k) => el('option', { value: k, textContent: t, selected: k === v, disabled: it.key === 'quality' && k === 3 }))); i.onchange = () => { settings[it.key] = +i.value; if (it.key === 'quality') { Object.assign(settings, PRESETS[+i.value]); } changed(it.key); if (tab.id === 'video') renderSettings(); }; }
  return el('div', { className: 'set' }, name, i, ...(o ? [o] : []));
}
function crossPanel() {
  const c = el('canvas', { width: 560, height: 280 }), code = el('input', { value: crossCode(), spellcheck: false, ariaLabel: 'Nişangâh kodu' }), use = (v) => { if (!loadCross(v)) return toast('Bu kod geçerli değil.'); changed('chStyle'); renderSettings(); };
  const mk = (t, f) => { const b = el('button', { type: 'button', textContent: t }); b.onclick = f; return b; }; cancelAnimationFrame(prevRaf); let bg = null;
  const draw = () => { if (!c.isConnected && c.dataset.on) return; c.dataset.on = 1; const g = c.getContext('2d'); if (!bg) { bg = g.createLinearGradient(0, 0, 560, 0); for (const [k, q] of [[0, '#d8c39a'], [0.33, '#b89a6b'], [0.34, '#4e4a42'], [0.66, '#3b4148'], [0.67, '#7fa7cc'], [1, '#a9c6de']]) bg.addColorStop(k, q); } g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = bg; g.fillRect(0, 0, 560, 280); g.setTransform(1.6, 0, 0, 1.6, 0, 0); const extra = settings.chStyle === 1 ? (Math.sin(performance.now() / 380) + 1) * 7 : 0; for (const x of [58, 175, 292]) drawCross(g, x, 87.5, extra); prevRaf = requestAnimationFrame(draw); }; requestAnimationFrame(draw);
  return el('div', { className: 'xprev' }, c, el('div', {}, el('div', { className: 'chips' }, ...CROSS_PRESETS.map(([n, v]) => mk(n, () => use(v)))), el('div', { className: 'line' }, code, mk('Uygula', () => use(code.value)), mk('Kopyala', async () => { try { await navigator.clipboard.writeText(crossCode()); toast('Nişangâh kodu kopyalandı.'); } catch { code.select(); } }))));
}
function renderSettings() { waiting = null; const top = $('#sbody').scrollTop; $('#stabs').replaceChildren(...TABS.map((t) => { const b = el('button', { type: 'button', role: 'tab', textContent: t.name }); b.setAttribute('aria-selected', t === tab); b.onclick = () => { tab = t; renderSettings(); $('#sbody').scrollTop = 0; }; return b; })); $('#sbody').replaceChildren(...(tab.id === 'cross' ? [crossPanel()] : []), ...tab.items.map(row)); $('#sbody').scrollTop = top; }
$('#sbody').addEventListener('input', () => { const c = $('.xprev input'); if (c && tab.id === 'cross' && document.activeElement !== c) c.value = crossCode(); });
$('#opensettings').onclick = $('#menusettings').onclick = openSettings; $('#closesettings').onclick = () => { waiting = null; show('#settings', false); };
$('#resetsettings').onclick = () => { for (const it of tab.items) { if (it.type === 'binds') settings.binds = { ...DEF.binds }; else settings[it.key] = DEF[it.key]; } changed('quality'); renderSettings(); };
function bind(code) { const k = waiting; waiting = null; if (code !== 'Escape') { for (const q of Object.keys(settings.binds)) if (settings.binds[q] === code) settings.binds[q] = settings.binds[k]; settings.binds[k] = code; save(); } renderSettings(); }

// --- Klavye ve fare ---
const BITS = { fwd: B.FWD, back: B.BACK, left: B.LEFT, right: B.RIGHT, jump: B.JUMP, crouch: B.CROUCH, walk: B.WALK, fire: B.FIRE, alt: B.ALT, reload: B.RELOAD, use: B.USE, drop: B.DROP }, actionOf = (c) => Object.keys(settings.binds).find((k) => settings.binds[k] === c);
function closeChat() { const c = $('#chatin'); c.hidden = true; c.value = ''; c.blur(); }
$('#chatin').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { if (e.target.value.trim()) net.send({ t: 'chat', m: e.target.value }); closeChat(); lock(); } else if (e.key === 'Escape') { closeChat(); lock(); } };
function press(code) {
  const a = actionOf(code); if (a === 'score') return G.showBoard(true); if (a === 'buy') return toggleBuy(); if (!input.on || !a) return;
  if (BITS[a]) { if ((a === 'crouch' && settings.toggleCrouch) || (a === 'walk' && settings.toggleWalk)) input.keys ^= BITS[a]; else if (!G.me.al && (a === 'fire' || a === 'alt')) cycleSpec(a === 'fire' ? 1 : -1); else { input.keys |= BITS[a]; input.tap |= BITS[a]; } }
  else if (/^s\d$/.test(a)) input.slot = +a[1] - 1; else if (a === 'last' && G.sim) input.slot = G.sim.ls; else if (a === 'chat') { $('#chatin').hidden = false; document.exitPointerLock(); $('#chatin').focus(); }
}
function release(code) { const a = actionOf(code); if (a === 'score' && G.active && G.st.ph !== 'over') G.showBoard(false); if (BITS[a] && !((a === 'crouch' && settings.toggleCrouch) || (a === 'walk' && settings.toggleWalk))) input.keys &= ~BITS[a]; }
addEventListener('keydown', (e) => {
  if (waiting) { e.preventDefault(); return bind(e.code); } if (!G.active || isOpen('#settings') || e.target.matches('input, select')) return; if (e.code === settings.binds.score) e.preventDefault(); if (e.repeat) { if (input.on) e.preventDefault(); return; }
  if (input.on) { if (!e.metaKey && !/^F\d/.test(e.code)) e.preventDefault(); press(e.code); } else if (e.code === settings.binds.score || (e.code === settings.binds.buy && isOpen('#buy'))) press(e.code);
});
addEventListener('keyup', (e) => release(e.code)); addEventListener('blur', () => { input.keys = 0; if (settings.muteBlur) setVolume(0); }); addEventListener('focus', () => setVolume());
addEventListener('mousemove', (e) => { if (input.on) mouse(e.movementX, e.movementY); });
addEventListener('mousedown', (e) => { if (waiting) { e.preventDefault(); return bind('Mouse' + e.button); } if (input.on) press('Mouse' + e.button); }); addEventListener('mouseup', (e) => release('Mouse' + e.button));
addEventListener('contextmenu', (e) => { if (G.active) e.preventDefault(); });
addEventListener('wheel', (e) => { if (!input.on || !G.sim) return; const own = G.sim.inv.map((v, i) => (v ? i : -1)).filter((i) => i >= 0); input.slot = own[(own.indexOf(G.sim.cs) + (e.deltaY > 0 ? 1 : -1) + own.length) % own.length]; }, { passive: true });
addEventListener('beforeunload', (e) => { if (G.active) e.preventDefault(); });
applyHud(); net.connect();
