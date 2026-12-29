// "Surkapı" haritası. Birim metre; x doğu, z güney, y yukarı.
// Harita dolu bir kütle olarak başlar, `rooms` içindeki alanlar oyulur; oyulmayan
// 2 m'lik hücreler otomatik olarak bina bloklarına dönüşür. Oda köşeleri bu yüzden çift sayı.

const W = 96, D = 80, CELL = 2;

// x0, z0, x1, z1, zemin yüksekliği, bölge adı, zemin malzemesi
const rooms = [
  [34, 66, 62, 78, 1.2, 'Akıncı Kampı', 'sand'],
  [38, 2, 62, 14, 0, 'Muhafız Kışlası', 'tile'],
  [44, 14, 52, 62, 0, 'Orta', 'sand'],
  [66, 68, 76, 74, 0, 'Dış Uzun', 'sand'],
  [76, 34, 88, 74, 0, 'Uzun', 'sand'],
  [78, 28, 88, 30, 1.2, 'Uzun', 'tile'],
  [68, 8, 92, 28, 1.2, 'A Bölgesi', 'tile'],
  [52, 36, 66, 42, 0, 'Kısa', 'sand'],
  [60, 32, 66, 36, 0, 'Kısa', 'sand'],
  [60, 18, 66, 28, 1.2, 'Kısa', 'tile'],
  [66, 18, 68, 24, 1.2, 'Kısa', 'tile'],
  [66, 6, 68, 12, 1.2, 'A Rampa', 'tile'],
  [4, 8, 26, 28, 0, 'B Bölgesi', 'tile'],
  [10, 28, 16, 44, 0, 'Tünel Çıkışı', 'sand'],
  [8, 44, 20, 74, 0, 'Tünel', 'sand'],
  [20, 68, 30, 74, 0, 'Dış Tünel', 'sand'],
  [20, 46, 44, 52, 0, 'Alt Tünel', 'sand'],
  [26, 18, 44, 24, 0, 'B Kapı', 'tile'],
  [26, 6, 38, 12, 0, 'B Arka', 'tile'],
];

// x0, z0, x1, z1, eksen, düşük koordinattaki yükseklik, yüksek koordinattaki yükseklik, ad
const stairs = [
  [44, 62, 52, 66, 'z', 0, 1.2, 'Orta'],
  [62, 68, 66, 74, 'x', 1.2, 0, 'Dış Uzun'],
  [30, 68, 34, 74, 'x', 0, 1.2, 'Dış Tünel'],
  [78, 30, 88, 34, 'z', 1.2, 0, 'Uzun'],
  [60, 28, 66, 32, 'z', 1.2, 0, 'Kısa'],
  [62, 6, 66, 12, 'x', 0, 1.2, 'A Rampa'],
];

function build() {
  const boxes = [];
  const add = (x0, y0, z0, x1, y1, z1, mat, extra) => {
    boxes.push({ x0, y0, z0, x1, y1, z1, mat, ...extra });
  };
  const crate = (x, z, size, base = 0, mat = 'wood', h = size) =>
    add(x - size / 2, base, z - size / 2, x + size / 2, base + h, z + size / 2, mat, { prop: true });

  for (const [x0, z0, x1, z1, h, , mat] of rooms) add(x0, -2, z0, x1, h, z1, mat, { floor: true });
  for (const [x0, z0, x1, z1, axis, a, b] of stairs) {
    const n = Math.round(Math.abs(b - a) / 0.3);
    const lo = Math.min(a, b);
    const len = (axis === 'x' ? x1 - x0 : z1 - z0) / n;
    for (let i = 0; i < n; i++) {
      // Basamak i: düşük uçtan yüksek uca
      const h = lo + 0.3 * (b > a ? i + 1 : n - i);
      if (axis === 'x') add(x0 + i * len, -2, z0, x0 + (i + 1) * len, h, z1, 'tile', { floor: true });
      else add(x0, -2, z0 + i * len, x1, h, z0 + (i + 1) * len, 'tile', { floor: true });
    }
  }

  // Oyulmayan hücreleri dikdörtgen bloklara birleştir
  const nx = W / CELL, nz = D / CELL;
  const open = new Uint8Array(nx * nz);
  for (const [x0, z0, x1, z1] of [...rooms, ...stairs])
    for (let i = x0 / CELL; i < x1 / CELL; i++) for (let j = z0 / CELL; j < z1 / CELL; j++) open[j * nx + i] = 1;
  const used = Uint8Array.from(open);
  const MAX = 6;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (used[j * nx + i]) continue;
    let w = 1, d = 1;
    while (w < MAX && i + w < nx && !used[j * nx + i + w]) w++;
    grow: while (d < MAX && j + d < nz) {
      for (let k = 0; k < w; k++) if (used[(j + d) * nx + i + k]) break grow;
      d++;
    }
    for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) used[(j + b) * nx + i + a] = 1;
    const edge = i === 0 || j === 0 || i + w === nx || j + d === nz;
    const hash = (i * 73 + j * 151) % 7;
    add(i * CELL, -2, j * CELL, (i + w) * CELL, edge ? 10 : 6.5 + hash * 0.45, (j + d) * CELL,
      edge ? 'stone' : 'plaster', { block: true, tint: hash });
  }

  // --- Kapılar ve kemerler ---
  const top = 6.4;
  add(44, 0, 30, 46, top, 31, 'stone'); add(48.5, 0, 30, 52, top, 31, 'stone');
  add(46, 3, 30, 48.5, top, 31, 'stone');
  add(44, 0, 56, 47, top, 57, 'stone'); add(50.5, 0, 56, 52, top, 57, 'stone');
  add(47, 3, 56, 50.5, top, 57, 'stone');
  add(26, 3.2, 18, 27, top, 24, 'stone');
  add(26, 0, 18, 27, 3.2, 19.5, 'stone');
  add(26, 3.2, 6, 27, top, 12, 'stone');
  add(10, 3.2, 28, 16, top, 29, 'stone');
  add(66.5, 4.2, 18, 67.5, top, 24, 'stone');
  add(66.5, 4.2, 6, 67.5, top, 12, 'stone');
  add(78, 4.6, 28.5, 88, top + 1, 29.5, 'stone');
  add(75, 3.4, 68, 76, top, 74, 'stone');
  add(52, 3.2, 36, 53, top, 42, 'stone');
  add(43, 3, 46, 44, top, 52, 'stone');
  add(43, 0, 46, 44, 3, 47.5, 'stone');
  add(43, 3.4, 18, 44, top, 24, 'stone');
  add(20, 3.4, 68, 21, top, 74, 'stone');
  // Tünel tavanları
  add(8, 4, 44, 20, 4.8, 66, 'stone');
  add(20, 4, 46, 43, 4.8, 52, 'stone');

  // --- A bölgesi (zemin 1.2) ---
  crate(80, 16.5, 2.2, 1.2); crate(82.1, 16.5, 1.1, 1.2); crate(80.2, 16.4, 1.3, 3.4);
  crate(73.2, 10.6, 1.8, 1.2); crate(89.6, 13, 1.8, 1.2); crate(89.6, 14.9, 1.1, 1.2);
  crate(74.5, 25.6, 1.8, 1.2, 'metal', 1.4); crate(88.9, 26.3, 1.6, 1.2);
  add(70.5, 1.2, 17.2, 71.5, 2.3, 21.5, 'stone', { prop: true });
  // --- B bölgesi: taş platform ---
  add(7, 0, 10, 17, 0.6, 18, 'stone', { prop: true });
  add(17, 0, 10, 17.8, 0.3, 18, 'stone', { prop: true });
  add(7, 0, 18, 17.8, 0.3, 18.8, 'stone', { prop: true });
  crate(9, 12, 1.8, 0.6); crate(9, 14.2, 1.1, 0.6); crate(15.4, 11.6, 1.4, 0.6);
  crate(22.6, 14.2, 2); crate(22.8, 16, 1.1); crate(5.6, 23, 1.8); crate(20.5, 25.8, 1.6, 0, 'metal', 1.3);
  for (const [x, z] of [[7.6, 17.4], [16.4, 17.4]]) add(x - 0.4, 0.6, z - 0.4, x + 0.4, 5, z + 0.4, 'stone', { prop: true });
  // --- Orta ---
  crate(50.9, 44.5, 1.8); crate(50.9, 46.2, 1.1); crate(45, 36, 1.6); crate(45, 26.4, 1.6, 0, 'metal', 1.3);
  // --- Uzun ---
  crate(77.2, 54, 2); crate(77.1, 55.8, 1.1); crate(86.8, 45, 2); crate(86.7, 43.2, 1.1);
  crate(82, 63.5, 1.8, 0, 'metal', 1.4); crate(86.9, 71.8, 1.8);
  // --- Kısa ---
  crate(64.9, 40.8, 1.8); crate(60.9, 25, 1.4, 1.2);
  // --- Tünel ---
  crate(18.8, 58, 2); crate(18.9, 56.2, 1.1); crate(9.1, 50.5, 1.8); crate(10.9, 36, 1.3); crate(32, 47, 1.6);
  crate(36.5, 23, 1.6);
  // --- Kamplar ---
  crate(36, 76, 2, 1.2); crate(38, 76.4, 1.2, 1.2); crate(60, 76.4, 1.8, 1.2); crate(48, 77, 1.4, 1.2, 'metal', 1.3);
  crate(39.6, 3.6, 1.8); crate(60.4, 3.6, 1.8, 0, 'metal', 1.4); crate(58.6, 3.4, 1.1); crate(50, 3, 1.4);
  // --- Variller: görünümü modelden gelir, çarpışma kutusu burada ---
  const barrel = (x, z, base = 0, model = 'barrel_03') =>
    add(x - 0.3, base, z - 0.3, x + 0.3, base + 0.9, z + 0.3, 'metal', { prop: true, model });
  barrel(91.2, 25.4, 1.2); barrel(90.7, 26.9, 1.2, 'barrel_01'); barrel(69, 27, 1.2, 'wine_barrel_01'); barrel(69.8, 27.3, 1.2, 'wine_barrel_01');
  barrel(25.4, 12.9, 0); barrel(4.7, 26.9, 0, 'barrel_01'); barrel(5.5, 27.3, 0);
  barrel(44.6, 53, 0, 'wine_barrel_01'); barrel(51.4, 33, 0); barrel(51.5, 34, 0, 'barrel_01');
  barrel(76.6, 38, 0, 'wine_barrel_01'); barrel(87.4, 60, 0); barrel(87.5, 61, 0, 'barrel_01');
  barrel(53.6, 41.4, 0, 'wine_barrel_01'); barrel(8.6, 65, 0); barrel(19.4, 46.6, 0, 'wine_barrel_01');
  barrel(61.4, 75, 1.2, 'wine_barrel_01'); barrel(38.7, 5.4, 0, 'barrel_01'); barrel(61.4, 5.4, 0);
  return boxes;
}

export const MAP = {
  id: 'surkapi',
  name: 'Surkapı',
  w: W, d: D,
  rooms, stairs,
  boxes: build(),
  sites: {
    A: { x0: 74, z0: 11, x1: 87, z1: 23, y: 1.2, plants: [[78, 14], [83, 19], [77.5, 19.5], [84.5, 14]] },
    B: { x0: 7, z0: 10, x1: 18, z1: 20, y: 0.6, plants: [[12, 14], [11.5, 16.5], [14.5, 14.5]] },
  },
  // Takım doğma noktaları: x, z, bakış açısı
  spawns: {
    1: [[42, 70], [45, 72], [48, 70], [51, 72], [54, 70], [44, 74.5], [52, 74.5]].map(([x, z]) => [x, z, 0]),
    2: [[43, 6], [46, 8], [50, 6], [54, 8], [57, 6], [45, 11], [55, 11]].map(([x, z]) => [x, z, Math.PI]),
  },
  // Yeniden doğmalı modlar için
  ffaSpawns: [
    [40, 70], [56, 74], [70, 71], [84, 68], [80, 58], [84, 48], [80, 38], [72, 14], [88, 20], [84, 25],
    [63, 21], [63, 38], [55, 39], [47, 50], [49, 38], [47, 20], [41, 10], [58, 10], [31, 9], [33, 21],
    [22, 22], [7, 26], [13, 33], [13, 48], [15, 63], [25, 71], [27, 50], [38, 49],
  ],
  // Botların tuttuğu noktalar: [x, z, bakılan x, bakılan z]
  holds: {
    A: [[73, 13, 67, 21], [87, 11, 83, 32], [89.5, 17, 82, 32], [72.5, 24.5, 83, 31], [79, 10, 67, 21], [84, 12.5, 83, 34], [86, 22, 67, 21]],
    B: [[6, 12, 13, 32], [21, 11, 13, 32], [23.8, 26, 13, 30], [6, 20, 26, 21], [19, 24, 26, 21], [12, 11.5, 13, 32]],
    mid: [[47, 16, 47, 40], [38, 20, 47, 26], [50, 28, 47, 34], [46, 24, 47, 40]],
  },
  lights: [[14, 3.6, 50], [14, 3.6, 61], [30, 3.6, 49], [39, 3.6, 49]],
  // Yalnız görsel: model, x, y, z, dönüş, ölçek
  deco: [
    ['planter_pot_clay', 71.2, 1.2, 8.6, 0, 2.4], ['planter_pot_clay', 72.2, 1.2, 8.5, 1, 1.8], ['planter_pot_clay', 25.4, 0, 27.4, 2, 2.4], ['planter_pot_clay', 24.7, 0, 27.5, 0, 1.6],
    ['planter_pot_clay', 45, 1.2, 77.5, 0, 2.4], ['planter_pot_clay', 55.2, 1.2, 77.4, 2, 2], ['planter_pot_clay', 42, 0, 2.5, 1, 2.4], ['planter_pot_clay', 65.5, 0, 36.5, 1, 2.2], ['planter_pot_clay', 60.5, 0, 33, 0, 2],
    ['ammo_box', 82.1, 2.3, 16.5, 0.6, 1.3], ['ammo_box', 74.4, 2.6, 25.5, 1.9, 1.3], ['ammo_box', 22.8, 1.1, 16, 0.3, 1.3], ['ammo_box', 50.9, 1.1, 46.2, 1, 1.3], ['ammo_box', 60.4, 1.4, 3.5, 2, 1.3], ['ammo_box', 38, 2.4, 76.4, 1, 1.3],
    ['metal_jerrycan_green', 90.8, 1.2, 15.6, 1.3, 1], ['metal_jerrycan_green', 21.8, 0, 26.9, 0.4, 1], ['metal_jerrycan_green', 81.2, 0, 64.8, 2.5, 1], ['metal_jerrycan_green', 48.9, 1.2, 77.3, 0.2, 1], ['metal_jerrycan_green', 33.4, 0, 46.6, 1.4, 1],
    ['large_castle_door', 50, 0, 2.06, 0, 1.15], ['large_castle_door', 80, 1.2, 8.06, 0, 1.15], ['large_castle_door', 48, 1.2, 77.95, Math.PI, 1.15], ['large_castle_door', 4.06, 0, 14, Math.PI / 2, 1.15],
  ],
  palms: [[36, 68, 1.2], [60.5, 67.5, 1.2], [85.8, 36, 0], [90.5, 9.5, 1.2], [24.5, 9.5, 0], [61, 12.8, 0], [39.2, 12.8, 0]],
};
// Palmiye gövdeleri mermi ve oyuncu için ince bir engel
for (const [x, z, y] of MAP.palms)
  MAP.boxes.push({ x0: x - 0.2, y0: y, z0: z - 0.2, x1: x + 0.2, y1: y + 5.2, z1: z + 0.2, mat: 'wood', hidden: true });

export function areaName(x, z) {
  for (const r of MAP.rooms) if (x >= r[0] && x < r[2] && z >= r[1] && z < r[3]) return r[5];
  for (const r of MAP.stairs) if (x >= r[0] && x < r[2] && z >= r[1] && z < r[3]) return r[7];
  return '';
}

export function siteAt(x, z, y) {
  for (const [k, s] of Object.entries(MAP.sites))
    if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && y < s.y + 0.8) return k;
  return null;
}
