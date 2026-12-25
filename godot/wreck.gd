extends "res://actors/parts.gd"

var glow := OmniLight3D.new()
var clock := 0.0


func _ready() -> void:
	var iron := finish("342e29",0.44,0.77)
	var ash := finish("171a19",0.3,0.9)
	var rust := finish("5b3c2e",0.38,0.84)
	var rubber := finish("131415")
	# Collapsed chassis, burnt cab, open window frames and bent cargo rails.
	part(self,cube,Vector3(4.55,0.43,1.83),Vector3(0,0.62,0),ash)
	part(self,cube,Vector3(1.15,0.48,1.74),Vector3(1.64,0.98,0),iron,Vector3(0,0,-7))
	part(self,cube,Vector3(1.41,0.11,1.73),Vector3(0.14,2.01,0),ash,Vector3(-8,0,4))
	part(self,cube,Vector3(1.19,0.082,1.77),Vector3(1.62,1.39,0),rust,Vector3(6,0,-18))
	for side in [-1,1]:
		part(self,cube,Vector3(1.66,0.49,0.08),Vector3(0.24,1.03,side*0.88),rust)
		for x in [-0.54,0.98]:
			part(self,cube,Vector3(0.078,0.88,0.07),Vector3(x,1.62,side*0.79),ash,Vector3(0,0,16 if x>0 else -3))
		for i in 3:
			part(self,cube,Vector3(1.72,0.105,0.067),Vector3(-1.48,0.89+i*0.17,side*0.91),iron,Vector3(0,0,3*i))
		for x in [-2.19,-0.77]:
			part(self,cube,Vector3(0.074,0.72,0.08),Vector3(x,1.05,side*0.94),ash)
		for x in [-1.52,1.56]:
			part(self,tube,Vector3(0.86,0.32,0.86),Vector3(x,0.4,side*0.95),rubber,Vector3(90,0,0))
			part(self,tube,Vector3(0.48,0.34,0.48),Vector3(x,0.4,side*0.95),rust,Vector3(90,0,0))
	bake(self)
	var grain := NoiseTexture2D.new()
	var noise := FastNoiseLite.new()
	noise.frequency = 0.024
	noise.fractal_octaves = 5
	grain.noise = noise
	grain.seamless = true
	for i in 6:
		var fire := i>1
		var shader := ShaderMaterial.new()
		shader.shader = preload("res://atmosphere.gdshader")
		shader.set_shader_parameter("grain",grain)
		shader.set_shader_parameter("flames",fire)
		shader.set_shader_parameter("seed",float(i)*1.73)
		var quad := QuadMesh.new()
		quad.size = Vector2(1.4,1.8+(i%3)*0.48) if fire else Vector2(6.7,12)
		var pos := Vector3(0.95+(i-3)*0.49,1.58,0.49+i*0.17) if fire else Vector3(1.85+i,6.85,0.4+i)
		var layer := part(self,quad,Vector3.ONE,pos,shader)
		layer.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	glow.light_color = Color("ff711e")
	glow.omni_range = 7.8
	glow.position = Vector3(1.3,1.65,1.18)
	add_child(glow)
	var body := StaticBody3D.new()
	add_child(body)
	var hitbox := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(4.6,1.22,1.86)
	hitbox.shape = box
	body.add_child(hitbox)
	hitbox.position.y = 0.61


func _process(delta: float) -> void:
	clock += delta
	glow.light_energy = 7.1+1.3*sin(clock*24.0)+1.1*sin(clock*11.7)
