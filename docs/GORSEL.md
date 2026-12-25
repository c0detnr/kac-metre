# Işık, shader, görüntü | Three.js web prototipi

Bu belge [Godot tasarımı](GODOT.md) için atmosfer referansıdır. Teknik ayarlar web sürümüne aittir.

## Web için planlanan nişan görünümü · 24 Aralık 2026

Siper ve sağ omuz kamerası korunacak. Bodycam, kamera hareketi ve malzeme hissi için görsel referans. İlk deneme Siper Hattı’nda M416 ile yapılacak.

- Sağ tuş basılıyken omuzdan atışta crosshair varsayılan olarak açık kalacak. İnce dört çizgi gerçek dağılımla açılıp kapanacak. Kısa sağ tıkla göz hizasına geçmek isteğe bağlı.
- Fareye önce silah tepki verecek, kamera küçük bir açı farkıyla yumuşakça takip edecek. Crosshair, dağılım öncesi nişan doğrultusunu gösterecek. Kamera yetişirken ateş girdisi bekletilmeyecek. Siper namluyu kapatıyorsa engel uyarısı korunacak.
- Lens etkisi, kamera hareketi ve pozlama geçişleri belirgin ama ölçülü olacak. Hızlı dönüşlerde ve namlu parlamasında hedef görünür kalacak.
- Tek atışta dipçiğin omza kısa darbesi, seri atışta biriken namlu kalkışı ve tetik bırakıldığında silahın ağırlığına göre toparlanma hissedilecek. Kovan, namlu parlaması ve mevcut atış sesi silah hareketiyle eşleşecek. İsabet edilen malzeme parçacık ve sesle ayırt edilecek.

- Omuzdan nişana geçerken eller, silah rayı ve optik kadrajda kalacak. Yakın planda mat metal, bağlantı vidaları, kenar aşınması ve hafif cam yansıması seçilecek.
- Gez ve arpacık üst üste geldiğinde hedef okunacak. 1× kırmızı nokta yalnızca cam açıklığında görülecek. Gövde nefesle hafifçe kayarken nokta nişan doğrultusunu koruyacak. Geri tepmede silah, eller ve optik birlikte hareket edecek.
- Göz hizasında ek HUD artısı olmayacak. 1× çevre görüşünü koruyacak. Büyütmeli modellerde yalnız mercek içini büyütmenin tarayıcıya maliyeti ölçülecek.
- Aynı hedefte gündüz ve yağmurlu gece görüntülerini karşılaştır. Silahın sipere takıldığı durumları, parlaklığın hedefi örtmediğini ve kamera geçişinde hedefin kaymadığını kontrol et.

## Mevcut atmosfer

**25 Aralık 2026 · Web.** Sabah soğuk mavi sis, öğlen açık havada toz, akşam turuncu ufuk ve uzun gölgeler, gece ay ışığı ve aydınlatma fişekleri görülür. Sağanakta şimşek ve yoğun yağmur, fırtınada savrulan parçalar, kışta kar, don ve nefes buharı var. Ufuktaki duman, izli mermiler ve hava araçları oyuncu beklerken de hareket eder.

Patlamanın ışığını toprak, otları yatıran basınç dalgası ve düşen taşlar izler. Krater el bitene kadar kalır. Lensin kenarlarına sıçrayan kan, çamur ve toz yağmurda daha hızlı silinir. [Patlama](yan-mevzi.jpg) ve [Merkez çağrısı](yan-mevzi-telsiz.jpg) Chrome denemesinden alınmıştır.

Referans his: gece, yağmur, alçak bulut, uzakta yanan bir şey. Soluk gri-yeşil ve çamur kahvesi; tek sıcak renk ateş ve kan.
**Karanlık okunaksızlık değildir:** oyuncunun silueti ve siperin delikleri her an seçilir (arkadan gelen soğuk kenar ışığı + açık renkli sis fonu).

- **Işıklar:** zayıf soğuk ay ışığı (gölge atan tek ışık), yarımküre ışığı, ufukta titreyen turuncu yangın. Olaylar: namlu alevi, patlama, yavaşça inen aydınlatma fişeği.
- Olay ışıkları önceden yaratılmış bir havuzdan gelir. Çalışırken sahneye ışık eklenip çıkarılmaz; shader yeniden derlenir ve takılma olur.
- **Sokak lambası:** `color.a` 1,16 olan yüzey. `mood.uLamp` gündüz ve sabah 0, akşam 0,7, gece 1. Yakındaki yanan lambalar yangın ışığından boş kalan yerleri kullanır.
- **Shader işleri:**
  - Islak çamur: gürültüyle normal ve roughness; su birikintileri parlak, yağmur halkaları var. `onBeforeCompile` ile Standard malzeme üstüne.
  - Yükseklik sisi: zemine yakın yoğun, sürüklenen; fişek ve patlama ışığıyla aydınlanan.
  - Yağmur: GPU'da hareket eden tek draw call'luk çizgiler.
  - Gökyüzü: akan bulut gürültüsü, ufukta yangın parıltısı ve uzak patlama çakmaları.
  - Son geçiş (tek pass): renk düzeltme, vinyet, gren, yaralanınca kenarda kan ve renk solması. Ölçülü bloom.
- **Bütçe (telefon):** < 150 draw call, < 250 bin üçgen, pixelRatio en çok 1.5, 1024 gölge haritası. Tekrar eden her şey InstancedMesh.
- Dış doku ve model yok: her şey kodla üretilir (canvas dokusu ya da shader gürültüsü).
- Efektlerde ağırlık: kan sıçrar, damlar, çamurda iz kalır. Neon ve kırmızı sprey görünümü yok.
