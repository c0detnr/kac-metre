extends Node3D

const STATIONS := [
	Vector3(-5, 0, -1), Vector3.ZERO, Vector3(5, 0, 1),
	Vector3(-5, 0, -8), Vector3(0, 0, -6), Vector3(5, 0, -7)
]
var rng := RandomNumberGenerator.new()
var terrain := preload("res://terrain.gd").new()
var env := Environment.new()
const Fort := preload("res://fortification.gd")
var bags_left := 0
const Support := preload("res://cover_support.gd")
var debris_fx := preload("res://actors/debris_fx.gd").new()
var rain := MultiMeshInstance3D.new()
var sun := DirectionalLight3D.new()


func _ready() -> void:
	rng.seed = 312
	add_child(terrain)
	var sky := Sky.new()
	var clouds := PanoramaSkyMaterial.new()
	clouds.panorama = preload("res://art/wasteland_clouds_puresky.hdr")
	sky.sky_material = clouds
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.background_energy_multiplier = 0.16
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("a2b5c5")
	env.ambient_light_energy = 0.9
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.06
	env.ssao_enabled = true
	env.ssao_radius = 0.67
	env.ssao_intensity = 2.4
	env.ssao_light_affect = 0.45
	env.fog_enabled = true
	env.fog_density = 0.026
	env.fog_light_color = Color("84999e")
	env.fog_light_energy = 0.56
	env.fog_sun_scatter = 0.008
	env.fog_height = 0.2
	env.fog_height_density = 0.043
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)
	sun.rotation_degrees = Vector3(-29, 126, 0)
	sun.light_color = Color("ffe0b6")
	sun.light_energy = 1.18
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 45
	add_child(sun)
	var bounce := DirectionalLight3D.new()
	bounce.rotation_degrees = Vector3(-34,-38,0)
	bounce.light_color = Color("c3d5ee")
	bounce.light_energy = 0.48
	bounce.light_cull_mask = 2
	add_child(bounce)
	_woods()
	_cover()
	var understory := preload("res://understory.gd").new()
	add_child(understory)
	understory.build(terrain)
	var debris := preload("res://field_debris.gd").new()
	add_child(debris)
	debris.build(terrain)
	var works := preload("res://earthworks.gd").new()
	add_child(works)
	works.build(terrain,STATIONS)
	for station in STATIONS.size():
		var wall: Support = get_node("Wall%d" % station)
		wall.detached.connect(works.drop_braces.bind(station))
	var wreck := preload("res://wreck.gd").new()
	wreck.position = Vector3(8.9,terrain.elevation(8.9,-14.6),-14.6)
	wreck.rotation_degrees = Vector3(2,-21,-6)
	add_child(wreck)
	_drizzle()


func _drizzle() -> void:
	var streak := QuadMesh.new()
	var drops := ShaderMaterial.new()
	drops.shader = preload("res://rain.gdshader")
	streak.material = drops
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.mesh = streak
	batch.instance_count = 6400
	for i in 6400:
		var at := Vector3(rng.randf_range(-19,19),rng.randf_range(0,9),rng.randf_range(-27,3))
		batch.set_instance_transform(i,Transform3D(Basis.IDENTITY,at))
	rain.multimesh = batch
	rain.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(rain)


func _batch(mesh: PrimitiveMesh, poses: Array[Transform3D], tint: Color) -> MultiMeshInstance3D:
	var material := mesh.material as StandardMaterial3D
	if not material:
		material = StandardMaterial3D.new()
	material.albedo_color = tint
	material.roughness = 0.86
	mesh.material = material
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.mesh = mesh
	batch.instance_count = poses.size()
	for i in poses.size():
		batch.set_instance_transform(i, poses[i])
	var node := MultiMeshInstance3D.new()
	node.multimesh = batch
	add_child(node)
	return node


func _woods() -> void:
	var trunks: Array[Transform3D] = []
	var branches: Array[Transform3D] = []
	var boughs: Array[Transform3D] = []
	var limbs: Array[Transform3D] = []
	var canopy_rng := RandomNumberGenerator.new()
	canopy_rng.seed = 9237
	var grass: Array[Transform3D] = []
	var timber := StaticBody3D.new()
	timber.name = "Trunks"
	add_child(timber)
	for i in 830:
		var p := Vector3(rng.randf_range(-60,60), 0, rng.randf_range(-85,9))
		if absf(p.x) < 9 and p.z > -16 or absf(p.x) < 7 and p.z > -32 or p.distance_to(Vector3(9,0,-15)) < 3:
			continue
		p.y = terrain.elevation(p.x,p.z)
		var h := rng.randf_range(7,20)
		var axis := Basis(Vector3.FORWARD, rng.randf_range(-0.09,0.09))
		trunks.append(Transform3D(axis * Basis.from_scale(Vector3(h*0.03,h,h*0.03)), p + axis.y*h*0.49))
		var collider := CollisionShape3D.new()
		var cylinder := CylinderShape3D.new()
		cylinder.radius = h*0.012
		cylinder.height = h
		collider.shape = cylinder
		collider.transform = Transform3D(axis,p+axis.y*h*0.49)
		timber.add_child(collider)
		var crown := h * rng.randf_range(0.56,0.94)
		if absf(p.x)<23 and p.z > -30:
			# Spiral around the trunk, with broken dry limbs below the green crown.
			for j in 56:
				var u := j/56.0
				var base := p + axis.y*(h-(1.0-u)*crown)
				var span := (0.23+(1.0-u)*h*0.16)*canopy_rng.randf_range(0.68,1.2)
				var azimuth := Basis(Vector3.UP,j*2.4+i)
				var direction := axis*azimuth*Basis(Vector3.BACK,canopy_rng.randf_range(1.32,2.07))
				var mid := base+direction.y*span*0.49
				var radius := 0.012+span*0.021
				limbs.append(Transform3D(direction*Basis.from_scale(Vector3(radius,span,radius)),mid))
				if j<5 and canopy_rng.randf()<0.72:
					continue
				for roll in [0.16,1.48]:
					var spray := direction*Basis(Vector3.UP,roll+canopy_rng.randf_range(-0.36,0.36))
					boughs.append(Transform3D(spray*Basis.from_scale(Vector3(span*0.63,span*1.13,1)),mid))
		else:
			for j in 2:
				var dir := axis * Basis(Vector3.UP, j*PI/2 + i)
				var size := Vector3(h*0.38,crown,1)
				branches.append(Transform3D(dir * Basis.from_scale(size),p + axis.y*(h-crown*0.5)))
	for i in 6700:
		var p := Vector3(rng.randf_range(-22,22),0,rng.randf_range(-36,5))
		if absf(p.x - terrain.road(p.z)) < 1.55:
			continue
		p.y = terrain.elevation(p.x,p.z)
		var h := rng.randf_range(0.055,0.26)
		for j in 3:
			var axis := Basis(Vector3.UP,j*2.1) * Basis(Vector3.BACK,rng.randf_range(0,0.85))
			grass.append(Transform3D(axis * Basis.from_scale(Vector3(0.023,h,0.016)), p + axis.y*h*0.46))
	var cone := CylinderMesh.new()
	cone.radial_segments = 3
	cone.cap_bottom = false
	cone.cap_top = false
	cone.rings = 0
	cone.top_radius = 0
	cone.height = 1
	var trunk := cone.duplicate() as CylinderMesh
	trunk.radial_segments = 10
	trunk.top_radius = 0.09
	var bark := StandardMaterial3D.new()
	bark.albedo_texture = preload("res://art/pine_bark/bark.png")
	bark.normal_enabled = true
	bark.normal_texture = preload("res://art/pine_bark/nor_gl.jpg")
	bark.roughness_texture = preload("res://art/pine_bark/arm.jpg")
	bark.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
	bark.uv1_scale = Vector3(1,7,1)
	trunk.material = bark
	_batch(trunk,trunks,Color("a39b91"))
	var needles := preload("res://pine.gd").new()
	_batch(needles,branches,Color("30463d")).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_batch(needles,boughs,Color("30463d"))
	_batch(cone,limbs,Color("3e362d"))
	var blade := QuadMesh.new()
	blade.material = StandardMaterial3D.new()
	blade.material.cull_mode = BaseMaterial3D.CULL_DISABLED
	_batch(blade,grass,Color("69694a")).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


func _cover() -> void:
	debris_fx.terrain = terrain
	add_child(debris_fx)
	for kind in ["cloth","timber","iron"]:
		var batch := MultiMeshInstance3D.new()
		var wall := MultiMesh.new()
		wall.transform_format = MultiMesh.TRANSFORM_3D
		wall.mesh = Fort.block(kind)
		wall.instance_count = 40
		batch.multimesh = wall
		add_child(batch)
		var index := 0
		for station in STATIONS.size():
			if Fort.MATERIALS[station] != kind:
				continue
			var support := Support.new()
			support.name = "Wall%d" % station
			add_child(support)
			support.setup(wall,kind)
			support.broken.connect(_on_break)
			var angle := Basis(Vector3.UP,Fort.ANGLES[station])
			var base: Vector3 = STATIONS[station]+Vector3.FORWARD
			for row in 5:
				for col in 4:
					var x := (col-1.5)*0.7
					var axis := angle
					var size := Vector3.ONE
					var offset := Vector3(x,0.1+row*0.21,0)
					if kind == "cloth":
						offset.x += (row%2)*0.165
						offset.z = rng.randf_range(-0.045,0.045)
						offset.y += rng.randf_range(-0.021,0.021)
						axis *= Basis(Vector3.UP,rng.randf_range(-0.11,0.11))*Basis(Vector3.BACK,rng.randf_range(-0.056,0.056))
						size = Vector3(0.78,0.286,0.52)
					else:
						offset.z = -row*0.017
						offset.y += 0.04*sin(col*3.5+station)
						axis *= Basis(Vector3.RIGHT,-0.08)
					var t := Transform3D(axis,base+angle*offset)
					wall.set_instance_transform(index,t.scaled_local(size))
					_attach_block(t,support,index,kind)
					index += 1


func _attach_block(t: Transform3D, support: Support, index: int, kind: String) -> void:
	var bag := StaticBody3D.new()
	bag.transform = t
	bag.set_meta("bag",index)
	bag.set_meta("material",kind)
	bag.set_meta("health",{"timber":2,"cloth":3,"iron":5}[kind])
	support.attach(bag)
	var collider := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(0.735,0.216,0.51) if kind=="cloth" else Vector3(0.7,0.21,0.32)
	collider.shape = shape
	bag.add_child(collider)
	bags_left += 1


func hit_bag(bag: StaticBody3D, at := Vector3.ZERO, normal := Vector3.ZERO) -> void:
	bag.get_parent().damage(bag,at,normal)


func _on_break(at: Vector3, kind: String) -> void:
	bags_left -= 1
	debris_fx.burst(at,kind)
