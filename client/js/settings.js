// Ayar tanımları, varsayılanlar ve kalıcı kayıt. Ayar ekranı bu tablodan üretilir.
const sl = (key, label, min, max, step, fmt, tip) => ({ key, label, type: 'range', min, max, step, fmt, tip });
const tg = (key, label, tip) => ({ key, label, type: 'toggle', tip });
const ch = (key, label, options, tip) => ({ key, label, type: 'choice', options, tip });
const pct = (v) => `%${Math.round(v * 100)}`, px = (v) => `${v} px`;

export const TABS = [
  { id: 'cross', name: 'Nişangâh', items: [
    ch('chStyle', 'Stil', ['Sabit', 'Dinamik', 'Yalnız nokta', 'Daire'], 'Dinamik nişangâh koşunca ve ateş edince açılır'),
    { key: 'chColor', label: 'Renk', type: 'color' }, sl('chAlpha', 'Opaklık', 0.1, 1, 0.05, pct), sl('chSize', 'Uzunluk', 1, 30, 0.5, px), sl('chGap', 'Boşluk', -5, 20, 0.5, px), sl('chThick', 'Kalınlık', 1, 8, 0.5, px),
    tg('chDot', 'Orta nokta'), tg('chT', 'T şekli', 'Üst çizgiyi gizler'), sl('chOutline', 'Dış çizgi', 0, 3, 0.5, px), tg('chSniper', 'Keskin nişancıda dürbünsüz göster'), tg('chHitColor', 'İsabette renk değiştir') ] },
  { id: 'game', name: 'Oyun', items: [
    sl('fov', 'Görüş açısı', 60, 90, 1, (v) => `${v}°`, 'Dikey açı; CS:GO karşılığı 74°'), sl('vmFov', 'Silah görüş açısı', 50, 75, 1, (v) => `${v}°`), sl('vmX', 'Silah yatay konumu', -0.05, 0.08, 0.005, (v) => v.toFixed(3)), sl('vmY', 'Silah dikey konumu', -0.05, 0.05, 0.005, (v) => v.toFixed(3)), sl('vmZ', 'Silah uzaklığı', -0.1, 0.1, 0.01, (v) => v.toFixed(2)),
    tg('leftHand', 'Silah sol elde'), tg('bob', 'Yürürken silah sallanması'), tg('blood', 'Kan efektleri'), tg('autoBuyClose', 'Satın alınca menüyü kapat') ] },
  { id: 'keys', name: 'Fare ve tuşlar', items: [
    sl('sens', 'Fare hassasiyeti', 0.1, 10, 0.05, (v) => v.toFixed(2), 'CS:GO ile aynı ölçek'), sl('zoomSens', 'Dürbün hassasiyeti', 0.2, 2, 0.05, (v) => v.toFixed(2)), tg('invertY', 'Dikey ekseni ters çevir'), tg('rawMouse', 'Fare ivmesini kapat', 'Tarayıcı desteklerse ham girdi kullanılır'), tg('toggleCrouch', 'Çömelme: bas-bırak'), tg('toggleWalk', 'Yürüme: bas-bırak'), { type: 'binds' } ] },
  { id: 'video', name: 'Görüntü', items: [
    ch('quality', 'Hazır ayar', ['Düşük', 'Orta', 'Yüksek', 'Özel']), sl('scale', 'Çözünürlük', 0.5, 1.5, 0.05, pct), tg('autoRes', 'Otomatik çözünürlük', 'Oyun yavaşlarsa çözünürlüğü geçici azaltır'), ch('shadows', 'Gölgeler', ['Düşük', 'Orta', 'Yüksek']), tg('detail', 'Yüzey ayrıntısı', 'Taş ve sıva kabartmaları'), tg('post', 'Işık parlaması'), ch('aa', 'Kenar yumuşatma', ['Yok', 'Hafif', 'Tam (ağır)']), ch('particles', 'Parçacıklar', ['Az', 'Orta', 'Çok']), sl('bright', 'Parlaklık', 0.6, 1.6, 0.05, pct), ch('fps', 'FPS sınırı', ['Yok', '60', '120', '144']), tg('showNet', 'FPS ve ping göster') ] },
  { id: 'sound', name: 'Ses', items: [sl('vol', 'Ana ses', 0, 1, 0.05, pct), sl('volHit', 'İsabet ve kafa vuruşu sesi', 0, 1.5, 0.05, pct), sl('volStep', 'Ayak sesleri', 0.5, 1.5, 0.05, pct), tg('muteBlur', 'Pencere arka plandayken sustur')] },
  { id: 'hud', name: 'Arayüz', items: [
    sl('hudScale', 'Arayüz boyutu', 0.7, 1.4, 0.05, pct), { key: 'hudColor', label: 'Arayüz rengi', type: 'color' }, ch('dmgNum', 'Hasar sayıları', ['Kapalı', 'Her isabet', 'Toplanarak']), tg('hitmarker', 'İsabet işareti'), tg('killCard', 'Öldürme ve kafa vuruşu bildirimi'), tg('deathReport', 'Ölünce hasar raporu'), tg('names', 'Takım arkadaşı adları'),
    sl('radarSize', 'Radar boyutu', 0.7, 1.5, 0.05, pct), sl('radarZoom', 'Radar yakınlığı', 0.5, 1.8, 0.05, pct), tg('radarRotate', 'Radar oyuncuyla dönsün'), tg('chatOn', 'Sohbeti göster') ] },
];
export const BINDS = { fwd: ['İleri', 'KeyW'], back: ['Geri', 'KeyS'], left: ['Sola', 'KeyA'], right: ['Sağa', 'KeyD'], jump: ['Zıpla', 'Space'], crouch: ['Çömel', 'KeyC'], walk: ['Sessiz yürü', 'ShiftLeft'], fire: ['Ateş', 'Mouse0'], alt: ['Dürbün / ikincil', 'Mouse2'], reload: ['Şarjör', 'KeyR'], use: ['Kullan / bomba', 'KeyE'], drop: ['Silahı bırak', 'KeyG'], buy: ['Satın al', 'KeyB'], last: ['Önceki silah', 'KeyQ'], chat: ['Sohbet', 'KeyT'], score: ['Skor tablosu', 'Tab'], s1: ['Birincil', 'Digit1'], s2: ['Tabanca', 'Digit2'], s3: ['Bıçak', 'Digit3'], s4: ['El bombası', 'Digit4'], s5: ['Flaş', 'Digit5'], s6: ['Sis', 'Digit6'], s7: ['C4', 'Digit7'] };
export const DEF = {
  name: '', chStyle: 0, chColor: '#4dff7c', chAlpha: 1, chSize: 6, chGap: 3, chThick: 2, chDot: false, chT: false, chOutline: 1, chSniper: false, chHitColor: false,
  fov: 74, vmFov: 60, vmX: 0, vmY: 0, vmZ: 0, leftHand: false, bob: true, blood: true, autoBuyClose: false, sens: 2.5, zoomSens: 1, invertY: false, rawMouse: true, toggleCrouch: false, toggleWalk: false,
  quality: 1, autoRes: true, scale: 1, shadows: 1, detail: true, post: true, aa: 1, particles: 1, bright: 1, fps: 0, showNet: true, vol: 0.6, volHit: 1, volStep: 1, muteBlur: false,
  hudScale: 1, hudColor: '#e9d9a6', dmgNum: 1, hitmarker: true, killCard: true, deathReport: true, names: true, radarSize: 1, radarZoom: 1, radarRotate: true, chatOn: true,
  binds: Object.fromEntries(Object.entries(BINDS).map(([k, v]) => [k, v[1]])),
};
export const PRESETS = [{ scale: 0.75, shadows: 0, detail: false, post: false, aa: 0, particles: 0 }, { scale: 1, shadows: 1, detail: true, post: true, aa: 1, particles: 1 }, { scale: 1.25, shadows: 2, detail: true, post: true, aa: 2, particles: 2 }];
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const old = read('sur'), saved = read('sur2') || (old ? { name: old.name, sens: Math.min(10, Math.round((old.sens || 0.44) * 5.73 * 20) / 20), vol: old.vol ?? DEF.vol, chColor: old.cross || DEF.chColor } : {});
export const settings = { ...DEF, ...saved, binds: { ...DEF.binds, ...saved.binds } };
settings.aa = +settings.aa; // eski kayıtlarda açık/kapalıydı
export const save = () => { try { localStorage.setItem('sur2', JSON.stringify(settings)); } catch { /* gizli mod */ } };

// --- Nişangâh ---
const CK = ['chStyle', 'chColor', 'chAlpha', 'chSize', 'chGap', 'chThick', 'chDot', 'chT', 'chOutline'];
export const crossCode = () => 'SUR-' + CK.map((k) => (k === 'chColor' ? settings[k].slice(1) : +settings[k])).join('_');
export function loadCross(code) {
  const v = code.trim().replace(/^SUR-/, '').split('_'), defs = TABS[0].items, out = {}; if (v.length !== CK.length) return false;
  for (const [i, k] of CK.entries()) { const d = defs.find((q) => q.key === k); if (d.type === 'color') { if (!/^[0-9a-f]{6}$/i.test(v[i])) return false; out[k] = '#' + v[i]; continue; } const n = Number(v[i]); if (v[i] === '' || !Number.isFinite(n)) return false; out[k] = d.type === 'toggle' ? !!n : d.type === 'choice' ? Math.max(0, Math.min(d.options.length - 1, Math.round(n))) : Math.max(d.min, Math.min(d.max, n)); }
  Object.assign(settings, out); return true;
}
export const CROSS_PRESETS = [['Klasik', 'SUR-0_4dff7c_1_6_3_2_0_0_1'], ['Küçük', 'SUR-0_00ffff_1_3_1_1.5_0_0_1'], ['Nokta', 'SUR-2_ffffff_1_4_0_3.5_1_0_1'], ['Dinamik', 'SUR-1_ffe45c_1_7_3_2_0_0_1'], ['T şekli', 'SUR-0_ff5ad0_1_6_3_2_1_1_1'], ['Daire', 'SUR-3_4dff7c_0.9_9_2_2_1_0_1']];
/** Nişangâhı çizer; extra: sapmaya göre ek boşluk (px). */
export function drawCross(g, cx, cy, extra = 0, color = settings.chColor) {
  const s = settings, o = s.chOutline, t = s.chThick, gap = s.chGap + (s.chStyle === 1 ? extra : 0) + t / 2, L = s.chSize, rects = [];
  g.save(); g.globalAlpha = s.chAlpha;
  if (s.chStyle === 3) { const r = s.chSize + Math.max(0, s.chGap) + extra * 0.4; if (o) { g.strokeStyle = '#000'; g.lineWidth = t + o * 2; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); } g.strokeStyle = color; g.lineWidth = t; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
  else if (s.chStyle !== 2) { rects.push([cx + gap, cy - t / 2, L, t], [cx - gap - L, cy - t / 2, L, t], [cx - t / 2, cy + gap, t, L]); if (!s.chT) rects.push([cx - t / 2, cy - gap - L, t, L]); }
  if (s.chDot || s.chStyle === 2) rects.push([cx - t / 2, cy - t / 2, t, t]);
  if (o) { g.fillStyle = '#000'; for (const [x, y, w, h] of rects) g.fillRect(x - o, y - o, w + 2 * o, h + 2 * o); } g.fillStyle = color; for (const r of rects) g.fillRect(...r); g.restore();
}
