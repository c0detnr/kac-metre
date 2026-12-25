extends StaticBody3D

const SAMPLES := [
	preload("res://audio/shot_enemy_1.mp3"),
	preload("res://audio/shot_enemy_2.mp3"),
	preload("res://audio/shot_enemy_3.mp3")
]
const Soldier := preload("res://actors/infantry.gd")
static var clips := {}
var rig: Skeleton3D = preload("res://actors/opponent.scn").instantiate()
var audio := AudioStreamPlayer3D.new()
var flash := OmniLight3D.new()
var head := CollisionShape3D.new()
var body := CollisionShape3D.new()
var hp := 2
var fallen := 0.0
var stop_z := -16.0
var cooldown := 1.7
var stride := 0.0
var raised := 0.0
var running := 1.0
var muzzle := Vector3.ZERO


func _ready() -> void:
	add_child(rig)
	if clips.is_empty():
		clips = Soldier.read_clips(rig)
	rig.rotation.y = PI/2
	collision_layer = 2
	var sphere := SphereShape3D.new()
	sphere.radius = 0.146
	head.shape = sphere
	add_child(head)
	var capsule := CapsuleShape3D.new()
	capsule.radius = 0.245
	body.shape = capsule
	add_child(body)
	add_child(audio)
	audio.max_distance = 75
	audio.unit_size = 9
	audio.volume_db = -8
	add_child(flash)
	flash.light_color = Color("ffab55")
	flash.omni_range = 2
	flash.visible = false
	_animate()


func hit(index: int, damage := 0) -> bool:
	if hp <= 0:
		return false
	if damage==0:
		damage = 2 if shape_owner_get_owner(shape_find_owner(index)) == head else 1
	hp -= damage
	if hp <= 0:
		collision_layer = 0
		flash.visible = false
	return hp <= 0


func advance(delta: float, target: Vector3, terrain: MeshInstance3D, wave: int) -> bool:
	if hp <= 0:
		if fallen < 1.64:
			fallen = minf(fallen+delta,1.64)
			_animate()
		return false
	flash.visible = false
	cooldown -= delta
	var travel := minf(stop_z-position.z,delta*(2.5+minf(1.1,wave*0.12)))
	position.z += travel
	position.y = terrain.elevation(position.x,position.z)
	stride = fmod(stride+travel/1.95,1.0)
	running = move_toward(running,1.0 if travel>0 else 0.0,delta*5)
	var direction := target-global_position
	var angle := atan2(-direction.x,-direction.z)
	rotation.y = lerp_angle(angle,PI,running)
	raised = move_toward(raised,1.0 if cooldown<1.2 else 0.0,delta*4)
	_animate()
	if running>0 or cooldown>0:
		return false
	audio.stream = SAMPLES[randi()%SAMPLES.size()]
	audio.play()
	flash.global_position = muzzle
	flash.light_energy = 3.2
	flash.visible = true
	cooldown = randf_range(1.75,2.85) / minf(1.6,1+wave*0.04)
	return true


func _animate() -> void:
	var count := rig.get_bone_count()
	var f := stride*30
	for i in count:
		var pose: Transform3D = clips.crouch[i]
		pose = pose.interpolate_with(clips.aim[i],raised)
		if running>0:
			var step: Transform3D = clips.run[int(f)*count+i]
			step = step.interpolate_with(clips.run[(ceili(f)%30)*count+i],f-int(f))
			pose = pose.interpolate_with(step,running)
		if hp<=0:
			var down: Transform3D = clips.fall[mini(49,int(fallen*30))*count+i]
			pose = pose.interpolate_with(down,smoothstep(0,0.22,fallen))
		rig.set_bone_pose(i,pose)
	head.position = rig.transform * rig.get_bone_pose(rig.find_bone("head")).origin
	var height := maxf(0.55,head.position.y-0.08)
	body.shape.height = height
	body.position.y = height*0.5
	muzzle = rig.global_transform * rig.get_bone_pose(rig.find_bone("gun")) * Vector3(0.88,0,0)
