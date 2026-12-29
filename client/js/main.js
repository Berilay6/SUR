// Menü akışı, klavye/fare girdisi ve panel yönetimi.
import { B, MODES, DIFFICULTIES, TEAM_NAMES } from '/shared/constants.js';
import { net } from './net.js';
import { settings, save } from './settings.js';
import { initAudio, setVolume } from './audio.js';
import { G, input, enter, leave, onSnapshot, mouse, cycleSpec, applyQuality } from './game.js';
import { $, el, toast, chatLine, drawBoard, drawBuy } from './hud.js';

const show = (id, v) => { $(id).hidden = !v; };
const isOpen = (id) => !$(id).hidden;
const view = $('#view');

// --- Ana menü ---
$('#name').value = settings.name ||= 'Oyuncu' + Math.floor(100 + Math.random() * 900);
$('#name').onchange = () => { settings.name = $('#name').value.trim() || settings.name; $('#name').value = settings.name; save(); net.send({ t: 'hello', name: settings.name }); };

const radio = (name, value, checked, ...kids) => el('label', {}, el('input', { type: 'radio', name, value, checked }), ...kids);
$('#modes').append(...Object.entries(MODES).map(([k, m], i) => radio('mode', k, !i, el('b', { textContent: m.name }), el('small', { textContent: m.desc }))));
$('#diffs').append(...DIFFICULTIES.map((d, i) => radio('difficulty', i, i === 1, d)));
const form = $('#create');
function syncForm() {
  const m = MODES[form.elements.mode.value]; $('#limitlabel').textContent = m.limit.label;
  form.elements.limit.replaceChildren(...m.limit.values.map((v) => el('option', { value: v, textContent: v, selected: v === m.limit.def }))); form.elements.fill.max = m.maxPlayers; form.elements.fill.value = m.maxPlayers; fillText();
}
const fillText = () => { const v = +form.elements.fill.value; $('#fillout').textContent = v ? v : 'bot yok'; };
$('#modes').onchange = syncForm; form.elements.fill.oninput = fillText; syncForm();
form.onsubmit = (e) => { e.preventDefault(); const f = form.elements; start({ t: 'create', opts: { name: f.rname.value, mode: f.mode.value, difficulty: +f.difficulty.value, limit: +f.limit.value, fill: +f.fill.value, priv: f.priv.checked } }); };
$('#codeform').onsubmit = (e) => { e.preventDefault(); if ($('#code').value.trim()) start({ t: 'join', id: $('#code').value.trim() }); };
$('#quick').onclick = () => start({ t: 'quick' });
function start(m) { initAudio(); if (!net.open) return toast('Sunucuya bağlanılıyor, birazdan tekrar dene.'); settings.name = $('#name').value.trim() || settings.name; save(); net.send({ t: 'hello', name: settings.name }); net.send(m); }

function drawRooms(list) {
  $('#rooms').replaceChildren(...(list.length ? list.map((r) => { const b = el('button', { type: 'button' }, el('b', { textContent: r.name }), el('span', { textContent: `${r.n}/${r.max} oyuncu` }), el('small', { textContent: `${MODES[r.mode].name} · ${r.map}` }), el('small', { textContent: `Botlar: ${DIFFICULTIES[r.diff]}` })); b.onclick = () => start({ t: 'join', id: r.id }); return b; }) : [el('p', { textContent: 'Açık oda yok. İlk odayı sen kur.' })]));
}
setInterval(() => { if (!G.active) net.send({ t: 'list' }); }, 2500);

// --- Sunucu mesajları ---
// Davet bağlantısı: kod hazır gelir, oyuncu adını yazıp katılır
const invited = new URLSearchParams(location.search).get('oda');
if (invited) { $('#code').value = invited.slice(0, 5).toUpperCase(); $('#codeform button').className = 'main'; $('#codeform button').textContent = 'Davete katıl'; $('#name').select(); }
net.on('open', () => { net.send({ t: 'hello', name: settings.name }); });
net.on('close', () => { if (G.active) { toMenu(); toast('Bağlantı koptu. Yeniden bağlanılıyor.'); } else drawRooms([]); });
net.on('rooms', (m) => drawRooms(m.list)); net.on('err', (m) => toast(m.m)); net.on('left', toMenu); net.on('s', (m) => { onSnapshot(m); if (isOpen('#buy')) refreshBuy(); });
net.on('chat', (m) => { if (m.sys) return chatLine('', '', m.m); const p = G.board.get(m.id); chatLine(p?.name || '?', 't' + p?.team, m.m); });
net.on('bought', (m) => { if (!m.ok) toast('Bu alınamadı.'); });
net.on('welcome', (m) => {
  enter(m); show('#menu', false); show('#hud', true); history.replaceState(null, '', `?oda=${m.room}`);
  if (MODES[m.opts.mode].teams) show('#teampick', true); else { net.send({ t: 'team', team: 0 }); lock(); }
});
function toMenu() { leave(); input.on = false; for (const p of ['#pause', '#teampick', '#buy', '#board', '#settings', '#hud']) show(p, false); closeChat(); show('#menu', true); history.replaceState(null, '', location.pathname); if (document.pointerLockElement) document.exitPointerLock(); net.send({ t: 'list' }); }

// --- Paneller ve fare kilidi ---
function lock() { initAudio(); const p = view.requestPointerLock?.(); p?.catch?.(() => { if (G.active && !document.pointerLockElement && !isOpen('#teampick')) show('#pause', true); }); }
document.addEventListener('pointerlockchange', () => {
  const on = document.pointerLockElement === view; input.on = on; input.keys = 0;
  if (on) { show('#pause', false); show('#buy', false); } else if (G.active && !isOpen('#buy') && !isOpen('#teampick') && $('#chatin').hidden) show('#pause', true);
});
$('#resume').onclick = lock; view.onclick = () => { if (G.active && !document.pointerLockElement && !isOpen('#teampick')) lock(); };
$('#teampick').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; net.send({ t: 'team', team: +b.dataset.team }); show('#teampick', false); lock(); };
$('#switch').onclick = () => { if (!MODES[G.opts.mode].teams) return toast('Bu modda takım yok.'); show('#pause', false); show('#teampick', true); };
$('#quit').onclick = () => net.send({ t: 'leave' });
$('#invite').onclick = async () => { const url = `${location.origin}/?oda=${G.room}`; try { await navigator.clipboard.writeText(url); toast('Davet bağlantısı kopyalandı.'); } catch { toast(url); } };
G.showBoard = (v) => { if (v) drawBoard(G); show('#board', v); };
let buyKey = '';
function refreshBuy() { const k = JSON.stringify([G.me.mo, G.me.bu, G.me.ar, G.me.he, G.me.kt, G.sim?.inv]); if (k !== buyKey) { buyKey = k; drawBuy(G, (id) => net.send({ t: 'buy', id })); } }
function toggleBuy() {
  if (isOpen('#buy')) { show('#buy', false); lock(); return; }
  if (!G.me.bu) return toast(G.opts.mode === 'gungame' ? 'Bu modda silahlar sırayla gelir.' : 'Şu an satın alamazsın.'); buyKey = ''; refreshBuy(); show('#buy', true); document.exitPointerLock();
}

// --- Ayarlar ---
for (const [id, key, fmt, after] of [['#s-sens', 'sens', (v) => v.toFixed(2)], ['#s-fov', 'fov', (v) => `${v}°`], ['#s-vol', 'vol', (v) => `%${Math.round(v * 100)}`, setVolume], ['#s-quality', 'quality', null, applyQuality], ['#s-cross', 'cross', null]]) {
  const i = $(id), o = i.parentElement.querySelector('output'), text = () => { if (fmt) o.textContent = fmt(settings[key]); }; i.value = settings[key]; text();
  i.oninput = () => { settings[key] = key === 'cross' ? i.value : +i.value; text(); save(); after?.(); };
}
$('#opensettings').onclick = $('#menusettings').onclick = () => show('#settings', true); $('#closesettings').onclick = () => show('#settings', false);

// --- Klavye ve fare ---
const KEYS = { KeyW: B.FWD, ArrowUp: B.FWD, KeyS: B.BACK, ArrowDown: B.BACK, KeyA: B.LEFT, ArrowLeft: B.LEFT, KeyD: B.RIGHT, ArrowRight: B.RIGHT, Space: B.JUMP, KeyC: B.CROUCH, ShiftLeft: B.WALK, KeyR: B.RELOAD, KeyE: B.USE, KeyG: B.DROP };
function closeChat() { const c = $('#chatin'); c.hidden = true; c.value = ''; c.blur(); }
$('#chatin').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { if (e.target.value.trim()) net.send({ t: 'chat', m: e.target.value }); closeChat(); lock(); } else if (e.key === 'Escape') { closeChat(); lock(); } };
addEventListener('keydown', (e) => {
  if (!G.active || e.target.matches('input, select')) return;
  if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) G.showBoard(true); return; }
  if (e.code === 'KeyB' && !e.repeat && (input.on || isOpen('#buy'))) return toggleBuy();
  if (!input.on) return; if (!e.metaKey && !/^F\d/.test(e.code)) e.preventDefault(); if (e.repeat) return;
  if (KEYS[e.code]) input.keys |= KEYS[e.code]; else if (/^Digit[1-7]$/.test(e.code)) input.slot = +e.code[5] - 1; else if (e.code === 'KeyQ' && G.sim) input.slot = G.sim.ls;
  else if (e.code === 'KeyT' || e.code === 'Enter') { $('#chatin').hidden = false; document.exitPointerLock(); $('#chatin').focus(); }
});
addEventListener('keyup', (e) => { if (KEYS[e.code]) input.keys &= ~KEYS[e.code]; if (e.code === 'Tab' && G.active && G.st.ph !== 'over') G.showBoard(false); });
addEventListener('blur', () => { input.keys = 0; });
addEventListener('mousemove', (e) => { if (input.on) mouse(e.movementX, e.movementY); });
addEventListener('mousedown', (e) => { if (!input.on) return; if (!G.me.al) return cycleSpec(e.button ? -1 : 1); if (e.button === 0) input.keys |= B.FIRE; if (e.button === 2) input.keys |= B.ALT; });
addEventListener('mouseup', (e) => { if (e.button === 0) input.keys &= ~B.FIRE; if (e.button === 2) input.keys &= ~B.ALT; });
addEventListener('contextmenu', (e) => { if (G.active) e.preventDefault(); });
addEventListener('wheel', (e) => { if (!input.on || !G.sim) return; const own = G.sim.inv.map((v, i) => (v ? i : -1)).filter((i) => i >= 0); input.slot = own[(own.indexOf(G.sim.cs) + (e.deltaY > 0 ? 1 : -1) + own.length) % own.length]; }, { passive: true });
addEventListener('beforeunload', (e) => { if (G.active) e.preventDefault(); });
net.connect();
