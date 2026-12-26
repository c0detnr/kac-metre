# Oyuncunun FPV dronu

Durum: 2026-12-25, serbest haritada (`src/roam.js`) çalışıyor. Tuş **3**. Uçuş kuralları `src/drone.js` içinde.

**Tek cümle:** 20 saniyeliğine avcı sensin, ama bedenin orada savunmasız duruyor.

## Akış
1. **3:** asker olduğu yerde çömelir, dronu çıkarır, gözlüğü takar (1,8 sn). Vurulursa ya da 3'e yeniden basılırsa kesilir.
2. **Uçuş:** ekran dronun kamerasına geçer. Fare yön, W/S hızlan ve yavaşla. Dron hep ileri akar. Pil 20 sn.
3. **Vuruş:** sol tuş ya da çarpma patlatır. Araç ve varil zincirleme patlar, siper arkasındaki düşman ölür.
4. **Dönüş:** patlayınca yayın yarım saniye karlanır, sonra bedene dönülür.

## Gerilim
- Beden korunmaz. Vurulunca yayın kopar.
- Bedenden uzaklaştıkça ve duvar arkasında görüntü karlanır: açıkta 87 m civarında kopar. Haritanın ucunda da kopar.
- Düşman 30 m'den fark eder ve ateş eder, iki mermi düşürür. 12 m'ye girince kimi kaçar, kimi donup kameraya bakar.
- Hedefin yüzü son anda net görünür. Skor yazısı çıkmaz.

## Sayılar
Sınırsız. Patladıktan ya da bırakıldıktan 5 sn sonra yenisi sırtında. Patlama düşman dronunun bombasından biraz geniş (`BLASTS.fpv`).

## Sonraya
Keşif dronu, bomba bırakan dron, sinyal kesici, telefon kontrolü.
