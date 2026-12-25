# Oyuncunun FPV dronu | Plan

Durum: 2026-12-25, plan. Kod yazılmadı, kullanıcı onayı bekliyor. Yalnız serbest harita (`src/roam.js`) için.

**Tek cümle:** 20 saniyeliğine avcı sensin, ama bedenin orada savunmasız duruyor.

## Akış
1. **Q:** asker olduğu yerde çömelir, dronu çıkarır, gözlüğü takar (1,8 sn). Vurulursa ya da Q'ya yeniden basılırsa kesilir.
2. **Uçuş:** ekran dronun kamerasına geçer. Fare yön, W/S hızlan ve yavaşla. Dron hep ileri akar. Pil 20 sn.
3. **Vuruş:** sol tuş ya da çarpma patlatır. Araç ve varil zincirleme patlar, siper arkasındaki düşman ölür.
4. **Dönüş:** patlayınca yayın karlanır, kesilir, 1 sn sessizlik, sonra bedene dönülür.

## Gerilim
- Beden korunmaz. Uçarken arkadan ayak sesi gelirse duyulur, vurulunca yayın kopar.
- Bedenden uzaklaştıkça ve duvar arkasında görüntü karlanır: 90 m'de kopar.
- Düşman dronu duyar, bakar, ateş eder. Kimi kaçar, kimi donup kameraya bakar.
- Hedefin yüzü son anda net görünür. Skor yazısı çıkmaz.

## Sayılar
Başta 1, en çok 2 dron. Yenisi ganimetten ya da 8 öldürmede bir. Patlama düşman dronunun bombasıyla aynı güçte (`BLASTS.bomb`).

## Yapım sırası
1. Dron duvardan geçmesin: düşman dronunu da düzeltir (`space.raycast`).
2. Uçuş kuralları `src/drone.js` içinde, saf ve testli: hız, pil, sinyal, çarpma.
3. `roam.js`: Q, kamera, beden, patlama, dönüş. Asker animasyonu, `fpv` kamerası, gözlük ve yayın sesi hazır.
4. Düşmanın duyması, ateş etmesi ve kaçması (`squad.js`).
5. Minimapte dron, mermi kutularının yanında dron ganimeti.

## Sonraya
Keşif dronu, bomba bırakan dron, sinyal kesici, telefon kontrolü.
