"""d3'teki Leopard 2A6 esinli IRON DUST 02'yi oyuna indirger: models/tank.glb. Burun -z, paletin altı y=0, eni 3.77 m.
Parçalar: Hull, Turret > Gun > Muzzle, TrackL, TrackR, Wheel (sağ ön yol tekeri; oyun ondan 14 örnek çizer).
blender -b ../d3/assets/tanks/iron_dust_02/iron_dust_02.blend --python-exit-code 1 --python tools/tank.py -- models/tank.glb"""
import bmesh, bpy, os, sys
from math import pi
from mathutils import Matrix, Vector

out = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
SCALE = .9  # 4.19 m'lik model gerçek tankın enine iner, sokağa sığar
SIZES = {'ID02_color': 2048, 'ID02_normal': 1024, 'ID02_orm': 1024}
D = bpy.data.objects

def up(o, name):
    while o:
        if o.name == name: return True
        o = o.parent
    return False
def part(o):
    for side in 'Left', 'Right':
        if o.name == side + '_TrackBelt': return 'TrackR' if side == 'Left' else 'TrackL'  # kaynakta adlar karşıdan bakana göre
        for n in range(1, 8):
            if up(o, f'{side}_RoadWheel_{n:02}'): return 'Wheel' if side == 'Left' and n == 1 else None
    return 'Gun' if up(o, 'GunPitchPivot') else 'Turret' if up(o, 'TurretPivot') else 'Hull'

bpy.context.view_layer.update()
at = {n: D[s].matrix_world.translation.copy() for n, s in {'Turret': 'TurretPivot', 'Gun': 'GunPitchPivot', 'Muzzle': 'MuzzlePoint', 'Wheel': 'Left_RoadWheel_01'}.items()}
groups = {}
for o in list(D):
    if o.type != 'MESH' or o.name.startswith('COL_') or not up(o, 'TankRoot'): continue
    k = part(o)
    if k: groups.setdefault(k, []).append(o)

# Blender'da burun -Y: yarım tur dönünce +Y olur, glTF'te -z'ye düşer
turn = Matrix.Scale(SCALE, 4) @ Matrix.Rotation(pi, 4, 'Z')
floor = min((o.matrix_world @ v.co).z for k in ('TrackL', 'TrackR') for o in groups[k] for v in o.data.vertices)
whole = turn @ Matrix.Translation((0, 0, -floor))
for name in at: at[name] = whole @ at[name]

deps = bpy.context.evaluated_depsgraph_get()
made = {}
for name, objs in groups.items():
    copies = []
    for o in objs:
        m = bpy.data.meshes.new_from_object(o.evaluated_get(deps))
        m.transform(whole @ o.matrix_world)
        b = bmesh.new(); b.from_mesh(m); was = [f.normal.copy() for f in b.faces]
        bmesh.ops.recalc_face_normals(b, faces=b.faces)  # kaynakta gövdenin üst kutusu ters yüzlü: ışık almaz, siyah kalır
        flipped = sum(f.normal.dot(n) < 0 for f, n in zip(b.faces, was))
        if flipped: print('CEVRILDI', o.name, flipped, '/', len(was))
        b.to_mesh(m); b.free()
        c = D.new(o.name + '_x', m); bpy.context.scene.collection.objects.link(c); copies.append(c)
    bpy.ops.object.select_all(action='DESELECT')
    for c in copies: c.select_set(True)
    bpy.context.view_layer.objects.active = copies[0]
    if len(copies) > 1: bpy.ops.object.join()
    made[name] = copies[0]
for o in list(D):
    if o not in made.values(): D.remove(o)
for name, o in made.items():
    o.name = o.data.name = name
    pivot = at.get(name, Vector())
    o.data.transform(Matrix.Translation(-pivot)); o.matrix_world = Matrix.Translation(pivot)
muzzle = D.new('Muzzle', None); muzzle.location = at['Muzzle']; bpy.context.scene.collection.objects.link(muzzle)
bpy.context.view_layer.update()
for child, parent in (('Gun', 'Turret'), ('Muzzle', 'Gun')):
    c, p = D[child], D[parent]
    c.parent = p; c.matrix_parent_inverse = Matrix.Identity(4); c.location = at[child] - at[parent]
for o in made.values():
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.material_slot_remove_unused()
for name, size in SIZES.items(): bpy.data.images[name].scale(size, size)

bpy.context.view_layer.update()
for o in made.values():
    pts = [o.matrix_world @ v.co for v in o.data.vertices]
    print('PARCA', o.name, [m.name for m in o.data.materials], sum(len(p.vertices) - 2 for p in o.data.polygons), [round(f(p[i] for p in pts), 2) for i in range(3) for f in (min, max)], [u.name for u in o.data.uv_layers])
print('MERKEZ', {k: [round(c, 3) for c in v] for k, v in at.items()})
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='WEBP', export_image_quality=80, export_animations=False, export_extras=False)
