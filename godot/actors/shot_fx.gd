extends Node3D
## Visual-only shot effects. All arguments are in global coordinates.
## Everything is drawn from three capped MultiMeshes, one flash and one light.

const GRAVITY := 9.8
const FLASH_TIME := 0.045
const LIGHT_ENERGY := 1.4
const MAX_CASINGS := 48
const MAX_CHIPS := 64
const MAX_PUFFS := 64
const CASING_RADIUS := 0.0048


class Bit:
	var pos: Vector3
	var vel: Vector3
	var turn := Basis.IDENTITY
	var axis := Vector3.UP
	var spin := 0.0
	var age := 0.0
	var life := 1.0
	var size := Vector3.ONE
	var grow := 0.0
	var color := Color.WHITE
	var resting := false


var casings: Array[Bit] = []
var chips: Array[Bit] = []
var puffs: Array[Bit] = []
var casing_mesh: MultiMesh
var chip_mesh: MultiMesh
var puff_mesh: MultiMesh
var flash: Node3D
var flash_material: StandardMaterial3D
var light: OmniLight3D
var flash_left := 0.0
var flash_fresh := false


func _ready() -> void:
	top_level = true
	global_transform = Transform3D.IDENTITY
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	var soft := _soft_texture()

	var shell := CylinderMesh.new()
	shell.top_radius = 0.0038
	shell.bottom_radius = CASING_RADIUS
	shell.height = 0.045
	shell.radial_segments = 10
	shell.rings = 0
	var brass := StandardMaterial3D.new()
	brass.albedo_color = Color("c99a45")
	brass.metallic = 0.7
	brass.roughness = 0.35
	shell.material = brass
	casing_mesh = _batch(shell, MAX_CASINGS)

	var chip := BoxMesh.new()
	chip.size = Vector3.ONE
	var grit := StandardMaterial3D.new()
	grit.vertex_color_use_as_albedo = true
	grit.vertex_color_is_srgb = true
	grit.roughness = 1.0
	chip.material = grit
	chip_mesh = _batch(chip, MAX_CHIPS)

	var puff := QuadMesh.new()
	puff.size = Vector2.ONE
	var haze := StandardMaterial3D.new()
	haze.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	haze.shading_mode = BaseMaterial3D.SHADING_MODE_PER_VERTEX
	haze.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
	haze.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	haze.billboard_keep_scale = true
	haze.vertex_color_use_as_albedo = true
	haze.vertex_color_is_srgb = true
	haze.albedo_texture = soft
	puff.material = haze
	puff_mesh = _batch(puff, MAX_PUFFS)

	_build_flash(soft)
	set_process(false)


func shoot(muzzle: Vector3, ejector: Vector3, forward: Vector3, right: Vector3) -> void:
	var ahead := forward.normalized()
	var side := right.normalized()

	var up := Vector3.UP if absf(ahead.y) < 0.95 else Vector3.RIGHT
	flash.transform = Transform3D(
		Basis.looking_at(ahead, up).rotated(ahead, randf() * TAU).scaled(Vector3.ONE * randf_range(0.8, 1.1)),
		muzzle)
	light.position = muzzle + ahead * 0.08
	flash_left = FLASH_TIME
	flash_fresh = true
	_show_flash()

	for i in 2:
		var smoke := Bit.new()
		smoke.pos = muzzle + ahead * (0.03 + i * 0.05)
		smoke.vel = ahead * randf_range(0.7, 1.4) + Vector3.UP * 0.15 + _scatter(0.12)
		smoke.life = randf_range(0.25, 0.4)
		smoke.size = Vector3.ONE * 0.045
		smoke.grow = 0.1
		smoke.color = Color(0.72, 0.72, 0.7, 0.12)
		_add(puffs, smoke, MAX_PUFFS)

	var shell := Bit.new()
	shell.pos = ejector
	shell.vel = side * randf_range(2.1, 2.9) + Vector3.UP * randf_range(1.0, 1.6) \
			- ahead * randf_range(0.2, 0.7)
	shell.turn = Basis(Quaternion(Vector3.UP, ahead))
	shell.axis = (Vector3.UP + _scatter(0.5)).normalized()
	shell.spin = randf_range(18.0, 32.0)
	shell.life = randf_range(3.2, 4.0)
	_add(casings, shell, MAX_CASINGS)
	set_process(true)


func impact(point: Vector3, normal: Vector3, wood: bool) -> void:
	var out := normal.normalized()
	for i in (3 if wood else 5):
		var dust := Bit.new()
		dust.pos = point + out * 0.03
		dust.vel = out * randf_range(0.4, 1.0 if wood else 1.9) + _scatter(0.35)
		dust.life = randf_range(0.35, 0.7)
		dust.size = Vector3.ONE * (0.05 if wood else 0.08)
		dust.grow = 0.14 if wood else 0.3
		dust.color = Color("b89a70") if wood else Color("80694e")
		dust.color.a = 0.25 if wood else 0.34
		_add(puffs, dust, MAX_PUFFS)
	for i in (7 if wood else 6):
		var chip := Bit.new()
		chip.pos = point + out * 0.01
		chip.vel = out * randf_range(1.0, 2.6) + _scatter(0.9)
		chip.axis = (Vector3.RIGHT + _scatter(1.0)).normalized()
		chip.turn = Basis(chip.axis, randf() * TAU)
		chip.spin = randf_range(8.0, 24.0)
		chip.life = randf_range(0.5, 0.9)
		if wood:
			chip.size = Vector3(0.004, 0.003, randf_range(0.015, 0.035))
			chip.color = Color("c39a62").darkened(randf() * 0.35)
		else:
			chip.size = Vector3.ONE * randf_range(0.005, 0.013)
			chip.color = Color("594631").darkened(randf() * 0.3)
		_add(chips, chip, MAX_CHIPS)
	set_process(true)


func _process(delta: float) -> void:
	var step := minf(delta, 0.05)
	# Always leave a new flash up for one rendered frame, even at low fps.
	if flash_fresh:
		flash_fresh = false
	elif flash_left > 0.0:
		flash_left = maxf(flash_left - step, 0.0)
		_show_flash()
	_advance(casings, step, CASING_RADIUS, true)
	_advance(chips, step, 0.003, false)
	_advance_puffs(step)
	_draw_solid(casings, casing_mesh)
	_draw_solid(chips, chip_mesh)
	_draw_puffs()
	if flash_left <= 0.0 and casings.is_empty() and chips.is_empty() and puffs.is_empty():
		set_process(false)


func _advance(bits: Array[Bit], step: float, floor_y: float, bounce: bool) -> void:
	for i in range(bits.size() - 1, -1, -1):
		var bit := bits[i]
		bit.age += step
		if bit.age >= bit.life:
			bits.remove_at(i)
			continue
		if bit.resting:
			continue
		bit.vel.y -= GRAVITY * step
		bit.pos += bit.vel * step
		bit.turn = (Basis(bit.axis, bit.spin * step) * bit.turn).orthonormalized()
		if bit.pos.y > floor_y or bit.vel.y >= 0.0:
			continue
		bit.pos.y = floor_y
		if bounce and bit.vel.y < -0.9:
			bit.vel = Vector3(bit.vel.x * 0.5, -bit.vel.y * 0.3, bit.vel.z * 0.5)
			bit.axis = (bit.axis + _scatter(0.8)).normalized()
			bit.spin *= 0.6
		else:
			bit.resting = true
			if bounce:
				_lay_flat(bit)


func _advance_puffs(step: float) -> void:
	for i in range(puffs.size() - 1, -1, -1):
		var bit := puffs[i]
		bit.age += step
		if bit.age >= bit.life:
			puffs.remove_at(i)
			continue
		bit.vel *= exp(-4.0 * step)
		bit.pos += bit.vel * step


func _lay_flat(bit: Bit) -> void:
	var along := Vector3(bit.turn.y.x, 0.0, bit.turn.y.z)
	if along.length_squared() < 0.0001:
		along = Vector3.RIGHT
	bit.turn = Basis(Quaternion(Vector3.UP, along.normalized()))


func _draw_solid(bits: Array[Bit], mesh: MultiMesh) -> void:
	for i in bits.size():
		var bit := bits[i]
		var fade := clampf((bit.life - bit.age) / 0.2, 0.01, 1.0)
		mesh.set_instance_transform(i, Transform3D(bit.turn * Basis.from_scale(bit.size * fade), bit.pos))
		mesh.set_instance_color(i, bit.color)
	mesh.visible_instance_count = bits.size()


func _draw_puffs() -> void:
	for i in puffs.size():
		var bit := puffs[i]
		var t := bit.age / bit.life
		var width := bit.size.x + bit.grow * sqrt(t)
		var tint := bit.color
		tint.a *= (1.0 - t) * (1.0 - t)
		puff_mesh.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * width), bit.pos))
		puff_mesh.set_instance_color(i, tint)
	puff_mesh.visible_instance_count = puffs.size()


func _show_flash() -> void:
	var power := flash_left / FLASH_TIME
	flash.visible = power > 0.0
	light.visible = power > 0.0
	light.light_energy = LIGHT_ENERGY * power
	flash_material.albedo_color.a = 0.75 * power


func _build_flash(soft: Texture2D) -> void:
	flash_material = StandardMaterial3D.new()
	flash_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	flash_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	flash_material.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	flash_material.cull_mode = BaseMaterial3D.CULL_DISABLED
	flash_material.albedo_texture = soft
	flash_material.albedo_color = Color(1.0, 0.68, 0.32, 0.75)
	flash = Node3D.new()
	add_child(flash)

	# Two crossed tongues along the barrel, readable from the side. The star
	# facing the shooter stays under 9 cm so the sight picture is kept.
	for i in 2:
		var tongue := QuadMesh.new()
		tongue.orientation = PlaneMesh.FACE_Y
		tongue.size = Vector2(0.045, 0.16)
		tongue.center_offset = Vector3(0, 0, -0.06)
		_flash_part(tongue, Vector3(0, 0, i * PI * 0.5))
	for i in 3:
		var ray := QuadMesh.new()
		ray.size = Vector2(0.08, 0.024)
		_flash_part(ray, Vector3(0, 0, i * PI / 3.0))

	light = OmniLight3D.new()
	light.light_color = Color(1.0, 0.72, 0.42)
	light.omni_range = 3.5
	light.shadow_enabled = false
	light.visible = false
	add_child(light)
	flash.visible = false


func _flash_part(mesh: Mesh, angles: Vector3) -> void:
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.material_override = flash_material
	node.rotation = angles
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	flash.add_child(node)


func _batch(mesh: Mesh, count: int) -> MultiMesh:
	var multi := MultiMesh.new()
	multi.transform_format = MultiMesh.TRANSFORM_3D
	multi.use_colors = true
	multi.mesh = mesh
	multi.instance_count = count
	multi.visible_instance_count = 0
	var node := MultiMeshInstance3D.new()
	node.multimesh = multi
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	# Fixed bounds: never culled by mistake, never recomputed per frame.
	node.custom_aabb = AABB(Vector3.ONE * -2000.0, Vector3.ONE * 4000.0)
	add_child(node)
	return multi


func _soft_texture() -> GradientTexture2D:
	var ramp := Gradient.new()
	ramp.offsets = PackedFloat32Array([0.0, 0.45, 1.0])
	ramp.colors = PackedColorArray([Color.WHITE, Color(1, 1, 1, 0.45), Color(1, 1, 1, 0)])
	var texture := GradientTexture2D.new()
	texture.gradient = ramp
	texture.width = 64
	texture.height = 64
	texture.fill = GradientTexture2D.FILL_RADIAL
	texture.fill_from = Vector2(0.5, 0.5)
	texture.fill_to = Vector2(0.5, 0.0)
	return texture


func _add(bits: Array[Bit], bit: Bit, limit: int) -> void:
	if bits.size() >= limit:
		bits.pop_front()
	bits.append(bit)


func _scatter(amount: float) -> Vector3:
	return Vector3(randf_range(-1, 1), randf_range(-1, 1), randf_range(-1, 1)) * amount
