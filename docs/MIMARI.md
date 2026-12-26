# Mimari ve modül sözleşmeleri | Three.js web prototipi

Bu sözleşmeler web sürümüne aittir. Godot için [tasarım kararlarına](GODOT.md) ve [ilerleme kaydına](DURUM.md) bak.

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
- `setView({ mode: 'scope', weapon, optic, zoom })` yakın plan silah modelini seçer. `src/optic.js` silahı `buildRifle` ile, gez ve optik gövdelerini kendi geometrileriyle kurar. İşaret camın üzerinde nişan ışınına hizalanır. Büyütme 1× üzerindeyse ikinci kamera yalnızca mercek görüntüsünü üretir, dış görüş geniş kalır.
- `setView({ mode: 'fpv', pos, yaw, pitch, roll, signal })`: kamera `pos`'ta serbest (yaw burada sınırsız), geniş açı, son geçişte analog yayın bozulması; `signal` 1 temiz → 0 karıncalanma. Yalnız bu modda kamera oyuncudan ayrılır; ışık, gölge ve yağmur kamerayı izler.
- `track(dt, time, range)` fare hareketini ve kamera geçişini ateşten önce işler. `onAim` görsel kamera gecikmesini ve lensi hesaba katarak HUD konumunu günceller.
- `mode`: `'cover'` askerin arkasında, siper ve üstünden karşı cephe görünür (~z +4, y ~2) · `'aim'` sağ omuz (~z +1.95, x +0.57, y ~1.7, daha dar fov) · `'run'` cover'dan biraz geniş · `'dead'` yavaşça yere iner. Geçiş ~0.2 sn, yumuşak. Yön hiç yana dönmez.
- `yaw` (+ sağ, ±0.9), `pitch` (+ yukarı, -0.35..0.6) her modda bakışı döndürür. `aimRay` ekran ortasından geçen ışını verir (sarsıntısız).
- Vakit seçenekleri `morning, noon, evening, night`. Hava seçenekleri `dry, rain, storm, fog, gale, winter`. Sağanak `storm`, fırtına `gale` olarak geçer. Düşman silüeti siste 25 m, diğer durumlarda 40 m uzaktan seçilebilmeli.

## Uçaktan atlayış: src/drop.js, src/jet.js
- `createJet()` → `{ group, ready, flame, lid(k) }`. `models/f35.glb` bir kez iner, burun -z. Dosyayı `tools/f35.py`, f35-astra'daki ZM144 modelinden üretir. `ready` model açılmazsa `false` verir, oyun o zaman yerde başlar.
- `createDrop({ scene, groundY, fits, fx, onJump, onHit, onOpen, onCrash })`: aşamalar `jet → climb → fall → chute → done`. `glide`, `findLanding` ve `footprint` saftır (`drop.test.js`). `fits(x, z)` inilebilir yeri söyler.
- `roam.js` içinde `dropping` doğruyken tempo çalışmaz, oyuncu vurulmaz, askerin zemini kendi ayağıdır. 45 m altında iniş yerinin çevresine iki taraf çağrılır. `?drop=0` yerde başlatır.
- `chart.wide(on, x, z)` renkli geniş harita; `view.reach` daire, `view.landing` çarpı. `render.setThin(0..1)` havada sisi inceltir. `audio.jet()` → `{ set(pan, dist, güç), stop() }`. Alçaktan geçen uçak `audio.overflight(uzaklık)` → `{ set(x), stop() }`: `jet_pass` kaydı, kükreme `LEAD` sn sonra vurur. `ALOFT` tanımlı malzeme yüklenmemiş zemini örten pustan etkilenmez.

## Cephe olayları

- `src/front.js` vakit, hava ve yan mevzi olaylarını oyun süresiyle yönetir. Normal oyunda son 1,4 saniyede ateş eden komşu seçilir. Merminin konumu sabit kalır. Patlama sonrasında aynı askerin öldüğü doğrulanınca Merkez çağrıları başlar.
- `src/atmosphere.js` keşif uçuşunu, geçen F-35'i, uzak çatışmayı, karı, rüzgârı ve mevzi ayrıntılarını yönetir. `space` verilirse F-35 yolundaki en yüksek yapının üstünden geçer; `update(..., heat)` geçiş sıklığıdır (savaş 1, sakin 0,35, atlayış 0). Keşif dronu görseldir. Bomba taşıyan hedef dronu `src/threats.js` yönetir.
- `src/craters.js` üç haritanın zemin parçalarına ve yükseklik sorgusuna aynı çukur profilini uygular. Yeni elde özgün konum ve normaller geri yüklenir. Oyuncunun yürüdüğü tahta yol korunur.

## src/props.js — `createProps(scene, { groundY })`
`{ list, add({ type, x, z, rot }) → prop, hitTest(from, to) → { prop, point, t } | null, explode(prop), drop({ weapon, x, z }) → pickup, take(pickup), pickups, update(dt), clear() }`
- `type`: `'barrel' | 'crate' | 'vehicle'`. `explode` yanmış, parçalanmış hâle çevirir (`prop.dead = true`); patlama hasarını ve efekti oyun yapar. Pickup yerde/sandık üstünde okunur durur (hafif parıltı, neon değil). `weapon`: `'m416' | 'aug' | 'sniper' | 'mg' | 'shotgun' | 'launcher' | 'ammo'` (`launcher` = RPG) ya da `'fpv'` ya da nişangâh `'reddot' | 'holo' | 'x2' | 'x3'`; `drop` isteğe bağlı `optic` alır (silahın üstünde takılı).

## Haritalar: src/world.js (siper hattı) `createWorld(scene)`, src/forest.js (orman) `createForest(scene)`, src/convoy.js (konvoy) `createConvoy(scene)`
`{ id, name, length, start, groundY(x, z = 0), coverSpots: [{x, w, h, material}], enemySpots: [{x, z, w, h, material}], props: [{type, x, z, rot}], corpseSpots: [{x, z, rot}], update(dt, t, focusX), setVisible(bool) }`
- Oyun `start` x'inde başlar, iki yana `coverSpots` (7-9 m arayla, toplam ~17). Siperleri ve prop'ları harita çizmez, yalnızca yerlerini verir. Siper w 1.6-2.4, h 1.15-1.25.
- Göz (x, 1.5, 0) ile her `enemySpot`'un üstü arasında kalıcı engel olmamalı. Şeritte z -0.9..-3 arasında 1 m'yi geçen sabit engel ve z 0..+5 arasında kamerayı kapatan hiçbir şey olmaz.
- `enemySpots`: x başına yoğunluk 10 m'de ~5, z -12, -20, -30, -42 civarı sıralar hâlinde ki düşman siperden sipere yaklaşabilsin. `material: null` = krater (yatar).

## Sonsuz dünya: src/geography.js, src/cityplan.js, src/landscape.js, src/scenery.js
- `geography(seed)` saf dünya planıdır. `plan(i,j)` 64 m'lik parçanın `sites, roads, rails, river, crossing, trench, surface(x,z)` verisini döndürür. Komşu parçalar sınırda aynı yüksekliği ve yolu vermelidir.
- `cityPlan(c, {...})` bir şehrin bütün planıdır; `chunk(i,j)` parçanın payını verir. Alanlar ve kurallar [SEHIR.md](SEHIR.md) içinde.
- Şehrin karakteri `region().character`, ayarları `cityplan.js` `characters` tablosundadır; yeni ayar oraya alan olarak eklenir. `air` satırı `zones` ile aynı düzendedir ve `climate()` içinde komşuyla karışır (`ash, paper, mill, town` dahil). `town` 0..1 kent payıdır: pus ve sokak yankısı ona bağlı.
- `cityOf(c).props` meydan eşyasıdır, `wreckage.js` ilk sırada yerleştirir. `edge` binalar çevre sokağının dışındadır, `garden` olanın çitini `scenery.js` çizer. `surface().dirt` toprak yol payıdır. `t.verge` kentin o yanındaki kır türüdür.
- Bina `sites` içinde `{x, z, w, d, rot, y}`; `rot` Three.js y dönüşüdür, ön yüz yerel +z. Yerel noktayı `place(s,u,v)`, uzaklığı `boxDistance(s,x,z)` verir.
- Komşuya taşan duvar `around` üzerinden iki parçaya da eklenir; `t.solids` parçanın bütün katılarını içermelidir.

### src/streets.js, src/river.js
- `buildStreets(t, kit)` bordürü `stations[n].next`, direkleri `t.poles` verisinden kurar; tel `prev` ile komşu parçadaki direğe de gider. Ayakta kalan lambaları `[{x, z, top, street}]` döndürür. `buildRiver(t, palette, kit)` yalnız kent parçasında çağrılır. İkisi de parçanın `main` ve `fine` ağlarına ekler, yeni çizim çağrısı açmaz.
- `plan.paving(x,z)` → `[sokağa dik uzaklık, sokak boyu, kaplama 0..1, kavşağa uzaklık]`. `terrain()` bunu `street` özniteliğine yazar, `groundMaterial(time, fires, true)` okur. Kır parçasında öznitelik yoktur, kaplama 0 sayılır.
- `plan.platform(x,z)` toprağın üstündeki basılan yapıdır (tabliye, rıhtım, basamak), yoksa `undefined`. `groundY` önce buna bakar. Kent köprüsünün kotu `deckY(crossing, u)`; çizim aynı işlevi kullanır.
- `plan.crossing` geçitsiz nehir parçasında `null`; `type`: `great | broken | foot | bridge | ford`. `plan.half(z)` nehrin yarı enidir. Köprülerin orta çizgisi (0,35 m yarıçapla) boş kalmalı.

### src/wreckage.js
- `wreckPlan(city, seed)` şehrin bütün enkazını bir kez ve saf veriyle yerleştirir: `{ items, scars, burns, scenes, streets, chunk(i,j) }`. Yalnız `cityPlan`ın `sites, chunk, start, rx, x0…z1, surface` alanlarını okur. `landscape.js` parçanın payını `t.wreckage`e koyar, `terrain` çukurları (`scars`) oradan alır.
- `PIECES` her parçanın kapladığı yeri ve katılarını tutar. `put` binayı, kapı önünü, başlangıcı ve başka enkazı reddeder; sokak ekseninin iki yanında toplam 2,6 m geçit bırakır.
- Sınırı aşan katı değdiği her parçada aynı nesnedir. Çizim, merkezin düştüğü parçadadır. Eriyen torba parçada en çok ikidir, gerisi sabit katıdır.
- `wreckKit()` ortak modelleri `createPalette()` içinde kurar; ayrı malzeme yoktur. `near` modeller yalnız yakındaki `detail` ağına girer.

### src/city.js — `cityKit()`, `addBlock(t, s, palette, { stains, drapes, distant })`, `addWalls(t, s, palette)`
- `cityKit()[style][n]` kalıptır: `{ main, detail, far, cloth, solids, soots, roofs }`, yerel koordinatta, ön yüz +z. Stil: 0 panel blok, 1 bitişik apartman, 2 dükkânlı apartman, 3 köşe/L (20×15 m), 4 küçük ev, 5 avlu yapısı, 6 atölye, 7 gar ve hükümet konağı (20×15 m); ölçüleri `cityplan.js` ile aynı kalmalı.
- `looks(s, palette, surface)` kalıbı `s.n` sırasından seçer ve aynalar; `s.hurt` varsa yalnız `ruined` değeri ona eşit kalıplar arasından, `s.model` varsa doğrudan onu alır; köşe binası kanadını yola yakın yanına çevirir. Sonuç parçadan bağımsızdır.
- `far` modeller parçada tek ağda birleşir (`t.far`). Parça 44 m'den uzaksa `t.buildings` yerine o çizilir.
- `t.roofs` yalnız döşemesi duran alanı içerir; yıkık uç iç mekân sayılmaz. Yeni kalıpta x = 0 geçişi iki kapı arasında boş kalmalı (`city.test.js`).

## src/covers.js — `createCovers(scene, { onChunk, onTopple })`
`{ list, add({x, y, z, w, h, material, coarse}) → cover, raycast(from, to) → {cover, point, t} | null, damage(point, radius, power), integrity(cover) → 0..1, remove(cover), update(dt), clear() }`
- Siper z'sinde x-y düzleminde levhadır; mermi levhayı geçtiği noktada dolu hücreye çarpar ya da delikten geçer. Uzaktaki düşman siperi `coarse: true` (büyük hücre).
- Malzemeler: `'wood' | 'sandbag' | 'concrete' | 'log' | 'trunk' | 'metal'`. `log`: üst üste devrik kütük. `trunk`: ayakta ağaç gövdesi (w ~0.5, h 5-8); vuruldukça incelir, zayıflayınca o noktadan kırılıp devrilir ve `onTopple(cover, x, z, dirX, dirZ, length)` çağrılır.

## src/fx.js — `createFx(scene, { groundY })`
Önceki imzalar geçerli, hepsi 3B: `muzzle, casing, tracer, impact, chunk, blood, drip, explosion, smoke, update, clear` + `burn(pos, size, duration)` (alev ve duman) + `rocket(from, to)`; `groundY(x, z)`.

## src/soldier.js — `createSoldier({ side: 'player' | 'ally' | 'enemy', seed, groundY, appearance })`

- `src/appearance.js` alanları doğrular ve `km.soldier.1` kaydını yönetir. `game.customize` seçimi mevcut askere ve sonraki ellere uygular. `src/wardrobe.js` aynı çiziciyi ayrı sahnede kullanır. Açıkken oyun döngüsü bekler, kaydedilene kadar seçimler taslaktır.
- `setAppearance` oyuncunun gövdesini mevcut iskelete bağlar. `src/head.js`, `src/kit.js` ve `src/fabric.js` hem önizlemede hem sahada aynı parçaları üretir. Silah, optik ve diğer askerlerin paylaşılan geometrileri korunur. Önizleme kendi iskeletini kapatırken serbest bırakır.
Önceki imzalar + `setFacing(angle, instant)`: 0 = +x, π/2 = -z (karşıya), -π/2 = +z (bize). `aimAt(pos)` 3B: gövde yönü ve namlu hedefe döner. `hitTest` 3B çalışır. `groundY(x, z)`.
- Ek durumlar: `'crouchAim'` (çömelik, silah omuzda, delikten atış), `'blind'` (çömelik, silah siperin üstünden uzatılmış, baş aşağıda). Ek hareketler: `clearJam(duration)`, `tourniquet(duration)`, `throwGrenade(duration)`, `setWeapon(name)`: `'m416' | 'aug' | 'sniper' | 'mg' | 'shotgun' | 'launcher'`, `setBack(name | null, optic)` (sırtta asılı silah), `setOptic(optic | null)` (eldeki silaha takılı nişangâh), `swapWeapons(duration)` (eldeki sırta, sırttaki ele), `boltCycle(duration)` (sniper), `droneOut(duration)` (çantadan dronu çıkarır, bırakır, gözlüğü indirir), `piloting(bool)` (gözlük takılı, elde kumanda, çömelik), `droneIn(duration)` (gözlüğü kaldırır, silahı alır), `flinch(dir)`.

## src/audio.js — `createAudio()`
`{ ready, unlock(), update(dt), shot(who: 'player' | 'enemy', x), impact(material, x), flyby(x), casing(), reload(), empty(), explosion(x, size), whistle(x, duration), drone() → {set(x, dist, throttle), stop()}, step(), collapse(x), bodyfall(x), flare(x), scream(x), breath(level 0..1), radio(text?), music('tension' | 'death' | null), setHurt(0..1), ring(amount), stopAll() }`
- `sounds/*.mp3` örneklerini çalar; açılmayan dosyanın yerine kısa sentez geçer (çığlık, telsiz, nefes ve müzik o zaman susar). Kulak çınlaması hep sentezdir.
- `ready`: bütün sesler çözülünce biten Promise, hata vermez. Oyun ilk dokunuşu bundan sonra kabul etmeli. `ready` ve `unlock` tamamlanmadan her çağrı sessizce geçer; o sırada alınan `drone()` da sessiz kalır.
- Eklenenler: `shot(who, x, z, weapon)`, `impact(material, x, z)`, `explosion(x, size, z)`; `flyby, collapse, bodyfall, flare, scream` isteğe bağlı ikinci `z` alır (oyuncuya göre derinlik, işareti önemsiz). `weapon` olarak `'aug' | 'sniper'` de geçer. Yeni: `bolt()` (sniper sürgüsü, ~1 sn), `attach()` (nişangâh takma), `goggles()` (gözlük takma), `feed(signal | null)` (yayın cızırtısı, null kapatır; açıkken dünya boğuk duyulur),  `swap()`, `jam()`, `clearJam()` (~1,1 sn), `tourniquet()` (~2,2 sn), `headshot(x, z)`, `treeFall(x, z)`, `pickup()`, `thunder()`, `setWeather(weather)`, `setFire(dist | Infinity)`.
- `x` oyuncuya göre metredir: pan, mesafe kısılması ve gecikmesi buradan. `explosion.size` 1 = top mermisi, 0.4 = dron bombası.
- `whistle(x, duration)` patlamadan hemen önce kesilir; `explosion` çağrısını `duration` sonunda oyun yapar. Kaydı `node tools/incoming.mjs` üretir (yırtılan hava, perdeli ıslık değil). `flyby` yakından geçen mermidir, `impact` onu kendiliğinden çalmaz.
- `breath` ve `setHurt` durumdur, değişince çağırmak yeter; kalp atışı ikisinden doğar. `update` her karede çağrılır.
- Oyun sırasında müzik başlamaz. Müzik örnekleri ses deneme sayfasında kullanılabilir. P paneli açılınca ses bağlamı da durur.
- `sounds/` dosyalarını `node tools/sounds.mjs` ElevenLabs ile üretir (var olanı atlar, yeniden üretmek için dosyayı sil); seviye ve kırpma yüklenirken yapılır.

## src/game.js, src/rules.js, src/infantry.js, src/allies.js, src/gunner.js, src/threats.js, src/input.js, src/hud.js, src/main.js, index.html
Oynanış. `window.__game` test için durumu gösterir. Adım en çok 1/30 sn; sekme gizlenince ve fare kilidi bırakılınca durur. Adres: `?map=trench|forest|convoy&time=&weather=&wave=5`.
- `rules.js` saf ve testli: dalga tablosu (`WAVES`), silah ve nişangâh tabloları (`WEAPONS`, `OPTICS`), oyuncu/düşman/dost sabitleri, iki silahlı envanter (`createLoadout`), mermi yolu (`trace`), tempo (`createDirector`), dostun siper seçimi. Denge yalnızca burada ayarlanır.
- `game.js` birleştirir: oyuncu, mermiler, patlama tablosu (`BLASTS`) ve zincir, tutukluk, ölüm, yeniden başlama. Açılışta yalnızca seçilen harita yüklenir. Varsayılan Siper Hattı.
- `src/menu.js` ana menü ve duraklatma menüsü: satırlar, ok tuşları, kontroller listesi, hedef köşesi, fare kilidi. `createMenu(game, canvas, free)` her karede `menu(mode, covered)` diye çağrılır (`'title' | 'pause' | null`; covered: üstünde P paneli açık). `game.home()` duraklatılmış oyunu bırakıp ana menüye döner. `audio.menu(on)` menü müziğini ayrı `AudioContext`'te çalar; `audio.pause` oyunun bağlamını dondurur, müziği durdurmaz. "Deploy" görüntüyü 620 ms askere kilitler (`LOCK`, `field.css` ile aynı), sonra `game.begin()`. Menüdeki tuşlar oyuna ulaşmaz. Serbest haritada kamera `roam.js` `watched()`: `mode: 'fpv'` yayını, atlayışa geçerken karıncalanma `render.js` `updateFeed`'den gelir. Hedef köşesi `soldier.joints` boyuna oturur.
- `src/panel.js` P tuşuyla açılır, simülasyonu bekletir ve fare kilidini bırakır. Deneme avantajları kullanılan elde en iyi dalga kaydı güncellenmez. Görüntü tercihleri yerel depolamada tutulur.
- `infantry.js` düşman, `allies.js` dost; ortak atış `gunner.js`. İkisi de `foes` listesini paylaşır (`foes[0]` oyuncudur). Vurulma her iki yanda yalnızca ışından çıkar.
- `threats.js` dron, top, el bombası. `input.js`: `createControls` saf durum (testli), `bindInput` DOM bağı. `hud.js` ekrandaki yazılar.

## dev/
`bot.js` oyunu çizmeden, hızlandırılmış oynayan denge botu: `(await import('/dev/bot.js')).playRounds(__game, 10)`. Modülün tek başına deneme sayfası. Oyun bunlara bağlı değildir.

## Birleştirme notları: render ve world
- three.js'in sis shader'ı bütün malzemeler için değiştirildi (`src/shaders.js`); `scene.fog` zaman ve yangın titremesi taşır, dokunma. Additive malzemede `fog: false` olmalı.
- `setView` isteğe bağlı `y` alır: `world.groundY(x)` ver. `kick(1)` tek M416 atışıdır ve yalnız görüntüdür; nişan sıçramasını (yaw/pitch) oyun yapar. `setMood` ortam haritasını yeniler: ekran kararmışken çağır.
- `render.scoped`: açık nişangâhın adı ya da `null`; doluyken oyuncu askeri gizlenir (`soldier.group.visible = !render.scoped`). Yakın görüşte oyuncu siperi ve namlu engeli uyarısı korunur.
- FPV: `roll` + sağa yatış. `signal` 0,6'da okunur, ~0,35 altını kopma say. Dronu y ≤ 15, x 0..160 ile sınırla (daha yüksekten harita ucu görünür). Uçarken `map.update` dronun x'ini almalı, oyuncuya göre gizlenen siper ve askerler drona göre açılmalı. Çıkışta modu değiştirmek yeter.
- `render.onThunder` şimşekle, `render.onDistant` ufuk parlamasıyla tetiklenir. Uzak patlamanın sesi mesafeye göre gecikir. `props.js` aynı anda en çok 128 nesne tutar.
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

# Serbest hareket sözleşmesi (Ternograd, 1. aşama)

Plan: [HARITA.md](HARITA.md). Eski üç harita ve `src/game.js` aynen çalışır ve atmosfer referansıdır. Serbest oyun `src/roam.js` içinde ayrı birleşir. Ortak modüllere eklenen her alan isteğe bağlıdır ve verilmezse eski davranış değişmez.

**Eksenler.** Metre, saniye, +y yukarı. `yaw` sürekli artar, sarılmaz: bakış yönü `(sin yaw, 0, -cos yaw)`, + sağa. Asker açısı `setFacing(π/2 - yaw)`. `rot` three.js `rotation.y`'dir: yerel (lx, lz) → dünya `x + lx·cos + lz·sin`, `z - lx·sin + lz·cos`.

**Katı (solid).** `{ x, z, hw, hd, rot, y0, y1, material, cover?, thin? }`: planda dönük kutu, `hw`/`hd` yarı boy, `y0`/`y1` dünya yüksekliği. `cover` varsa yıkılabilir siperdir: mermiyi `covers.raycast` keser, katı yalnız yürümeyi ve yaslanmayı ilgilendirir. `thin`: ağaç gibi ince gövde. Üstünden geçilecek kadar alçak (0.4 m altı) şey katı değildir.

**Su** `material: 'water'` katısıdır: yürümeyi keser, siper olmaz, mermiyi ve görüşü kesmez. Suya isabeti `groundY` belirler.

**Zemin tek katlıdır.** `groundY(x, z)` köprü üstünde tabliye yüksekliğini verir. Bu aşamada merdiven, üst kat ve köprü altı yok.

## src/bridge.js — `createBridge(scene)`
`{ id: 'bridge', name: 'Ternograd köprüsü', bounds: { x0, x1, z0, z1 }, start: { x, z, yaw }, groundY(x, z), solids: [katı], covers: [{ x, z, rot, w, h, material }], props: [{ type, x, z, rot }], corpseSpots: [{ x, z, rot }], loot: [{ x, z }], posts: { ally: [{ x, z }], enemy: [{ x, z }] }, indoor(x, z) → bool, crater(x, z, r), clearCraters(), update(dt, t, x, z), setVisible(bool) }`
Siperleri ve prop'ları çizmez, yerini verir. `posts` doğuş yerleridir, haritaya yayılır.

## src/body.js (saf, three.js'siz) — `createSpace({ solids, bounds })`
- `add(solid)`, `remove(solid)`, `near(x, z, r, out) → out`
- `push(pos, radius, y)`: daireyi katılardan ve sınırdan dışarı iter, duvar boyunca kaydırır. `pos.x`, `pos.z` değişir. Hızlı adımda tünellemez: `move(pos, dx, dz, radius, y)`.
- `raycast(from, to, { covers = false } = {}) → { solid, t, nx, nz } | null`; `covers: true` yıkılabilir siperleri de sayar.
- `findCover(pos, yaw, reach = 3) → tut | null`, `slide(tut, metre) → tut`. `tut = { solid, x, z, nx, nz, tx, tz, along, min, max, tall, edge }`: `x,z` askerin duracağı yer, `n` siperden askere, `t` askerin siperi yüzüne aldığında sağı, `tall` = 1.5 m ve üstü, `edge` = -1 sol uçta, 1 sağ uçta, 0 arada.

- `open(x, z, radius, y) → bool`. `raycast` tek ortak nesne döndürür (`nx, ny, nz` ile), sonraki çağrı üzerine yazar: saklayacaksan kopyala. `findCover`'a verilen `pos.y` zorunludur, `tut.y` da döner. İç köşede `edge` 0 kalır. `slide` komşu parçaya geçince `solid` ve `tall` değişir.

## src/nav.js (saf) — `createNav({ space, bounds, step = 1, radius = 0.35, groundY })`
`groundY` verilmezse zemin 0 sayılır. `path`'in ilk noktası başlangıçtır. Katı taşınırsa `remove`, `add`, `nav.refresh`.

`{ free(x, z), path(from, to, out) → out | null ([{ x, z }], köşeleri düzleştirilmiş), refresh(x, z, r) }`

## src/squad.js — `createSquad({ scene, space, nav, covers, fx, sound, render, createSoldier, groundY, spots, onShot, toss })`
İki tarafın yapay zekâsı. `spots`: `map.covers` ile aynı sırada, `cover` alanı dolu.
`{ list, spawn(side, x, z) → e | null, update(dt, me), hit(e, part, impulse, damage) → 'hit' | 'kill', suppress(e, amount), blast(pos, size), kill(e, impulse), count(side), clear() }`
- `me = { x, y, z, yaw, state, dead, hitTest }`. `e = { side, x, y, z, s, dead, target }`, `target = { e, hitTest }`.
- `onShot(e, from, to) → bool` ışını yürütür ve vurduğunu söyler. `toss(from, x, z)` el bombası.
- `hear(x, z, side = 'ally')`: silah sesi, karşı taraf o yöne yönelir. `dead`: cesetler. `setSight(metre)`. Asker doğurmak ~7 ms, karede bir tane.
- `rescue(left)`: dostlar yerdeki oyuncuya koşar ve sarar, `left` saniyede yetişemezlerse biri yanında belirir. `aiding` bitince false, `binding` sarılırken true.
- `me.lit` (fener) görüşü 15 m uzatır, `me.dark` (fenersiz çatı altı) 12 m'ye indirir.
- `sound` ses modülünün dünya koordinatı alan hâlidir: `shot(who, x, z, weapon)`, `scream(x, z)`, `bodyfall(x, z)`, `headshot(x, z)`.

- `me.air`: oyuncunun havadaki dronu ya da `null`. Yalnız düşman hedef alır; yeri aranacak yer olarak hatırlanmaz.

## src/drone.js (saf) — `createFlight({ space, groundY, bounds, from, yaw })`
`{ x, y, z, yaw, pitch, roll, speed, battery, signal, hp, rising, dead, hurt(damage) → düştü mü, update(dt, turn, tilt, gas, body) → null | 'hit' | 'lost' }`. Önce dikine kalkar, siperi aşar. Akış `roam.js` içinde: `fpv.stage` = `prep → air → static → back`. `ground()` her aşamayı keser.
- `createThreats({ ..., space })`: verilirse düşman dronu duvar ve çatının üstünden dolaşır, bomba çatıda patlar. Eski oyun vermez. `max` (1) aynı anda havadaki dron; `sendDrone(player, kind = 'bomb', prey = player) → bool`; `drones[i].target` ışın hedefi, `hit(damage, drone) → düştü mü`; keşif dronu görünce `onSpot()`. Hedefin `indoor` alanı doğruysa dron onu son gördüğü yerde arar ve gider.

## src/tank.js — `createTank({ space, groundY, bounds, loaded, crush, onBump })`
- Sürüş saf ve testlidir: `drive(dt, gas, steer)`, `aimAt(target, dt)`, `muzzle(out, dir)`, `fire()`, `gap(x, z)` gövdeye uzaklık (içeride eksi), `hitTest(a, b)`, `exit(radius) → {x, z} | null`, `settle(near, [min, max], ok) → bool`. `park(on)` tankı `space`'e katı olarak koyar ya da kaldırır.
- Bina, su ve `TANK.climb`'den (1,42 m) yüksek katı durdurur; alçak enkazın üstünden geçilir. `cover` taşıyan katı `crush(solid)` ile oyuna bildirilir, kaldırmak oyunun işidir.
- `roam.js` üç tank tutar (`tanks`); `tank` binilen, yürürken en yakın sağlam tanktır. `column(from)` oyunun ve inişin tanklarını kurar, `resupply()` geride kalanı ve yananı yakına getirir. `chart` onları `view.tanks` ve `view.near` ile alır.
- `dressTank(tank) → { ready, sync }` modeli giydirir (`models/tank.glb`, `tools/tank.py` üretir). Model açılmazsa tank hiç yerleşmez.
- `roam.js`: `riding` iken `ride()` çalışır, `me` tankın yerini izler, `me.hitTest` tankınkidir. Tanka yalnız `ARMOR` türleri (`shell`, `bomb`) işler. `audio.engine()` → `{ set(devir, hız), stop() }`.

## src/tempo.js (saf) — `createTempo({ rnd })`
`update(dt, { contact, enemies, allies, drones, down, inside, open }) → olay | null`. Olay: `{ type: 'patrol', count } | { type: 'assault', count } | { type: 'drone', kind: 'dive' | 'bomb' | 'scout' } | { type: 'shell' } | { type: 'ally' }`. `open`: 0 sık bina, 1 açık arazi. 10 saniye kuralı burada. `spawnPoint(posts, me, clear, rnd)`: 28-60 m uzakta ve görünmeyen doğuş yeri ya da null.

## src/chart.js — `createChart(hudRoot, map)`
`{ marks: { spot(e), clear() }, toggle(), show(on), update(dt, { x, z, yaw, allies, shells, drones }) }`. Zemini `map.chart` içindeki `river, roads, lane, trench, bridge, ford, sites` çizgilerinden bir kez çizer; yeni harita bu alanı vermeli.

## Ortak modüllere eklenenler
- `covers.add({ ..., rot = 0, both = false })`: levha `rot` kadar döner; `both` arka yüzü de çizer. `raycast`, `damage`, `onChunk`, `onTopple` dünya koordinatında kalır.
- `render.setView({ ..., z = 0, free = false })`. `free: true`: kamera, gölge, yağmur, fişek ve ufuk oyuncunun yerine ve bakışına göre her yönde çalışır. Ek kipler `'walk'` ve `'high'` (ayakta yaslanma). `render.setObstacle(fn)`: `fn(from, to) → 0..1`, kamera duvarın içine girmez.
- `render.pace(ms)`: gerçek kare süresi. 20 ms üstünde iç çözünürlük 1,5'ten 1'e kademeli iner, 30 sn rahat giderse bir kademe çıkar (`src/pace.js`). Ekran yazıları etkilenmez.
- `render.flare(x, z)` ve `render.horizon(x, power, z)` serbest kipte dünya konumu ister. `onDistant(dx, güç)` içindeki `dx` bakışın sağına uzaklıktır. `setObstacle` karede üç kez sorulur.
- `soldier.setState`: ek durumlar `'walk'` (ayakta, silah göğüste, düşük hızda yürüyüş), `'lean'` (yüksek sipere sırt ya da omuz vererek ayakta bekleme). `'aim'` durumunda her yöne yürünür, ayaklar kaymaz.
- Koşu: adım boyu hızla uzar (5,4 m/sn'de 1,75 m, dakikada ~185 adım). `soldier.steps` her ayak basışında bir artar, adım sesi onu izler. Tempo ve bacak açısı sınırları testlidir.
- `soldier.setLean(side)`: -1 sol, 1 sağ uç. `lean`'de `setFacing` sipere bakar, asker duvardan 0.38 m uzakta durur. Alçak siperde 0 ver: `blind` o zaman üstten uzanır.
- `threats`: `me.z` ve `me.yaw` okunur, yoksa eski şerit davranışı. Derinlik 4. parametrede: `shell(x, me, witness, z)`. Ses modülünün ham hâlini ister, yönü kendi çevirir.
- Çevresinde dolaşılan her siper `both: true` olmalı.
- `createRender(canvas, { torch: true })`, `render.setTorch(from | null, to)`: fener. Sönükken ışık sahneden çıkar; iki hâlin shader'ları açılışta derlenir. `setShelter(on)` ortam ışığını da kısar.
- `audio.setIndoor(on)`: 6 m'den uzaktaki sesler boğulur, damla ve beton adım açılır. `audio.aftermath()`: uzun çınlama, 7 sn kısık silahlar, 5. saniyede uzak bağırış. `audio.phone(x, z)`: tek çalış. Damla ve telefon sentezdir, dosyaları yoktur.
- `createAtmosphere`: `me.z` okunur, yoksa 0.

### Fiziksel mühimmat (yalnız serbest harita açar, eski oyun değişmez)
- `rules.js`: `createLoadout({ endless: true })`: M416 ve RPG, yedek sonsuz. `canLoad`, `load()`; eski oyun için `issue(weapon)`, `take`, `refill`. `sight` RPG'de null. Süreler `CHECK`, yerde kalma `DOWN`.
- `rifle.js`: `buildRifle` = silah + `buildMag(m, kind, bone, clear)`. `FEEDS[k]` fişek yerlerini, takipçiyi, pencereyi ve tutuş noktasını verir; `n` şarjör kapasitesiyle aynı olmalı (testli). `grip` yoksa besleme silahta kalır.
- `soldier.setAmmo(mag, yedek)` oyuncunun şarjörünü ve yeleğini doldurur; çağrılmazsa asker eskisi gibi görünür. `inspect(0..1)` şarjörü çıkarır, `peek(eye, focus)` bakış noktalarını yazar. `reload(süre, { from, rounds, keep })`: `from` başlangıç oranı, `rounds` yeni şarjör, `keep` eskisi yeleğe döner. Oran `SEAT` olunca `rules` tarafında da `load()` çağır.
- `render.setPeek(0..1, eye, focus)` kamerayı omuzdan ele indirir. O sırada `aimRay` omuz ışınını vermeye devam eder.
- `audio.magazine(out)`: çıkarma ya da takma sesi. `hud.slots(kinds, active, ready)` silah listesini çizer; siluetler `src/silhouette.js` içinde oyundaki modelden çıkar.
