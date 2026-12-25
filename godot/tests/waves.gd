extends SceneTree

const Game := preload("res://main.gd")
var scene: Game


func _initialize() -> void:
	play.call_deferred()


func enter() -> void:
	for down in [true,false]:
		var key := InputEventKey.new()
		key.keycode = KEY_ENTER
		key.pressed = down
		root.push_input(key)


func play() -> void:
	seed(27)
	assert(change_scene_to_file("res://main.tscn")==OK)
	await scene_changed
	scene = current_scene
	scene.set_process(false)
	enter()
	var director := scene.waves
	assert(director.wave == 1 and director.remaining == 3)
	scene.rifle.rng.seed = 7
	scene.hold_time = 0.0
	for i in 42:
		scene._process(0.05)
	await physics_frame
	await physics_frame
	if DisplayServer.get_name() != "headless":
		for i in 6:
			await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("user://wave.png")
	for enemy in director.enemies:
		for i in 3:
			if enemy.hp<=0:
				break
			scene.focus = enemy.head.global_position
			scene.rifle.pending = true
			scene._process(0.2)
			await physics_frame
		assert(enemy.hp<=0)
	assert(director.remaining == 0 and director.kills == 3)
	scene._process(4.1)
	assert(director.wave == 2 and director.remaining == 4)
	for i in 260:
		scene._process(0.1)
		if i%10 == 0:
			await physics_frame
		if director.health <= 0:
			break
	assert(director.health <= 0 and not scene.captured)
	for enemy in director.enemies:
		enemy.audio.stop()
	await create_timer(0.5).timeout
	enter()
	await scene_changed
	scene = current_scene
	assert(scene.waves.wave == 1 and scene.waves.health == 1 and scene.rifle.rounds == 30)
	assert(scene.get_node("Forest").bags_left == 120)
	print("PASS: Enter, 3 kills, wave 2, incoming fire, death, full restart")
	quit()
