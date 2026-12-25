extends SceneTree

const Main := preload("res://main.tscn")


func _initialize() -> void:
	_run.call_deferred()


func _tap(code: Key) -> void:
	var key := InputEventKey.new()
	key.keycode = code
	key.physical_keycode = code
	key.pressed = true
	root.push_input(key)
	key = key.duplicate()
	key.pressed = false
	root.push_input(key)


func _spawn() -> Node:
	var scene := Main.instantiate()
	scene.get_node("DebugPanel").config_path = "user://smoke-debug.cfg"
	root.add_child(scene)
	return scene


func _run() -> void:
	var scene := _spawn()
	await process_frame
	_tap(KEY_F1)
	assert(scene.debug.panel_open and not scene.captured)
	_tap(KEY_D)
	assert(scene.station == 1)
	scene.debug.camera_fov = 78
	scene.debug.sensitivity = 0.24
	scene.debug.fog_density = 0.044
	scene.debug.performance_mode = true
	_tap(KEY_F1)
	assert(not scene.debug.panel_open and scene.captured)
	scene.free()
	scene = _spawn()
	assert(scene.debug.camera_fov == 78 and is_equal_approx(scene.debug.sensitivity,0.24))
	assert(is_equal_approx(scene.debug.fog_density,0.044))
	assert(scene.balanced and not scene.get_node("Forest").env.ssao_enabled)
	scene.debug.reset_settings()
	scene.free()
	scene = _spawn()
	assert(scene.debug.camera_fov == 70 and is_equal_approx(scene.debug.sensitivity,0.15))
	assert(is_equal_approx(scene.debug.fog_density,0.026))
	assert(not scene.balanced and scene.get_node("Forest").env.ssao_enabled)
	for pair in [[KEY_A,0],[KEY_A,0],[KEY_W,3],[KEY_D,4],[KEY_S,1]]:
		_tap(pair[0])
		scene._process(4.0)
		scene._process(0.3)
		assert(scene.station == pair[1] and scene.path.is_empty())
	Input.action_press("aim")
	scene._process(0.3)
	assert(scene.camera.fov == 56)
	if DisplayServer.get_name() != "headless":
		for i in 5:
			await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("user://shoulder.png")
	Input.action_release("aim")
	scene._process(0.3)
	assert(scene.camera.fov == 70)
	_tap(KEY_ESCAPE)
	assert(not scene.captured)
	if DisplayServer.get_name() != "headless":
		for i in 8:
			await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("user://forest.png")
		await _check_fog(scene)
	scene._capture(true)
	for state in [true,false]:
		var button := InputEventMouseButton.new()
		button.button_index = MOUSE_BUTTON_RIGHT
		button.pressed = state
		root.push_input(button)
	scene._process(0.4)
	assert(scene.scoped and scene.ads == 1 and scene.soldier.optic.dot.visible)
	if DisplayServer.get_name() != "headless":
		for i in 4:
			await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("user://ads.png")
	print("PASS: F1, settings, cover, zoom, escape, fog settings")
	quit()


func _check_fog(scene: Node) -> void:
	var target := Node3D.new()
	scene.add_child(target)
	target.position = scene.camera.position + Vector3(2,0,-sqrt(621.0))
	target.position.y = scene.get_node("Forest").terrain.elevation(target.position.x,target.position.z)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("212825")
	for part in [Vector3(0,1.65,0.28),Vector3(0,1.12,0.51),Vector3(-0.13,0.39,0.19),Vector3(0.13,0.39,0.19)]:
		var shape := MeshInstance3D.new()
		var box := BoxMesh.new()
		box.size = Vector3(part.z,0.28 if part.y > 1.5 else 0.8,0.3)
		shape.mesh = box
		shape.material_override = mat
		shape.position = Vector3(part.x,part.y,0)
		target.add_child(shape)
	for level in [5,26,55]:
		scene.debug.fog_density = level / 1000.0
		await process_frame
		await RenderingServer.frame_post_draw
		await RenderingServer.frame_post_draw
		assert(is_equal_approx(scene.get_node("Forest").env.fog_density,level/1000.0))
		var shot := root.get_texture().get_image()
		shot.get_region(Rect2(540,220,320,160)).save_png("user://fog-%d.png" % level)
