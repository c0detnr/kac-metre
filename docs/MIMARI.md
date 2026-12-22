# Mimari ve modül sözleşmeleri

ES modülleri, importmap ile `three` → `./node_modules/three/build/three.module.js`, `three/addons/` → `./node_modules/three/examples/jsm/`.
Tek bağımlılık three. TypeScript, bundler ve olay kütüphanesi yok.

## Koordinatlar
Birim metre, saniye. +x ilerleme yönü, +y yukarı, +z kameraya doğru. Çatışma z=0 düzlemindedir; ayakta asker 1.8 m.
Mermi z=0 düzleminde (x,y) doğru parçasıdır. Oyuncu +x'e, düşman -x'e bakar.

## Kurallar
- Her modül yalnızca kendi dosyalarını yazar ve başka modülü import etmez; bağımlılık parametreyle gelir. Birleştiren yer `src/game.js`.
- `update` içinde nesne yaratma: geçici Vector3'ler modül düzeyinde, parçacıklar havuzda.
- Konumlar THREE.Vector3; `out` parametresi doldurulur ve döndürülür.
- Malzeme adları: `'wood' | 'sandbag' | 'concrete' | 'mud' | 'metal' | 'flesh'`.
- Uzuv adları: `'head' | 'torso' | 'armL' | 'armR' | 'legL' | 'legR'`.
- Rastgelelik oynanışı etkilemiyorsa Math.random yeterli.

## src/render.js — `createRender(canvas)`
`{ renderer, scene, camera, update(dt, t, focusX), render(), resize(), toPlane(clientX, clientY, out), flash(pos, color, intensity, duration), flare(x), shake(amount), setHurt(0..1), setFade(0..1) }`
- `focusX` kameranın yumuşak izlediği x. `toPlane` ekran noktasını z=0 düzlemine çevirir. `flare` aydınlatma fişeği atar (~12 sn iner). `setFade(1)` tam siyah.
- Gökyüzü, sis, yağmur, ışıklar ve son geçiş burada.

## src/world.js — `createWorld(scene)`
`{ length, groundY(x), coverSpots: [{x, w, h, material}], roofs: [{x0, x1}], corpseSpots: [{x, z, rot}], update(dt, t, focusX) }`
- Çamur zemin, siper duvarları, tahta kaplama, dikenli tel, yanmış ağaç, uzak silüetler. `roofs` drondan koruyan üstü kapalı aralıklar.
- z=0 yürüme şeridinde `groundY` yumuşaktır (eğim < 0.15). Eriyen siperleri çizmez, yalnızca yerlerini verir. Aralık 7-12 m.

## src/covers.js — `createCovers(scene, { onChunk })`
`{ list, add({x, y, w, h, material}) → cover, raycast(from, to) → {cover, point, t} | null, damage(point, radius, power), integrity(cover) → 0..1, blocks(cover, y) → bool, update(dt), clear() }`
- `x` merkez, `y` taban. Izgara hücreleri ~0.12 m, z'de 2-3 katman; hepsi InstancedMesh. Mermi yolundaki ilk dolu hücrede durur, delikten geçer (delik = o x,y'de tüm z katmanları boş).
- `t` 0..1, from→to üzerindeki oran. Desteksiz kalan hücreler düşer. `onChunk(pos, material, count)` parça koptuğunda çağrılır.
- Hücre mantığı THREE'siz, saf bir sınıf olarak `src/covergrid.js` içinde; testi `src/covergrid.test.js`.

## src/fx.js — `createFx(scene, { groundY })`
`{ muzzle(pos, dir), casing(pos, dir), tracer(from, to), impact(pos, dir, material), chunk(pos, material, count), blood(pos, dir, amount), drip(pos), explosion(pos, size), smoke(pos, size), update(dt), clear() }`
- Yerde kalıcı izler (kan, kovan, krater) sınırlı havuzdadır, dolunca en eskisi silinir. Işık yaratmaz; `render.flash`'i oyun çağırır.

## src/soldier.js — `createSoldier({ side: 'player' | 'enemy', seed })`
`{ group, state, setState(s), aimAt(pos), kick(), reload(duration), muzzle(out), ejector(out), hitTest(from, to) → {part, point, t} | null, sever(part, impulse), die(impulse), severed: Set, onBleed, update(dt), dispose() }`
- `state`: `'crouch' | 'aim' | 'run' | 'prone' | 'crawl' | 'dead'`. Geçişler yumuşak, animasyon kodla (iki kemikli IK ile eller silahta, ayaklar yerde).
- `group.position` ayak noktasıdır, oyun taşır. `sever` uzvu gövdeden ayırır, fiziksel düşen parça yapar, kesikte kanayan uç bırakır; `onBleed(pos, dir)` geri çağrısı kan için.
- Silah modeli M416 (oyuncu) ve farklı siluetli bir tüfek (düşman), `src/rifle.js` içinde.

## src/audio.js — `createAudio()`
`{ ready, unlock(), update(dt), shot(who: 'player' | 'enemy', x), impact(material, x), flyby(x), casing(), reload(), empty(), explosion(x, size), whistle(x, duration), drone() → {set(x, dist, throttle), stop()}, step(), collapse(x), bodyfall(x), flare(x), scream(x), breath(level 0..1), radio(text?), music('tension' | 'death' | null), setHurt(0..1), ring(amount), stopAll() }`
- `sounds/*.mp3` örneklerini çalar; açılmayan dosyanın yerine kısa sentez geçer (çığlık, telsiz, nefes ve müzik o zaman susar). Kulak çınlaması hep sentezdir.
- `ready`: bütün sesler çözülünce biten Promise, hata vermez. Oyun ilk dokunuşu bundan sonra kabul etmeli. `ready` ve `unlock` tamamlanmadan her çağrı sessizce geçer; o sırada alınan `drone()` da sessiz kalır.
- `x` oyuncuya göre metredir: pan, mesafe kısılması ve gecikmesi buradan. `explosion.size` 1 = top mermisi, 0.4 = dron bombası.
- `whistle(x, duration)` patlamadan hemen önce kesilir; `explosion` çağrısını `duration` sonunda oyun yapar. `flyby` yakından geçen mermidir, `impact` onu kendiliğinden çalmaz.
- `breath` ve `setHurt` durumdur, değişince çağırmak yeter; kalp atışı ikisinden doğar. `update` her karede çağrılır.
- `music` yumuşak geçer; `'tension'` çok kısıktır, sessiz anlarda `null` verilir. `stopAll` müziği de susturur, bu yüzden `music('death')` ondan sonra çağrılır. Yağmur ve rüzgâr `stopAll` sonrasında sürer.
- `sounds/` dosyalarını `node tools/sounds.mjs` ElevenLabs ile üretir (var olanı atlar, yeniden üretmek için dosyayı sil); seviye ve kırpma yüklenirken yapılır.

## src/game.js, src/input.js, src/hud.js, src/main.js, index.html
Oynanış, düşman yapay zekâsı, dron, top atışı, tempo, asker kimlikleri, ölüm ekranı. `window.__game` test için durumu gösterir.
Adım süresi en çok 1/30 sn ile sınırlanır; sekme gizlenince oyun durur.

## dev/
Her görsel modülün tek başına açılan deneme sayfası: `dev/<modül>.html`. Oyun bunlara bağlı değildir.

## Birleştirme notları: render ve world
- three.js'in sis shader'ı bütün malzemeler için değiştirildi (`src/shaders.js`); `scene.fog.near/far` zaman ve yangın titremesi taşır, dokunma. Additive malzemede `fog: false` olmalı.
- `flash` şiddeti kandela: namlu ~50, dron bombası ~250, top mermisi ~600. Havuzda 4 ışık var.
- Shader'lar ilk `render()`'da derlenir; bütün havuzlar ondan önce sahnede olmalı.
- Ölçülen bütçe: ortam tek başına en çok 59 draw call, 136 bin üçgen. Telefonda ve pixelRatio 1.5'te henüz ölçülmedi.
- Bilinen eksik: fişek altında çamur yer yer fazla parlak. Yağmur z -2.2..1.6 arasına yağmaz.

## Birleştirme notları: covers ve fx
- Tahtada 2, betonda 3 hücrelik boşluğu dikme/demir taşır; daha geniş boşlukta üst kısım düşer. Torbada desteksiz hücre silinmez, aşağı çöker: siper alçalır, arkasındaki üstten açıkta kalır.
- `onChunk`, torba isabetinden sonra ~2.6 sn boyunca akan kum için `count=1` ile de çağrılır; ses için `count > 1` süz. `pos` ortak vektördür, saklayacaksan kopyala.
- İşe yaramaz hâle gelme (%40 bütünlük, 1.2 × 1.1 m): tahta ~12, torba ~30, beton ~60 isabet. Genişlikle artar.
- Kan ve krater izleri `groundY(x)`'e oturur; z≠0'da kayabilir. Parçacıklar siperlere çarpmaz.
- 8 siper + yoğun ateş, gölge dâhil 21 draw call, ~118 bin üçgen (ortamla birlikte bütçeyi aşabilir, birleşince ölç).

## Birleştirme notları: soldier
- `createSoldier` isteğe bağlı `groundY` alır; oyun `world.groundY` vermeli, yoksa zemin düz sayılır.
- `impulse` m/s hızdır (ölümde en çok 7, kopmada 9). `sever('head')` öldürür. Bacak kopunca `prone` dışındaki her durum `crawl` olur. Koşu adımı `group.position` ilerledikçe işler.
- Hazır cesetler: `die()` sonrası yaklaşık 4 sn'lik `update` ile yükleme sırasında oturtulmalı.
- Asker başına 1 çizim (gölgeyle 2), 5-6,5 bin üçgen; 6 asker + 10 ceset 190 bin üçgen. Ortam ve siperle toplam bütçeyi aşar: uzaktaki cesetleri gizle, gölgeleri kıs.
- Bilinen eksik: ceset siperle çarpışmaz; çok asker aynı karede ölürse telefonda takılabilir.
