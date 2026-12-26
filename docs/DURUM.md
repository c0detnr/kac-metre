# Kaç Metre | İlerleme kaydı

[Godot tasarımı](GODOT.md) · [Telsiz ve ses](TELSIZ.md) · [Web kuralları](OYUN.md) · [Web mimarisi](MIMARI.md) · [Görsel referans](GORSEL.md)

## Three.js web | Aktif geliştirme

- [x] Tamamlandı — 2026-12-26 · Tank dalı main ile birleşti, metinleri İngilizce. Çevrede hep üç tank var, haritada işaretli; geride kalanın ve yananın yerine yenisi gelir. Node 153/153. Başsız Chromium'da 8 paraşütle inişte en yakın tank 11-31 m, ardından 50 sn'lik yürüyüşlerde ortanca 21-37 m, en çok 65 m. Binme, sürme, yanma ve yenilenme hatasız.
- [x] Tamamlandı — 2026-12-26 · Sık ve alçak F-35 geçişleri: savaşta ~20 sn'de bir (önce ~60), en az 24 m, çatıların 9 m üstü. Üç yeni kayıt (ElevenLabs, 270 kredi) ve altında bas. Ölçüm: yaklaşma -50 dB, kükreme 0,3 sn'de -16 dB, kırpılma yok. Chrome'da geçişler görüntülendi, kulakla dinlenmedi. Node 142/142.
- [x] Tamamlandı — 2026-12-26 · G ile el bombası (serbest harita): sınırsız, 0,9 sn'lik atış, baktığın yere 9-32 m, yere ya da duvara değince patlar. Chrome'da M416 ve RPG ile atış, art arda basma ve atış sırasında silah değiştirme denendi. Node 140/140.
- [x] Tamamlandı — 2026-12-26 · Haritanın solunda silah siluetleri: 1 M416, 2 RPG, 3 dron. Eldeki beyaz, ötekiler gri, hazır olmayan dron soluk. Dron 5'ten 3'e alındı, haritanın üstündeki silah yazısı kalktı. Chrome'da üç seçim, dron uçuşu ve büyük harita denendi. Node 139/139.
- [x] Tamamlandı — 2026-12-25 · Sürülebilir Leopard tankı (serbest harita): T ile bin ve in, kule, top, ezme, zırh ve yanma. Node 149/149. Başsız Chromium'da paraşütle iniş, tanka yürüme, sürme, ateş, isabet, yanma ve yeniden yerleşme hatasız. Beş tohumda, başlangıç çevresindeki 150 m'lik karede tank yolun %92-93'üne varabiliyor (hesapla). Tank kare süresine yaklaşık 3 ms ekliyor (Intel, 1920×1080, 32,2 → 34,9 ms).
- [ ] Tank: motor sesi kulakla dinlenmedi, sürüş hissi elle denenmedi.
- [x] Tamamlandı — 2026-12-25 · Uçaktan atlayış. Helikopterin yerini F-35 aldı (19 bin üçgen, 1 MB). Bölge haritadan seçiliyor, kanopiden atlanıyor, uçak ardından vuruluyor, paraşütle iniliyor. Node 136/136. Chrome'da 16 tohumda rastgele inişin hepsi açık zemine oldu, ardından 20 sn savaş hatasız. Intel, 1920×1020: uçakta ortanca kare 16,7 ms, paraşütte 33,2 ms; uçakta bir kez 133 ms takılma. Sesler kulakla dinlenmedi.
- [ ] Devam ediyor — 2026-12-25 · Sonsuz dünya 5–7. Tohumlu arazi ve parça yükleme, yollar, nehirler, yerleşimler ve bölgesel atmosfer.
- [x] Tamamlandı — 2026-12-25 · [Şehir planı, 1. aşama](SEHIR.md). Şehir yaklaşık 270 m, sokaklar kıvrılıyor, binalar sokağı izliyor, pazar meydanı ve avlular var. Oyun köprünün yakınında başlıyor, dört yandan banliyö, sanayi, siper hattı, çamlık veya çiftliğe çıkılıyor. Başsız Chromium'da tohum 42 ve 123 görüntülendi. 150 sn hızlandırılmış çatışmalı koşuda şehirden kıra çıkıldı ve ikinci şehre varıldı, hata yok. Kare süresi `4030a8e` ile aynı düzeyde. Node 118/118.
- [ ] Şehir 2–6. aşamalar: sokak kaplaması, yeni binalar, savaş izi, nehir ve köprüler, sekiz karakter. Elle oynanış ve telefon denenmedi.

**25 Aralık 2026 — [Sonsuz açık dünya planı](SONSUZ-DUNYA.md).** Her oturumda yeni savaş, serbest hedef seçimi, fiziksel şarjör kontrolü, yoğun siper baskısı, daha sık dron ve hareketsiz oyuncunun düştüğü yerde garantili kurtarılması kaydedildi. Mevcut web akışlarıyla karşılaştırıldı. Yol uzunluğu hedefi, tuşlar ve süreler öneri aşamasında. Oyun kodu değişmedi, oynanış testi yapılmadı.

- [x] Tamamlandı — 2026-12-25 · Fiziksel şarjör kontrolü (sonsuz dünya, 1. adım), serbest harita. Mermi sayıları ekrandan kalktı. V basılı: şarjörü çıkarıp bak, R: en dolu yedeği tak. Her şarjör kendi sayısını taşır, boş silah kendiliğinden dolmaz. Altı silahın beslemesi modelde görünür. Chrome’da M416 gündüz ve gece dolu, yarım, son fişek ve boş ayırt edildi. İnceleme, yarıda kesme, vurulma, ölüm, silah değiştirme, bırakıp geri alma ve ikmal betikle denendi, sayılar korundu. Eski üç harita açılıyor. Node 106/106.
- [x] Tamamlandı — 2026-12-25 · Şarjöre bakarken şarjör gövdeye ve kaskın önündeki yuvaya girmiyor. Ayakta, yürürken, çömelik, alçak siper ve yüksek siperin iki ucu Chrome’da görüntülendi. Altı kask ve ekipman düzeni denendi. Pompalı ve RPG ayakta da okunuyor. Node 106/106.
- [x] Tamamlandı — 2026-12-25 · Ağır çatışma ve yerde kalma (serbest harita). Yalnız M416 ve sırtta nişangâhsız RPG; yedek ve dron sınırsız, dron 5 sn'de geri gelir. Ganimet, bandaj, kanama ve tutukluk kalktı. Aynı anda 2-4 düşman dronu (dalan, bombacı, keşif). Vurulan oyuncu düştüğü yerde kalır, dost en geç 20 sn'de kaldırır. Chrome'da teçhizat, şarjör, dronun dönüşü (5,1 sn), düşme ve kurtarma (10,7 sn) denendi; 240 sn hızlandırılmış savaşta 6 düşüş, hata yok. Node 120/120.
- [x] Tamamlandı — 2026-12-25 · Koşu animasyonu: dik gövde, uzun adım, adım sesi ayak basışına bağlı. Oyundan ve yandan karelerle karşılaştırıldı.
- [x] Tamamlandı — 2026-12-25 · Kasma. Savaş ortasında derlenen shader'lar (280-550 ms donma) açılışa alındı; kalan en uzunu 13 ms. Kare yetişmeyince iç çözünürlük 1,5'ten 1'e kademeli iner, ışık ve efektler aynı. Intel UHD, 1920×1020, gece fırtınası, başsız Chrome: 15-23 FPS yerine 36-60 FPS (çoğu 39). Açılış önbelleksiz 12,6 sn'den 15 sn'ye çıktı.
- [x] Tamamlandı — 2026-12-25 · Yeni şehir ile ağır çatışma birleştirildi. Node 125/125. Chrome'da 240 sn hızlandırılmış savaş hatasız (8 düşüş). Gece fırtınasında başlangıç noktasında ilk 5 sn'den sonra 54-59 FPS, oran 1,2. Hareketli uzun oturum ölçülmedi.
- [x] Tamamlandı — 2026-12-25 · Yerde kalırken fareyle 360° bakış; gövde yerinde kalır. Chrome'da dört yön görüntülendi, Node 125/125.
- [x] Tamamlandı — 2026-12-25 · Şarjör ve roket bitince otomatik dolum. Chrome'da M416 ve RPG'de tetik basılıyken ve dolum sırasında vurulunca denendi, dron uçarken denenmedi. Node 125/125.
- [x] Tamamlandı — 2026-12-25 · Dron azaldı (240 sn'de 8), düşman arttı (ortalama 10, tavan 14), çatı altındaki oyuncuyu dron bulamıyor. Chrome'da ev içinde 60 sn: 0 dron. Node 126/126. Kare süresi yeni asker sayısıyla ölçülmedi.
- [x] Tamamlandı — 2026-12-25 · Şehir 2 ve 5: asfalt, kaldırım, bordür, direk ve kablolar; 38 m'lik nehir, rıhtım, büyük, çökmüş ve yaya köprüsü. Node 128/128. Chrome'da 360 sn hızlandırılmış savaş hatasız. Ekran kartı süresi önceki sürümle aynı düzeyde (yön başına 23-31 ms, 1920×1020, oran 1,5). Köprüde çatışma elle denenmedi.
- [x] Tamamlandı — 2026-12-25 · Şehir 3 ve 4 birleşti: 34 bina kalıbı, girilebilir zemin kat, altı savaş sahnesi ve sık siper. [Görüntüler](sehir-savas.jpg). Node 134/134. Chrome'da tohum 42 ve 7'de 390 sn'lik hızlandırılmış savaş hatasız. Ekran kartı süresi önceki sürümle dönüşümlü ölçümde aynı düzeyde. Açılış önbelleksiz yaklaşık 17 sn; oyun ortasında bir kez 99 ms'lik duman derlemesi kaldı.
- [x] Tamamlandı — 2026-12-25 · Yerde yatarken ölüm müziği çalıyor, kalkınca söner. Chrome'da art arda iki düşüşte başlama ve bitiş çağrısı doğrulandı, kulakla dinlenmedi.
- [x] Tamamlandı — 2026-12-25 · Gerilim müziği bağlandı (dron kilidi, yoğun ateş, ağır yara; hızlandırılmış savaşın %29-39'u) ve duyulur düzeye çıktı. Kurtarma hızlandı: saran dost vurulmaz, bekleme 3-6 sn, sınır 15 sn. Chrome'da 20 düşüşte ortalama 12 sn, en uzunu 15 sn (önce 10 düşüşte 18 sn). Node 134/134. Müzik kulakla dinlenmedi.
- [x] Tamamlandı — 2026-12-25 · Kurtarılan oyuncu çömelmeden ayağa kalkıyor. Chrome'da kalkar kalkmaz koşu hızı ölçüldü. Node 134/134.
- [ ] Yeni düşme sesi, dron yoğunluğu ve koşu hissi elle ve kulakla denenmedi. Eski şerit haritalarında bandaj, tutukluk ve ganimet duruyor.
- [ ] Şarjör kontrolü: yüksek siperde kask RPG roketinin bir kısmını örtüyor; çıkarma ve takma sesi kulakla dinlenmedi, kare süresi ölçülmedi, karanlık iç mekânda okunurluk ve elle oynanış hissi denenmedi.

**25 Aralık 2026 — Oynanış fikirleri.** Ternograd'ın köprü çevresi, çatışma temposu ve yeniden doğma akışı koddan incelendi. Dostların tuttuğu hattın metreyle izlenmesi, sisle geçiş ve gece aydınlatmasının görünürlüğe etkisi öneri aşamasında. Tasarım kararı alınmadı, oyun kodu değişmedi ve oynanış testi yapılmadı.

**25 Aralık 2026 — Açık harita planı.** Serbest WASD hareketi ve düzensiz yerleşimli 600×600 m Ternograd haritası [planlandı](HARITA.md), yerleşim onaylandı. Kod yazılmadı, oyun testi yapılmadı.

- [x] Tamamlandı — 2026-12-25 · Ternograd 1. aşama: 140×120 m köprü çevresi, WASD, 360° kamera, Space ile siper, her yönden düşman, ölünce dost mevzide doğma. Bilgisayarda varsayılan harita. Intel UHD, 1080×608, Chrome: 25 sn otomatik çatışmada kare süresi ortanca 16,7 ms, %95 16,9 ms, iki takılma (en uzunu 333 ms). 90 sn hızlandırılmış çatışmada 6 düşman, 2 ölüm, hata yok. Duvar siperi 18 denemede 15 kez tuttu. Node 93/93.
- [x] Tamamlandı — 2026-12-25 · 0 ile serbest kamera, sağ altta kâğıt minimap, M ile büyük harita. Chrome’da iki boyut da görüntülendi, harita çizimi 0,02 ms. Node 94/94.
- [x] Tamamlandı — 2026-12-25 · Korku ve duygu: karanlık iç mekân ve fener, yaralı dostu sürükleme ve sarma, ölünün telefonu, büyük patlamadan sonra sessizlik. Chrome’da yedi senaryo görüntülendi. Fener kapalı, açık ve aç-kapa bölümlerinde ortanca kare 17 ms, en uzunu 167 ms. Çatışmalı ölçümler bilgisayar yükü yüzünden tutarsız, tekrar gerekiyor. Sesler kulakla dinlenmedi. Node 96/96.
- [x] Tamamlandı — 2026-12-25 · [Oyuncunun FPV dronu](DRON.md), tuş 5. Düşman dronu ve bombası artık duvardan ve çatıdan geçmiyor. Chrome’da kalkış, uçuş, vuruş, bırakma ve vurulunca kopma denendi. 240 sn hızlandırılmış çatışmada 23 uçuş, 2 ölüm, hata yok. Node 104/104.
- [ ] Ternograd: elle oynanış hissi, ses yönleri, iki takılmanın nedeni, telefon kontrolleri, suya isabet efekti.
- [ ] Devam ediyor — 2026-12-25 · Yan mevzi anonslarını kaldır, altı silahı sabit 1× kırmızı noktaya geçir. Silah değiştirme, ikmal ve Chrome kontrolleri bekliyor.

- [x] Tamamlandı — 2026-12-25 · [Yan mevziye isabet](yan-mevzi.jpg) ve [Merkez çağrısı](yan-mevzi-telsiz.jpg). Chrome’da 1080×608 gece sağanağında P panelinden denendi. Dost sayısı 3’ten 2’ye indi. Baş koruma, iki altyazı ve oyunun sürmesi doğrulandı. 19 saniyelik tarayıcı ses kaydında ıslık, patlama, boğulma, çınlama ve iki Türkçe çağrı dinlendi. Kaçan dost ve yeniden başlatma dahil Node testleri 45/45.
- [x] Tamamlandı — 2026-12-25 · Hava, vakit, dron, helikopter, izli mermiler, duman ve siper ayrıntıları. Kış, kuru öğle, fırtınalı akşam ve gece sağanağı Chrome’da görüntülendi. 155 sn hızlandırılmış simülasyonda hava kıştan açığa, ardından yağmura ve vakit geceden sabaha geçti. Üç haritada 44,2 cm krater ve sıfırlama ölçüldü.
- [ ] 2026-12-25 · Performans takibi sürüyor. 960×540 başsız Chrome’da simülasyon sonundaki 110 karelik ölçümde ortanca 22,2 ms ve 95. yüzdelik 308,9 ms. 1080×608 yan mevzi denemesinde yaklaşık 380 bin üçgen görüldü. Takılmaların kaynağını ayır, uzun gerçek zamanlı oturumda ve telefonda ölç. Sesli rastlantısal hikâye şu anda yan mevziyle sınırlı.

**24 Aralık 2026 — Planlama.** Godot çalışması askıda. Mevcut web sürümünün görünümü ve oynanışı korunacak. [Tasarım planındaki](GODOT.md) eksik özellikler önce mevcut bir haritada denenecek. Web kodu ve tasarım belgeleri karşılaştırıldı. Oyun kodu değişmedi, oyun testi yapılmadı.

**24 Aralık 2026 — Kullanıcı seçimleri.** İlk hedef itch.io tarayıcı sürümü. İlk harita Siper Hattı. Mevcut görsel tarz korunarak ayrıntı artırılacak. İlk öncelik geliştirici paneli, silahlar ve [üç boyutlu optikler](GORSEL.md). Kod incelemesinde silah üstü modeller ile nişan sırasında ekrana çizilen gövdenin ayrı olduğu doğrulandı. Henüz uygulama ve oyun testi yapılmadı.

**24 Aralık 2026 — Atış ve kamera kararı.** Omuzda crosshair açık, optik isteğe bağlı. Belirgin lens ve pozlama efektleri kullanılacak. Silah önce yönelecek, kamera hafif gecikmeyle takip edecek. Mevcut kodda nişan ekran merkezinden hesaplanıyor. Yeni davranış henüz uygulanmadı ve oyun testi yapılmadı.

- [x] Tamamlandı — 2026-12-24 · Siper Hattı varsayılan oldu. Chrome’da 1080×608 yağmurlu sahnede omuz kamerası ve uzak asker kontrastı karşılaştırıldı. Gece tek atışta namlu ışığının ekranı kaplaması azaltıldı.
- [x] Tamamlandı — 2026-12-24 · Silaha özgü tepme ve toparlanma, dinamik crosshair ve 3B nişangâhlar. Altı silah, gez, kırmızı nokta, holo, 2×, 3×, AUG ve 4× tarayıcıda görüntülendi. Tek atış ve seri denendi. Node testleri 36/36.
- [x] Tamamlandı — 2026-12-24 · Panel F1 yerine P ile açılıyor. Yerel Chrome testinde P ile durma ve ikinci P ile oyuna dönüş doğrulandı. Ekipman, kamera, geri tepme, vakit, hava, ölümsüzlük, mühimmat ve yapay zekâ ayarları eklendi. Gömülü pencerede F1 giriş sorunu görüldü. Gömülü pencerede yeni P kısayolu ayrıca denenmedi. Paketleme durduruldu, yayın yapılmadı.
- [x] Tamamlandı — 2026-12-24 · Kırmızı nokta açık refleks modeline çevrildi: çerçeveli cam, kademe düğmesi, tırtıllı ışık yuvası, vidalı ray bağlantısı. Silah üstü ve gözden bakış aynı modeli kullanıyor. M416, AUG ve pompalıda Chrome ile görüntülendi. `dev/render.html` sahnesinde nişan görünümü açıldı. Node testleri 40/40.
- [ ] Büyütmeli görüntüde ikinci kamera maliyetini azalt. 1080×608 örneğinde 3× ile yaklaşık 297 bin üçgen görüldü. Tüm mesafelerde geçiş isabeti, gerçek telefon ve uzun performans testi bekliyor.
- [x] Tamamlandı — 2026-12-24 · [Asker hazırlığı](asker-hazirlik.png) açılışta ve P panelinde. Yüz, sakal, ten, kask, maske, gözlük, kamuflaj, ekipman ve izler mevcut iskelete bağlandı. Beş kumaş arma sağ omuz ve göğüste birlikte değişiyor. [Omuz kamerası](asker-omuz.png) Chrome’da kontrol edildi. Döndürme, yakınlaştırma, kaydetme, vazgeçme, yenileme, yeni el, P ile durma ve dönüş, kayıt engeli ve dokunmatik emülasyonu geçti. Node 44/44.
- [ ] Gerçek telefonda ve itch.io içinde asker hazırlığını, uzun oturum performansını ve farklı pozlarda parça temaslarını kontrol et.
- [ ] A/D geçişlerini koruyup W/S ile ileri ve geri siper geçişlerini genişlet.
- [ ] Oyuncu FPV dronunu ve telsiz desteğini sonraki aşamalarda bağla.

## Geliştirme araçları

- [x] Tamamlandı — 2026-12-23 · Codex için Claude Opus 5.6 alt ajan aracı kuruldu. MCP kaydı doğrulandı. Geçici klasörde `medium` ile dosya okuma ve `high` ile dosya yazma denendi.

## Godot 4 | Sonsuz Cephe

**23 Aralık 2026 — İlk oynanabilir sürüm.** Godot 4.7.2 ile `godot/project.godot` dosyasını açıp F5 ile çalıştır. Enter Sonsuz Cephe'yi başlatır, ölümden sonra yeniden başlatır. Serbest denemede de ateş edebilirsin. Sağ tuşu basılı tutarak omuzla, kısa tıklayarak optiğe gir ve çık. Sol tuş ateş eder, R şarjör değiştirir. A/D ve W/S ile altı sabit nokta arasında geç. Esc fareyi bırakır, sol tık geri alır. F1 paneli açar.

**Takip kuralı.** İşe başlayınca satırı `[ ] Devam ediyor` olarak güncelle. Uygulama doğrulanınca aynı satırı `[x] Tamamlandı` yap, tarihi ve doğrulama sonucunu ekle. Kısmen biten işleri böl. Test edilemeyen veya engellenen kısmı açık bırak ve nedenini yaz. Tasarım değişirse ilgili belgeyi de güncelle.

### Hazırlık

**23 Aralık 2026 — İş bölümü önerisi.** Ana ajan mimariyi, kamera ve siper davranışını, yakın plan modelleri, orman atmosferini ve entegrasyonu üstlenecek. Opus 5.6 alt ajanlarına F1 paneli, küçük çevre modelleri ve test senaryoları önerildi. Plan tasarım ve iş listesiyle karşılaştırıldı. Kod yazılmadı, oyun testi yapılmadı.

- [x] Tamamlandı — 2026-12-23 · Godot tasarımı ve geliştirme sırası kaydedildi. Kamera, hareket, grafik hedefi, günümüz ortamı, sonsuz mod ve son üç karakter kararı kontrol edildi.
- [x] Tamamlandı — 2026-12-23 · Telsiz işlevleri ve Türkçe metin taslağı kaydedildi. Tüm replikler tek Merkez sesi için yazıldı.
- [x] Tamamlandı — 2026-12-23 · Konuşmasız atmosfer taslağı oluşturuldu. 20 saniyelik MP3 hatasız çözümlendi. Dinleme değerlendirmesi bekliyor.

### 1. İlk oynanabilir orman sahnesi

- [x] Tamamlandı — 2026-12-23 · Ayrı Godot projesi, test sahnesi ve girişler kuruldu. Intel UHD Graphics üzerinde 1280×720 Vulkan Forward+ ile açıldı. Geçiş ve kamera testi geçti. Web testleri 35/35.
- [x] Tamamlandı — 2026-12-23 · Opus 5.6 F1 paneli bağlandı. Açma, kapama, panel açıkken hareket girişini engelleme, görüş açısı ve hassasiyeti sahne yeniden kurulunca yükleme ve sıfırlama testleri geçti. Tekrar için godot dizininde `godot --headless -s tests/smoke.gd`.
- [x] Tamamlandı — 2026-12-23 · [Orman test sahnesi](orman-test.png) için engebeli arazi, çamurlu yol, çam ağaçları, kum torbası kumaşı ve F1 sis ayarı eklendi. Intel UHD 1280×720 Forward+ ile 25 m'deki test silüeti 0,005 ve 0,026 yoğunlukta seçildi, 0,055'te zor seçildi. Varsayılan 0,026. Sis ayarının saklanması ve sıfırlanması hem grafik modunda hem başsız testte geçti.
- [x] Tamamlandı — 2026-12-23 · [Omuz kamerası](cephe-omuz.png), [siper](cephe-siper.png) ve [optik](cephe-optik.png) görüntüleri. Orman zemini, çamur, kabuk, keten ve metal kaplamaları, yakın çam dalları, kütükler, otlar, tel engeller, yanan araç, duman ve yağmur eklendi. Kask ve üniformanın yakından görünüşü, M416 ve karşıdaki askerler Vulkan görüntülerinde kontrol edildi. [Kaynaklar ve test komutları](GODOT-VARLIKLAR.md).
- [x] Tamamlandı — 2026-12-23 · Web askerinin iskeleti, M416, taktik ekipman, eğilme, omuzlama, koşu ve şarjör değişimi Godot'a aktarıldı. smoke.gd ile geçişler ve üç kamera görüntüsü, combat.gd ile şarjör doğrulandı.
- [x] Tamamlandı — 2026-12-23 · TPS, omuz ve ADS aynı hedefte denendi. combat.gd ile 1280×720 görüntüde ADS merkez hatası 0,07 piksel ölçüldü.
- [x] Tamamlandı — 2026-12-23 · Fiziksel kırmızı nokta, dinamik nişangâh, namlu engeli, geri tepme, kovan ve isabet testleri geçti. Web sesleri yerel çalınıyor. Ses dengesi kulakla değerlendirilmedi.
- [x] Tamamlandı — 2026-12-23 · Altı açılı siper, ahşap, sac ve kum torbası. Ön sıradaki iki geçişte çakışma bulundu ve rota düzeltildi. routes.gd ile 14 yönlü bağlantı 24 cm yarıçaplı gövde denetiminden geçti. Dekoratif otlar ve teller bu denetime dahil değil.
- [x] Tamamlandı — 2026-12-23 · combat.gd ile üç isabette tek torbanın görsel ve fiziksel olarak kalkması, boşluktan atış, kapalıyken kör ateş kontrol edildi.
- [x] Tamamlandı — 2026-12-23 · [Hasarlı siper](cephe-hasar.png). Webdeki tek hücrelik kemer ve zemine bağlantı kuralları Godot'un 4×5 bloklu siperlerine uyarlandı. support.gd tek delik, iki boşlukta çökme, isabet izi ve desteksiz ahşap ve sac blokları doğruladı. Vulkan'da torba görüntüsü ile çarpışma konumu eşleşti. Küçük parçalar görsel, araziye oturup 6–9 saniyede kayboluyor.
- [ ] Devam ediyor — Varillerin zincirleme patlamasını, siper korumasını ve yerde kalan molozları web referansıyla karşılaştır.
- [x] Tamamlandı — 2026-12-23 · Düşman dalgaları, ölüm ve Enter ile yeniden başlatma bağlandı. waves.gd ile üç isabetli hedef, ikinci dalga, ölüm ve sıfırlama Intel UHD Vulkan üzerinde geçti.
- [x] Tamamlandı — 2026-12-23 · routes.gd içinde dalgalar hızlandırılarak 101. dalgaya kadar geçildi. Aynı anda en fazla dokuz düşman tutuldu. Gerçek süreli uzun oturum ayrıca bekliyor.

### 2. Karakter ve çatışma sistemleri

- [x] Tamamlandı — 2026-12-23 · M416 omuzdayken iki kol için gerçek zamanlı ters kinematik eklendi. support.gd beş nişan açısı ve üç geri tepme düzeyinde iki bileğin tutuş noktalarına uzaklığını 1 mm'nin altında ölçtü. Şarjör değişimi ve koşu örneklenmiş hareketleri kullanıyor.

- [ ] Yüz, maske, gözlük ve kaskı bağımsız seç. Farklı kombinasyonlarda model taşmalarını kontrol et.
- [ ] Beş bayrağın her birini omuz ve göğüste birlikte göster. Seçimi yeniden başlattıktan sonra doğrula.
- [ ] Ekipman teması, askı, sırt silahı, çamur, ıslaklık ve bandaj görünümünü dene.
- [ ] Yüksek yoğunluklu yaralanma efektleri, kanama, turnike ve bastırılmayı oyunda doğrula.
- [ ] Rastgele isimsiz dostların siper seçimi, ateş etme, kayıp ve takviye davranışını test et.
- [ ] Altı silah, iki yuva, yerden alma, optik uyumu, şarjör ve tutukluk sistemlerini doğrula.
- [ ] Holografik ve büyütmeli optiklerin görüşünü ve kare süresine etkisini test et.

### 3. Telsiz ve FPV

- [ ] Olaylara bağlı telsiz uyarıları, altyazı, öncelik ve tekrar önlemeyi kayıtsız dene.
- [ ] T menüsünde destek isteme, iptal, teslimat ve bekleme sürelerini doğrula.
- [ ] İlk kayıtlar için replikleri seç. Üretim istendiğinde tek Türkçe ElevenLabs sesiyle kaydet ve oyunda yerel oynatmayı doğrula.
- [ ] Q ile sipere eğilme, çantadan katlı dronu çıkarma, açma ve kumandayı kaldırma animasyonlarını dene.
- [ ] FPV kamerası, uçuş, sinyal, pil, çarpma, patlama, iptal, vurulma ve bedene dönüşü test et.
- [ ] Dron sayısını çanta modeli ve ikmalle eşleştir. Uçuşta dünya ve siper hasarı sürsün.

### 4. Haritalar ve doğrulama

**2026-12-23 · Intel UHD Graphics, Godot 4.7.2, Vulkan Forward+, 1280×720.** Üç düşmanlı ilk dalgada, dikey senkronizasyon kapalıyken her kamera için 35 karelik son kısa ölçüm. Tabloda ortanca ve 95. yüzdelik kare süreleri milisaniye cinsinden verildi. Önceki çalıştırmalarda performans modunda 35–39 ms ortancalar da görüldü. Uzun çatışma boyunca sabit kare hızı doğrulanmadı.

| Kamera | Kalite | F1 performans modu |
|---|---|---|
| Siper | 45,4 / 60,9 | 23,0 / 32,0 |
| Omuz | 41,7 / 54,5 | 22,7 / 34,7 |
| Kırmızı nokta | 43,2 / 55,7 | 26,6 / 36,0 |

- [ ] Siper hattı ve konvoyu taşı. Farklı harita tohumlarında alternatif geçişleri dene.
- [ ] Vakit, hava, ışık, duman ve atmosfer seslerini birlikte test et.
- [ ] Geliştirici panelindeki sistem testlerini, serbest kamerayı ve performans göstergelerini tamamla.
- [ ] Orta sınıf PC'de yoğun çatışma, optik ve patlama performansını ölç. Uzun sandbox oturumunu ve yeniden başlatmayı kontrol et.

---

## Web prototipi | 2026-12-23 referans durumu

Aşağıdaki kayıt Three.js sürümüne aittir. Godot ilerlemesi yukarıda izlenir.

**Oynanıyor:** üç harita (siper hattı, orman, konvoy), dört vakit ve hava, iki silah, 6 silah, 4 nişangâh, dost birlik, eriyen siper, turnike, tutukluk, bastırılma, bomba, düşman dronu, top.

**Yarım: oyuncunun FPV dronu (Q).** Ses, kamera (`mode: 'fpv'`) ve asker animasyonu hazır; `src/game.js`'e bağlanmadı. Kurallar `docs/OYUN.md`, notlar `docs/MIMARI.md`.

**Bilinen eksikler**
- Fare kilidi ve Esc ile durma gerçek tarayıcıda denenmedi. Gerçek telefon hiç denenmedi.
- En ağır an 160 çizim, 433 bin üçgen (bütçe 150 / 250 bin). Seyrek ~460 ms takılma, nedeni bilinmiyor.
- Uyumsuz nişangâhta yazı "tak" diyor. Sesler kulakla dinlenmedi.
- Bot ölçümü: el medyanı 193 sn (124-311), hedef 3-5 dk. Ayar: `src/rules.js` `WAVES`, `ENEMY`, `WEAPONS`.

**Fikirler (karar bekliyor):** el bombası, topçu desteği, sis bombası, yaralı dostu kurtarma.
26 Aralık 2026 · It Already Saw You menü logosu hazırlandı. PNG 1920×766 doğrulandı. Menüde denenmedi.
26 Aralık 2026 · Web ana menüsüne logo eklendi, içerik ortalandı. npm test 140/140 geçti. Tarayıcıda görsel kontrol bekliyor.
- [x] Tamamlandı — 2026-12-26 · Ana menü dron yayını oldu: logo ve dört satır solda, asker sağda hedef köşesinde, kontroller ayrı listede, girişte kilitlenme ve kesilme. Yayından atlayışa geçerken çıkan `updateFeed` hatası düzeltildi. Chrome'da serbest harita, siper, orman, yatay ve dikey telefon emülasyonu, klavye akışı, panel, asker hazırlığı ve atlayışa geçiş hatasız. Aynı koşulda FPS 20,3 yerine 21,4 (1920×862, akşam yağmuru, başsız Chrome). Node 140/140. Gerçek telefon denenmedi.
- [x] Tamamlandı — 2026-12-26 · Oyun hep akşam ve fırtınayla başlıyor. Web oyununun bütün metinleri İngilizce. Esc menüsü yenilendi (Resume, Soldier, Controls, Main menu), saha ayarları ana menüden kalktı. ElevenLabs ile menü müziği (`music_menu`, iki deneme 600 kredi). Chrome'da serbest harita ve siperde duraklatma, asker hazırlığı, devam, P paneli, ana menüye dönüş ve ikinci oyun hatasız; duraklayınca oyunun ses bağlamı donuyor, müzik sürüyor. Node 140/140. Müzik kulakla dinlenmedi.

- [x] Tamamlandı — 2026-12-26 · itch.io paketi: `npm run itch` → `dist/itch.zip`, görseller ve sayfa metni `docs/itch/`. P paneli ve 0 serbest kamera yalnız localhost'ta. Paket alt klasörden başsız Chromium'da açıldı, atlayışa geçti, hatasız. itch.io üstünde henüz denenmedi.
