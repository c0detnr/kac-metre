extends Control
## Omuz kamerası nişangâhı: dört ince çizgi ve "Namlu kapalı" uyarısı.
## Yalnızca çizer; durumu üst düğüm set_state() ile verir.

const STROKE_COLOR := Color(0.91, 0.89, 0.82, 0.8)
const SHADOW_COLOR := Color(0.0, 0.0, 0.0, 0.35)
const WARNING_COLOR := Color(0.91, 0.80, 0.66, 0.9)
const STROKE_LENGTH := 8.0
const STROKE_WIDTH := 1.5
const SHADOW_WIDTH := 3.5
const GAP_MIN := 5.0
const GAP_MAX := 32.0
const WARNING_TEXT := "Namlu kapalı"
const WARNING_FONT_SIZE := 14
const WARNING_OFFSET := 64.0

var _shoulder := false
var _spread := 0.0
var _blocked := false


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	resized.connect(queue_redraw)


## spread: 0 (en dar) ile 1 (en geniş) arası.
func set_state(shoulder: bool, spread: float, blocked: bool) -> void:
	var new_spread := clampf(spread, 0.0, 1.0)
	if shoulder == _shoulder and blocked == _blocked and new_spread == _spread:
		return
	_shoulder = shoulder
	_spread = new_spread
	_blocked = blocked
	queue_redraw()


func _draw() -> void:
	var center := size * 0.5
	if _shoulder:
		_draw_cross(center)
	if _blocked:
		_draw_warning(center)


func _draw_cross(center: Vector2) -> void:
	var gap := lerpf(GAP_MIN, GAP_MAX, _spread)
	var directions: Array[Vector2] = [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]
	for direction in directions:
		var from := center + direction * gap
		var to := from + direction * STROKE_LENGTH
		draw_line(from - direction, to + direction, SHADOW_COLOR, SHADOW_WIDTH, true)
		draw_line(from, to, STROKE_COLOR, STROKE_WIDTH, true)


func _draw_warning(center: Vector2) -> void:
	var font := get_theme_default_font()
	var text_width := font.get_string_size(
		WARNING_TEXT, HORIZONTAL_ALIGNMENT_LEFT, -1, WARNING_FONT_SIZE
	).x
	var pos := (center + Vector2(-text_width * 0.5, WARNING_OFFSET)).round()
	draw_string(
		font, pos + Vector2.ONE, WARNING_TEXT,
		HORIZONTAL_ALIGNMENT_LEFT, -1, WARNING_FONT_SIZE, Color(0.0, 0.0, 0.0, 0.6)
	)
	draw_string(
		font, pos, WARNING_TEXT,
		HORIZONTAL_ALIGNMENT_LEFT, -1, WARNING_FONT_SIZE, WARNING_COLOR
	)
