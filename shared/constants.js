// Sunucu ve istemcinin birlikte kullandığı sabitler.
export const TICK_RATE = 30;          // sunucu tick / snapshot hızı
export const CMD_DT = 1 / 60;         // her oyuncu komutunun süresi
export const INTERP_DELAY = 0.1;      // diğer oyuncular bu kadar geçmişte çizilir
export const MAX_REWIND = 0.35;       // gecikme telafisi üst sınırı

export const B = {
  FWD: 1, BACK: 2, LEFT: 4, RIGHT: 8, JUMP: 16, CROUCH: 32, WALK: 64,
  FIRE: 128, ALT: 256, RELOAD: 512, USE: 1024, DROP: 2048,
};

export const TEAM = { NONE: 0, T: 1, CT: 2, SPEC: 3 };
export const TEAM_NAMES = ['', 'Akıncılar', 'Muhafızlar', 'İzleyici'];

export const HALF = 0.35;             // oyuncu yarı genişliği
export const STAND_H = 1.8;
export const CROUCH_H = 1.3;
export const EYE_DROP = 0.14;
export const STEP_H = 0.45;
export const GRAVITY = 20;
export const JUMP_V = 7;
export const SMOKE_R = 3.6;
export const SMOKE_TIME = 15;
export const NADE_GRAVITY = 14;
export const NADE_SPEED = 17;

export const heightOf = (s) => STAND_H - (STAND_H - CROUCH_H) * s.cr;
export const eyeOf = (s) => heightOf(s) - EYE_DROP;

export const MODES = {
  bomb: {
    name: 'Bomba 5v5', teams: true, maxPlayers: 10,
    desc: 'Akıncılar bombayı A ya da B bölgesine kurar, Muhafızlar engeller. Raunt, ekonomi ve devre arası taraf değişimi.',
    limit: { label: 'Kazanmak için raunt', values: [4, 7, 10, 13], def: 7 },
  },
  dm: {
    name: 'Deathmatch', teams: false, maxPlayers: 12,
    desc: 'Herkes tek! Süre dolduğunda en çok öldüren kazanır. Silahlar bedava, anında yeniden doğma.',
    limit: { label: 'Süre (dk)', values: [3, 5, 10, 15], def: 10 },
  },
  tdm: {
    name: 'Takım Savaşı', teams: true, maxPlayers: 10,
    desc: 'İki takım, yeniden doğma açık. Süre sonunda en çok öldüren takım kazanır.',
    limit: { label: 'Süre (dk)', values: [3, 5, 10, 15], def: 10 },
  },
  gungame: {
    name: 'Silah Yarışı', teams: false, maxPlayers: 12,
    desc: 'Her öldürme yeni bir silah verir. Bütün silahları geçip bıçakla öldüren ilk oyuncu kazanır.',
    limit: { label: 'Silah başına öldürme', values: [1, 2, 3], def: 1 },
  },
};

export const DIFFICULTIES = ['Kolay', 'Orta', 'Zor', 'Uzman'];
