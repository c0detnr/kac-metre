extends SceneTree

const Game := preload("res://main.gd")
var game: Game


func _initialize() -> void:
	test.call_deferred()


func photo(label: String) -> void:
	if DisplayServer.get_name()=="headless":
		return
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("user://"+label+".png")


func test() -> void:
	game = preload("res://main.tscn").instantiate()
	game.get_node("DebugPanel").config_path = "user://blast-test.cfg"
	root.add_child(game)
	game.set_process(false)
	await physics_frame
	await physics_frame
	var field := game.ordnance
	var forest := game.get_node("Forest")
	var debris := forest.get_node("Wall4")
	var first := field.drums[0]
	game.hold_time = 1
	game.rifle.rng.seed = 7
	for i in 2:
		game.focus = first.position+Vector3.UP*0.45
		game.yaw = -0.258
		game.pitch = -0.14
		game._process(0.32)
		if i==0:
			for frame in 8:
				await process_frame
			await photo("drums")
		game.rifle.pending = true
		game._process(0.016)
		assert(first.get_meta("durability")==1-i)
		assert(not first.destroyed)
	assert(field.fuses.size()==1)
	game.waves.start_wave()
	var victim := game.waves.enemies[0]
	victim.position = first.position+Vector3(0.7,0,0)
	var count: int = forest.bags_left
	field.update(0.06,game,forest)
	assert(first.destroyed and field.spent.size()==1 and field.fuses.size()==1)
	assert(game.waves.kills==1 and victim.hp<=0)
	assert(forest.bags_left<count and debris.cells.count(null)>0)
	await photo("blast")
	for n in [2,3]:
		field.update(0.48,game,forest)
		assert(field.spent.size()==n)
	assert(not field.drums[3].destroyed and field.fuses.is_empty())
	field.hit(first)
	assert(field.fuses.is_empty())
	var rubble := forest.get_node("Wall5")
	assert(rubble.cells.count(null)>0)
	for fx in field.effects:
		fx.audio.stop()
	for voice in game.rifle.voices:
		voice.stop()
	var particles = forest.debris_fx
	for i in 215:
		particles._process(0.05)
	var settled := 0
	for pool in particles.pools:
		assert(pool.bits.is_empty())
		settled += pool.rubble.visible_instance_count
	assert(settled>0 and settled<=720)
	print("PASS: M416, 3 explosions, outlier intact, enemy and cover damage, rubble ",settled)
	await create_timer(1.0).timeout
	quit()
