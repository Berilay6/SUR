# SUR

Tarayıcıda oynanan, çok oyunculu, CS tarzı taktik nişancı oyunu. Siteye giren herkes oda kurabilir, açık bir odaya ya da davet bağlantısıyla arkadaşının odasına katılabilir. Boş yerleri botlar doldurur.

## Çalıştırma

```
npm install
npm start
```

Tarayıcıda http://localhost:3000 adresini aç. Aynı ağdaki başka bir bilgisayar `http://<yerel-ip>:3000` ile katılabilir. Geliştirirken `npm run dev` sunucuyu dosya değişince yeniden başlatır.

Klavye ve fare gerekir; dokunmatik ekran desteği yok.

## İçerik

| Mod | Kural |
| --- | --- |
| Bomba 5v5 | Raunt, ekonomi, C4 kurma ve imha, devre arası taraf değişimi |
| Deathmatch | Herkes tek, süreli, silahlar bedava |
| Takım Savaşı | İki takım, süreli, yeniden doğmalı |
| Silah Yarışı | Her öldürme yeni silah, son silah bıçak |

- Harita: Surkapı (A ve B bölgesi, orta, uzun, kısa, tünel)
- Silahlar: 3 tabanca, 2 hafif makineli, pompalı, 4 tüfek, 2 keskin nişancı, bıçak, el/flaş/sis bombası
- Bot zorluğu: Kolay, Orta, Zor, Uzman
- Geri bildirim: kafa vuruşu ve çoklu öldürme bildirimi, uçan hasar sayıları, ölünce ve raunt sonunda hasar raporu
- Ayarlar: nişangâh (önizleme, hazır biçimler, paylaşılabilir kod), fare ve tuş atamaları, silah konumu, görüntü kalitesi, ses kanalları, arayüz. Tarayıcıda saklanır

Yavaş bilgisayarda Ayarlar > Görüntü > Hazır ayar kısmından Düşük seçilebilir.

## Yayına alma

Oyun tek bir Node.js sürecidir ve WebSocket kullanır. Vercel ve Netlify gibi sunucusuz platformlarda çalışmaz; sürekli açık bir sunucu gerekir.

- **Render:** Depoyu GitHub'a gönder, Render'da *New > Blueprint* ile seç. Ayarlar `render.yaml` içinde.
- **Docker (Fly.io, Railway, VPS):** `docker build -t sur . && docker run -p 3000:3000 sur`

Sunucuyu oyunculara yakın bir bölgede aç; gecikmeyi en çok bu etkiler. Odalar bellekte tutulur, bu yüzden tek örnek (instance) çalıştır. Yeniden başlatma açık odaları kapatır.

| Değişken | Varsayılan | Anlamı |
| --- | --- | --- |
| `PORT` | 3000 | Dinlenen port |
| `MAX_ROOMS` | 20 | Aynı anda açık olabilecek oda sayısı |

## Kod yapısı

- `shared/`: iki tarafın ortak kullandığı harita, silah tablosu, hareket ve atış simülasyonu
- `server/`: oda yönetimi, hasar, modlar, botlar, navigasyon. Bütün kararları sunucu verir
- `client/`: çizim (Three.js), girdi, öngörü, HUD, ses
- `test/`: `npm test`. Bot dengesi için `node scripts/balance.mjs <zorluk>`

Yeni silah için `shared/weapons.js` (değerler) ve `client/js/profiles.js` (biçim ve simge), yeni mod için `shared/constants.js` ve `server/modes.js` değişir. Harita `shared/map.js` içinde; botların yol bulma ağı ondan otomatik üretilir.

Doku, model ve yazı tipi kaynakları ile lisansları: `client/assets/CREDITS.md`.
