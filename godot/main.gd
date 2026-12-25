extends Node3D

const Forest := preload("res://forest.gd")
const Opponent := preload("res://actors/opponent.gd")
const DebugPanel := preload("res://ui/debug_panel.gd")
const TAP_TIME := 0.19
@onready var camera: Camera3D = $Camera
@onready var debug: DebugPanel = $DebugPanel
var soldier := preload("res://actors/infantry.gd").new()
var reticle := preload("res://ui/reticle.gd").new()
var rifle := preload("res://actors/m416.gd").new()
var waves := preload("res://waves.gd").new()
var ordnance := preload("res://ordnance.gd").new()
var station := 1
var anchor := Vector3.ZERO
var path: Array[Vector3] = []
var zoom := 0.0
var ads := 0.0
var scoped := false
var hold_time := -1.0
var captured := false
var yaw := 0.0
var pitch := -0.036
var kick := 0.0
var bloom := 0.0
var focus := Vector3(0.055,0.62,-25)
var blocked := false
var balanced := false


func _ready() -> void:
	add_child(soldier)
	add_child(rifle)
	add_child(waves)
	add_child(ordnance)
	ordnance.build($Forest.terrain)
	var hud := CanvasLayer.new()
	add_child(hud)
	hud.add_child(reticle)
	hud.add_child(rifle.magazine)
	hud.add_child(waves.status)
	debug.panel_toggled.connect(func(open: bool): _capture(not open))
	_capture(true)
	camera.near = 0.025
	get_viewport().screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA
	_quality(debug.performance_mode)
	if get_tree().has_meta("restart_wave"):
		get_tree().remove_meta("restart_wave")
		waves.start_wave()
	_process(0.0)


func _capture(active: bool) -> void:
	captured = active
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED if active else Input.MOUSE_MODE_VISIBLE
	if not active:
		rifle.stop_fire()
		hold_time = -1
		scoped = false


func _quality(low: bool) -> void:
	balanced = low
	var view := get_viewport()
	view.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR if low else Viewport.SCALING_3D_MODE_BILINEAR
	view.scaling_3d_scale = 0.73 if low else 1.0
	view.fsr_sharpness = 0.75
	$Forest.env.ssao_enabled = not low
	$Forest.rain.multimesh.visible_instance_count = 2900 if low else -1
	$Forest.sun.directional_shadow_max_distance = 22 if low else 45
	$Forest.sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL if low else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("release_mouse"):
		debug.panel_open = false
		_capture(false)
	if debug.panel_open:
		return
	if event.is_action_pressed("start_wave"):
		if waves.health <= 0:
			get_tree().set_meta("restart_wave",true)
			get_tree().reload_current_scene()
		elif waves.wave == 0:
			_capture(true)
			waves.start_wave()
		return
	if waves.health <= 0:
		return
	if not captured:
		if event.is_action_pressed("fire"):
			_capture(true)
		return
	if event is InputEventMouseMotion:
		var look: Vector2 = event.relative * deg_to_rad(debug.sensitivity) * (1.0-ads*0.43)
		yaw = clampf(yaw-look.x,-1.25,1.25)
		pitch = clampf(pitch-look.y,-0.6,0.65)
		_update_focus()
	if event.is_action_released("fire"):
		rifle.trigger = false
	if not path.is_empty() or rifle.reload_fraction >= 0:
		return
	if event.is_action_pressed("reload"):
		rifle.start_reload()
		if rifle.reload_fraction >= 0:
			scoped = false
			hold_time = -1
		return
	if event.is_action_pressed("fire"):
		rifle.trigger = true
		rifle.pending = true
	if event.is_action_pressed("aim"):
		hold_time = 0.0
	elif event.is_action_released("aim"):
		scoped = not scoped if hold_time >= 0 and hold_time < TAP_TIME else false
		hold_time = -1
		if not scoped:
			rifle.stop_fire()
	if event.is_action_pressed("cover_left") and station % 3 > 0:
		_move_to(station-1)
	elif event.is_action_pressed("cover_right") and station % 3 < 2:
		_move_to(station+1)
	elif event.is_action_pressed("cover_forward") and station < 3:
		_move_to(station+3)
	elif event.is_action_pressed("cover_back") and station >= 3:
		_move_to(station-3)


func _move_to(next: int) -> void:
	rifle.stop_fire()
	scoped = false
	hold_time = -1
	var destination: Vector3 = Forest.STATIONS[next]
	if abs(next-station) == 3:
		# Walk around the wall between the two rows.
		var side := -2.05 if station%3 == 2 else 2.05
		path.append(anchor+Vector3.RIGHT*side)
		path.append(destination+Vector3.RIGHT*side)
	else:
		var middle := (anchor.x+destination.x)*0.5
		path.append(Vector3(middle,0,maxf(anchor.z,destination.z)))
	path.append(destination)
	station = next


func _cast(start: Vector3, end: Vector3) -> Dictionary:
	var ray := PhysicsRayQueryParameters3D.create(start,end)
	ray.hit_from_inside = true
	return get_world_3d().direct_space_state.intersect_ray(ray)


func _update_focus() -> void:
	var eye := anchor + Basis(Vector3.UP,yaw)*Vector3(0.055,1.515,0)
	var dir := -Basis.from_euler(Vector3(pitch,yaw,0)).z
	var hit := _cast(eye,eye+dir*120)
	focus = hit.get("position",eye+dir*40)


func _process(delta: float) -> void:
	if balanced != debug.performance_mode:
		_quality(debug.performance_mode)
	$Forest.env.fog_density = debug.fog_density
	waves.status.visible = not debug.panel_open
	if not debug.panel_open:
		ordnance.update(delta,self,$Forest)
		waves.update(delta,self,$Forest)
	if waves.health <= 0:
		if captured:
			_capture(false)
		rifle.magazine.visible = false
		reticle.visible = false
		return
	rifle.update(delta)
	soldier.reload_fraction = rifle.reload_fraction
	var previous := anchor
	var remaining := delta*3.9
	while not path.is_empty() and remaining > 0:
		var distance := anchor.distance_to(path[0])
		anchor = anchor.move_toward(path[0],remaining)
		remaining -= distance
		if anchor == path[0]:
			path.pop_front()
	var move := anchor-previous
	focus += move
	if hold_time >= 0:
		hold_time += delta
	var aiming := captured and path.is_empty() and rifle.reload_fraction<0 and (scoped or hold_time >= 0 or Input.is_action_pressed("aim"))
	var low_shot := not aiming and (rifle.trigger or rifle.pending)
	if low_shot and soldier.low_fire == 0:
		var start := anchor + Basis(Vector3.UP,yaw)*Vector3(0.057,0.977,0)
		start.y += $Forest.terrain.elevation(anchor.x,anchor.z)
		var direction := -Basis.from_euler(Vector3(pitch,yaw,0)).z
		soldier.through_gap = _cast(start,start+direction*1.45).is_empty()
	soldier.low_fire = move_toward(soldier.low_fire,1.0 if low_shot else 0.0,delta*5)
	zoom = move_toward(zoom,1.0 if aiming else 0.0,delta*5.0)
	ads = move_toward(ads,1.0 if scoped else 0.0,delta*6.0)
	var raise := smoothstep(0,1,zoom)
	var sight := smoothstep(0,1,ads)
	kick = move_toward(kick,0,delta*9)
	bloom = move_toward(bloom,0,delta*2)
	soldier.position = anchor
	soldier.position.y += $Forest.terrain.elevation(anchor.x,anchor.z)
	if not path.is_empty():
		var dir := anchor.direction_to(path[0])
		soldier.rotation.y = lerp_angle(soldier.rotation.y,atan2(-dir.x,-dir.z),1-exp(-delta*16))
	else:
		soldier.rotation.y = lerp_angle(soldier.rotation.y,yaw,1-exp(-delta*24)) if soldier.run_weight>0.01 else yaw
	soldier.pose(delta,raise,sight,pitch,move.length(),kick,focus)
	var offset := Vector3(0.38,1.69,1.48).lerp(Vector3(0.41,1.59,0.61),raise)
	var shoulder := anchor + Basis(Vector3.UP,yaw)*offset
	var lens := soldier.optic.global_transform
	var eye := lens.origin - lens.basis.x*0.137
	camera.position = shoulder.lerp(eye,sight)
	camera.fov = debug.camera_fov - 14.0*raise - 5.0*sight
	var view := Basis.looking_at(camera.position.direction_to(focus),Vector3.UP)
	camera.basis = view.slerp(Basis.looking_at(lens.basis.x,Vector3.UP),sight).orthonormalized()
	camera.rotate_object_local(Vector3.RIGHT,kick*0.015*(1.0-sight))
	if ordnance.shake>0:
		camera.rotate_object_local(Vector3.RIGHT,ordnance.shake*0.024*sin(ordnance.shake*31))
		camera.rotate_object_local(Vector3.BACK,ordnance.shake*0.012*cos(ordnance.shake*42))
	# Avoid clipping through a bag when the muzzle is inside the wall.
	var forward := soldier.breech.direction_to(soldier.muzzle)
	var ready_to_fire := (aiming and raise>0.98) or (low_shot and soldier.low_fire>=1.0)
	blocked = ready_to_fire and not _cast(soldier.breech,soldier.muzzle+forward*0.08).is_empty()
	if blocked:
		rifle.pending = false
	elif ready_to_fire and rifle.try_fire():
		_fire(forward)
	reticle.set_state(aiming and raise>0.8 and ads<0.1,bloom,blocked)


func _fire(forward: Vector3) -> void:
	rifle.effects.shoot(soldier.muzzle,soldier.ejector,forward,camera.basis.x)
	var aim := _cast(camera.position,camera.position-camera.basis.z*120)
	var target: Vector3 = aim.get("position",camera.position-camera.basis.z*120)
	var spread := 0.0018 + bloom*0.012 + (1.0-ads)*0.002
	if soldier.low_fire >= 1 and not soldier.through_gap:
		spread += 0.055
	var angle := rifle.rng.randf_range(0,TAU)
	var deviation := (camera.basis.x*cos(angle)+camera.basis.y*sin(angle))*spread*sqrt(rifle.rng.randf())
	var direction := (soldier.muzzle.direction_to(target)+deviation).normalized()
	var hit := _cast(soldier.muzzle,soldier.muzzle+direction*120)
	if not hit.is_empty():
		if hit.collider is Opponent:
			waves.strike(hit.collider,hit.shape)
		else:
			var wood: bool = hit.collider.name == "Trunks" or hit.collider.get_meta("material","")=="timber"
			rifle.effects.impact(hit.position,hit.normal,wood)
			if hit.collider.has_meta("bag"):
				$Forest.hit_bag(hit.collider,hit.position,hit.normal)
			elif hit.collider.has_meta("durability"):
				ordnance.hit(hit.collider)
	kick = 1.0
	bloom = minf(bloom+0.28,1.0)
	pitch = minf(0.65,pitch+0.0105)
	yaw = clampf(yaw+rifle.rng.randf_range(-0.003,0.003),-1.25,1.25)
	_update_focus()
