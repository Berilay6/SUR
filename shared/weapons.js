// Silah tablosu. Açı değerleri radyan, süreler saniye.
// slot: 0 birincil, 1 tabanca, 2 bıçak, 3 HE, 4 flaş, 5 sis, 6 bomba
// rm: her 12.7 m'de hasar çarpanı, ap: zırhlı hedefe geçen hasar oranı
// sp: durağan sapma, mv: hareket sapması, rv/rh: dikey/yatay geri tepme
const gun = (o) => ({
  auto: true, pellets: 1, zoom: null, side: 0, reward: 300, draw: 0.6, ...o,
});

export const WEAPONS = {
  knife: { name: 'Bıçak', slot: 2, melee: true, speed: 6.4, reward: 1500, price: 0, draw: 0.4, side: 0 },

  glock: gun({ name: 'Glock-18', slot: 1, cat: 'Tabanca', price: 200, dmg: 29, rpm: 400, mag: 20, res: 120, reload: 2.2, rm: 0.85, ap: 0.47, hs: 4, sp: 0.007, mv: 0.03, rv: 0.05, rh: 0.012, speed: 6.1, auto: false, draw: 0.4 }),
  usp: gun({ name: 'USP', slot: 1, cat: 'Tabanca', price: 200, dmg: 35, rpm: 352, mag: 12, res: 48, reload: 2.2, rm: 0.91, ap: 0.505, hs: 4, sp: 0.005, mv: 0.035, rv: 0.06, rh: 0.012, speed: 6.1, auto: false, draw: 0.4, quiet: true }),
  deagle: gun({ name: 'Desert Eagle', slot: 1, cat: 'Tabanca', price: 700, dmg: 53, rpm: 240, mag: 7, res: 35, reload: 2.2, rm: 0.85, ap: 0.93, hs: 3.9, sp: 0.005, mv: 0.075, rv: 0.16, rh: 0.03, speed: 5.9, auto: false, draw: 0.5 }),

  mp5: gun({ name: 'MP5', slot: 0, cat: 'Hafif', price: 1500, dmg: 27, rpm: 750, mag: 30, res: 120, reload: 2.3, rm: 0.85, ap: 0.62, hs: 4, sp: 0.009, mv: 0.022, rv: 0.07, rh: 0.02, speed: 6.0, reward: 600 }),
  p90: gun({ name: 'P90', slot: 0, cat: 'Hafif', price: 2350, dmg: 26, rpm: 857, mag: 50, res: 100, reload: 3.2, rm: 0.84, ap: 0.69, hs: 4, sp: 0.011, mv: 0.024, rv: 0.075, rh: 0.026, speed: 5.9 }),
  nova: gun({ name: 'Nova Pompalı', slot: 0, cat: 'Hafif', price: 1050, dmg: 26, rpm: 68, mag: 8, res: 32, reload: 3, rm: 0.6, ap: 0.5, hs: 3, pellets: 9, sp: 0.04, mv: 0.02, rv: 0.12, rh: 0.02, speed: 5.6, auto: false, reward: 900 }),

  galil: gun({ name: 'Galil AR', slot: 0, cat: 'Tüfek', price: 1800, side: 1, dmg: 30, rpm: 666, mag: 35, res: 90, reload: 2.8, rm: 0.98, ap: 0.775, hs: 4, sp: 0.006, mv: 0.07, rv: 0.11, rh: 0.032, speed: 5.5 }),
  famas: gun({ name: 'FAMAS', slot: 0, cat: 'Tüfek', price: 2050, side: 2, dmg: 30, rpm: 666, mag: 25, res: 90, reload: 3, rm: 0.96, ap: 0.7, hs: 4, sp: 0.005, mv: 0.07, rv: 0.1, rh: 0.028, speed: 5.6 }),
  ak47: gun({ name: 'AK-47', slot: 0, cat: 'Tüfek', price: 2700, side: 1, dmg: 36, rpm: 600, mag: 30, res: 90, reload: 2.5, rm: 0.98, ap: 0.775, hs: 4, sp: 0.005, mv: 0.085, rv: 0.135, rh: 0.036, speed: 5.5 }),
  m4a1: gun({ name: 'M4A1', slot: 0, cat: 'Tüfek', price: 3000, side: 2, dmg: 33, rpm: 666, mag: 30, res: 90, reload: 2.8, rm: 0.97, ap: 0.7, hs: 4, sp: 0.0045, mv: 0.08, rv: 0.115, rh: 0.03, speed: 5.7 }),

  ssg: gun({ name: 'SSG 08', slot: 0, cat: 'Keskin', price: 1700, dmg: 88, rpm: 48, mag: 10, res: 90, reload: 3.6, rm: 0.98, ap: 0.85, hs: 4, sp: 0.045, zoomSp: 0.001, mv: 0.06, rv: 0.06, rh: 0, speed: 5.9, auto: false, zoom: [40, 15], draw: 0.9 }),
  awp: gun({ name: 'AWP', slot: 0, cat: 'Keskin', price: 4750, dmg: 115, rpm: 41, mag: 5, res: 30, reload: 3.6, rm: 0.99, ap: 0.975, hs: 4, sp: 0.06, zoomSp: 0.0008, mv: 0.15, rv: 0.09, rh: 0, speed: 5.0, auto: false, zoom: [40, 12], draw: 1.1, reward: 100 }),

  he: { name: 'El Bombası', slot: 3, nade: true, cat: 'Bomba', price: 300, speed: 6.1, draw: 0.35, reward: 300, side: 0 },
  flash: { name: 'Flaş Bombası', slot: 4, nade: true, cat: 'Bomba', price: 200, speed: 6.1, draw: 0.35, reward: 300, side: 0 },
  smoke: { name: 'Sis Bombası', slot: 5, nade: true, cat: 'Bomba', price: 300, speed: 6.1, draw: 0.35, reward: 300, side: 0 },
  bomb: { name: 'C4', slot: 6, bomb: true, speed: 6.2, draw: 0.4, price: 0, reward: 0, side: 0 },
};
for (const [id, w] of Object.entries(WEAPONS)) w.id = id;

export const WEAPON_IDS = Object.keys(WEAPONS);

export const EQUIPMENT = {
  kevlar: { name: 'Kevlar Yelek', price: 650, cat: 'Ekipman' },
  helmet: { name: 'Kevlar + Kask', price: 1000, cat: 'Ekipman' },
  kit: { name: 'İmha Kiti', price: 400, cat: 'Ekipman', side: 2 },
};

export const BUY_CATS = ['Tabanca', 'Hafif', 'Tüfek', 'Keskin', 'Bomba', 'Ekipman'];

export const GUNGAME_LADDER = [
  'mp5', 'p90', 'nova', 'galil', 'famas', 'ak47', 'm4a1', 'ssg', 'awp', 'deagle', 'usp', 'glock', 'knife',
];
