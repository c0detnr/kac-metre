# Ternograd | Açık harita planı

2026-12-25 · 140 × 120 m köprü kesiti oynanıyor. Aşağıdaki 600 × 600 m sabit yerleşim, bölge tasarımları için referans olarak korunuyor. Yeni hedef [her oturumda üretilen sonsuz dünya](SONSUZ-DUNYA.md). Bu hedef, aşağıdaki sabit sınır, zorunlu temas süresi ve yeniden doğma önerilerinin yerini alıyor. [İlerleme kaydı](DURUM.md) · [Mevcut oyun](OYUN.md)

**Amaç:** WASD ile serbest gezilen, Ukrayna Savaşı'ndan esinlenen tek harita. Oyuncu gezdikçe çatışmaya katılır, aksiyon kesilmez. Ternograd kurgusal bir çalışma adıdır. Sivil yoktur, her yer boşaltılmıştır.

## Değişmez kural: atmosfer

Oyunun gergin, karanlık, hüzünlü ve korkutucu askerî havası aynen korunur. Mevcut ışık, sis, renk, hava, ses, yaralanma ve ölüm dili ([görsel referans](GORSEL.md)) yeni haritada da geçerlidir. Aksiyonun arasında kısa, tedirgin sessizlikler kalır. Parlak renk, neon, şaka ve arcade hissi yok. Her aşama eski haritanın ekran görüntüsüyle yan yana karşılaştırılır.

## Yerleşim

600×600 m, tek parça, yüklemesiz. Düzensizdir: bölgeler eşit boyda, hizalı ya da simetrik değildir. Çizimde bir sütun yaklaşık 10 m, bir satır yaklaşık 35 m. Kuzey yukarıda.

```
^^^^^^^^^^^^^^^^        ~~                      h   h
^^^^^^ D ^^^^^^^^^       ~~~                  h  E h
^^^^^^^^^^^^^^^^^^^ z       ~~~           .....h.. h  h
^^^^^^^^^^^^^^^^^^  zz          ~~      .....
  ^^^^^^^^^^^^^^   z       # ## ~~ ### ..
   ^^^^^^^      zz    ## ##### ~~ #####.#
     ^^^   ......z...## ## A ##==### ####
  h      ..       zz   ##### # ~~ ####  ##        ^^^
  H h  ..          z     ## ## ~~  ### #  #      ^^^^^
   h  .             zz      ..  ~~    ##  B #   ^^^^^^^
     .                zz   .     ~~    .#        ^^^
  \\  .                 z .        ~~~  .             zz
    \\ C #          nn   .zz          ~~ ...        zz
      \\ ##        nGnn  .  zzz         ==  ..   zzz
        \\  #.......nn...      zzzz  zz  ~~   I..
          \\                       zz      ~~~   ...
```

`^` orman, `~` nehir, `=` köprü, `.` yol, `z` siper, `#` bina, `h` ev, `n` tepe, `\\` pist

| Yer | İçerik | Çatışma |
|---|---|---|
| A · Şehir | Nehrin böldüğü yıkık apartmanlar, dar sokaklar, pazar yeri, köprü | Sokak ve bina, köprü için kavga |
| B · Hastane | Şehrin kenarında, terk edilmiş, 2 kat ve çatı | Koridor, çatıda nişancı |
| C · Havaalanı | Çapraz pist, hangar, uçak enkazı, kule | Uzun menzil, dron tehlikesi |
| D · Orman | Büyük, düzensiz, yanık ağaçlar, gizli mevziler. Doğuda küçük koru | Orta mesafe, pusu |
| E · Köy | Yol boyunca dağınık evler, bahçeler, ahırlar | Ev ev temizlik |
| G · Radar tepesi | Küçük, geniş görüşlü | Yüksek yeri tutma |
| H · Çiftlik, I · Benzinlik | Yol üstü küçük noktalar | Kısa çatışma |

- Siper hattı kıvrılır, kopar, nehrin ötesinde sürer. İçinde yürünür, sığınakları ve dron ağları vardır.
- Konvoy ayrı bölge değildir, enkazlar yollara dağılır. Yol kenarlarında çukur, enkaz ve tek tük ev bulunur.
- Binaların 8-10 tanesine girilir, kalanı dışarıdan yıkık görünür.

## Hareket ve siper alma

- WASD serbest hareket, fare 360° bakış. Siper alma isteğe bağlıdır, asker kendiliğinden yapışmaz.
- **Space = sipere geç (GTA gibi).** Bakılan yöndeki en yakın uygun sipere geçer ve yaslanır: ağaç, duvar, bina köşesi, kum torbası, araç enkazı, hendek kenarı. Tekrar Space ile çıkar. Yakında siper yoksa bir şey olmaz.
- Siperdeyken A/D siper boyunca kaydırır. Sağ tuş basılıyken yandan ya da üstten çıkıp nişan alır, bırakınca saklanır. Sol tuş tek başına kör ateştir.
- Yüksek siperde (duvar, ağaç) ayakta yaslanır ve yandan çıkar. Alçak siperde (torba, enkaz) çömelir ve üstten de çıkar.
- Siper yine erir ve delinir. Yıkılırsa asker siperden ayrılır, kontrol serbest harekete döner.
- Deneme değeri: yakalama mesafesi 3 m.

## Aksiyon

1. **10 saniye kuralı:** 10 sn çatışmasız kalan oyuncunun yakınına devriye, baskın ya da dron gelir. Düşman görüş alanında ya da dibinde belirmez.
2. **Sıcak bölge:** Bir bölgede hep büyük çatışma sürer. Dumanı görünür, sesi duyulur. 3-4 dakikada başka bölgeye kayar.
3. **Dostlar** oyuncu gelmeden de savaşır.
4. **Dronlar:** Kamikaze dron açıkta kovalar, vurulur ya da binaya kaçılır. Keşif dronu oyuncuyu görürse ardından top düşer.

**Harita sabittir.** Her oyunda rastgele olanlar: doğuş yeri, sıcak bölge, devriyeler ve dronlar, silahların yeri, yanan araçlar, hava ve saat.

## Kurallar

Öneriydi, itiraz gelmedi. İlk denemede yeniden değerlendirilecek.

- Ölünce 3 sn sonra en yakın dost mevzide doğulur, savaş sürer. Skor tek canda vurulan düşman sayısıdır.
- 5 isabette ölüm (şu an 3). Turnike ve kanama kalır.
- İlk sürümde binilen araç yok.

## Teknik sınırlar

- **Kalır:** silahlar, sesler, asker modeli, hava, patlamalar, parçalanan siper.
- **Yeniden yapılır:** hareket ve yürüyüş animasyonları, 360° kamera, duvar çarpışması, düşman ve dostun yol bulması, her yöne bakabilen siper. Mevcut kod düşmanı hep -z'de varsayar.
- **En büyük risk performans.** Mevcut haritada takılmalar ölçüldü ([kayıt](DURUM.md)). Yalnızca yakındaki bölgeler ve askerler tam çalışır.

## Yapım sırası

- [ ] 1. (Oynanıyor, his değerlendirmesi bekliyor) Köprü çevresinden küçük alan: WASD, 360° kamera, Space ile siper alma, çarpışma, girilebilen birkaç bina, kısa siper. Hareket, vuruş hissi ve kare süresi oturmadan büyütme.
- [ ] 2. Bütün harita kaba kutularla. Mesafe, tempo ve 10 saniye kuralı denenir.
- [ ] 3. Bölgeler tek tek bitirilir: şehir, siper ve yollar, köy, orman, hastane, havaalanı, küçük noktalar.
