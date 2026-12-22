# Mimari ve modül sözleşmeleri

ES modülleri, importmap ile `three` → `./node_modules/three/build/three.module.js`, `three/addons/` → `./node_modules/three/examples/jsm/`.
Tek bağımlılık three. TypeScript, bundler ve olay kütüphanesi yok.

## Koordinatlar
Birim metre, saniye. Kamera +z'de durur, -z'ye bakar. **Derinlik = -z: düşman orada.** +x sağ, +y yukarı.
Oyuncu şeridi z=0; oyuncu siperleri z=-0.9'da, x-y düzleminde duran levhalardır. Düşman z -12..-45 arasında. Ayakta asker 1.8 m, çömelen baş ~1.1 m.
Mermi 3B doğru parçasıdır (from, to: Vector3).

## Kurallar
- Her modül yalnızca kendi dosyalarını yazar ve başka modülü import etmez; bağımlılık parametreyle gelir. Birleştiren yer `src/game.js`.
- `update` içinde nesne yaratma: geçici Vector3'ler modül düzeyinde, parçacıklar havuzda.
- Konumlar THREE.Vector3; `out` parametresi doldurulur ve döndürülür.
- Malzeme adları: `'wood' | 'sandbag' | 'concrete' | 'mud' | 'metal' | 'flesh'`.
- Uzuv adları: `'head' | 'torso' | 'armL' | 'armR' | 'legL' | 'legR'`.
- Rastgelelik oynanışı etkilemiyorsa Math.random yeterli.

## src/render.js — `createRender(canvas)`
`{ renderer, scene, camera, setView({ x, mode, yaw, pitch }), update(dt, t), render(), resize(), aimRay(from, dir), setMood({ time, weather }), flash(pos, color, intensity, duration), flare(x), horizon(x, power), shake(amount), kick(amount), setHurt(0..1), setSuppress(0..1), setFade(0..1) }`
- `setView({ mode: 'scope', optic, zoom })`: `optic` `'iron' | 'reddot' | 'holo' | 'x2' | 'x3' | 'aug' | 'sniper'`. Her birinin kendi gövde çerçevesi ve nişan işareti vardır; 1x olanlarda çevre açık ve net kalır (tam ekran maske yok), büyütenlerde tüpün dışı bulanık/karanlık. Zoom: 1, 1, 1, 2, 3, 1.5, 4.
- `setView({ mode: 'fpv', pos, yaw, pitch, roll, signal })`: kamera `pos`'ta serbest (yaw burada sınırsız), geniş açı, son geçişte analog yayın bozulması; `signal` 1 temiz → 0 karıncalanma. Yalnız bu modda kamera oyuncudan ayrılır; ışık, gölge ve yağmur kamerayı izler.
- `mode: 'scope'`: dürbün; kamera göz hizasına geçer, `zoom` (sniper 4), yuvarlak dürbün maskesi son geçişte. `zoom` isteğe bağlı olarak `'aim'`de de geçerli (AUG 1.5).
- `mode`: `'cover'` askerin arkasında, siper ve üstünden karşı cephe görünür (~z +4, y ~2) · `'aim'` sağ omuz (~z +1.6, x +0.55, y ~1.7, daha dar fov) · `'run'` cover'dan biraz geniş · `'dead'` yavaşça yere iner. Geçiş ~0.2 sn, yumuşak. Yön hiç yana dönmez.
- `yaw` (+ sağ, ±0.9), `pitch` (+ yukarı, -0.35..0.6) her modda bakışı döndürür. `aimRay` ekran ortasından geçen ışını verir (sarsıntısız).
- `time`: `'morning' | 'noon' | 'evening' | 'night'`, `weather`: `'dry' | 'rain' | 'storm' | 'fog'`. Shader yeniden derlenmeden değişir. Düşman silüeti 40 m'de her durumda seçilebilmeli (siste 25 m).

## src/props.js — `createProps(scene, { groundY })`
`{ list, add({ type, x, z, rot }) → prop, hitTest(from, to) → { prop, point, t } | null, explode(prop), drop({ weapon, x, z }) → pickup, take(pickup), pickups, update(dt), clear() }`
- `type`: `'barrel' | 'crate' | 'vehicle'`. `explode` yanmış, parçalanmış hâle çevirir (`prop.dead = true`); patlama hasarını ve efekti oyun yapar. Pickup yerde/sandık üstünde okunur durur (hafif parıltı, neon değil). `weapon`: `'m416' | 'aug' | 'sniper' | 'mg' | 'shotgun' | 'launcher' | 'ammo'` (`launcher` = RPG) ya da `'fpv'` ya da nişangâh `'reddot' | 'holo' | 'x2' | 'x3'`; `drop` isteğe bağlı `optic` alır (silahın üstünde takılı).

## Haritalar: src/world.js (siper hattı) `createWorld(scene)`, src/forest.js (orman) `createForest(scene)`, src/convoy.js (konvoy) `createConvoy(scene)`
`{ id, name, length, start, groundY(x, z = 0), coverSpots: [{x, w, h, material}], enemySpots: [{x, z, w, h, material}], props: [{type, x, z, rot}], corpseSpots: [{x, z, rot}], update(dt, t, focusX), setVisible(bool) }`
- Oyun `start` x'inde başlar, iki yana `coverSpots` (7-9 m arayla, toplam ~17). Siperleri ve prop'ları harita çizmez, yalnızca yerlerini verir. Siper w 1.6-2.4, h 1.15-1.25.
- Göz (x, 1.5, 0) ile her `enemySpot`'un üstü arasında kalıcı engel olmamalı. Şeritte z -0.9..-3 arasında 1 m'yi geçen sabit engel ve z 0..+5 arasında kamerayı kapatan hiçbir şey olmaz.
- `enemySpots`: x başına yoğunluk 10 m'de ~5, z -12, -20, -30, -42 civarı sıralar hâlinde ki düşman siperden sipere yaklaşabilsin. `material: null` = krater (yatar).

## src/covers.js — `createCovers(scene, { onChunk, onTopple })`
`{ list, add({x, y, z, w, h, material, coarse}) → cover, raycast(from, to) → {cover, point, t} | null, damage(point, radius, power), integrity(cover) → 0..1, remove(cover), update(dt), clear() }`
- Siper z'sinde x-y düzleminde levhadır; mermi levhayı geçtiği noktada dolu hücreye çarpar ya da delikten geçer. Uzaktaki düşman siperi `coarse: true` (büyük hücre).
- Malzemeler: `'wood' | 'sandbag' | 'concrete' | 'log' | 'trunk' | 'metal'`. `log`: üst üste devrik kütük. `trunk`: ayakta ağaç gövdesi (w ~0.5, h 5-8); vuruldukça incelir, zayıflayınca o noktadan kırılıp devrilir ve `onTopple(cover, x, z, dirX, dirZ, length)` çağrılır.

## src/fx.js — `createFx(scene, { groundY })`
Önceki imzalar geçerli, hepsi 3B: `muzzle, casing, tracer, impact, chunk, blood, drip, explosion, smoke, update, clear` + `burn(pos, size, duration)` (alev ve duman) + `rocket(from, to)`; `groundY(x, z)`.

## src/soldier.js — `createSoldier({ side: 'player' | 'ally' | 'enemy', seed, groundY })`
Önceki imzalar + `setFacing(angle, instant)`: 0 = +x, π/2 = -z (karşıya), -π/2 = +z (bize). `aimAt(pos)` 3B: gövde yönü ve namlu hedefe döner. `hitTest` 3B çalışır. `groundY(x, z)`.
- Ek durumlar: `'crouchAim'` (çömelik, silah omuzda, delikten atış), `'blind'` (çömelik, silah siperin üstünden uzatılmış, baş aşağıda). Ek hareketler: `clearJam(duration)`, `tourniquet(duration)`, `throwGrenade(duration)`, `setWeapon(name)`: `'m416' | 'aug' | 'sniper' | 'mg' | 'shotgun' | 'launcher'`, `setBack(name | null, optic)` (sırtta asılı silah), `setOptic(optic | null)` (eldeki silaha takılı nişangâh), `swapWeapons(duration)` (eldeki sırta, sırttaki ele), `boltCycle(duration)` (sniper), `droneOut(duration)` (çantadan dronu çıkarır, bırakır, gözlüğü indirir), `piloting(bool)` (gözlük takılı, elde kumanda, çömelik), `droneIn(duration)` (gözlüğü kaldırır, silahı alır), `flinch(dir)`.

## src/audio.js — `createAudio()`
`{ ready, unlock(), update(dt), shot(who: 'player' | 'enemy', x), impact(material, x), flyby(x), casing(), reload(), empty(), explosion(x, size), whistle(x, duration), drone() → {set(x, dist, throttle), stop()}, step(), collapse(x), bodyfall(x), flare(x), scream(x), breath(level 0..1), radio(text?), music('tension' | 'death' | null), setHurt(0..1), ring(amount), stopAll() }`
- `sounds/*.mp3` örneklerini çalar; açılmayan dosyanın yerine kısa sentez geçer (çığlık, telsiz, nefes ve müzik o zaman susar). Kulak çınlaması hep sentezdir.
- `ready`: bütün sesler çözülünce biten Promise, hata vermez. Oyun ilk dokunuşu bundan sonra kabul etmeli. `ready` ve `unlock` tamamlanmadan her çağrı sessizce geçer; o sırada alınan `drone()` da sessiz kalır.
- Eklenenler: `shot(who, x, z, weapon)`, `impact(material, x, z)`, `explosion(x, size, z)`; `flyby, collapse, bodyfall, flare, scream` isteğe bağlı ikinci `z` alır (oyuncuya göre derinlik, işareti önemsiz). `weapon` olarak `'aug' | 'sniper'` de geçer. Yeni: `bolt()` (sniper sürgüsü, ~1 sn), `attach()` (nişangâh takma), `goggles()` (gözlük takma), `feed(signal | null)` (yayın cızırtısı, null kapatır; açıkken dünya boğuk duyulur),  `swap()`, `jam()`, `clearJam()` (~1,1 sn), `tourniquet()` (~2,2 sn), `headshot(x, z)`, `treeFall(x, z)`, `pickup()`, `thunder()`, `setWeather(weather)`, `setFire(dist | Infinity)`.
- `x` oyuncuya göre metredir: pan, mesafe kısılması ve gecikmesi buradan. `explosion.size` 1 = top mermisi, 0.4 = dron bombası.
- `whistle(x, duration)` patlamadan hemen önce kesilir; `explosion` çağrısını `duration` sonunda oyun yapar. `flyby` yakından geçen mermidir, `impact` onu kendiliğinden çalmaz.
- `breath` ve `setHurt` durumdur, değişince çağırmak yeter; kalp atışı ikisinden doğar. `update` her karede çağrılır.
- `music` yumuşak geçer; `'tension'` çok kısıktır, sessiz anlarda `null` verilir. `stopAll` müziği de susturur, bu yüzden `music('death')` ondan sonra çağrılır. Yağmur ve rüzgâr `stopAll` sonrasında sürer.
- `sounds/` dosyalarını `node tools/sounds.mjs` ElevenLabs ile üretir (var olanı atlar, yeniden üretmek için dosyayı sil); seviye ve kırpma yüklenirken yapılır.

## src/game.js, src/rules.js, src/infantry.js, src/allies.js, src/gunner.js, src/threats.js, src/input.js, src/hud.js, src/main.js, index.html
Oynanış. `window.__game` test için durumu gösterir. Adım en çok 1/30 sn; sekme gizlenince ve fare kilidi bırakılınca durur. Adres: `?map=trench|forest|convoy&time=&weather=&wave=5`.
- `rules.js` saf ve testli: dalga tablosu (`WAVES`), silah ve nişangâh tabloları (`WEAPONS`, `OPTICS`), oyuncu/düşman/dost sabitleri, iki silahlı envanter (`createLoadout`), mermi yolu (`trace`), tempo (`createDirector`), dostun siper seçimi. Denge yalnızca burada ayarlanır.
- `game.js` birleştirir: oyuncu, mermiler, patlama tablosu (`BLASTS`) ve zincir, tutukluk, ölüm, yeniden başlama. İlk elin haritası yüklenirken, ötekiler başlangıç ve ölüm ekranında adım adım kurulur.
- `infantry.js` düşman, `allies.js` dost; ortak atış `gunner.js`. İkisi de `foes` listesini paylaşır (`foes[0]` oyuncudur). Vurulma her iki yanda yalnızca ışından çıkar.
- `threats.js` dron, top, el bombası. `input.js`: `createControls` saf durum (testli), `bindInput` DOM bağı. `hud.js` ekrandaki yazılar.

## dev/
`bot.js` oyunu çizmeden, hızlandırılmış oynayan denge botu: `(await import('/dev/bot.js')).playRounds(__game, 10)`. Modülün tek başına deneme sayfası. Oyun bunlara bağlı değildir.

## Birleştirme notları: render ve world
- three.js'in sis shader'ı bütün malzemeler için değiştirildi (`src/shaders.js`); `scene.fog` zaman ve yangın titremesi taşır, dokunma. Additive malzemede `fog: false` olmalı.
- `setView` isteğe bağlı `y` alır: `world.groundY(x)` ver. `kick(1)` tek M416 atışıdır ve yalnız görüntüdür; nişan sıçramasını (yaw/pitch) oyun yapar. `setMood` ortam haritasını yeniler: ekran kararmışken çağır.
- `render.scoped`: açık nişangâhın adı ya da `null`; doluyken oyuncu askeri gizlenir (`soldier.group.visible = !render.scoped`). Büyüten nişangâhta 1,5 m'den yakını çizilmez: oyuncunun kendi siperi görünmez, mermi ona takılıyorsa oyun belli etmeli. `optic` verilmezse `sniper` çizilir.
- FPV: `roll` + sağa yatış. `signal` 0,6'da okunur, ~0,35 altını kopma say. Dronu y ≤ 15, x 0..160 ile sınırla (daha yüksekten harita ucu görünür). Uçarken `map.update` dronun x'ini almalı, oyuncuya göre gizlenen siper ve askerler drona göre açılmalı. Çıkışta modu değiştirmek yeter.
- Şimşeğin ses kancası yok; gök gürültüsünü `audio.setWeather('storm')` kendisi çalar. `props.js` aynı anda en çok 128 nesne tutar.
- `flash` şiddeti kandela: namlu ~50, dron bombası ~250, top mermisi ~600. Havuzda 4 ışık var. Shader'lar ilk `render()`'da derlenir; bütün havuzlar ondan önce sahnede olmalı.
- Siper hattı tek başına en kötü 97 draw call, 175 bin üçgen: uzaktaki ceset, siper ve prop gizlenmeli.
- `material: null` (krater) yerinde `h` çukur dibinden ölçülür. `groundY(x, z)` 74 krateri gezer; asker başına karede birkaç çağrıyı geçme.

## Birleştirme notları: covers ve fx
- `damage` patlamada gerçek z ister. `onChunk` akan kum için `count=1` ile de gelir; ses için `count > 1` süz, `pos`'u saklayacaksan kopyala.
- `onTopple` gövde yere değince çağrılır; gövde son merminin gidiş yönüne devrilir. Devrilen gövde siper olmaz.
- %40 bütünlüğe iniş (1.8 × 1.2 m): tahta 24, torba 57, beton 89, kütük 47, sac 77 isabet; ağaç aynı yükseklikte ~14.
- `rocket()` varış süresini (sn) döndürür; patlamayı ve `burn` ışığını oyun yapar.
- Her siper ayrı draw call: uzak ve kadraj dışı siperi `mesh.visible` ile gizle.

## Birleştirme notları: soldier
- `aimAt` gövdeyi yalnızca `aim`, `crouchAim`, `blind`, `prone` durumlarında döndürür; `crouch`, `run`, `crawl` için `setFacing` gerekir (varsayılan: oyuncu -z'ye, düşman +z'ye).
- `throwGrenade`: bomba sürenin %60'ında elden çıkar, uçan bombayı oyun yaratır. `cancel()` turnikeyi keser. Doldururken ya da silahsızken hareketler `false` döner.
- Roketatarda `kick()` roketi gizler, `reload()` yenisini takar; pompalıda her `reload` tek fişek gösterir. Düşmanın tüfeği `'ak'`.
- `setWeapon` nişangâhı sıfırlar, ardından `setOptic` çağır; uymayan nişangâhta `setOptic` `false` döner. `swapWeapons` silahları nişangâhlarıyla sürenin yarısında değiştirir, sırt boşsa `false` döner. `setBack`/`setWeapon` atılmış roketi dolu gösterir. Okunabilir: `weapon`, `back`, `optic`.
- FPV: `droneOut` yalnız çömelik durumda başlar (yoksa `false`), bitince kumanda duruşunda bekler. Kalkışta `piloting(true)` yerdeki dronu kaldırır, ardından `setDrone(n - 1)`. Dönüşte yalnız `droneIn`; `piloting(false)` animasyonsuz keser. `flinch`, `cancel`, durum değişimi ve kol kopması kesip silahı ele döndürür; oyun kendi sayacını ayrıca durdurmalı. `createDroneMesh({ scale })` → Group, her karede `spin(dt, throttle)`.
- `props.js` modeller için `rifle.js`'i import eder (modül kuralının tek istisnası). İlk oyuncu kurulumu ~0,45 sn: yüklemede yap.
- `impulse` m/s hızdır (ölümde en çok 7, kopmada 9). `sever('head')` öldürür; bacak kopunca `prone` dışındaki durumlar `crawl` olur. Hazır ceset: `die()` sonrası ~4 sn `update`.
- Asker başına 1 çizim (gölgeyle 2); oyuncu 6,5 bin, düşman 2,8 bin üçgen. Ceset siperle çarpışmaz.

## Birleştirme notları: haritalar
- `update` her karede `focusX` almalı; uzaktaki küçük ayrıntı onunla gizlenir. Orman zemini `shaders.js`'teki çamurun `puddle` ve `wetness` değişkenlerine bağlıdır, adlarını değiştirme.
- Orman tek başına en çok 33 çizim, 106 bin üçgen. Her haritanın `dev/` sayfasında görüş hattını denetleyen `check()` vardır; yer değiştirince çalıştır.
- Konvoy: beş patlama zinciri oyundaki tutuşma yarıçaplarına göre dizildi (araç 4,9 / sandık 4,2 / varil 3,6 m). Yarıçapı küçültürsen zincir kopar; `chains` alanıyla denetle.
