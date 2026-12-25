extends SceneTree

const Main := preload("res://main.tscn")
const Game := preload("res://main.gd")
var scene: Game = Main.instantiate()


func _initialize() -> void:
	test.call_deferred()


func click(button: MouseButton, down: bool) -> void:
	var event := InputEventMouseButton.new()
	event.button_index = button
	event.pressed = down
	root.push_input(event)


func aim_at_bag() -> void:
	scene.pitch = -0.116
	scene.yaw = -0.044
	scene._update_focus()
	scene._process(0.25)


func center_error() -> float:
	var cam: Camera3D = scene.camera
	return cam.unproject_position(scene.focus).distance_to(root.get_visible_rect().size/2)


func test() -> void:
	scene.get_node("DebugPanel").config_path = "user://combat-test.cfg"
	root.add_child(scene)
	scene.set_process(false)
	await physics_frame
	await physics_frame
	var rifle := scene.rifle
	rifle.rng.seed = 79
	aim_at_bag()
	var target: Vector3 = scene.focus
	assert(target.z < -6 and target.z > -8)
	assert(center_error()<1)
	click(MOUSE_BUTTON_RIGHT,true)
	scene._process(0.35)
	assert(scene.zoom == 1 and scene.ads == 0 and center_error()<1)
	click(MOUSE_BUTTON_RIGHT,false)
	scene._process(0.35)
	assert(not scene.scoped and scene.zoom == 0)
	click(MOUSE_BUTTON_RIGHT,true)
	click(MOUSE_BUTTON_RIGHT,false)
	scene._process(0.35)
	print("ADS pixel error: ",center_error())
	assert(scene.scoped and center_error()<1 and target == scene.focus)
	scene.pitch = -0.59
	scene._update_focus()
	scene._process(0.25)
	click(MOUSE_BUTTON_LEFT,true)
	scene._process(0.1)
	assert(scene.blocked and rifle.rounds == 30)
	click(MOUSE_BUTTON_LEFT,false)
	for i in 3:
		aim_at_bag()
		click(MOUSE_BUTTON_LEFT,true)
		scene._process(0.01)
		assert(rifle.rounds == 29-i and scene.kick > 0)
		scene._process(0.015)
		assert(rifle.rounds == 29-i)
		click(MOUSE_BUTTON_LEFT,false)
		await physics_frame
	assert(rifle.effects.casings.size() == 3)
	assert(scene.get_node("Forest").bags_left == 119)
	aim_at_bag()
	assert(scene.focus.z < -8)
	var key := InputEventKey.new()
	key.physical_keycode = KEY_R
	key.pressed = true
	root.push_input(key)
	scene._process(0.8)
	assert(rifle.reload_fraction > 0 and not scene.scoped and rifle.rounds == 27)
	click(MOUSE_BUTTON_LEFT,true)
	scene._process(0.1)
	click(MOUSE_BUTTON_LEFT,false)
	assert(rifle.rounds == 27)
	scene._process(1.5)
	assert(rifle.reload_fraction < 0 and rifle.rounds == 30 and rifle.reserve == 87)
	scene.pitch = 0
	scene.yaw = 0
	scene._update_focus()
	click(MOUSE_BUTTON_LEFT,true)
	click(MOUSE_BUTTON_LEFT,false)
	scene._process(0.25)
	assert(not scene.soldier.through_gap and rifle.rounds == 29)
	scene._process(0.3)
	var wall_hit := scene._cast(Vector3(0.055,0.97,0),Vector3(0.055,0.97,-1.5))
	assert(wall_hit.collider.has_meta("bag"))
	for i in 3:
		scene.get_node("Forest").hit_bag(wall_hit.collider)
	await physics_frame
	click(MOUSE_BUTTON_LEFT,true)
	click(MOUSE_BUTTON_LEFT,false)
	scene._process(0.25)
	assert(scene.soldier.through_gap and rifle.rounds == 28)
	print("PASS: target lock, blocked shot, M416, rate, brass, hole, reload, blind and gap")
	await create_timer(0.6).timeout
	for voice in rifle.voices:
		voice.stop()
	await create_timer(0.4).timeout
	scene.free()
	quit()
