extends Node3D

const Fort := preload("res://fortification.gd")
var rng := RandomNumberGenerator.new()
var land: Node3D
var boards: Array[Transform3D] = []
var braces := {}
var poles := MultiMesh.new()
var cables := SurfaceTool.new()


func build(terrain: Node3D, stations: Array) -> void:
	land = terrain
	rng.seed = 543
	cables.begin(Mesh.PRIMITIVE_LINES)
	for i in stations.size():
		var origin: Vector3 = stations[i]+Vector3.FORWARD
		var axis := Basis(Vector3.UP,Fort.ANGLES[i])
		for side in [-1,1]:
			var h := rng.randf_range(0.94,1.27)
			var p: Vector3 = origin + axis*Vector3(side*1.33,h*0.47,-0.31)
			var tilt := axis * Basis(Vector3.BACK,rng.randf_range(-0.18,0.18))
			boards.append(Transform3D(tilt*Basis.from_scale(Vector3(0.115,h,0.12)),p))
			if i in [0,2,3,5]:
				if not braces.has(i):
					braces[i] = []
				braces[i].append(boards.size())
				var cross := axis*Basis(Vector3.BACK,0.52*side)
				boards.append(Transform3D(cross*Basis.from_scale(Vector3(0.092,1.22,0.064)),origin+axis*Vector3(side*0.83,0.52,0.242)))
			for j in 2:
				var offset := axis*Vector3(side*(0.42+j*0.47),0.022,0.67)
				var step := axis*Basis(Vector3.UP,rng.randf_range(-0.06,0.06))
				var pos := origin+offset
				pos.y += terrain.elevation(pos.x,pos.z)
				boards.append(Transform3D(step*Basis.from_scale(Vector3(0.43,0.045,0.59)),pos))
	for row in [Vector3(-15,9,-13),Vector3(4,11,-11),Vector3(-13,9,-4),Vector3(7,6,-5),Vector3(-8,16,-29)]:
		_wire(row.x,row.x+row.y,row.z)
	poles.transform_format = MultiMesh.TRANSFORM_3D
	poles.instance_count = boards.size()
	var timber := BoxMesh.new()
	timber.material = Fort.surface("rough_wood",Color("aaa094"))
	poles.mesh = timber
	for i in boards.size():
		poles.set_instance_transform(i,boards[i])
	var batch := MultiMeshInstance3D.new()
	batch.multimesh = poles
	add_child(batch)
	var wire := MeshInstance3D.new()
	wire.mesh = cables.commit()
	wire.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var metal := StandardMaterial3D.new()
	metal.albedo_color = Color("272421")
	wire.material_override = metal
	add_child(wire)


func drop_braces(station: int) -> void:
	for index in braces.get(station,[]):
		var t := boards[index]
		var fallen := Basis(Vector3.RIGHT,PI/2)*t.basis
		t.origin.y = land.elevation(t.origin.x,t.origin.z)+0.032
		poles.set_instance_transform(index,Transform3D(fallen,t.origin))


func _line(a: Vector3, b: Vector3) -> void:
	cables.add_vertex(a)
	cables.add_vertex(b)


func _wire(x0: float, x1: float, z: float) -> void:
	var previous := Vector3.ZERO
	var count := ceili((x1-x0)/2.45)
	for i in count+1:
		var x := lerpf(x0,x1,float(i)/count)
		var base := Vector3(x,land.elevation(x,z),z)
		var top := base+Vector3(rng.randf_range(-0.28,0.28),rng.randf_range(0.65,1.1),rng.randf_range(-0.22,0.22))
		var basis := Basis(Quaternion(Vector3.UP,base.direction_to(top)))
		boards.append(Transform3D(basis*Basis.from_scale(Vector3(0.078,base.distance_to(top)+0.14,0.08)),(base+top)*0.5))
		if i>0:
			for height: float in [0.0,0.29]:
				var last := previous-Vector3.UP*height
				for j in range(1,21):
					var u := j/20.0
					var p := previous.lerp(top,u)-Vector3.UP*(height+0.19*sin(u*PI))
					_line(last,p)
					if j%2==0:
						_line(p-Vector3(0.04,0.055,0),p+Vector3(0.04,0.055,0))
						_line(p-Vector3(-0.04,0.055,0),p+Vector3(-0.04,0.055,0))
					last = p
		previous = top
