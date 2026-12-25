# Kaç Metre | Godot varlıkları

## Karakterler ve sesler

`src/soldier.js` ile `src/rifle.js` modelleri, kaplamalar ve pozlar için kaynak. Web oyunu çalışma anında gerekli değil. `tools/pose-export.ts` seçili donanımı ayıklar, oyuncu modeline yakın plan ekipman ekler ve hareketlerden örnekler alır. `tools/pose-import.gd` verileri sıkıştırılmış Godot sahnelerine dönüştürür. Kaynak değiştiğinde yeniden üretmek için Godot 4.7.2 ve Node 26 ile proje kökünde çalıştır.

```powershell
$tmp = Join-Path $env:TEMP "kac-metre-poses.json"
node tools/pose-export.ts $tmp
godot --headless --path godot -s ../tools/pose-import.gd -- $tmp
node tools/pose-export.ts $tmp --enemy
godot --headless --path godot -s ../tools/pose-import.gd -- $tmp
```

`godot/audio` içindeki silah, kovan ve şarjör sesleri projenin mevcut `sounds` klasöründen alındı.

## Çevre

`godot/art` içindeki kaynaklar [Poly Haven CC0](https://polyhaven.com/license) varlıklarının 1K sürümleri.

| Kullanım | Kaynaklar |
|---|---|
| Zemin | [Forest Floor](https://polyhaven.com/a/forest_floor), [Brown Mud 03](https://polyhaven.com/a/brown_mud_03) |
| Ağaç ve bitki | [Pine Bark](https://polyhaven.com/a/pine_bark), [Fern 02](https://polyhaven.com/a/fern_02), [Grass Medium 02](https://polyhaven.com/a/grass_medium_02) |
| Kütük ve taş | [Tree Stump 02](https://polyhaven.com/a/tree_stump_02), [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk), [Rock 07](https://polyhaven.com/a/rock_07) |
| Siper ve ekipman | [Rough Linen](https://polyhaven.com/a/rough_linen), [Rough Wood](https://polyhaven.com/a/rough_wood), [Rusty Corrugated Iron](https://polyhaven.com/a/rusty_corrugated_iron) |
| Gökyüzü ve yansıma | [Wasteland Clouds Pure Sky](https://polyhaven.com/a/wasteland_clouds_puresky) |

Kütük, devrik gövde ve taş sırasıyla 3.695, 4.296 ve 650 üçgene indirildi. Çam kabuğunun renk dokusu Godot içe aktarma uyumluluğu için PNG'ye dönüştürüldü. Çam taçları, siperler, teller, enkaz, ateş, duman ve yağmur proje içinde üretiliyor.

## Testler

İlk açılışta Godot düzenleyicisinin içe aktarmayı bitirmesini bekle veya `godot --headless --path godot --import` çalıştır. Aşağıdaki komutlarda `godot` yürütülebilir dosyanın adıdır.

```powershell
godot --path godot -s tests/smoke.gd
godot --headless --path godot -s tests/combat.gd
godot --headless --path godot -s tests/waves.gd
godot --headless --path godot -s tests/routes.gd
godot --path godot -s tests/support.gd
godot --path godot --disable-vsync -s tests/profile.gd
godot --path godot --disable-vsync -s tests/profile.gd -- --balanced
```

Görüntü testi kareleri `user://` dizinine yazar. Performans testi her kamera için 10 ısınma karesinden sonra 35 kare süresinin ortancasını ve 95. yüzdeliğini verir. Bu kısa ölçüm yoğun çatışmayı ve uzun oturumları kapsamaz.
