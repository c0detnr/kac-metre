# Oyun | Three.js web prototipi

Bu belge web sürümünü anlatır. Godot sürümünün güncel kapsamı [Godot tasarımında](GODOT.md), tamamlanan işler [ilerleme kaydında](DURUM.md) bulunur.

**Serbest oyunun sonraki aşaması** için [sonsuz dünya, fiziksel şarjör kontrolü, ağır çatışma ve yerinde kurtarma](SONSUZ-DUNYA.md) planlandı. Aşağıdaki kontroller mevcut sürüme aittir.

**Tek cümle:** Siperin eriyor, karşıdan geliyorlar, ne kadar dayanırsın?
Dalgalar oyuncu ölene kadar sürer. Aç, oyna, öl, tekrar bas. Birlikler kurgusal. Bayrak yalnızca oyuncunun görünümünü değiştirir.

**Bilgisayarda varsayılan oyun artık serbest haritadır** (`src/roam.js`, [plan ve kurallar](HARITA.md)). WASD yürü, Shift koş, Space sipere geç ve ayrıl, sağ tuş nişan, sol tuş ateş, C çömel, T fener, 3 dron, G el bombası (sınırsız, baktığın yere 9-32 m, değince patlar), E düşen bombayı geri at, 1/2 ya da tekerlek M416 ve RPG (haritanın solundaki siluet listesinde eldeki beyaz, ötekiler gri), V basılı şarjöre bak, R şarjör, M büyük harita. Sağ alttaki harita 45 m çevreyi gösterir; düşman yalnız ateş edince ya da görülünce 3 sn işaretlenir. 0 geliştirici serbest kamerası (WASD uç, Space ve C yüksel/alçal, Shift hızlan; asker vurulmaz). Aşağıdaki şeritli oyun `?map=trench|forest|convoy` ile ve telefonda açılır.

**Tank (T, serbest harita).** Çevrende hep üç Leopard durur; ilki indiğin yerin dibinde, ötekiler 18-45 m uzakta. Haritada beyaz tank işaretidirler, en yakını çerçevenin kenarında da görünür. Yol yoksa açık araziye yerleşirler. Yanında T bindirir, içerideyken T indirir; başka yerde T fenerdir. W/S gaz ve geri, A/D dönüş, fare kule, sol tuş top (3 sn'de bir). Siper, varil ve düşman ezilir, dost kenara çekilir. Tüfek mermisi seker, dron ve top mermisi işler: üç tam isabette tank yanar, sen dışarı fırlarsın. 75 m'den uzakta kalan ya da yanıp 30 m geride bırakılan tankın yerine yakınına yenisi gelir (3 sn'de en çok bir tane, gözünün önünde değil).

**Ana menü.** Oyuncuyu izleyen dronun yayını. Deploy, Soldier, Controls. Fare ya da yukarı ve aşağı ok ile Enter; Esc kontrollerden döner. Boşluğa tıklamak oyunu başlatmaz. Gergin müzik ilk tıklama ya da tuşla başlar (tarayıcı kuralı). Oyunun bütün metinleri İngilizcedir.

**Duraklatma (Esc).** Oyunun donmuş karesi üstünde Resume, Soldier, Controls, Main menu. Savaş sesleri donar, menü müziği çalar. Main menu oyunu bırakır ve yeni oyunu hazırlar.

**Hava.** Her oyun akşam ve fırtınayla başlar (`OPENING`), sonra hava ve vakit kendi değişir. Adresteki `?time=&weather=` bunu ezer. Saha ayarları menüde yoktur, P ile açılır.

**Açılış: uçaktan atlayış (serbest harita).** Deploy seçilince hedef köşesi askere kilitlenir, yayın kesilir ve oyun F-35'te başlar.
- **Uçakta:** A/D uçağı döndürür. Üstte altındaki ve ilerideki bölgenin adı yazar. Haritada bölgeler renkli ve adlıdır, kesikli daire şimdi atlarsan inebileceğin alandır. **Space** atlar, 28 sn'de atlamazsan kendiliğinden atlanır.
- **Atlayış:** kanopi açılır, kokpitten atlarsın (fırlatma koltuğu yok), 1 sn sonra paraşüt açılır. Uçak sen atladıktan sonra füzeyle vurulur ve düşer.
- **Paraşütte:** fare yön, W/S uzağa ve yakına, Shift hızlı iniş; yaklaşık 12 sn sürer. Haritadaki çarpı iniş yerindir. Son 24 m'de su, bina ve duvardan uzağa süzülür. Havadayken sana ateş edilir ama vurulmazsın.

**Silah ve mühimmat (serbest harita):** elde M416, sırtta nişangâhsız RPG; başka silah ve ganimet yok. Yedek şarjör ve roket sınırsız, ekranda mermi sayısı yok, tutukluk yok.
- **V basılı:** asker şarjörü çıkarıp pencereli yüzünü gösterir (0,45 sn), bırakınca aynısını takar (0,4 sn). Makinelide kutu elde, pompalıda fişekler ve RPG'de roket silahın üstünde görünür. Yedekler yelekte ve kemerde durur, yalnız eldeki silahınkiler görünür.
- **R:** dolu şarjör takar. Yeni şarjör yuvaya oturmadan kesilirse eskisi kalır.
- Şarjör ya da roket bitince asker kendiliğinden yenisini takar. İncelerken ateşe basılırsa önce şarjör oturur; tuş hâlâ basılıysa ateş edilir.

**Dron (3):** çömelip 1,8 sn'de kaldırırsın, 20 sn uçar. Fare yön, W/S hız, sol tuş ya da çarpma patlatır, 3 bırakır. Bedenin yerinde kalır, vurulursa yayın kopar. Sayısı sınırsız: patladıktan ya da bırakıldıktan 5 sn sonra yenisi sırtında. [Ayrıntı](DRON.md)

**Serbest haritada korku ve duygu**
- **Karanlık iç mekân:** çatı altında ortam kararır, dışarının sesi boğulur, betonda ayak sesi ve damla duyulur. Fenersiz oyuncuyu düşman en çok 12 m'den görür; ateş edince 1,5 sn görünür olur. T feneri yakar, düşmanın görüşü 15 m uzar.
- **Yerde kalma:** 4 isabette düşersin, kıpırdayamazsın ama fareyle etrafa bakarsın, ölüm müziği çalar, savaş sürer. 3-6 sn sonra bir dost gelip 3 sn'de kaldırır; yolda vurulursa başkası gelir, en geç 15 sn'de kurtulursun. Aynı yerde, aynı silahlarla kalkarsın, 2,5 sn vurulmazsın. Bandaj ve kanama yok; 6 sn vurulmazsan sağlık yavaşça toparlanır.
- **Gök:** başta 1, zamanla en çok 3 düşman dronu. Çatı altına girince izini kaybederler, 3 sn arayıp giderler; içerideyken yenisi gelmez. Dalan dron sana ya da dostuna çakılır, son anda yana kaçılır; bombacı tepeden bırakır; keşif dronu yerini bildirir ve yakınına top düşer. Vur ya da binaya gir.
- **F-35 geçişleri:** savaşta 15-25 sn'de bir, çatıların hemen üstünden, bazen çift. Yarısı arkandan gelip başının üstünden kaçar, kalanı önünden geçer. Neredeyse sessiz yaklaşır, sonra birden kükrer ve ekranı sarsar; içeride boğuk duyulur. Yalnız atmosferdir, hasar vermez.
- **Gerilim müziği:** dron üstüne kilitlenince, yoğun ateş altında ya da bir isabet kala girer, tehlike geçtikten 6 sn sonra söner.
- **Baskı:** aynı anda en çok 4 düşman sana ateş eder, arada 2-4 sn'lik çıkma fırsatı verir.
- **Ölünün telefonu:** en erken 2,5 dk sonra, çatışma dinince yakındaki bir ölünün yanında çalar. Ekranda “Annem” yazar, açan olmaz. Sonraki en erken 8 dk sonra.
- **Patlamadan sonra sessizlik:** yakına düşen top mermisinden sonra kulak çınlar, toz kalkar, 35 m içindeki askerler siner. 5 sn sonra uzaktan biri bağırır. En çok 25 sn'de bir.

## Asker hazırlığı

Açılışta veya P ile duraklatınca **Askeri hazırla** düğmesine bas. Askeri yatay sürükleyerek 360° döndür, tekerlek veya + ve − ile yaklaş ve uzaklaş. Yakın planda dikey sürükleyerek kadrajı taşı. **Tam boy** başlangıç açısına döndürür.

- Üniforma ve kask kaplaması bağımsız seçilebilir. Türkiye, Ukrayna, Rusya, Almanya ve ABD armaları sağ omuzda ve göğüste birlikte değişir.
- Yüz yapısı, ten, sakal, maske, gözlük, kask ve ekipman seçimleri birbirini silmez. Örtülü bir yüzü açınca sakal tekrar görünür.
- Çamur, ıslaklık, aşınma, kan ve bandaj görsel ayarlardır. Sağlık, turnike, mühimmat ve isabet kuralları değişmez.
- **Kaydet ve dön** görünümü bu tarayıcıda saklar. Kayıt engellenirse görünüm oturum boyunca korunur. **×**, Esc veya P kaydedilmemiş değişiklikleri bırakır. P panelinden geldiysen tekrar P ile oyuna dön.

## Oynanış
- Asker sırtı kameraya dönük, siperin arkasında. **Düşman hep karşıda** (derinlikte, -z). Sağdan soldan düşman gelmez.
- Kalkınca kamera sağ omza yaklaşır, ekran ortasında nişangâh, TPS gibi ateş. Bırakınca çömelir, kamera geri çekilir.
- Siper önünde erir; delikten vurulursun. Çömelikken ateş: nişan hattında delik varsa oradan isabetli atış, yoksa siperin üstünden **kör ateş** (dağınık, bastırır).
- Siper bitince sola ya da sağa, yenisine koşar. Koşu açıktadır.
- **Dalgalar:** ilk mermi en geç 5 sn'de. Dalga ~30 sn, arada ~5 sn sessizlik, her dalga daha sert. Aralarda dron ya da top ıslığı.
- **Turnike:** vurulunca kanama; F basılı ~2 sn sarar, o sırada ateş yok. Sarılmazsa ~12 sn'de ölüm. 3 isabette ölüm.
- **Bastırılma:** yakından geçen mermi görüşü daraltır, nişanı titretir; siperde birkaç sn'de geçer. Düşmana da işler.
- **Tutukluk:** seyrek, uzun seride ve sağanakta artar; R ile ~1 sn'de açılır.
- **Patlayanlar:** yakıt varili, mühimmat sandığı, araç. Yakındakileri zincirleme patlatır.
- **İki silah:** asker aynı anda en çok 2 silah taşır (PUBG gibi). Eldeki elinde, öteki sırtında **görünür**. Değiştirince yalnızca bu ikisi arasında geçer (~0.6 sn: eldeki sırta, sırttaki ele).
- Başlangıç: 1× kırmızı noktalı M416, ikinci yer boş. Silahlar siperlerin yanında ara sıra çıkar, ilki ilk dalgada. Boş yer varsa oraya girer; yoksa **eldekiyle** yer değiştirir, bırakılan yere düşer ve geri alınabilir. Her silah kendi mermisini taşır; eldekinin bütün mermisi bitince ötekine kendiliğinden geçilir.
- **Silahlar:** M416 (dengeli), AUG (daha isabetli, tümleşik 1.5x, biraz yavaş), sniper (sürgülü, dürbünlü, gövdeye tek atış, atışlar arası ~1.3 sn), makineli, pompalı, RPG (az mermi, alan hasarı). Mermi paketi eldeki ve sırttaki silahı doldurur.
- **Nişangâhlar:** yerden bulunur, eldeki silaha takılır, silahta görünür ve silahla birlikte gider. Öncekinin yerine geçer; eskisi yere düşer.
  - **Kırmızı nokta (1×):** ince yuvarlak çerçeve, tek kırmızı nokta. En hızlı açılır.
  - **Holo (1x):** köşeli geniş cam, kırmızı halka + nokta.
  - **2x:** kısa tüp, kalın kenar, ince artı ve nokta.
  - **3x:** uzun prizmatik tüp, ok ucu + mesafe çizgileri.
  - Sniper kendi 4x dürbünüyle gelir. Uyum: M416, AUG, makineli, sniper hepsini alır; pompalı yalnızca kırmızı nokta ve holo; RPG almaz. Takılı değilse gez-arpacık (AUG'un tümleşik 1.5x'i).
- **İki nişan biçimi (PUBG gibi):** sağ tuş **basılı** = omuzdan; sağ tuşa **kısa bas** = nişangâhın içinden (gözden) bakış, tekrar basınca çömelir. Telefonda ayrı nişangâh düğmesi.
- **Bizim FPV dron (Q):** asker siperin arkasına çömelir, çantasından dronu çıkarır, gözlüğünü takar (~1.8 sn, kesilebilir), sonra ekran dronun kamerasına geçer.
  - Uçuş: dron hep ileri akar; fare/sürükleme yön, W/S hızlan-yavaşla. Pil ~20 sn. Sol tuş ya da çarpma = patlar (alan hasarı, araç ve varilleri tutuşturur, siper ardındaki düşmanı alır). Q ya da sağ tuş = bırak, dron düşer.
  - Görüntü: analog yayın; karıncalanma, uzaklaştıkça ve pil bitince bozulan sinyal, sade gösterge (pil, sinyal, mesafe). Patlama anında yayın karıncalanıp kesilir, ~0.5 sn sonra siperde gözlüğü çıkarırsın.
  - **Bedeli:** uçururken beden siperin arkasında durur, dünya akmaya devam eder: siperin erir, vurulursan yayın kesilir ve bedene dönersin. Düşman dronu duyunca ona ateş eder, vurup düşürebilir.
  - Başta 1 dron; her 3 dalgada bir ya da yerden bulunca bir tane daha, en çok 2. Sığınacak siperi olmayan ya da koşan asker kullanamaz.
- **Dost birlik:** cephemizde yan siperlerde 2-3 asker bizimle savaşır: siper alır, ateş eder, bastırılır, siperi eriyince yer değiştirir, vurulunca ölür ve cesedi kalır. Düşman ateşi onlarla oyuncu arasında bölünür. Skoru onlar taşımaz: isabetleri zayıf, asıl işi oyuncu yapar. Ölenin yerine en erken 2 dalga sonra yenisi koşarak gelir. Oyuncunun boş siperi kalmalı: dostun tuttuğu siper atlanır.
- Kan, uzuv kopması (patlama ya da aynı uzva üst üste isabet), yerde kalan cesetler, sürünen yaralı.
- Ölünce: "Danilo, 23. Fırıncıydı. / 6. dalgaya kadar dayandı." En iyi dalga küçük yazar (localStorage). Tek dokunuşla 1 sn içinde yeniden başlar.
- Varsayılan harita Siper Hattı. Vakit ve hava rastgele başlar. Hava ilk kez 36–62 saniyede değişmeye başlar. Vakit sabah, öğle, akşam ve gece sırasını izler. P panelinde **Değişken hava ve vakit** kapatılarak koşullar sabitlenebilir.
- Yakın mevzide ateş eden dosta rastgele topçu atışı gelebilir. Gece yağmurunda olasılık artar. Dost o atışta ölürse Merkez iki kez çağırır. Bu çağrı dizisi normal oyunda el başına en çok bir kez duyulur. Diğer olasılıklar gece işaret fişeği ve siperin önüne düşen top mermisidir.
- **P → Yan mevziyi dene** uygun bir dost varken gece sağanağını başlatır. Denemede kamera başlangıçta iki mevziye bakar, yapay zekâ çalışır ve skor kaydedilmez. Normal oyunda kamera oyuncunun kontrolünde kalır.
- **P** saha ayarlarını açıp kapatır. Silah, optik, hava, kamera ve deneme ayarları buradan değişir. Omuzdan ateşte crosshair açıktır. Kısa sağ tıkla 3B nişangâha geçilir. Büyütme yalnız cam içinde görülür.

## Kontrol
- PC (pointer lock): fare nişan, sağ tuş basılı kalk, sol tuş ateş, A/D siper değiştir, R şarjör/tutukluk, F turnike, Q dron, E silah ya da nişangâh al, **1 / 2 ya da tekerlek** silah değiştir.
- Telefon: sağ yarı basılı = kalk, sürükle = nişan; sol yarı basılı = ateş; sol yarıda yana kaydır = siper değiştir; gerektiğinde beliren küçük düğmeler (şarjör, turnike, al) ve hep görünen silah değiştirme düğmesi.

## Sıra
1. Siper hattı + orman, omuz kamerası, vakit ve hava. 2. Vurulmuş konvoy. Sonra: serbest hareketli açık harita, [Ternograd planı](HARITA.md).
