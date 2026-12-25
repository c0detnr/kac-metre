# Şehir üretimi | Bulgular ve yapılacaklar

Son güncelleme: 2026-12-25. Bağlı belgeler: [Sonsuz dünya](SONSUZ-DUNYA.md) · [Mimari](MIMARI.md) · [Görsel](GORSEL.md) · [İlerleme](DURUM.md)

## Durum

- 1. aşama oyunda: bütün şehir önce planlanıyor, parçalar o plandan okunuyor. [Şehir ve çevresi](sehir-plan.jpg) · [Başlangıç caddesi](sehir-cadde.jpg)
- Ofiste denenen önceki şehir kodu hiç commit edilmedi. Bu sürüm sıfırdan yazıldı, o koda bağlı değil. Ofis bilgisayarında o dosyalar duruyorsa bunların üstüne birleştirme.

## İstenen

Oyuncu orada bir zamanlar insanların yaşadığını ve ağır savaş geçtiğini hissetmeli. Yer rastgele üretilmiş gibi durmamalı. En düşük kalite ölçüsü eski Ternograd haritası (`src/bridge.js`, `src/ruins.js`).

1. **Plan:** önce bütün şehir, sonra parçalar. Bulvar, dar sokak, çapraz yol, T kavşak, çıkmaz, meydan, avlu. Binalar yolu izler. Bitişik apartman, L ve U biçimi, düzensiz ada. **Boyut (kullanıcı kararı, 25 Aralık 2026):** bir uçtan ötekine 260–340 m, koşarak bir dakika. Eski "500 m / 1 km" isteği geçersiz. Şehir küçük ama yoğun; dört yanından çıkılır ve hemen ardından başka mekânlar gelir. Parça sınırı fark edilmez.
2. **Zemin:** çatlak asfalt, kırık kaldırım ve bordür, beton meydan, su birikintisi, çamurlu kenar, krater, silik şerit ve yaya geçidi, rögar, seyrek ot. Merkezde orman zemini ve rastgele ağaç yok; ağaç yalnızca park, bahçe ve eski bulvarda.
3. **Binalar:** kısmen yıkık 3–9 katlı Sovyet apartmanları, açılmış cephede görünen odalar, sarkan döşeme ve demir, kırık balkon, is, mermi izi, rüzgârda perde, kırık merdiven, eşya, dükkân, eczane, market, kafe. Tekrarlanan model göze batmaz.
4. **Savaş izi:** her grup bir olay anlatır: köprü girişinde pusuya düşmüş konvoy, kavşakta patlamış tank, binanın ezdiği araba. Rastgele serpme yok. Yanık araç, devrik otobüs ve kamyon, zırhlı, direk, kablo, trafik ışığı, tabela, kum torbası, beton engel, tank kapanı, varil, çöp kutusu, moloz.
5. **Nehir ve köprü:** geniş nehir, beton rıhtım ve korkuluk, çok ayaklı büyük köprü, kısmen çökmüş köprü, köprüde terk edilmiş araç, kontrol noktası, suda enkaz, küçük yaya köprüsü.
6. **Sekiz karakter:** yoğun merkez, eski nehir bölgesi, bombalanmış hayalet şehir, sanayi, istasyon, alçak banliyö, geniş meydanlı idari, tahliye edilmiş. Aralarda gerçek kır, tarla, köy, orman. Şehirden çıkış kademeli.
7. **Atmosfer:** binalar arasında pus, uzakta siyah duman, yanan araçtan turuncu ışık, ıslak asfalt yansıması, uçuşan kül ve kâğıt, aralıklı yanan lamba, koyu ara sokak, yankılı silah sesi, uzak patlama, metal gıcırtısı, iç ve dış farkı. Gündüz, akşam, gece, yağmur ve yoğun siste etkileyici.
8. **Oynanış ve hız:** girilebilir zemin katta birden çok giriş, siper olan moloz, sokak, iç mekân ve köprü kullanan botlar, tohumla aynı sonuç, parça yükleme, LOD ve instancing. Intel UHD'de ölç. Silah, asker, FPV dron, mermi ve çatışma bozulmaz.
9. **Doğrulama:** en az 5 tohum. Merkez, ara sokak, köprü, iç mekân, sanayi ve şehir çıkışı görüntülenir, eski haritayla yan yana incelenir, kusur düzeltilip yeniden çekilir.

## 1. aşamada kurulan

- `src/geography.js`: ülke ölçeği. 12 parçalık (768 m) her bölgede bir şehir, bir nehir ve bir demir yolu var. Şehir 5×5 parça. `region(i,j)` ucuzdur, plan yalnız `cityOf` çağrılınca kurulur. Şehrin dört çıkışına karışık sırayla banliyö, sanayi, siper hattı, çamlık ve çiftlikten dördü düşer. İstasyonlar demir yolunda. Şehir çevresindeki zemin düzleşir.
- `src/cityplan.js`: saf plan, Three.js yok. Nehrin iki yakasında birer dışbükey çokgen rastgele açılarla adalara bölünür, sonra yumuşakça bükülür. Nehir kıyısı bükülmez, köprüler eksene hizalı kalır. Binalar sokağa dizilir ve onunla döner.
- `plan(i,j)` eski alanları korur. Şehir parçasına eklenenler: `around` (duvarı bu parçaya taşan komşu binalar), `stations` (sokak boyunca 2 m'de bir nokta ve yön), `stalls` (pazar), `fringe` (sokakların dışında kalan kenar). `roads` satırı `[çizgi, yarı genişlik, sokak]`.
- Yükseklik ve yol uzaklığı parçadan bağımsız tek işlevden gelir, sınırda dikiş yok. Duvar değdiği her parçada katıdır, yükleme sırası fark etmez.
- Bölge ve şehir tohumdan gelir. Gezme sırası sonucu değiştirmez.

## Ölçüm

Intel UHD (Raptor Lake-P), başsız Chromium, 1080×608, aynı makinede `4030a8e` ile dönüşümlü. GPU saati iki kademe arasında gezindiği için iki sürüm de aynı sahnede 12 veya 25–30 ms verebiliyor. Tablo yüksek kademedeki turları gösterir. Başlangıç noktasında dört yön, tohum 42 ve 123.

| Ölçüm | Önce | Sonra |
|---|---|---|
| Kare ortancası | 11,9–15,4 ms | 11,4–14,0 ms |
| Çizim çağrısı | 78–112 | 76–112 |
| Üçgen | 350–504 bin | 360–544 bin |
| Parça yükleme ortancası | 6,3–8,1 ms | 7,7–9,0 ms |

Üçgen köprü yönünde fazla, öteki yönlerde az. Yeni bir şehrin planı ilk yaklaşımda bir kez yaklaşık 15–40 ms sürüyor.

## Bilinen kusurlar

- Rıhtım sokakları ve rıhtım duvarı dümdüz. Köprü tabliyesinin asfaltında zemindeki çatlak ayrıntısı yok.
- Tabliye tek yükseklik olarak bilinir: köprünün altından geçen mermi ve dron tabliyeye çarpmış sayılır.
- Yaya geçidi ve şerit yalnız yarı eni 3 m'den geniş sokaklarda var.
- Binalar 34 kalıptan gelir ve dönüşümlü aynalanır; 90 binalık şehirde aynı kalıp 2–4 kez geçer. Tabelalı dükkânlar aynalanmaz.
- Üst katlara çıkılmaz: merdivenler kırık, oyun zemini tek katlı.
- Kapalı pencereli üst kat duvarı mermiye tek parça katıdır; yalnız patlamayla açılmış odalar gerçekten boştur.
- Dış mahalle evi kent sınırına 5,6 m'den fazla yaklaşamaz; çevre sokağının sınıra yakın geçtiği yerlerde dış yan yine boş kalıyor.
- Sisin yuttuğu uzak binalar gökyüzünden farklı renkte düz siluet olarak görünüyor.
- Başlangıç noktasında dört yönün toplam üçgeni en çok %3 arttı, ama tek bir yönde artış %9'u, çizim çağrısında %15'i bulabiliyor (tohum 123, köprünün tersi).
- Hayalet şehirde yıkık kalıp az olduğundan aynı bina daha sık tekrarlanır.
- Yeni bir şehrin enkaz planı ilk yaklaşımda bir kez yaklaşık 20–35 ms sürüyor; şehir planının süresine eklenir.
- Botlar sabit enkazı ancak yakında eriyen siper bulamazsa seçiyor (`squad.js`).

## Aşamalar

Her aşamanın sonunda oyun açılır, testler geçer, görüntüler incelenir, commit ve push yapılır.

- [x] **1. Şehir planı.** 2026-12-25.
- [x] **2. Sokaklar (`src/streets.js`).** 2026-12-25. Sürekli bordür, kaldırım ve meydan plakası, şerit, yaya geçidi, rögar, oluk suyu, direk, çift tel, trafik ışığı, tabela. Zemin malzemesinin kent dalı yalnız sonsuz dünyada derlenir, Ternograd'ın shader'ı aynı kaldı.
- [x] **3. Binalar (`src/city.js`).** 2026-12-25. Panel blok, bitişik apartman, köşe ve L, dükkân, ev, avlu yapısı. Açık odalar, moloz, uzakta sade model.
- [x] **4. Savaş izi (`src/wreckage.js`).** 2026-12-25. Altı sahne: pusuya düşmüş konvoy, kulesi uçmuş tank, barikat, çöken cephe, kontrol noktası ve ilk yardım, ateş başı. Aralarda yaklaşık 9 m'de bir siper; her sokakta araç geçidi açık. Açık odalar 3. aşamada.
- [x] **5. Nehir (`src/river.js`).** 2026-12-25. Kentte nehir 38 m, iki yanda beton rıhtım, korkuluk ve basamak. Beş geçit yerine üç: bulvarda büyük köprü ve kontrol noktası, bir uçta çökmüş köprü, öteki yanda yaya köprüsü. Suda mavna, araç ve beton parçaları. Tohum 42, 7 ve 123'te iki yaka arası bot yolu testle sınanıyor.
- [x] **6. Çeşitlilik.** 2026-12-25. Sekiz karakter (`cityplan.js` `characters` tablosu), bahçeli dış mahalle, toprak kır yolu, pus, kül, kâğıt, gece göz kırpan lamba, sokak yankısı, metal gıcırtısı. Tohum 42, 7, 123, 2024 ve 31337'de görüntülendi. [Sekiz karakter](sehir-karakter.jpg)

## Karakterler

`(0,0)` bölgesi hep yoğun merkezdir. Öteki yedi karakterin sırasını dünya tohumu belirler; komşu sekiz bölge hep farklıdır, doğuya doğru art arda sekiz şehir sekiz ayrı karakterdir. Tabloda yazılmayan alan merkezinkidir: bina stilleri, ada ve sokak ölçüsü, boşluk, yıkık payı, meydan türü, ağaç, yanan lamba, enkaz sahnelerinin sıklığı, hava.

| Karakter | Ayırt eden |
|---|---|
| `center` yoğun merkez | Bugünkü başlangıç şehri, pazar meydanı |
| `old` eski nehir | Küçük ada, dar sokak, bitişik 3–5 kat, mavi sis |
| `ghost` hayalet | Neredeyse her bina yıkık, sık çökmüş cephe, lamba yok, kül |
| `industry` sanayi | Testere çatılı atölye, baca, tank ve vagonlu depo meydanı, kızıl pus |
| `station` istasyon | Gar, ray, vagon, peron |
| `suburb` banliyö | Alçak bahçeli ev, çit, ağaç |
| `civic` idari | Geniş sokak ve ada, hükümet konağı ve anıtlı iki meydan |
| `evacuated` tahliye | Sağlam binalar, bekleyen otobüsler, terk edilmiş araba ve eşya, uçuşan evrak |

Deneme sayfası: `dev/city.html?seed=42&x=0&z=0&yaw=0&time=&weather=`. Konsolda `snap([...])` görüntü, `cost([...])` maliyet verir. Zaman adımı en az 1e-3 olmalı, yoksa `space.raycast` sonsuz döngüye giriyor.
