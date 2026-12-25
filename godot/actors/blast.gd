extends Node3D

var time := -1.0
var flash := OmniLight3D.new()
var audio := AudioStreamPlayer3D.new()
var layers: Array[MeshInstance3D] = []
var directions: Array[Vector3] = []


func prepare(grain: NoiseTexture2D) -> void:
	visible = false
	set_process(false)
	add_child(flash)
	flash.light_color = Color("ff9d48")
	flash.omni_range = 7.0
	flash.position.y = 1.35
	add_child(audio)
	audio.stream = preload("res://audio/explosion_near_1.mp3")
	audio.unit_size = 9
	audio.volume_db = -6
	for i in 10:
		var layer := MeshInstance3D.new()
		var mat := ShaderMaterial.new()
		mat.shader = preload("res://atmosphere.gdshader") if i==9 else preload("res://actors/blast.gdshader")
		mat.set_shader_parameter("seed",i*0.739)
		if i==9:
			mat.set_shader_parameter("flames",true)
			mat.set_shader_parameter("grain",grain)
		else:
			mat.set_shader_parameter("plume",i==8)
			mat.set_shader_parameter("noise_map",grain)
		var quad := QuadMesh.new()
		if i==9:
			quad.size = Vector2(1.55,1.85)
		layer.mesh = quad
		layer.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		layer.material_override = mat
		add_child(layer)
		layers.append(layer)
		directions.append(Vector3(cos(i*2.4),0.45+(i%4)*0.34,sin(i*2.4)))


func ignite() -> void:
	time = 0.0
	visible = true
	set_process(true)
	audio.play()
	_process(0)


func _process(delta: float) -> void:
	time += delta
	if time>=15:
		hide()
		set_process(false)
		return
	flash.light_energy = 28*exp(-time*6)+maxf(0.0,1-time/14)*(3.1+sin(time*23))
	var growth := 1-exp(-time*6)
	for i in layers.size():
		var layer := layers[i]
		if i==9:
			layer.visible = time<14
			layer.position.y = 0.8-minf(1.8,maxf(0,time-12))
			continue
		if i<8 and time>1.6:
			layer.hide()
			continue
		layer.material_override.set_shader_parameter("age",time)
		if i==8:
			layer.position = Vector3(0.46,2.5,0)
			layer.scale = Vector3(3.3,5,1)
		else:
			layer.position = directions[i]*growth + Vector3.UP*(0.42+time*0.96)
			layer.scale = Vector3.ONE*(0.85+growth*1.85+time*0.82)
