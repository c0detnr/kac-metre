extends SceneTree

# godot --headless --path godot -s ../tools/pose-import.gd -- <temp.json>
func _init() -> void:
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(OS.get_cmdline_user_args()[0]))
	var rig := Skeleton3D.new()
	rig.name = "Opponent" if data.enemy else "M416Soldier"
	var skin := Skin.new()
	for bone in data.bind:
		var i := rig.get_bone_count()
		rig.add_bone(bone[0])
		var rest := Transform3D(Basis.IDENTITY,Vector3(bone[1],bone[2],bone[3]))
		rig.set_bone_rest(i,rest)
		skin.add_bind(i,rest.inverse())
	for key in data.clips:
		rig.set_meta(key,PackedFloat32Array(data.clips[key]))
	var textures := []
	for encoded in data.textures:
		var img := Image.create_from_data(256,256,false,Image.FORMAT_RGBA8,Marshalls.base64_to_raw(encoded))
		img.generate_mipmaps()
		textures.append(ImageTexture.create_from_image(img))
	for id in ["body","rifle"]:
		var geo: Dictionary = data[id]
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = PackedFloat32Array(geo.vertices).to_byte_array().to_vector3_array()
		arrays[Mesh.ARRAY_NORMAL] = PackedFloat32Array(geo.normals).to_byte_array().to_vector3_array()
		arrays[Mesh.ARRAY_COLOR] = PackedFloat32Array(geo.colors).to_byte_array().to_color_array()
		arrays[Mesh.ARRAY_TEX_UV] = PackedFloat32Array(geo.uv).to_byte_array().to_vector2_array()
		arrays[Mesh.ARRAY_BONES] = PackedInt32Array(geo.joints)
		arrays[Mesh.ARRAY_WEIGHTS] = PackedFloat32Array(geo.weights)
		arrays[Mesh.ARRAY_INDEX] = PackedInt32Array(geo.indices)
		var instance := MeshInstance3D.new()
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
		instance.name = id
		instance.mesh = mesh
		instance.skin = skin
		instance.skeleton = NodePath("..")
		instance.custom_aabb = AABB(Vector3(-1,-0.3,-1),Vector3(2.5,2.6,2))
		var mat := StandardMaterial3D.new()
		mat.vertex_color_use_as_albedo = true
		mat.vertex_color_is_srgb = true
		mat.albedo_texture = textures[0]
		mat.normal_enabled = true
		mat.normal_texture = textures[1]
		mat.normal_scale = 0.75
		mat.roughness = 0.92 if id == "body" else 0.49
		mat.metallic = 0.0 if id == "body" else 0.36
		instance.material_override = mat
		rig.add_child(instance)
		instance.owner = rig
		print(id," triangles: ",geo.indices.size()/3)
	var packed := PackedScene.new()
	var result := packed.pack(rig)
	if result == OK:
		var file := "opponent" if data.enemy else "soldier"
		result = ResourceSaver.save(packed,"res://actors/"+file+".scn",ResourceSaver.FLAG_COMPRESS)
	rig.free()
	quit(result)
