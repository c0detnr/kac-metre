extends SceneTree

func _initialize() -> void:
	_profile.call_deferred()


func _profile() -> void:
	var game := preload("res://main.tscn").instantiate()
	game.get_node("DebugPanel").config_path = "user://profile-test.cfg"
	root.add_child(game)
	game.debug.performance_mode = "--balanced" in OS.get_cmdline_user_args()
	game.waves.start_wave()
	game.waves.health = 1.0
	for mode in ["cover","shoulder","optic"]:
		game.hold_time = 1.0 if mode == "shoulder" else -1.0
		game.scoped = mode == "optic"
		for i in 10:
			await RenderingServer.frame_post_draw
		var times := []
		for i in 35:
			game.waves.health = 1.0
			var start := Time.get_ticks_usec()
			await RenderingServer.frame_post_draw
			times.append((Time.get_ticks_usec()-start)*0.001)
		times.sort()
		root.get_texture().get_image().save_png("user://bench-"+mode+".png")
		print(mode," ms median ",times[17]," p95 ",times[33]," calls ",RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)," primitives ",RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME))
	for enemy in game.waves.enemies:
		enemy.audio.stop()
	game.set_process(false)
	await create_timer(0.45).timeout
	quit()
