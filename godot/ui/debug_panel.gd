extends CanvasLayer
## F1 hata ayıklama paneli. Fare yakalamayı üst düğüm yönetir.

signal panel_toggled(open: bool)

const ACTION := &"debug_menu"
var config_path := "user://debug.cfg"
const SECTION := "debug"
const FOV_DEFAULT := 70.0
const FOV_MIN := 50.0
const FOV_MAX := 90.0
const SENS_DEFAULT := 0.15
const SENS_MIN := 0.05
const SENS_MAX := 0.4
const FOG_DEFAULT := 0.026
const FOG_MIN := 0.005
const FOG_MAX := 0.055
const STATS_INTERVAL_USEC := 250_000

var camera_fov: float = FOV_DEFAULT:
	set(value):
		camera_fov = clampf(value, FOV_MIN, FOV_MAX)
		_dirty = true
		_sync_ui()

## Derece / piksel.
var sensitivity: float = SENS_DEFAULT:
	set(value):
		sensitivity = clampf(value, SENS_MIN, SENS_MAX)
		_dirty = true
		_sync_ui()

var fog_density: float = FOG_DEFAULT:
	set(value):
		fog_density = clampf(value, FOG_MIN, FOG_MAX)
		_dirty = true
		_sync_ui()

var performance_mode: bool = false:
	set(value):
		performance_mode = value
		_dirty = true
		_sync_ui()

var panel_open: bool = false:
	set(value):
		if panel_open == value:
			return
		panel_open = value
		visible = value
		if not value:
			_save_settings()
		panel_toggled.emit(value)

var _dirty := false
var _stats_label: Label
var _fov_label: Label
var _fov_slider: HSlider
var _sens_label: Label
var _sens_slider: HSlider
var _fog_label: Label
var _fog_slider: HSlider
var _performance_check: CheckButton
var _frames := 0
var _stats_start := 0


func _ready() -> void:
	layer = 100
	visible = panel_open
	_ensure_action()
	_load_settings()
	_build_ui()
	_sync_ui()
	_stats_start = Time.get_ticks_usec()


func _exit_tree() -> void:
	_save_settings()


func _input(event: InputEvent) -> void:
	if event.is_action_pressed(ACTION):
		panel_open = not panel_open
		get_viewport().set_input_as_handled()


func _process(_delta: float) -> void:
	_frames += 1
	var now := Time.get_ticks_usec()
	var elapsed := now - _stats_start
	if elapsed < STATS_INTERVAL_USEC:
		return
	var frame_ms := elapsed / 1000.0 / _frames
	_stats_label.text = "FPS: %d   Kare: %.2f ms" % [roundi(1000.0 / frame_ms), frame_ms]
	_frames = 0
	_stats_start = now


func reset_settings() -> void:
	camera_fov = FOV_DEFAULT
	sensitivity = SENS_DEFAULT
	fog_density = FOG_DEFAULT
	performance_mode = false
	_save_settings()


## Eylem proje ayarlarında yoksa F1 ile oluşturur.
func _ensure_action() -> void:
	if InputMap.has_action(ACTION):
		return
	InputMap.add_action(ACTION)
	var key := InputEventKey.new()
	key.physical_keycode = KEY_F1
	InputMap.action_add_event(ACTION, key)


func _load_settings() -> void:
	var config := ConfigFile.new()
	if config.load(config_path) != OK:
		return
	camera_fov = _read_number(config, "camera_fov", FOV_DEFAULT)
	sensitivity = _read_number(config, "sensitivity", SENS_DEFAULT)
	fog_density = _read_number(config, "fog_density", FOG_DEFAULT)
	var saved_mode: Variant = config.get_value(SECTION, "performance_mode", false)
	performance_mode = saved_mode if saved_mode is bool else false
	_dirty = false


func _read_number(config: ConfigFile, key: String, fallback: float) -> float:
	var value: Variant = config.get_value(SECTION, key, fallback)
	if (value is float or value is int) and is_finite(value):
		return float(value)
	return fallback


func _save_settings() -> void:
	if not _dirty:
		return
	var config := ConfigFile.new()
	config.set_value(SECTION, "camera_fov", camera_fov)
	config.set_value(SECTION, "sensitivity", sensitivity)
	config.set_value(SECTION, "fog_density", fog_density)
	config.set_value(SECTION, "performance_mode", performance_mode)
	var error := config.save(config_path)
	if error == OK:
		_dirty = false
	else:
		push_warning("Hata ayıklama ayarları kaydedilemedi: %s" % error_string(error))


func _build_ui() -> void:
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.07, 0.08, 0.09, 0.92)
	style.border_color = Color(0.25, 0.28, 0.3)
	style.set_border_width_all(1)
	style.set_corner_radius_all(4)
	style.set_content_margin_all(12)

	var panel := PanelContainer.new()
	panel.position = Vector2(16, 16)
	panel.custom_minimum_size.x = 280
	panel.add_theme_stylebox_override("panel", style)
	add_child(panel)

	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 6)
	panel.add_child(box)

	var title := _add_label(box, "Hata Ayıklama (F1)")
	title.add_theme_color_override("font_color", Color(0.95, 0.75, 0.35))
	_stats_label = _add_label(box, "FPS: –   Kare: – ms")
	box.add_child(HSeparator.new())

	_fov_label = _add_label(box, "")
	_fov_slider = _add_slider(box, FOV_MIN, FOV_MAX, 1.0)
	_fov_slider.value_changed.connect(func(value: float) -> void: camera_fov = value)
	_sens_label = _add_label(box, "")
	_sens_slider = _add_slider(box, SENS_MIN, SENS_MAX, 0.01)
	_sens_slider.value_changed.connect(func(value: float) -> void: sensitivity = value)
	_fog_label = _add_label(box, "")
	_fog_slider = _add_slider(box, FOG_MIN, FOG_MAX, 0.001)
	_fog_slider.value_changed.connect(func(value: float) -> void: fog_density = value)

	_performance_check = CheckButton.new()
	_performance_check.text = "Performans modu"
	_performance_check.focus_mode = Control.FOCUS_NONE
	_performance_check.add_theme_font_size_override("font_size", 14)
	_performance_check.toggled.connect(func(on: bool) -> void: performance_mode = on)
	box.add_child(_performance_check)

	var reset := Button.new()
	reset.text = "Varsayılana sıfırla"
	reset.focus_mode = Control.FOCUS_NONE
	reset.pressed.connect(reset_settings)
	box.add_child(reset)


func _add_label(parent: Control, text: String) -> Label:
	var label := Label.new()
	label.text = text
	label.add_theme_font_size_override("font_size", 14)
	label.add_theme_color_override("font_color", Color(0.86, 0.88, 0.9))
	parent.add_child(label)
	return label


func _add_slider(parent: Control, low: float, high: float, step: float) -> HSlider:
	var slider := HSlider.new()
	slider.min_value = low
	slider.max_value = high
	slider.step = step
	# Oyun tuşları kaydırıcıları oynatmasın.
	slider.focus_mode = Control.FOCUS_NONE
	parent.add_child(slider)
	return slider


func _sync_ui() -> void:
	if _performance_check == null:
		return
	_performance_check.set_pressed_no_signal(performance_mode)
	_fov_slider.set_value_no_signal(camera_fov)
	_sens_slider.set_value_no_signal(sensitivity)
	_fog_slider.set_value_no_signal(fog_density)
	_fov_label.text = "Görüş açısı: %d°" % roundi(camera_fov)
	_sens_label.text = "Fare hassasiyeti: %.2f °/piksel" % sensitivity
	_fog_label.text = "Sis yoğunluğu: %.3f" % fog_density
