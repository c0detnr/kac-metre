extends Node3D
## Visual-only debris for one broken cover block.
## Four capped MultiMeshes; the oldest pieces make room for new ones.

const GRAVITY := 9.8
const SETTLE_TIME := 0.7


class Bit:
	var pos: Vector3
	var vel: Vector3
	var turn := Basis.IDENTITY
	var axis := Vector3.UP
	var spin := 0.0
	var age := 0.0
	var life := 1.0
	var size := Vector3.ONE
	var color := Color.WHITE
	var settling := false
	var settled := 0.0


class Pool:
	var rubble := MultiMesh.new()
	var cursor := 0
	var bits: Array[Bit] = []
	var multi: MultiMesh
	var limit := 0
	var drag := 0.0
	var bounce := 0.0


var splinters: Pool
var terrain: Node3D
var clods: Pool
var scraps: Pool
var shards: Pool
var pools: Array[Pool] = []


func _ready() -> void:
	top_level = true
	global_transform = Transform3D.IDENTITY
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF

	splinters = _pool(_splinter_mesh(), _material(0.9, 0.0), 80, 0.3, 0.3)
	var lump := SphereMesh.new()
	lump.radius = 0.5
	lump.height = 1.0
	lump.radial_segments = 7
	lump.rings = 3
	clods = _pool(lump, _material(1.0, 0.0), 80, 0.2, 0.14)
	scraps = _pool(_sheet_mesh(false), _material(1.0, 0.0), 40, 3.2, 0.0)
	shards = _pool(_sheet_mesh(true), _material(0.6, 0.6), 40, 0.15, 0.38)
	set_process(false)


func burst(at: Vector3, kind: String) -> void:
	match kind:
		"cloth":
			for i in 13:
				var width := randf_range(0.02, 0.06)
				_spawn(clods, at, Vector3(width, width * randf_range(0.55, 0.8), width * randf_range(0.7, 1.2)),
						Color("5f4a34"), 1.1)
			for i in 6:
				_spawn(scraps, at, Vector3(randf_range(0.07, 0.17), randf_range(0.015, 0.035), randf_range(0.05, 0.12)),
						Color("9c8a69"), 2.0)
		"timber":
			for i in 14:
				_spawn_splinter(at, 0.06, 0.24)
		"iron":
			for i in 7:
				_spawn(shards, at, Vector3(randf_range(0.05, 0.13), randf_range(0.015, 0.045), randf_range(0.04, 0.1)),
						Color("85614c"), 1.6)
			# Iron blocks are sheet metal over a timber core.
			for i in 5:
				_spawn_splinter(at, 0.05, 0.14)
		_:
			push_warning("debris_fx: unknown kind '%s'" % kind)
			return
	set_process(true)


func _spawn_splinter(at: Vector3, shortest: float, longest: float) -> void:
	_spawn(splinters, at, Vector3(randf_range(0.012, 0.032), randf_range(0.007, 0.018), randf_range(shortest, longest)),
			Color("a58a68"), 1.5)


func _spawn(pool: Pool, at: Vector3, size: Vector3, tint: Color, speed: float) -> void:
	var bit := Bit.new()
	var offset := Vector3(randf_range(-0.3, 0.3), randf_range(-0.08, 0.08), randf_range(-0.14, 0.14))
	bit.size = size
	bit.axis = _direction()
	bit.turn = Basis(_direction(), randf() * TAU)
	bit.spin = randf_range(4.0, 14.0)
	bit.pos = at + offset
	bit.pos.y = maxf(bit.pos.y, _clearance(bit))
	var out := Vector3(offset.x, 0.0, offset.z * 2.0) * 2.0 + _direction() * 0.6
	bit.vel = out * speed + Vector3.UP * randf_range(0.5, 1.5) * speed
	bit.life = randf_range(6.0, 9.0)
	bit.color = tint.darkened(randf() * 0.35)
	if pool.bits.size() >= pool.limit:
		pool.bits.pop_front()
	pool.bits.append(bit)


func _process(delta: float) -> void:
	var step := minf(delta, 0.05)
	var active := false
	for pool in pools:
		_advance(pool, step)
		_draw_pool(pool)
		active = active or not pool.bits.is_empty()
	if not active:
		set_process(false)


func _advance(pool: Pool, step: float) -> void:
	for i in range(pool.bits.size() - 1, -1, -1):
		var bit := pool.bits[i]
		bit.age += step
		if bit.age >= bit.life:
			if bit.settling:
				var pieces := pool.rubble
				pieces.set_instance_transform(pool.cursor,Transform3D(bit.turn*Basis.from_scale(bit.size),bit.pos))
				pieces.set_instance_color(pool.cursor,bit.color)
				pool.cursor = (pool.cursor+1)%pieces.instance_count
				pieces.visible_instance_count = mini(pieces.visible_instance_count+1,pieces.instance_count)
			pool.bits.remove_at(i)
			continue
		if bit.settling:
			if bit.settled < SETTLE_TIME:
				_settle(bit, step)
			continue
		bit.vel.y -= GRAVITY * step
		bit.vel *= exp(-pool.drag * step)
		bit.pos += bit.vel * step
		bit.turn = (Basis(bit.axis, bit.spin * step) * bit.turn).orthonormalized()
		var floor_y := _clearance(bit)
		if bit.pos.y > floor_y:
			continue
		bit.pos.y = floor_y
		if bit.vel.y >= 0.0:
			continue
		if pool.bounce > 0.0 and bit.vel.y < -0.8:
			bit.vel = Vector3(bit.vel.x * 0.55, -bit.vel.y * pool.bounce, bit.vel.z * 0.55)
			bit.axis = (bit.axis + _direction() * 0.7).normalized()
			bit.spin *= 0.6
		else:
			bit.settling = true


## Tips the piece onto its nearest flat side while it slides to a stop.
func _settle(bit: Bit, step: float) -> void:
	bit.settled += step
	var face := bit.turn.y if bit.turn.y.y >= 0.0 else -bit.turn.y
	var flat := (Basis(Quaternion(face, Vector3.UP)) * bit.turn).orthonormalized()
	bit.turn = bit.turn.slerp(flat, 1.0 - exp(-12.0 * step)).orthonormalized()
	bit.vel *= exp(-9.0 * step)
	bit.pos += Vector3(bit.vel.x, 0.0, bit.vel.z) * step
	bit.pos.y = _clearance(bit)


## Height of the centre at which the rotated piece just touches the ground.
func _clearance(bit: Bit) -> float:
	return terrain.elevation(bit.pos.x,bit.pos.z) + 0.5 * (absf(bit.turn.x.y) * bit.size.x + absf(bit.turn.y.y) * bit.size.y
			+ absf(bit.turn.z.y) * bit.size.z) + 0.001


func _draw_pool(pool: Pool) -> void:
	for i in pool.bits.size():
		var bit := pool.bits[i]
		pool.multi.set_instance_transform(i, Transform3D(bit.turn * Basis.from_scale(bit.size), bit.pos))
		pool.multi.set_instance_color(i, bit.color)
	pool.multi.visible_instance_count = pool.bits.size()


func _pool(mesh: Mesh, material: Material, limit: int, drag: float, bounce: float) -> Pool:
	var pool := Pool.new()
	pool.limit = limit
	pool.drag = drag
	pool.bounce = bounce
	pool.multi = MultiMesh.new()
	pool.multi.transform_format = MultiMesh.TRANSFORM_3D
	pool.multi.use_colors = true
	pool.multi.mesh = mesh
	pool.multi.instance_count = limit
	pool.multi.visible_instance_count = 0
	var node := MultiMeshInstance3D.new()
	node.multimesh = pool.multi
	node.material_override = material
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	# Fixed bounds: never culled by mistake, never recomputed per frame.
	node.custom_aabb = AABB(Vector3.ONE * -2000.0, Vector3.ONE * 4000.0)
	add_child(node)
	# Settled pieces share a fixed-size ring, without per-frame simulation.
	pool.rubble.transform_format = MultiMesh.TRANSFORM_3D
	pool.rubble.use_colors = true
	pool.rubble.mesh = mesh
	pool.rubble.instance_count = limit*3
	pool.rubble.visible_instance_count = 0
	var ground := MultiMeshInstance3D.new()
	ground.multimesh = pool.rubble
	ground.material_override = material
	ground.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(ground)
	pools.append(pool)
	return pool


func _material(roughness: float, metallic: float) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.vertex_color_is_srgb = true
	mat.roughness = roughness
	mat.metallic = metallic
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	return mat


## Unit-sized sliver along Z with two uneven, pointed ends.
func _splinter_mesh() -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	tool.set_smooth_group(-1)
	var corners: Array[Vector2] = [Vector2(-0.5, -0.5), Vector2(0.5, -0.4), Vector2(0.4, 0.5), Vector2(-0.45, 0.35)]
	var back: Array[float] = [-0.36, -0.2, -0.3, -0.12]
	var front: Array[float] = [0.18, 0.34, 0.1, 0.28]
	var back_tip := Vector3(-0.25, -0.2, -0.5)
	var front_tip := Vector3(0.3, 0.1, 0.5)
	for i in 4:
		var j := (i + 1) % 4
		var a := Vector3(corners[i].x, corners[i].y, back[i])
		var b := Vector3(corners[j].x, corners[j].y, back[j])
		var c := Vector3(corners[j].x, corners[j].y, front[j])
		var d := Vector3(corners[i].x, corners[i].y, front[i])
		_triangle(tool, a, c, b)
		_triangle(tool, a, d, c)
		_triangle(tool, a, b, back_tip)
		_triangle(tool, c, d, front_tip)
	tool.generate_normals()
	return tool.commit()


## Unit-sized ragged sheet: a creased metal plate or a rumpled piece of cloth.
func _sheet_mesh(metal: bool) -> ArrayMesh:
	var rng := RandomNumberGenerator.new()
	rng.seed = 416
	var cells := 4
	var points: Array[Vector3] = []
	for row in cells + 1:
		for col in cells + 1:
			var x := float(col) / cells - 0.5
			var z := float(row) / cells - 0.5
			var y := 0.0
			if metal:
				y = absf(x + z * 0.35) * 1.3 - 0.45
			else:
				y = sin(x * 7.0 + z * 3.0) * 0.28 + cos(z * 8.0) * 0.18
			# Tear the outline inwards, so the piece stays inside its unit box.
			if col == 0 or col == cells:
				x *= rng.randf_range(0.6, 1.0)
			if row == 0 or row == cells:
				z *= rng.randf_range(0.6, 1.0)
			points.append(Vector3(x, clampf(y, -0.5, 0.5), z))
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	tool.set_smooth_group(-1 if metal else 0)
	for row in cells:
		for col in cells:
			var i := row * (cells + 1) + col
			var below := i + cells + 1
			_triangle(tool, points[i], points[i + 1], points[below + 1])
			_triangle(tool, points[i], points[below + 1], points[below])
	tool.generate_normals()
	return tool.commit()


func _triangle(tool: SurfaceTool, a: Vector3, b: Vector3, c: Vector3) -> void:
	tool.add_vertex(a)
	tool.add_vertex(b)
	tool.add_vertex(c)


func _direction() -> Vector3:
	var height := randf_range(-1.0, 1.0)
	var angle := randf() * TAU
	var radius := sqrt(1.0 - height * height)
	return Vector3(cos(angle) * radius, height, sin(angle) * radius)
