"""f35-astra'daki ZM144 modelini oyuna indirger: models/f35.glb. Burun -z, kanopi ayrı parça.
blender -b --python tools/f35.py -- ../f35-astra/model/ZM144.glb models/f35.glb"""
import bpy, os, sys

src, out = [os.path.abspath(p) for p in sys.argv[sys.argv.index('--') + 1:][:2]]
DROP = ('Leg', 'Tyre', 'Fan', 'Socket')  # uçuşta görünmeyenler
THIN = {'Hull': .45, 'Nozzle': .35, 'Hatch': .25, 'Canopy': .6}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if o.type != 'MESH' or o.name.startswith(DROP):
        bpy.data.objects.remove(o)

shader = lambda m: next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
def plain(name, metal, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = False
    s = shader(m); s.inputs['Base Color'].default_value = (1, 1, 1, 1); s.inputs['Metallic'].default_value = metal; s.inputs['Roughness'].default_value = rough
    return m
body, metal = plain('body', 0, .62), plain('metal', .67, .36)

for o in bpy.data.objects:
    if o.name.startswith('Door'):
        o.rotation_mode = 'XYZ'; o.rotation_euler = (0, 0, 0)  # dosyada açık duruyorlar
    if o.name in THIN:
        o.modifiers.new('thin', 'DECIMATE').ratio = THIN[o.name]
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier='thin')
    # Düz renkler köşe rengine iner: 50 malzeme iki çizime sığar
    mesh = o.data; mats = list(mesh.materials); tint = []
    colors = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    mesh.color_attributes.active_color = colors
    for i, m in enumerate(mats):
        s = shader(m); base = s.inputs['Base Color']
        if base.is_linked or s.inputs['Alpha'].default_value < 1:
            tint.append((1, 1, 1, 1)); continue
        tint.append(tuple(base.default_value)); mesh.materials[i] = metal if s.inputs['Metallic'].default_value > .5 else body
    for p in mesh.polygons:
        for k in p.loop_indices: colors.data[k].color = tint[p.material_index]

canopy = bpy.data.objects['Canopy']
rest = [o for o in bpy.data.objects if o is not canopy]
for o in bpy.data.objects: o.select_set(o is not canopy)
bpy.context.view_layer.objects.active = bpy.data.objects['Hull']
bpy.ops.object.join()
for o in bpy.data.objects:
    bpy.context.view_layer.objects.active = o
    for x in bpy.data.objects: x.select_set(x is o)
    bpy.ops.object.material_slot_remove_unused()
for img in bpy.data.images:
    if max(img.size) > 1024: img.scale(1024, 1024 * img.size[1] // img.size[0])
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='WEBP', export_image_quality=82, export_vertex_color='ACTIVE', export_animations=False)
