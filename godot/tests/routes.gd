extends SceneTree

const Game := preload("res://main.gd")
const Forest := preload("res://forest.gd")


func _initialize() -> void:
	test.call_deferred()


func test() -> void:
	var game: Game = preload("res://main.tscn").instantiate()
	game.get_node("DebugPanel").config_path = "user://routes-test.cfg"
	root.add_child(game)
	game.set_process(false)
	await physics_frame
	await physics_frame
	var sphere := SphereShape3D.new()
	sphere.radius = 0.24
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = sphere
	var n := 0
	for i in Forest.STATIONS.size():
		for j in Forest.STATIONS.size():
			if abs(i-j)!=3 and not (abs(i-j)==1 and i/3==j/3):
				continue
			game.station = i
			game.anchor = Forest.STATIONS[i]
			game._move_to(j)
			var p := game.anchor
			for step in game.path:
				while p!=step:
					p = p.move_toward(step,0.09)
					q.transform = Transform3D(Basis.IDENTITY,p+Vector3.UP*0.5)
					var hit := game.get_world_3d().direct_space_state.intersect_shape(q,1)
					if not hit.is_empty():
						print(i," -> ",j," at ",p," obstacle ",hit[0].collider.position)
						quit(1)
						return
			game._process(4)
			assert(game.anchor==Forest.STATIONS[j] and game.path.is_empty())
			n+=1
	print("PASS: ",n," directional routes")
	assert(n==14)
	game.waves.start_wave()
	for i in 100:
		var director := game.waves
		for enemy in director.enemies:
			director.strike(enemy,0)
		assert(director.remaining==0)
		director.intermission = 0
		game._process(0.01)
		await process_frame
		assert(director.wave==i+2 and director.get_child_count()<=9)
	print("PASS: wave ",game.waves.wave,", bounded enemy count")
	quit()
