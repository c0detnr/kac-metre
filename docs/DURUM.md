# Durum (2026-12-23)

**Oynanıyor:** üç harita (siper hattı, orman, konvoy), dört vakit ve hava, iki silah, 6 silah, 4 nişangâh, dost birlik, eriyen siper, turnike, tutukluk, bastırılma, bomba, düşman dronu, top.

**Yarım: oyuncunun FPV dronu (Q).** Ses, kamera (`mode: 'fpv'`) ve asker animasyonu hazır; `src/game.js`'e bağlanmadı. Kurallar `docs/OYUN.md`, notlar `docs/MIMARI.md`.

**Bilinen eksikler**
- Fare kilidi ve Esc ile durma gerçek tarayıcıda denenmedi. Gerçek telefon hiç denenmedi.
- En ağır an 160 çizim, 433 bin üçgen (bütçe 150 / 250 bin). Seyrek ~460 ms takılma, nedeni bilinmiyor.
- Uyumsuz nişangâhta yazı "tak" diyor. Sesler kulakla dinlenmedi.
- Bot ölçümü: el medyanı 193 sn (124-311), hedef 3-5 dk. Ayar: `src/rules.js` `WAVES`, `ENEMY`, `WEAPONS`.

**Fikirler (karar bekliyor):** el bombası, topçu desteği, sis bombası, yaralı dostu kurtarma.
