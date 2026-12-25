extends Control
## Sağ alt mühimmat göstergesi: mermi / yedek, silah adı ve 3x10 mermi şeridi.
## Yalnızca çizer; durumu üst düğüm set_state() ile verir.

const TEXT_COLOR := Color(0.91, 0.89, 0.82, 0.9)
const DIM_COLOR := Color(0.91, 0.89, 0.82, 0.6)
const SPENT_COLOR := Color(0.91, 0.89, 0.82, 0.2)
const WARNING_COLOR := Color(0.91, 0.80, 0.66, 0.95)
const SHADOW_COLOR := Color(0.0, 0.0, 0.0, 0.55)
const TICK_SHADOW_COLOR := Color(0.0, 0.0, 0.0, 0.35)

const PANEL_SIZE := Vector2(220.0, 84.0)
const MARGIN := Vector2(32.0, 28.0)

const WEAPON_TEXT := "M416"
const RELOADING_TEXT := "Şarjör değişiyor"
const RELOAD_HINT_TEXT := "R  Şarjör değiştir"
const NO_AMMO_TEXT := "Mühimmat bitti"

const ROUNDS_FONT_SIZE := 30
const RESERVE_FONT_SIZE := 16
const SMALL_FONT_SIZE := 13

const STATUS_BASELINE := 14.0
const PROGRESS_Y := 23.0
const COUNT_BASELINE := 58.0
const TICK_TOP := 70.0

const TICK_GROUPS := 3
const TICKS_PER_GROUP := 10
const TICK_SIZE := Vector2(3.0, 10.0)
const TICK_STEP := 5.0
const GROUP_GAP := 5.0
const STRIP_WIDTH := (
	(TICK_GROUPS * TICKS_PER_GROUP - 1) * TICK_STEP
	+ (TICK_GROUPS - 1) * GROUP_GAP + TICK_SIZE.x
)

var _rounds := 30
var _reserve := 90
var _reload_fraction := -1.0


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	offset_left = -MARGIN.x - PANEL_SIZE.x
	offset_top = -MARGIN.y - PANEL_SIZE.y
	offset_right = -MARGIN.x
	offset_bottom = -MARGIN.y
	resized.connect(queue_redraw)


## reload_fraction: değişim sürerken 0 ile 1 arası, boştayken -1.
func set_state(rounds: int, reserve: int, reload_fraction: float) -> void:
	var new_rounds := maxi(rounds, 0)
	var new_reserve := maxi(reserve, 0)
	var new_fraction := -1.0 if reload_fraction < 0.0 else minf(reload_fraction, 1.0)
	if (
		new_rounds == _rounds and new_reserve == _reserve
		and new_fraction == _reload_fraction
	):
		return
	_rounds = new_rounds
	_reserve = new_reserve
	_reload_fraction = new_fraction
	queue_redraw()


func _draw() -> void:
	_draw_status()
	_draw_count()
	_draw_strip()


func _draw_status() -> void:
	if _reload_fraction >= 0.0:
		_draw_text_right(RELOADING_TEXT, size.x, STATUS_BASELINE, SMALL_FONT_SIZE, TEXT_COLOR)
		_draw_progress()
	elif _rounds == 0:
		var text := RELOAD_HINT_TEXT if _reserve > 0 else NO_AMMO_TEXT
		_draw_text_right(text, size.x, STATUS_BASELINE, SMALL_FONT_SIZE, WARNING_COLOR)


func _draw_progress() -> void:
	var track := Rect2(size.x - STRIP_WIDTH, PROGRESS_Y, STRIP_WIDTH, 2.0)
	draw_rect(track.grow(1.0), TICK_SHADOW_COLOR)
	draw_rect(track, SPENT_COLOR)
	track.size.x *= _reload_fraction
	draw_rect(track, TEXT_COLOR)


func _draw_count() -> void:
	var rounds_color := WARNING_COLOR if _rounds == 0 else TEXT_COLOR
	var x := _draw_text_right(
		" / %d" % _reserve, size.x, COUNT_BASELINE, RESERVE_FONT_SIZE, DIM_COLOR
	)
	_draw_text_right(str(_rounds), x, COUNT_BASELINE, ROUNDS_FONT_SIZE, rounds_color)
	_draw_text(
		WEAPON_TEXT, Vector2(size.x - STRIP_WIDTH, COUNT_BASELINE), SMALL_FONT_SIZE, DIM_COLOR
	)


func _draw_strip() -> void:
	var left := size.x - STRIP_WIDTH
	for i in TICK_GROUPS * TICKS_PER_GROUP:
		var group := floorf(float(i) / TICKS_PER_GROUP)
		var tick := Rect2(Vector2(left + i * TICK_STEP + group * GROUP_GAP, TICK_TOP), TICK_SIZE)
		if i < _rounds:
			draw_rect(Rect2(tick.position + Vector2.ONE, tick.size), SHADOW_COLOR)
			draw_rect(tick, TEXT_COLOR)
		else:
			draw_rect(tick.grow(0.5), TICK_SHADOW_COLOR)
			draw_rect(tick, SPENT_COLOR)


## Metni sağ kenarı right_x olacak şekilde çizer, sol kenarını döndürür.
func _draw_text_right(
	text: String, right_x: float, baseline: float, font_size: int, color: Color
) -> float:
	var width := get_theme_default_font().get_string_size(
		text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size
	).x
	var x := roundf(right_x - width)
	_draw_text(text, Vector2(x, baseline), font_size, color)
	return x


func _draw_text(text: String, pos: Vector2, font_size: int, color: Color) -> void:
	var font := get_theme_default_font()
	draw_string(
		font, pos + Vector2.ONE, text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size, SHADOW_COLOR
	)
	draw_string(font, pos, text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size, color)
