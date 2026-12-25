extends SceneTree

const Game := preload("res://main.gd")
const Support := preload("res://cover_support.gd")
var game: Game


func _initialize() -> void:
	test.call_deferred()


func destroy(wall: Support, i: int) -> void:
	var block := wall.cells[i]
	for n in int(block.get_meta("health")):
		wall.damage(block,block.position+block.basis.z*0.21,block.basis.z)


func test() -> void:
	game = preload("res://main.tscn").instantiate()
	game.get_node("DebugPanel").config_path = "user://support-test.cfg"
	root.add_child(game)
	var actor := game.soldier
	var error := 0.0
	for degrees in [-32,-15,0,17,35]:
		game.pitch = deg_to_rad(degrees)
		game._update_focus()
		for recoil in [0.0,0.5,1.0]:
			actor.pose(0.01,1.0,0.0,game.pitch,0,recoil,game.focus)
			for side in 2:
				var desired := actor.rig.get_bone_pose(actor.gun)*actor.grips[side]
				var wrist := actor.rig.get_bone_pose(actor.arms[side]+3)
				error = maxf(error,wrist.origin.distance_to(desired.origin))
	print("Grip max error mm: ",error*1000)
	assert(error<0.015)
	game.pitch = -0.19
	game._update_focus()
	await physics_frame
	var cloth: Support = game.get_node("Forest/Wall1")
	var wood: Support = game.get_node("Forest/Wall0")
	var iron: Support = game.get_node("Forest/Wall2")
	for wall: Support in [wood,iron]:
		destroy(wall,0)
		assert(wall.cells[4]!=null)
		for i in range(1,4):
			destroy(wall,i)
		assert(wall.cells.count(null)==20)
	var upper := cloth.cells[13]
	destroy(cloth,9)
	assert(cloth.cells[13]==upper and cloth.falling.is_empty())
	destroy(cloth,10)
	assert(cloth.cells[9]==upper)
	var intact := cloth.cells[11]
	cloth.damage(intact,intact.position+intact.basis.z*0.24,intact.basis.z)
	assert(intact.get_child(-1) is Decal)
	await create_timer(0.65).timeout
	assert(cloth.falling.is_empty())
	assert(upper.position.is_equal_approx(cloth.slots[9].origin))
	var hit := game._cast(upper.position+Vector3.BACK*0.55,upper.position)
	assert(hit.collider==upper)
	assert(game.get_node("Forest").bags_left==78)
	if DisplayServer.get_name()!="headless":
		var transform := cloth.wall.get_instance_transform(upper.get_meta("bag"))
		assert(transform.origin.is_equal_approx(upper.position))
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("user://support.png")
		print("PASS: visual/physical alignment")
	print("PASS: grip, bridge, slump, mark, detached wood and iron")
	quit()
