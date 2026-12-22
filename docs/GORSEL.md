# Işık, shader, görüntü

Referans his: gece, yağmur, alçak bulut, uzakta yanan bir şey. Soluk gri-yeşil ve çamur kahvesi; tek sıcak renk ateş ve kan.
**Karanlık okunaksızlık değildir:** oyuncunun silueti ve siperin delikleri her an seçilir (arkadan gelen soğuk kenar ışığı + açık renkli sis fonu).

- **Işıklar:** zayıf soğuk ay ışığı (gölge atan tek ışık), yarımküre ışığı, ufukta titreyen turuncu yangın. Olaylar: namlu alevi, patlama, yavaşça inen aydınlatma fişeği.
- Olay ışıkları önceden yaratılmış bir havuzdan gelir. Çalışırken sahneye ışık eklenip çıkarılmaz; shader yeniden derlenir ve takılma olur.
- **Shader işleri:**
  - Islak çamur: gürültüyle normal ve roughness; su birikintileri parlak, yağmur halkaları var. `onBeforeCompile` ile Standard malzeme üstüne.
  - Yükseklik sisi: zemine yakın yoğun, sürüklenen; fişek ve patlama ışığıyla aydınlanan.
  - Yağmur: GPU'da hareket eden tek draw call'luk çizgiler.
  - Gökyüzü: akan bulut gürültüsü, ufukta yangın parıltısı ve uzak patlama çakmaları.
  - Son geçiş (tek pass): renk düzeltme, vinyet, gren, yaralanınca kenarda kan ve renk solması. Ölçülü bloom.
- **Bütçe (telefon):** < 150 draw call, < 250 bin üçgen, pixelRatio en çok 1.5, 1024 gölge haritası. Tekrar eden her şey InstancedMesh.
- Dış doku ve model yok: her şey kodla üretilir (canvas dokusu ya da shader gürültüsü).
- Efektlerde ağırlık: kan sıçrar, damlar, çamurda iz kalır. Neon ve kırmızı sprey görünümü yok.
