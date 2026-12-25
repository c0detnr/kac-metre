extends "res://actors/parts.gd"

var dot: MeshInstance3D
var glass: MeshInstance3D


func _ready() -> void:
	var alloy := finish("363a3b",0.62,0.42)
	var edge := finish("646764",0.65,0.39)
	var rubber := finish("151718")
	var inner := finish("1b1d20",0.25,0.67)
	var axis := Vector3(0,0,90)
	var side := Vector3(90,0,0)
	for spec in [[0.024,0.060,alloy],[0.019,0.060,inner]]:
		var wall := CylinderMesh.new()
		wall.cap_top = false
		wall.cap_bottom = false
		wall.radial_segments = 64
		wall.rings = 0
		wall.height = spec[1]
		wall.top_radius = spec[0]
		wall.bottom_radius = spec[0]
		spec[2].cull_mode = BaseMaterial3D.CULL_DISABLED
		part(self,wall,Vector3.ONE,Vector3.ZERO,spec[2],axis)
	for x in [-0.030,0.030]:
		var lip := TorusMesh.new()
		lip.inner_radius = 0.0189
		lip.outer_radius = 0.0245
		lip.ring_segments = 12
		lip.rings = 64
		part(self,lip,Vector3.ONE,Vector3(x,0,0),alloy,axis)
	for i in 5:
		var ring := TorusMesh.new()
		ring.inner_radius = 0.0187
		ring.outer_radius = 0.0193
		ring.ring_segments = 6
		ring.rings = 64
		part(self,ring,Vector3.ONE,Vector3(-0.026+i*0.003,0,0),inner,axis)
	part(self,cube,Vector3(0.047,0.008,0.034),Vector3(0,-0.035,0),alloy)
	part(self,cube,Vector3(0.025,0.017,0.021),Vector3(0,-0.026,0),inner)
	for i in [-1,1]:
		part(self,tube,Vector3(0.014,0.009,0.014),Vector3(0,0,i*0.025),alloy,side)
		part(self,tube,Vector3(0.016,0.006,0.016),Vector3(0,0,i*0.031),rubber,side)
		for j in 16:
			var a := j*TAU/16.0
			part(self,cube,Vector3(0.0015,0.001,0.005),Vector3(sin(a)*0.008,cos(a)*0.008,i*0.031),alloy,Vector3(0,0,-rad_to_deg(a)))
	part(self,tube,Vector3(0.013,0.006,0.013),Vector3(0,0.025,0),alloy)
	part(self,tube,Vector3(0.014,0.001,0.014),Vector3(0,0.028,0),edge)
	part(self,tube,Vector3(0.014,0.004,0.014),Vector3(0,0.030,0),rubber)
	bake(self)
	var lens := finish("669791",0.18,0.15)
	lens.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	lens.albedo_color.a = 0.14
	glass = part(self,tube,Vector3(0.038,0.0006,0.038),Vector3(0.011,0,0),lens,axis)
	var light := finish("ff3215")
	light.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	light.emission_enabled = true
	light.emission = Color("ff1800")
	light.emission_energy_multiplier = 2.4
	dot = part(self,ball,Vector3.ONE*0.00085,Vector3(0.009,0,0),light)
	for child in get_children():
		if child is MeshInstance3D:
			child.layers = 2
			child.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
