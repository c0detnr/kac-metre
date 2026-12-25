extends Node3D

const Drum := preload("res://actors/drum.gd")
const Blast := preload("res://actors/blast.gd")
const SIZE := 1.9
const POINTS := [Vector2(1.97,-7.25),Vector2(3.47,-8.98),Vector2(5.1,-12.0),Vector2(-4.9,-16.2)]
var drums: Array[Drum] = []
var effects: Array[Blast] = []
var fuses := {}
var spent := {}
var shake := 0.0


func build(terrain: Node3D) -> void:
	var grain := NoiseTexture2D.new()
	var noise := FastNoiseLite.new()
	noise.frequency = 0.027
	noise.fractal_octaves = 5
	grain.noise = noise
	grain.seamless = true
	for p in POINTS:
		var drum := Drum.new()
		drum.position = Vector3(p.x,terrain.elevation(p.x,p.y),p.y)
		drum.rotation.y = sin(p.y)*0.56
		drum.set_meta("durability",2)
		add_child(drum)
		drums.append(drum)
		var fx := Blast.new()
		fx.position = drum.position
		add_child(fx)
		fx.prepare(grain)
		effects.append(fx)


func hit(drum: Drum) -> void:
	if spent.has(drum) or fuses.has(drum):
		return
	var hp := int(drum.get_meta("durability"))-1
	drum.set_meta("durability",hp)
	if hp==0:
		fuses[drum] = 0.05


func update(delta: float, player: Node3D, forest: Node3D) -> void:
	shake = move_toward(shake,0,delta*2.45)
	for drum in fuses.keys():
		fuses[drum] -= delta
		if fuses[drum]<=0:
			fuses.erase(drum)
			spent[drum] = true
			drum.destroy()
			effects[drums.find(drum)].ignite()
			_blast(drum.global_position,player,forest)


func _damage(at: Vector3, target: Vector3) -> int:
	var distance := at.distance_to(target)/SIZE
	if distance>=3:
		return 0
	var ray := PhysicsRayQueryParameters3D.create(at,target,1)
	var obstacle := get_world_3d().direct_space_state.intersect_ray(ray)
	var strength := 3 if distance<1.15 else (2 if distance<2 else 1)
	return strength-1 if distance>0.6 and not obstacle.is_empty() else strength


func _blast(origin: Vector3, player: Node3D, forest: Node3D) -> void:
	var center := origin+Vector3.UP*0.52
	shake = maxf(shake,0.8*(1-center.distance_to(player.anchor)/30))
	var waves: Node3D = player.waves
	# Read shielding before breaking the wall. Practice mode has no death screen.
	if waves.wave>0:
		var hits := _damage(center,player.anchor+Vector3.UP*0.7)
		waves.health = maxf(0,waves.health-hits/3.0)
		for enemy in waves.enemies:
			if enemy.hp>0:
				var damage := _damage(center,enemy.position+Vector3.UP*0.85)
				if damage>0:
					waves.strike(enemy,-1,damage)
	forest.debris_fx.burst(center,"iron")
	for child in forest.get_children():
		if child is Support:
			for block in child.cells.duplicate():
				if not block or block.is_queued_for_deletion():
					continue
				var shape: BoxShape3D = block.get_child(0).shape
				var half := shape.size*0.5
				var local: Vector3 = block.to_local(center)
				var d := local.distance_to(local.clamp(-half,half))
				if d<1.2:
					for i in ceili(5*(1.0-d/1.2)):
						forest.hit_bag(block)
						if block.is_queued_for_deletion():
							break
	for other in drums:
		if spent.has(other) or fuses.has(other):
			continue
		var gap := origin.distance_to(other.global_position)
		if gap<SIZE*1.9:
			fuses[other] = 0.12+gap*0.06+randf_range(0,0.12)


const Support := preload("res://cover_support.gd")
