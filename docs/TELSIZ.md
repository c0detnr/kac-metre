# Telsiz ve Türkçe ses tasarımı

[Godot tasarımı](GODOT.md) · [İş listesi](DURUM.md)

## İlk sürümün ses bütçesi

Tek bir Türkçe **Merkez** sesi kullan. Dostlar rastgele ve isimsiz. Asker başına ses, ayrı oyuncu seslendirmesi veya isimli karakter kadrosu üretme. Oyuncunun talepleri kısa bir mikrofon hareketi, basma sesi ve altyazıyla anlaşılır.

Önce altyazı, mevcut efektler ve geçici sessiz diyalog süreleriyle akışı dene. Üretim istendiğinde ElevenLabs ile yalnızca seçilen kısa replikleri bir kez oluştur. Dosyaları yerelden çal. Oyun sırasında API çağrısı yapma. Değişmeyen replikleri tekrar üretme. Aynı olay kimliğiyle Türkçe metni ve kaydı eşleştir. Başka diller daha sonra eklenebilir.

## Web sürümünde yan mevzi · 25 Aralık 2026

Merkez’in iki repliği aynı kurmaca Türkçe sesle Sound’da üretildi. Kayıtlar telsiz frekans aralığına süzüldü. Oyun bunları yerel MP3 dosyalarından çalar ve mevcut `radio.mp3` parazitini ekler.

| Patlamadan sonra | Kayıt | Altyazı |
|---|---|---|
| 3,6 sn | `sounds/contact.mp3` | Yan mevzi… ses ver. |
| 8,7 sn | `sounds/copy.mp3` | Beni duyuyor musun? |

Çağrılar yalnız merminin hedef aldığı dost o patlamada ölürse başlar. Dost askerden cevap gelmez. Oyun ve çevre sesleri sürer. Çağrılar boyunca diğer asker sesleri seyrekleşir ve silah sesleri kısılır. Yeni elde bekleyen çağrılar temizlenir.

Sound ile hazırlanan çevre efektleri `helmet`, `wire`, `rotor`, `shouts`, `groan` ve iki `gear` dosyasıdır. İnleme ve uzak bağırışlar ortak çevre efektleridir. Bunlar ve Merkez kayıtları `tools/sounds.mjs` kapsamı dışındadır.

## Oyuncu telsizle ne yapar?

**Dinleme.** Merkez yeni dalga, yaklaşan tehlike ve ikmal durumu hakkında kısa bilgi verir. Uyarı yalnızca ilgili olay gerçekleştiğinde duyulur. Aynı olay üst üste tekrarlanmaz. Acil uyarılar ortam konuşmasını kesebilir. Geçerliliğini yitirmiş mesajlar kuyruktan düşer.

**Destek.** T basılıyken asker omuz mikrofonuna uzanır ve dairesel menü açılır. Bırakınca seçili talep iletilir. Seçim yapmadan bırakmak iptal eder. Dünya akmaya devam eder. Talebin kabulü, kalan bekleme ve teslim durumu gösterilir. Başarısız talep hak tüketmez.

| Talep | Oyundaki karşılığı |
|---|---|
| Mühimmat | Mühimmat paketi gelir |
| Sağlık | Bandaj ve sağlık malzemesi gelir |
| Takviye | Uygun boş sipere isimsiz dost asker gelir |
| FPV ikmali | Taşıma sınırına kadar dron sağlanır |
| Keşif | Kısa süreli çevre bilgisi alınır |
| Sis | Geçici görüş perdesi oluşur |
| Durum bildir | Merkez bağlantıyı kontrol eder |

**Duygusal ton.** Oyuncu baskı altındayken net ve kısa cümleler kullan. Çatışma azaldığında Merkez'in yorgunluğu hissedilsin. Bir yan siper sustuğunda tek bir yoklama yap ve cevap için boşluk bırak. Her kayıpta aynı sahneyi oynatma.

## İlk kayıt adayları

Bu satırlar metin taslağıdır. İlk denemede genel kabul ve bekleme repliklerini tüm destek türlerinde paylaş.

| Olay | Merkez |
|---|---|
| `radio.check` | “Beni duyuyor musun?” |
| `wave.approach` | “Karşıda hareket var.” |
| `drone.alert` | “Dron sesi geliyor. Dikkat.” |
| `support.accepted` | “Anlaşıldı. Yolda.” |
| `support.wait` | “Şu an gönderemiyorum. Biraz bekle.” |
| `ally.silent` | “Yan mevzi… ses ver.” |
| `player.wounded` | “Ben buradayım. Sesimi duyuyor musun?” |
| `wave.quiet` | “Biraz soluklan. Ben dinlemedeyim.” |

**Ses yönetimi.** Yorgun, kontrollü, doğal Türkçe. Temiz konuşma kaydını sakla. Telsiz filtresi ve paraziti oyunda ayrı uygula. Kısa açılış ve kapanış sesleri kelimeleri örtmesin. Konuşma, silah, ortam ve patlama seviyeleri ayrı ayarlansın.

## Deneme sahnesi | Cevap Beklerken

1. Yağmur, uzakta tek bir patlama, kısa telsiz paraziti.
2. Yakından geçen mermi, sipere isabet ve yakın patlama.
3. Sesler kısa süre boğulur. Nefes ve kalp atışı öne çıkar.
4. Merkez yan mevziye seslenir. Birkaç saniye cevap gelmez.
5. Yağmur ve uzaktaki çatışma yeniden duyulur. Oyun devam eder.

20 saniyelik konuşmasız ses taslağı 23 Aralık 2026'da proje dışında `~/Documents/kac-metre-ses-taslaklari/cevap-beklerken.mp3` konumuna kaydedildi. Godot bağlantısı daha sonra yapılacak.
