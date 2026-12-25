extends Node3D

const Opponent := preload("res://actors/opponent.gd")
var status := preload("res://ui/wave_status.gd").new()
var enemies: Array[Opponent] = []
var wave := 0
var remaining := 0
var kills := 0
var health := 1.0
var intermission := 0.0


func start_wave() -> void:
	for enemy in enemies:
		enemy.queue_free()
	enemies.clear()
	wave += 1
	remaining = mini(2+wave,9)
	for i in remaining:
		var enemy := Opponent.new()
		enemy.position = Vector3(lerpf(-5.6,5.6,float(i)/(remaining-1)),0,-23-(i%3)*2)
		enemy.stop_z = -14.0-(i*3+wave)%7
		enemy.cooldown = (enemy.stop_z-enemy.position.z)/(2.5+minf(1.1,wave*0.12))+1.1+i*0.24
		enemy.rotation.y = PI
		add_child(enemy)
		enemies.append(enemy)


func update(delta: float, player: Node3D, forest: Node3D) -> void:
	if wave > 0 and health > 0:
		if remaining == 0:
			intermission -= delta
			if intermission<=0:
				player.rifle.reserve += 30
				health = minf(health+0.16,1.0)
				start_wave()
		var target: Vector3 = player.anchor + Vector3.UP * lerpf(0.83,1.34,player.zoom)
		for enemy in enemies:
			if enemy.advance(delta,target,forest.terrain,wave):
				_attack(player,forest,enemy,target)
	status.set_state(wave,remaining,health,kills)


func _attack(player: Node3D, forest: Node3D, enemy: Opponent, target: Vector3) -> void:
	var radius := randf_range(0.0,0.77)
	var delta := Vector3.RIGHT.rotated(Vector3.BACK,randf_range(0,TAU))*radius
	var ray := PhysicsRayQueryParameters3D.create(enemy.muzzle,target+delta,1)
	var hit := get_world_3d().direct_space_state.intersect_ray(ray)
	if not hit.is_empty():
		if hit.collider.has_meta("bag"):
			forest.hit_bag(hit.collider,hit.position,hit.normal)
		elif hit.collider.has_meta("durability"):
			player.ordnance.hit(hit.collider)
		player.rifle.effects.impact(hit.position,hit.normal,hit.collider.name=="Trunks")
	elif absf(delta.x)<0.22 and absf(delta.y)<0.34:
		health = maxf(0,health-0.18)


func strike(enemy: Opponent, shape: int, damage := 0) -> void:
	if enemy.hit(shape,damage):
		kills += 1
		remaining -= 1
		if remaining == 0:
			intermission = 4.0
