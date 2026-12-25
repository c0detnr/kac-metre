# Kaç Metre | Godot 4 oyun tasarımı

**24 Aralık 2026 — Godot çalışması askıda.** Geliştirme mevcut Three.js web sürümünde devam edecek. Aşağıdaki oynanış ve atmosfer kararları web için referanstır. Godot’a özgü teknik tercihler ve test sonuçları kendi sürümüne aittir. [Güncel çalışma planı](DURUM.md).

23 Aralık 2026 · [İlerleme ve test kaydı](DURUM.md) · [Web prototipinin kuralları](OYUN.md) · [Telsiz ve ses tasarımı](TELSIZ.md)

## Oyun nasıl hissettirmeli?

Günümüz cephesinde, Ukrayna-Rusya savaşındaki koşullardan esinlenen bir siper savaşı. Oyuncu önündeki siperin eridiğini görür, ne kadar daha kalabileceğine karar verir ve açıkta kalmayı göze alarak yer değiştirir. Yakın patlamaların şiddeti kadar, ardından gelen birkaç saniyelik sessizlik de önemlidir. Yağmur, uzak ateş ve cevapsız kalan bir telsiz çağrısı savaşın baskısını ve hüznünü taşır.

**İlk mod — Sonsuz Cephe.** Dalgalar oyuncu ölene kadar devam eder. Hızlı yeniden başlatma ve geliştirici menüsü sayesinde tüm sistemler aynı oturumda denenebilir. Hikâye, görev zinciri ve tahliye hedefi sonraya kaldı. Web prototipinin 3–5 dakikalık el süresi burada bir sınır değildir.

**İlk oynanabilir sürüm.** Godot 4, GDScript ve Blender ile PC'de tek orman alanı, bir asker, M416, bir optik ve birkaç farklı parçalanabilir siper. Önce nişan, atış ve siper geçişinin birlikte nasıl hissettirdiğini test et. Orta sınıf PC hedefi için test makinesini, çözünürlüğü ve kare sürelerini kaydet. En yoğun patlamaları ve dürbün açıkken performansı ayrıca ölç.

**23 Aralık 2026 uygulama kararı.** Açılışta serbest atış yapılabilir. Enter ilk dalgayı başlatır ve ölüm ekranında oyunu yeniden kurar. İlk oyuncu modeli web prototipinin iskeletini, M416'sını ve örneklenmiş hareketlerini kullanır. Godot sürümünde kask ve omuz ekipmanı, kamuflaj ve fiziksel optik eklendi. [Varlık kaynakları ve yeniden üretim](GODOT-VARLIKLAR.md) belgelenmiştir. Kalite modu tam çözünürlükte açılır. F1 performans modu arayüzü korur, 3B görüntüyü %73 ölçekte üretip FSR ile büyütür ve gölge menzilini azaltır.

## Kamera, optikler ve atış

- Siperde kamera sırttan çevreyi gösterir. Sağ tuş basılıyken sağ omza yaklaşır. Kısa basış göz hizasından optiğe (ADS) geçirir. Tekrar basınca sipere dönülür. Kamera geçişlerinde aynı hedef korunur.
- Silaha takılı optiğin kendi metal gövdesi, lensi, hafif aşınması ve yansıması görünür. Retikül ince, ışığı ayarlanabilir olmalı. Nefes ve geri tepme silahı ve optiği birlikte hareket ettirir. Yağmur ve göz hizası kayması görüşü hafifçe etkiler.
- İlk deneme mekanik nişangâh ve 1× kırmızı nokta. Sonra holografik, 2×, 3× ve keskin nişancı dürbünü. Büyütmeyi cam içinde göstermek için ikinci kamera ve SubViewport maliyetini ölç. Termal ve ek büyütmeler ileride değerlendirilebilir.
- Omuzdan atışta ince, kapatılabilir dört çizgi hareket ve dağılıma göre açılır. ADS'de yalnızca optiğin işareti kalır. Namlu sipere takıldığında küçük bir uyarı ver. Hasar sayıları ve büyük isabet simgeleri kullanma.
- Her silahın ağırlığı, geri tepme ritmi, toparlanması ve mekanik sesi ayrı hissedilir. Omuz tepkisi, sürgü, kovan, namlu ışığı, duman, isabet yüzeyi ve çevre yankısı ateşle eşzamanlı çalışır. Kamera sarsıntısı ayarlanabilir.
- Prototipteki iki silah yuvası ve görünür sırt silahı korunur. M416, AUG, keskin nişancı tüfeği, makineli, pompalı ve RPG taşınır. Yerden alma, değiştirme, şarjör, tutukluk ve silaha bağlı optikler birlikte test edilir.

## Asker ve özelleştirme

**Yüz, maske, gözlük ve kask birbirinden bağımsız seçilir.** Bir parçayı değiştirmek diğer seçimleri sıfırlamaz. Yelek, şarjör cepleri, eldivenler, askı, telsiz mikrofonu, anten, operasyon çantası, katlı dron ve sırttaki silah arka silüeti oluşturur.

**Bayrak seçimi** sağ omuzdaki büyük ve göğüsteki küçük kumaş armayı birlikte değiştirir. İlk beş seçenek Türkiye, Ukrayna, Rusya, Almanya ve ABD. Almanya ve ABD önerilen başlangıç seçenekleridir. Bayrak kozmetiktir, dil veya takımı değiştirmez. Dikişli görünüm, soluk ve yıpranmış renkler denenebilir.

**Animasyonlar.** Siperde nefes alma, başını koruma, kalkma, omuzlama, eğik koşu, kör ateş, şarjör ve silah değiştirme, tutukluk giderme, turnike, telsiz ve dron kullanımı. AnimationTree ile geçişler ve IK ile el, ayak, silah teması test edilir. Yağmur, çamur, patlama tozu ve bandajlar karakterin üzerinde iz bırakır.

**Yaralanma yoğunluğu yüksek.** Kan, ağır yaralanma, uzuv kaybı, yaralı hareketleri ve yerde kalan bedenler prototipteki sert savaş tonunu sürdürür. Kanama, turnike, bastırılma, nefes ve yakın patlamadan sonra geçici ses boğulması oyuncunun durumunu anlatır.

**Dostlar rastgele ve isimsiz.** Yan siperleri kullanır, savaşır, gerektiğinde yer değiştirir ve kaybedildiklerinde zamanla takviye gelir. Oyuncunun geçebileceği boş bir siper kalır. Kişisel geçmiş, kalıcı kadro ve askere özel ses yok.

## Arazi ve siper

- Düşman ana cepheden gelir. A/D ile yana, W/S ile sınırlı ileri ve geri siper geçişi öneriliyor. Bağlantılar mesafe, açı, doluluk ve geçilebilirliğe göre seçilir. Koşu sırasında oyuncu açıktadır.
- Tek sıra ve eşit aralık yerine derinliği, yüksekliği, yönü ve aralığı değişen siper kümeleri kur. Kum torbası, beton, toprak, devrik ağaç, taş, tuğla, sac, ahşap, araç enkazı ve patlama çukuru farklı silüetler verir.
- Siperin görünen hasarı ile merminin geçebildiği açıklıklar örtüşür. Uygun delikten ateş edilir, kapalıyken kör ateşe geçilir. Zincirleme patlama, dağılan parçalar ve yerde kalan molozlar korunur. Devrilen ağacın yeni sipere dönüşmesi ayrı bir denemedir.
- Orman ön planda seyrek, orta mesafede açık ve arka planda yoğundur. Çamurlu yol, açıklıklar, su birikintileri, ufak yükseltiler ve uzakta duman derinlik verir. Sis düşman silüetlerini yutmamalı. Sonraki haritalar siper hattı ve konvoy.
- Gece, yağmur, rüzgâr, sis ve farklı saatlerde okunabilirliği karşılaştır. Prototipin [ışık ve renk notlarını](GORSEL.md) referans al.

## FPV dron

Q ile asker siperin arkasına eğilir, silahı askıya bırakır, çantadan katlı dronu çıkarır, kollarını açar ve kumandayı kaldırır. Görüntü bağlanınca FPV kamerasına geçilir. Hazırlık kesilebilir. Çantadaki model envanterle tutarlı kalır.

Fare yön verir, W/S uçuş hızını değiştirir. Pil, sinyal ve görüntü paraziti ekranda sade biçimde gösterilir. Oyundaki çarpma veya sol tık patlamayı tetikler. Q veya sağ tuş uçuşu bırakır. Patlama, pil bitişi, dron kaybı ya da askerin vurulması yayını keser. Kamera askere döner, kumanda iner ve normal kontroller geri gelir.

Uçuş sırasında dünya ve siper hasarı sürer. Koşarken veya korunacak siper yokken kullanım başlamaz. İlk testte prototipin yaklaşık 20 saniyelik pilini ve bir başlangıç dronunu dene. İkmal sıklığı, taşıma sınırı ve bekleme süreleri geliştirici menüsünden ayarlanır.

## Geliştirici menüsü

F1 paneli ilk aşamada açılıp kapanabilmeli. Her sistem eklendikçe ilgili test seçenekleri çalışır hâle getirilir. Ayarları saklama, varsayılana dönme ve aynı harita tohumu ile yeniden başlatma desteklenir.

| Bölüm | Test araçları |
|---|---|
| Oyuncu ve görünüm | Ölümsüzlük, yaralanma, kanama, ekipman, bayrak ve kir |
| Silah ve kamera | Silah, mermi, optik parlaklığı, geri tepme, FOV, sarsıntı, omuz mesafesi |
| Animasyon | Klip seçimi, hız, duraklatma ve ekipman temasları |
| Dünya | Harita tohumu, ağaç yoğunluğu, hava, saat, siper oluşturma ve hasar |
| Sandbox | Dalga seçimi, düşman ve dost oluşturma, yapay zekâyı durdurma, sınırsız destek |
| FPV ve telsiz | Pil, sinyal, geçişler, çağrı ve altyazı testi, bekleme süreleri |
| Görüntü ve ses | Patlama, duman, ses grupları, serbest kamera, ağır çekim ve HUD gizleme |
| Performans | FPS, kare süresi, çizim çağrıları, çarpışma ve isabet alanları |

## Sonraya kalan fikirler

Hikâye ve kişisel eşyalar, yeni diller, gece görüşü, silah ısınması, yaralı dost kurtarma, dinamik hava geçişleri ve yeni savaş olayları ilk oynanabilir sürümden sonra değerlendirilecek. Yeni kararlar alındığında kapsamı ve [iş listesini](DURUM.md) birlikte güncelle.
