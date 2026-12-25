extends Node3D
## Static ground litter for the clearing: twigs, leaves, stones, slats, brass.
## Purely visual, one MultiMesh per silhouette. Call build(terrain) once.

const SEED := 7741
const X_MIN := -12.0
const X_MAX := 12.0
const Z_MIN := -25.0
const Z_MAX := 3.0
const EDGE := 0.35
## Matches the dense part of terrain.gd's grid, so props sit on the drawn
## triangles rather than on the smooth height function between them.
const CELL := 0.2
## Firing positions from forest.gd; sandbags stand one meter ahead of each.
const STATIONS: Array[Vector3] = [
	Vector3(-5, 0, -1), Vector3(0, 0, 0), Vector3(5, 0, 1),
	Vector3(-5, 0, -8), Vector3(0, 0, -6), Vector3(5, 0, -7)
]

const TWIG_COLORS: Array[Color] = [
	Color("2e2721"), Color("3a3028"), Color("443a30"), Color("38342e")]
const LEAF_COLORS: Array[Color] = [
	Color("44351f"), Color("37291c"), Color("4c3f28"), Color("3d3a26"), Color("452f20")]
const STONE_COLORS: Array[Color] = [
	Color("45433e"), Color("383631"), Color("4e4a42"), Color("413b34")]
const SLAT_COLORS: Array[Color] = [Color("504e49"), Color("45433e"), Color("565149")]
const BRASS_COLORS: Array[Color] = [Color("594a2b"), Color("4b3f28"), Color("625131")]

var _rng := RandomNumberGenerator.new()
var _heights := PackedFloat32Array()
var _columns := 0
var _rows := 0
var _pose := Transform3D.IDENTITY


func build(terrain: Node3D) -> void:
	_rng.seed = SEED
	_sample_ground(terrain)
	var solid := _material(false)
	var thin := _material(true)

	var twigs: Array[Mesh] = []
	for i in 5:
		twigs.append(_twig(solid))
	var leaves: Array[Mesh] = []
	for i in 4:
		leaves.append(_leaf(thin))
	var stones: Array[Mesh] = []
	for i in 4:
		stones.append(_stone(solid))
	var slats: Array[Mesh] = []
	for i in 3:
		slats.append(_slat(solid))
	var brass: Array[Mesh] = [_casing(solid)]

	var litter := _centers(26)
	var rubble := _centers(20)
	# Stones also gather along the verges of the track.
	for i in 12:
		var z := _rng.randf_range(Z_MIN + 1.0, Z_MAX - 1.0)
		var middle: float = terrain.road(z)
		var side := -1.0 if _rng.randf() < 0.5 else 1.0
		rubble.append(Vector2(middle + side * _rng.randf_range(1.3, 1.9), z))
	var firing: Array[Vector2] = []
	for p in STATIONS:
		firing.append(Vector2(p.x + 0.6, p.z + 0.1))

	_scatter(terrain, twigs, 460, Vector2(0.12, 0.42), Vector2(0.5, 0.14),
		0.045, 0.0, TWIG_COLORS, litter, 0.9, 0.5, 0.25)
	_scatter(terrain, leaves, 1400, Vector2(0.035, 0.08), Vector2(0.5, 0.25),
		0.07, 0.003, LEAF_COLORS, litter, 0.8, 0.6, 0.3)
	_scatter(terrain, stones, 850, Vector2(0.012, 0.045), Vector2(0.9, 0.9),
		0.25, 0.0, STONE_COLORS, rubble, 0.6, 0.55, 0.7, 0.15)
	_scatter(terrain, slats, 15, Vector2(0.28, 0.6), Vector2(0.5, 0.09),
		0.035, 0.0, SLAT_COLORS, _centers(6), 0.7, 0.7, 0.0)
	_scatter(terrain, brass, 44, Vector2(0.036, 0.046), Vector2(0.5, 0.13),
		0.09, 0.0, BRASS_COLORS, firing, 0.38, 0.9, 0.6)
	_heights.clear()


func _material(double_sided: bool) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	material.vertex_color_is_srgb = true
	material.roughness = 1.0
	material.metallic_specular = 0.12
	if double_sided:
		material.cull_mode = BaseMaterial3D.CULL_DISABLED
	return material


# --- Placement ---

func _sample_ground(terrain: Node3D) -> void:
	_columns = roundi((X_MAX - X_MIN) / CELL) + 1
	_rows = roundi((Z_MAX - Z_MIN) / CELL) + 1
	_heights.resize(_columns * _rows)
	for j in _rows:
		for i in _columns:
			var h: float = terrain.elevation(X_MIN + i * CELL, Z_MIN + j * CELL)
			_heights[j * _columns + i] = h


## Height of the rendered terrain triangle under a point.
func _ground(x: float, z: float) -> float:
	var gx := (x - X_MIN) / CELL
	var gz := (z - Z_MIN) / CELL
	var i := clampi(floori(gx), 0, _columns - 2)
	var j := clampi(floori(gz), 0, _rows - 2)
	var u := gx - i
	var v := gz - j
	var n := j * _columns + i
	var h00 := _heights[n]
	var h11 := _heights[n + _columns + 1]
	if u >= v:
		var h10 := _heights[n + 1]
		return h00 + u * (h10 - h00) + v * (h11 - h10)
	var h01 := _heights[n + _columns]
	return h00 + v * (h01 - h00) + u * (h11 - h01)


## Lays a footprint on the ground and lowers it until no sample floats.
## Fails where the ground is too uneven for the prop to lie convincingly.
func _settle(at: Vector2, yaw: float, half: Vector2, tolerance: float) -> bool:
	var along := Vector2(cos(yaw), sin(yaw))
	var across := Vector2(-along.y, along.x)
	var a := at - along * half.x
	var b := at + along * half.x
	var c := at - across * half.y
	var d := at + across * half.y
	var rise_x := (_ground(b.x, b.y) - _ground(a.x, a.y)) / (2.0 * half.x)
	var rise_z := (_ground(d.x, d.y) - _ground(c.x, c.y)) / (2.0 * half.y)
	var middle := _ground(at.x, at.y)
	var highest := 0.0
	var lowest := 0.0
	for i in 5:
		var s := (i - 2) * 0.5 * half.x
		for k in 3:
			var t := (k - 1) * half.y
			var q := at + along * s + across * t
			var gap := middle + rise_x * s + rise_z * t - _ground(q.x, q.y)
			highest = maxf(highest, gap)
			lowest = minf(lowest, gap)
	if highest - lowest > tolerance:
		return false
	var x_axis := Vector3(along.x, rise_x, along.y).normalized()
	var y_axis := Vector3(across.x, rise_z, across.y).cross(x_axis).normalized()
	_pose = Transform3D(Basis(x_axis, y_axis, x_axis.cross(y_axis)),
		Vector3(at.x, middle - highest, at.y))
	return true


func _centers(count: int) -> Array[Vector2]:
	var points: Array[Vector2] = []
	for i in count:
		points.append(_random_spot())
	return points


func _random_spot() -> Vector2:
	return Vector2(_rng.randf_range(X_MIN + EDGE, X_MAX - EDGE),
		_rng.randf_range(Z_MIN + EDGE, Z_MAX - EDGE))


func _blocked(p: Vector2) -> bool:
	for s in STATIONS:
		if absf(p.x - s.x) < 1.65 and absf(p.y - s.z + 1.0) < 0.42:
			return true
	return false


## footprint and tolerance are relative to the prop's size; rut_keep is the
## share of props that survive in the wheel ruts.
func _scatter(terrain: Node3D, meshes: Array[Mesh], count: int, sizes: Vector2,
		footprint: Vector2, tolerance: float, lift: float, palette: Array[Color],
		centers: Array[Vector2], spread: float, clustered: float, rut_keep: float,
		tilt := 0.0) -> void:
	var poses: Array[Array] = []
	var tints: Array[PackedColorArray] = []
	for mesh in meshes:
		poses.append([])
		tints.append(PackedColorArray())
	var placed := 0
	for attempt in count * 10:
		if placed >= count:
			break
		var at := _random_spot()
		if _rng.randf() < clustered:
			at = centers[_rng.randi() % centers.size()] \
				+ Vector2(_rng.randfn(0.0, spread), _rng.randfn(0.0, spread))
		if at.x < X_MIN + EDGE or at.x > X_MAX - EDGE \
				or at.y < Z_MIN + EDGE or at.y > Z_MAX - EDGE or _blocked(at):
			continue
		var middle: float = terrain.road(at.y)
		if absf(absf(at.x - middle) - 0.82) < 0.32 and _rng.randf() > rut_keep:
			continue
		# Biased toward the small end: large pieces should be the exception.
		var size := lerpf(sizes.x, sizes.y, pow(_rng.randf(), 1.7))
		if not _settle(at, _rng.randf() * TAU, footprint * size, tolerance * size):
			continue
		var frame := _pose.basis
		if tilt > 0.0:
			frame = frame * Basis(Vector3.RIGHT, _rng.randf_range(-tilt, tilt)) \
				* Basis(Vector3.BACK, _rng.randf_range(-tilt, tilt))
		var shape := Vector3(1.0, _rng.randf_range(0.8, 1.0), _rng.randf_range(0.72, 1.0)) * size
		var pick := _rng.randi() % meshes.size()
		poses[pick].append(Transform3D(frame * Basis.from_scale(shape),
			_pose.origin + frame.y * lift))
		var tint := palette[_rng.randi() % palette.size()].lerp(
			palette[_rng.randi() % palette.size()], _rng.randf())
		var shade := _rng.randf_range(0.82, 1.08)
		tints[pick].append(Color(tint.r * shade, tint.g * shade, tint.b * shade))
		placed += 1

	for m in meshes.size():
		if poses[m].is_empty():
			continue
		var batch := MultiMesh.new()
		batch.transform_format = MultiMesh.TRANSFORM_3D
		batch.use_colors = true
		batch.mesh = meshes[m]
		batch.instance_count = poses[m].size()
		for i in poses[m].size():
			batch.set_instance_transform(i, poses[m][i])
			batch.set_instance_color(i, tints[m][i])
		var node := MultiMeshInstance3D.new()
		node.multimesh = batch
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(node)


# --- Silhouettes: about one unit long on X, resting on y = 0 ---

func _begin() -> SurfaceTool:
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	return surface


func _finish(surface: SurfaceTool, material: Material) -> Mesh:
	var mesh := surface.commit()
	mesh.surface_set_material(0, material)
	return mesh


func _gray(value: float) -> Color:
	return Color(value, value, value)


## Flat-shaded triangle, wound so that its front faces `outward`.
func _tri(surface: SurfaceTool, a: Vector3, b: Vector3, c: Vector3,
		outward: Vector3, color: Color) -> void:
	var normal := (c - a).cross(b - a)
	if normal.length_squared() < 1e-14:
		return
	normal = normal.normalized()
	var second := b
	var third := c
	if normal.dot(outward) < 0.0:
		normal = -normal
		second = c
		third = b
	for corner: Vector3 in [a, second, third]:
		surface.set_color(color)
		surface.set_normal(normal)
		surface.add_vertex(corner)


func _tube(surface: SurfaceTool, points: Array[Vector3], radii: Array[float],
		sides: int, jag: float, body: float, ends: float) -> void:
	var rings: Array[PackedVector3Array] = []
	var last := points.size() - 1
	for i in points.size():
		var direction := (points[mini(i + 1, last)] - points[maxi(i - 1, 0)]).normalized()
		var side := direction.cross(Vector3.UP).normalized()
		var up := side.cross(direction)
		var ring := PackedVector3Array()
		for k in sides:
			var angle := TAU * (k + 0.5) / sides
			ring.append(points[i] + (side * cos(angle) + up * sin(angle)) * radii[i])
		rings.append(ring)
	for i in last:
		var core := (points[i] + points[i + 1]) * 0.5
		var color := _gray(body * _rng.randf_range(0.9, 1.05))
		for k in sides:
			var n := (k + 1) % sides
			var a := rings[i][k]
			var b := rings[i][n]
			var c := rings[i + 1][n]
			var d := rings[i + 1][k]
			var outward := (a + b + c + d) * 0.25 - core
			_tri(surface, a, b, c, outward, color)
			_tri(surface, a, c, d, outward, color)
	for tip: int in [0, last]:
		var away := (points[tip] - points[1 if tip == 0 else last - 1]).normalized()
		var point := points[tip] + away * radii[tip] * jag * _rng.randf_range(0.5, 1.5)
		for k in sides:
			_tri(surface, rings[tip][k], rings[tip][(k + 1) % sides], point, away, _gray(ends))


func _twig(material: Material) -> Mesh:
	var surface := _begin()
	var points: Array[Vector3] = []
	var radii: Array[float] = []
	var thick := _rng.randf_range(0.014, 0.022)
	var bend := _rng.randf_range(-0.09, 0.09)
	for i in 5:
		var t := i / 4.0
		var radius := thick * lerpf(1.0, 0.5, t)
		points.append(Vector3(t - 0.5 + (_rng.randf_range(-0.06, 0.06) if i % 4 else 0.0),
			radius * _rng.randf_range(0.35, 0.8),
			bend * sin(t * PI) + _rng.randf_range(-0.025, 0.025)))
		radii.append(radius)
	_tube(surface, points, radii, 4, 1.4, 0.95, 1.12)
	var side := -1.0 if _rng.randf() < 0.5 else 1.0
	for i in _rng.randi_range(0, 2):
		var joint := i + 1 + _rng.randi_range(0, 1)
		var radius := radii[joint] * 0.62
		var reach := _rng.randf_range(0.07, 0.2)
		var start := points[joint]
		var middle := start + Vector3(reach * 0.55, 0, side * reach * 0.45)
		var end := start + Vector3(reach * _rng.randf_range(0.9, 1.3), 0, side * reach * 0.75)
		middle.y = radius * 0.7
		end.y = radius * 0.5
		var fork: Array[Vector3] = [start, middle, end]
		var taper: Array[float] = [radius, radius * 0.8, radius * 0.5]
		_tube(surface, fork, taper, 4, 1.4, 0.9, 1.08)
		side = -side
	return _finish(surface, material)


func _leaf(material: Material) -> Mesh:
	var surface := _begin()
	var steps := 5
	var width := _rng.randf_range(0.17, 0.27)
	var sweep := _rng.randf_range(-0.09, 0.09)
	var rib := PackedVector3Array()
	for i in steps + 1:
		var t := float(i) / steps
		rib.append(Vector3(t - 0.5, 0.025 * sin(t * PI), sweep * sin(t * PI)))
	for side: float in [-1.0, 1.0]:
		var curl := _rng.randf_range(0.02, 0.09)
		var edge := PackedVector3Array()
		for i in steps + 1:
			var t := float(i) / steps
			var out := width * pow(sin(t * PI), 0.8) if i > 0 and i < steps else 0.0
			out *= _rng.randf_range(0.6, 1.1)
			edge.append(rib[i] + Vector3(_rng.randf_range(-0.03, 0.03) if out > 0.0 else 0.0,
				curl * out / width, side * out))
		for i in steps:
			var color := _gray(_rng.randf_range(0.86, 1.06))
			_tri(surface, rib[i], rib[i + 1], edge[i + 1], Vector3.UP, color)
			_tri(surface, rib[i], edge[i + 1], edge[i], Vector3.UP, color)
	return _finish(surface, material)


## Open underneath; the skirt goes deep enough to stay buried when tilted.
func _stone(material: Material) -> Mesh:
	var surface := _begin()
	var sides := _rng.randi_range(5, 7)
	var base := PackedVector3Array()
	var top := PackedVector3Array()
	var squash := _rng.randf_range(0.65, 0.95)
	for k in sides:
		var angle := TAU * (k + _rng.randf_range(-0.28, 0.28)) / sides
		var spoke := Vector3(cos(angle), 0, sin(angle) * squash)
		base.append(spoke * _rng.randf_range(0.75, 1.0) + Vector3.DOWN * 0.45)
		top.append(spoke * _rng.randf_range(0.4, 0.72)
			+ Vector3.UP * _rng.randf_range(0.18, 0.5))
	var peak := Vector3(_rng.randf_range(-0.2, 0.2), _rng.randf_range(0.42, 0.58),
		_rng.randf_range(-0.15, 0.15))
	for k in sides:
		var n := (k + 1) % sides
		var outward := base[k] + base[n]
		outward.y = 0.0
		var color := _gray(_rng.randf_range(0.84, 1.04))
		_tri(surface, base[k], base[n], top[n], outward, color)
		_tri(surface, base[k], top[n], top[k], outward, color)
		_tri(surface, top[k], top[n], peak, Vector3.UP, _gray(_rng.randf_range(0.92, 1.08)))
	return _finish(surface, material)


## Four grain lines snapped at different lengths give the splintered ends.
func _slat(material: Material) -> Mesh:
	var surface := _begin()
	var width := _rng.randf_range(0.11, 0.17)
	var height := _rng.randf_range(0.022, 0.032)
	var down := Vector3.DOWN * (height + 0.02)
	var left := PackedVector3Array()
	var right := PackedVector3Array()
	for i in 4:
		var z := (i / 3.0 - 0.5) * width
		if i == 1 or i == 2:
			z += _rng.randf_range(-0.15, 0.15) * width
		left.append(Vector3(-0.5 + _rng.randf_range(0.0, 0.13), height, z))
		right.append(Vector3(0.5 - _rng.randf_range(0.0, 0.2), height, z))
	for i in 3:
		var color := _gray(_rng.randf_range(0.86, 1.04))
		_tri(surface, left[i], right[i], right[i + 1], Vector3.UP, color)
		_tri(surface, left[i], right[i + 1], left[i + 1], Vector3.UP, color)
		_wall(surface, left[i], left[i + 1], down, Vector3.LEFT)
		_wall(surface, right[i], right[i + 1], down, Vector3.RIGHT)
	_wall(surface, left[0], right[0], down, Vector3.FORWARD)
	_wall(surface, left[3], right[3], down, Vector3.BACK)
	return _finish(surface, material)


func _wall(surface: SurfaceTool, a: Vector3, b: Vector3, down: Vector3, outward: Vector3) -> void:
	_tri(surface, a, b, b + down, outward, _gray(0.78))
	_tri(surface, a, b + down, a + down, outward, _gray(0.78))


func _casing(material: Material) -> Mesh:
	var surface := _begin()
	var points: Array[Vector3] = []
	for x: float in [-0.5, 0.24, 0.34, 0.5]:
		points.append(Vector3(x, 0.09, 0))
	var radii: Array[float] = [0.125, 0.115, 0.08, 0.08]
	_tube(surface, points, radii, 6, 0.0, 1.0, 0.45)
	return _finish(surface, material)
