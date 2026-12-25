extends QuadMesh

# Three intersecting crowns share one procedurally drawn needle mask.
func _init() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 472
	var mask := Image.create(256, 768, false, Image.FORMAT_RGBA8)
	for i in 172:
		var level := rng.randf()
		var span := int((6 + 112 * pow(level,0.72)) * rng.randf_range(0.25,1.0))
		var sign_x := 1 if i % 2 else -1
		var drop := rng.randf_range(-0.24,0.52)
		var green := rng.randf_range(0.64,1.0)
		for j in span:
			var x := 128 + sign_x * j
			var y := int(12 + level * 650 + j * drop + sin(j*0.1)*2)
			var length := int(rng.randf_range(4,24) * (1.0-float(j)/span) + 3)
			for k in length:
				var px := x + sign_x * int(k*0.46) + rng.randi_range(-1,1)
				var py := y + k - 4 + rng.randi_range(-2,2)
				mask.set_pixel(px,py,Color(green*0.78,green,green*0.89))
	mask.generate_mipmaps()
	var mat := StandardMaterial3D.new()
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	mat.alpha_scissor_threshold = 0.34
	mat.albedo_texture = ImageTexture.create_from_image(mask)
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.roughness = 1
	material = mat
