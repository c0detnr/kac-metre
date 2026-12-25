extends StaticBody3D

# Fuel drum prop. Origin is at the base; the warning symbol faces local +Z.
const HEIGHT := 0.9
const RADIUS := 0.31
const SIDES := 48
const SHADER := """
shader_type spatial;
uniform sampler2D grain : repeat_enable, filter_linear_mipmap;
uniform float charred = 0.0;

float flame(vec2 p, float aa) {
	float t = clamp(p.y, 0.0, 1.0);
	float width = 0.62 * sqrt(t) * pow(1.0 - t, 0.8);
	float side = abs(p.x - 0.13 * sin(t * 5.0) * t) - width;
	return (1.0 - smoothstep(-aa, aa, side)) * step(0.0, p.y) * step(p.y, 1.0);
}

void fragment() {
	// UV: turn around the drum and rest height. UV2: rest position on the lid.
	float lid = step(0.5, COLOR.g);
	float bung = step(0.5, COLOR.b);
	float edge = COLOR.r;
	vec2 at = mix(vec2(UV.x * 3.0, UV.y * 1.54), UV2 * 1.54, lid);
	float broad = texture(grain, at).r;
	float fine = texture(grain, at * 4.0 + 0.37).r;
	float streak = texture(grain, vec2(UV.x * 9.0, UV.y * 0.22)).r;
	streak = mix(streak, broad, lid);

	vec3 paint = vec3(0.175, 0.043, 0.028) * (0.72 + 0.56 * broad);
	paint = mix(paint, vec3(0.23, 0.105, 0.078), 0.4 * smoothstep(0.5, 0.85, streak));

	vec3 cream = vec3(0.46, 0.385, 0.25) * (0.7 + 0.45 * fine);
	float aa_y = max(fwidth(UV.y), 0.0005);
	float band = 1.0 - smoothstep(-aa_y, aa_y, abs(UV.y - 0.735) - 0.043);
	float worn = smoothstep(0.3, 0.46, fine * 0.55 + broad * 0.45);
	paint = mix(paint, cream, band * (1.0 - lid) * worn * 0.8);

	// Flammable diamond, centred between the rolling hoops.
	vec2 q = vec2((UV.x - 0.5) * 1.948, UV.y - 0.45) / 0.108;
	float aa = max(fwidth(q.x) + fwidth(q.y), 0.005);
	float diamond = abs(q.x) + abs(q.y);
	float plate = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, diamond)) * (1.0 - lid);
	float border = smoothstep(0.83 - aa, 0.83 + aa, diamond)
		* (1.0 - smoothstep(0.93 - aa, 0.93 + aa, diamond));
	vec2 f = (q + vec2(0.0, 0.32)) / 0.88;
	float mark = flame(f, aa);
	mark = max(mark, flame((f - vec2(-0.2, 0.03)) / 0.62, aa));
	mark = max(mark, flame((f - vec2(0.21, 0.02)) / 0.55, aa));
	mark *= 1.0 - flame((f - vec2(0.0, 0.03)) / vec2(0.42, 0.45), aa);
	vec2 bar = abs(q - vec2(0.0, -0.43)) - vec2(0.27, 0.04);
	mark = max(mark, 1.0 - smoothstep(-aa, aa, max(bar.x, bar.y)));
	vec3 label = mix(cream, vec3(0.018, 0.016, 0.014), max(mark, border));
	paint = mix(paint, label, plate * mix(0.4, 0.93, worn));

	// Chips expose primer, rust and steel on seams, rims and dents.
	float chip = fine * 0.6 + broad * 0.4 + edge * 0.24;
	float rust = smoothstep(0.69, 0.76, chip);
	float steel = smoothstep(0.84, 0.92, chip) * (1.0 - bung);
	float run = smoothstep(0.62, 0.9, streak) * (0.25 + 0.4 * broad) * (1.0 - lid);
	vec3 oxide = mix(vec3(0.052, 0.021, 0.011), vec3(0.17, 0.064, 0.022), fine);
	vec3 color = mix(paint, oxide, max(rust, run));
	color = mix(color, vec3(0.19, 0.18, 0.165), steel * 0.75);
	color = mix(color, vec3(0.095, 0.085, 0.07) * (0.5 + fine), bung * 0.8);

	// Weld line at the back, dust at the base, dirt gathered on the lid.
	float weld = 1.0 - smoothstep(0.0012, 0.003, min(UV.x, 1.0 - UV.x));
	color *= 1.0 - 0.5 * weld * (1.0 - lid);
	float dust = (1.0 - smoothstep(0.02, 0.24, UV.y + broad * 0.1)) * (1.0 - lid);
	dust = max(dust, lid * smoothstep(0.17, 0.29, length(UV2)) * broad);
	color = mix(color, vec3(0.115, 0.083, 0.052), dust * 0.55);

	vec3 soot = mix(vec3(0.009, 0.008, 0.007), vec3(0.035, 0.032, 0.029), broad);
	soot = mix(soot, vec3(0.085, 0.034, 0.015), 0.65 * smoothstep(0.52, 0.72, fine));
	soot = mix(soot, vec3(0.16, 0.15, 0.135), 0.5 * smoothstep(0.7, 0.85, streak));
	ALBEDO = mix(color, soot, charred);
	METALLIC = mix(max(steel * 0.75, bung * 0.4), 0.08, charred);
	ROUGHNESS = mix(mix(0.56 + 0.2 * fine, 0.88, max(rust, dust)) - steel * 0.25, 0.94, charred);
}
"""
# Impact angle, height, width, reach, depth, tilt, vertical push.
const DENTS := [
	[0.82, 0.47, 0.085, 0.060, 0.030, 0.45, -0.35],
	[-0.95, 0.20, 0.110, 0.055, 0.026, -0.30, 0.25],
	[-1.25, 0.68, 0.055, 0.085, 0.022, 0.60, -0.50],
	[2.25, 0.36, 0.130, 0.080, 0.036, 0.25, -0.20],
	[-2.60, 0.56, 0.070, 0.100, 0.028, -0.55, 0.30],
	[0.25, 0.15, 0.060, 0.045, 0.015, 0.15, 0.20],
]

static var whole_mesh: ArrayMesh
static var crushed_mesh: ArrayMesh
static var barrel_shape: CylinderShape3D

var visual := MeshInstance3D.new()
var collider := CollisionShape3D.new()
var destroyed := false


func _init() -> void:
	if whole_mesh == null:
		_prepare()
	visual.mesh = whole_mesh
	add_child(visual)
	collider.shape = barrel_shape
	collider.position.y = HEIGHT * 0.5
	add_child(collider)


func destroy() -> void:
	if destroyed:
		return
	destroyed = true
	collision_layer = 0
	collision_mask = 0
	# Deferred so it is safe from physics callbacks.
	collider.set_deferred("disabled", true)
	visual.mesh = crushed_mesh


# Meshes, materials and collider are built once and shared by every drum.
static func _prepare() -> void:
	barrel_shape = CylinderShape3D.new()
	barrel_shape.height = HEIGHT
	barrel_shape.radius = RADIUS
	var noise := FastNoiseLite.new()
	noise.seed = 41
	noise.frequency = 0.035
	noise.fractal_octaves = 4
	var picture := noise.get_seamless_image(256, 256)
	picture.generate_mipmaps()
	var grain := ImageTexture.create_from_image(picture)
	var shader := Shader.new()
	shader.code = SHADER
	var painted := ShaderMaterial.new()
	painted.shader = shader
	painted.set_shader_parameter("grain", grain)
	var burnt := ShaderMaterial.new()
	burnt.shader = shader
	burnt.set_shader_parameter("grain", grain)
	burnt.set_shader_parameter("charred", 1.0)
	crushed_mesh = _build(true, burnt)
	whole_mesh = _build(false, painted)


static func _build(crushed: bool, material: Material) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	tool.set_smooth_group(0)
	_lathe(tool, _profile(), SIDES, Vector2.ZERO, crushed, false)
	# Flat shading keeps the threaded flanges and hex plugs crisp.
	tool.set_smooth_group(-1)
	for bung: Vector3 in [Vector3(0.0, 0.205, 0.036), Vector3(0.0, -0.215, 0.023)]:
		var spot := Vector2(bung.x, bung.y)
		var r := bung.z
		_lathe(tool, PackedVector2Array([
			Vector2(r, 0.880), Vector2(r, 0.887), Vector2(r * 0.88, 0.890), Vector2(0, 0.890)
		]), 20, spot, crushed, true)
		_lathe(tool, PackedVector2Array([
			Vector2(r * 0.72, 0.889), Vector2(r * 0.72, 0.896), Vector2(r * 0.6, 0.898), Vector2(0, 0.898)
		]), 6, spot, crushed, true)
	tool.generate_normals()
	tool.index()
	tool.set_material(material)
	return tool.commit()


# Radius and height from the bottom centre, up the wall, to the lid centre.
static func _profile() -> PackedVector2Array:
	var line := PackedVector2Array([
		Vector2(0, 0.012), Vector2(0.27, 0.012), Vector2(0.286, 0.010),
		Vector2(0.290, 0), Vector2(0.304, 0), Vector2(0.310, 0.006),
		Vector2(0.310, 0.018), Vector2(0.304, 0.026), Vector2(0.297, 0.034)
	])
	var from := 0.034
	for hoop: float in [0.3, 0.6]:
		_wall(line, from, hoop - 0.028)
		for step: Vector2 in [
			Vector2(0.297, -0.028), Vector2(0.302, -0.016), Vector2(0.309, -0.007),
			Vector2(0.309, 0.007), Vector2(0.302, 0.016), Vector2(0.297, 0.028)
		]:
			line.append(Vector2(step.x, hoop + step.y))
		from = hoop + 0.028
	_wall(line, from, 0.866)
	line.append_array(PackedVector2Array([
		Vector2(0.297, 0.866), Vector2(0.304, 0.874), Vector2(0.310, 0.882),
		Vector2(0.310, 0.894), Vector2(0.304, 0.9), Vector2(0.290, 0.9),
		Vector2(0.286, 0.884), Vector2(0.272, 0.882), Vector2(0.250, 0.882),
		Vector2(0.242, 0.879), Vector2(0.13, 0.879), Vector2(0, 0.879)
	]))
	return line


# Intermediate rings give the dents and crush folds enough geometry.
static func _wall(line: PackedVector2Array, from: float, to: float) -> void:
	for i in range(1, 7):
		line.append(Vector2(0.297, lerpf(from, to, i / 7.0)))


static func _lathe(tool: SurfaceTool, line: PackedVector2Array, sides: int, center: Vector2, crushed: bool, bung: bool) -> void:
	for i in line.size() - 1:
		for j in sides:
			var a := [i, j]
			var b := [i + 1, j]
			var c := [i + 1, j + 1]
			var d := [i, j + 1]
			var corners := []
			# Collapse the zero-area triangle at each pole.
			if line[i + 1].x > 0:
				corners.append_array([a, b, c])
			else:
				corners.append_array([a, b, d])
			if line[i].x > 0 and line[i + 1].x > 0:
				corners.append_array([a, c, d])
			for corner: Array in corners:
				var row: int = corner[0]
				var side: int = corner[1]
				_vertex(tool, line[row], side, sides, center, crushed, bung)


static func _vertex(tool: SurfaceTool, ring: Vector2, side: int, sides: int, center: Vector2, crushed: bool, bung: bool) -> void:
	# Wrapped so both sides of the UV seam share the exact same position.
	var angle := (side % sides) * TAU / sides - PI
	var rest := Vector3(center.x + sin(angle) * ring.x, ring.y, center.y + cos(angle) * ring.x)
	var top := bung or (ring.y > 0.87 and ring.x < 0.289)
	var edge := 0.0 if top else smoothstep(0.298, 0.31, ring.x)
	var point := rest
	if not top:
		var guard := smoothstep(0.03, 0.10, rest.y) * (1.0 - smoothstep(0.80, 0.86, rest.y))
		for dent: Array in DENTS:
			var turn: float = dent[0]
			var offset := Vector2(wrapf(angle - turn, -PI, PI) * RADIUS, rest.y - float(dent[1])).rotated(dent[5])
			offset /= Vector2(dent[2], dent[3])
			var force := exp(-offset.length_squared()) * guard
			point += Vector3(-sin(turn), dent[6], -cos(turn)) * float(dent[4]) * force
			edge = maxf(edge, force * 0.75)
	if crushed:
		point = _crush(point)
	tool.set_color(Color(edge, 1.0 if top else 0.0, 1.0 if bung else 0.0))
	tool.set_uv(Vector2(float(side) / sides, rest.y))
	tool.set_uv2(Vector2(rest.x, rest.z))
	tool.add_vertex(point)


# Concertina the wall, tilt the rim and let the lid cave in; the base stays put.
static func _crush(p: Vector3) -> Vector3:
	var angle := atan2(p.x, p.z)
	var reach := minf(Vector2(p.x, p.z).length() / RADIUS, 1.0)
	var t := clampf(p.y / HEIGHT, 0.0, 1.0)
	# Fade the angular terms toward the axis so the lid centre stays smooth.
	var height := 0.31 + reach * (0.075 * sin(angle + 0.6) + 0.025 * sin(angle * 3.0 + 1.1))
	var fold := sin(t * TAU * 2.5 + sin(angle * 2.0) * 0.8) * sin(t * PI)
	var squeeze := 1.0 + 0.10 * fold - t * reach * (0.08 + 0.07 * sin(angle * 5.0 + 0.4))
	var sag := 0.13 * (1.0 - reach * reach) * smoothstep(0.9, 0.97, t)
	return Vector3(p.x * squeeze + 0.035 * t * t, t * height - sag, p.z * squeeze - 0.02 * t * t)
