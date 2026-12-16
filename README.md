# Kurgan Risk Sistemi 0.2.0

Kaplan Yazılım'ın mali müşavir **ön denetim** uygulaması. React + TypeScript + Vite. Uygulama gerçek müşteri dosyalarını tarayıcı içinde okur; ağ isteği ile bir sunucuya göndermez. Varsayılan ekran boş başlar. **Kaplan Mali Risk Puanı resmî GİB veya VDK puanı değildir.** İşaretli bulgular vergi ziyaı, kayıt dışı hasılat veya tarhiyat tespiti değildir.

## Çalıştırma ve test

Node.js 22.18+ (veya 24 LTS) kurulu olmalıdır.

```sh
npm ci
npm test
npm run build
npm run dev
```

Vite'ın gösterdiği yerel adresi açın. Derlenen dosyalar `dist/` altında oluşur. Windows'ta aynı komutlar PowerShell ya da komut isteminde proje klasöründe çalışır.

## İş akışı

1. Mükellefi ve hesap dönemini oluşturun; aynı oturum içinde farklı mükellef/dönem çalışmaları birbirinden ayrıdır.
2. Mizan, banka, POS dosyalarını yükleyin. Sayfayı, başlık satırını ve sütun eşleştirmesini doğrulayın. Önizleme ve satır hata listesi aktarımdan önce görünür.
3. Banka işlemlerini inceleyin. Gerekirse POS/Virman eşleşme referansını girin. Satış, iade, ortak, virman, önceki dönem veya satış dışı türleri **belgeyle** sınıflandırın.
4. Kaynakların dönemin tamamını kapsadığını teyit edin. İşlem olmayan dönemlerde yalnızca başlık satırı içeren banka/POS şablonu aktarılabilir; teyitli sıfır, eksik veriden ayrılır.
5. Karşılaştırılabilir beyanname net satışını, nakit/KDV/vadeli satış düzeltmelerini, kasa ve stok sayımları, 102 ekstre, 331 bakiye mutabakatı ile 131 inceleme notlarını doldurun.
6. Risk raporunu okuyun, gerekçeleri ve belge taleplerini değerlendirin. Raporu yazdırabilir veya tarayıcının yazdırma menüsünde PDF olarak kaydedebilirsiniz.

Gerçek dosyaları ve VKN gibi müşteri verilerini GitHub'a koymayın. Bu sürüm otomatik kalıcı depolama yapmaz; sayfa yenilenince veriler ve kullanıcı teyitleri silinir. Raporu kapatmadan önce kaydedin.

## Excel/CSV aktarım sözleşmesi

- `.xlsx` (çok sayfalı çalışma kitabı) ve UTF-8 `.csv` desteklenir. Eski `.xls` önce Excel'de .xlsx olarak kaydedilmeli; banka çıktısı PDF ise önce tabloya dönüştürülmeli.
- Sütun adları Türkçe eş anlamlılarla otomatik aranır; bulunamayan veya birden çok eşleşen sütunu kullanıcı seçer. Her karttaki Şablon düğmesi UTF-8 CSV başlığı indirir. Bir kaynaktaki satır sınırı 50.000, dosya sınırı 20 MB'dır.
- Tüm tutarlar TL olup hesaplama tam sayı kuruşla yapılır. Excel'de sayısal hücre veya Türkçe metin (`1.234,56`, `-500,00`) kullanın. Tarih YYYY-AA-GG, GG.AA.YYYY, tarih hücresi veya 1900 sistemi seri sayı olabilir. Hesap / IBAN / referans sütunlarını metin biçiminde tutun; kaybolmuş baştaki sıfırlar geri getirilemez.
- Mizan: Hesap Kodu | Hesap Adı (isteğe bağlı) | Borç | Alacak | Borç Bakiyesi | Alacak Bakiyesi. Borç ve alacak hareketleri aynı döneme ait olmalı; dönem sonu 6xx kapatma fişleri net satış hesabını sıfırlamamalı. Açılış/kapanış ayrımı mizanla doğrulanmalı. Bakiyeler ayrı, negatif olmayan sütunlardır. Üst hesap varsa toplam bir kez kullanılır; detay farkları ayrıca uyarılır.
- Banka: Tarih | Banka Hesabı | İşlem Referansı | Tutar | Açıklama (isteğe bağlı) | Eşleşme Referansı (isteğe bağlı). Pozitif giriş, negatif çıkış/iade. Aynı hesapta her hareketin referansı tekil olmalı. Kaynağınızda ref yoksa bankanın değişmeyen işlem/satır kimliğini ayrı sütunda oluşturun. İsteğe bağlı İşlem Sınıfı, Belge Referansı, Ortak Adı, 331 Fiş Satırı, Sözleşme / Karar, Kaynak Belgesi sütunları taslak veri olarak okunur; sınıf değerleri `unknown`, `sale`, `pos`, `transfer`, `partner`, `prior`, `other` veya ekrandaki Türkçe karşılığı. **Excel'den gelen taslaklar teyitli sayılmaz.**
- POS: Tarih (satış/iade) | Ödeme Tarihi (bankaya geçiş) | Banka Hesabı | İşlem Referansı (tekil ödeme paketi no) | Brüt | Komisyon | Net. Her satır tek banka ödeme paketini temsil etmelidir. Brüt = Net + Komisyon. Bir pakette birden fazla satış varsa bankaya geçiş paketi bazında birleştirin; farklı satış dönemlerinden paketleri uzmanla ayırın ve dönem mutabakatı yapın. İade tutarları işaretli girilir. Dönem başında bankaya geçen önceki dönem POS ile dönem sonunda sonraki dönemde bankaya geçecek POS kayıtlarını da ekleyin. 
- Yeniden yüklemede Değiştir veya Birleştir seçilir. Aynı kaynak + hesap/referans kimliği ile tekrar gelen aynı satır bir kez sayılır; farklı tutar/tarih gibi çatışmalar aktarımı durdurur. Birleştirme banka inceleme notlarını korur. Farklı referansla tekrar verilen aynı gerçek işlem otomatik kesin tespit edilemez; inceleyin.
- Mizan, POS ve banka formatlarının doğrulanması her kurumun gerçek örnek çıktısıyla ayrıca yapılmalıdır. Bu sürüm **Luca benzeri genel mizan sütunları** için eşleştirme sunar; herhangi bir Luca/banka sürümü için sertifikalı adaptör değildir.

## Mutabakat ve risk kuralları

- POS ve banka: banka hesabı, POS/referans, ödeme tarihi ve net kuruş tutarı tekil eşleşirse POS banka tahsilatı tekrar ciroya eklenmez. Ref/tutar çelişkileri veya muhtemel eşleşmeler otomatik satış sayılmaz. Belirsiz toplu/çoklu eşleşmeler manuel mutabakat gerektirir. Virman için iki farklı hesapta zıt işaretli eş tutar, tarih, işlem referansı ve belge teyidi şarttır.
- Ortak finansmanı: otomatik %65 varsayımı kaldırılmıştır. İşlem başına ortak, benzersiz dekont referansı, benzersiz 331 fiş satırı, sözleşme/karar ve kaynak belgesi ile kullanıcı teyidi gerekir. Aday hareket toplamları teyitli mizandaki 331 alacak/borç dönem hareketlerinden büyükse ayrıştırma yapılmaz. 331 kapanış bakiye mutabakatı ayrıca incelenir; dönem para akışı kapanış bakiyesi yerine kullanılmaz. Sistem belirtilen referansların gerçekliğini kendisi onaylamaz; muavin ve belgeleri mali müşavir kontrol eder.
- Ciro: mizan net satış = 600–602 alacak-borç hareketi eksi 610–612 borç-alacak hareketi. Döneme ait POS brüt + doğrulanan doğrudan banka satış/iadesi + yalnızca döneme ait nakit brüt − bu tahsilata dahil net KDV + dönem sonunda tahsil edilmemiş net satış; sonuç mizan net satışı ile karşılaştırılır. Ayrıca belgeyle teyitli ve aynı kapsamda düzeltilmiş beyanname net satışı ayrı olarak mizanla karşılaştırılır; ham KDV matrahı eşdeğer sayılmaz. İki farkın yüksek risk puanı esas alınır. Satış dışı girişler, önceki dönem tahsilatları, banka virmanları ve POS banka ödemeleri belgeli biçimde ayrılır. Belirsiz hareket veya teyitsiz girdi varsa fark geçicidir, ciro puanı hesaplanmaz. Karma dönem POS paketleri, nakit-bankaya yatırma, alacak devri, mahsup gibi özel durumlar manuel inceleme ve belge bazında düzeltme gerektirir.
- 100: bakiye yönü, sayım ve satışa oran. 150–153/157: maliyet bazlı stok ve sayım, negatif bakiye, 620–623 maliyet / ortalama stok (varsa açılış stoku). 158 karşılık ve 159 avans ayrı gösterilir. 131: ters/yüksek bakiye, yaşlandırma ve adat inceleme notu. 331: ters bakiye, belgeli ve açıklanması gereken bakiye ile dönem hareketi doğrulaması. 102 ile ekstre kapanışı; 120 ve 500 için puan dışı uzman kontrol notları.
- Varsayılan ağırlıklar: ciro 30, kasa 15, stok 15, 131 15, 331 15, belge 10. İç eşik ve puan çarpanları yazılımsal ön denetim tercihleridir, yasal sınır veya resmî olasılık değildir. Her bulgu kendi amaç, tutar, formül, gerekçe ve önerisini taşır. Ağırlıklı kapsam %100 olmadığında bütünleşik puan gösterilmez; sıfır ağırlık açıkça kapsam dışındadır. 0–29 düşük, 30–59 orta, 60–79 yüksek, 80–100 kritik.

## Test

`tests/risk.test.mjs` sentetik verileri kullanır. `tests/fixtures/sentetik-veriler.xlsx` gerçek bir XLSX yapısında, uydurma mükellef ve işlemlerle oluşturulmuştur. Hiçbir gerçek mükellef verisi testlerde bulunmaz.

Onay planındaki örneğin beklenen sonucu: 1.500.000 TL banka girişi − 780.000 TL net POS − 200.000 TL belgeli ortak girişi − 100.000 TL virman = 420.000 TL doğrudan satış tahsilatı; + 800.000 TL POS brüt = **1.220.000 TL** brüt satış tahsilatı. KDV ve diğer dönem düzeltmeleri ayrıca yapılır. Bu örnek ve mükerrer kayıt, iade, dönem geçişi, geçersiz Excel, eksik belge/veri, üst/alt hesap, sıfır ciro ve ağırlık testleri otomatik olarak çalıştırılır.
