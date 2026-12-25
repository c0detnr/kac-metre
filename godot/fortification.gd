extends RefCounted

const MATERIALS := ["timber","cloth","iron","iron","cloth","timber"]
const ANGLES := [0.21,-0.04,-0.17,-0.14,0.08,0.26]


static func surface(folder: String, tint: Color, metal := false) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = load("res://art/"+folder+"/Diffuse.jpg")
	mat.normal_enabled = true
	mat.normal_texture = load("res://art/"+folder+"/nor_gl.jpg")
	mat.roughness_texture = load("res://art/"+folder+"/arm.jpg")
	mat.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
	mat.albedo_color = tint
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	if metal:
		mat.metallic = 0.64
		mat.metallic_texture = mat.roughness_texture
		mat.metallic_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_BLUE
	return mat


static func block(kind: String) -> Mesh:
	if kind == "cloth":
		var sack := SphereMesh.new()
		sack.radial_segments = 40
		sack.rings = 21
		sack.height = 1
		var cloth := ShaderMaterial.new()
		cloth.shader = preload("res://canvas_bag.gdshader")
		cloth.set_shader_parameter("fabric",preload("res://art/rough_linen/Diffuse.jpg"))
		cloth.set_shader_parameter("fibers",preload("res://art/rough_linen/nor_gl.jpg"))
		cloth.set_shader_parameter("pores",preload("res://art/rough_linen/arm.jpg"))
		cloth.set_shader_parameter("grime",preload("res://art/brown_mud_03/arm.jpg"))
		sack.material = cloth
		return sack
	var wood := surface("rough_wood",Color("998571"))
	wood.uv1_scale = Vector3(0.32,0.8,1)
	var steel := surface("rusty_corrugated_iron",Color("d3ccc0"),true)
	steel.uv1_scale = Vector3(1.0,0.32,1)
	var bolt := StandardMaterial3D.new()
	bolt.albedo_color = Color("3c3834")
	bolt.metallic = 0.65
	var result := ArrayMesh.new()
	var boards := SurfaceTool.new()
	boards.begin(Mesh.PRIMITIVE_TRIANGLES)
	var box := BoxMesh.new()
	var depth := 0.32 if kind=="timber" else 0.24
	boards.append_from(box,0,Transform3D(Basis.from_scale(Vector3(0.701,0.205,depth)),Vector3.ZERO))
	for side in [-1,1]:
		boards.append_from(box,0,Transform3D(Basis.from_scale(Vector3(0.086,0.213,0.085)),Vector3(side*0.27,0,depth*0.5+0.04)))
	boards.set_material(wood)
	boards.commit(result)
	if kind == "iron":
		var sheet := SurfaceTool.new()
		sheet.begin(Mesh.PRIMITIVE_TRIANGLES)
		for face in [-1,1]:
			sheet.append_from(box,0,Transform3D(Basis.from_scale(Vector3(0.695,0.201,0.016)),Vector3(0,0,face*0.131)))
		sheet.set_material(steel)
		sheet.commit(result)
	var pins := SurfaceTool.new()
	pins.begin(Mesh.PRIMITIVE_TRIANGLES)
	var pin := CylinderMesh.new()
	pin.radial_segments = 6
	pin.rings = 0
	for side in [-1,1]:
		var axis := Basis(Vector3.RIGHT,PI/2)*Basis.from_scale(Vector3(0.034,0.012,0.034))
		pins.append_from(pin,0,Transform3D(axis,Vector3(side*0.27,0,depth*0.5+0.084)))
	pins.set_material(bolt)
	pins.commit(result)
	return result
