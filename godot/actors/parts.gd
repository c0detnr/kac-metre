extends Node3D

var cube := BoxMesh.new()
var ball := SphereMesh.new()
var tube := CylinderMesh.new()


func _init() -> void:
	cube.size = Vector3.ONE
	ball.height = 1
	ball.radial_segments = 20
	ball.rings = 11
	tube.height = 1
	tube.radial_segments = 24
	tube.rings = 0


func finish(tint: String, metal := 0.0, rough := 0.86) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(tint)
	mat.metallic = metal
	mat.roughness = rough
	return mat


func part(parent: Node3D, mesh: Mesh, size: Vector3, pos: Vector3, mat: Material, angles := Vector3.ZERO) -> MeshInstance3D:
	var item := MeshInstance3D.new()
	item.mesh = mesh
	item.material_override = mat
	parent.add_child(item)
	item.position = pos
	item.rotation_degrees = angles
	item.scale = size
	return item


# Combine fixed components per finish, keeping the animated joints independent.
func bake(parent: Node3D) -> void:
	var groups := {}
	for child in parent.get_children():
		if child is MeshInstance3D:
			var mat: Material = child.material_override
			if not groups.has(mat):
				groups[mat] = SurfaceTool.new()
				groups[mat].begin(Mesh.PRIMITIVE_TRIANGLES)
			groups[mat].append_from(child.mesh,0,child.transform)
			child.free()
	if groups.is_empty():
		return
	var combined := MeshInstance3D.new()
	var result := ArrayMesh.new()
	for mat in groups:
		groups[mat].set_material(mat)
		groups[mat].commit(result)
	combined.mesh = result
	parent.add_child(combined)
