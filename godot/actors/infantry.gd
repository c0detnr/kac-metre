extends Node3D

const PoseScene := preload("res://actors/soldier.scn")
const RedDot := preload("res://actors/red_dot.gd")
var rig: Skeleton3D = PoseScene.instantiate()
var optic := RedDot.new()
var clips := {}
var gun: int
var sight: int
var muzzle := Vector3.ZERO
var breech := Vector3.ZERO
var stride := 0.0
var breath := 0.0
var run_weight := 0.0
var reload_fraction := -1.0
var ejector := Vector3.ZERO
var low_fire := 0.0
var through_gap := false
var grips: Array[Transform3D] = []
var arms: Array[int] = []


func _ready() -> void:
	add_child(rig)
	var dye := NoiseTexture2D.new()
	var pattern := FastNoiseLite.new()
	pattern.frequency = 0.034
	pattern.fractal_octaves = 5
	dye.noise = pattern
	dye.seamless = true
	for child in rig.get_children():
		child.layers = 2
		var base := child.material_override as StandardMaterial3D
		var kit := ShaderMaterial.new()
		kit.shader = preload("res://actors/field_kit.gdshader")
		kit.set_shader_parameter("cloth",base.albedo_texture)
		kit.set_shader_parameter("wrinkle",base.normal_texture)
		kit.set_shader_parameter("fiber",preload("res://art/rough_linen/nor_gl.jpg"))
		kit.set_shader_parameter("patina",dye)
		kit.set_shader_parameter("gun",child.name=="rifle")
		child.material_override = kit
	rig.rotation.y = PI/2
	add_child(optic)
	gun = rig.find_bone("gun")
	sight = rig.find_bone("optic")
	clips = read_clips(rig)
	for side in ["L","R"]:
		var arm := rig.find_bone("upArm"+side)
		arms.append(arm)
		grips.append(clips.aim[gun].affine_inverse()*clips.aim[arm+3])


static func read_clips(skeleton: Skeleton3D) -> Dictionary:
	var result := {}
	for key in skeleton.get_meta_list():
		if not skeleton.get_meta(key) is PackedFloat32Array:
			continue
		var values: PackedFloat32Array = skeleton.get_meta(key)
		var frames: Array[Transform3D] = []
		for i in range(0,values.size(),7):
			var q := Quaternion(values[i+3],values[i+4],values[i+5],values[i+6])
			frames.append(Transform3D(Basis(q.normalized()),Vector3(values[i],values[i+1],values[i+2])))
		result[key] = frames
	return result


func pose(delta: float, aim: float, ads: float, pitch: float, distance: float, kick: float, target: Vector3) -> void:
	breath += delta * 2.45
	run_weight = move_toward(run_weight,1.0 if distance > 0.001 else 0.0,delta*6)
	var count := rig.get_bone_count()
	var frames: int = clips.run.size()/count
	stride = fmod(stride + distance * frames / 1.95,frames)
	var frame := int(stride)
	var tilt: Array = clips.low if pitch < 0 else clips.high
	var amount := absf(pitch) / (0.6 if pitch < 0 else 0.65)
	var idle := sin(breath) * 0.0045
	for i in count:
		var level: Transform3D = clips.aim[i]
		var raised := level.interpolate_with(tilt[i],clampf(amount,0,1))
		var rest: Transform3D = clips.crouch[i]
		if low_fire > 0:
			rest = rest.interpolate_with(clips.opening[i] if through_gap else clips.blind[i],low_fire)
		var step: Transform3D = clips.run[frame*count+i]
		step = step.interpolate_with(clips.run[((frame+1)%frames)*count+i],stride-frame)
		var current := rest.interpolate_with(raised,aim).interpolate_with(step,run_weight)
		if reload_fraction >= 0:
			var u: float = reload_fraction*(clips.reload.size()/count-1)
			var a: Transform3D = clips.reload[int(u)*count+i]
			var b: Transform3D = clips.reload[ceili(u)*count+i]
			current = current.interpolate_with(a.interpolate_with(b,u-int(u)),smoothstep(0,0.09,reload_fraction))
		var bone := rig.get_bone_name(i)
		if i < 12 or bone in ["gun","mag","bolt","optic"]:
			current.origin.y += idle
			current.origin.x -= kick * 0.035
		rig.set_bone_pose(i,current)
	# Pivot the weapon group at the stock, keeping magazine, sight and bolt together.
	var stock := rig.get_bone_pose(gun)
	var angle := stock.basis.x
	var relative := rig.to_local(target)-stock.origin
	# Sight center sits 81 mm above the bore. Solve for its angle at this range.
	var elevation := atan2(relative.y,relative.x) - asin(clampf(0.081/maxf(relative.length(),0.1),0,1))
	var firing_angle := lerpf(pitch,elevation,aim)
	var correction := Basis(Vector3.BACK,(firing_angle-atan2(angle.y,angle.x))*maxf(aim,low_fire)*(1-run_weight) + kick*0.037)
	for i in [gun,sight,rig.find_bone("mag"),rig.find_bone("bolt")]:
		var t := rig.get_bone_pose(i)
		t.origin = stock.origin + correction*(t.origin-stock.origin)
		t.basis = correction*t.basis
		rig.set_bone_pose(i,t)
	if reload_fraction < 0 and aim > 0:
		for side in 2:
			_align_arm(arms[side],rig.get_bone_pose(gun)*grips[side],aim*(1-run_weight))
	var weapon := rig.global_transform * rig.get_bone_pose(gun)
	if reload_fraction >= 0.245 and reload_fraction < 0.42:
		rig.set_bone_pose_scale(rig.find_bone("mag"),Vector3.ONE*0.0001)
	ejector = weapon * Vector3(0.41,0.012,0.03)
	muzzle = weapon * Vector3(0.83,0,0)
	breech = weapon * Vector3(0.29,0,0)
	optic.global_transform = (rig.global_transform * rig.get_bone_pose(sight)).translated_local(Vector3(0,0.041,0))
	optic.dot.visible = ads > 0.96
	# Keep the cast shadow while the camera passes the cheek.
	$M416Soldier/body.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY if ads > 0.42 else GeometryInstance3D.SHADOW_CASTING_SETTING_ON


# The web rig uses independent bones. Keep its elbow plane and solve the
# shoulder-elbow-wrist triangle after rotating the gun toward the sight line.
func _align_arm(root: int, grip: Transform3D, weight: float) -> void:
	var upper := rig.get_bone_pose(root)
	var lower := rig.get_bone_pose(root+2)
	var wrist := rig.get_bone_pose(root+3)
	var hand := wrist.interpolate_with(grip,weight)
	var shoulder := upper.origin
	var axis := shoulder.direction_to(hand.origin)
	var length := clampf(shoulder.distance_to(hand.origin),0.031,0.5499)
	var pole := (lower.origin-shoulder).slide(axis).normalized()
	if pole.is_zero_approx() or axis.is_zero_approx():
		return
	var along := (0.29*0.29-0.26*0.26+length*length)/(2*length)
	var elbow := shoulder + axis*along + pole*sqrt(maxf(0,0.29*0.29-along*along))
	hand.origin = shoulder + axis*length
	var up := Basis(Quaternion(shoulder.direction_to(lower.origin),shoulder.direction_to(elbow)))
	var down := Basis(Quaternion(lower.origin.direction_to(wrist.origin),elbow.direction_to(hand.origin)))
	upper.basis = up*upper.basis
	lower.basis = down*lower.basis
	lower.origin = elbow
	rig.set_bone_pose(root,upper)
	rig.set_bone_pose(root+1,Transform3D(upper.basis,shoulder.move_toward(elbow,0.16)))
	rig.set_bone_pose(root+2,lower)
	rig.set_bone_pose(root+3,hand)
