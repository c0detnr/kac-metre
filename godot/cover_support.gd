extends Node3D

signal broken(at: Vector3, material: String)
signal detached
const WIDTH := 4
const COUNT := 20
var cells: Array[StaticBody3D] = []
var slots: Array[Transform3D] = []
var kind: String
var wall: MultiMesh
var falling: Array[StaticBody3D] = []
static var mark_texture: ImageTexture


func setup(batch: MultiMesh, material: String) -> void:
	wall = batch
	kind = material
	set_physics_process(false)


func attach(body: StaticBody3D) -> void:
	body.set_meta("cell",cells.size())
	cells.append(body)
	slots.append(body.transform)
	add_child(body)


func damage(body: StaticBody3D, at: Vector3, normal: Vector3) -> void:
	var cell: int = body.get_meta("cell")
	if cells[cell] != body:
		return
	var hp := int(body.get_meta("health"))-1
	body.set_meta("health",hp)
	if hp>0:
		if not normal.is_zero_approx():
			_mark(body,at,normal)
		return
	_remove(cell)
	if kind=="cloth":
		_slump()
	else:
		_detach()


func _remove(i: int) -> void:
	var body := cells[i]
	cells[i] = null
	falling.erase(body)
	wall.set_instance_transform(body.get_meta("bag"),Transform3D(Basis.IDENTITY,Vector3.DOWN*50))
	body.collision_layer = 0
	broken.emit(body.global_position,kind)
	body.queue_free()


func _slump() -> void:
	for i in range(WIDTH,COUNT):
		var below := i-WIDTH
		if cells[i]==null or cells[below]!=null:
			continue
		var col := i%WIDTH
		if col>0 and col<WIDTH-1 and cells[i-1] and cells[i+1] and cells[below-1] and cells[below+1]:
			continue
		var block := cells[i]
		cells[below] = block
		cells[i] = null
		block.set_meta("cell",below)
		if not falling.has(block):
			falling.append(block)
	if not falling.is_empty():
		set_physics_process(true)


func _physics_process(delta: float) -> void:
	for i in range(falling.size()-1,-1,-1):
		var body := falling[i]
		var target := slots[int(body.get_meta("cell"))]
		var speed := float(body.get_meta("speed",0.0))+9.81*delta
		body.set_meta("speed",speed)
		body.position = body.position.move_toward(target.origin,speed*delta)
		var idx: int = body.get_meta("bag")
		var visual := wall.get_instance_transform(idx)
		visual.origin = body.position
		wall.set_instance_transform(idx,visual)
		if body.position==target.origin:
			body.set_meta("speed",0.0)
			falling.remove_at(i)
	if falling.is_empty():
		set_physics_process(false)
		_slump()


# Flood from the bottom row. Horizontal ties can bridge a missing plank.
func _detach() -> void:
	var connected := {}
	var stack: Array[int] = []
	for i in WIDTH:
		if cells[i]:
			stack.append(i)
	while not stack.is_empty():
		var i := stack.pop_back() as int
		if connected.has(i):
			continue
		connected[i] = true
		for j: int in [i-WIDTH,i+WIDTH,i-1,i+1]:
			if j<0 or j>=COUNT or not cells[j]:
				continue
			if abs(i-j)==1 and i/WIDTH!=j/WIDTH:
				continue
			stack.append(j)
	for i in COUNT:
		if cells[i] and not connected.has(i):
			_remove(i)
	if connected.is_empty():
		detached.emit()


func _mark(body: StaticBody3D, at: Vector3, normal: Vector3) -> void:
	if not mark_texture:
		var img := Image.create(64,64,false,Image.FORMAT_RGBA8)
		var rng := RandomNumberGenerator.new()
		rng.seed = 483
		for y in 64:
			for x in 64:
				var r := Vector2(x-32,y-32).length()/32.0+rng.randf_range(-0.11,0.11)
				var edge := smoothstep(0.21,0.35,r)
				var c := Color("0c0908").lerp(Color("ad9470"),edge)
				c.a = 1.0-smoothstep(0.33,0.85,r)
				img.set_pixel(x,y,c)
		img.generate_mipmaps()
		mark_texture = ImageTexture.create_from_image(img)
	var decal := Decal.new()
	decal.texture_albedo = mark_texture
	decal.size = Vector3(0.103,0.26,0.103)
	decal.cull_mask = 1
	decal.upper_fade = 0.1
	decal.lower_fade = 0.1
	body.add_child(decal)
	decal.global_transform = Transform3D(Basis(Quaternion(Vector3.UP,normal.normalized())),at)
