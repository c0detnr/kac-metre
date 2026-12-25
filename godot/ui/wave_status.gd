extends Control
## Dalga göstergesi: sol üst bilgi, hasar kenarları ve ölüm ekranı.

const INK := Color(0.90, 0.88, 0.82)
const BLOOD := Color(0.42, 0.13, 0.11)
const LOW_HEALTH := 0.4
const FLASH_TIME := 0.3
const DEATH_FADE_TIME := 0.9

var _wave := 0
var _remaining := 0
var _health := 1.0
var _kills := 0
var _flash := 0.0
var _death_fade := 0.0


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	# Oyun ölümde duraklatılsa bile geçişler tamamlansın.
	process_mode = Node.PROCESS_MODE_ALWAYS
	resized.connect(queue_redraw)


func set_state(wave: int, remaining: int, health: float, kills: int) -> void:
	health = clampf(health, 0.0, 1.0)
	if wave == _wave and remaining == _remaining and health == _health and kills == _kills:
		return
	if wave <= 0:
		_flash = 0.0
	elif _wave > 0 and health < _health:
		_flash = 1.0
	if wave <= 0 or health > 0.0:
		_death_fade = 0.0
	_wave = wave
	_remaining = remaining
	_health = health
	_kills = kills
	queue_redraw()


func _process(delta: float) -> void:
	var dead := _is_dead()
	if _flash <= 0.0 and (not dead or _death_fade >= 1.0):
		return
	_flash = move_toward(_flash, 0.0, delta / FLASH_TIME)
	if dead:
		_death_fade = move_toward(_death_fade, 1.0, delta / DEATH_FADE_TIME)
	queue_redraw()


func _is_dead() -> bool:
	return _wave > 0 and _health <= 0.0


func _draw() -> void:
	if size.x < 1.0 or size.y < 1.0:
		return
	var s := maxf(size.y / 720.0, 0.75)
	var corner := Vector2(28.0, 40.0) * s

	if _wave <= 0:
		_text(corner, "Enter   Sonsuz Cephe", 14.0 * s, 0.5)
		return

	var low := clampf(1.0 - _health / LOW_HEALTH, 0.0, 1.0)
	_draw_edges(maxf(low * 0.55, _flash * 0.5))

	if _is_dead():
		_draw_death(s)
		return

	_text(corner, "DALGA %02d" % _wave, 18.0 * s, 0.8)
	_text(corner + Vector2(0.0, 20.0 * s), "%d kaldı" % _remaining, 13.0 * s, 0.5)


func _draw_death(s: float) -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color(0.02, 0.02, 0.025, 0.74 * _death_fade))
	var y := size.y * 0.46
	_centered(y, "Cephe düştü", 38.0 * s, 0.9 * _death_fade)
	_centered(y + 36.0 * s, "Dalga %d   ·   %d düşman etkisiz" % [_wave, _kills], 16.0 * s, 0.65 * _death_fade)
	_centered(y + 84.0 * s, "Enter   Yeniden başla", 14.0 * s, 0.5 * _death_fade)


func _draw_edges(alpha: float) -> void:
	if alpha <= 0.0:
		return
	var depth := minf(size.x, size.y) * 0.24
	var outer: Array[Vector2] = [
		Vector2.ZERO, Vector2(size.x, 0.0), size, Vector2(0.0, size.y),
	]
	var inner: Array[Vector2] = [
		Vector2(depth, depth), Vector2(size.x - depth, depth),
		size - Vector2(depth, depth), Vector2(depth, size.y - depth),
	]
	var edge := Color(BLOOD, alpha)
	var clear := Color(BLOOD, 0.0)
	var colors := PackedColorArray([edge, edge, clear, clear])
	for i in 4:
		var j := (i + 1) % 4
		draw_polygon(PackedVector2Array([outer[i], outer[j], inner[j], inner[i]]), colors)


func _centered(y: float, text: String, font_size: float, alpha: float) -> void:
	_text(Vector2(0.0, y), text, font_size, alpha, HORIZONTAL_ALIGNMENT_CENTER, size.x)


func _text(pos: Vector2, text: String, font_size: float, alpha: float,
		align := HORIZONTAL_ALIGNMENT_LEFT, width := -1.0) -> void:
	var font := get_theme_default_font()
	var px := roundi(font_size)
	draw_string(font, pos + Vector2.ONE, text, align, width, px, Color(0.0, 0.0, 0.0, alpha * 0.6))
	draw_string(font, pos, text, align, width, px, Color(INK, alpha))
