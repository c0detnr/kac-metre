# Oyun

**Tek cümle:** Siperin eriyor, karşıdan geliyorlar, ne kadar dayanırsın?
Bir el 3-5 dakika. Aç, oyna, öl, tekrar bas. Hikâye, menü, yönetim yok. Ton karanlık ve ciddi; ülke, birlik, bayrak kurgusal.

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
- Başlangıç: M416, ikinci yer boş. Silahlar siperlerin yanında ara sıra çıkar, ilki ilk dalgada. Boş yer varsa oraya girer; yoksa **eldekiyle** yer değiştirir, bırakılan yere düşer ve geri alınabilir. Her silah kendi mermisini taşır; eldekinin bütün mermisi bitince ötekine kendiliğinden geçilir.
- **Silahlar:** M416 (dengeli), AUG (daha isabetli, tümleşik 1.5x, biraz yavaş), sniper (sürgülü, dürbünlü, gövdeye tek atış, atışlar arası ~1.3 sn), makineli, pompalı, RPG (az mermi, alan hasarı). Mermi paketi eldeki ve sırttaki silahı doldurur.
- **Nişangâhlar:** yerden bulunur, eldeki silaha takılır, silahta görünür ve silahla birlikte gider. Öncekinin yerine geçer; eskisi yere düşer.
  - **Lazer (red dot, 1x):** ince yuvarlak çerçeve, tek kırmızı nokta. En hızlı açılır.
  - **Holo (1x):** köşeli geniş cam, kırmızı halka + nokta.
  - **2x:** kısa tüp, kalın kenar, ince artı ve nokta.
  - **3x:** uzun prizmatik tüp, ok ucu + mesafe çizgileri.
  - Sniper kendi 4x dürbünüyle gelir. Uyum: M416, AUG, makineli, sniper hepsini alır; pompalı yalnızca lazer ve holo; RPG almaz. Takılı değilse gez-arpacık (AUG'un tümleşik 1.5x'i).
- **İki nişan biçimi (PUBG gibi):** sağ tuş **basılı** = omuzdan; sağ tuşa **kısa bas** = nişangâhın içinden (gözden) bakış, tekrar basınca çömelir. Telefonda ayrı nişangâh düğmesi.
- **Bizim FPV dron (Q):** asker siperin arkasına çömelir, çantasından dronu çıkarır, gözlüğünü takar (~1.8 sn, kesilebilir), sonra ekran dronun kamerasına geçer.
  - Uçuş: dron hep ileri akar; fare/sürükleme yön, W/S hızlan-yavaşla. Pil ~20 sn. Sol tuş ya da çarpma = patlar (alan hasarı, araç ve varilleri tutuşturur, siper ardındaki düşmanı alır). Q ya da sağ tuş = bırak, dron düşer.
  - Görüntü: analog yayın; karıncalanma, uzaklaştıkça ve pil bitince bozulan sinyal, sade gösterge (pil, sinyal, mesafe). Patlama anında yayın karıncalanıp kesilir, ~0.5 sn sonra siperde gözlüğü çıkarırsın.
  - **Bedeli:** uçururken beden siperin arkasında durur, dünya akmaya devam eder: siperin erir, vurulursan yayın kesilir ve bedene dönersin. Düşman dronu duyunca ona ateş eder, vurup düşürebilir.
  - Başta 1 dron; her 3 dalgada bir ya da yerden bulunca bir tane daha, en çok 2. Sığınacak siperi olmayan ya da koşan asker kullanamaz.
- **Dost birlik:** cephemizde yan siperlerde 2-3 asker bizimle savaşır: siper alır, ateş eder, bastırılır, siperi eriyince yer değiştirir, vurulunca ölür ve cesedi kalır. Düşman ateşi onlarla oyuncu arasında bölünür. Skoru onlar taşımaz: isabetleri zayıf, asıl işi oyuncu yapar. Ölenin yerine en erken 2 dalga sonra yenisi koşarak gelir. Oyuncunun boş siperi kalmalı: dostun tuttuğu siper atlanır.
- Kan, uzuv kopması (patlama ya da aynı uzva üst üste isabet), yerde kalan cesetler, sürünen yaralı.
- Ölünce: "Danilo, 23. Fırıncıydı. / 6. dalgaya kadar dayandı." En iyi dalga küçük yazar (localStorage). Tek dokunuşla 1 sn içinde yeniden başlar.
- Her elde harita, vakit ve hava rastgele.

## Kontrol
- PC (pointer lock): fare nişan, sağ tuş basılı kalk, sol tuş ateş, A/D siper değiştir, R şarjör/tutukluk, F turnike, Q dron, E silah ya da nişangâh al, **1 / 2 ya da tekerlek** silah değiştir.
- Telefon: sağ yarı basılı = kalk, sürükle = nişan; sol yarı basılı = ateş; sol yarıda yana kaydır = siper değiştir; gerektiğinde beliren küçük düğmeler (şarjör, turnike, al) ve hep görünen silah değiştirme düğmesi.

## Sıra
1. Siper hattı + orman, omuz kamerası, vakit ve hava. 2. Vurulmuş konvoy. Sonra: yıkık köprü, tren garı.
