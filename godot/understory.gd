extends Node3D

const ASSETS := {
	"fern": preload("res://art/fern_02/fern_02.gltf"),
	"grass": preload("res://art/grass_medium_02/grass_medium_02.gltf"),
	"rock": preload("res://art/rock_07/rock_07.gltf"),
	"stump": preload("res://art/tree_stump_02/tree_stump_02.gltf"),
	"log": preload("res://art/dead_tree_trunk/dead_tree_trunk.gltf")
}
var rng := RandomNumberGenerator.new()
var land: Node3D


func build(terrain: Node3D) -> void:
	land = terrain
	rng.seed = 479
	# Keep the lane between the front and rear positions unobstructed.
	for p in [Vector3(-3.1,0,-3.3),Vector3(7.7,0,-11),Vector3(-7.7,0,-8),Vector3(2.8,0,-13.2)]:
		_place("stump",p,rng.randf_range(1.0,1.55),rng.randf_range(-3,3))
	for p in [Vector3(-5.5,0,-12.1),Vector3(8,0,-4.7),Vector3(-8.3,0,-2.2)]:
		_place("log",p,1.42,rng.randf_range(-0.65,0.65))
	for i in 19:
		var p := Vector3(rng.randf_range(3,13)*(-1 if i%2 else 1),0,rng.randf_range(-24,2))
		_place("rock",p,rng.randf_range(0.9,3.8),rng.randf_range(-3,3))
	_foliage("fern",55,0.72,1.65)
	_foliage("grass",112,1.14,2.15)


func _place(kind: String, at: Vector3, size: float, yaw: float) -> void:
	var prop: Node3D = ASSETS[kind].instantiate()
	at.y = land.elevation(at.x,at.z) - 0.036
	prop.transform = Transform3D(Basis(Vector3.UP,yaw).scaled(Vector3.ONE*size),at)
	add_child(prop)
	for node in prop.find_children("*","MeshInstance3D",true,false):
		node.lod_bias = 0.24
		node.visibility_range_end = 38
		node.visibility_range_end_margin = 4


func _foliage(kind: String, count: int, low: float, high: float) -> void:
	var asset: Node3D = ASSETS[kind].instantiate()
	var meshes := asset.find_children("*","MeshInstance3D",true,false)
	meshes.sort_custom(func(a,b): return a.mesh.get_faces().size()<b.mesh.get_faces().size())
	var mesh: Mesh = meshes[0].mesh
	var mat := mesh.surface_get_material(0).duplicate() as StandardMaterial3D
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	mat.alpha_scissor_threshold = 0.42
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.albedo_color = Color("9d9a73") if kind=="fern" else Color("b2ac84")
	mat.vertex_color_use_as_albedo = true
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.use_colors = true
	batch.mesh = mesh
	batch.instance_count = count
	var center := Vector3.ZERO
	for i in count:
		if i%5 == 0:
			center = Vector3(rng.randf_range(-12,12),0,rng.randf_range(-22,2))
		var p := center + Vector3(rng.randf_range(-1,1),0,rng.randf_range(-1,1))
		if absf(p.x-land.road(p.z))<1.65:
			p.x += 3.1
		p.y = land.elevation(p.x,p.z)-0.015
		var basis := Basis(Vector3.UP,rng.randf_range(0,TAU))
		basis = basis.scaled(Vector3.ONE*rng.randf_range(low,high))
		batch.set_instance_transform(i,Transform3D(basis,p))
		batch.set_instance_color(i,Color("9a8965").lerp(Color.WHITE,rng.randf()))
	var node := MultiMeshInstance3D.new()
	node.multimesh = batch
	node.material_override = mat
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(node)
	asset.free()
