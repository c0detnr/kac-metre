extends Node3D

const CAPACITY := 30
const INTERVAL := 0.088
const RELOAD_TIME := 2.3
const SHOTS := [
	preload("res://audio/shot_player_1.mp3"),
	preload("res://audio/shot_player_2.mp3"),
	preload("res://audio/shot_player_3.mp3"),
	preload("res://audio/shot_player_4.mp3"),
	preload("res://audio/shot_player_5.mp3")
]
var rounds := CAPACITY
var reserve := 90
var reload_fraction := -1.0
var cooldown := 0.0
var trigger := false
var pending := false
var effects := preload("res://actors/shot_fx.gd").new()
var magazine := preload("res://ui/magazine.gd").new()
var voices: Array[AudioStreamPlayer] = []
var voice := 0
var rng := RandomNumberGenerator.new()


func _ready() -> void:
	add_child(effects)
	for i in 12:
		var player := AudioStreamPlayer.new()
		add_child(player)
		voices.append(player)


func _play(stream: AudioStream, db: float) -> void:
	var player := voices[voice]
	voice = (voice+1)%voices.size()
	player.stream = stream
	player.volume_db = db
	player.play()


func start_reload() -> void:
	if reload_fraction >= 0 or rounds == CAPACITY or reserve == 0:
		return
	_play(preload("res://audio/reload.mp3"),-12)
	reload_fraction = 0.0
	stop_fire()


func stop_fire() -> void:
	trigger = false
	pending = false


func update(delta: float) -> void:
	cooldown = maxf(-0.024,cooldown-delta) if cooldown>0 else 0.0
	if reload_fraction >= 0:
		reload_fraction += delta/RELOAD_TIME
		if reload_fraction >= 1:
			var n := mini(reserve,CAPACITY-rounds)
			rounds += n
			reserve -= n
			reload_fraction = -1.0
	magazine.set_state(rounds,reserve,reload_fraction)


func try_fire() -> bool:
	if not (trigger or pending) or cooldown>0 or reload_fraction>=0:
		return false
	pending = false
	if rounds == 0:
		_play(preload("res://audio/empty.mp3"),-12)
		stop_fire()
		return false
	rounds -= 1
	cooldown = INTERVAL+maxf(-0.024,cooldown)
	magazine.set_state(rounds,reserve,-1)
	_play(SHOTS[rng.randi_range(0,SHOTS.size()-1)],-11)
	get_tree().create_timer(0.37).timeout.connect(_casing)
	return true


func _casing() -> void:
	_play(preload("res://audio/casing.mp3"),-25)
