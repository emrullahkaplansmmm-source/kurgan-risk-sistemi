# Kaplan Strateji

Resmî React 19 ve Vite 7 paketlerini kullanan, 16×16 kare haritalı RTS oyunu.
Uygulama bu dizinde bağımsız olarak çalışır; özel veya vendored React/Vite runtime'ı içermez.

## Kurulum ve çalıştırma

Node.js 24 LTS önerilir; Node.js 22.12 ve üzeri 22.x sürümleri de desteklenir.
Depo kökünden:

```bash
cd kaplan-strateji
npm ci
npm run dev
```

Sunucu varsayılan olarak yalnızca yerel bilgisayara bağlanır. Yerel ağdan erişim
gerektiğinde açıkça `npm run dev -- --host 0.0.0.0` kullanın.

```bash
npm test
npm run build
npm run preview
```

Build çıktısı `dist/` dizinindedir. `preview` yerel build kontrolü içindir;
yayın için `dist/` içeriğini statik dosya sunucusunda barındırın.
Bir alt URL yolunda yayınlanacaksa `vite.config.js` içindeki `base` ayarını o yola uyarlayın.
Bağımlılık güncellemelerinde `package.json` ve `package-lock.json` birlikte commit edilmelidir.

## Oynanış

- Başlat/Duraklat ile simülasyonu kontrol edin; Yeniden Başlat tüm durumu sıfırlar.
- Asker ve tank üretimi altın ve enerji tüketir. Üretim alanı doluysa kaynak harcanmaz.
- Haritadaki mavi inşa noktalarına tıklayarak savunma kulesi kurun.
- Birlikler maden karesinde veya bitişiğinde her tur altın toplar; kalan miktar haritada gösterilir.
- Seviye, geçen turlara ve düşman üssüne verilen hasara göre artar; yükseliş kaynak bonusu sağlar.
- Düşmanlar dalgalar halinde gelir; kalan tur sayısı üst panelde gösterilir.
- Birlikler kayalıkların çevresinden ilerler. Düşman üssünü yıkın; kendi üssünüzü koruyun.
- Zafer veya yenilgiden sonra yeni oyun için Yeniden Başlat kullanın.

## Dosyalar

- `src/main.jsx`: React giriş noktası.
- `src/App.jsx`: arayüz ve simülasyon zamanlayıcısı.
- `src/game/engine.js`: durum geçişleri, savaş, madenler, seviyeler ve dalgalar.
- `src/game/engine.test.js`: Node test runner ile oyun mantığı testleri.
- `src/styles.css`: görünüm ve mobil yerleşim.

PR #3'ün standart scaffold'u temel alınmıştır. PR #2'den maden toplama,
seviye ve saldırı dalgası davranışları uyarlanmıştır; `vendor/` paketleri taşınmamıştır.
GitHub Actions kurulumu, testleri ve production build'i doğrular.
