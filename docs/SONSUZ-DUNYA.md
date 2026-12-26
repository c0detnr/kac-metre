# Kaç Metre | Sonsuz açık dünya

25 Aralık 2026 · Three.js serbest oyun için tasarım planı. Uygulananlar [DURUM](DURUM.md) içinde. Kullanıcı kararı: yedek mühimmat ve dron sınırsız, ganimet, bandaj ve tutukluk yok; aşağıda bununla çelişen satırlar geçersiz.

## Oyuncunun seçimleri

- Her yeni oturumda dünya ve savaş sıfırdan üretilir. Aynı oturum boyunca geri dönülen yer tanıdık kalır.
- Oyuncu istediği yöne gider, gördüğü çatışmalara katılır veya yoluna devam eder. Zorunlu görev, belirlenmiş güzergâh ve son bölge yok.
- Mühimmat sayıları arayüzden kalkar. Oyuncu şarjörü eline alıp inceler.
- Çatışma ağırdır. Siperden çıkmak zor bir karardır. Gökte daha sık dron görülür ve duyulur.
- Oyuncu vurulup düştüğünde hareket edemez. Savaşı yerde izler. Rastgele bir süre sonra dostları mutlaka gelir, onu düştüğü yerde iyileştirir. Aynı askerle devam edilir.

## Oyunun amacı

**Bugün nerede kalıp savaşacağına ve orada neyi değiştireceğine sen karar ver.** Her karşılaşmanın oyuncu gelmeden önce başlayan bir sebebi, müdahale fırsatı ve oyuncu uzaklaştığında da görülebilen bir sonucu olsun.

| Yoldan görülen veya duyulan | Oyuncunun seçebileceği amaç | Aynı oturumdaki sonucu |
|---|---|---|
| Köprüde durmuş iki araç, karşı kıyıda sıkışmış dostlar | Geçişi açmak | Birlik karşıya geçer, yol üzerinde ikmal görünür. |
| Karanlık istasyondan aralıklı dost ateşi geliyor | İçeridekilerin çıkmasına yardım etmek | Kurtulanlar ray boyunca sonraki çatışmaya katılır. |
| Köyün üstünde dönüp duran keşif dronları | Köydeki baskıyı azaltmak | Dostlar evlerden çıkar, açık alandan yaralıları alır. |
| Su kulesinin altında terk edilen mevzi | Geri çekilenlere zaman kazandırmak | Dostlar yeni bir savunma hattı kurar. |

Görmezden gelinen olay kendi koşullarına göre sonuçlanır. Birlik çekilebilir, kendi başına kazanabilir veya sonradan tekrar deneyebilir. Oyuncuya başarısızlık ekranı çıkmaz. Çatışmadan ayrılmak serbesttir.

**Kaç Metre?** İsteğe bağlı kişisel hedef, o oturumda dostların geçebildiği kaç metre yolu açtığın. Örneğin birliği köprüden geçirince iki güvenli nokta arasındaki yol kâğıt haritada kurşun kalemle çizilir. Sadece oyuncunun yardım ettiği ve dostların gerçekten geçtiği kesim sayılır. Aynı kesim bir oturumda bir kez yazılır. Geri kaybedilen yolun çizgisi kesikleşir. Kurtarılan askerler ve yardım edilen yerler de haritanın kenarında küçük notlar olarak kalır. Oyun boyunca ekranda puan, sayaç veya hedef oku gerekmez.

### İlk birkaç dakika nasıl oynanır?

Yağmurda bir bent yolundan çıkıyorsun. Solda sisin arkasında bir tren düdüğü, sağda aralıklı makineli ateşi var. Rayları izleyince peronda mahsur kalmış dostları görüyorsun. Onları çıkarmayı deniyorsun. Bir mermi duvarın köşesini koparıyor. Şarjörü çıkarıp bakıyorsun, alt pencere boş. Yukarıdan motor sesi geliyor. Karşıya koşmakla çatı altında beklemek arasında kalıyorsun.

Vuruluyorsun. Yerdeyken yanından iki dost geçiyor, biri geri dönüp diz çöküyor. Kalktığında istasyonun çıkışı açık ama birkaç asker köye çekilmiş. Onlarla gidebilir, istasyonu tutabilir veya rayların öte ucundaki sanayi bölgesine tek başına yürüyebilirsin.

## Sınırı görünmeyen dünya

Bugünkü [Ternograd köprüsü](HARITA.md) 140 × 120 m ölçüsünde sabit bir sahne. Yeni planda el yapımı bir bölge örneği olarak korunur. Her oyunda aynı başlangıç noktasına zorunlu olarak konmaz. Önce küçük bir kesitte akıcılık ve oyun hissi sınanır.

1. **Önce coğrafya.** Oturum başında rastgele bir dünya tohumu seçilir. Geniş ölçekte yükselti, su havzaları, ağaç örtüsü ve yerleşimler belirlenir. Yollar yerleşimleri bağlar, nehir geçişleri köprü veya sığlıkla çözülür. Nehrin iki yakasına ulaşılabilirliği kontrol edilir.
2. **Sonra yerleşim.** Yol kıvrımı, kıyı, boş parsel ve eğime uygun el yapımı parçalar seçilir. İstasyonun rayları devam eder, fabrikanın servis yolu olur. Aynı bina ve aynı olay yakın çevrede art arda tekrarlanmaz. Bir çatışmaya en az iki yaklaşım ve bir geri çekilme yolu aranır.
3. **Yürüdükçe yükleme.** İlk deneyde 64 m kare parçalar. Yakında ayrıntılı arazi, iç mekân, siper, çarpışma ve askerler çalışır. Ötesinde sade silüetler, duman ve sesler sürer. Oyuncu hangi yönden yaklaşırsa yaklaşsın komşu kenarları aynı veriden üretilir. Kamera önünde yükleme ve tek karede büyük sahne kurma önlenir.
4. **Dünya belleği.** Aynı tohum ve konum aynı araziyi verir. Alınan ikmal, hasarlı siper, önemli enkaz, geçişler ve olay sonucu ayrıca kaydedilir. Uzak savaşlar seyrek güncellenen bir özete geçer. Tek tek kovan, kan damlası ve geçici efektler uzakta silinebilir. Uzun oturumda değişiklikler sıkıştırılır, gerekirse tarayıcıda oturuma özel saklanır. Yeni oyunda eski savaş geri yüklenmez.
5. **Teknik sınırlar.** Botların yol ağı, çarpışma sorguları ve kâğıt harita da bölgesel olmalı. Parçalar arasındaki geçitler bağlanır. Uzun yürüyüşte konum hassasiyeti için yerel sahne merkezi oyuncuyla birlikte kaydırılır. Uzak bölge boşaltılırken kurtarma ekibi, oyuncu ve devam eden yakın olaylar korunur. Fiziksel bellek ve oturum depolaması sınırlıdır.

### Bölgeler nasıl ayrışacak?

| Bölge | Atmosfer ve yön bulma | Oyuncunun karşılaştığı karar |
|---|---|---|
| Nehir ve su basmış mahalle | Sazlık, alçak sis, suya vuran yağmur, uzakta köprü lambaları | Kısa ve açık köprü mü, dolambaçlı sığlık mı? |
| Banliyö | Dar bahçeler, kırık sera camları, çatıya vuran dolu | Evlerin içinden mi, arka bahçelerden mi? |
| Tren istasyonu | Islak raylar, vagon altından görünen ayaklar, metal yankısı | Kapalı peron mu, vagon araları mı? |
| Sanayi kuşağı | Türbin uğultusu, geniş hangarlar, kesik kesik yanan lambalar | Gürültüde içeride kalmak mı, dışarıda dron riskini almak mı? |
| Yanmış çam ormanı | Kül, kırılan dallar, devrilmiş gövdeler, boğuk uzak ateş | Sesi takip etmek mi, açıklıktan etrafı görmek mi? |
| Tarla ve çiftlik | Rüzgârda dalgalanan ekinler, silo, uzakta yanan ahır | Ekinler görüşü keser ama mermi durdurmaz. Gerçek sipere kadar koşulur mu? |
| Parçalanmış siper hattı | Islak toprak, çökmüş tavanlar, siper ağına takılan enkaz | Açık araziye çıkmak mı, siperin bilinmeyen koluna dönmek mi? |

Geçişler kademelidir. Örneğin evler seyrekleşir, bahçelerin arasından raylar çıkar, önce fabrika bacaları görünür, sonra metal yankısı belirginleşir. Saat ve ana hava bütün dünyada tutarlı kalır. Yerel sis, rüzgâr, iç mekân akustiği ve ışık değişir. İlk kesit tek katlı mevcut zemine uyar.

## Fiziksel mühimmat kontrolü

**Durum, 25 Aralık 2026:** serbest haritada uygulandı ([ilerleme kaydı](DURUM.md)). Plandan farkı: boşalan şarjör yeleğe dönmez, yere düşer. Aşağıdaki paragraf uygulamadan önceki hâli anlatır.

Bugün serbest oyunda silahın içinde kalan ve yedek mermi iki sayı olarak tutuluyor. Ekran sırt silahının toplamını da gösteriyor. Askerin sol eli, şarjör modeli ve şarjör değiştirme hareketi var. Kontrol için ayrı bir bakış ve aynı şarjörü geri takma hareketi gerekiyor.

- **V basılı tutulur.** Kamera omuzdan el hizasına yaklaşır. Asker siperde başını kaldırmadan silahı yana eğer, şarjörü çıkarır, pencereli yüzünü ve üstünü kendine döndürür. Tuş bırakılınca aynı şarjör geri takılır. İlk denemede çıkarma 0,45 sn, takma 0,4 sn. İnceleme süresini oyuncu belirler.
- **Doluluk gözle okunur.** İlk örnek M416. Dar şeffaf şeritte fişekler ve yükselen takipçi görünür. Son birkaç fişek üstten seçilir, boş şarjörde takipçi belirgindir. Gece malzeme üzerinde hafif çevre yansıması olur. Rakam, doluluk çubuğu, kırmızı uyarı veya yazılı tahmin çıkmaz. Yedekler yelekte fiziksel şarjör olarak görünür.
- **R kısa basış.** Tutukluk varsa önce giderilir. Normalde eldeki şarjör yeleğe döner, en dolu uygun yedek takılır. Her şarjör kendi içeriğini korur. İki yarım şarjör kendiliğinden birleşmez. Yerden alınan silah, bırakıp geri alma ve ikmal bu kurala uyar.
- **Baskı altında seçim.** Boş silah kendiliğinden dolmaz veya diğerine geçmez. Boş tetik sesi duyulur. Kontrol sırasında ateş istenirse önce şarjör yerine oturur. Tuş bırakıldıysa gecikmeli atış yapılmaz. Dünyanın zamanı akmaya devam eder.
- **Kesintiler.** İnceleme sırasında R'ye basmak doğrudan değişime geçer. Yeni şarjör yuvasına oturduğu anda değişim kesinleşir. Oyuncu bu andan önce yaralanıp düşerse eski şarjör toparlanma hareketinde geri takılır. Sonrasında düşerse yenisi kalır. Aynı kural iptal ve silah değiştirmede de korunur. Her şarjör yalnız bir yerde bulunur.
- **Diğer silahlar.** AUG ve keskin nişancı tüfeği kendi şarjörlerine uygun kontrol hareketi alır. Makinelide besleme kutusu, pompalıda fişek beslemesi, RPG'de takılı roket incelenir. Her silahın bilgisini modeliyle aktarmadan sayısal göstergeyi kaldırıp oyuncuyu tahmine zorlamayalım.

## Ağır çatışma ve gökyüzü

Bugünkü sistem aynı anda tek saldırı dronu çalıştırıyor. Dron ve top olayları 45–80 saniyelik ortak aralığı paylaşabiliyor. Keşif uçuşu görsel. [Oyuncunun FPV dronu](DRON.md) ayrı bir plandır.

- **Baskı sürekliliği.** Bir düşman ateşi kesince diğeri devralabilir. Kurşunlar son görülen pencereyi veya siper kenarını kısa süre döver. Düşman görüşü kaybedince oyuncunun duvar arkasındaki yeni konumunu bilemez. Siperden kopan parçalar, yakın mermi sesi ve dostların çömelmesi tehlikeyi anlatır.
- **Çıkış fırsatı.** Her yoğun bölümde bir yöne hareket etmeye yetecek 2–4 saniyelik aralıklar denenir. Aralıkta başka sokaklardan ateş ve üstten motor sesi sürer. Kullanışlı siper gerçekten korur. Sürekli kamera sarsıntısı ve görüş kararması sınırlandırılır.
- **Daha fazla dron.** Önce duvar, tavan ve görüş kontrolü düzeltilir. İlk yoğun bölge denemesinde aynı anda 1–2 keşif dronu ve en çok 1 doğrudan saldırı tehdidi. Uzakta ek geçişler duyulur. Keşif dronu gördüğü son alanı işaretler. Kapalı çatı altına kaçılırsa takip kesilir. Dronlar dostları da hedef alabilir.
- **Tempo coğrafyaya bağlı.** Dron devriyesi, top ve piyade ayrı zamanlanır. Aynı oyuncuya kaçınılmaz darbeler üst üste bindirilmez. Aktif cephedeki kısa sessizlikler gerilimi taşır. Uzaklaşan oyuncunun peşine her on saniyede yeni düşman gönderilmez. Ses, fişek ve duman çevredeki başka çatışmalara yön verir.

## Yerde kalma ve garantili kurtarma

Mevcut üç saniyelik ölüm kartı ve yeni askerle doğma akışının yerine ağır yaralanma gelir. Bugün oyuncunun dostu sürükleyip sarabildiği sistemdeki yaralı hareketleri ve tedavi davranışları referans alınır.

1. Asker vurulduğu yere yığılır. Yerde kan birikir, silah elinin yanında kalır. Kamera baş hizasına düşer. Oyuncu kalkamaz, yürüyemez, sürünemez, ateş edemez veya serbest kamerayla çevreye bakamaz. Nefesle hafif hareket eden görüşten savaşı izler.
2. Yakın çatışma devam eder. Görüntü tamamen kapanmaz. Toprak parçaları, ayaklar, gölgeler, yaklaşan ekipman ve boğuk sesler zamanın geçtiğini anlatır. Geri sayım yoktur. Ek isabetler beklemeyi başa sarmaz. İyileştirilecek bedende kalıcı kopma uygulanmaz.
3. İlk hedef, düşüşten **6–15 saniye sonra** bir dostun yanında diz çökmesidir. Rastgele süre ulaşılabilir rotaya göre seçilir. Yakındaki uygun bir dost önceliklidir. Uygun kimse yoksa görünmeyen bir yaklaşım yolundan bir kurtarma ekibi gelir.
4. Kurtarıcı yaralanırsa diğeri devralır. Yol kapanırsa alternatif rota denenir. **20 saniyeyi** aşacak durumda son güvence olarak kısa bir bilinç bulanıklığı sırasında kurtarıcı oyuncunun yanında geçerli bir konuma alınır. Oyuncu yer değiştirmez. Bu istisna yalnızca kurtarma kilitlenirse kullanılır.
5. Dost yaklaşık 3 saniyede yarayı sarar, asker aynı yerde önce çömelerek doğrulur. Aynı silahlar, kısmi şarjörler ve dünya korunur. Dostlar kısa süre çevreyi tutar. Ayağa kalkma hareketi bitmeden yeniden düşme döngüsü önlenir. Sonrasında kontrol tamamen oyuncudadır.

## İlk oynanabilir deneme sırası

| Aşama | Deneme | Geçiş ölçütü |
|---|---|---|
| 1 | Mevcut köprüde M416, kamera ve ayrı şarjörler | Gündüz ve gece dolu, yarım, son fişek ve boş ayırt edilir. Kontrol, yarıda kesme, yere düşme ve silah değişiminde mermi sayısı korunur. |
| 2 | Aynı askerle kurtarma | Açık alan, bina, köprü ucu, dar siper, kurtarıcının vurulması ve hiç dost olmaması denenir. Oyuncu yerde kilitlenmez. |
| 3 | Siper baskısı ve çoklu dron | Kapalı çatı korur, ses yönü anlaşılır, siperden çıkmak tehlikeli ama mümkündür. Kurtarma baskı altında da tamamlanır. |
| 4 | Köprü, istasyon, sanayi çevresinde parçalı dünya ve iki eşzamanlı olay | Oyuncu iki yoldan birini seçer. Öteki olay ilerler. Geri dönüşte aynı sokaklar ve kararların etkisi görülür. |
| 5 | Uzun yürüyüş ve çeşitlilik | Farklı tohumlarda kopuk yfol, havada bina, tekrarlanan sahne ve ulaşılamayan hedef aranır. Uzun koşu, geri dönüş ve çatışma birlikte denenir. Yeni oturum temiz başlar. |

Her aşamada mevcut Intel UHD ölçümünü aynı çözünürlükte karşılaştır. Kare sürelerinin ortancasını, yüzde 95 ve 99 değerlerini, en uzun takılmayı, belleği ve yüklü parça sayısını kaydet. İlk kısa testte görülen takılmalar çözülmeden ayrıntı ve asker sayısını büyütme.
