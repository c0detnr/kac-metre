# Şehir üretimi | Bulgular ve yapılacaklar

Son güncelleme: 2026-12-25. Bağlı belgeler: [Sonsuz dünya](SONSUZ-DUNYA.md) · [Mimari](MIMARI.md) · [Görsel](GORSEL.md) · [İlerleme](DURUM.md)

## Önce bunu oku

- Şehir sistemi baştan yazılıyor ve iş **yarıda**. Plan ve bina modelleri yazıldı, oyuna bağlanmadı.
- **Çalışma kopyasında serbest harita şu an açılmaz.** `src/scenery.js` hâlâ `city.js` içindeki eski `addBlock` ve `cityKit` işlevlerini istiyor. `?map=bridge` de aynı içe aktarma zincirinde (`roam.js` → `landscape.js` → `scenery.js`).
- Çalışan son sürüm: `e12f008` (main, push edildi). O sürümde Node 113/113.
- Commit edilmemiş dosyalar: `src/bridge.js`, `src/city.js`, `src/geography.js`, `src/cityplan.js` (yeni), bu belge ve `DURUM.md`. Yeni şehir kodu yalnızca bu bilgisayarda. **`git checkout .` veya `git clean` bunları siler.**
- Çalışan oyuna geçici dönüş: `git stash -u`. Kaldığın yere dönüş: `git stash pop`.
- `b221aea` başka bir oturumdan geldi. Düzenlemeden önce dosyayı yeniden oku, yalnızca kendi dosyalarını commit et.

## İstenen

Oyuncu orada bir zamanlar insanların yaşadığını ve ağır savaş geçtiğini hissetmeli. Yer rastgele üretilmiş gibi durmamalı. En düşük kalite ölçüsü eski Ternograd haritası (`src/bridge.js`, `src/ruins.js`).

1. **Plan:** önce bütün şehir, sonra parçalar. Bulvar, dar sokak, çapraz yol, T kavşak, çıkmaz, meydan, avlu. Binalar yolu izler. Bitişik apartman, L ve U biçimi, düzensiz ada. Bazı şehirler 500 m'den, bazıları 1 km'den büyük. Parça sınırı fark edilmez.
2. **Zemin:** çatlak asfalt, kırık kaldırım ve bordür, beton meydan, su birikintisi, çamurlu kenar, krater, silik şerit ve yaya geçidi, rögar, seyrek ot. Merkezde orman zemini ve rastgele ağaç yok; ağaç yalnızca park, bahçe ve eski bulvarda.
3. **Binalar:** kısmen yıkık 3–9 katlı Sovyet apartmanları, açılmış cephede görünen odalar, sarkan döşeme ve demir, kırık balkon, is, mermi izi, rüzgârda perde, kırık merdiven, eşya, dükkân, eczane, market, kafe. Tekrarlanan model göze batmaz.
4. **Savaş izi:** her grup bir olay anlatır: köprü girişinde pusuya düşmüş konvoy, kavşakta patlamış tank, binanın ezdiği araba. Rastgele serpme yok. Yanık araç, devrik otobüs ve kamyon, zırhlı, direk, kablo, trafik ışığı, tabela, kum torbası, beton engel, tank kapanı, varil, çöp kutusu, moloz.
5. **Nehir ve köprü:** geniş nehir, beton rıhtım ve korkuluk, çok ayaklı büyük köprü, kısmen çökmüş köprü, köprüde terk edilmiş araç, kontrol noktası, suda enkaz, küçük yaya köprüsü.
6. **Sekiz karakter:** yoğun merkez, eski nehir bölgesi, bombalanmış hayalet şehir, sanayi, istasyon, alçak banliyö, geniş meydanlı idari, tahliye edilmiş. Aralarda gerçek kır, tarla, köy, orman. Şehirden çıkış kademeli.
7. **Atmosfer:** binalar arasında pus, uzakta siyah duman, yanan araçtan turuncu ışık, ıslak asfalt yansıması, uçuşan kül ve kâğıt, aralıklı yanan lamba, koyu ara sokak, yankılı silah sesi, uzak patlama, metal gıcırtısı, iç ve dış farkı. Gündüz, akşam, gece, yağmur ve yoğun siste etkileyici.
8. **Oynanış ve hız:** girilebilir zemin katta birden çok giriş, siper olan moloz, sokak, iç mekân ve köprü kullanan botlar, tohumla aynı sonuç, parça yükleme, LOD ve instancing. Intel UHD'de ölç. Silah, asker, FPV dron, mermi ve çatışma bozulmaz.
9. **Doğrulama:** en az 5 tohum. Merkez, ara sokak, köprü, iç mekân, sanayi ve şehir çıkışı görüntülenir, eski haritayla yan yana incelenir, kusur düzeltilip yeniden çekilir.

## Bulgular

**Yapay görünümün nedeni.** Her 64 m'lik parça kendi binalarını üretiyordu: aynı 4 yuva, 6 sabit 20×9 m kalıp, ızgaraya kilitli yol. Yukarıdan bakınca turuncu toprakta hizalı, birbirinin aynısı kutular görünüyordu.

**Eski Ternograd'ın gücü.** Değişen siluet, eğik direk ve kablolar, tank kapanları, yanan enkaz, duman.

**Eski üretimin maliyeti (karşılaştırma tabanı).** Tohum 42, Intel UHD, başsız Chrome, 1080×608:

| Ölçüm | Değer |
|---|---|
| Kare ortancası | 16,3–17,8 ms |
| Kare %95 | 21–25 ms |
| Çizim çağrısı | 75–103 |
| Üçgen | 343–502 bin |
| Parça yükleme | ortanca 7,3 ms, en çok 11,9 ms |
| Kurulum | 154 ms |

**Yeni plan.** 5 tohum, yalnızca Node:

| Tohum | Şehir | Karakter | Boyut (m) | Yol ağı | Tam dolum |
|---|---|---|---|---|---|
| 42 | Stari Brod | istasyon | 704×896 | 38 ms | 148 ms |
| 7 | Slavyansk | nehir | 832×832 | 43 ms | 199 ms |
| 937 | Volçansk | istasyon | 704×960 | 33 ms | 118 ms |
| 123 | Horodets | idari | 896×896 | 32 ms | 192 ms |
| 2024 | Stari Brod | nehir | 832×896 | 24 ms | 204 ms |

Şehir başına yaklaşık 400–770 bina var. Dolum oyunda tembel yapılacak, süre tek seferde ödenmeyecek. 42 ve 123'ün tepeden plan görüntüsü gerçek şehre benziyor: kıvrılan bulvar, T kavşak, çevre bloklar, banliyö halkası, hasar kümeleri.

**Yeni bina modelleri.** Node, tohum 123: apartman 4–8 ms (bir kez 35 ms), ev yaklaşık 2 ms. Eski tip apartman 1,7–2,8 bin ana ve 0,9–2,5 bin ayrıntı üçgeni, uzak model yaklaşık 150. Panel blok en ağırı: ana 7,2 bin.

**Testler (yarım hâl).** `src/landscape.test.js` açılışta düşüyor: `city.js` içinde `addBlock` yok. Diğer testler 106/106.

**Henüz bilinmeyen.** Yeni binaların hiçbiri tarayıcıda görülmedi. `plant()` denenmedi. Yeni sistemin kare süresi ölçülmedi.

## Bilinen sorunlar

- Hasar çok hafif. Tohum 123'te 769 binanın 534'ü sağlam; 1–5. sınıflar 165, 35, 20, 12, 3. `cityplan.js` içindeki `damage()` yükseltilecek veya `city.js` içindeki `harm()` eşikleri indirilecek.
- Zırhlı, otobüs ve kamyon çok az çıkıyor. Olası neden: `put` açıklık denetimi konvoy ve barikat parçalarını reddediyor. Doğrulanmadı.
- 1 km'yi geçen şehir henüz görülmedi. Merkez karakterinin boyutuna bak.
- Tramvay sayısı azaltıldı, yeniden sayılmadı.

## Mimari kararlar

- `geography.js`: ülke ölçeği. Bölge 28×26 parça; her birinde bir şehir, bir nehir sütunu ve bir demir yolu sütunu. `region`, `cityAt`, `cityOf` (en çok yaklaşık 6 plan önbellekte), `country(i,j).surface` şehir kenarını kıra bağlar. Kır parçasında `crossing` alanı **`crossings` dizisi oldu**.
- `cityplan.js`: saf plan, Three.js yok. Dışbükey çokgen "plan uzayında" bölünür, sonra yumuşakça bükülür. Nehir çevresi yatayda bükülmez, köprüler eksene hizalı kalır. Ada, sokak ve kavşak kendi tohumundan tembel dolar; gezme sırası sonucu değiştirmez.
- `cityPlan(land, meta).chunk(i,j)` parçaya düşen `sites` (bina), `items` (eşya ve enkaz), `streets`, `nodes`, `wires`, `crossings`, `surface(x,z)` ve `deck(x,z)` verir. Tam alan listesi dosyanın içinde.
- `items[].k` değerleri: car, truck, bus, tankwreck, apc, tram, tree, bench, cover, playground, mound, field, laundry, garage, dumpster, fence, shed, garden, crates, chimney, tank, container, pipes, wall, platform, trench, monument, stall, kiosk, luggage, barrelfire, pole, lamp, sign, signal, block, hedgehog, tyres, booth. Köprü türü: bridge, broken, foot.
- `city.js`: `createKit()` modeli ilk istekte üretip paylaşır. `addBuilding(t, s, palette, stains)` için `palette.kit`, `palette.hard`, `palette.cloth` ve `t.buildings` gerekir. Her model `main`, `detail`, `cloth`, `far` taşır. Parça boşalınca `model.users` azaltılmalı.
- `bridge.js`: `table, desk, bed, sofa, stove, shelf, coil` dışa açıldı, başka değişiklik yok.
- Şehir zemini y ≈ 0,2 kalmalı; gölgelendiricideki süpürgelik ve nem efekti dünya yüksekliğine bağlı.
- `uFires` 7 yuvalı. En yakın ateşler önce seçilmeli.

## Yapılacaklar

Sırayla. Her çalışan aşamada test, commit, push.

- [ ] **1. Sokak çizimi: yeni `src/streets.js`.** Bordür, şerit, yaya geçidi, rögar, lamba (bazısı titrek), direk ve sarkan kablo. Araçlar; kamyon, zırhlı, kulesi kopmuş tank ve tramvay `ruins.js` içine eklenecek. Rıhtım ve korkuluk, `plan.water(z)` izleyen nehir, köprü boşluklu su engeli. Kemerli tabliye, ayak, delik, çökmüş köprü, yaya köprüsü. Ray, peron, vagon, meydan, park, ağaç, duman ve ateş. Ortak geometri veya instancing.
- [ ] **2. `src/scenery.js`.** Eski şehir dalını, `addBlock` ve `cityKit` kullanımını kaldır; palete `kit: createKit()` ver. `crossing` yerine `crossings`. Yüklemeyi karelere böl (kare başına en çok yaklaşık 8 ms). Şehir parçalarına mevzi, ganimet ve siper noktası ekle. *Harita ilk kez burada yeniden açılır.*
- [ ] **3. `src/landscape.js`.** Kademeli yükleme, `groundY` içinde `plan.deck`, dört bileşenli zemin boyası (toz, yol, kıyı, kent). Komşu parçada ve dönük çatıda `indoor`. Bina LOD'u: ayrıntı < ~42 m, ana model < ~58 m, ötesi uzak model. Boşaltmada `users--`. Köprü yanında krater yok.
- [ ] **4. Zemin malzemesi (`groundMaterial`, `bridge.js`).** `USE_COLOR_ALPHA` altında kent dalı: kaldırım taşı, avlu çakılı, meydan, oluk suyu, ot. Eski haritanın üç bileşenli renkleri bozulmamalı.
- [ ] **5. Harita ve ses.** `chart.js`: `crossings`, `half`, dönük binalar, bütün raylar. `audio.js`: şehirde yankı ve metal gıcırtısı. Lamba titremesi ve kül.
- [ ] **6. Hasarı artır,** az çıkan otobüs, kamyon ve zırhlıyı düzelt.
- [ ] **7. Testler.** `landscape.test.js` yeni sözleşmeye geçsin: aynı tohum aynı şehir, şehir boyutu, parça sınırında yükseklik sürekliliği, köprü ve geçit yürünebilir, iki kapı açık, botlar sokaktan geçebilir, krater, yükleme sınırı. Bütün testler çalışsın.
- [ ] **8. Tarayıcıda doğrulama.** En az 5 tohum; altı çekim yeri; gündüz, akşam, gece, yağmur, sis. Eski haritayla yan yana. Simetri, tekrar, boş sokak, orman zemini ve havada duran nesne aranacak. Intel UHD ölçümü yukarıdaki tabanla karşılaştırılacak. Bot, dron ve çatışma gerçek oyunda denenecek.
- [ ] **9. Belgeler.** `MIMARI.md` sözleşmeleri, gerekiyorsa `SONSUZ-DUNYA.md`, `HARITA.md`, `GORSEL.md`; `DURUM.md` sonucu.

## Devam etmek için

Claude'a şunu yazman yeterli: **"docs/SEHIR.md dosyasını oku, 1. adımdan devam et."**

- Deneme sayfası: `dev/city.html?seed=42&x=0&z=0&yaw=0&time=&weather=`. Konsolda `snap([...])` görüntü, `cost([...])` maliyet verir. 2. adım bitene kadar açılmaz.
- Geçici araçlar `C:\Users\31\AppData\Local\Temp\km\` içinde ve silinebilir: `plan.mjs` (plan istatistiği), `kit.mjs` (bina süresi), `map.js` (tepeden plan), `cdp.mjs` (başsız Chrome sürücüsü), `old-*.jpg`, `cur-*.jpg`, `map-*.jpg`.
- Bilinen tuzak: sıfır veya eksi zaman adımı NaN üretiyor ve `space.raycast` sonsuz döngüye giriyor. Deneme sayfasında adım en az 1e-3.
