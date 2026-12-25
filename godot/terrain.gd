extends MeshInstance3D

var hills := FastNoiseLite.new()


func _init() -> void:
	hills.seed = 312
	hills.frequency = 0.044
	hills.fractal_octaves = 4


func road(z: float) -> float:
	return 3.4 + 2.8 * sin(z * 0.14)


func elevation(x: float, z: float) -> float:
	var d := absf(x - road(z))
	var outskirts := smoothstep(7, 26, maxf(absf(x), -z - 18))
	var rise := (1.6 + 3.2 * hills.get_noise_2d(x, z)) * outskirts
	var track := 1.0 - smoothstep(0.05, 0.36, absf(d - 0.82))
	return rise + 0.09 * hills.get_noise_2d(x*5, z*5) - 0.055 * track


func _ready() -> void:
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	# Dense grid near the six stations, wider intervals beyond the clearing.
	var xs := _grid(-80, -14, 14, 80)
	var zs := _grid(-100, -25, 6, 20)
	var stride := xs.size()
	for j in zs.size():
		var z := zs[j]
		for i in stride:
			var x := xs[i]
			surface.set_uv(Vector2(x,z))
			surface.add_vertex(Vector3(x, elevation(x,z), z))
			if i and j:
				var n := j * stride + i
				for k in [n-stride-1, n-stride, n, n-stride-1, n, n-1]:
					surface.add_index(k)
	surface.generate_normals()
	surface.generate_tangents()
	mesh = surface.commit()
	create_trimesh_collision()
	var noise := FastNoiseLite.new()
	noise.frequency = 0.023
	noise.fractal_octaves = 5
	var tex := NoiseTexture2D.new()
	tex.noise = noise
	tex.seamless = true
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://soil.gdshader")
	for layer in ["floor","mud"]:
		var folder := "forest_floor" if layer=="floor" else "brown_mud_03"
		for channel in [["color","Diffuse"],["normal","nor_gl"],["arm","arm"]]:
			var path := "res://art/%s/%s.jpg" % [folder,channel[1]]
			mat.set_shader_parameter(layer+"_"+channel[0],load(path))
	mat.set_shader_parameter("grain", tex)
	material_override = mat


func _grid(start: int, near_start: int, near_end: int, end: int) -> PackedFloat32Array:
	var points := PackedFloat32Array()
	for i in range(start, near_start):
		points.append(i)
	for i in range(near_start*5, near_end*5):
		points.append(i*0.2)
	for i in range(near_end, end+1):
		points.append(i)
	return points
